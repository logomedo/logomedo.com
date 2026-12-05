// ElevenLabs: TTS (izgovor) i Scribe STT (automatska provjera). Ključ je secret ELEVENLABS_API_KEY.
import { env } from "cloudflare:workers";
import { izrezi } from "./mp3";
import { KONTEKST, NOSAC, razloziNacin } from "./zvukovi-tekst";

const API = "https://api.elevenlabs.io/v1";

/**
 * Kodovi (`detail.status`/`detail.code`) kad ElevenLabs odbije zbog računa, ne zbog zahtjeva: neplaćena
 * pretplata (401 payment_issue, 5. 12. 2026.) ili potrošeni znakovi. Prođu kad se račun sredi.
 */
const KODOVI_RACUNA = new Set(["payment_issue", "payment_required", "quota_exceeded", "insufficient_credits"]);

/** Greška s HTTP statusom: 429, 5xx i greške računa se ponavljaju kasnije (`privremena`). */
export class GreskaElevenLabs extends Error {
  // Bez parametarskog svojstva (`public status`): node --test (strip-only TS) ga ne podržava.
  status: number;
  kod: string;
  constructor(status: number, poruka: string, kod = "") { super(poruka); this.status = status; this.kod = kod; }
  /** Račun (plaćanje, znakovi), ne zahtjev: posao čeka dok se račun ne sredi. */
  get racun() { return KODOVI_RACUNA.has(this.kod); }
  get privremena() { return this.status === 429 || this.status >= 500 || this.racun; }
}

/** Poruka i kod iz ElevenLabs tijela greške (`{"detail": "…"}` ili `{"detail": {status, code, message}}`). */
export function razloziGresku(tijelo: string): { poruka: string; kod: string } {
  try {
    const d = JSON.parse(tijelo).detail;
    if (typeof d === "string") return { poruka: d, kod: "" };
    return { poruka: d?.message ?? tijelo, kod: String(d?.status ?? d?.code ?? "") };
  } catch { return { poruka: tijelo, kod: "" }; }
}

async function provjeri(r: Response, sto: string): Promise<Response> {
  if (r.ok) return r;
  const { poruka, kod } = razloziGresku((await r.text()).slice(0, 500));
  const tekst = KODOVI_RACUNA.has(kod)
    ? `${sto}: ElevenLabs račun je zaustavljen (${kod === "quota_exceeded" ? "potrošeni znakovi" : "neplaćena pretplata"}); posao čeka dok se ne sredi.`
    : `${sto}: HTTP ${r.status} ${poruka.slice(0, 300)}`;
  throw new GreskaElevenLabs(r.status, tekst, kod);
}

export async function izgovori(tekst: string, glasId: string, model: string, prethodni?: string): Promise<ArrayBuffer> {
  const r = await fetch(`${API}/text-to-speech/${encodeURIComponent(glasId)}?output_format=mp3_44100_128`, {
    method: "POST",
    headers: { "xi-api-key": env.ELEVENLABS_API_KEY, "content-type": "application/json" },
    body: JSON.stringify({ text: tekst, model_id: model, language_code: "hr", ...(prethodni ? { previous_text: prethodni } : {}) }),
  });
  return (await provjeri(r, "TTS")).arrayBuffer();
}

/** Rečenica s vremenom svakog znaka; vraća mp3 od znaka `od` do kraja. */
async function izgovoriOd(tekst: string, od: number, glasId: string, model: string): Promise<ArrayBuffer> {
  const r = await fetch(`${API}/text-to-speech/${encodeURIComponent(glasId)}/with-timestamps?output_format=mp3_44100_128`, {
    method: "POST",
    headers: { "xi-api-key": env.ELEVENLABS_API_KEY, "content-type": "application/json" },
    body: JSON.stringify({ text: tekst, model_id: model, language_code: "hr" }),
  });
  const j = (await (await provjeri(r, "TTS")).json()) as { audio_base64: string; alignment?: { character_start_times_seconds: number[] } };
  const mp3 = Uint8Array.from(atob(j.audio_base64), (c) => c.charCodeAt(0));
  const t = j.alignment?.character_start_times_seconds[od];
  if (t === undefined) throw new GreskaElevenLabs(422, "TTS: nema vremenskih oznaka za rez");
  return izrezi(mp3, t).slice().buffer;
}

/** Snimka teksta zadanim načinom (zvukovi-tekst.ts: naciniZa): model, „+kontekst” ili „+rez”. */
export async function snimi(tekst: string, glasId: string, nacin: string): Promise<ArrayBuffer> {
  const { model, dodatak } = razloziNacin(nacin);
  if (dodatak === "kontekst") return izgovori(tekst, glasId, model, KONTEKST);
  if (dodatak === "rez") {
    // Riječ malim početnim slovom unutar rečenice, inače bi je model naglasio kao naslov.
    const rijec = tekst.charAt(0).toLocaleLowerCase("hr") + tekst.slice(1);
    return izgovoriOd(NOSAC + rijec, NOSAC.length, glasId, model);
  }
  return izgovori(tekst, glasId, model);
}

