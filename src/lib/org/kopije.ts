// Kopiraj u svoje (docs/organizacije/, S7, odluke 5, 6, 700+): kopija zadatka, bilježnice ili cijele zbirke u
// organizaciju gdje gledatelj uređuje (Write/Admin). Izvor mora smjeti vidjeti (pristup.ts; kroz zbirku je dosta,
// i Read član smije kopirati, odluka 5). Kopija je samostalna: nova verzija 1 iz aktivne verzije izvora, autor =
// gledatelj, `izvor_id` / `izvor_zbirka_id` pokazuje odakle je. Slike, izgovori i riječi su zajednički katalog i
// ne kopiraju se; rješavanja, djeca i komentari ne idu s kopijom (odluka 6).
//
// Sve ide u jednom `db.batch` (transakcija) sa skupnim INSERT … SELECT naredbama, pa broj naredbi ne ovisi o broju
// zadataka (odluka 701). Novi zadaci se u batchu prepoznaju po privremenoj oznaci u `legacy_path` (nitko izvan
// transakcije je ne vidi; zadnja naredba je briše). Dvostruki klik: prva naredba ne upisuje ništa ako isti
// gledatelj ima kopiju istog izvora u istoj organizaciji mlađu od PROZOR_SEKUNDI, pa se vraća ta kopija (odluka 702).
import { env } from "cloudflare:workers";
import { zbirkeStavke } from "./baza.ts";
import { mojeOrganizacije, type MojaOrganizacija } from "./clanovi.ts";
import { sqlVrijeme } from "./prijatelji.ts";
import { smijeVidjetiSadrzaj, smijeVidjetiZbirku, ulogaUOrg, type Gledatelj, type SadrzajPristup } from "./pristup.ts";
import { slobodnaAdresa, zbirkaPoId } from "./zbirke.ts";
import { slug as uSlug } from "../fonemi.ts";

/** Najviše zadataka u jednoj kopiji (zbirka sa svim bilježnicama); izmjereno u odluci 701. */
export const KOPIJA_MAX_ZADATAKA = 500;
/** Kopija istog izvora u istu organizaciju unutar ovoliko sekundi je dvostruki klik (odluka 702). */
export const PROZOR_SEKUNDI = 60;

export type VrstaKopije = "zadatak" | "biljeznica" | "zbirka";
export type Greska = { ok: false; status: 400 | 403 | 404; greska: string };
export type Kopija = {
  ok: true;
  /** Id nove (ili, kod dvostrukog klika, već napravljene) kopije. */
  id: number;
  /** Adresa kopije u adminu. */
  href: string;
  /** Kopija je već postojala (dvostruki klik); ništa novo nije nastalo. */
  vec: boolean;
  /** Broj novih zadataka. */
  zadataka: number;
};

const ne = (status: 400 | 403 | 404, greska: string): Greska => ({ ok: false, status, greska });
const NEMA = ne(404, "Nema toga.");

/** Organizacije u koje gledatelj smije kopirati (Write/Admin), prvo osobna; kao izbor za novu zbirku (odluka 607). */
export async function ciljeviKopije(g: Gledatelj, db: D1Database = env.DB): Promise<MojaOrganizacija[]> {
  return (await mojeOrganizacije(g, db)).filter((o) => o.uloga !== "read");
}

/** Cilj: 404 ako gledatelj nije član, 403 ako je samo Read (odluka 14). Superadmin nema prednost: kopira u svoje. */
function provjeriCilj(g: Gledatelj, orgId: number): Greska | null {
  if (g.korisnikId == null) return ne(400, "Prvo spremi profil u Postavkama.");
  const u = Number.isInteger(orgId) ? ulogaUOrg(g, orgId) : null;
  if (!u) return ne(404, "Nema te organizacije.");
  if (u === "read") return ne(403, "U ovoj organizaciji samo čitaš, pa u nju ne možeš kopirati.");
  return null;
}

/** Write/Admin autora ?1 u neobrisanoj organizaciji ?2 (isti čuvar kao `stvori`, odluka 201). */
const PISE = `EXISTS (SELECT 1 FROM clanstva c JOIN organizacije o ON o.id = c.org_id
  WHERE c.org_id = ?2 AND c.korisnik_id = ?1 AND c.uloga IN ('write', 'admin') AND o.obrisan_at IS NULL)`;

