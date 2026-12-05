// Migracija 0052 (organizacije) i backfill nad postojećim podacima (docs/organizacije/, S1), plus
// osobna organizacija za nove korisnike (osobna.ts) i učitavanje gledatelja (baza.ts).
import { test, beforeEach } from "node:test";
import assert from "node:assert/strict";
import { napraviD1, procitajMigraciju } from "../test/d1.ts";
import { env } from "../test/cloudflare-workers.ts";
import { naredbeOsobneOrg, osigurajOsobnuOrg, osobnaOrgId } from "./osobna.ts";
import { ucitajGledatelja, zbirkeStavke } from "./baza.ts";
import { filtarCitanja, smijeVidjetiSadrzaj } from "./pristup.ts";
import { korisnikId, postaviLogopedskiMod } from "../zadaci/baza.ts";
import { izdaj, iskoristi } from "../admin/pozivi.ts";

const SA = "sa@primjer.test";

beforeEach(() => {
  env.DB = napraviD1();
  env.ADMIN_EMAILS = SA;
});
const db = () => env.DB as D1Database;
const broj = async (sql: string) => (await db().prepare(sql).first<{ n: number }>())!.n;

/** Tri provjerna upita iz S1 (isti idu na staging): svi moraju vratiti 0. */
export const PROVJERE = {
  zadaci_bez_org: "SELECT COUNT(*) AS n FROM zadaci WHERE org_id IS NULL",
  biljeznice_bez_org: "SELECT COUNT(*) AS n FROM biljeznice WHERE org_id IS NULL",
  korisnik_bez_osobne: "SELECT COUNT(*) AS n FROM korisnici k WHERE NOT EXISTS (SELECT 1 FROM organizacije o WHERE o.osobna_korisnik_id = k.id)",
  osobna_bez_admina: `SELECT COUNT(*) AS n FROM organizacije o WHERE o.osobna_korisnik_id IS NOT NULL AND NOT EXISTS
    (SELECT 1 FROM clanstva c WHERE c.org_id = o.id AND c.korisnik_id = o.osobna_korisnik_id AND c.uloga = 'admin')`,
  org_vlasnik_razlicit_od_autora: `SELECT (SELECT COUNT(*) FROM zadaci z JOIN organizacije o ON o.id = z.org_id WHERE o.osobna_korisnik_id != z.autor_id)
    + (SELECT COUNT(*) FROM biljeznice b JOIN organizacije o ON o.id = b.org_id WHERE o.osobna_korisnik_id != b.autor_id) AS n`,
};

async function provjere(): Promise<Record<string, number>> {
  const r: Record<string, number> = {};
  for (const [k, sql] of Object.entries(PROVJERE)) r[k] = await broj(sql);
  return r;
}
const nule = Object.fromEntries(Object.keys(PROVJERE).map((k) => [k, 0]));

