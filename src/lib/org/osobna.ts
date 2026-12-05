// Osobna organizacija (docs/organizacije/, odluka 4): svaki redak `korisnici` ima točno jednu i
// korisnik je Admin u njoj. Migracija 0052 ju je napravila postojećima; ovdje nastaje za nove, na
// svakom mjestu gdje nastaje redak `korisnici` (pozivnica i kupon kroz pozivi.ts, superadmin lijeno
// u zadaci/baza.ts). Idempotentno: ponovni poziv ne mijenja ništa, a izgubljeno Admin članstvo vraća.
import { env } from "cloudflare:workers";

/** Kako naći korisnika: e-mail (mala slova) ili SQL izraz koji vraća e-mail, s parametrima. */
export type KojiKorisnik = string | { sql: string; args: unknown[] };

function uvjet(k: KojiKorisnik): { sql: string; args: unknown[] } {
  return typeof k === "string" ? { sql: "?", args: [k.trim().toLowerCase()] } : { sql: `(${k.sql})`, args: k.args };
}

/**
 * Dvije naredbe za `db.batch`, iza naredbe koja stvara redak `korisnici`. Ako korisnika nema
 * (npr. pozivnica nije potrošena u ovom batchu), ne rade ništa. Handle je privremeni `k<id>`.
 */
export function naredbeOsobneOrg(db: D1Database, k: KojiKorisnik): D1PreparedStatement[] {
  const { sql, args } = uvjet(k);
  return [
    db.prepare(
      `INSERT INTO organizacije (handle, osobna_korisnik_id)
       SELECT 'k' || k.id, k.id FROM korisnici k WHERE k.email = ${sql}
       ON CONFLICT DO NOTHING`,
    ).bind(...args),
    db.prepare(
      `INSERT INTO clanstva (org_id, korisnik_id, uloga)
       SELECT o.id, k.id, 'admin' FROM korisnici k JOIN organizacije o ON o.osobna_korisnik_id = k.id
       WHERE k.email = ${sql}
       ON CONFLICT (org_id, korisnik_id) DO UPDATE SET uloga = 'admin'`,
    ).bind(...args),
  ];
}

/** Osiguraj osobnu organizaciju postojećem korisniku; vraća njen id ili null ako korisnika nema. */
export async function osigurajOsobnuOrg(email: string, db: D1Database = env.DB): Promise<number | null> {
  await db.batch(naredbeOsobneOrg(db, email));
  return osobnaOrgId(email, db);
}

export async function osobnaOrgId(email: string, db: D1Database = env.DB): Promise<number | null> {
  return db.prepare(
    "SELECT o.id FROM organizacije o JOIN korisnici k ON k.id = o.osobna_korisnik_id WHERE k.email = ?",
  ).bind(email.trim().toLowerCase()).first<number>("id");
}
