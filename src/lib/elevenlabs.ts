// ElevenLabs: TTS (izgovor) i Scribe STT (automatska provjera). Ključevi iz api_kljucevi (lib/kljucevi.ts,
// docs/kljucevi.md): rotacija i opseg po korisniku; bez ijednog u tablici secret ELEVENLABS_API_KEY.
import { blokiraj, kljuceviElevenLabs, zabiljeziUpotrebu, type Za } from "./kljucevi";
import { izrezi } from "./mp3";
import { KONTEKST, NOSAC, razloziNacin } from "./zvukovi-tekst";

const API = "https://api.elevenlabs.io/v1";

/** Naš kod: svi ključevi za opseg su blokirani nakon grešaka računa. */
export const KLJUCEVI_BLOKIRANI = "kljucevi_blokirani";

/**
 * Kodovi (`detail.status`/`detail.code`) kad ElevenLabs odbije zbog računa, ne zbog zahtjeva: neplaćena
 * pretplata (401 payment_issue, 5. 12. 2026.), potrošeni znakovi ili neispravan (opozvan) ključ. Ključ se
 * tada blokira i probaj sljedeći; prođu kad se račun sredi ili ključ zamijeni.
 */
const KODOVI_RACUNA = new Set(["payment_issue", "payment_required", "quota_exceeded", "insufficient_credits", "invalid_api_key", KLJUCEVI_BLOKIRANI]);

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

function opisRacuna(kod: string) {
  return kod === "quota_exceeded" ? "račun je potrošio znakove" : kod === "invalid_api_key" ? "ključ nije ispravan ili je opozvan"
    : "pretplata nije plaćena";
}

async function provjeri(r: Response, sto: string): Promise<Response> {
  if (r.ok) return r;
  const { poruka, kod } = razloziGresku((await r.text()).slice(0, 500));
  const tekst = KODOVI_RACUNA.has(kod) ? `${sto}: ElevenLabs ${opisRacuna(kod)}; posao čeka dok se ne sredi.` : `${sto}: HTTP ${r.status} ${poruka.slice(0, 300)}`;
  throw new GreskaElevenLabs(r.status, tekst, kod);
}

/**
 * Poziv s rotacijom: ključevi redom (lib/kljucevi.ts); greška računa blokira ključ i probaj sljedeći.
 * Prazan popis ili svi pali = greška računa (privremena), posao čeka.
 */
async function zovi(put: string, init: RequestInit, sto: string, za: Za = {}): Promise<Response> {
  const kljucevi = await kljuceviElevenLabs(za);
  let zadnja = new GreskaElevenLabs(401, `${sto}: nema ElevenLabs ključa (svi blokirani ili isključeni, /admin/uprava/kljucevi); posao čeka.`, KLJUCEVI_BLOKIRANI);
  for (const k of kljucevi) {
    const r = await fetch(`${API}${put}`, { ...init, headers: { ...(init.headers as Record<string, string>), "xi-api-key": k.tajna } });
    try {
      await provjeri(r, sto);
    } catch (e) {
      if (!(e instanceof GreskaElevenLabs && e.racun)) throw e;
      await blokiraj(k.id, e.message);
      zadnja = e;
      continue;
    }
    await zabiljeziUpotrebu(k.id);
    return r;
  }
  throw zadnja;
}

export async function izgovori(tekst: string, glasId: string, model: string, prethodni?: string, za: Za = {}): Promise<ArrayBuffer> {
  const r = await zovi(`/text-to-speech/${encodeURIComponent(glasId)}?output_format=mp3_44100_128`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ text: tekst, model_id: model, language_code: "hr", ...(prethodni ? { previous_text: prethodni } : {}) }),
  }, "TTS", za);
  return r.arrayBuffer();
}

/** Rečenica s vremenom svakog znaka; vraća mp3 od znaka `od` do kraja. */
async function izgovoriOd(tekst: string, od: number, glasId: string, model: string, za: Za): Promise<ArrayBuffer> {
  const r = await zovi(`/text-to-speech/${encodeURIComponent(glasId)}/with-timestamps?output_format=mp3_44100_128`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ text: tekst, model_id: model, language_code: "hr" }),
  }, "TTS", za);
  const j = (await r.json()) as { audio_base64: string; alignment?: { character_start_times_seconds: number[] } };
  const mp3 = Uint8Array.from(atob(j.audio_base64), (c) => c.charCodeAt(0));
  const t = j.alignment?.character_start_times_seconds[od];
  if (t === undefined) throw new GreskaElevenLabs(422, "TTS: nema vremenskih oznaka za rez");
  return izrezi(mp3, t).slice().buffer;
}

