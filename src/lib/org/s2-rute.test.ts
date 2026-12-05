// S2 (docs/organizacije/): zadaci i bilježnice kroz organizaciju. Test „nepromijenjeno ponašanje” po
// ruti s popisa mjesta (research/2026-12-05-mjesta-vlasnistva.md, brojevi #n): logoped A ne vidi i ne
// mijenja zadatak/bilježnicu B (404), vidi svoje, superadmin vidi sve; bilježnica s tuđim zadatkom radi
// kao prije. Uz to Read član (S6 uloga, ovdje upisana ručno) vidi, a ne piše (403). Nad svim migracijama.
// Nasljednik testova autorFiltar iz src/lib/admin/vlasnistvo.test.ts.
import { kolacici } from "../test/kolacici.ts";
import { test, beforeEach } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync, statSync } from "node:fs";
import { join } from "node:path";
import { napraviD1 } from "../test/d1.ts";
import { env } from "../test/cloudflare-workers.ts";
import { naredbeOsobneOrg, osobnaOrgId } from "./osobna.ts";
import { ucitajGledatelja } from "./baza.ts";
import { napraviGledatelja, smijePisati, type Gledatelj, type UlogaOrg } from "./pristup.ts";
import * as zadaci from "../zadaci/baza.ts";
import * as biljeznice from "../biljeznice.ts";
import * as aktivnost from "../aktivnost.ts";
import { POST as apiNoviZadatak } from "../../pages/admin/api/zadatak/index.ts";
import { POST as apiZadatak } from "../../pages/admin/api/zadatak/[id].ts";
import { POST as apiAktivnost } from "../../pages/admin/api/aktivnost/[id].ts";
import { GET as v1Zadaci } from "../../pages/api/v1/admin/zadaci.ts";
import { GET as v1Zadatak } from "../../pages/api/v1/admin/zadaci/[id].ts";
import { GET as v1Biljeznice } from "../../pages/api/v1/admin/biljeznice.ts";
import { GET as v1Biljeznica } from "../../pages/api/v1/admin/biljeznice/[slug].ts";

const SA = "sa@primjer.test";
const ANA = "ana@primjer.test";
const BORIS = "boris@primjer.test";

const db = () => env.DB as D1Database;
let ana = 0, boris = 0, saId = 0;
let gAna: Gledatelj, gBoris: Gledatelj, gSa: Gledatelj;

/** Logoped kao iz pozivnice: redak i osobna organizacija u istom batchu. */
async function logoped(email: string): Promise<number> {
  await db().batch([db().prepare("INSERT INTO korisnici (email, uloga) VALUES (?, 'logoped')").bind(email), ...naredbeOsobneOrg(db(), email)]);
  return (await db().prepare("SELECT id FROM korisnici WHERE email = ?").bind(email).first<number>("id"))!;
}
const gledatelj = (korisnikId: number) => ucitajGledatelja({ uloga: "logoped", korisnikId }, db());
const orgOd = async (email: string) => (await osobnaOrgId(email, db()))!;
/** Članstvo u tuđoj organizaciji (dolazi u S6 kroz zahtjeve; ovdje ručno). */
async function clan(korisnik: number, vlasnikEmail: string, uloga: UlogaOrg) {
  await db().prepare("INSERT INTO clanstva (org_id, korisnik_id, uloga) VALUES (?, ?, ?)").bind(await orgOd(vlasnikEmail), korisnik, uloga).run();
}

async function noviZadatak(email: string, naslov: string): Promise<number> {
  const { autorId, orgId } = await zadaci.autorIOrg(email);
  return zadaci.stvori(autorId, orgId, "odabir", null, naslov, "", { odnos: "rima", stavke: [] } as never);
}
const izmjena = (naslov: string) => ({ naslov, uputa: "", podrucje_id: null, stil: "", sadrzaj: { odnos: "rima", stavke: [] } });
const naslovZadatka = (id: number) => db().prepare("SELECT naslov FROM zadaci WHERE id = ?").bind(id).first<string>("naslov");
const orgZadatka = (id: number) => db().prepare("SELECT org_id FROM zadaci WHERE id = ?").bind(id).first<number>("org_id");
const obrisan = async (id: number) => (await db().prepare("SELECT obrisan_at FROM zadaci WHERE id = ?").bind(id).first<string | null>("obrisan_at")) !== null;
const sadrzajBiljeznice = async (id: number) =>
  (await db().prepare("SELECT zadatak_id FROM biljeznica_zadaci WHERE biljeznica_id = ? ORDER BY redoslijed").bind(id).all<{ zadatak_id: number }>())
    .results.map((r) => r.zadatak_id);
