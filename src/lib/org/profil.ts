// Javni profil i handle (docs/organizacije/, S3, odluke 9, 10, 11, 300+). Postavke (`/admin/postavke`)
// mijenjaju handle osobne organizacije, „Javni profil” (`korisnici.javni_profil`) i kratki opis
// (`organizacije.opis`); `/admin/o/<handle>` čita profil, `/admin/o` traži logopede. Tko smije vidjeti
// profil i zbirke odlučuje pristup.ts (`smijeVidjetiProfil`, `smijeVidjetiZbirku`), ne ovi upiti.
// E-mail se ovdje nikad ne čita ni ne vraća.
import { env } from "cloudflare:workers";
import { jePrivremeniHandle, normalizirajHandle, provjeriHandle } from "./handle.ts";
import { smijeUpravljati, smijeVidjetiProfil, smijeVidjetiZbirku, ulogaUOrg, type Gledatelj, type UlogaOrg, type Vidljivost } from "./pristup.ts";

export const OPIS_MAX = 280;
/** Najviše rezultata traženja (S3 paket). */
export const TRAZI_MAX = 20;
/** Najkraći upit traženja; kraći ne vraća ništa (inače bi „a” izlistao sve). */
export const TRAZI_MIN = 2;

export interface MojProfil {
  orgId: number;
  /** Trenutni handle, i privremeni `k<id>`. */
  handle: string;
  /** Je li korisnik handle izabrao (nije privremeni). */
  izabran: boolean;
  javni: boolean;
  opis: string;
}

/** Postavke profila za korisnika (redak `korisnici` i osobna organizacija moraju postojati). */
export async function mojProfil(korisnikId: number, db: D1Database = env.DB): Promise<MojProfil | null> {
  const r = await db.prepare(
    `SELECT o.id, o.handle, o.opis, k.javni_profil FROM organizacije o JOIN korisnici k ON k.id = o.osobna_korisnik_id
     WHERE k.id = ?`,
  ).bind(korisnikId).first<{ id: number; handle: string; opis: string | null; javni_profil: number }>();
  if (!r) return null;
  return { orgId: r.id, handle: r.handle, izabran: !jePrivremeniHandle(r.handle), javni: r.javni_profil === 1, opis: r.opis ?? "" };
}

export type ProvjeraHandlea = { handle: string; greska: string | null };

/**
 * Provjera handlea za upis (i uživo u Postavkama): oblik (handle.ts) i zauzetost u jednom prostoru
 * imena korisnika i organizacija (odluka 10). `mojaOrgId` = vlastita organizacija, njen handle nije „zauzet”.
 */
export async function provjeriSlobodan(ulaz: string, mojaOrgId: number | null, db: D1Database = env.DB): Promise<ProvjeraHandlea> {
  const handle = normalizirajHandle(ulaz);
  const greska = provjeriHandle(handle);
  if (greska) return { handle, greska };
  const zauzet = await db.prepare("SELECT 1 FROM organizacije WHERE handle = ? AND id IS NOT ?").bind(handle, mojaOrgId).first();
  return { handle, greska: zauzet ? "To ime je zauzeto." : null };
}

const sredi = (t: unknown) => (typeof t === "string" ? t.replace(/\s+/g, " ").trim() : "");

export type Ishod = { ok: true } | { ok: false; greska: string };

/**
 * Spremi handle, „Javni profil” i opis. Prazan handle = bez promjene. Javni profil traži izabran handle
 * (inače nema adrese ni imena za traženje). Utrka na isti handle: UNIQUE u bazi, poruka kao „zauzeto”.
 */
