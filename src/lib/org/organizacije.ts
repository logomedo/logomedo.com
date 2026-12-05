// Dodatne organizacije (docs/organizacije/, S8, odluke 800+): korisnik uz osobnu stvara organizaciju s nazivom,
// handleom (isti prostor imena kao korisnici, odluka 10) i opisom; stvaratelj je Admin. Admin je uređuje (naziv,
// handle, opis, javni profil) i briše (meko, samo praznu, uz upis handlea). „Trenutna” organizacija je kolačić:
// zadana za novi zadatak, bilježnicu, zbirku i kopiju. Pravo i dalje računa pristup.ts.
import { env } from "cloudflare:workers";
import { mojeOrganizacije, type MojaOrganizacija } from "./clanovi.ts";
import { provjeriSlobodan } from "./profil.ts";
import { imaUlogu, smijeUpravljati, type Gledatelj } from "./pristup.ts";
import { normalizirajHandle } from "./handle.ts";

/** Najviše neobrisanih dodatnih organizacija koje je jedan korisnik stvorio (alfa; superadmin bez ograničenja). */
export const DODATNIH_MAX = 3;
export const NAZIV_ORG_MIN = 2;
export const NAZIV_ORG_MAX = 80;
export const OPIS_ORG_MAX = 280;
/** Kolačić trenutne organizacije (id), samo pod /admin. */
export const KOLACIC_ORG = "lm_org";

export type Greska = { ok: false; status: 400 | 403 | 404; greska: string };
const ne = (status: 400 | 403 | 404, greska: string): Greska => ({ ok: false, status, greska });
const NEMA = ne(404, "Nema te organizacije.");
const sredi = (t: unknown) => (typeof t === "string" ? t.replace(/\s+/g, " ").trim() : "");
const daNe = (v: unknown) => v === true || v === "1" || v === "on";

export interface UnosOrg { naziv: unknown; handle: unknown; opis: unknown }

function srediOrg(u: UnosOrg): { naziv: string; opis: string | null } | Greska {
  const naziv = sredi(u.naziv);
  if ([...naziv].length < NAZIV_ORG_MIN) return ne(400, "Upiši naziv organizacije.");
  if ([...naziv].length > NAZIV_ORG_MAX) return ne(400, `Naziv može imati najviše ${NAZIV_ORG_MAX} znakova.`);
  const opis = sredi(u.opis);
  if ([...opis].length > OPIS_ORG_MAX) return ne(400, `Opis može imati najviše ${OPIS_ORG_MAX} znakova.`);
  return { naziv, opis: opis || null };
}

/** Handle iz naziva kad ga korisnik nije upisao: „Vrtić Sunce” → `vrtic-sunce`. */
export function handleIzNaziva(naziv: string): string {
  return normalizirajHandle(naziv).replace(/[^a-z0-9-]+/g, "-").replace(/-+/g, "-").replace(/^-|-$/g, "").slice(0, 30).replace(/-$/, "");
}

/** Koliko neobrisanih dodatnih organizacija je korisnik stvorio. */
export async function brojDodatnih(korisnikId: number, db: D1Database = env.DB): Promise<number> {
  return (await db.prepare(
    "SELECT COUNT(*) AS n FROM organizacije WHERE autor_id = ? AND osobna_korisnik_id IS NULL AND obrisan_at IS NULL",
  ).bind(korisnikId).first<number>("n")) ?? 0;
}

/**
 * Nova organizacija; stvaratelj (mora imati redak `korisnici`) je Admin. Ograničenje DODATNIH_MAX (odluka 801).
 * Organizacija i članstvo u jednom batchu; utrka na isti handle pada na UNIQUE („zauzeto”).
 */
export async function stvoriOrganizaciju(
  g: Gledatelj, unos: UnosOrg, db: D1Database = env.DB,
): Promise<{ ok: true; id: number; handle: string } | Greska> {
  if (g.korisnikId == null) return ne(400, "Prvo spremi profil u Postavkama.");
  const s = srediOrg(unos);
  if ("ok" in s) return s;
  if (!g.superadmin && (await brojDodatnih(g.korisnikId, db)) >= DODATNIH_MAX) {
    return ne(400, `Možeš imati najviše ${DODATNIH_MAX} organizacije uz svoju.`);
  }
  const upisan = sredi(unos.handle);
  const p = await provjeriSlobodan(upisan || handleIzNaziva(s.naziv), null, db);
  if (p.greska) return ne(400, upisan ? p.greska : `Ime organizacije: ${p.greska} Upiši drugo.`);
  try {
    const [o] = await db.batch([
      db.prepare("INSERT INTO organizacije (handle, naziv, opis, autor_id) VALUES (?, ?, ?, ?) RETURNING id")
        .bind(p.handle, s.naziv, s.opis, g.korisnikId),
      db.prepare("INSERT INTO clanstva (org_id, korisnik_id, uloga) SELECT id, ?, 'admin' FROM organizacije WHERE handle = ?")
        .bind(g.korisnikId, p.handle),
    ]);
    return { ok: true, id: (o.results[0] as { id: number }).id, handle: p.handle };
  } catch (e) {
    if (/UNIQUE/i.test(String(e))) return ne(400, "To ime je zauzeto.");
    throw e;
  }
}