const polja = (naslov: string, zadaci: number[], slug = "") => ({ naslov, podnaslov: "", slug, javna: true, tema: "bozic" as const, zadaci });
const novaB = (email: string, naslov: string, slug = "") => biljeznice.nova(email, { naslov, podnaslov: "", slug, tema: "bozic" });
const ids = (r: { id: number }[]) => r.map((x) => x.id).sort((a, b) => a - b);

beforeEach(async () => {
  env.DB = napraviD1();
  env.ADMIN_EMAILS = SA;
  ana = await logoped(ANA);
  boris = await logoped(BORIS);
  saId = await zadaci.korisnikId(SA);
  gAna = await gledatelj(ana);
  gBoris = await gledatelj(boris);
  gSa = await ucitajGledatelja({ uloga: "superadmin", korisnikId: saId }, db());
});

// ---- Upis: novi zadatak i bilježnica dobivaju org_id (osobna organizacija) ----

test("stvori/nova/napraviBozicnu: org_id = osobna org autora; bez prava pisanja u org ne nastaje ništa", async () => {
  const z = await noviZadatak(ANA, "Anin");
  assert.equal(await orgZadatka(z), await orgOd(ANA));
  const b = await novaB(ANA, "Anina");
  assert.equal((await biljeznice.poId(b, gSa))?.org_id, await orgOd(ANA));
  const boz = await biljeznice.napraviBozicnu(BORIS);
  assert.equal((await biljeznice.poId(boz, gSa))?.org_id, await orgOd(BORIS));
  for (const zid of await sadrzajBiljeznice(boz)) assert.equal(await orgZadatka(zid), await orgOd(BORIS));
  // Ana u Borisovoj organizaciji ne smije pisati: stvori baca, redak ne nastaje.
  const prije = await db().prepare("SELECT COUNT(*) AS n FROM zadaci").first<number>("n");
  await assert.rejects(zadaci.stvori(ana, await orgOd(BORIS), "odabir", null, "Uljez", "", { odnos: "rima", stavke: [] } as never));
  await clan(ana, BORIS, "read");
  await assert.rejects(zadaci.stvori(ana, await orgOd(BORIS), "odabir", null, "Uljez", "", { odnos: "rima", stavke: [] } as never));
  assert.equal(await db().prepare("SELECT COUNT(*) AS n FROM zadaci").first<number>("n"), prije);
});

test("autorIOrg: logoped bez osobne org (pozivnica prije S2 deploya) je dobije; superadmin bez retka dobije redak i org", async () => {
  await db().prepare("INSERT INTO korisnici (email, uloga) VALUES ('stari@primjer.test', 'logoped')").run();
  const { orgId } = await zadaci.autorIOrg("stari@primjer.test");
  assert.equal(orgId, await orgOd("stari@primjer.test"));
  env.ADMIN_EMAILS = `${SA},drugi-sa@primjer.test`;
  const s = await zadaci.autorIOrg("drugi-sa@primjer.test");
  assert.equal(s.orgId, await orgOd("drugi-sa@primjer.test"));
});

// ---- #21 /admin/zadaci (popis, Obriši odabrane, Vrati, koš) ----

