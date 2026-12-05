// Filtri za dnevnik aktivnosti i pregled slika/izgovora (docs/rbac/, odluka 9). Pravo na zadatke i
// bilježnice od S2 organizacija (docs/organizacije/) daje src/lib/org/pristup.ts (stari filtar po autoru je
// uklonjen). Čisti TS, bez `cloudflare:workers`.
import type { Uloga } from "./ovlasti.ts";

type Tko = { uloga: Uloga; email: string };

/** Filtar za dnevnik aktivnosti: null = sve (superadmin); e-mail = samo njegovi zapisi, bez administracije. */
export function aktivnostFiltar(s: Pick<Tko, "uloga" | "email">): string | null {
  return s.uloga === "superadmin" ? null : s.email;
}

/**
 * Filtar za pregled slika i izgovora: null = sve (superadmin bez odabira), e-mail = samo ono što je
 * taj korisnik poslao. Logoped uvijek vidi samo svoje; superadmin može suziti na jednog korisnika.
 */
export function pregledFiltar(s: Pick<Tko, "uloga" | "email">, korisnik?: string | null): string | null {
  if (s.uloga === "superadmin") return korisnik?.trim().toLowerCase() || null;
  return s.email.trim().toLowerCase();
}