/**
 * Naredbe za kopije zadataka `ids` (redom) s oznakom `oznaka`: zadaci, verzija 1 iz aktivne verzije izvora.
 * Parametri: ?1 ja, ?2 cilj, ?3 json id-ova, ?4 oznaka, ?5 vrijeme, ?6… `uvjet` (dodatni SQL uvjet).
 * Oznaku briše `skiniOznaku`, zadnja naredba batcha.
 */
function naredbeZadataka(
  db: D1Database, ja: number, cilj: number, ids: readonly number[], oznaka: string, t: string,
  uvjet: { sql: string; args: unknown[] },
): D1PreparedStatement[] {
  return [
    db.prepare(
      `INSERT INTO zadaci (autor_id, org_id, vrsta, podrucje_id, naslov, uputa, izvor_id, stil, okvir, legacy_path, created_at, updated_at)
       SELECT ?1, ?2, z.vrsta, z.podrucje_id, z.naslov, z.uputa, z.id, z.stil, z.okvir, ?4, ?5, ?5
       FROM json_each(?3) j JOIN zadaci z ON z.id = j.value
       WHERE ${PISE} AND ${uvjet.sql}
       ORDER BY j.key RETURNING id`,
    ).bind(ja, cilj, JSON.stringify(ids), oznaka, t, ...uvjet.args),
    db.prepare(
      `INSERT INTO zadatak_verzije (zadatak_id, verzija, sadrzaj, created_at)
       SELECT n.id, 1, v.sadrzaj, ?2 FROM zadaci n JOIN zadaci s ON s.id = n.izvor_id
       JOIN zadatak_verzije v ON v.zadatak_id = s.id AND v.verzija = s.aktivna_verzija
       WHERE n.legacy_path = ?1`,
    ).bind(oznaka, t),
  ];
}
const skiniOznaku = (db: D1Database, oznaka: string) =>
  db.prepare("UPDATE zadaci SET legacy_path = NULL WHERE legacy_path = ?").bind(oznaka);

const novaOznaka = () => `kopija:${crypto.randomUUID()}`;
const granica = (sada: Date) => sqlVrijeme(new Date(sada.getTime() - PROZOR_SEKUNDI * 1000));

/** Zadaci bilježnice koji idu s njom: iz organizacije bilježnice i neobrisani (kao čitanje kroz zbirku, odluka 402). */
async function zadaciZaKopiju(biljeznicaId: number, orgId: number, db: D1Database): Promise<{ zadatak: number; red: number }[]> {
  return (await db.prepare(
    `SELECT bz.zadatak_id AS zadatak, bz.redoslijed AS red FROM biljeznica_zadaci bz
     JOIN zadaci z ON z.id = bz.zadatak_id AND z.obrisan_at IS NULL AND z.org_id = ?2
     WHERE bz.biljeznica_id = ?1 ORDER BY bz.redoslijed, bz.zadatak_id`,
  ).bind(biljeznicaId, orgId).all<{ zadatak: number; red: number }>()).results;
}

/** Slobodne poveznice za nove bilježnice: `<izvor>-kopija`, `-kopija-2`… (poveznica je globalna, odluka 206). */
async function slobodniSlugovi(izvori: readonly string[], db: D1Database): Promise<string[]> {
  const zauzeti = new Set<string>();
  const van: string[] = [];
  for (const s of izvori) {
    const osnova = `${(uSlug(s) || "biljeznica").slice(0, 60)}-kopija`;
    const { results } = await db.prepare("SELECT slug FROM biljeznice WHERE slug = ?1 OR slug LIKE ?1 || '-%'").bind(osnova).all<{ slug: string }>();
    for (const r of results) zauzeti.add(r.slug);
    let slug = osnova;
    for (let n = 2; zauzeti.has(slug); n++) slug = `${osnova}-${n}`;
    zauzeti.add(slug);
    van.push(slug);
  }
  return van;
}

