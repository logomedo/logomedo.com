// Prijateljstva (docs/organizacije/, S5, odluke 7, 9, 13, 500+): obostrana veza dvaju korisnika, jedan
// redak po paru (`prijateljstva_par`). Zahtjev → prihvati / odbij; pošiljatelj ga može povući, a svaka
// strana ukloniti prihvaćeno. Odbijeni zahtjev isti pošiljatelj ne ponavlja ODBIJENO_DANA dana.
// Prijateljstvo samo otvara zbirke „prijatelji” (pravilo u pristup.ts, gledatelja puni baza.ts) i ne daje
// članstvo. E-mail se ovdje nikad ne čita ni ne vraća: drugi vide ime i ime profila.
import { env } from "cloudflare:workers";
import { jePrivremeniHandle } from "./handle.ts";
import { smijeVidjetiProfil, type Gledatelj } from "./pristup.ts";

/** Odbijeni zahtjev isti pošiljatelj smije ponoviti tek nakon toliko dana (odluka 7, potvrđeno u 501). */
export const ODBIJENO_DANA = 30;

export type StanjePrijateljstva =
  | { vrsta: "nista" }
  | { vrsta: "poslan"; id: number }
  | { vrsta: "dolazni"; id: number }
  | { vrsta: "prijatelji"; id: number }
  /** Moj zahtjev je odbijen; `ponovoOd` = kad smijem opet (SQLite vrijeme, UTC). */
  | { vrsta: "odbijen"; id: number; ponovoOd: string };

export type Ishod = { ok: true; stanje: StanjePrijateljstva["vrsta"] } | { ok: false; status: 400 | 404 | 429; greska: string };
const ne = (status: 400 | 404 | 429, greska: string) => ({ ok: false as const, status, greska });
const NEMA = ne(404, "Nema tog zahtjeva.");

/** Vrijeme u obliku kao SQLite `datetime('now')` (UTC), da usporedbe s `created_at` budu točne. */
export const sqlVrijeme = (d: Date) => d.toISOString().slice(0, 19).replace("T", " ");
const plusDana = (sql: string, dana: number) => sqlVrijeme(new Date(Date.parse(sql.replace(" ", "T") + "Z") + dana * 86_400_000));

interface Redak { id: number; od_id: number; za_id: number; status: "zahtjev" | "prihvaceno" | "odbijeno"; odgovoreno_at: string | null }

async function redakPara(a: number, b: number, db: D1Database): Promise<Redak | null> {
  return db.prepare(
    `SELECT id, od_id, za_id, status, odgovoreno_at FROM prijateljstva
     WHERE min(od_id, za_id) = min(?1, ?2) AND max(od_id, za_id) = max(?1, ?2)`,
  ).bind(a, b).first<Redak>();
}

function stanjeIzRetka(ja: number, r: Redak | null): StanjePrijateljstva {
  if (!r) return { vrsta: "nista" };
  if (r.status === "prihvaceno") return { vrsta: "prijatelji", id: r.id };
  if (r.status === "zahtjev") return r.od_id === ja ? { vrsta: "poslan", id: r.id } : { vrsta: "dolazni", id: r.id };
  // Odbijeno: pošiljatelj vidi da nije prihvaćen; onaj koji je odbio vidi kao da ničega nema (smije poslati svoj).
  if (r.od_id === ja) return { vrsta: "odbijen", id: r.id, ponovoOd: plusDana(r.odgovoreno_at ?? "1970-01-01 00:00:00", ODBIJENO_DANA) };
  return { vrsta: "nista" };
}

/** Stanje između mene i drugog korisnika (za gumb na profilu). */
export async function stanjePrijateljstva(ja: number, drugi: number, db: D1Database = env.DB): Promise<StanjePrijateljstva> {
  if (ja === drugi) return { vrsta: "nista" };
  return stanjeIzRetka(ja, await redakPara(ja, drugi, db));
}

/**
 * Smijem li poslati zahtjev tom korisniku: njegov profil mi je vidljiv kao običnom korisniku (javan, ili sam
 * član ili prijatelj njegove osobne organizacije) ili smo članovi iste organizacije. Superadmin ovdje nema
 * prednost (odluka 502): skriven profil ostaje skriven i za zahtjeve.
 */
