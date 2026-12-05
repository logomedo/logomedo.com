// Handle korisnika i organizacije (docs/organizacije/, odluka 10). Čisti TS.
// Jedan prostor imena za korisnike i organizacije: handle osobne organizacije = handle korisnika.

export const HANDLE_MIN = 3;
export const HANDLE_MAX = 30;

/**
 * Rezervirana imena: rute (`/admin/o/<handle>` i susjedne), uloge, marka i opće riječi koje bi mogle
 * zavarati („podrska”, „logomedo”). `k<broj>` je privremeni handle iz backfilla i ne smije se birati.
 */
export const REZERVIRANO: ReadonlySet<string> = new Set([
  "admin", "administrator", "api", "app", "assets", "auth", "b", "bok", "cijene", "clanovi", "dijete", "docs",
  "help", "info", "ja", "korisnici", "kuponi", "login", "logomedo", "logout", "logoped", "logopedi", "mail",
  "me", "moderator", "novi", "nova", "null", "o", "odjava", "organizacije", "organizacija", "podrska", "pomoc",
  "postavke", "prijatelji", "prijava", "pristup", "privatnost", "profil", "root", "staging", "static", "superadmin",
  "support", "system", "sustav", "undefined", "uprava", "uvjeti", "www", "zbirke", "zbirka",
]);

const OBLIK = /^[a-z0-9](?:[a-z0-9-]*[a-z0-9])?$/;
const PRIVREMENI = /^k\d+$/;

/** Mala slova, bez razmaka na rubovima, `č→c` itd., razmaci i podvlake u crticu. */
export function normalizirajHandle(ulaz: string): string {
  return ulaz
    .trim()
    .toLowerCase()
    .replace(/đ/g, "d")
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/[\s_]+/g, "-");
}

/** Je li handle privremeni `k<id>` iz backfilla (korisnik ga još nije izabrao). */
export const jePrivremeniHandle = (h: string): boolean => PRIVREMENI.test(h);

/** null = ispravan; inače poruka za korisnika. Prima već normaliziran handle. */
export function provjeriHandle(h: string): string | null {
  if (h.length < HANDLE_MIN || h.length > HANDLE_MAX) return `Ime mora imati od ${HANDLE_MIN} do ${HANDLE_MAX} znakova.`;
  if (!OBLIK.test(h)) return "Dopuštena su mala slova, brojke i crtica (ne na početku ni na kraju).";
  if (h.includes("--")) return "Dvije crtice zaredom nisu dopuštene.";
  if (REZERVIRANO.has(h) || PRIVREMENI.test(h)) return "To ime nije dostupno.";
  return null;
}