export async function spremiJavniProfil(
  kor: { korisnikId: number; orgId: number },
  unos: { handle: unknown; javni: unknown; opis: unknown },
  db: D1Database = env.DB,
): Promise<Ishod> {
  const sada = await mojProfil(kor.korisnikId, db);
  if (!sada || sada.orgId !== kor.orgId) return { ok: false, greska: "Profil nije pronađen." };
  const opis = sredi(unos.opis);
  if ([...opis].length > OPIS_MAX) return { ok: false, greska: `Opis može imati najviše ${OPIS_MAX} znakova.` };
  let handle = sada.handle;
  const upisan = sredi(unos.handle);
  if (upisan && normalizirajHandle(upisan) !== sada.handle) {
    const p = await provjeriSlobodan(upisan, kor.orgId, db);
    if (p.greska) return { ok: false, greska: p.greska };
    handle = p.handle;
  }
  const javni = unos.javni === true || unos.javni === "1" || unos.javni === "on";
  if (javni && jePrivremeniHandle(handle)) return { ok: false, greska: "Za javni profil prvo izaberi ime profila." };
  try {
    await db.batch([
      db.prepare("UPDATE organizacije SET handle = ?, opis = ? WHERE id = ?").bind(handle, opis || null, kor.orgId),
      db.prepare("UPDATE korisnici SET javni_profil = ? WHERE id = ?").bind(javni ? 1 : 0, kor.korisnikId),
    ]);
  } catch (e) {
    if (/UNIQUE/i.test(String(e))) return { ok: false, greska: "To ime je zauzeto." };
    throw e;
  }
  return { ok: true };
}

export interface ZbirkaNaProfilu {
  id: number;
  handle: string;
  naziv: string;
  opis: string | null;
  vidljivost: Vidljivost;
  /** Neobrisani zadaci u zbirci (izravno, bez onih kroz bilježnice). */
  zadataka: number;
  biljeznica: number;
}

export interface Profil {
  orgId: number;
  handle: string;
  /** Naziv organizacije, za osobnu ime korisnika, a bez imena handle. Nikad e-mail. */
  ime: string;
  opis: string;
  osobna: boolean;
  javni: boolean;
  /** Svoj profil (vlasnik osobne; za dodatnu Admin): vidi poveznicu na Postavke. Admin tuđe osobne nije „moj” (S6). */
  moj: boolean;
  /** Gledateljeva uloga u organizaciji (S6), null = nije član (superadmin nije član, odluka 12). */
  uloga: UlogaOrg | null;
  /** Admin organizacije (članovi, zahtjevi); superadmin ne, on upravlja preko stranice članova izravno. */
  upravlja: boolean;
  /** Samo zbirke koje gledatelj smije vidjeti, s brojem zadataka (S4). */
  zbirke: ZbirkaNaProfilu[];
}

/** Profil po handleu, ili null (= 404) ako ne postoji ili ga gledatelj ne smije vidjeti. */
export async function ucitajProfil(ulaz: string, g: Gledatelj, db: D1Database = env.DB): Promise<Profil | null> {
  const handle = ulaz.trim().toLowerCase();
  if (!handle || handle.length > 60) return null;
  const o = await db.prepare(
    `SELECT o.id, o.handle, o.naziv, o.opis, o.osobna_korisnik_id, o.obrisan_at, o.javni, k.ime, k.javni_profil, k.aktivan
     FROM organizacije o LEFT JOIN korisnici k ON k.id = o.osobna_korisnik_id WHERE o.handle = ?`,
  ).bind(handle).first<{
    id: number; handle: string; naziv: string | null; opis: string | null; osobna_korisnik_id: number | null; javni: number;
    obrisan_at: string | null; ime: string | null; javni_profil: number | null; aktivan: number | null;
  }>();
  if (!o) return null;
  const osobna = o.osobna_korisnik_id != null;
  // Dodatna organizacija: „Javni profil” uključuje njen Admin (S8, odluka 802, zamjenjuje 302).
  const javni = osobna ? o.javni_profil === 1 : o.javni === 1;
  const pristup = {
    org_id: o.id, javni, izabran_handle: !jePrivremeniHandle(o.handle),
    vlasnik_aktivan: !osobna || o.aktivan === 1, org_obrisan_at: o.obrisan_at,
  };
  if (!smijeVidjetiProfil(g, pristup)) return null;
  const zbirke = (await db.prepare(
    `SELECT z.id, z.org_id, z.handle, z.naziv, z.opis, z.vidljivost, z.obrisan_at,
       (SELECT COUNT(*) FROM zbirka_stavke s JOIN zadaci t ON t.id = s.zadatak_id AND t.obrisan_at IS NULL
         WHERE s.zbirka_id = z.id) AS zadataka,
       (SELECT COUNT(*) FROM zbirka_stavke s WHERE s.zbirka_id = z.id AND s.biljeznica_id IS NOT NULL) AS biljeznica
     FROM zbirke z WHERE z.org_id = ? AND z.obrisan_at IS NULL ORDER BY z.updated_at DESC, z.id DESC`,
  ).bind(o.id).all<ZbirkaNaProfilu & { org_id: number; obrisan_at: string | null }>()).results
    .filter((z) => smijeVidjetiZbirku(g, {
      ...z, org_obrisan_at: o.obrisan_at, profil_javan: javni && pristup.izabran_handle && pristup.vlasnik_aktivan,
    }))
    .map(({ id, handle, naziv, opis, vidljivost, zadataka, biljeznica }) => ({ id, handle, naziv, opis, vidljivost, zadataka, biljeznica }));
  return {
    orgId: o.id, handle: o.handle, ime: (o.naziv ?? o.ime ?? "").trim() || o.handle, opis: o.opis ?? "",
    osobna, javni, zbirke,
    moj: osobna ? o.osobna_korisnik_id === g.korisnikId : !g.superadmin && smijeUpravljati(g, o.id),
    uloga: ulogaUOrg(g, o.id), upravlja: !g.superadmin && smijeUpravljati(g, o.id),
  };
}