test("backfill: svaki korisnik (i neaktivan, i 'admin') dobiva osobnu org i Admin; zadaci i bilježnice u org autora", async () => {
  env.DB = napraviD1({ doMigracije: "0051" });
  const ins = (sql: string, ...a: unknown[]) => db().prepare(sql).bind(...a).first<number>("id");
  const ana = (await ins("INSERT INTO korisnici (email, uloga, aktivan) VALUES ('ana@primjer.test', 'logoped', 1) RETURNING id"))!;
  const bivsi = (await ins("INSERT INTO korisnici (email, uloga, aktivan, deaktiviran_at) VALUES ('bivsi@primjer.test', 'logoped', 0, '2026-11-01') RETURNING id"))!;
  const sa = (await ins("INSERT INTO korisnici (email, uloga) VALUES (?, 'admin') RETURNING id", SA))!;
  const zadatak = (autor: number, legacy: string | null = null, obrisan: string | null = null) =>
    ins("INSERT INTO zadaci (autor_id, vrsta, legacy_path, obrisan_at) VALUES (?, 'odabir', ?, ?) RETURNING id", autor, legacy, obrisan);
  await zadatak(ana); await zadatak(ana, null, "2026-11-30"); await zadatak(bivsi); await zadatak(sa, "working-sheets/x");
  await ins("INSERT INTO biljeznice (slug, naslov, autor_id) VALUES ('b1', 'B', ?) RETURNING id", ana);
  await ins("INSERT INTO biljeznice (slug, naslov, autor_id) VALUES ('b2', 'B', ?) RETURNING id", sa);

  await db().exec(procitajMigraciju("0052_organizacije.sql"));

  assert.deepEqual(await provjere(), nule);
  const org = await db().prepare("SELECT handle, naziv, osobna_korisnik_id FROM organizacije ORDER BY id").all();
  assert.deepEqual(org.results, [
    { handle: `k${ana}`, naziv: null, osobna_korisnik_id: ana },
    { handle: `k${bivsi}`, naziv: null, osobna_korisnik_id: bivsi },
    { handle: `k${sa}`, naziv: null, osobna_korisnik_id: sa },
  ]);
  assert.equal(await broj("SELECT COUNT(*) AS n FROM clanstva"), 3, "samo vlasnik, nitko drugi");
  assert.equal(await broj("SELECT COUNT(*) AS n FROM clanstva WHERE uloga != 'admin'"), 0);
  assert.equal(await broj("SELECT COUNT(*) AS n FROM korisnici WHERE javni_profil != 0"), 0, "profil je opt-in");
  assert.equal(await broj("SELECT COUNT(*) AS n FROM zadaci WHERE obrisan_at IS NOT NULL AND org_id IS NOT NULL"), 1, "i obrisani dobiju org");
});

test("nepromijenjeno ponašanje nakon backfilla: logoped kroz org filtar vidi točno svoje zadatke", async () => {
  env.DB = napraviD1({ doMigracije: "0051" });
  const ins = (sql: string, ...a: unknown[]) => db().prepare(sql).bind(...a).first<number>("id");
  const a = (await ins("INSERT INTO korisnici (email, uloga) VALUES ('a@primjer.test', 'logoped') RETURNING id"))!;
  const b = (await ins("INSERT INTO korisnici (email, uloga) VALUES ('b@primjer.test', 'logoped') RETURNING id"))!;
  for (const autor of [a, a, b]) await ins("INSERT INTO zadaci (autor_id, vrsta) VALUES (?, 'odabir') RETURNING id", autor);
  await db().exec(procitajMigraciju("0052_organizacije.sql"));
  for (const k of [a, b]) {
    const g = await ucitajGledatelja({ uloga: "logoped", korisnikId: k });
    const poOrg = (await db().prepare("SELECT id FROM zadaci WHERE org_id IN (SELECT value FROM json_each(?)) ORDER BY id").bind(filtarCitanja(g)).all()).results;
    const poAutoru = (await db().prepare("SELECT id FROM zadaci WHERE autor_id = ? ORDER BY id").bind(k).all()).results;
    assert.deepEqual(poOrg, poAutoru);
  }
});