export interface PostavkeOrg {
  ok: true;
  id: number; handle: string; naziv: string; opis: string; javni: boolean;
  /** Neobrisani zadaci, bilježnice i zbirke: brisanje traži 0 (odluka 803). */
  zadataka: number; biljeznica: number; zbirki: number;
}

interface OrgRed { id: number; handle: string; naziv: string | null; opis: string | null; javni: number; osobna_korisnik_id: number | null; obrisan_at: string | null }

const SADRZAJ = `(SELECT COUNT(*) FROM zadaci WHERE org_id = o.id AND obrisan_at IS NULL) AS zadataka,
  (SELECT COUNT(*) FROM biljeznice WHERE org_id = o.id) AS biljeznica,
  (SELECT COUNT(*) FROM zbirke WHERE org_id = o.id AND obrisan_at IS NULL) AS zbirki`;

/**
 * Dodatna organizacija za postavke: nečlan 404, član koji nije Admin 403, osobna 404 (uređuje se u Postavkama
 * korisnika). Superadmin smije (rbac odluka 2).
 */
async function zaUpravljanje(g: Gledatelj, orgId: number, db: D1Database): Promise<(OrgRed & { zadataka: number; biljeznica: number; zbirki: number }) | Greska> {
  if (!Number.isInteger(orgId) || orgId <= 0) return NEMA;
  const o = await db.prepare(
    `SELECT o.id, o.handle, o.naziv, o.opis, o.javni, o.osobna_korisnik_id, o.obrisan_at, ${SADRZAJ} FROM organizacije o WHERE o.id = ?`,
  ).bind(orgId).first<OrgRed & { zadataka: number; biljeznica: number; zbirki: number }>();
  if (!o || o.obrisan_at || o.osobna_korisnik_id != null) return NEMA;
  if (!g.superadmin && !imaUlogu(g, orgId, "read")) return NEMA;
  if (!smijeUpravljati(g, orgId)) return ne(403, "Postavke organizacije mijenja samo Admin.");
  return o;
}

export async function postavkeOrganizacije(g: Gledatelj, orgId: number, db: D1Database = env.DB): Promise<PostavkeOrg | Greska> {
  const o = await zaUpravljanje(g, orgId, db);
  if ("ok" in o) return o;
  return {
    ok: true, id: o.id, handle: o.handle, naziv: o.naziv ?? o.handle, opis: o.opis ?? "", javni: o.javni === 1,
    zadataka: o.zadataka, biljeznica: o.biljeznica, zbirki: o.zbirki,
  };
}

/** Naziv, handle (prazno = bez promjene; stari se ne preusmjerava, odluka 10), opis i javni profil (odluka 802). */
export async function urediOrganizaciju(
  g: Gledatelj, orgId: number, unos: UnosOrg & { javni: unknown }, db: D1Database = env.DB,
): Promise<{ ok: true; handle: string } | Greska> {
  const o = await zaUpravljanje(g, orgId, db);
  if ("ok" in o) return o;
  const s = srediOrg(unos);
  if ("ok" in s) return s;
  let handle = o.handle;
  const upisan = sredi(unos.handle);
  if (upisan && normalizirajHandle(upisan) !== o.handle) {
    const p = await provjeriSlobodan(upisan, o.id, db);
    if (p.greska) return ne(400, p.greska);
    handle = p.handle;
  }
  try {
    await db.prepare("UPDATE organizacije SET naziv = ?, handle = ?, opis = ?, javni = ? WHERE id = ? AND obrisan_at IS NULL")
      .bind(s.naziv, handle, s.opis, daNe(unos.javni) ? 1 : 0, o.id).run();
  } catch (e) {
    if (/UNIQUE/i.test(String(e))) return ne(400, "To ime je zauzeto.");
    throw e;
  }
  return { ok: true, handle };
}

/**
 * Meko brisanje (odluka 803): samo Admin, samo prazna (bez neobrisanih zadataka, bilježnica i zbirki), uz upis
 * handlea kao potvrdu. Uvjet praznoće je i u samom UPDATE-u (utrka s novim zadatkom). Handle ostaje zauzet.
 */
