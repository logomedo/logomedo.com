// Upiti za zadatke (D1). Pravila verzija: dok aktivnu verziju nitko nije rješavao, uređuje se
// na mjestu; čim postoji rješavanje, spremanje otvara novu verziju (docs/zadaci.md).
import { env } from "cloudflare:workers";
import { adminEmails } from "../admin/sesija";
import { naredbeOsobneOrg } from "../org/osobna";
import type { AutorFiltar } from "../admin/vlasnistvo";
import { brojSlogova, izvediRimu } from "./rima";
import type { RijecGlasova } from "./listic-glas";
import { imaOkvir, normalizirajOkvir, type Okvir } from "../okviri";
import { normaliziraj, slikaUStilu, type RijecZadatka, type SlikeRijeci, type Sadrzaj, type Vrsta } from "./vrste";

const DB = () => env.DB;
/** Okvir u bazu: JSON, ili NULL kad ga nema. */
const okvirZaBazu = (x: unknown) => { const o = normalizirajOkvir(x); return imaOkvir(o) ? JSON.stringify(o) : null; };

export interface Podrucje { id: number; roditelj_id: number | null; naziv: string; slug: string }
export interface ZadatakRed {
  id: number; vrsta: Vrsta; podrucje_id: number | null; naslov: string; uputa: string | null; vidljivost: string;
  aktivna_verzija: number; autor: string; updated_at: string; rjesavanja: number; stil: string; okvir: string | null;
}
export interface Zadatak extends Omit<ZadatakRed, "okvir"> { sadrzaj: Sadrzaj; okvir: Okvir }

export async function podrucja(): Promise<Podrucje[]> {
  return (await DB().prepare("SELECT id, roditelj_id, naziv, slug FROM podrucja ORDER BY redoslijed, id").all<Podrucje>()).results;
}

/** Naziv „Područje › podpodručje”. */
export function nazivPodrucja(sva: Podrucje[], id: number | null): string {
  const p = sva.find((x) => x.id === id);
  if (!p) return "Bez područja";
  const r = sva.find((x) => x.id === p.roditelj_id);
  return r ? `${r.naziv} › ${p.naziv}` : p.naziv;
}

/**
 * Autor zadatka. Superadmin (ADMIN_EMAILS) dobiva redak 'admin' pri prvom spremanju;
 * logoped redak nastaje samo iz pozivnice, pa ga ovdje nema smisla stvarati.
 */
export async function korisnikId(email: string): Promise<number> {
  const e = email.toLowerCase();
  if (!adminEmails().has(e)) {
    const r = await DB().prepare("SELECT id FROM korisnici WHERE email = ?").bind(e).first<{ id: number }>();
    if (!r) throw new Error("korisnik nije u bazi (logoped nastaje iz pozivnice)");
    return r.id;
  }
  const db = DB();
  const [r] = await db.batch([
    db.prepare(
      `INSERT INTO korisnici (email, uloga) VALUES (?, 'admin')
       ON CONFLICT(email) DO UPDATE SET email = excluded.email RETURNING id`,
    ).bind(e),
    ...naredbeOsobneOrg(db, e),
  ]);
  return (r.results[0] as { id: number }).id;
}

const SQL_RIJECI = `SELECT r.id, r.rijec, r.rima AS rima_rucno, r.vrsta, (SELECT i.grupa FROM istoznacnice i WHERE i.rijec_id = r.id) AS grupa FROM rijeci r`;

type RijecRedak = { id: number; rijec: string; rima_rucno: string | null; vrsta: "rijec" | "znak"; grupa: number | null };

/** Stilovi za izbor u editoru zadatka. */
export async function stilovi(): Promise<{ kod: string; naziv: string }[]> {
  return (await DB().prepare("SELECT kod, naziv FROM stilovi WHERE aktivan = 1 ORDER BY id").all<{ kod: string; naziv: string }>()).results;
}

/**
 * Riječi s po jednom slikom za svaki stil (`slike[kod]`): odobrena, inače zadnji kandidat.
 * `slika` je slika u stilu `stil`; kad riječ u njemu nema sliku, uzima se drugi stil.
 */