test("migracija na praznoj bazi i ograničenja tablica", async () => {
  assert.deepEqual(await provjere(), nule);
  const k = (await db().prepare("INSERT INTO korisnici (email) VALUES ('x@primjer.test') RETURNING id").first<number>("id"))!;
  const j = (await db().prepare("INSERT INTO korisnici (email) VALUES ('y@primjer.test') RETURNING id").first<number>("id"))!;
  const odbij = (sql: string, ...a: unknown[]) => assert.rejects(db().prepare(sql).bind(...a).run(), sql);
  await odbij("INSERT INTO organizacije (handle, naziv) VALUES ('Velika', 'X')");
  await odbij("INSERT INTO organizacije (handle, naziv) VALUES ('ana_k', 'X')");
  await odbij("INSERT INTO organizacije (handle) VALUES ('bez-naziva')", );
  const org = (await db().prepare("INSERT INTO organizacije (handle, naziv) VALUES ('vrtic', 'Vrtić') RETURNING id").first<number>("id"))!;
  await odbij("INSERT INTO organizacije (handle, naziv) VALUES ('vrtic', 'Drugi')");
  await odbij("INSERT INTO clanstva (org_id, korisnik_id, uloga) VALUES (?, ?, 'vlasnik')", org, k);
  await odbij("INSERT INTO zbirke (org_id, handle, naziv, vidljivost, autor_id) VALUES (?, 'r', 'R', 'svima', ?)", org, k);
  const zb = (await db().prepare("INSERT INTO zbirke (org_id, handle, naziv, autor_id) VALUES (?, 'glas-r', 'Glas R', ?) RETURNING id").bind(org, k).first<number>("id"))!;
  await odbij("INSERT INTO zbirke (org_id, handle, naziv, autor_id) VALUES (?, 'glas-r', 'Opet', ?)", org, k);
  const z = (await db().prepare("INSERT INTO zadaci (autor_id, vrsta) VALUES (?, 'odabir') RETURNING id").bind(k).first<number>("id"))!;
  const b = (await db().prepare("INSERT INTO biljeznice (slug, naslov, autor_id) VALUES ('s', 'S', ?) RETURNING id").bind(k).first<number>("id"))!;
  await odbij("INSERT INTO zbirka_stavke (zbirka_id, redoslijed) VALUES (?, 1)", zb);
  await odbij("INSERT INTO zbirka_stavke (zbirka_id, zadatak_id, biljeznica_id, redoslijed) VALUES (?, ?, ?, 1)", zb, z, b);
  await db().prepare("INSERT INTO zbirka_stavke (zbirka_id, zadatak_id, redoslijed) VALUES (?, ?, 1)").bind(zb, z).run();
  await odbij("INSERT INTO zbirka_stavke (zbirka_id, zadatak_id, redoslijed) VALUES (?, ?, 2)", zb, z);
  await db().prepare("INSERT INTO prijateljstva (od_id, za_id) VALUES (?, ?)").bind(k, j).run();
  await odbij("INSERT INTO prijateljstva (od_id, za_id) VALUES (?, ?)", j, k);
  await odbij("INSERT INTO prijateljstva (od_id, za_id) VALUES (?, ?)", k, k);
  await db().prepare("INSERT INTO zahtjevi_clanstva (org_id, korisnik_id) VALUES (?, ?)").bind(org, k).run();
  await odbij("INSERT INTO zahtjevi_clanstva (org_id, korisnik_id) VALUES (?, ?)", org, k);
  await odbij("UPDATE zahtjevi_clanstva SET status = 'odobren'");
});

test("osigurajOsobnuOrg: idempotentno, vraća izgubljeno Admin članstvo, nepostojeći korisnik → null", async () => {
  await db().prepare("INSERT INTO korisnici (email) VALUES ('nova@primjer.test')").run();
  const id = await osigurajOsobnuOrg("Nova@Primjer.test");
  assert.ok(id);
  assert.equal(await osigurajOsobnuOrg("nova@primjer.test"), id);
  assert.equal(await broj("SELECT COUNT(*) AS n FROM organizacije"), 1);
  await db().prepare("UPDATE clanstva SET uloga = 'read'").run();
  await osigurajOsobnuOrg("nova@primjer.test");
  assert.equal(await broj("SELECT COUNT(*) AS n FROM clanstva WHERE uloga = 'admin'"), 1);
  assert.equal(await osigurajOsobnuOrg("nema@primjer.test"), null);
  assert.deepEqual(await provjere(), nule);
});

test("superadmin: korisnikId i postaviLogopedskiMod stvaraju redak i osobnu org", async () => {
  const id = await korisnikId(SA);
  assert.equal(await korisnikId(SA), id);
  assert.ok(await osobnaOrgId(SA));
  env.DB = napraviD1();
  await postaviLogopedskiMod(SA, false);
  assert.ok(await osobnaOrgId(SA));
  assert.deepEqual(await provjere(), nule);
});