/** Snimka teksta zadanim načinom (zvukovi-tekst.ts: naciniZa): model, „+kontekst” ili „+rez”. */
export async function snimi(tekst: string, glasId: string, nacin: string, za: Za = {}): Promise<ArrayBuffer> {
  const { model, dodatak } = razloziNacin(nacin);
  if (dodatak === "kontekst") return izgovori(tekst, glasId, model, KONTEKST, za);
  if (dodatak === "rez") {
    // Riječ malim početnim slovom unutar rečenice, inače bi je model naglasio kao naslov.
    const rijec = tekst.charAt(0).toLocaleLowerCase("hr") + tekst.slice(1);
    return izgovoriOd(NOSAC + rijec, NOSAC.length, glasId, model, za);
  }
  return izgovori(tekst, glasId, model, undefined, za);
}

export async function prepisi(mp3: ArrayBuffer, mime = "audio/mpeg", za: Za = {}): Promise<string> {
  const f = new FormData();
  f.set("model_id", "scribe_v1");
  f.set("language_code", "hrv");
  f.set("tag_audio_events", "false");
  f.set("file", new Blob([mp3], { type: mime }), mime === "audio/wav" ? "zvuk.wav" : "zvuk.mp3");
  const r = await zovi("/speech-to-text", { method: "POST", body: f }, "STT", za);
  return String(((await r.json()) as { text?: string }).text ?? "").trim();
}

export interface GlasEL { voice_id: string; name: string; category?: string; labels?: Record<string, string>; preview_url?: string }

/** Glasovi računa (treba dozvolu voices_read); bez nje prazan popis, pa admin upisuje ID ručno. */
export async function glasovi(): Promise<GlasEL[]> {
  try {
    const r = await zovi("/voices", {}, "Glasovi");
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
    const r = await zovi("/shared-voices?language=hr&page_size=100&sort=usage_character_count_1y", {}, "Glasovi");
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
  const r = await zovi("/voices/add", { method: "POST", body: f }, "Klon");
  return (await r.json()) as { voice_id: string; requires_verification?: boolean };
}

/** Briše glas s računa (oslobađa mjesto). 404 znači da ga već nema. */
export async function obrisiGlas(voiceId: string): Promise<void> {
  try { await zovi(`/voices/${encodeURIComponent(voiceId)}`, { method: "DELETE" }, "Brisanje glasa"); } catch (e) {
    if (!(e instanceof GreskaElevenLabs && e.status === 404)) throw e;
  }
}

export interface Pretplata { tier: string; status?: string; character_count: number; character_limit: number; voice_slots_used: number; voice_limit: number; can_use_instant_voice_cloning: boolean; can_use_professional_voice_cloning: boolean }

/** Plan računa (dozvola `user_read`) za zadani ključ ili prvi globalni; null ako ključ to ne smije. */
export async function pretplata(tajna?: string): Promise<Pretplata | null> {
  try {
    const t = tajna ?? (await kljuceviElevenLabs())[0]?.tajna;
    if (!t) return null;
    const r = await fetch(`${API}/user/subscription`, { headers: { "xi-api-key": t } });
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

let zadnjiZastoj: { kad: number; z: string | null } | null = null;

/**
 * Stoji li globalni izgovor (natpis na /admin/zvukovi): nema neblokiranog ključa, ili pretplata prvog nije
 * plaćena / znakovi su potrošeni. 5 min memorije po izolatu, bez poziva pri svakom otvaranju.
 */
export async function zastojIzgovora(): Promise<string | null> {
  if (zadnjiZastoj && Date.now() - zadnjiZastoj.kad < 5 * 60_000) return zadnjiZastoj.z;
  const [k] = await kljuceviElevenLabs();
  const z = k ? zastojRacuna(await pretplata(k.tajna)) : "nema ključa koji radi (svi blokirani ili isključeni)";
  zadnjiZastoj = { kad: Date.now(), z };
  return z;
}