export async function obrisiOrganizaciju(
  g: Gledatelj, orgId: number, potvrda: unknown, sada = new Date(), db: D1Database = env.DB,
): Promise<{ ok: true } | Greska> {
  const o = await zaUpravljanje(g, orgId, db);
  if ("ok" in o) return o;
  if (normalizirajHandle(sredi(potvrda)) !== o.handle) return ne(400, `Za potvrdu upiši ime organizacije: ${o.handle}`);
  if (o.zadataka || o.biljeznica || o.zbirki) {
    return ne(400, "Organizacija nije prazna. Prvo obriši ili kopiraj u svoje njene zadatke, bilježnice i zbirke.");
  }
  const r = await db.prepare(
    `UPDATE organizacije SET obrisan_at = ? WHERE id = ? AND obrisan_at IS NULL
       AND NOT EXISTS (SELECT 1 FROM zadaci WHERE org_id = ?2 AND obrisan_at IS NULL)
       AND NOT EXISTS (SELECT 1 FROM biljeznice WHERE org_id = ?2)
       AND NOT EXISTS (SELECT 1 FROM zbirke WHERE org_id = ?2 AND obrisan_at IS NULL)`,
  ).bind(sada.toISOString().slice(0, 19).replace("T", " "), o.id).run();
  if (!r.meta.changes) return ne(400, "Organizacija nije prazna. Osvježi stranicu.");
  return { ok: true };
}

/**
 * Trenutna organizacija (odluka 804): iz kolačića, ako je među ciljevima (gdje uređujem); inače osobna, inače prva.
 * `ciljevi` = mojeOrganizacije bez Read.
 */
export function trenutnaOrganizacija(ciljevi: readonly MojaOrganizacija[], kolacic: string | undefined | null): MojaOrganizacija | null {
  const id = Number(kolacic);
  return ciljevi.find((o) => o.id === id) ?? ciljevi.find((o) => o.moja) ?? ciljevi[0] ?? null;
}

/**
 * Organizacija za novi zadatak ili bilježnicu: izabrana u formi, inače trenutna (kolačić, ako u njoj uređujem),
 * inače osobna. Izabranu bez prava odbija tek upis (`stvori`/`novaBiljeznica`) i ruta (403).
 */
export function orgZaNovo(g: Gledatelj, izabrana: unknown, kolacic: string | undefined | null, osobna: number): number {
  const i = Number(izabrana);
  if (izabrana != null && izabrana !== "" && Number.isInteger(i) && i > 0) return i;
  const k = Number(kolacic);
  if (Number.isInteger(k) && k > 0 && imaUlogu(g, k, "write")) return k;
  return osobna;
}

export interface OrganizacijaUPopisu extends MojaOrganizacija {
  /** Otvoreni zahtjevi za pristup (samo kad sam Admin). */
  zahtjeva: number;
  clanova: number;
}

/** Moje organizacije s brojem članova i (za Admina) otvorenih zahtjeva, za /admin/organizacije. */
export async function popisOrganizacija(g: Gledatelj, db: D1Database = env.DB): Promise<OrganizacijaUPopisu[]> {
  const moje = await mojeOrganizacije(g, db);
  if (!moje.length) return [];
  const { results } = await db.prepare(
    `SELECT o.id,
       (SELECT COUNT(*) FROM clanstva c JOIN korisnici k ON k.id = c.korisnik_id AND k.aktivan = 1 WHERE c.org_id = o.id) AS clanova,
       (SELECT COUNT(*) FROM zahtjevi_clanstva z JOIN korisnici k ON k.id = z.korisnik_id AND k.aktivan = 1
         WHERE z.org_id = o.id AND z.status = 'ceka') AS zahtjeva
     FROM organizacije o WHERE o.id IN (SELECT value FROM json_each(?))`,
  ).bind(JSON.stringify(moje.map((o) => o.id))).all<{ id: number; clanova: number; zahtjeva: number }>();
  const po = new Map(results.map((r) => [r.id, r]));
  return moje.map((o) => ({
    ...o, clanova: po.get(o.id)?.clanova ?? 0, zahtjeva: o.uloga === "admin" ? po.get(o.id)?.zahtjeva ?? 0 : 0,
  }));
}

/** Opcije kolačića trenutne organizacije (kao podjela kataloga: samo /admin, godinu dana). */
export const KOLACIC_ORG_OPCIJE = { path: "/admin", maxAge: 60 * 60 * 24 * 365, sameSite: "lax", secure: true, httpOnly: true } as const;
