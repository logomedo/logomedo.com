// Upiti za pravo pristupa (docs/organizacije/). Učitava gledatelja po zahtjevu (odluka 13, bez
// predmemorije); samo pravilo je u pristup.ts.
import { env } from "cloudflare:workers";
import type { Uloga } from "../admin/ovlasti.ts";
import { napraviGledatelja, type Gledatelj, type UlogaOrg, type ZbirkaPristup } from "./pristup.ts";

/**
 * SQL izraz „profil organizacije je javan” (pristup.ts `profil_javan`, odluka 403), isto pravilo kao
 * `smijeVidjetiProfil` za strance: osobna organizacija, „Javni profil” uključen, vlasnik aktivan, handle
 * izabran (nije privremeni `k<broj>`). `o` = organizacije, `k` = korisnici (LEFT JOIN na vlasnika).
 */
export const profilJavanSql = (o = "o", k = "k") =>
  `(${o}.osobna_korisnik_id IS NOT NULL AND ${k}.javni_profil = 1 AND ${k}.aktivan = 1
    AND NOT (${o}.handle GLOB 'k[0-9]*' AND substr(${o}.handle, 2) NOT GLOB '*[^0-9]*'))`;

/** Članstva u neobrisanim organizacijama i organizacije čiji je neki Admin prihvaćeni prijatelj. */
export async function ucitajGledatelja(
  s: { uloga: Uloga; korisnikId: number | null },
  db: D1Database = env.DB,
): Promise<Gledatelj> {
  if (s.korisnikId == null) return napraviGledatelja(s);
  const [clanstva, prijatelji] = await db.batch([
    db.prepare(
      `SELECT c.org_id, c.uloga FROM clanstva c JOIN organizacije o ON o.id = c.org_id
       WHERE c.korisnik_id = ?1 AND o.obrisan_at IS NULL`,
    ).bind(s.korisnikId),
    db.prepare(
      `SELECT DISTINCT c.org_id FROM prijateljstva p
       JOIN clanstva c ON c.uloga = 'admin' AND c.korisnik_id = CASE WHEN p.od_id = ?1 THEN p.za_id ELSE p.od_id END
       WHERE p.status = 'prihvaceno' AND (p.od_id = ?1 OR p.za_id = ?1)`,
    ).bind(s.korisnikId),
  ]);
  return napraviGledatelja(
    s,
    clanstva.results as { org_id: number; uloga: UlogaOrg }[],
    (prijatelji.results as { org_id: number }[]).map((r) => r.org_id),
  );
}

/**
 * Zbirke (s vidljivošću i stanjem organizacije) u kojima je zadatak ili bilježnica. Zadatak je u zbirci
 * i kad je u bilježnici koja je u zbirci (odluka 402): bilježnica se čita sa svojim zadacima.
 */
export async function zbirkeStavke(
  vrsta: "zadatak" | "biljeznica",
  id: number,
  db: D1Database = env.DB,
): Promise<ZbirkaPristup[]> {
  const kroz = vrsta === "zadatak"
    // Kroz bilježnicu samo zadatak iste organizacije kao zbirka: tuđi zadatak u bilježnici se tako ne otvara.
    ? `s.zadatak_id = ?1 OR (s.biljeznica_id IN (SELECT biljeznica_id FROM biljeznica_zadaci WHERE zadatak_id = ?1)
         AND z.org_id = (SELECT org_id FROM zadaci WHERE id = ?1))`
    : `s.biljeznica_id = ?1`;
  return (await db.prepare(
    `SELECT DISTINCT z.id, z.org_id, z.vidljivost, z.obrisan_at, o.obrisan_at AS org_obrisan_at, ${profilJavanSql()} AS profil_javan
     FROM zbirka_stavke s JOIN zbirke z ON z.id = s.zbirka_id JOIN organizacije o ON o.id = z.org_id
     LEFT JOIN korisnici k ON k.id = o.osobna_korisnik_id
     WHERE ${kroz}`,
  ).bind(id).all<ZbirkaPristup>()).results;
}
