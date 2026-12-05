// Zbirke (docs/organizacije/, S4, odluke 2a, 11, 16, 400+): organizacija posjeduje zbirke zadataka i
// bilježnica s vidljivošću privatno / prijatelji / javno. Tko smije vidjeti i mijenjati odlučuje
// pristup.ts (`smijeVidjetiZbirku`, `smijePisati`); ovdje su samo upiti i provjera unosa.
// Nepostojeće i nedopušteno izgleda isto (404), a vidljivo bez prava pisanja je 403 (odluka 14).
import { env } from "cloudflare:workers";
import { normalizirajHandle } from "./handle.ts";
import { profilJavanSql } from "./baza.ts";
import { imaUlogu, smijePisati, smijeVidjetiZbirku, type Gledatelj, type Vidljivost } from "./pristup.ts";

export const NAZIV_MAX = 80;
export const OPIS_MAX = 500;
export const ADRESA_MAX = 60;
export const VIDLJIVOSTI: readonly Vidljivost[] = ["privatno", "prijatelji", "javno"];
export const NAZIV_VIDLJIVOSTI: Record<Vidljivost, string> = { privatno: "Privatno", prijatelji: "Prijatelji", javno: "Javno" };

/**
 * Adrese zbirke koje su rute pod `/admin/o/<handle>/` (odluka 11: `clanovi`) ili bi to mogle postati.
 * Zbirka ih ne smije zauzeti.
 */
export const REZERVIRANO_ZBIRKE: ReadonlySet<string> = new Set([
  "clanovi", "zahtjevi", "postavke", "zbirke", "nova", "novi", "uredi", "kopije", "prijatelji",
]);

export type Greska = { ok: false; status: 400 | 403 | 404; greska: string };
const ne = (status: 400 | 403 | 404, greska: string): Greska => ({ ok: false, status, greska });
const NEMA = ne(404, "Nema te zbirke.");
const NE_SMIJE = ne(403, "Nemaš pravo mijenjati ovu zbirku.");

const sredi = (t: unknown) => (typeof t === "string" ? t.replace(/\s+/g, " ").trim() : "");
const jeVidljivost = (v: unknown): v is Vidljivost => VIDLJIVOSTI.includes(v as Vidljivost);

/** Adresa iz naziva ili upisa: mala slova, bez dijakritika, samo slova, brojke i crtica. */
export function adresaZbirke(ulaz: string): string {
  return normalizirajHandle(ulaz).replace(/[^a-z0-9-]+/g, "-").replace(/-+/g, "-").replace(/^-|-$/g, "").slice(0, ADRESA_MAX).replace(/-$/, "");
}

/** null = ispravna; prima već sređenu adresu. */
export function provjeriAdresu(a: string): string | null {
  if (!a) return "Adresa mora imati barem jedno slovo ili brojku.";
  if (REZERVIRANO_ZBIRKE.has(a)) return "Ta adresa nije dostupna.";
  return null;
}

export interface ZbirkaRed {
  id: number;
  org_id: number;
  handle: string;
  naziv: string;
  opis: string | null;
  vidljivost: Vidljivost;
  autor_id: number;
  updated_at: string;
  obrisan_at: string | null;
  org_handle: string;
  org_obrisan_at: string | null;
  /** Naziv organizacije, za osobnu ime vlasnika (nikad e-mail). */
  org_ime: string;
  /** Profil organizacije je javan; bez toga je „javno” kao „privatno” (odluka 403). */
  profil_javan: number;
}

export const SQL_ZBIRKA = `SELECT z.id, z.org_id, z.handle, z.naziv, z.opis, z.vidljivost, z.autor_id, z.updated_at, z.obrisan_at,
    o.handle AS org_handle, o.obrisan_at AS org_obrisan_at, COALESCE(o.naziv, NULLIF(trim(k.ime), ''), o.handle) AS org_ime,
    ${profilJavanSql()} AS profil_javan
  FROM zbirke z JOIN organizacije o ON o.id = z.org_id LEFT JOIN korisnici k ON k.id = o.osobna_korisnik_id`;

const BROJEVI = `(SELECT COUNT(*) FROM zbirka_stavke s JOIN zadaci t ON t.id = s.zadatak_id AND t.obrisan_at IS NULL
      WHERE s.zbirka_id = z.id) AS zadataka,
    (SELECT COUNT(*) FROM zbirka_stavke s WHERE s.zbirka_id = z.id AND s.biljeznica_id IS NOT NULL) AS biljeznica`;