test("#21 /admin/zadaci: logoped samo svoje, superadmin sve s autorom; brisanje i vraćanje samo svoje", async () => {
  const a = await noviZadatak(ANA, "Anin");
  const b = await noviZadatak(BORIS, "Borisov");
  const s = await noviZadatak(SA, "Superadminov");
  assert.deepEqual(ids(await zadaci.popis(gAna)), [a]);
  assert.deepEqual(ids(await zadaci.popis(gBoris)), [b]);
  const svi = await zadaci.popis(gSa);
  assert.deepEqual(ids(svi), [a, b, s].sort((x, y) => x - y));
  assert.equal(svi.find((z) => z.id === b)?.autor, BORIS);

  assert.equal(await zadaci.obrisiVise([a, b], gAna), 1);
  assert.equal(await obrisan(a), true);
  assert.equal(await obrisan(b), false);
  assert.equal(await zadaci.obrisi(b, gAna), false);
  assert.equal(await zadaci.obrisi(b, gBoris), true);
  assert.deepEqual(ids(await zadaci.obrisani(gAna)), [a]);
  assert.deepEqual(ids(await zadaci.obrisani(gBoris)), [b]);
  assert.deepEqual(ids(await zadaci.obrisani(gSa)), [a, b].sort((x, y) => x - y));
  assert.equal(await zadaci.vrati(b, gAna), false);
  assert.equal(await obrisan(b), true);
  assert.equal(await zadaci.vrati(b, gBoris), true);
  assert.equal(await obrisan(b), false);
  assert.equal(await zadaci.obrisiVise([s], gSa), 1);
});

test("#21 obrisi(): ponovno brisanje zadržava prvo vrijeme i vraća true", async () => {
  const a = await noviZadatak(ANA, "Anin");
  await db().prepare("UPDATE zadaci SET obrisan_at = '2026-01-01 00:00:00' WHERE id = ?").bind(a).run();
  assert.equal(await zadaci.obrisi(a, gAna), true);
  assert.equal(await db().prepare("SELECT obrisan_at FROM zadaci WHERE id = ?").bind(a).first<string>("obrisan_at"), "2026-01-01 00:00:00");
});

test("#21 Read član vidi zadatke organizacije, ali ih ne briše, ne vraća i ne vidi koš; Write smije", async () => {
  const b = await noviZadatak(BORIS, "Borisov");
  await clan(ana, BORIS, "read");
  const g = await gledatelj(ana);
  assert.deepEqual(ids(await zadaci.popis(g)), [b]);
  assert.equal(await zadaci.obrisiVise([b], g), 0);
  await zadaci.obrisi(b, gBoris);
  assert.deepEqual(await zadaci.obrisani(g), []);
  assert.equal(await zadaci.vrati(b, g), false);
  await db().prepare("UPDATE clanstva SET uloga = 'write' WHERE korisnik_id = ? AND org_id = ?").bind(ana, await orgOd(BORIS)).run();
  const w = await gledatelj(ana);
  assert.equal(await zadaci.vrati(b, w), true);
});

// ---- #22 /admin/zadaci/<id> (urednik, POST zvukova) i #23 „Dijete rješava” ----

test("#22/#23 zadatak(): tuđi je null (404), svoj i superadminu vidljiv; zvukovi traže pravo pisanja", async () => {
  const b = await noviZadatak(BORIS, "Borisov");
  assert.equal(await zadaci.zadatak(b, gAna), null);
  const z = await zadaci.zadatak(b, gBoris);
  assert.equal(z?.naslov, "Borisov");
  assert.equal(z?.org_id, await orgOd(BORIS));
  assert.equal((await zadaci.zadatak(b, gSa))?.naslov, "Borisov");
  assert.equal(smijePisati(gBoris, z!), true);
  assert.equal(smijePisati(gSa, z!), true);
  await clan(ana, BORIS, "read");
  const g = await gledatelj(ana);
  assert.equal((await zadaci.zadatak(b, g))?.naslov, "Borisov");
  assert.equal(smijePisati(g, z!), false);
});

test("#22 obrisan zadatak nije vidljiv ni vlasniku (urednik 404), kao prije", async () => {
  const a = await noviZadatak(ANA, "Anin");
  await zadaci.obrisi(a, gAna);
  assert.equal(await zadaci.zadatak(a, gAna), null);
  assert.equal(await zadaci.zadatak(a, gSa), null);
});

// ---- #28 POST /admin/api/zadatak (prvo spremanje nacrta) i #29 POST /admin/api/zadatak/<id> ----

const sesija = (email: string, uloga: "superadmin" | "logoped", korisnikId: number | null) =>
  ({ email, uloga, korisnikId, method: "passkey", expiresAt: "2099-01-01", createdAt: "2026-12-05" });
const jsonZahtjev = (url: string, tijelo: unknown) =>
  new Request(`https://logomedo.com${url}`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(tijelo) });
const formaZahtjev = (url: string, polja: Record<string, string>) =>
  new Request(`https://logomedo.com${url}`, { method: "POST", body: new URLSearchParams(polja) });