async function sRijecima(rijeci: RijecRedak[], stil: string): Promise<RijecZadatka[]> {
  const { results } = await DB().prepare(
    `SELECT s.id, s.rijec_id, st.kod, s.status = 'odobrena' AS ok FROM slike s JOIN stilovi st ON st.id = s.stil_id
     WHERE s.status IN ('odobrena', 'kandidat') AND s.rijec_id IN (SELECT value FROM json_each(?))
     ORDER BY s.status = 'odobrena' DESC, s.id DESC`,
  ).bind(JSON.stringify(rijeci.map((r) => r.id))).all<{ id: number; rijec_id: number; kod: string; ok: number }>();
  const slike = new Map<number, SlikeRijeci>();
  for (const s of results) {
    const m = slike.get(s.rijec_id) ?? {};
    if (!(s.kod in m)) m[s.kod] = { src: `/admin/slika/${s.id}`, ok: !!s.ok };
    slike.set(s.rijec_id, m);
  }
  return rijeci.map((r) => {
    const m: SlikeRijeci = slike.get(r.id) ?? {};
    // Znak (slovo, brojka) nema sliku, rimu ni slogove: prikazuje se kao upisani znak.
    if (r.vrsta === "znak") return { id: r.id, rijec: r.rijec, rima: null, slogova: 0, slika: null, znak: true };
    return {
      id: r.id, rijec: r.rijec, rima: r.rima_rucno ?? izvediRimu(r.rijec), slogova: brojSlogova(r.rijec),
      slika: slikaUStilu(m, stil), slike: m, ...(r.grupa != null ? { grupa: r.grupa } : {}),
    };
  });
}

/** Sve aktivne riječi s rimom i slikama po stilu. */
export async function sveRijeci(stil = "ilustracija"): Promise<RijecZadatka[]> {
  const { results } = await DB().prepare(`${SQL_RIJECI} WHERE r.aktivna = 1 ORDER BY r.vrsta, r.rijec COLLATE NOCASE`).all<RijecRedak>();
  return sRijecima(results, stil);
}

export async function rijeciPoId(ids: number[], stil = "ilustracija"): Promise<RijecZadatka[]> {
  if (!ids.length) return [];
  const { results } = await DB().prepare(`${SQL_RIJECI} WHERE r.id IN (SELECT value FROM json_each(?))`).bind(JSON.stringify(ids)).all<RijecRedak>();
  return sRijecima(results, stil);
}

const SQL_ZADATAK = `SELECT z.id, z.vrsta, z.podrucje_id, z.naslov, z.uputa, z.vidljivost, z.aktivna_verzija, z.updated_at, z.stil, z.okvir,
    k.email AS autor, (SELECT COUNT(*) FROM rjesavanja r WHERE r.zadatak_id = z.id) AS rjesavanja
  FROM zadaci z JOIN korisnici k ON k.id = z.autor_id`;

// Vlasništvo (lib/admin/vlasnistvo.ts): `autor` je obavezan; null = superadmin (svi zadaci),
// broj = samo zadaci tog autora. Tuđi zadatak za logopeda izgleda kao nepostojeći.

export async function popis(autor: AutorFiltar): Promise<ZadatakRed[]> {
  return (await DB().prepare(`${SQL_ZADATAK} WHERE z.obrisan_at IS NULL AND (?1 IS NULL OR z.autor_id = ?1) ORDER BY z.updated_at DESC`)
    .bind(autor).all<ZadatakRed>()).results;
}

export async function zadatak(id: number, autor: AutorFiltar): Promise<Zadatak | null> {
  const z = await DB().prepare(`${SQL_ZADATAK} WHERE z.id = ?1 AND z.obrisan_at IS NULL AND (?2 IS NULL OR z.autor_id = ?2)`)
    .bind(id, autor).first<ZadatakRed>();
  if (!z) return null;
  const v = await DB().prepare("SELECT sadrzaj FROM zadatak_verzije WHERE zadatak_id = ? AND verzija = ?")
    .bind(id, z.aktivna_verzija).first<{ sadrzaj: string }>();
  return { ...z, sadrzaj: normaliziraj(z.vrsta, JSON.parse(v?.sadrzaj ?? "{}")), okvir: normalizirajOkvir(z.okvir) };
}

