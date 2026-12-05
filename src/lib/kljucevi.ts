// API ključevi pružatelja (docs/kljucevi.md, migracija 0051): rotacija i opseg po korisniku/organizaciji.
// Odabir: najuži opseg koji IMA ključeve (korisnik → organizacija → globalno), unutar njega aktivni
// i neblokirani po prioritetu. Uži opseg nikad ne pada na širi (tuđi ključ ne plaća naš račun i obrnuto).
// Bez ijednog ključa u tablici: ElevenLabs uzima ELEVENLABS_API_KEY, Vertex runnerove postavke.
import { env } from "cloudflare:workers";

export type Pruzatelj = "elevenlabs" | "vertex";
export type Opseg = "globalno" | "organizacija" | "korisnik";
/** Za koga se zove: e-mail korisnika (zatražio posao) i, kad dođu organizacije, njen id. */
export interface Za { email?: string | null; organizacija?: string | null }

export interface ApiKljuc {
  id: number; pruzatelj: Pruzatelj; naziv: string; opseg: Opseg; opseg_id: string | null; tajna: string | null;
  zavrsetak: string | null; projekt: string | null; racun: string | null; prioritet: number; aktivan: number;
  blokiran_do: string | null; zadnja_greska: string | null; zadnja_greska_at: string | null; zadnja_upotreba_at: string | null;
  dodao: string; created_at: string;
}

/** Ključ za poziv: `id` null = rezervni iz okoline (ELEVENLABS_API_KEY). */
export interface Odabran { id: number | null; tajna: string; naziv: string }
/** `ceka`: opseg ima ključeve, ali su svi blokirani; runner vraća posao u red i čeka (ne pada na zadani projekt). */
export interface OdabranVertex { id: number; projekt: string; racun: string; ceka?: true }

/** Koliko se preskače ključ nakon greške računa (neplaćeno, znakovi, neispravan ključ). */
export const BLOKADA_MIN = 60;

const sada = () => new Date().toISOString().slice(0, 19).replace("T", " ");
const mail = (e?: string | null) => e?.trim().toLowerCase() || null;

// ── Šifriranje (AES-GCM, ključ iz secreta KLJUCEVI_TAJNA: base64 32 bajta) ───────────────────

async function aes(): Promise<CryptoKey> {
  const t = (env as { KLJUCEVI_TAJNA?: string }).KLJUCEVI_TAJNA;
  if (!t) throw new Error("Nema secreta KLJUCEVI_TAJNA (wrangler secret put KLJUCEVI_TAJNA, docs/kljucevi.md).");
  const sirovo = Uint8Array.from(atob(t), (c) => c.charCodeAt(0));
  if (sirovo.length !== 32) throw new Error("KLJUCEVI_TAJNA mora biti 32 bajta u base64.");
  return crypto.subtle.importKey("raw", sirovo, "AES-GCM", false, ["encrypt", "decrypt"]);
}

export async function sifriraj(cisto: string): Promise<string> {
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const ct = new Uint8Array(await crypto.subtle.encrypt({ name: "AES-GCM", iv }, await aes(), new TextEncoder().encode(cisto)));
  const sve = new Uint8Array(iv.length + ct.length);
  sve.set(iv); sve.set(ct, iv.length);
  return btoa(String.fromCharCode(...sve));
}

export async function desifriraj(sifrat: string): Promise<string> {
  const b = Uint8Array.from(atob(sifrat), (c) => c.charCodeAt(0));
  return new TextDecoder().decode(await crypto.subtle.decrypt({ name: "AES-GCM", iv: b.slice(0, 12) }, await aes(), b.slice(12)));
}

// ── Odabir ───────────────────────────────────────────────────────────────────────────────────