const ctx = (request: Request, admin: unknown, params: Record<string, string> = {}) =>
  ({ request, params, locals: { admin }, url: new URL(request.url), cookies: kolacici() }) as never;

test("#28 /admin/api/zadatak: novi zadatak u osobnoj org autora, sa stilom (spremi kroz pravo pisanja)", async () => {
  await db().prepare("INSERT INTO stilovi (kod, naziv, predlozak) VALUES ('bojanka', 'Bojanka', '-')").run();
  const nacrt = { vrsta: "odabir", naslov: "Iz predloška", stil: "bojanka", sadrzaj: { odnos: "rima", stavke: [] } };
  const r = await apiNoviZadatak(ctx(jsonZahtjev("/admin/api/zadatak", nacrt), sesija(ANA, "logoped", ana)));
  assert.equal(r.status, 200);
  const { id } = (await r.json()) as { id: number };
  assert.equal(await orgZadatka(id), await orgOd(ANA));
  assert.equal(await db().prepare("SELECT stil FROM zadaci WHERE id = ?").bind(id).first<string>("stil"), "bojanka");
  assert.deepEqual(ids(await zadaci.popis(await gledatelj(ana))), [id]);
  assert.equal(await zadaci.zadatak(id, gBoris), null);
  // Superadmin bez retka u korisnici (prvo spremanje): redak i osobna org nastaju, zadatak je u njoj.
  env.ADMIN_EMAILS = `${SA},novi-sa@primjer.test`;
  const r2 = await apiNoviZadatak(ctx(jsonZahtjev("/admin/api/zadatak", nacrt), sesija("novi-sa@primjer.test", "superadmin", null)));
  const id2 = ((await r2.json()) as { id: number }).id;
  assert.equal(await orgZadatka(id2), await orgOd("novi-sa@primjer.test"));
  assert.equal(await db().prepare("SELECT stil FROM zadaci WHERE id = ?").bind(id2).first<string>("stil"), "bojanka");
});

test("#29 /admin/api/zadatak/<id>: tuđi 404 i nepromijenjen, Read 403, svoj i superadmin spremaju; brisanje isto", async () => {
  const b = await noviZadatak(BORIS, "Borisov");
  const spremi = (s: unknown, naslov: string) => apiZadatak(ctx(jsonZahtjev(`/admin/api/zadatak/${b}`, izmjena(naslov)), s, { id: String(b) }));
  assert.equal((await spremi(sesija(ANA, "logoped", ana), "Ana je bila tu")).status, 404);
  assert.equal(await naslovZadatka(b), "Borisov");
  assert.equal((await spremi(sesija(BORIS, "logoped", boris), "Boris mijenja")).status, 200);
  assert.equal(await naslovZadatka(b), "Boris mijenja");
  assert.equal((await spremi(sesija(SA, "superadmin", saId), "Superadmin mijenja")).status, 200);
  assert.equal(await naslovZadatka(b), "Superadmin mijenja");
  await clan(ana, BORIS, "read");
  assert.equal((await spremi(sesija(ANA, "logoped", ana), "Read")).status, 403);
  assert.equal(await naslovZadatka(b), "Superadmin mijenja");

  const obrisi = (s: unknown) => apiZadatak(ctx(formaZahtjev(`/admin/api/zadatak/${b}`, { akcija: "obrisi" }), s, { id: String(b) }));
  assert.equal((await obrisi(sesija(ANA, "logoped", ana))).status, 403);
  await db().prepare("DELETE FROM clanstva WHERE korisnik_id = ? AND org_id = ?").bind(ana, await orgOd(BORIS)).run();
  assert.equal((await obrisi(sesija(ANA, "logoped", ana))).status, 404);
  assert.equal(await obrisan(b), false);
  assert.equal((await obrisi(sesija(BORIS, "logoped", boris))).status, 303);
  assert.equal(await obrisan(b), true);
});

// ---- #24 /admin/biljeznice, #25 /admin/biljeznice/<id> ----