export async function prepisi(mp3: ArrayBuffer, mime = "audio/mpeg"): Promise<string> {
  const f = new FormData();
  f.set("model_id", "scribe_v1");
  f.set("language_code", "hrv");
  f.set("tag_audio_events", "false");
  f.set("file", new Blob([mp3], { type: mime }), mime === "audio/wav" ? "zvuk.wav" : "zvuk.mp3");
  const r = await fetch(`${API}/speech-to-text`, { method: "POST", headers: { "xi-api-key": env.ELEVENLABS_API_KEY }, body: f });
  return String(((await (await provjeri(r, "STT")).json()) as { text?: string }).text ?? "").trim();
}

export interface GlasEL { voice_id: string; name: string; category?: string; labels?: Record<string, string>; preview_url?: string }

/** Glasovi računa (treba dozvolu voices_read); bez nje prazan popis, pa admin upisuje ID ručno. */
export async function glasovi(): Promise<GlasEL[]> {
  try {
    const r = await fetch(`${API}/voices`, { headers: { "xi-api-key": env.ELEVENLABS_API_KEY } });
    if (!r.ok) return [];
    return ((await r.json()) as { voices?: GlasEL[] }).voices ?? [];
  } catch { return []; }
}

export interface GlasKnjiznice {
  voice_id: string; name: string; gender: string | null; age: string | null; accent: string | null;
  description: string | null; use_case: string | null; usage_character_count_1y: number | null;
}

/** Hrvatski glasovi iz ElevenLabs Voice Libraryja; rade izravno preko voice_id, bez dodavanja na račun. */
export async function hrvatskiGlasovi(): Promise<GlasKnjiznice[]> {
  try {
    const r = await fetch(`${API}/shared-voices?language=hr&page_size=100&sort=usage_character_count_1y`, { headers: { "xi-api-key": env.ELEVENLABS_API_KEY } });
    if (!r.ok) return [];
    const v = ((await r.json()) as { voices?: (GlasKnjiznice & { language?: string })[] }).voices ?? [];
    return v.filter((g) => g.language === "hr");
  } catch { return []; }
}

/**
 * Instant Voice Clone (docs/klon-glasa.md): POST /v1/voices/add s uzorcima. Treba dozvolu `voices_write`
 * i plan sa `can_use_instant_voice_cloning`. Vraća voice_id.
 */
export async function napraviKlon(ime: string, opis: string, uzorci: { ime: string; mime: string; podaci: ArrayBuffer }[], ukloniSum: boolean): Promise<{ voice_id: string; requires_verification?: boolean }> {
  const f = new FormData();
  f.set("name", ime);
  f.set("description", opis);
  f.set("remove_background_noise", ukloniSum ? "true" : "false");
  f.set("labels", JSON.stringify({ language: "hr" }));
  for (const u of uzorci) f.append("files", new Blob([u.podaci], { type: u.mime }), u.ime);
  const r = await fetch(`${API}/voices/add`, { method: "POST", headers: { "xi-api-key": env.ELEVENLABS_API_KEY }, body: f });
  return (await (await provjeri(r, "Klon")).json()) as { voice_id: string; requires_verification?: boolean };
}

/** Briše glas s računa (oslobađa mjesto). 404 znači da ga već nema. */
export async function obrisiGlas(voiceId: string): Promise<void> {
  const r = await fetch(`${API}/voices/${encodeURIComponent(voiceId)}`, { method: "DELETE", headers: { "xi-api-key": env.ELEVENLABS_API_KEY } });
  if (r.status !== 404) await provjeri(r, "Brisanje glasa");
}

export interface Pretplata { tier: string; status?: string; character_count: number; character_limit: number; voice_slots_used: number; voice_limit: number; can_use_instant_voice_cloning: boolean; can_use_professional_voice_cloning: boolean }

/** Plan računa (dozvola `user_read`); null ako ključ to ne smije. */
export async function pretplata(): Promise<Pretplata | null> {
  try {
    const r = await fetch(`${API}/user/subscription`, { headers: { "xi-api-key": env.ELEVENLABS_API_KEY } });
    return r.ok ? ((await r.json()) as Pretplata) : null;
  } catch { return null; }
}

/** Zašto izgovor stoji (neplaćena pretplata, potrošeni znakovi) ili null ako je račun u redu. */
export function zastojRacuna(p: Pretplata | null): string | null {
  if (!p) return null;
  if (p.status && !["active", "trialing", "free"].includes(p.status)) return `pretplata nije plaćena (${p.status})`;
  if (p.character_limit > 0 && p.character_count >= p.character_limit) return "potrošeni su svi znakovi ovog mjeseca";
  return null;
}

let zadnjaPretplata: { kad: number; p: Pretplata | null } | null = null;

/** `pretplata()` s 5 min memorije po izolatu: za natpis na /admin/zvukovi bez poziva pri svakom otvaranju. */
export async function pretplataKes(): Promise<Pretplata | null> {
  if (zadnjaPretplata && Date.now() - zadnjaPretplata.kad < 5 * 60_000) return zadnjaPretplata.p;
  const p = await pretplata();
  zadnjaPretplata = { kad: Date.now(), p };
  return p;
}