async function smijeZatraziti(g: Gledatelj, zaId: number, db: D1Database): Promise<boolean> {
  const o = await db.prepare(
    `SELECT o.id, o.handle, o.obrisan_at, k.javni_profil, k.aktivan FROM korisnici k
     JOIN organizacije o ON o.osobna_korisnik_id = k.id WHERE k.id = ?`,
  ).bind(zaId).first<{ id: number; handle: string; obrisan_at: string | null; javni_profil: number; aktivan: number }>();
  if (!o || o.aktivan !== 1) return false;
  const obican: Gledatelj = { ...g, superadmin: false };
  if (smijeVidjetiProfil(obican, {
    org_id: o.id, javni: o.javni_profil === 1, izabran_handle: !jePrivremeniHandle(o.handle), vlasnik_aktivan: true,
    org_obrisan_at: o.obrisan_at,
  })) return true;
  return !!(await db.prepare(
    `SELECT 1 FROM clanstva a JOIN clanstva b ON b.org_id = a.org_id JOIN organizacije o ON o.id = a.org_id
     WHERE a.korisnik_id = ? AND b.korisnik_id = ? AND o.obrisan_at IS NULL`,
  ).bind(g.korisnikId, zaId).first());
}

/**
 * Pošalji zahtjev. Dvostruki zahtjev ne radi ništa; unakrsni (drugi je meni već poslao) = prihvaćeno.
 * Nedopušteno i nepostojeće je 404 (odluka 14); odbijeni prije roka 429.
 */
export async function posaljiZahtjev(g: Gledatelj, zaId: number, sada = new Date(), db: D1Database = env.DB): Promise<Ishod> {
  const ja = g.korisnikId;
  if (ja == null || !Number.isInteger(zaId) || zaId <= 0) return ne(404, "Nema tog logopeda.");
  if (ja === zaId) return ne(400, "Ne možeš sam sebi poslati zahtjev.");
  const t = sqlVrijeme(sada);
  let provjereno = false;
  for (let pokusaj = 0; pokusaj < 2; pokusaj++) {
    const r = await redakPara(ja, zaId, db);
    const s = stanjeIzRetka(ja, r);
    if (s.vrsta === "poslan" || s.vrsta === "prijatelji") return { ok: true, stanje: s.vrsta };
    // Unakrsni zahtjev prihvaća i kad mi je profil pošiljatelja skriven: on se javio prvi.
    if (s.vrsta === "dolazni") return odgovori(ja, s.id, "prihvati", sada, db);
    if (!provjereno && !(await smijeZatraziti(g, zaId, db))) return ne(404, "Nema tog logopeda.");
    provjereno = true;
    if (s.vrsta === "odbijen" && t < s.ponovoOd) {
      return ne(429, `Zahtjev nije prihvaćen. Novi možeš poslati nakon ${s.ponovoOd.slice(0, 10).split("-").reverse().join(". ")}.`);
    }
    if (r) {
      // Odbijeni (moj stari ili onaj koji sam ja odbio) postaje novi zahtjev od mene.
      const u = await db.prepare(
        `UPDATE prijateljstva SET od_id = ?1, za_id = ?2, status = 'zahtjev', created_at = ?3, odgovoreno_at = NULL
         WHERE id = ?4 AND status = 'odbijeno'`,
      ).bind(ja, zaId, t, r.id).run();
      if (u.meta.changes) return { ok: true, stanje: "poslan" };
      continue;
    }
    try {
      await db.prepare("INSERT INTO prijateljstva (od_id, za_id, status, created_at) VALUES (?, ?, 'zahtjev', ?)").bind(ja, zaId, t).run();
      return { ok: true, stanje: "poslan" };
    } catch (e) {
      // Utrka (oba istovremeno): redak para je već tu; drugi krug ga pročita.
      if (!/UNIQUE/i.test(String(e))) throw e;
    }
  }
  return ne(400, "Pokušaj ponovo.");
}

/** Primatelj prihvaća ili odbija dolazni zahtjev. */
export async function odgovori(
  ja: number | null, id: number, odgovor: "prihvati" | "odbij", sada = new Date(), db: D1Database = env.DB,
): Promise<Ishod> {
  if (ja == null) return NEMA;
  const status = odgovor === "prihvati" ? "prihvaceno" : "odbijeno";
  const r = await db.prepare(
    "UPDATE prijateljstva SET status = ?1, odgovoreno_at = ?2 WHERE id = ?3 AND za_id = ?4 AND status = 'zahtjev'",
  ).bind(status, sqlVrijeme(sada), id, ja).run();
  if (!r.meta.changes) return NEMA;
  return { ok: true, stanje: odgovor === "prihvati" ? "prijatelji" : "nista" };
}

