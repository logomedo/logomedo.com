// Članstva i zahtjevi za pristup (docs/organizacije/, S6, odluke 4, 5, 8, 13, 600+). Prijavljeni korisnik traži
// pristup organizaciji s profila (poruka do PORUKA_MAX znakova, jedan otvoreni zahtjev po paru, povlačenje);
// Admin ga odobrava s ulogom (zadano Read) ili odbija, mijenja uloge i uklanja članove; svaki član može otići.
// Zadnji (aktivni) Admin ne može otići ni izgubiti ulogu, a vlasnik osobne organizacije uvijek ostaje Admin
// (odluka 4). Pravo se čita po zahtjevu (odluka 13), pa uklonjeni član gubi pristup odmah. Pravilo „tko smije”
// je u pristup.ts (`smijeUpravljati`, `smijeVidjetiProfil`); e-mail se ovdje nikad ne čita ni ne vraća.
import { env } from "cloudflare:workers";
import { jePrivremeniHandle } from "./handle.ts";
import { sqlVrijeme, ODBIJENO_DANA } from "./prijatelji.ts";
import { smijeUpravljati, smijeVidjetiProfil, ulogaUOrg, type Gledatelj, type UlogaOrg } from "./pristup.ts";

export const PORUKA_MAX = 500;
export const ULOGE: readonly UlogaOrg[] = ["read", "write", "admin"];
export const NAZIV_ULOGE: Record<UlogaOrg, string> = { read: "Čita", write: "Uređuje", admin: "Admin" };
export const jeUloga = (u: unknown): u is UlogaOrg => typeof u === "string" && (ULOGE as readonly string[]).includes(u);

export type StanjePristupa =
  | { vrsta: "nista" }
  | { vrsta: "clan"; uloga: UlogaOrg }
  | { vrsta: "ceka"; id: number }
  /** Zahtjev odbijen; novi tek od `ponovoOd` (SQLite vrijeme, UTC), kao kod prijateljstva (odluka 602). */
  | { vrsta: "odbijen"; ponovoOd: string };

export type Ishod = { ok: true } | { ok: false; status: 400 | 403 | 404 | 429; greska: string };
const ne = (status: 400 | 403 | 404 | 429, greska: string) => ({ ok: false as const, status, greska });
const NEMA = ne(404, "Nema te organizacije.");
const NEMA_ZAHTJEVA = ne(404, "Nema tog zahtjeva.");
const DA: Ishod = { ok: true };
const plusDana = (sql: string, dana: number) => sqlVrijeme(new Date(Date.parse(sql.replace(" ", "T") + "Z") + dana * 86_400_000));
const sredi = (t: unknown) => (typeof t === "string" ? t.replace(/\r\n/g, "\n").replace(/[ \t]+/g, " ").replace(/\n{3,}/g, "\n\n").trim() : "");

interface OrgRedak {
  id: number; handle: string; osobna_korisnik_id: number | null; obrisan_at: string | null;
  javni_profil: number | null; aktivan: number | null; javni: number;
}

async function org(orgId: number, db: D1Database): Promise<OrgRedak | null> {
  if (!Number.isInteger(orgId) || orgId <= 0) return null;
  return db.prepare(
    `SELECT o.id, o.handle, o.osobna_korisnik_id, o.obrisan_at, o.javni, k.javni_profil, k.aktivan
     FROM organizacije o LEFT JOIN korisnici k ON k.id = o.osobna_korisnik_id WHERE o.id = ?`,
  ).bind(orgId).first<OrgRedak>();
}

/** Profil organizacije vidljiv gledatelju kao običnom korisniku (superadmin ovdje nema prednost, kao odluka 502). */
function vidiKaoObican(g: Gledatelj, o: OrgRedak): boolean {
  const osobna = o.osobna_korisnik_id != null;
  return smijeVidjetiProfil({ ...g, superadmin: false }, {
    org_id: o.id, javni: osobna ? o.javni_profil === 1 : o.javni === 1, izabran_handle: !jePrivremeniHandle(o.handle),
    vlasnik_aktivan: !osobna || o.aktivan === 1, org_obrisan_at: o.obrisan_at,
  });
}

async function zadnjiZahtjev(orgId: number, ja: number, db: D1Database) {
  return db.prepare(
    `SELECT id, status, COALESCE(odluceno_at, created_at) AS kad FROM zahtjevi_clanstva
     WHERE org_id = ? AND korisnik_id = ? ORDER BY id DESC LIMIT 1`,
  ).bind(orgId, ja).first<{ id: number; status: string; kad: string }>();
}

