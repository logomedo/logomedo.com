// Jedino mjesto pravila pristupa za organizacije, zbirke, zadatke i bilježnice (docs/organizacije/,
// odluke 3, 5, 9, 12–16). Čisti TS, bez baze: gledatelja (članstva, prijatelji) puni src/lib/org/baza.ts
// po zahtjevu (odluka 13), a SQL upiti dobivaju gotov filtar (`filtarCitanja`, `filtarPisanja`).
import type { Uloga } from "../admin/ovlasti.ts";

export type UlogaOrg = "read" | "write" | "admin";
export type Vidljivost = "privatno" | "prijatelji" | "javno";

const RANG: Record<UlogaOrg, number> = { read: 1, write: 2, admin: 3 };

/** Tko gleda. Superadmin (ADMIN_EMAILS) vidi i mijenja sve, a nije član tuđih organizacija (odluka 12). */
export interface Gledatelj {
  superadmin: boolean;
  /** Redak u `korisnici`; superadmin ga možda još nema. */
  korisnikId: number | null;
  /** org_id → uloga, samo neobrisane organizacije. */
  clanstva: ReadonlyMap<number, UlogaOrg>;
  /**
   * Organizacije kojima je gledatelj prijatelj (odluke 105, 503): osobna čiji je vlasnik gledateljev prihvaćeni
   * prijatelj; dodatna (S8) kad je to neki njen Admin.
   */
  prijateljskeOrg: ReadonlySet<number>;
}

export interface ZbirkaPristup {
  org_id: number;
  vidljivost: Vidljivost;
  obrisan_at: string | null;
  /** Obrisana organizacija skriva sve svoje (odluka 16). */
  org_obrisan_at?: string | null;
  /**
   * Profil organizacije je javan (opt-in, izabran handle, aktivan vlasnik; odluka 9). Bez toga se „javno”
   * ponaša kao „privatno” (odluka 403). SQL: `profilJavanSql` u baza.ts. Dodatne: `organizacije.javni` (S8).
   */
  profil_javan: boolean | number;
}

export interface SadrzajPristup {
  org_id: number | null;
  obrisan_at?: string | null;
  org_obrisan_at?: string | null;
}

/** Iz sesije admina (`uloga`, `korisnikId`) i učitanih redaka. */
export function napraviGledatelja(
  s: { uloga: Uloga; korisnikId: number | null },
  clanstva: Iterable<{ org_id: number; uloga: UlogaOrg }> = [],
  prijateljskeOrg: Iterable<number> = [],
): Gledatelj {
  return {
    superadmin: s.uloga === "superadmin",
    korisnikId: s.korisnikId,
    clanstva: new Map([...clanstva].map((c) => [c.org_id, c.uloga])),
    prijateljskeOrg: new Set(prijateljskeOrg),
  };
}

/** Uloga gledatelja u organizaciji (samo članstvo; superadmin nije član). */
export function ulogaUOrg(g: Gledatelj, orgId: number | null): UlogaOrg | null {
  if (orgId == null) return null;
  return g.clanstva.get(orgId) ?? null;
}

/** Ima li barem tu ulogu (read < write < admin). */
export function imaUlogu(g: Gledatelj, orgId: number | null, najmanje: UlogaOrg): boolean {
  const u = ulogaUOrg(g, orgId);
  return u != null && RANG[u] >= RANG[najmanje];
}

/** Prijatelj organizacije = prijatelj vlasnika osobne, ili nekog Admina dodatne (odluka 503). Ne daje članstvo. */
export function jePrijatelj(g: Gledatelj, orgId: number | null): boolean {
  return orgId != null && g.prijateljskeOrg.has(orgId);
}

/** Write ili Admin u organizaciji vlasnika (ili superadmin); obrisana organizacija ne prima izmjene. */
export function smijePisati(g: Gledatelj, s: SadrzajPristup): boolean {
  if (s.org_obrisan_at) return g.superadmin;
  if (g.superadmin) return true;
  return imaUlogu(g, s.org_id, "write");
}

/** Admin organizacije (članovi, zahtjevi, postavke, brisanje); superadmin uvijek. */
export function smijeUpravljati(g: Gledatelj, orgId: number | null): boolean {
  return g.superadmin || imaUlogu(g, orgId, "admin");
}