/** Zbirka po id-u s poljima za pristup (bez provjere prava). */
export const zbirkaPoId = (id: number, db: D1Database = env.DB) => db.prepare(`${SQL_ZBIRKA} WHERE z.id = ?`).bind(id).first<ZbirkaRed>();

/**
 * Zbirka za izmjenu: 404 ako je nema ili je gledatelj ne smije vidjeti, 403 ako vidi, a ne smije pisati.
 * Obrisanu vide samo Write/Admin i superadmin (odluka 106), pa je Read i ostalima 404.
 */
async function zaPisanje(id: number, g: Gledatelj, db: D1Database): Promise<ZbirkaRed | Greska> {
  const z = await zbirkaPoId(id, db);
  if (!z || !smijeVidjetiZbirku(g, z)) return NEMA;
  if (!smijePisati(g, z)) return NE_SMIJE;
  return z;
}
const jeGreska = (x: unknown): x is Greska => (x as Greska)?.ok === false;

export interface ZbirkaUPopisu extends ZbirkaRed { zadataka: number; biljeznica: number; pise: boolean }

/**
 * „Moje zbirke”: zbirke organizacija u kojima je gledatelj član (i superadmin samo svoje, ne sve).
 * Obrisane samo tamo gdje smije pisati (da ih može vratiti).
 */
export async function mojeZbirke(g: Gledatelj, db: D1Database = env.DB): Promise<{ zbirke: ZbirkaUPopisu[]; obrisane: ZbirkaUPopisu[] }> {
  const orgs = [...g.clanstva.keys()];
  if (!orgs.length) return { zbirke: [], obrisane: [] };
  const { results } = await db.prepare(
    `${SQL_ZBIRKA.replace("SELECT z.id", `SELECT ${BROJEVI}, z.id`)}
     WHERE z.org_id IN (SELECT value FROM json_each(?1)) AND o.obrisan_at IS NULL
     ORDER BY z.updated_at DESC, z.id DESC`,
  ).bind(JSON.stringify(orgs)).all<ZbirkaRed & { zadataka: number; biljeznica: number }>();
  const svi = results.filter((z) => smijeVidjetiZbirku(g, z)).map((z) => ({ ...z, pise: smijePisati(g, z) }));
  return { zbirke: svi.filter((z) => !z.obrisan_at), obrisane: svi.filter((z) => z.obrisan_at) };
}

/** Neobrisane zbirke u koje gledatelj smije dodavati (Write/Admin), za „Dodaj u zbirku”. */
export async function zbirkeZaDodavanje(g: Gledatelj, db: D1Database = env.DB): Promise<ZbirkaUPopisu[]> {
  return (await mojeZbirke(g, db)).zbirke.filter((z) => z.pise);
}

export interface Unos { naziv: unknown; opis: unknown; vidljivost: unknown; adresa?: unknown }
type Sredeno = { naziv: string; opis: string | null; vidljivost: Vidljivost };

function srediUnos(u: Unos): Sredeno | Greska {
  const naziv = sredi(u.naziv);
  if (!naziv) return ne(400, "Upiši naziv zbirke.");
  if ([...naziv].length > NAZIV_MAX) return ne(400, `Naziv može imati najviše ${NAZIV_MAX} znakova.`);
  const opis = sredi(u.opis);
  if ([...opis].length > OPIS_MAX) return ne(400, `Opis može imati najviše ${OPIS_MAX} znakova.`);
  if (!jeVidljivost(u.vidljivost)) return ne(400, "Odaberi tko vidi zbirku.");
  return { naziv, opis: opis || null, vidljivost: u.vidljivost };
}

/** Prva slobodna adresa u organizaciji: `osnova`, `osnova-2`, `osnova-3`… */
export async function slobodnaAdresa(orgId: number, osnova: string, osimId: number | null, db: D1Database): Promise<string> {
  const { results } = await db.prepare("SELECT handle FROM zbirke WHERE org_id = ? AND id IS NOT ?").bind(orgId, osimId).all<{ handle: string }>();
  const zauzete = new Set(results.map((r) => r.handle));
  if (!zauzete.has(osnova) && !REZERVIRANO_ZBIRKE.has(osnova)) return osnova;
  for (let i = 2; ; i++) {
    const kraj = `-${i}`;
    const a = osnova.slice(0, ADRESA_MAX - kraj.length).replace(/-$/, "") + kraj;
    if (!zauzete.has(a)) return a;
  }
}