/** Stanje gledatelja prema organizaciji, za gumb „Zatraži pristup” na profilu. */
export async function stanjePristupa(g: Gledatelj, orgId: number, db: D1Database = env.DB): Promise<StanjePristupa> {
  const u = ulogaUOrg(g, orgId);
  if (u) return { vrsta: "clan", uloga: u };
  if (g.korisnikId == null) return { vrsta: "nista" };
  const z = await zadnjiZahtjev(orgId, g.korisnikId, db);
  if (z?.status === "ceka") return { vrsta: "ceka", id: z.id };
  if (z?.status === "odbijen") return { vrsta: "odbijen", ponovoOd: plusDana(z.kad, ODBIJENO_DANA) };
  return { vrsta: "nista" };
}

/**
 * Zatraži pristup. Smije onaj kome je profil organizacije vidljiv kao običnom korisniku (odluka 600); član
 * i dvostruki zahtjev ne rade ništa; odbijeni isti korisnik ponavlja tek nakon ODBIJENO_DANA (odluka 602).
 */
export async function zatraziPristup(
  g: Gledatelj, orgId: number, poruka: unknown, sada = new Date(), db: D1Database = env.DB,
): Promise<Ishod> {
  const ja = g.korisnikId;
  if (ja == null) return NEMA;
  const p = sredi(poruka);
  if ([...p].length > PORUKA_MAX) return ne(400, `Poruka može imati najviše ${PORUKA_MAX} znakova.`);
  const o = await org(orgId, db);
  if (!o || !vidiKaoObican(g, o)) return NEMA;
  const s = await stanjePristupa(g, orgId, db);
  if (s.vrsta === "clan" || s.vrsta === "ceka") return DA;
  const t = sqlVrijeme(sada);
  if (s.vrsta === "odbijen" && t < s.ponovoOd) {
    return ne(429, `Zahtjev nije prihvaćen. Novi možeš poslati nakon ${s.ponovoOd.slice(0, 10).split("-").reverse().join(". ")}.`);
  }
  try {
    await db.prepare("INSERT INTO zahtjevi_clanstva (org_id, korisnik_id, poruka, created_at) VALUES (?, ?, ?, ?)")
      .bind(orgId, ja, p || null, t).run();
  } catch (e) {
    // Utrka: otvoreni zahtjev je već tu (`zahtjevi_clanstva_otvoren`).
    if (!/UNIQUE/i.test(String(e))) throw e;
  }
  return DA;
}

/** Podnositelj povlači zahtjev na koji još nije odgovoreno. */
export async function povuciZahtjev(ja: number | null, id: number, sada = new Date(), db: D1Database = env.DB): Promise<Ishod> {
  if (ja == null) return NEMA_ZAHTJEVA;
  const r = await db.prepare(
    "UPDATE zahtjevi_clanstva SET status = 'povucen', odluceno_at = ? WHERE id = ? AND korisnik_id = ? AND status = 'ceka'",
  ).bind(sqlVrijeme(sada), id, ja).run();
  return r.meta.changes ? DA : NEMA_ZAHTJEVA;
}

/**
 * Admin organizacije odobrava (s ulogom, zadano Read) ili odbija otvoreni zahtjev. Tuđi ili nepostojeći zahtjev
 * je 404; zahtjev neaktivnog korisnika se može samo odbiti. Članstvo i odluka idu u istom batchu.
 */
export async function odluci(
  g: Gledatelj, id: number, odluka: "odobri" | "odbij", uloga: UlogaOrg = "read", sada = new Date(), db: D1Database = env.DB,
): Promise<Ishod> {
  if (!Number.isInteger(id) || !jeUloga(uloga)) return NEMA_ZAHTJEVA;
  const z = await db.prepare(
    `SELECT z.org_id, k.aktivan, o.obrisan_at FROM zahtjevi_clanstva z JOIN korisnici k ON k.id = z.korisnik_id
     JOIN organizacije o ON o.id = z.org_id WHERE z.id = ? AND z.status = 'ceka'`,
  ).bind(id).first<{ org_id: number; aktivan: number; obrisan_at: string | null }>();
  if (!z || z.obrisan_at || !smijeUpravljati(g, z.org_id)) return NEMA_ZAHTJEVA;
  const t = sqlVrijeme(sada);
  if (odluka === "odbij") {
    const r = await db.prepare(
      "UPDATE zahtjevi_clanstva SET status = 'odbijen', odlucio_id = ?, odluceno_at = ? WHERE id = ? AND status = 'ceka'",
    ).bind(g.korisnikId, t, id).run();
    return r.meta.changes ? DA : NEMA_ZAHTJEVA;
  }
  if (z.aktivan !== 1) return ne(400, "Taj korisnik više nije aktivan; zahtjev možeš samo odbiti.");
  const [, r] = await db.batch([
    // Već član (npr. dodan drugim putem) zadržava svoju ulogu.
    db.prepare(
      `INSERT INTO clanstva (org_id, korisnik_id, uloga, created_at)
       SELECT org_id, korisnik_id, ?2, ?3 FROM zahtjevi_clanstva WHERE id = ?1 AND status = 'ceka'
       ON CONFLICT (org_id, korisnik_id) DO NOTHING`,
    ).bind(id, uloga, t),
    db.prepare(
      "UPDATE zahtjevi_clanstva SET status = 'odobren', uloga = ?, odlucio_id = ?, odluceno_at = ? WHERE id = ? AND status = 'ceka'",
    ).bind(uloga, g.korisnikId, t, id),
  ]);
  return r.meta.changes ? DA : NEMA_ZAHTJEVA;
}