test("#24 /admin/biljeznice: popis i poId po organizaciji, superadmin sve s autorom", async () => {
  const ba = await novaB(ANA, "Anina");
  const bb = await novaB(BORIS, "Borisova");
  assert.deepEqual(ids(await biljeznice.popis(gAna)), [ba]);
  const sve = await biljeznice.popis(gSa);
  assert.deepEqual(ids(sve), [ba, bb].sort((x, y) => x - y));
  assert.equal(sve.find((b) => b.id === bb)?.autor, BORIS);
  assert.equal(await biljeznice.poId(bb, gAna), null);
  assert.equal((await biljeznice.poId(bb, gBoris))?.naslov, "Borisova");
  assert.equal((await biljeznice.poId(bb, gSa))?.naslov, "Borisova");
});

test("#24/#25 provjeriPolja: zauzeta poveznica ne otkriva naslov tuđe bilježnice", async () => {
  await novaB(BORIS, "Borisova tajna", "tajna");
  assert.equal(await biljeznice.provjeriPolja({ naslov: "Anina", slug: "tajna" }, null, gAna), "Poveznica /b/tajna je već zauzeta.");
  assert.equal(await biljeznice.provjeriPolja({ naslov: "Druga", slug: "tajna" }, null, gBoris), "Poveznica /b/tajna je već zauzeta („Borisova tajna”).");
  assert.equal(await biljeznice.provjeriPolja({ naslov: "Druga", slug: "tajna" }, null, gSa), "Poveznica /b/tajna je već zauzeta („Borisova tajna”).");
});

test("#25 brisanje samo svoje; zadaci ostaju", async () => {
  const za = await noviZadatak(ANA, "Anin za brisanje");
  const ba = await novaB(ANA, "Anina brisanje");
  const bb = await novaB(BORIS, "Borisova brisanje");
  await biljeznice.spremi(ba, ANA, polja("Anina brisanje", [za]), gAna);
  await biljeznice.obrisi(bb, ANA, gAna);
  assert.equal((await biljeznice.poId(bb, gSa))?.naslov, "Borisova brisanje");
  await biljeznice.obrisi(ba, ANA, gAna);
  assert.equal(await biljeznice.poId(ba, gSa), null);
  assert.deepEqual(await sadrzajBiljeznice(ba), []);
  assert.ok((await zadaci.popis(gAna)).some((z) => z.id === za));
});

test("#25 logoped ne može staviti tuđi zadatak; svoj ide; birač (zadaci.popis) = isti skup", async () => {
  const za = await noviZadatak(ANA, "Anin");
  const zb = await noviZadatak(BORIS, "Borisov");
  const ba = await novaB(ANA, "Anina");
  assert.deepEqual(ids(await zadaci.popis(gAna)), [za]);
  await biljeznice.spremi(ba, ANA, polja("Anina", [zb, za, 9999]), gAna);
  assert.deepEqual(await sadrzajBiljeznice(ba), [za]);
});

test("#25 tuđi zadatak koji je već unutra (stavio ga superadmin) ostaje pri logopedovu spremanju i radi na /b/", async () => {
  const za = await noviZadatak(ANA, "Anin");
  const zs = await noviZadatak(SA, "Superadminov");
  const ba = await novaB(ANA, "Anina", "anina");
  await biljeznice.spremi(ba, SA, polja("Anina", [zs], "anina"), gSa);
  assert.deepEqual(await sadrzajBiljeznice(ba), [zs]);
  await biljeznice.spremi(ba, ANA, polja("Anina", [za, zs], "anina"), gAna);
  assert.deepEqual(await sadrzajBiljeznice(ba), [za, zs]);
  // #14/#37: bilježnica pokazuje i tuđi zadatak (javna /b/ ide kroz poSlugu + podaci).
  const javna = await biljeznice.poSlugu("anina");
  assert.deepEqual((await biljeznice.podaci(javna!)).zadaci.map((z) => z.id), [za, zs]);
  // Kad ga logoped makne, ne može ga vratiti.
  await biljeznice.spremi(ba, ANA, polja("Anina", [za], "anina"), gAna);
  await biljeznice.spremi(ba, ANA, polja("Anina", [za, zs], "anina"), gAna);
  assert.deepEqual(await sadrzajBiljeznice(ba), [za]);
});