/** Naredba za nove bilježnice iz `[{izvor, slug}]` (javna = 0: kopija je privatna dok je autor ne objavi). */
function naredbaBiljeznica(
  db: D1Database, ja: number, cilj: number, nove: readonly { izvor: number; slug: string }[], t: string,
  uvjet: { sql: string; args: unknown[] },
): D1PreparedStatement {
  return db.prepare(
    `INSERT INTO biljeznice (slug, naslov, podnaslov, tema, stil, javna, autor_id, org_id, izvor_id, created_at, updated_at)
     SELECT json_extract(j.value, '$.slug'), b.naslov, b.podnaslov, b.tema, b.stil, 0, ?1, ?2, b.id, ?4, ?4
     FROM json_each(?3) j JOIN biljeznice b ON b.id = json_extract(j.value, '$.izvor')
     WHERE ${PISE} AND ${uvjet.sql}
     ORDER BY j.key RETURNING id`,
  ).bind(ja, cilj, JSON.stringify(nove), t, ...uvjet.args);
}

/** Veze novih bilježnica (po novoj poveznici) s novim zadacima (po izvoru i oznaci). */
const naredbaVeza = (db: D1Database, oznaka: string, veze: readonly { slug: string; zadatak: number; red: number }[]) =>
  db.prepare(
    `INSERT INTO biljeznica_zadaci (biljeznica_id, zadatak_id, redoslijed)
     SELECT nb.id, nz.id, json_extract(j.value, '$.red') FROM json_each(?2) j
     JOIN biljeznice nb ON nb.slug = json_extract(j.value, '$.slug')
     JOIN zadaci nz ON nz.legacy_path = ?1 AND nz.izvor_id = json_extract(j.value, '$.zadatak')`,
  ).bind(oznaka, JSON.stringify(veze));

async function izvorSadrzaja(vrsta: "zadatak" | "biljeznica", id: number, g: Gledatelj, db: D1Database) {
  if (!Number.isInteger(id) || id <= 0) return null;
  const r = await db.prepare(
    vrsta === "zadatak"
      ? `SELECT x.id, x.org_id, x.obrisan_at, o.obrisan_at AS org_obrisan_at FROM zadaci x JOIN organizacije o ON o.id = x.org_id WHERE x.id = ?`
      : `SELECT x.id, x.org_id, x.slug, NULL AS obrisan_at, o.obrisan_at AS org_obrisan_at FROM biljeznice x JOIN organizacije o ON o.id = x.org_id WHERE x.id = ?`,
  ).bind(id).first<SadrzajPristup & { id: number; org_id: number; slug?: string }>();
  if (!r || !smijeVidjetiSadrzaj(g, r, await zbirkeStavke(vrsta, id, db))) return null;
  return r;
}

/**
 * Kopija zadatka u organizaciju `cilj`. Izvor: zadatak koji gledatelj vidi (član ili kroz zbirku); obrisan se ne
 * kopira (400; Read i stranci ga ne vide, 404).
 */
export async function kopirajZadatak(g: Gledatelj, id: number, cilj: number, sada = new Date(), db: D1Database = env.DB): Promise<Kopija | Greska> {
  const izvor = await izvorSadrzaja("zadatak", id, g, db);
  if (!izvor) return NEMA;
  if (izvor.obrisan_at) return ne(400, "Zadatak je obrisan; prvo ga vrati.");
  const c = provjeriCilj(g, cilj);
  if (c) return c;
  const ja = g.korisnikId!, oznaka = novaOznaka(), t = sqlVrijeme(sada);
  const [nove] = await db.batch([
    ...naredbeZadataka(db, ja, cilj, [id], oznaka, t, {
      sql: `NOT EXISTS (SELECT 1 FROM zadaci d WHERE d.izvor_id = z.id AND d.org_id = ?2 AND d.autor_id = ?1
              AND d.obrisan_at IS NULL AND d.created_at > ?6)`,
      args: [granica(sada)],
    }),
    skiniOznaku(db, oznaka),
  ]);
  const novi = (nove.results as { id: number }[])[0]?.id;
  if (novi) return { ok: true, id: novi, href: `/admin/zadaci/${novi}`, vec: false, zadataka: 1 };
  const vec = await db.prepare(
    `SELECT id FROM zadaci WHERE izvor_id = ? AND org_id = ? AND autor_id = ? AND obrisan_at IS NULL AND created_at > ? ORDER BY id DESC LIMIT 1`,
  ).bind(id, cilj, ja, granica(sada)).first<number>("id");
  return vec ? { ok: true, id: vec, href: `/admin/zadaci/${vec}`, vec: true, zadataka: 0 } : ne(403, "Nemaš pravo dodavati u ovu organizaciju.");
}