/** SQL uvjet „promjena ne ostavlja organizaciju bez aktivnog Admina i ne dira vlasnika osobne” (?1 org, ?2 korisnik). */
const CUVAJ_ADMINA = `korisnik_id IS NOT (SELECT osobna_korisnik_id FROM organizacije WHERE id = ?1)
  AND (uloga != 'admin' OR EXISTS (SELECT 1 FROM clanstva c JOIN korisnici k ON k.id = c.korisnik_id AND k.aktivan = 1
    WHERE c.org_id = ?1 AND c.uloga = 'admin' AND c.korisnik_id != ?2))`;

/** Zašto se član ne smije maknuti s Admina (poruka), ili null. Pravi čuvar je SQL (CUVAJ_ADMINA), ovo je za poruku. */
async function razlogZadrzavanja(orgId: number, korisnikId: number, db: D1Database): Promise<string | null> {
  const r = await db.prepare(
    `SELECT c.uloga, o.osobna_korisnik_id = c.korisnik_id AS vlasnik,
       (SELECT COUNT(*) FROM clanstva d JOIN korisnici k ON k.id = d.korisnik_id AND k.aktivan = 1
         WHERE d.org_id = c.org_id AND d.uloga = 'admin' AND d.korisnik_id != c.korisnik_id) AS drugih
     FROM clanstva c JOIN organizacije o ON o.id = c.org_id WHERE c.org_id = ? AND c.korisnik_id = ?`,
  ).bind(orgId, korisnikId).first<{ uloga: UlogaOrg; vlasnik: number; drugih: number }>();
  if (!r) return null;
  if (r.vlasnik) return "Vlasnik osobne organizacije uvijek ostaje Admin.";
  if (r.uloga === "admin" && r.drugih === 0) return "Organizacija mora imati barem jednog Admina.";
  return null;
}

/** Član postoji, gledatelj ga smije vidjeti; inače 404. Non-Admin član na radnju Admina dobiva 403. */
async function provjeriAdmina(g: Gledatelj, orgId: number, korisnikId: number, db: D1Database): Promise<Ishod> {
  const o = await org(orgId, db);
  if (!o || (o.obrisan_at && !g.superadmin)) return NEMA;
  if (!ulogaUOrg(g, orgId) && !g.superadmin) return NEMA;
  if (!smijeUpravljati(g, orgId)) return ne(403, "Samo Admin organizacije mijenja članove.");
  const clan = await db.prepare("SELECT 1 FROM clanstva WHERE org_id = ? AND korisnik_id = ?").bind(orgId, korisnikId).first();
  return clan ? DA : ne(404, "Nema tog člana.");
}

/** Admin mijenja ulogu člana (i svoju, dok ima još jednog aktivnog Admina). */
export async function promijeniUlogu(
  g: Gledatelj, orgId: number, korisnikId: number, uloga: unknown, db: D1Database = env.DB,
): Promise<Ishod> {
  if (!jeUloga(uloga)) return ne(400, "Nepoznata uloga.");
  const p = await provjeriAdmina(g, orgId, korisnikId, db);
  if (!p.ok) return p;
  if (uloga !== "admin") {
    const razlog = await razlogZadrzavanja(orgId, korisnikId, db);
    if (razlog) return ne(400, razlog);
  }
  const r = await db.prepare(
    `UPDATE clanstva SET uloga = ?3 WHERE org_id = ?1 AND korisnik_id = ?2 AND (?3 = 'admin' OR (${CUVAJ_ADMINA}))`,
  ).bind(orgId, korisnikId, uloga).run();
  return r.meta.changes ? DA : ne(400, "Organizacija mora imati barem jednog Admina.");
}