/** Ključevi najužeg opsega koji ih ima za `za`, redom kojim se probaju (blokirani i isključeni izostavljeni). */
export async function kandidati(pruzatelj: Pruzatelj, za: Za = {}): Promise<ApiKljuc[]> {
  const email = mail(za.email), org = za.organizacija?.trim() || null;
  const { results } = await env.DB.prepare(
    `SELECT * FROM api_kljucevi WHERE pruzatelj = ? AND aktivan = 1 AND (
       opseg = 'globalno' OR (opseg = 'korisnik' AND opseg_id = ?) OR (opseg = 'organizacija' AND opseg_id = ?))
     ORDER BY prioritet DESC, id DESC`,
  ).bind(pruzatelj, email, org).all<ApiKljuc>();
  const opseg = (["korisnik", "organizacija", "globalno"] as const).find((o) => results.some((k) => k.opseg === o));
  const t = sada();
  return results.filter((k) => k.opseg === opseg && !(k.blokiran_do && k.blokiran_do > t));
}

/** Ima li `za` ijedan aktivan ključ u tablici (i blokiran)? Ako nema, vrijedi rezervni iz okoline. */
async function imaIkoji(pruzatelj: Pruzatelj, za: Za): Promise<boolean> {
  const r = await env.DB.prepare(
    `SELECT 1 FROM api_kljucevi WHERE pruzatelj = ? AND aktivan = 1 AND (opseg = 'globalno' OR (opseg = 'korisnik' AND opseg_id = ?)
       OR (opseg = 'organizacija' AND opseg_id = ?)) LIMIT 1`,
  ).bind(pruzatelj, mail(za.email), za.organizacija?.trim() || null).first();
  return r !== null;
}

/** ElevenLabs ključevi za poziv, redom. Prazno = svi blokirani (posao čeka). */
export async function kljuceviElevenLabs(za: Za = {}): Promise<Odabran[]> {
  if (!(await imaIkoji("elevenlabs", za))) {
    const t = env.ELEVENLABS_API_KEY;
    return t ? [{ id: null, tajna: t, naziv: "ELEVENLABS_API_KEY" }] : [];
  }
  const k = await kandidati("elevenlabs", za);
  return Promise.all(k.map(async (x) => ({ id: x.id, tajna: await desifriraj(x.tajna!), naziv: x.naziv })));
}

/** Vertex za posao runnera; null = runnerove zadane postavke (VERTEX_PROJECT/VERTEX_ACCOUNT). */
export async function vertexZa(za: Za = {}): Promise<OdabranVertex | null> {
  const [k] = await kandidati("vertex", za);
  if (k) return { id: k.id, projekt: k.projekt!, racun: k.racun! };
  if (!(await imaIkoji("vertex", za))) return null;
  // Svi blokirani: iz najužeg opsega onaj koji se najranije odblokira, s `ceka`.
  const b = await env.DB.prepare(
    `SELECT id, projekt, racun FROM api_kljucevi WHERE pruzatelj = 'vertex' AND aktivan = 1 AND (opseg = 'globalno'
       OR (opseg = 'korisnik' AND opseg_id = ?) OR (opseg = 'organizacija' AND opseg_id = ?))
     ORDER BY CASE opseg WHEN 'korisnik' THEN 0 WHEN 'organizacija' THEN 1 ELSE 2 END, blokiran_do LIMIT 1`,
  ).bind(mail(za.email), za.organizacija?.trim() || null).first<{ id: number; projekt: string; racun: string }>();
  return { ...b!, ceka: true };
}

// ── Stanje nakon poziva ──────────────────────────────────────────────────────────────────────

export async function zabiljeziUpotrebu(id: number | null) {
  if (id === null) return;
  await env.DB.prepare("UPDATE api_kljucevi SET zadnja_upotreba_at = ? WHERE id = ?").bind(sada(), id).run();
}

/** Greška računa: ključ se preskače BLOKADA_MIN minuta, sljedeći preuzima. */
export async function blokiraj(id: number | null, greska: string, minuta = BLOKADA_MIN) {
  if (id === null) return;
  const do_ = new Date(Date.now() + minuta * 60_000).toISOString().slice(0, 19).replace("T", " ");
  await env.DB.prepare("UPDATE api_kljucevi SET blokiran_do = ?, zadnja_greska = ?, zadnja_greska_at = ? WHERE id = ?")
    .bind(do_, greska.slice(0, 300), sada(), id).run();
}

// ── Uprava (/admin/uprava/kljucevi) ──────────────────────────────────────────────────────────