/**
 * Nova zbirka u organizaciji (Write/Admin; osobna organizacija korisnika je zadana). Adresa nastaje iz
 * naziva i jedinstvena je u organizaciji. Autor = gledatelj (mora imati redak `korisnici`).
 */
export async function stvoriZbirku(
  g: Gledatelj, orgId: number, unos: Unos, db: D1Database = env.DB,
): Promise<{ ok: true; id: number; adresa: string; orgHandle: string } | Greska> {
  if (g.korisnikId == null) return ne(400, "Prvo spremi profil u Postavkama.");
  const org = await db.prepare("SELECT handle, obrisan_at FROM organizacije WHERE id = ?").bind(orgId)
    .first<{ handle: string; obrisan_at: string | null }>();
  if (!org || (!g.superadmin && !imaUlogu(g, orgId, "read"))) return ne(404, "Nema te organizacije.");
  if (!smijePisati(g, { org_id: orgId, org_obrisan_at: org.obrisan_at })) return ne(403, "Nemaš pravo dodavati zbirke ovoj organizaciji.");
  const s = srediUnos(unos);
  if (jeGreska(s)) return s;
  const adresa = await slobodnaAdresa(orgId, adresaZbirke(s.naziv) || "zbirka", null, db);
  const r = await db.prepare(
    `INSERT INTO zbirke (org_id, handle, naziv, opis, vidljivost, autor_id) VALUES (?, ?, ?, ?, ?, ?) RETURNING id`,
  ).bind(orgId, adresa, s.naziv, s.opis, s.vidljivost, g.korisnikId).first<{ id: number }>();
  return { ok: true, id: r!.id, adresa, orgHandle: org.handle };
}

/** Naziv, opis, vidljivost i (ako je upisana) adresa. Stara adresa se ne preusmjerava (kao handle, odluka 10). */
export async function urediZbirku(id: number, g: Gledatelj, unos: Unos, db: D1Database = env.DB): Promise<{ ok: true; adresa: string } | Greska> {
  const z = await zaPisanje(id, g, db);
  if (jeGreska(z)) return z;
  const s = srediUnos(unos);
  if (jeGreska(s)) return s;
  let adresa = z.handle;
  const upisana = sredi(unos.adresa);
  if (upisana && adresaZbirke(upisana) !== z.handle) {
    adresa = adresaZbirke(upisana);
    const greska = provjeriAdresu(adresa);
    if (greska) return ne(400, greska);
    const zauzeta = await db.prepare("SELECT 1 FROM zbirke WHERE org_id = ? AND handle = ? AND id != ?").bind(z.org_id, adresa, id).first();
    if (zauzeta) return ne(400, "Ta adresa je zauzeta u ovoj organizaciji.");
  }
  try {
    await db.prepare(
      "UPDATE zbirke SET naziv = ?, opis = ?, vidljivost = ?, handle = ?, updated_at = datetime('now') WHERE id = ?",
    ).bind(s.naziv, s.opis, s.vidljivost, adresa, id).run();
  } catch (e) {
    if (/UNIQUE/i.test(String(e))) return ne(400, "Ta adresa je zauzeta u ovoj organizaciji.");
    throw e;
  }
  return { ok: true, adresa };
}

/** Meko brisanje (odluka 16): stavke i zadaci ostaju; vidi je i vraća samo Write/Admin. */
export async function obrisiZbirku(id: number, g: Gledatelj, db: D1Database = env.DB): Promise<{ ok: true } | Greska> {
  const z = await zaPisanje(id, g, db);
  if (jeGreska(z)) return z;
  await db.prepare("UPDATE zbirke SET obrisan_at = datetime('now') WHERE id = ? AND obrisan_at IS NULL").bind(id).run();
  return { ok: true };
}

export async function vratiZbirku(id: number, g: Gledatelj, db: D1Database = env.DB): Promise<{ ok: true } | Greska> {
  const z = await zaPisanje(id, g, db);
  if (jeGreska(z)) return z;
  await db.prepare("UPDATE zbirke SET obrisan_at = NULL, updated_at = datetime('now') WHERE id = ?").bind(id).run();
  return { ok: true };
}