export interface Logoped { handle: string; ime: string; opis: string }

/** Bez dijakritika i velikih slova, za usporedbu imena („Čolić” = „colic”). */
const presavij = (t: string) => t.toLowerCase().replace(/đ/g, "d").normalize("NFD").replace(/[̀-ͯ]/g, "");

/**
 * Traženje logopeda i organizacija po imenu ili handleu: samo javni profili (opt-in, izabran handle, aktivan korisnik,
 * neobrisana organizacija; dodatna organizacija s uključenim „Javnim profilom”, S8), i za superadmina. Najviše TRAZI_MAX. Usporedba je u kodu (SQLite `lower`
 * ne zna č/ć/š/ž); javnih profila je malo (odluka 303). Prvo oni kojima ime ili handle počinje upitom.
 */
export async function traziLogopede(upit: string, db: D1Database = env.DB): Promise<Logoped[]> {
  const q = presavij(upit.trim().replace(/^@/, ""));
  if ([...q].length < TRAZI_MIN) return [];
  const qHandle = normalizirajHandle(q);
  const { results } = await db.prepare(
    `SELECT o.handle, o.opis, k.ime FROM organizacije o JOIN korisnici k ON k.id = o.osobna_korisnik_id
     WHERE k.javni_profil = 1 AND k.aktivan = 1 AND o.obrisan_at IS NULL
     UNION ALL
     SELECT o.handle, o.opis, o.naziv FROM organizacije o WHERE o.osobna_korisnik_id IS NULL AND o.javni = 1 AND o.obrisan_at IS NULL`,
  ).all<{ handle: string; opis: string | null; ime: string | null }>();
  const pogoci: (Logoped & { pocinje: boolean })[] = [];
  for (const r of results) {
    if (jePrivremeniHandle(r.handle)) continue;
    const ime = (r.ime ?? "").trim() || r.handle;
    const i = presavij(ime);
    if (!i.includes(q) && !r.handle.includes(qHandle)) continue;
    const pocinje = i.startsWith(q) || i.split(/\s+/).some((d) => d.startsWith(q)) || r.handle.startsWith(qHandle);
    pogoci.push({ handle: r.handle, ime, opis: r.opis ?? "", pocinje });
  }
  pogoci.sort((a, b) => Number(b.pocinje) - Number(a.pocinje) || a.ime.localeCompare(b.ime, "hr"));
  return pogoci.slice(0, TRAZI_MAX).map(({ pocinje: _, ...l }) => l);
}