/** Pošiljatelj povlači zahtjev na koji još nije odgovoreno (odbijeni se ne povlači: pamti rok, odluka 7). */
export async function povuci(ja: number | null, id: number, db: D1Database = env.DB): Promise<Ishod> {
  if (ja == null) return NEMA;
  const r = await db.prepare("DELETE FROM prijateljstva WHERE id = ? AND od_id = ? AND status = 'zahtjev'").bind(id, ja).run();
  return r.meta.changes ? { ok: true, stanje: "nista" } : NEMA;
}

/** Svaka strana uklanja prihvaćeno prijateljstvo; pristup zbirkama „prijatelji” nestaje odmah (odluka 13). */
export async function ukloni(ja: number | null, id: number, db: D1Database = env.DB): Promise<Ishod> {
  if (ja == null) return NEMA;
  const r = await db.prepare(
    "DELETE FROM prijateljstva WHERE id = ?1 AND status = 'prihvaceno' AND (od_id = ?2 OR za_id = ?2)",
  ).bind(id, ja).run();
  return r.meta.changes ? { ok: true, stanje: "nista" } : NEMA;
}

export interface Osoba {
  /** Redak prijateljstva (za gumbe). */
  id: number;
  korisnikId: number;
  ime: string;
  /** Ime profila (handle osobne organizacije); privremeni `k<id>` se ne prikazuje. */
  handle: string;
  privremeni: boolean;
  /** Kad je zahtjev poslan ili prihvaćen. */
  kad: string;
}

export interface Prijatelji { dolazni: Osoba[]; poslani: Osoba[]; prijatelji: Osoba[] }

/** Dolazni zahtjevi, moji poslani i prijatelji; samo aktivni korisnici, bez e-maila. */
export async function mojiPrijatelji(ja: number | null, db: D1Database = env.DB): Promise<Prijatelji> {
  const prazno: Prijatelji = { dolazni: [], poslani: [], prijatelji: [] };
  if (ja == null) return prazno;
  const { results } = await db.prepare(
    `SELECT p.id, p.od_id, p.status, COALESCE(p.odgovoreno_at, p.created_at) AS kad, k.id AS korisnik_id, k.ime, o.handle
     FROM prijateljstva p
     JOIN korisnici k ON k.id = CASE WHEN p.od_id = ?1 THEN p.za_id ELSE p.od_id END AND k.aktivan = 1
     JOIN organizacije o ON o.osobna_korisnik_id = k.id
     WHERE (p.od_id = ?1 OR p.za_id = ?1) AND p.status IN ('zahtjev', 'prihvaceno')
     ORDER BY kad DESC, p.id DESC`,
  ).bind(ja).all<{ id: number; od_id: number; status: string; kad: string; korisnik_id: number; ime: string | null; handle: string }>();
  for (const r of results) {
    const o: Osoba = {
      id: r.id, korisnikId: r.korisnik_id, ime: (r.ime ?? "").trim() || r.handle, handle: r.handle,
      privremeni: jePrivremeniHandle(r.handle), kad: r.kad,
    };
    if (r.status === "prihvaceno") prazno.prijatelji.push(o);
    else (r.od_id === ja ? prazno.poslani : prazno.dolazni).push(o);
  }
  prazno.prijatelji.sort((a, b) => a.ime.localeCompare(b.ime, "hr"));
  return prazno;
}

/** Broj dolaznih zahtjeva (traka). */
export async function brojDolaznih(ja: number | null, db: D1Database = env.DB): Promise<number> {
  if (ja == null) return 0;
  return (await db.prepare(
    `SELECT COUNT(*) AS n FROM prijateljstva p JOIN korisnici k ON k.id = p.od_id AND k.aktivan = 1
     WHERE p.za_id = ? AND p.status = 'zahtjev'`,
  ).bind(ja).first<number>("n")) ?? 0;
}

/** Korisnik vlasnik osobne organizacije s tim handleom (za zahtjev s profila), ili null. */
export async function vlasnikProfila(handle: string, db: D1Database = env.DB): Promise<number | null> {
  return (await db.prepare("SELECT osobna_korisnik_id AS id FROM organizacije WHERE handle = ? AND osobna_korisnik_id IS NOT NULL")
    .bind(handle.trim().toLowerCase()).first<number>("id")) ?? null;
}