export type VrstaStavke = "zadatak" | "biljeznica";

/**
 * Dodaj zadatke ili bilježnice na kraj zbirke. Stavka mora biti iz organizacije zbirke (svoja; tuđe
 * ide kroz kopiju, S7) i ne smije biti obrisana; ostale se preskaču. Već dodane se ne ponavljaju.
 * Vraća broj novih stavki.
 */
export async function dodajStavke(
  id: number, g: Gledatelj, vrsta: VrstaStavke, ids: readonly number[], db: D1Database = env.DB,
): Promise<{ ok: true; dodano: number } | Greska> {
  const z = await zaPisanje(id, g, db);
  if (jeGreska(z)) return z;
  if (z.obrisan_at) return ne(400, "Zbirka je obrisana; prvo je vrati.");
  const cisti = [...new Set(ids.filter((n) => Number.isInteger(n) && n > 0))];
  if (!cisti.length) return { ok: true, dodano: 0 };
  const [tablica, stupac, obrisan] = vrsta === "zadatak" ? ["zadaci", "zadatak_id", "AND x.obrisan_at IS NULL"] : ["biljeznice", "biljeznica_id", ""];
  // Redoslijed: iza zadnje stavke, redom kako su id-ovi poslani.
  const r = await db.prepare(
    `INSERT INTO zbirka_stavke (zbirka_id, ${stupac}, redoslijed)
     SELECT ?1, x.id, (SELECT COALESCE(MAX(redoslijed), 0) FROM zbirka_stavke WHERE zbirka_id = ?1) + j.key + 1
     FROM json_each(?2) j JOIN ${tablica} x ON x.id = j.value
     WHERE x.org_id = ?3 ${obrisan}
     ON CONFLICT DO NOTHING`,
  ).bind(id, JSON.stringify(cisti), z.org_id).run();
  const dodano = r.meta.changes ?? 0;
  if (dodano) await db.prepare("UPDATE zbirke SET updated_at = datetime('now') WHERE id = ?").bind(id).run();
  return { ok: true, dodano };
}

/** Makni stavku (redak `zbirka_stavke`) iz zbirke; zadatak ili bilježnica ostaju gdje su bili. */
export async function makniStavku(id: number, g: Gledatelj, stavkaId: number, db: D1Database = env.DB): Promise<{ ok: true } | Greska> {
  const z = await zaPisanje(id, g, db);
  if (jeGreska(z)) return z;
  await db.batch([
    db.prepare("DELETE FROM zbirka_stavke WHERE id = ? AND zbirka_id = ?").bind(stavkaId, id),
    db.prepare("UPDATE zbirke SET updated_at = datetime('now') WHERE id = ?").bind(id),
  ]);
  return { ok: true };
}

/**
 * Novi redoslijed: `stavke` su id-ovi redaka `zbirka_stavke` redom; tuđi id-ovi se ne diraju, a
 * nenavedene stavke idu iza navedenih, u starom poretku.
 */
export async function posloziStavke(id: number, g: Gledatelj, stavke: readonly number[], db: D1Database = env.DB): Promise<{ ok: true } | Greska> {
  const z = await zaPisanje(id, g, db);
  if (jeGreska(z)) return z;
  const { results } = await db.prepare("SELECT id FROM zbirka_stavke WHERE zbirka_id = ? ORDER BY redoslijed, id").bind(id).all<{ id: number }>();
  const postojece = results.map((r) => r.id);
  const skup = new Set(postojece);
  const navedene = [...new Set(stavke)].filter((s) => skup.has(s));
  const redom = [...navedene, ...postojece.filter((s) => !navedene.includes(s))];
  await db.batch([
    ...redom.map((s, i) => db.prepare("UPDATE zbirka_stavke SET redoslijed = ? WHERE id = ?").bind(i + 1, s)),
    db.prepare("UPDATE zbirke SET updated_at = datetime('now') WHERE id = ?").bind(id),
  ]);
  return { ok: true };
}

export interface Stavka {
  /** Redak `zbirka_stavke`. */
  id: number;
  vrsta: VrstaStavke;
  /** Zadatak ili bilježnica. */
  cilj_id: number;
  naslov: string;
  /** Zadatak: vrsta zadatka (`odabir`…); bilježnica: null. */
  vrsta_zadatka: string | null;
  /** Bilježnica: broj zadataka u njoj. */
  zadataka: number | null;
}