/** Kopija bilježnice: nova bilježnica (privatna, nova poveznica) i kopije njenih zadataka, istim redom. */
export async function kopirajBiljeznicu(g: Gledatelj, id: number, cilj: number, sada = new Date(), db: D1Database = env.DB): Promise<Kopija | Greska> {
  const izvor = await izvorSadrzaja("biljeznica", id, g, db);
  if (!izvor) return NEMA;
  const c = provjeriCilj(g, cilj);
  if (c) return c;
  const ja = g.korisnikId!, oznaka = novaOznaka(), t = sqlVrijeme(sada);
  const zadaci = await zadaciZaKopiju(id, izvor.org_id, db);
  if (zadaci.length > KOPIJA_MAX_ZADATAKA) return ne(400, `Bilježnica ima više od ${KOPIJA_MAX_ZADATAKA} zadataka; kopija nije moguća.`);
  const [slug] = await slobodniSlugovi([izvor.slug!], db);
  const ids = [...new Set(zadaci.map((z) => z.zadatak))];
  const [nove] = await db.batch([
    naredbaBiljeznica(db, ja, cilj, [{ izvor: id, slug }], t, {
      sql: `NOT EXISTS (SELECT 1 FROM biljeznice d WHERE d.izvor_id = b.id AND d.org_id = ?2 AND d.autor_id = ?1 AND d.created_at > ?5)`,
      args: [granica(sada)],
    }),
    ...naredbeZadataka(db, ja, cilj, ids, oznaka, t, { sql: "EXISTS (SELECT 1 FROM biljeznice WHERE slug = ?6 AND created_at = ?5)", args: [slug] }),
    naredbaVeza(db, oznaka, zadaci.map((z) => ({ slug, zadatak: z.zadatak, red: z.red }))),
    skiniOznaku(db, oznaka),
  ]);
  const nova = (nove.results as { id: number }[])[0]?.id;
  if (nova) return { ok: true, id: nova, href: `/admin/biljeznice/${nova}`, vec: false, zadataka: ids.length };
  const vec = await db.prepare(
    "SELECT id FROM biljeznice WHERE izvor_id = ? AND org_id = ? AND autor_id = ? AND created_at > ? ORDER BY id DESC LIMIT 1",
  ).bind(id, cilj, ja, granica(sada)).first<number>("id");
  return vec ? { ok: true, id: vec, href: `/admin/biljeznice/${vec}`, vec: true, zadataka: 0 } : ne(403, "Nemaš pravo dodavati u ovu organizaciju.");
}

/**
 * Kopija zbirke: nova zbirka (privatna, `izvor_zbirka_id`, adresa slobodna u cilju) sa svim stavkama koje se
 * vide kroz zbirku (odluka 402): zadaci iz organizacije zbirke, bilježnice s njihovim zadacima. Zadatak koji je
 * i izravno i u bilježnici kopira se jednom. Obrisana zbirka se ne kopira (400).
 */