test("#25 logoped ne mijenja tuđu (ni naslov ni zadatke), superadmin smije sve; Read član vidi, ne piše", async () => {
  const za = await noviZadatak(ANA, "Anin");
  const zb = await noviZadatak(BORIS, "Borisov");
  const bb = await novaB(BORIS, "Borisova");
  await biljeznice.spremi(bb, BORIS, polja("Borisova", [zb]), gBoris);
  await biljeznice.spremi(bb, ANA, polja("Preoteta", [za]), gAna);
  assert.equal((await biljeznice.poId(bb, gSa))?.naslov, "Borisova");
  assert.deepEqual(await sadrzajBiljeznice(bb), [zb]);
  await clan(ana, BORIS, "read");
  const g = await gledatelj(ana);
  const b = await biljeznice.poId(bb, g);
  assert.equal(b?.naslov, "Borisova");
  assert.equal(smijePisati(g, b!), false);
  await biljeznice.spremi(bb, ANA, polja("Read", [za]), g);
  await biljeznice.obrisi(bb, ANA, g);
  assert.equal((await biljeznice.poId(bb, gSa))?.naslov, "Borisova");
  await biljeznice.spremi(bb, SA, polja("Superadmin", [za, zb]), gSa);
  assert.equal((await biljeznice.poId(bb, gSa))?.naslov, "Superadmin");
  assert.deepEqual(await sadrzajBiljeznice(bb), [za, zb]);
});

test("#25 zadatak iz organizacije u kojoj je Read smije u vlastitu bilježnicu (isti skup kao birač)", async () => {
  const zb = await noviZadatak(BORIS, "Borisov");
  const ba = await novaB(ANA, "Anina");
  await clan(ana, BORIS, "read");
  const g = await gledatelj(ana);
  assert.ok((await zadaci.popis(g)).some((z) => z.id === zb));
  await biljeznice.spremi(ba, ANA, polja("Anina", [zb]), g);
  assert.deepEqual(await sadrzajBiljeznice(ba), [zb]);
});

// ---- #30, #31, #43 aktivnost: Poništi / Vrati bilježnice ----

const zapis = (tko: string, tablica: string, grupa: string, redak = 1) =>
  db().prepare("INSERT INTO aktivnost (tko, radnja, tablica, grupa, redak_id, prije, poslije) VALUES (?, 'test', ?, ?, ?, NULL, '{}') RETURNING id")
    .bind(tko, tablica, grupa, redak).first<number>("id") as Promise<number>;

test("#30/#41 aktivnost popis: logoped samo svoje (po e-mailu, nepromijenjeno), bez administracije", async () => {
  const anin = await zapis(ANA, "rijeci", "g1");
  await zapis(BORIS, "rijeci", "g2");
  await zapis(ANA, "korisnici", "g3");
  await zapis(SA, "biljeznice", "g4");
  assert.deepEqual((await aktivnost.popis({}, ANA)).map((s) => s.id), [anin]);
  assert.deepEqual((await aktivnost.popis({ tko: BORIS }, ANA)).map((s) => s.id), [anin]);
  assert.equal((await aktivnost.popis({}, null)).length, 4);
  assert.deepEqual(await aktivnost.autori(ANA), [ANA]);
});

test("#31/#43 aktivnost vrati: tuđi ili administracijski zapis zabranjen prije ikakve izmjene", async () => {
  const bb = await novaB(BORIS, "Borisova");
  await biljeznice.spremi(bb, BORIS, polja("Borisova 2", []), gBoris);
  const borisov = (await aktivnost.popis({}, BORIS))[0].id;
  const prije = await db().prepare("SELECT COUNT(*) AS n FROM aktivnost").first<number>("n");
  for (const smjer of ["ponisti", "vrati"] as const) {
    assert.deepEqual(await aktivnost.vrati(borisov, smjer, ANA, ANA, gAna), { ok: false, greska: "Nemaš pristup tom zapisu.", zabranjeno: true });
  }
  assert.equal(await db().prepare("SELECT COUNT(*) AS n FROM aktivnost").first<number>("n"), prije);
  assert.equal((await biljeznice.poId(bb, gSa))?.naslov, "Borisova 2");
  const admin = await zapis(ANA, "korisnici", "g9");
  assert.equal((await aktivnost.vrati(admin, "ponisti", ANA, ANA, gAna) as { zabranjeno?: true }).zabranjeno, true);
  assert.deepEqual(await aktivnost.vrati(12345, "ponisti", ANA, ANA, gAna), { ok: false, greska: "Nema tog zapisa." });
});