export async function svi(): Promise<ApiKljuc[]> {
  const { results } = await env.DB.prepare(
    "SELECT * FROM api_kljucevi ORDER BY pruzatelj, opseg = 'globalno' DESC, opseg, opseg_id, prioritet DESC, id DESC",
  ).all<ApiKljuc>();
  return results;
}

export interface NoviKljuc {
  pruzatelj: string; naziv: string; opseg: string; opsegId: string; tajna: string; projekt: string; racun: string; prioritet: string;
}

export async function dodaj(u: NoviKljuc, dodao: string): Promise<{ ok: true; id: number } | { ok: false; greska: string }> {
  if (u.pruzatelj !== "elevenlabs" && u.pruzatelj !== "vertex") return { ok: false, greska: "Nepoznat pružatelj." };
  const naziv = u.naziv.trim().slice(0, 80);
  if (!naziv) return { ok: false, greska: "Upiši naziv (npr. „ElevenLabs Starter, prosinac”)." };
  if (u.opseg !== "globalno" && u.opseg !== "korisnik" && u.opseg !== "organizacija") return { ok: false, greska: "Nepoznat opseg." };
  const opsegId = u.opseg === "globalno" ? null : u.opseg === "korisnik" ? mail(u.opsegId) : u.opsegId.trim() || null;
  if (u.opseg !== "globalno" && !opsegId) return { ok: false, greska: u.opseg === "korisnik" ? "Upiši e-mail korisnika." : "Upiši id organizacije." };
  if (u.opseg === "korisnik" && !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(opsegId!)) return { ok: false, greska: "E-mail korisnika nije ispravan." };
  const prioritet = Number(u.prioritet || 0);
  if (!Number.isInteger(prioritet) || Math.abs(prioritet) > 1000) return { ok: false, greska: "Prioritet je cijeli broj od -1000 do 1000." };
  let tajna: string | null = null, zavrsetak: string | null = null, projekt: string | null = null, racun: string | null = null;
  if (u.pruzatelj === "elevenlabs") {
    const t = u.tajna.trim();
    if (t.length < 20 || /\s/.test(t)) return { ok: false, greska: "ElevenLabs ključ nije ispravan (sk_…)." };
    tajna = await sifriraj(t); zavrsetak = t.slice(-4);
  } else {
    projekt = u.projekt.trim(); racun = mail(u.racun);
    if (!/^[a-z][a-z0-9-]{4,62}$/.test(projekt)) return { ok: false, greska: "GCP projekt nije ispravan (mala slova, brojke, crtice)." };
    if (!racun || !racun.includes("@")) return { ok: false, greska: "Upiši gcloud račun (e-mail ili service account)." };
  }
  const r = await env.DB.prepare(
    `INSERT INTO api_kljucevi (pruzatelj, naziv, opseg, opseg_id, tajna, zavrsetak, projekt, racun, prioritet, dodao)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?) RETURNING id`,
  ).bind(u.pruzatelj, naziv, u.opseg, opsegId, tajna, zavrsetak, projekt, racun, prioritet, dodao).first<{ id: number }>();
  return { ok: true, id: r!.id };
}

export async function postaviAktivan(id: number, aktivan: boolean): Promise<boolean> {
  const r = await env.DB.prepare("UPDATE api_kljucevi SET aktivan = ? WHERE id = ?").bind(aktivan ? 1 : 0, id).run();
  return r.meta.changes > 0;
}

/** Ručno skidanje blokade (nakon plaćanja). */
export async function odblokiraj(id: number): Promise<boolean> {
  const r = await env.DB.prepare("UPDATE api_kljucevi SET blokiran_do = NULL WHERE id = ?").bind(id).run();
  return r.meta.changes > 0;
}

export async function obrisi(id: number): Promise<boolean> {
  const r = await env.DB.prepare("DELETE FROM api_kljucevi WHERE id = ?").bind(id).run();
  return r.meta.changes > 0;
}

export async function prioritet(id: number, p: number): Promise<boolean> {
  if (!Number.isInteger(p) || Math.abs(p) > 1000) return false;
  const r = await env.DB.prepare("UPDATE api_kljucevi SET prioritet = ? WHERE id = ?").bind(p, id).run();
  return r.meta.changes > 0;
}