export async function kopirajZbirku(g: Gledatelj, id: number, cilj: number, sada = new Date(), db: D1Database = env.DB): Promise<Kopija | Greska> {
  const z = Number.isInteger(id) && id > 0 ? await zbirkaPoId(id, db) : null;
  if (!z || !smijeVidjetiZbirku(g, z)) return NEMA;
  if (z.obrisan_at) return ne(400, "Zbirka je obrisana; prvo je vrati.");
  const c = provjeriCilj(g, cilj);
  if (c) return c;
  const ja = g.korisnikId!, oznaka = novaOznaka(), t = sqlVrijeme(sada);
  const { results: stavke } = await db.prepare(
    `SELECT s.zadatak_id AS zadatak, s.biljeznica_id AS biljeznica, s.redoslijed AS red, b.slug
     FROM zbirka_stavke s
     LEFT JOIN zadaci t ON t.id = s.zadatak_id
     LEFT JOIN biljeznice b ON b.id = s.biljeznica_id
     WHERE s.zbirka_id = ?1 AND (t.org_id = ?2 AND t.obrisan_at IS NULL OR b.org_id = ?2)
     ORDER BY s.redoslijed, s.id`,
  ).bind(id, z.org_id).all<{ zadatak: number | null; biljeznica: number | null; red: number; slug: string | null }>();
  const izravni = stavke.filter((s) => s.zadatak != null) as { zadatak: number; red: number }[];
  const bilj = stavke.filter((s) => s.biljeznica != null) as { biljeznica: number; red: number; slug: string }[];
  const slugovi = await slobodniSlugovi(bilj.map((b) => b.slug), db);
  const veze: { slug: string; zadatak: number; red: number }[] = [];
  for (const [i, b] of bilj.entries()) {
    for (const x of await zadaciZaKopiju(b.biljeznica, z.org_id, db)) veze.push({ slug: slugovi[i], ...x });
  }
  const ids = [...new Set([...izravni.map((s) => s.zadatak), ...veze.map((v) => v.zadatak)])];
  if (ids.length > KOPIJA_MAX_ZADATAKA) return ne(400, `Zbirka ima više od ${KOPIJA_MAX_ZADATAKA} zadataka; kopija nije moguća.`);
  const adresa = await slobodnaAdresa(cilj, z.handle, null, db);
  // Sve iza prve naredbe nastaje samo ako je nova zbirka upisana (i nije dvostruki klik).
  const ima = { sql: "EXISTS (SELECT 1 FROM zbirke WHERE org_id = ?2 AND handle = ?6 AND created_at = ?5)", args: [adresa] };
  const imaB = { sql: "EXISTS (SELECT 1 FROM zbirke WHERE org_id = ?2 AND handle = ?5 AND created_at = ?4)", args: [adresa] };
  const [nove] = await db.batch([
    db.prepare(
      `INSERT INTO zbirke (org_id, handle, naziv, opis, vidljivost, izvor_zbirka_id, autor_id, created_at, updated_at)
       SELECT ?2, ?3, z.naziv, z.opis, 'privatno', z.id, ?1, ?5, ?5 FROM zbirke z
       WHERE z.id = ?4 AND ${PISE} AND NOT EXISTS (SELECT 1 FROM zbirke d WHERE d.izvor_zbirka_id = z.id AND d.org_id = ?2
         AND d.autor_id = ?1 AND d.obrisan_at IS NULL AND d.created_at > ?6)
       RETURNING id`,
    ).bind(ja, cilj, adresa, id, t, granica(sada)),
    ...naredbeZadataka(db, ja, cilj, ids, oznaka, t, ima),
    ...(bilj.length ? [naredbaBiljeznica(db, ja, cilj, bilj.map((b, i) => ({ izvor: b.biljeznica, slug: slugovi[i] })), t, imaB)] : []),
    ...(veze.length ? [naredbaVeza(db, oznaka, veze)] : []),
    db.prepare(
      `INSERT INTO zbirka_stavke (zbirka_id, zadatak_id, redoslijed)
       SELECT (SELECT id FROM zbirke WHERE org_id = ?2 AND handle = ?3), n.id, json_extract(j.value, '$.red')
       FROM json_each(?4) j JOIN zadaci n ON n.legacy_path = ?1 AND n.izvor_id = json_extract(j.value, '$.zadatak')`,
    ).bind(oznaka, cilj, adresa, JSON.stringify(izravni)),
    db.prepare(
      `INSERT INTO zbirka_stavke (zbirka_id, biljeznica_id, redoslijed)
       SELECT nz.id, nb.id, json_extract(j.value, '$.red') FROM json_each(?3) j
       JOIN zbirke nz ON nz.org_id = ?1 AND nz.handle = ?2 AND nz.created_at = ?4
       JOIN biljeznice nb ON nb.slug = json_extract(j.value, '$.slug')`,
    ).bind(cilj, adresa, JSON.stringify(bilj.map((b, i) => ({ slug: slugovi[i], red: b.red }))), t),
    skiniOznaku(db, oznaka),
  ]);
  const nova = (nove.results as { id: number }[])[0]?.id;
  const orgHandle = (await db.prepare("SELECT handle FROM organizacije WHERE id = ?").bind(cilj).first<string>("handle"))!;
  if (nova) return { ok: true, id: nova, href: `/admin/o/${orgHandle}/${adresa}`, vec: false, zadataka: ids.length };
  const vec = await db.prepare(
    `SELECT id, handle FROM zbirke WHERE izvor_zbirka_id = ? AND org_id = ? AND autor_id = ? AND obrisan_at IS NULL AND created_at > ?
     ORDER BY id DESC LIMIT 1`,
  ).bind(id, cilj, ja, granica(sada)).first<{ id: number; handle: string }>();
  return vec ? { ok: true, id: vec.id, href: `/admin/o/${orgHandle}/${vec.handle}`, vec: true, zadataka: 0 } : ne(403, "Nemaš pravo dodavati u ovu organizaciju.");
}