/**
 * Admin uklanja člana, ili član sam odlazi (`korisnikId` = gledatelj). Vlasnik osobne organizacije i zadnji aktivni
 * Admin ostaju. Pristup nestaje odmah (odluka 13); sadržaj koji je član napravio ostaje organizaciji.
 */
export async function ukloniClana(g: Gledatelj, orgId: number, korisnikId: number, db: D1Database = env.DB): Promise<Ishod> {
  const sam = g.korisnikId != null && g.korisnikId === korisnikId && ulogaUOrg(g, orgId) != null;
  if (!sam) {
    const p = await provjeriAdmina(g, orgId, korisnikId, db);
    if (!p.ok) return p;
  }
  const razlog = await razlogZadrzavanja(orgId, korisnikId, db);
  if (razlog) return ne(400, razlog);
  const r = await db.prepare(`DELETE FROM clanstva WHERE org_id = ?1 AND korisnik_id = ?2 AND ${CUVAJ_ADMINA}`)
    .bind(orgId, korisnikId).run();
  return r.meta.changes ? DA : ne(400, "Organizacija mora imati barem jednog Admina.");
}

export interface Clan {
  korisnikId: number;
  ime: string;
  /** Handle osobne organizacije; privremeni `k<id>` se ne prikazuje. */
  handle: string;
  privremeni: boolean;
  uloga: UlogaOrg;
  /** Vlasnik osobne organizacije (uvijek Admin, ne može se ukloniti). */
  vlasnik: boolean;
  aktivan: boolean;
  od: string;
}

export interface ZahtjevPristupa {
  id: number;
  korisnikId: number;
  ime: string;
  handle: string;
  privremeni: boolean;
  poruka: string;
  kad: string;
}

export interface Clanovi {
  orgId: number;
  handle: string;
  /** Naziv organizacije, za osobnu ime vlasnika. */
  ime: string;
  osobna: boolean;
  /** Gledateljeva uloga (null = superadmin koji nije član). */
  uloga: UlogaOrg | null;
  upravlja: boolean;
  clanovi: Clan[];
  /** Otvoreni zahtjevi, samo za Admina (i superadmina). */
  zahtjevi: ZahtjevPristupa[];
}

const ime = (r: { ime: string | null; handle: string }) => (r.ime ?? "").trim() || r.handle;

/**
 * Stranica članova (`/admin/o/<handle>/clanovi`): vide je članovi (odluka 9: članovi se vide međusobno) i
 * superadmin; ostalima null (404). Zahtjeve vidi samo Admin.
 */
export async function ucitajClanove(handle: string, g: Gledatelj, db: D1Database = env.DB): Promise<Clanovi | null> {
  const o = await db.prepare(
    `SELECT o.id, o.handle, o.naziv, o.osobna_korisnik_id, o.obrisan_at, k.ime FROM organizacije o
     LEFT JOIN korisnici k ON k.id = o.osobna_korisnik_id WHERE o.handle = ?`,
  ).bind(handle.trim().toLowerCase()).first<{
    id: number; handle: string; naziv: string | null; osobna_korisnik_id: number | null; obrisan_at: string | null; ime: string | null;
  }>();
  if (!o) return null;
  const uloga = ulogaUOrg(g, o.id);
  if (!g.superadmin && (!uloga || o.obrisan_at)) return null;
  const upravlja = smijeUpravljati(g, o.id);
  const [c, z] = await db.batch([
    db.prepare(
      `SELECT c.korisnik_id, c.uloga, c.created_at, k.ime, k.aktivan, p.handle FROM clanstva c
       JOIN korisnici k ON k.id = c.korisnik_id JOIN organizacije p ON p.osobna_korisnik_id = k.id
       WHERE c.org_id = ? ORDER BY c.uloga = 'admin' DESC, c.uloga = 'write' DESC, k.ime COLLATE NOCASE, c.korisnik_id`,
    ).bind(o.id),
    db.prepare(
      `SELECT z.id, z.korisnik_id, z.poruka, z.created_at, k.ime, p.handle FROM zahtjevi_clanstva z
       JOIN korisnici k ON k.id = z.korisnik_id AND k.aktivan = 1 JOIN organizacije p ON p.osobna_korisnik_id = k.id
       WHERE z.org_id = ?1 AND z.status = 'ceka' AND ?2 = 1 ORDER BY z.id`,
    ).bind(o.id, upravlja ? 1 : 0),
  ]);
  type CR = { korisnik_id: number; uloga: UlogaOrg; created_at: string; ime: string | null; aktivan: number; handle: string };
  type ZR = { id: number; korisnik_id: number; poruka: string | null; created_at: string; ime: string | null; handle: string };
  return {
    orgId: o.id, handle: o.handle, ime: (o.naziv ?? o.ime ?? "").trim() || o.handle, osobna: o.osobna_korisnik_id != null,
    uloga, upravlja,
    clanovi: (c.results as CR[]).map((r) => ({
      korisnikId: r.korisnik_id, ime: ime(r), handle: r.handle, privremeni: jePrivremeniHandle(r.handle), uloga: r.uloga,
      vlasnik: r.korisnik_id === o.osobna_korisnik_id, aktivan: r.aktivan === 1, od: r.created_at,
    })),
    zahtjevi: (z.results as ZR[]).map((r) => ({
      id: r.id, korisnikId: r.korisnik_id, ime: ime(r), handle: r.handle, privremeni: jePrivremeniHandle(r.handle),
      poruka: r.poruka ?? "", kad: r.created_at,
    })),
  };
}