test("pozivnica (i kupon, koji ide kroz pozivnicu): novi logoped dobiva osobnu org; potrošena pozivnica ne stvara ništa", async () => {
  const kljuc = (id: string) => ({ id, publicKey: "AAAA", counter: 0, transports: "internal", rpId: "logomedo.com" });
  const { token } = await izdaj({ email: "pozvana@primjer.test", ime: "Ana" }, SA);
  assert.ok(await iskoristi(token, kljuc("k1")));
  assert.ok(await osobnaOrgId("pozvana@primjer.test"));
  assert.equal(await iskoristi(token, kljuc("k2")), null);
  assert.equal(await broj("SELECT COUNT(*) AS n FROM organizacije"), 1);
  assert.deepEqual(await provjere(), nule);
});

test("naredbeOsobneOrg s izrazom koji ne nađe korisnika ne radi ništa", async () => {
  await db().batch(naredbeOsobneOrg(db(), { sql: "SELECT email FROM pozivi WHERE token_hash = ?", args: ["nema"] }));
  assert.equal(await broj("SELECT COUNT(*) AS n FROM organizacije"), 0);
});

test("ucitajGledatelja: članstva bez obrisanih organizacija, prijatelji kroz Admine; zbirkeStavke", async () => {
  const ids: number[] = [];
  for (const e of ["a", "b", "c"]) {
    await db().prepare("INSERT INTO korisnici (email) VALUES (?)").bind(`${e}@primjer.test`).run();
    await osigurajOsobnuOrg(`${e}@primjer.test`);
    ids.push((await db().prepare("SELECT id FROM korisnici WHERE email = ?").bind(`${e}@primjer.test`).first<number>("id"))!);
  }
  const [a, b, c] = ids;
  const orgA = (await osobnaOrgId("a@primjer.test"))!;
  const orgB = (await osobnaOrgId("b@primjer.test"))!;
  const orgC = (await osobnaOrgId("c@primjer.test"))!;
  await db().prepare("INSERT INTO prijateljstva (od_id, za_id, status) VALUES (?, ?, 'prihvaceno'), (?, ?, 'zahtjev')").bind(b, a, a, c).run();
  const brisana = (await db().prepare("INSERT INTO organizacije (handle, naziv, obrisan_at) VALUES ('stara', 'Stara', '2026-12-01') RETURNING id").first<number>("id"))!;
  await db().prepare("INSERT INTO clanstva (org_id, korisnik_id, uloga) VALUES (?, ?, 'write')").bind(brisana, a).run();

  const g = await ucitajGledatelja({ uloga: "logoped", korisnikId: a });
  assert.deepEqual([...g.clanstva], [[orgA, "admin"]]);
  assert.deepEqual([...g.prijateljskeOrg], [orgB], "zahtjev koji nije prihvaćen ne broji se");
  assert.equal((await ucitajGledatelja({ uloga: "superadmin", korisnikId: null })).superadmin, true);

  const zb = (await db().prepare("INSERT INTO zbirke (org_id, handle, naziv, vidljivost, autor_id) VALUES (?, 'r', 'R', 'prijatelji', ?) RETURNING id").bind(orgB, b).first<number>("id"))!;
  const z = (await db().prepare("INSERT INTO zadaci (autor_id, vrsta, org_id) VALUES (?, 'odabir', ?) RETURNING id").bind(b, orgB).first<number>("id"))!;
  await db().prepare("INSERT INTO zbirka_stavke (zbirka_id, zadatak_id, redoslijed) VALUES (?, ?, 1)").bind(zb, z).run();
  const zbirke = await zbirkeStavke("zadatak", z);
  assert.equal(smijeVidjetiSadrzaj(g, { org_id: orgB }, zbirke), true, "prijatelj vidi zadatak iz zbirke „prijatelji”");
  const gc = await ucitajGledatelja({ uloga: "logoped", korisnikId: c });
  assert.equal(smijeVidjetiSadrzaj(gc, { org_id: orgB }, zbirke), false, "stranac ne vidi");
  assert.ok(orgC);
});