export function kopiraj(g: Gledatelj, vrsta: VrstaKopije, id: number, cilj: number, sada = new Date(), db: D1Database = env.DB) {
  return vrsta === "zadatak" ? kopirajZadatak(g, id, cilj, sada, db)
    : vrsta === "biljeznica" ? kopirajBiljeznicu(g, id, cilj, sada, db)
    : kopirajZbirku(g, id, cilj, sada, db);
}

export interface Podrijetlo {
  /** Odakle je kopija; null ako nije kopija. `naziv`/`href` samo kad gledatelj izvor i dalje smije vidjeti. */
  izvor: { naziv: string | null; href: string | null } | null;
  /** Broj kopija ovoga (neobrisanih), u svim organizacijama. */
  kopija: number;
}

const ORG_IME = "COALESCE(o.naziv, NULLIF(trim(k.ime), ''), o.handle)";

/**
 * „Kopirano od <organizacija> / <naslov>” (poveznica samo ako gledatelj izvor smije vidjeti, odluka 6; inače
 * samo „Kopirano”, bez imena) i broj kopija. Gledatelj mora već smjeti vidjeti sam predmet (ruta to provjerava).
 */
export async function podrijetlo(g: Gledatelj, vrsta: VrstaKopije, id: number, db: D1Database = env.DB): Promise<Podrijetlo> {
  if (vrsta === "zbirka") {
    const r = await db.prepare(
      `SELECT z.izvor_zbirka_id AS izvor, (SELECT COUNT(*) FROM zbirke d WHERE d.izvor_zbirka_id = z.id AND d.obrisan_at IS NULL) AS kopija
       FROM zbirke z WHERE z.id = ?`,
    ).bind(id).first<{ izvor: number | null; kopija: number }>();
    if (!r) return { izvor: null, kopija: 0 };
    if (r.izvor == null) return { izvor: null, kopija: r.kopija };
    const iz = await zbirkaPoId(r.izvor, db);
    const vidi = !!iz && !iz.obrisan_at && smijeVidjetiZbirku(g, iz);
    return {
      izvor: vidi ? { naziv: `${iz!.org_ime} / ${iz!.naziv}`, href: `/admin/o/${iz!.org_handle}/${iz!.handle}` } : { naziv: null, href: null },
      kopija: r.kopija,
    };
  }
  const [tablica, obrisan] = vrsta === "zadatak" ? ["zadaci", "AND d.obrisan_at IS NULL"] : ["biljeznice", ""];
  const r = await db.prepare(
    `SELECT x.izvor_id AS izvor, (SELECT COUNT(*) FROM ${tablica} d WHERE d.izvor_id = x.id ${obrisan}) AS kopija FROM ${tablica} x WHERE x.id = ?`,
  ).bind(id).first<{ izvor: number | null; kopija: number }>();
  if (!r) return { izvor: null, kopija: 0 };
  if (r.izvor == null) return { izvor: null, kopija: r.kopija };
  const iz = await izvorSadrzaja(vrsta, r.izvor, g, db);
  if (!iz || iz.obrisan_at) return { izvor: { naziv: null, href: null }, kopija: r.kopija };
  const n = await db.prepare(
    `SELECT x.naslov, ${ORG_IME} AS org FROM ${tablica} x
     JOIN organizacije o ON o.id = x.org_id LEFT JOIN korisnici k ON k.id = o.osobna_korisnik_id WHERE x.id = ?`,
  ).bind(r.izvor).first<{ naslov: string; org: string }>();
  return {
    izvor: {
      naziv: `${n!.org} / ${n!.naslov || (vrsta === "zadatak" ? "zadatak" : "bilježnica")}`,
      href: vrsta === "zadatak" ? `/admin/zadaci/${r.izvor}` : `/admin/biljeznice/${r.izvor}`,
    },
    kopija: r.kopija,
  };
}