/**
 * Zbirka: član (bilo koja uloga) vidi sve zbirke svoje organizacije; „prijatelji” još prijatelj
 * organizacije; „javno” svaki prijavljeni (odluka 2d), ali samo dok je profil organizacije javan
 * (odluka 403; inače kao „privatno”, jer je profil opt-in, odluka 9). Obrisanu zbirku vide samo oni koji je mogu
 * vratiti (Write/Admin, superadmin).
 */
export function smijeVidjetiZbirku(g: Gledatelj, z: ZbirkaPristup): boolean {
  if (g.superadmin) return true;
  if (z.org_obrisan_at) return false;
  if (z.obrisan_at) return imaUlogu(g, z.org_id, "write");
  if (ulogaUOrg(g, z.org_id)) return true;
  if (z.vidljivost === "javno") return !!z.profil_javan;
  if (z.vidljivost === "prijatelji") return jePrijatelj(g, z.org_id);
  return false;
}

export interface ProfilPristup {
  org_id: number;
  /** Osobna organizacija: `korisnici.javni_profil` vlasnika; dodatna: `organizacije.javni` (S8, odluka 802). */
  javni: boolean;
  /** Vlasnik osobne organizacije deaktiviran: profil vide samo članovi i superadmin. */
  vlasnik_aktivan?: boolean;
  /** Handle koji je korisnik izabrao (nije privremeni `k<id>`); bez njega profil nije javan. */
  izabran_handle: boolean;
  org_obrisan_at?: string | null;
}

/**
 * Profil (stranica organizacije, odluke 9 i 11): opt-in. Drugi prijavljeni ga vide tek kad je vlasnik
 * uključio „Javni profil” i izabrao handle; inače samo članovi, prijatelji organizacije (odluka 9:
 * „članovi i prijatelji se vide međusobno”) i superadmin; svima ostalima 404 (odluka 14). Obrisana
 * organizacija: samo superadmin.
 */
export function smijeVidjetiProfil(g: Gledatelj, p: ProfilPristup): boolean {
  if (g.superadmin) return true;
  if (p.org_obrisan_at) return false;
  if (ulogaUOrg(g, p.org_id) || jePrijatelj(g, p.org_id)) return true;
  return p.javni && p.izabran_handle && p.vlasnik_aktivan !== false;
}

/**
 * Zadatak ili bilježnica: član organizacije vlasnika, ili stavka barem jedne zbirke koju gledatelj
 * smije vidjeti (samo za čitanje). Izvan zbirke vide ga samo članovi (odluka 15). Obrisan: samo
 * Write/Admin (koš) i superadmin. `zbirke` = neobrisane i obrisane zbirke u kojima je stavka.
 */
export function smijeVidjetiSadrzaj(g: Gledatelj, s: SadrzajPristup, zbirke: readonly ZbirkaPristup[] = []): boolean {
  if (g.superadmin) return true;
  if (s.org_id == null || s.org_obrisan_at) return false;
  if (s.obrisan_at) return imaUlogu(g, s.org_id, "write");
  if (ulogaUOrg(g, s.org_id)) return true;
  return zbirke.some((z) => !z.obrisan_at && smijeVidjetiZbirku(g, z));
}

export const smijeVidjetiZadatak = smijeVidjetiSadrzaj;
export const smijeVidjetiBiljeznicu = smijeVidjetiSadrzaj;

/**
 * Filtar za SQL (nasljednik `AutorFiltar`): null = sve (superadmin); inače JSON niz org_id-ova
 * u kojima je član, za `(?n IS NULL OR x.org_id IN (SELECT value FROM json_each(?n)))`.
 * Prazan niz `[]` znači ništa (nije isto što i null).
 */
export type OrgFiltar = string | null;

/** Organizacije čiji sadržaj gledatelj čita kao član (bez zbirki; tuđe zbirke idu svojim upitom). */
export function filtarCitanja(g: Gledatelj): OrgFiltar {
  if (g.superadmin) return null;
  return JSON.stringify([...g.clanstva.keys()].sort((a, b) => a - b));
}

/** Organizacije u kojima gledatelj smije pisati (Write/Admin). */
export function filtarPisanja(g: Gledatelj): OrgFiltar {
  if (g.superadmin) return null;
  return JSON.stringify([...g.clanstva].filter(([, u]) => RANG[u] >= RANG.write).map(([id]) => id).sort((a, b) => a - b));
}

/** SQL uvjet za filtar; `stupac` npr. `z.org_id`, `param` npr. `?2`. */
export const uvjetOrg = (stupac: string, param: string): string =>
  `(${param} IS NULL OR ${stupac} IN (SELECT value FROM json_each(${param})))`;