/** Broj otvorenih zahtjeva u organizacijama gdje je korisnik Admin (traka). */
export async function brojZahtjevaPristupa(ja: number | null, db: D1Database = env.DB): Promise<number> {
  if (ja == null) return 0;
  return (await db.prepare(
    `SELECT COUNT(*) AS n FROM zahtjevi_clanstva z JOIN korisnici k ON k.id = z.korisnik_id AND k.aktivan = 1
     JOIN clanstva c ON c.org_id = z.org_id AND c.korisnik_id = ?1 AND c.uloga = 'admin'
     JOIN organizacije o ON o.id = z.org_id AND o.obrisan_at IS NULL
     WHERE z.status = 'ceka'`,
  ).bind(ja).first<number>("n")) ?? 0;
}

/** Prva organizacija s otvorenim zahtjevima gdje je korisnik Admin (kamo vodi stavka u traci), ili null. */
export async function orgSaZahtjevima(ja: number | null, db: D1Database = env.DB): Promise<string | null> {
  if (ja == null) return null;
  return (await db.prepare(
    `SELECT o.handle FROM zahtjevi_clanstva z JOIN korisnici k ON k.id = z.korisnik_id AND k.aktivan = 1
     JOIN clanstva c ON c.org_id = z.org_id AND c.korisnik_id = ?1 AND c.uloga = 'admin'
     JOIN organizacije o ON o.id = z.org_id AND o.obrisan_at IS NULL
     WHERE z.status = 'ceka' ORDER BY o.osobna_korisnik_id IS NOT ?1, z.id LIMIT 1`,
  ).bind(ja).first<string>("handle")) ?? null;
}

export interface MojaOrganizacija { id: number; handle: string; ime: string; uloga: UlogaOrg; osobna: boolean; moja: boolean }

/** Organizacije u kojima je gledatelj član (filtar na Zadacima, izbor organizacije za novu zbirku), prvo svoja. */
export async function mojeOrganizacije(g: Gledatelj, db: D1Database = env.DB): Promise<MojaOrganizacija[]> {
  if (g.korisnikId == null) return [];
  const { results } = await db.prepare(
    `SELECT o.id, o.handle, o.naziv, o.osobna_korisnik_id, c.uloga, k.ime FROM clanstva c
     JOIN organizacije o ON o.id = c.org_id AND o.obrisan_at IS NULL LEFT JOIN korisnici k ON k.id = o.osobna_korisnik_id
     WHERE c.korisnik_id = ?1 ORDER BY o.osobna_korisnik_id IS NOT ?1, COALESCE(o.naziv, k.ime) COLLATE NOCASE, o.id`,
  ).bind(g.korisnikId).all<{ id: number; handle: string; naziv: string | null; osobna_korisnik_id: number | null; uloga: UlogaOrg; ime: string | null }>();
  return results.map((r) => ({
    id: r.id, handle: r.handle, ime: (r.naziv ?? r.ime ?? "").trim() || r.handle, uloga: r.uloga,
    osobna: r.osobna_korisnik_id != null, moja: r.osobna_korisnik_id === g.korisnikId,
  }));
}

/** Id organizacije po handleu (za radnje s profila), ili null. Pravo provjeravaju same radnje. */
export async function orgPoHandleu(handle: string, db: D1Database = env.DB): Promise<number | null> {
  return (await db.prepare("SELECT id FROM organizacije WHERE handle = ?").bind(handle.trim().toLowerCase()).first<number>("id")) ?? null;
}