export async function stvori(autorId: number, vrsta: Vrsta, podrucjeId: number | null, naslov: string, uputa: string, sadrzaj: Sadrzaj): Promise<number> {
  const z = await DB().prepare(
    "INSERT INTO zadaci (autor_id, vrsta, podrucje_id, naslov, uputa) VALUES (?, ?, ?, ?, ?) RETURNING id",
  ).bind(autorId, vrsta, podrucjeId, naslov, uputa || null).first<{ id: number }>();
  await DB().prepare("INSERT INTO zadatak_verzije (zadatak_id, verzija, sadrzaj) VALUES (?, 1, ?)").bind(z!.id, JSON.stringify(sadrzaj)).run();
  return z!.id;
}

export interface Izmjena { naslov: string; uputa: string; podrucje_id: number | null; stil: string; sadrzaj: unknown; okvir?: unknown }

/** Spremi; vraća verziju u koju je spremljeno, null kad zadatka nema (ili je tuđi). */
export async function spremi(id: number, x: Izmjena, autor: AutorFiltar): Promise<number | null> {
  const z = await DB().prepare(
    `SELECT vrsta, aktivna_verzija, EXISTS (SELECT 1 FROM rjesavanja r WHERE r.zadatak_id = z.id AND r.verzija = z.aktivna_verzija) AS rjesavano
     FROM zadaci z WHERE id = ?1 AND obrisan_at IS NULL AND (?2 IS NULL OR autor_id = ?2)`,
  ).bind(id, autor).first<{ vrsta: Vrsta; aktivna_verzija: number; rjesavano: number }>();
  if (!z) return null;
  const sadrzaj = JSON.stringify(normaliziraj(z.vrsta, x.sadrzaj));
  const verzija = z.rjesavano ? z.aktivna_verzija + 1 : z.aktivna_verzija;
  await DB().batch([
    DB().prepare(
      `INSERT INTO zadatak_verzije (zadatak_id, verzija, sadrzaj) VALUES (?1, ?2, ?3)
       ON CONFLICT(zadatak_id, verzija) DO UPDATE SET sadrzaj = excluded.sadrzaj`,
    ).bind(id, verzija, sadrzaj),
    DB().prepare(
      `UPDATE zadaci SET naslov = ?, uputa = ?, podrucje_id = ?, aktivna_verzija = ?, updated_at = datetime('now'),
         stil = COALESCE((SELECT kod FROM stilovi WHERE kod = ?), stil), okvir = ? WHERE id = ?`,
    ).bind(x.naslov.slice(0, 200), x.uputa.slice(0, 400) || null, x.podrucje_id, verzija, x.stil, okvirZaBazu(x.okvir), id),
  ]);
  return verzija;
}

/** Meko brisanje; false kad zadatka nema (ili je tuđi). Već obrisan ostaje s prvim vremenom brisanja. */
export async function obrisi(id: number, autor: AutorFiltar): Promise<boolean> {
  return (await obrisiVise([id], autor)) > 0;
}

/** Meko brisanje više zadataka odjednom (s popisa); briše samo svoje. Vraća broj pogođenih. */
export async function obrisiVise(ids: number[], autor: AutorFiltar): Promise<number> {
  if (!ids.length) return 0;
  const r = await DB().prepare(
    `UPDATE zadaci SET obrisan_at = COALESCE(obrisan_at, datetime('now'))
     WHERE id IN (SELECT value FROM json_each(?1)) AND (?2 IS NULL OR autor_id = ?2)`,
  ).bind(JSON.stringify(ids), autor).run();
  return r.meta.changes ?? 0;
}

/** Vraćanje iz koša; false kad zadatka nema (ili je tuđi). */
export async function vrati(id: number, autor: AutorFiltar): Promise<boolean> {
  const r = await DB().prepare("UPDATE zadaci SET obrisan_at = NULL WHERE id = ?1 AND (?2 IS NULL OR autor_id = ?2)").bind(id, autor).run();
  return (r.meta.changes ?? 0) > 0;
}