export interface Zbirka {
  zbirka: ZbirkaRed;
  stavke: Stavka[];
  /** Gledatelj smije mijenjati zbirku (Write/Admin, superadmin). */
  pise: boolean;
}

/**
 * Zbirka po adresi organizacije i zbirke, ili null (= 404) kad je nema ili je gledatelj ne smije
 * vidjeti. Obrisani zadaci se ne prikazuju (ostaju stavke, pa ih „Vrati” u Zadacima vraća i ovdje).
 */
export async function ucitajZbirku(orgHandle: string, adresa: string, g: Gledatelj, db: D1Database = env.DB): Promise<Zbirka | null> {
  const o = orgHandle.trim().toLowerCase(), a = adresa.trim().toLowerCase();
  if (!o || !a || o.length > 60 || a.length > ADRESA_MAX) return null;
  const z = await db.prepare(`${SQL_ZBIRKA} WHERE o.handle = ? AND z.handle = ?`).bind(o, a).first<ZbirkaRed>();
  if (!z || !smijeVidjetiZbirku(g, z)) return null;
  const { results } = await db.prepare(
    `SELECT s.id, CASE WHEN s.zadatak_id IS NOT NULL THEN 'zadatak' ELSE 'biljeznica' END AS vrsta,
       COALESCE(s.zadatak_id, s.biljeznica_id) AS cilj_id, COALESCE(t.naslov, b.naslov, '') AS naslov,
       t.vrsta AS vrsta_zadatka,
       CASE WHEN b.id IS NULL THEN NULL ELSE (SELECT COUNT(*) FROM biljeznica_zadaci bz WHERE bz.biljeznica_id = b.id) END AS zadataka
     FROM zbirka_stavke s
     LEFT JOIN zadaci t ON t.id = s.zadatak_id
     LEFT JOIN biljeznice b ON b.id = s.biljeznica_id
     WHERE s.zbirka_id = ? AND (t.id IS NOT NULL AND t.obrisan_at IS NULL OR b.id IS NOT NULL)
     ORDER BY s.redoslijed, s.id`,
  ).bind(z.id).all<Stavka>();
  return { zbirka: z, stavke: results, pise: smijePisati(g, z) };
}

/** Zadaci i bilježnice organizacije zbirke koji još nisu u njoj (za „Dodaj”); samo za one koji pišu. */
export async function kandidatiZaZbirku(z: ZbirkaRed, db: D1Database = env.DB): Promise<{ zadaci: { id: number; naslov: string; vrsta: string }[]; biljeznice: { id: number; naslov: string }[] }> {
  const [t, b] = await db.batch([
    db.prepare(
      `SELECT id, naslov, vrsta FROM zadaci WHERE org_id = ?1 AND obrisan_at IS NULL
         AND id NOT IN (SELECT zadatak_id FROM zbirka_stavke WHERE zbirka_id = ?2 AND zadatak_id IS NOT NULL)
       ORDER BY updated_at DESC LIMIT 500`,
    ).bind(z.org_id, z.id),
    db.prepare(
      `SELECT id, naslov FROM biljeznice WHERE org_id = ?1
         AND id NOT IN (SELECT biljeznica_id FROM zbirka_stavke WHERE zbirka_id = ?2 AND biljeznica_id IS NOT NULL)
       ORDER BY updated_at DESC LIMIT 500`,
    ).bind(z.org_id, z.id),
  ]);
  return { zadaci: t.results as { id: number; naslov: string; vrsta: string }[], biljeznice: b.results as { id: number; naslov: string }[] };
}

/** „1 zadatak”, „3 zadatka”, „5 zadataka” (hrvatska množina). */
export function brojZadataka(n: number): string {
  const d = n % 10, s = n % 100;
  return `${n} ${d === 1 && s !== 11 ? "zadatak" : d >= 2 && d <= 4 && (s < 12 || s > 14) ? "zadatka" : "zadataka"}`;
}

/** „1 bilježnica”, „3 bilježnice”, „5 bilježnica”. */
export function brojBiljeznica(n: number): string {
  const d = n % 10, s = n % 100;
  return `${n} ${d === 1 && s !== 11 ? "bilježnica" : d >= 2 && d <= 4 && (s < 12 || s > 14) ? "bilježnice" : "bilježnica"}`;
}