test("#31/#43 aktivnost vrati: svoj zapis smije; superadmin tuđi; vlastiti zapis nad bilježnicom koja više nije njegova ne", async () => {
  const ba = await novaB(ANA, "Anina");
  await biljeznice.spremi(ba, ANA, polja("Anina 2", []), gAna);
  const anin = (await aktivnost.popis({}, ANA))[0].id;
  assert.equal((await aktivnost.vrati(anin, "ponisti", ANA, ANA, gAna)).ok, true);
  assert.equal((await biljeznice.poId(ba, gSa))?.naslov, "Anina");
  assert.equal((await aktivnost.vrati(anin, "vrati", SA, null, gSa)).ok, true);
  assert.equal((await biljeznice.poId(ba, gSa))?.naslov, "Anina 2");
  // Bilježnica prijeđe u Borisovu organizaciju (S8 prijenos): Anin stari zapis više ne smije.
  await db().prepare("UPDATE biljeznice SET org_id = ? WHERE id = ?").bind(await orgOd(BORIS), ba).run();
  assert.equal((await aktivnost.vrati(anin, "ponisti", ANA, ANA, gAna) as { zabranjeno?: true }).zabranjeno, true);
  assert.equal((await biljeznice.poId(ba, gSa))?.naslov, "Anina 2");
});

test("#43 aktivnost vrati: vraćeni zadaci prolaze isti uvjet kao spremi (tuđi zadatak se ne vraća na /b/)", async () => {
  const za = await noviZadatak(ANA, "Anin");
  const zb = await noviZadatak(BORIS, "Borisov");
  const ba = await novaB(ANA, "Anina");
  // Superadmin je stavio Borisov zadatak, Ana ga je maknula; Poništi Anine izmjene ga ne smije vratiti
  // jer ga Ana ne smije čitati (isto kao spremi: tuđi koji više nije unutra ne ulazi).
  await biljeznice.spremi(ba, SA, polja("Anina", [za, zb]), gSa);
  await biljeznice.spremi(ba, ANA, polja("Anina", [za]), gAna);
  const anin = (await aktivnost.popis({}, ANA))[0].id;
  assert.equal((await aktivnost.vrati(anin, "ponisti", ANA, ANA, gAna)).ok, true);
  assert.deepEqual(await sadrzajBiljeznice(ba), [za]);
  // Superadmin smije (vraća oba, kao prije).
  assert.equal((await aktivnost.vrati(anin, "ponisti", SA, null, gSa)).ok, true);
  assert.deepEqual(await sadrzajBiljeznice(ba), [za, zb]);
});

test("#31 POST /admin/api/aktivnost/<id>: tuđa bilježnica 403, svoja 200", async () => {
  const bb = await novaB(BORIS, "Borisova");
  await biljeznice.spremi(bb, BORIS, polja("Borisova 2", []), gBoris);
  const borisov = (await aktivnost.popis({}, BORIS))[0].id;
  const poziv = (s: unknown, id: number) =>
    apiAktivnost(ctx(jsonZahtjev(`/admin/api/aktivnost/${id}`, { smjer: "ponisti" }), s, { id: String(id) }));
  assert.equal((await poziv(sesija(ANA, "logoped", ana), borisov)).status, 403);
  assert.equal((await poziv(sesija(BORIS, "logoped", boris), borisov)).status, 200);
  assert.equal((await biljeznice.poId(bb, gSa))?.naslov, "Borisova");
});

// ---- #32–#36 /api/v1 (aplikacija, uloga admin = superadmin): isti rezultat kao prije ----

const app = (url: string, params: Record<string, string> = {}, uloga: string = "admin") =>
  ({ request: new Request(`https://logomedo.com${url}`), url: new URL(`https://logomedo.com${url}`), params,
    locals: { app: { email: SA, uloga, uredaj: null, expiresAt: "2099-01-01" } } }) as never;