export interface ObrisaniRed { id: number; vrsta: Vrsta; naslov: string; obrisan_at: string }

export async function obrisani(autor: AutorFiltar): Promise<ObrisaniRed[]> {
  return (await DB().prepare(
    "SELECT id, vrsta, naslov, obrisan_at FROM zadaci WHERE obrisan_at IS NOT NULL AND (?1 IS NULL OR autor_id = ?1) ORDER BY obrisan_at DESC LIMIT 200",
  ).bind(autor).all<ObrisaniRed>()).results;
}

/** Za predloške po glasovima: glasovi kataloga i sve riječi sa slikom s pojavama glasova, abecedno. */
export async function zaListic(): Promise<{ glasovi: { id: number; oznaka: string }[]; rijeci: RijecGlasova[] }> {
  const [g, r] = await DB().batch([
    DB().prepare("SELECT id, oznaka FROM glasovi ORDER BY redoslijed"),
    DB().prepare(`SELECT r.id, r.rijec, r.rima AS rima_rucno, (SELECT i.grupa FROM istoznacnice i WHERE i.rijec_id = r.id) AS grupa, (SELECT json_group_array(json_array(rg.glas_id, rg.pozicija)) FROM rijec_glas rg WHERE rg.rijec_id = r.id) AS g
      FROM rijeci r WHERE r.aktivna = 1 AND r.vrsta = 'rijec'
        AND EXISTS (SELECT 1 FROM slike s WHERE s.rijec_id = r.id AND s.status IN ('odobrena', 'kandidat'))
      ORDER BY r.rijec COLLATE NOCASE`),
  ]);
  return {
    glasovi: g.results as { id: number; oznaka: string }[],
    rijeci: (r.results as { id: number; rijec: string; rima_rucno: string | null; grupa: number | null; g: string }[])
      .map((x) => ({ id: x.id, rijec: x.rijec, rima: x.rima_rucno ?? izvediRimu(x.rijec), grupa: x.grupa, g: JSON.parse(x.g) })),
  };
}

/** Pojave glasova po riječi (`rijec_glas`): id riječi → [id glasa, pozicija][]. Za birač slika „po glasovima”. */
export async function glasoviRijeci(): Promise<Record<number, [number, string][]>> {
  const r = await DB().prepare("SELECT rijec_id, glas_id, pozicija FROM rijec_glas").all<{ rijec_id: number; glas_id: number; pozicija: string }>();
  const out: Record<number, [number, string][]> = {};
  for (const x of r.results) (out[x.rijec_id] ??= []).push([x.glas_id, x.pozicija]);
  return out;
}

/** Logopedski mod korisnika (/admin/postavke); korisnik kojeg još nema u bazi dobiva zadano (uključeno). */
export async function logopedskiMod(email: string): Promise<boolean> {
  const r = await DB().prepare("SELECT logopedski_mod FROM korisnici WHERE email = ?").bind(email.toLowerCase()).first<{ logopedski_mod: number }>();
  return r ? r.logopedski_mod === 1 : true;
}

export async function postaviLogopedskiMod(email: string, ukljucen: boolean) {
  const e = email.toLowerCase();
  // Redak 'admin' smije nastati samo za superadmina; ostali samo mijenjaju postojeći.
  if (!adminEmails().has(e)) {
    await DB().prepare("UPDATE korisnici SET logopedski_mod = ? WHERE email = ?").bind(ukljucen ? 1 : 0, e).run();
    return;
  }
  const db = DB();
  await db.batch([
    db.prepare(
      `INSERT INTO korisnici (email, uloga, logopedski_mod) VALUES (?, 'admin', ?)
       ON CONFLICT(email) DO UPDATE SET logopedski_mod = excluded.logopedski_mod`,
    ).bind(e, ukljucen ? 1 : 0),
    ...naredbeOsobneOrg(db, e),
  ]);
}