test("#32–#35 /api/v1: aplikacija (admin) vidi zadatke i bilježnice oba logopeda, polja kao prije (bez org_id)", async () => {
  const a = await noviZadatak(ANA, "Anin");
  const b = await noviZadatak(BORIS, "Borisov");
  await novaB(ANA, "Anina", "anina");
  await novaB(BORIS, "Borisova", "borisova");
  await db().prepare("UPDATE biljeznice SET javna = 0 WHERE slug = 'borisova'").run();

  const z = (await (await v1Zadaci(app("/api/v1/admin/zadaci"))).json()) as Record<string, unknown>[];
  assert.deepEqual(z.map((x) => x.id).sort(), [a, b].sort());
  assert.deepEqual(Object.keys(z[0]).sort(), ["id", "naslov", "updated_at", "uputa", "verzija", "vrsta"]);
  const jedan = await v1Zadatak(app(`/api/v1/admin/zadaci/${b}`, { id: String(b) }));
  assert.equal(jedan.status, 200);
  assert.equal(((await jedan.json()) as { zadatak: { naslov: string } }).zadatak.naslov, "Borisov");

  const bl = (await (await v1Biljeznice(app("/api/v1/admin/biljeznice"))).json()) as Record<string, unknown>[];
  assert.deepEqual(bl.map((x) => x.slug).sort(), ["anina", "borisova"]);
  assert.deepEqual(Object.keys(bl[0]).sort(), ["id", "javna", "naslov", "podnaslov", "slug", "tema", "updated_at", "zadataka"]);
  const nejavna = await v1Biljeznica(app("/api/v1/admin/biljeznice/borisova", { slug: "borisova" }));
  assert.equal(nejavna.status, 200);
  const tijelo = (await nejavna.json()) as { biljeznica: Record<string, unknown> };
  assert.equal(tijelo.biljeznica.javna, false);
  assert.ok(!("org_id" in tijelo.biljeznica));
  assert.equal((await v1Biljeznica(app("/api/v1/admin/biljeznice/nema", { slug: "nema" }))).status, 404);
  // Uloga koja nije admin: 403 kao prije (middleware je prva linija, ovo druga).
  assert.equal((await v1Zadaci(app("/api/v1/admin/zadaci", {}, "logoped"))).status, 403);
});

test("#32–#35 gledatelj bez članstva (budući logoped u aplikaciji) ne vidi ništa", async () => {
  await noviZadatak(ANA, "Anin");
  await novaB(ANA, "Anina");
  const g = napraviGledatelja({ uloga: "logoped", korisnikId: null });
  assert.deepEqual(await zadaci.popis(g), []);
  assert.deepEqual(await biljeznice.popis(g), []);
});

// ---- Rute bez importa (.astro) i ostatak autorFiltar ----

const SRC = join(import.meta.dirname, "..", "..");
function datoteke(dir: string): string[] {
  return readdirSync(dir).flatMap((f) => {
    const p = join(dir, f);
    return statSync(p).isDirectory() ? datoteke(p) : [p];
  });
}

test("#21–#25 .astro rute: gledatelj iz sesije (ucitajGledatelja), nijedna ne gradi svoje pravilo", () => {
  for (const r of ["admin/zadaci/index.astro", "admin/zadaci/[id]/index.astro", "admin/zadaci/[id]/dijete.astro",
    "admin/biljeznice/index.astro", "admin/biljeznice/[id]/index.astro", "admin/biljeznice/[id]/dijete.astro"]) {
    const s = readFileSync(join(SRC, "pages", r), "utf8");
    assert.ok(s.includes("ucitajGledatelja(Astro.locals.admin!)"), r);
    assert.ok(!/autor_id|korisnikId/.test(s), r);
  }
  // Pisanje na bilježnici (pise = smijePisati u biljeznicaZaGledatelja, S4) i zvukovi zadatka traže pravo pisanja (403).
  assert.ok(readFileSync(join(SRC, "pages/admin/biljeznice/[id]/index.astro"), "utf8").includes("if (!b.pise)"));
  assert.ok(readFileSync(join(SRC, "pages/admin/zadaci/[id]/index.astro"), "utf8").includes("smijePisati(g, z"));
});

test("#46 autorFiltar više nema u kodu (samo spomen u pristup.ts)", () => {
  const s = datoteke(SRC).filter((f) => /\.(ts|astro)$/.test(f) && !f.endsWith(".test.ts"))
    .filter((f) => readFileSync(f, "utf8").includes("autorFiltar") || readFileSync(f, "utf8").includes("AutorFiltar"));
  assert.deepEqual(s.map((f) => f.slice(SRC.length + 1)), ["lib/org/pristup.ts"]);
});
