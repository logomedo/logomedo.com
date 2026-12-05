// S4 (docs/organizacije/): zbirke (stvori, uredi, stavke, meko brisanje) i čitanje tuđeg kroz zbirku.
// Vidljivost × uloga za zbirku i za zadatak/bilježnicu kroz zbirku, obrisana zbirka, zadatak u dvije
// zbirke različite vidljivosti, „tuđe = 404, čitatelj ne piše = 403” na rutama. Nad svim migracijama,
// bez mreže. Fixturei samo `primjer.test`.
import { test, beforeEach } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { napraviD1 } from "../test/d1.ts";
import { env } from "../test/cloudflare-workers.ts";
import { naredbeOsobneOrg, osobnaOrgId } from "./osobna.ts";
import { ucitajGledatelja } from "./baza.ts";
import type { Gledatelj, UlogaOrg, Vidljivost } from "./pristup.ts";
import { spremiJavniProfil, ucitajProfil } from "./profil.ts";
import {
  adresaZbirke, brojBiljeznica, brojZadataka, dodajStavke, makniStavku, mojeZbirke, obrisiZbirku, posloziStavke,
  stvoriZbirku, ucitajZbirku, urediZbirku, vratiZbirku, zbirkeZaDodavanje,
} from "./zbirke.ts";
import * as zadaci from "../zadaci/baza.ts";
import * as biljeznice from "../biljeznice.ts";
import { POST as apiZadatak } from "../../pages/admin/api/zadatak/[id].ts";

const SA = "sa@primjer.test";
const ANA = "ana@primjer.test";
const BORIS = "boris@primjer.test";
const CVITA = "cvita@primjer.test";
const DORA = "dora@primjer.test";

const db = () => env.DB as D1Database;
let ana = 0, boris = 0, cvita = 0, dora = 0;
let gAna: Gledatelj, gBoris: Gledatelj, gSa: Gledatelj;

async function logoped(email: string, ime: string): Promise<number> {
  await db().batch([
    db().prepare("INSERT INTO korisnici (email, ime, uloga) VALUES (?, ?, 'logoped')").bind(email, ime),
    ...naredbeOsobneOrg(db(), email),
  ]);
  return (await db().prepare("SELECT id FROM korisnici WHERE email = ?").bind(email).first<number>("id"))!;
}
const gledatelj = (korisnikId: number) => ucitajGledatelja({ uloga: "logoped", korisnikId }, db());
const orgOd = async (email: string) => (await osobnaOrgId(email, db()))!;
const handleOd = async (email: string) => (await db().prepare("SELECT handle FROM organizacije WHERE id = ?").bind(await orgOd(email)).first<string>("handle"))!;
/** Članstvo u tuđoj organizaciji (S6 kroz zahtjeve; ovdje ručno). */
async function clan(korisnik: number, vlasnikEmail: string, uloga: UlogaOrg) {
  await db().prepare("INSERT INTO clanstva (org_id, korisnik_id, uloga) VALUES (?, ?, ?)").bind(await orgOd(vlasnikEmail), korisnik, uloga).run();
}
/** Prihvaćeno prijateljstvo (S5 kroz zahtjeve; ovdje ručno). */
async function prijatelji(a: number, b: number) {
  await db().prepare("INSERT INTO prijateljstva (od_id, za_id, status) VALUES (?, ?, 'prihvaceno')").bind(a, b).run();
}
async function noviZadatak(email: string, naslov: string): Promise<number> {
  const { autorId, orgId } = await zadaci.autorIOrg(email);
  return zadaci.stvori(autorId, orgId, "odabir", null, naslov, "", { odnos: "rima", stavke: [] } as never);
}
const novaB = (email: string, naslov: string) => biljeznice.nova(email, { naslov, podnaslov: "", slug: "", tema: "bozic" });
async function zbirka(g: Gledatelj, email: string, naziv: string, vidljivost: Vidljivost = "javno") {
  const r = await stvoriZbirku(g, await orgOd(email), { naziv, opis: "", vidljivost }, db());
  assert.ok(r.ok, JSON.stringify(r));
  return r as { ok: true; id: number; adresa: string; orgHandle: string };
}
const stanje = (r: { ok: boolean; status?: number }) => (r.ok ? 200 : r.status);

beforeEach(async () => {
  env.DB = napraviD1();
  env.ADMIN_EMAILS = SA;
  ana = await logoped(ANA, "Ana Čolić");
  boris = await logoped(BORIS, "Boris Horvat");
  cvita = await logoped(CVITA, "Cvita K");
  dora = await logoped(DORA, "Dora M");
  gAna = await gledatelj(ana);
  gBoris = await gledatelj(boris);
  gSa = await ucitajGledatelja({ uloga: "superadmin", korisnikId: await zadaci.korisnikId(SA) }, db());
  // Javne zbirke drugi vide samo uz javan profil (odluka 403); Ana ga ima, ostali ne.
  await spremiJavniProfil({ korisnikId: ana, orgId: await orgOd(ANA) }, { handle: "ana-c", javni: "1", opis: "" }, db());
});

test("skriven profil: javna zbirka i njen zadatak se drugima ponašaju kao privatni (odluka 403)", async () => {
  const z = await zbirka(gAna, ANA, "Javna", "javno");
  const t = await noviZadatak(ANA, "Kroz javnu");
  await dodajStavke(z.id, gAna, "zadatak", [t], db());
  const gDora = await gledatelj(dora);
  assert.ok(await ucitajZbirku("ana-c", z.adresa, gDora, db()));
  assert.ok(await zadaci.zadatakZaGledatelja(t, gDora));
  // Ana isključi javni profil: ni zbirka ni zadatak (404); ona sama i dalje vidi i piše.
  await spremiJavniProfil({ korisnikId: ana, orgId: await orgOd(ANA) }, { handle: "ana-c", javni: "", opis: "" }, db());
  assert.equal(await ucitajZbirku("ana-c", z.adresa, gDora, db()), null);
  assert.equal(await zadaci.zadatakZaGledatelja(t, gDora), null);
  assert.equal(stanje(await urediZbirku(z.id, gDora, { naziv: "x", opis: "", vidljivost: "javno" }, db())), 404);
  assert.equal((await ucitajZbirku("ana-c", z.adresa, gAna, db()))?.pise, true);
  // Deaktiviran vlasnik: isto.
  await spremiJavniProfil({ korisnikId: ana, orgId: await orgOd(ANA) }, { handle: "ana-c", javni: "1", opis: "" }, db());
  await db().prepare("UPDATE korisnici SET aktivan = 0 WHERE id = ?").bind(ana).run();
  assert.equal(await zadaci.zadatakZaGledatelja(t, gDora), null);
});

// ---- Stvaranje i adresa ----

test("stvori: adresa iz naziva (bez dijakritika), jedinstvena u organizaciji, rezervirano i prazno", async () => {
  assert.equal(adresaZbirke("  Glas Č – inicijalno!! "), "glas-c-inicijalno");
  assert.equal(adresaZbirke("Đurđica_i_ŠUMA"), "durdica-i-suma");
  const a = await zbirka(gAna, ANA, "Glas R, inicijalno");
  assert.equal(a.adresa, "glas-r-inicijalno");
  assert.equal((await zbirka(gAna, ANA, "Glas R inicijalno")).adresa, "glas-r-inicijalno-2");
  assert.equal((await zbirka(gAna, ANA, "Članovi")).adresa, "clanovi-2");
  assert.equal((await zbirka(gAna, ANA, "???")).adresa, "zbirka");
  // Ista adresa u drugoj organizaciji je slobodna.
  assert.equal((await zbirka(gBoris, BORIS, "Glas R, inicijalno")).adresa, "glas-r-inicijalno");
  const prazno = await stvoriZbirku(gAna, await orgOd(ANA), { naziv: "  ", opis: "", vidljivost: "javno" }, db());
  assert.deepEqual(prazno, { ok: false, status: 400, greska: "Upiši naziv zbirke." });
  assert.equal(stanje(await stvoriZbirku(gAna, await orgOd(ANA), { naziv: "x", opis: "", vidljivost: "svima" }, db())), 400);
  assert.equal(stanje(await stvoriZbirku(gAna, await orgOd(ANA), { naziv: "x".repeat(81), opis: "", vidljivost: "javno" }, db())), 400);
});

test("stvori: tuđa organizacija 404, Read član 403, Write član smije; autor je gledatelj", async () => {
  assert.equal(stanje(await stvoriZbirku(gBoris, await orgOd(ANA), { naziv: "Upad", opis: "", vidljivost: "javno" }, db())), 404);
  await clan(boris, ANA, "read");
  assert.equal(stanje(await stvoriZbirku(await gledatelj(boris), await orgOd(ANA), { naziv: "Upad", opis: "", vidljivost: "javno" }, db())), 403);
  await clan(cvita, ANA, "write");
  const r = await zbirka(await gledatelj(cvita), ANA, "Suradnja");
  assert.equal(await db().prepare("SELECT autor_id FROM zbirke WHERE id = ?").bind(r.id).first<number>("autor_id"), cvita);
  assert.equal(await db().prepare("SELECT COUNT(*) AS n FROM zbirke").first<number>("n"), 1);
});

// ---- Vidljivost × uloga ----

test("zbirka: vidljivost × uloga (vlasnik, Read, Write, prijatelj, stranac, superadmin)", async () => {
  await clan(boris, ANA, "read");
  await clan(cvita, ANA, "write");
  await prijatelji(ana, dora);
  const h = await handleOd(ANA);
  const tko: [string, Gledatelj][] = [
    ["vlasnik", gAna], ["read", await gledatelj(boris)], ["write", await gledatelj(cvita)], ["prijatelj", await gledatelj(dora)], ["superadmin", gSa],
  ];
  const stranac = await logoped("eva@primjer.test", "Eva");
  tko.push(["stranac", await gledatelj(stranac)]);
  const ocekivano: Record<Vidljivost, Record<string, boolean>> = {
    privatno: { vlasnik: true, read: true, write: true, prijatelj: false, stranac: false, superadmin: true },
    prijatelji: { vlasnik: true, read: true, write: true, prijatelj: true, stranac: false, superadmin: true },
    javno: { vlasnik: true, read: true, write: true, prijatelj: true, stranac: true, superadmin: true },
  };
  const pisu = { vlasnik: true, read: false, write: true, prijatelj: false, stranac: false, superadmin: true } as Record<string, boolean>;
  for (const v of ["privatno", "prijatelji", "javno"] as const) {
    const z = await zbirka(gAna, ANA, `Zbirka ${v}`, v);
    for (const [ime, g] of tko) {
      const u = await ucitajZbirku(h, z.adresa, g, db());
      assert.equal(!!u, ocekivano[v][ime], `${v} × ${ime}`);
      if (u) assert.equal(u.pise, pisu[ime], `${v} × ${ime} piše`);
      // Uređivanje: ne vidi = 404, vidi a ne piše = 403.
      const r = await urediZbirku(z.id, g, { naziv: `Zbirka ${v}`, opis: "", vidljivost: v }, db());
      assert.equal(stanje(r), !ocekivano[v][ime] ? 404 : pisu[ime] ? 200 : 403, `${v} × ${ime} uredi`);
    }
  }
  // Nepostojeća zbirka ili organizacija: 404 kao privatna.
  assert.equal(await ucitajZbirku(h, "nema", gAna, db()), null);
  assert.equal(await ucitajZbirku("nema-org", "zbirka-javno", gAna, db()), null);
});

test("obrisana zbirka: vide je samo Write/Admin i superadmin; stavke i zadaci ostaju; vrati", async () => {
  await clan(boris, ANA, "read");
  const z = await zbirka(gAna, ANA, "Za brisanje", "javno");
  const t = await noviZadatak(ANA, "Ostaje");
  await dodajStavke(z.id, gAna, "zadatak", [t], db());
  const h = await handleOd(ANA);
  assert.equal(stanje(await obrisiZbirku(z.id, await gledatelj(boris), db())), 403);
  assert.equal(stanje(await obrisiZbirku(z.id, gAna, db())), 200);
  assert.ok((await ucitajZbirku(h, z.adresa, gAna, db()))?.zbirka.obrisan_at);
  assert.ok(await ucitajZbirku(h, z.adresa, gSa, db()));
  assert.equal(await ucitajZbirku(h, z.adresa, await gledatelj(boris), db()), null);
  assert.equal(await ucitajZbirku(h, z.adresa, await gledatelj(dora), db()), null);
  // Zadatak ostaje u organizaciji, a kroz obrisanu zbirku ga stranac više ne vidi.
  assert.ok(await zadaci.zadatak(t, gAna));
  assert.equal(await zadaci.zadatakZaGledatelja(t, await gledatelj(dora)), null);
  assert.equal(stanje(await dodajStavke(z.id, gAna, "zadatak", [t], db())), 400);
  // Ni na profilu ni u „Mojim zbirkama” (osim među obrisanima).
  await spremiJavniProfil({ korisnikId: ana, orgId: await orgOd(ANA) }, { handle: "ana-c", javni: "1", opis: "" }, db());
  assert.deepEqual((await ucitajProfil("ana-c", await gledatelj(dora), db()))!.zbirke, []);
  const moje = await mojeZbirke(gAna, db());
  assert.deepEqual([moje.zbirke.length, moje.obrisane.map((x) => x.id)], [0, [z.id]]);
  assert.deepEqual((await mojeZbirke(await gledatelj(boris), db())).obrisane, []);
  assert.equal(stanje(await vratiZbirku(z.id, await gledatelj(dora), db())), 404);
  assert.equal(stanje(await vratiZbirku(z.id, gAna, db())), 200);
  assert.ok(await zadaci.zadatakZaGledatelja(t, await gledatelj(dora)));
});

// ---- Stavke ----

test("stavke: dodaj samo svoje i neobrisano, bez ponavljanja, redoslijed, makni, posloži", async () => {
  const z = await zbirka(gAna, ANA, "Stavke");
  const [t1, t2, t3] = [await noviZadatak(ANA, "Prvi"), await noviZadatak(ANA, "Drugi"), await noviZadatak(ANA, "Treći")];
  const tudi = await noviZadatak(BORIS, "Borisov");
  const obrisani = await noviZadatak(ANA, "Obrisani");
  await zadaci.obrisi(obrisani, gAna);
  const b = await novaB(ANA, "Anina bilježnica");
  const tudaB = await novaB(BORIS, "Borisova bilježnica");
  assert.deepEqual(await dodajStavke(z.id, gAna, "zadatak", [t2, t1, tudi, obrisani, t2, -1], db()), { ok: true, dodano: 2 });
  assert.deepEqual(await dodajStavke(z.id, gAna, "zadatak", [t1, t3], db()), { ok: true, dodano: 1 });
  assert.deepEqual(await dodajStavke(z.id, gAna, "biljeznica", [b, tudaB], db()), { ok: true, dodano: 1 });
  const h = await handleOd(ANA);
  const naslovi = async () => (await ucitajZbirku(h, z.adresa, gAna, db()))!.stavke.map((s) => s.naslov);
  assert.deepEqual(await naslovi(), ["Drugi", "Prvi", "Treći", "Anina bilježnica"]);
  const s = (await ucitajZbirku(h, z.adresa, gAna, db()))!.stavke;
  assert.equal(s[3].vrsta, "biljeznica");
  assert.equal(s[3].zadataka, 0);
  // Posloži: navedene prve, ostale iza u starom poretku; tuđi id se ignorira.
  await posloziStavke(z.id, gAna, [s[2].id, s[1].id, 99999], db());
  assert.deepEqual(await naslovi(), ["Treći", "Prvi", "Drugi", "Anina bilježnica"]);
  await makniStavku(z.id, gAna, s[1].id, db());
  assert.deepEqual(await naslovi(), ["Treći", "Drugi", "Anina bilježnica"]);
  // Zadatak ostaje u Zadacima; obrisan zadatak se u zbirci ne prikazuje.
  assert.ok(await zadaci.zadatak(t1, gAna));
  await zadaci.obrisi(t3, gAna);
  assert.deepEqual(await naslovi(), ["Drugi", "Anina bilježnica"]);
  // Stranac 404, Read 403 (i makni i posloži); stavke netaknute.
  await clan(boris, ANA, "read");
  const javnaGBoris = await gledatelj(boris);
  assert.equal(stanje(await dodajStavke(z.id, gBoris, "zadatak", [t1], db())), 403); // gBoris učitan prije članstva, ali zbirka je javna
  assert.equal(stanje(await dodajStavke(z.id, javnaGBoris, "zadatak", [t1], db())), 403);
  assert.equal(stanje(await makniStavku(z.id, javnaGBoris, s[0].id, db())), 403);
  assert.equal(stanje(await posloziStavke(z.id, javnaGBoris, [], db())), 403);
  const p = await zbirka(gAna, ANA, "Privatna", "privatno");
  assert.equal(stanje(await dodajStavke(p.id, await gledatelj(dora), "zadatak", [t1], db())), 404);
  assert.deepEqual(await naslovi(), ["Drugi", "Anina bilježnica"]);
});

test("zbirkeZaDodavanje: samo neobrisane zbirke gdje piše; superadmin samo svoje", async () => {
  const a = await zbirka(gAna, ANA, "Anina");
  await zbirka(gBoris, BORIS, "Borisova");
  await clan(cvita, ANA, "read");
  assert.deepEqual((await zbirkeZaDodavanje(gAna, db())).map((z) => z.id), [a.id]);
  assert.deepEqual(await zbirkeZaDodavanje(await gledatelj(cvita), db()), []);
  assert.deepEqual((await mojeZbirke(await gledatelj(cvita), db())).zbirke.map((z) => z.id), [a.id]);
  assert.deepEqual((await mojeZbirke(gSa, db())).zbirke, []);
});

test("uredi: naziv, opis, vidljivost, adresa (zauzeta, rezervirana, ista)", async () => {
  const a = await zbirka(gAna, ANA, "Prva");
  await zbirka(gAna, ANA, "Druga");
  const u = (adresa: string) => urediZbirku(a.id, gAna, { naziv: "Prva+", opis: "  opis  ", vidljivost: "privatno", adresa }, db());
  assert.deepEqual(await u("druga"), { ok: false, status: 400, greska: "Ta adresa je zauzeta u ovoj organizaciji." });
  assert.equal(stanje(await u("clanovi")), 400);
  assert.deepEqual(await u("Prva"), { ok: true, adresa: "prva" });
  assert.deepEqual(await u("Nova adresa"), { ok: true, adresa: "nova-adresa" });
  const r = await db().prepare("SELECT naziv, opis, vidljivost, handle FROM zbirke WHERE id = ?").bind(a.id).first();
  assert.deepEqual({ ...r }, { naziv: "Prva+", opis: "opis", vidljivost: "privatno", handle: "nova-adresa" });
});

// ---- Čitanje tuđeg kroz zbirku ----

test("zadatak kroz zbirku: javna → samo čitanje bez e-maila autora; privatna 404; u dvije zbirke različite vidljivosti", async () => {
  const t = await noviZadatak(ANA, "Anin zadatak");
  const priv = await zbirka(gAna, ANA, "Privatna", "privatno");
  const jav = await zbirka(gAna, ANA, "Javna", "javno");
  const gDora = await gledatelj(dora);
  assert.equal(await zadaci.zadatakZaGledatelja(t, gDora), null);
  await dodajStavke(priv.id, gAna, "zadatak", [t], db());
  assert.equal(await zadaci.zadatakZaGledatelja(t, gDora), null);
  await dodajStavke(jav.id, gAna, "zadatak", [t], db());
  const z = await zadaci.zadatakZaGledatelja(t, gDora);
  assert.ok(z);
  assert.deepEqual([z.pise, z.krozZbirku, z.autor, z.naslov], [false, true, "", "Anin zadatak"]);
  // Vlasnik: piše; e-mail autora samo superadmin (S9 revizija, s9-revizija.test.ts).
  assert.deepEqual([(await zadaci.zadatakZaGledatelja(t, gAna))!.pise, (await zadaci.zadatakZaGledatelja(t, gAna))!.autor], [true, ""]);
  assert.deepEqual([(await zadaci.zadatakZaGledatelja(t, gSa))!.pise, (await zadaci.zadatakZaGledatelja(t, gSa))!.autor], [true, ANA]);
  // Popis i /api/v1 (zadatak) ostaju samo za članove (odluka 1).
  assert.equal(await zadaci.zadatak(t, gDora), null);
  assert.deepEqual(await zadaci.popis(gDora), []);
  // Javna postane privatna: zadatak opet nevidljiv, iako je i u drugoj (privatnoj) zbirci.
  await urediZbirku(jav.id, gAna, { naziv: "Javna", opis: "", vidljivost: "privatno" }, db());
  assert.equal(await zadaci.zadatakZaGledatelja(t, gDora), null);
  await urediZbirku(priv.id, gAna, { naziv: "Privatna", opis: "", vidljivost: "javno" }, db());
  assert.ok(await zadaci.zadatakZaGledatelja(t, gDora));
  // Obrisan zadatak se ne vidi ni kroz javnu zbirku.
  await zadaci.obrisi(t, gAna);
  assert.equal(await zadaci.zadatakZaGledatelja(t, gDora), null);
});

test("bilježnica kroz zbirku: čita se ona i njeni zadaci iz iste organizacije, tuđi zadatak u njoj ne", async () => {
  const t = await noviZadatak(ANA, "U bilježnici");
  const b = await novaB(ANA, "Anina");
  await biljeznice.spremi(b, ANA, { naslov: "Anina", podnaslov: "", slug: "anina", javna: false, tema: "bozic", zadaci: [t] }, gAna);
  const jav = await zbirka(gAna, ANA, "Javna", "javno");
  const gDora = await gledatelj(dora);
  assert.equal(await biljeznice.biljeznicaZaGledatelja(b, gDora), null);
  await dodajStavke(jav.id, gAna, "biljeznica", [b], db());
  const bd = await biljeznice.biljeznicaZaGledatelja(b, gDora);
  assert.deepEqual([bd?.pise, bd?.krozZbirku], [false, true]);
  assert.deepEqual([(await biljeznice.biljeznicaZaGledatelja(b, gAna))?.pise], [true]);
  assert.equal((await zadaci.zadatakZaGledatelja(t, gDora))?.pise, false);
  // Zadatak druge organizacije u Aninoj bilježnici (npr. dodao superadmin) se kroz nju ne otvara.
  const tudi = await noviZadatak(BORIS, "Borisov");
  await db().prepare("INSERT INTO biljeznica_zadaci (biljeznica_id, zadatak_id, redoslijed) VALUES (?, ?, 9)").bind(b, tudi).run();
  assert.equal(await zadaci.zadatakZaGledatelja(tudi, gDora), null);
  // Brisanje bilježnice briše i stavku zbirke (stavka pokazuje na bilježnicu).
  await biljeznice.obrisi(b, ANA, gAna);
  assert.equal(await db().prepare("SELECT COUNT(*) AS n FROM zbirka_stavke").first<number>("n"), 0);
  assert.equal(await zadaci.zadatakZaGledatelja(t, gDora), null);
});

test("POST /admin/api/zadatak/<id>: čitatelj kroz zbirku 403 i ne mijenja; bez zbirke 404", async () => {
  const t = await noviZadatak(ANA, "Original");
  const sesija = { email: DORA, uloga: "logoped", korisnikId: dora, method: "passkey", expiresAt: "2099-01-01", createdAt: "2026-12-05" };
  const spremi = () => apiZadatak({
    request: new Request(`https://logomedo.com/admin/api/zadatak/${t}`, { method: "POST", headers: { "content-type": "application/json" },
      body: JSON.stringify({ naslov: "Promijenjeno", uputa: "", podrucje_id: null, stil: "", sadrzaj: { odnos: "rima", stavke: [] } }) }),
    params: { id: String(t) }, locals: { admin: sesija }, url: new URL(`https://logomedo.com/admin/api/zadatak/${t}`),
  } as never);
  const obrisi = () => apiZadatak({
    request: new Request(`https://logomedo.com/admin/api/zadatak/${t}`, { method: "POST", body: new URLSearchParams({ akcija: "obrisi" }) }),
    params: { id: String(t) }, locals: { admin: sesija }, url: new URL(`https://logomedo.com/admin/api/zadatak/${t}`),
  } as never);
  assert.equal((await spremi()).status, 404);
  const z = await zbirka(gAna, ANA, "Javna", "javno");
  await dodajStavke(z.id, gAna, "zadatak", [t], db());
  assert.equal((await spremi()).status, 403);
  assert.equal((await obrisi()).status, 403);
  const r = await db().prepare("SELECT naslov, obrisan_at FROM zadaci WHERE id = ?").bind(t).first();
  assert.deepEqual({ ...r }, { naslov: "Original", obrisan_at: null });
});

test("profil: zbirke koje gledatelj smije vidjeti, s brojem zadataka", async () => {
  await spremiJavniProfil({ korisnikId: ana, orgId: await orgOd(ANA) }, { handle: "ana-c", javni: "1", opis: "" }, db());
  const jav = await zbirka(gAna, ANA, "Javna", "javno");
  await zbirka(gAna, ANA, "Privatna", "privatno");
  await zbirka(gAna, ANA, "Prijateljska", "prijatelji");
  const [t1, t2] = [await noviZadatak(ANA, "1"), await noviZadatak(ANA, "2")];
  await dodajStavke(jav.id, gAna, "zadatak", [t1, t2], db());
  await dodajStavke(jav.id, gAna, "biljeznica", [await novaB(ANA, "B")], db());
  const p = await ucitajProfil("ana-c", await gledatelj(dora), db());
  assert.deepEqual(p!.zbirke.map((z) => [z.naziv, z.zadataka, z.biljeznica]), [["Javna", 2, 1]]);
  assert.deepEqual((await ucitajProfil("ana-c", gAna, db()))!.zbirke.map((z) => z.naziv).sort(), ["Javna", "Prijateljska", "Privatna"]);
  // „Prijatelji” se zasad ponaša kao privatno (S5 uvodi prijateljstva); s ručnim prijateljstvom je vidljiva.
  await prijatelji(dora, ana);
  assert.deepEqual((await ucitajProfil("ana-c", await gledatelj(dora), db()))!.zbirke.map((z) => z.naziv).sort(), ["Javna", "Prijateljska"]);
});

test("množina: zadatak/zadatka/zadataka, bilježnica/bilježnice", () => {
  assert.deepEqual([0, 1, 2, 4, 5, 11, 12, 21, 22, 25, 101, 112].map(brojZadataka),
    ["0 zadataka", "1 zadatak", "2 zadatka", "4 zadatka", "5 zadataka", "11 zadataka", "12 zadataka", "21 zadatak", "22 zadatka", "25 zadataka", "101 zadatak", "112 zadataka"]);
  assert.deepEqual([1, 3, 5].map(brojBiljeznica), ["1 bilježnica", "3 bilježnice", "5 bilježnica"]);
});

// ---- Rute (.astro): pravilo samo kroz knjižnicu, POST čitatelja 403 ----

const SRC = join(import.meta.dirname, "..", "..");
test("rute S4: gledatelj iz sesije, bez vlastitog pravila; čitatelj na POST dobiva 403", () => {
  const procitaj = (r: string) => readFileSync(join(SRC, "pages", r), "utf8");
  for (const r of ["admin/zbirke/index.astro", "admin/o/[handle]/[zbirka].astro", "admin/biljeznice/[id]/dijete.astro"]) {
    const s = procitaj(r);
    assert.ok(s.includes("ucitajGledatelja("), r);
    assert.ok(!/autor_id|org_id\s*=|clanstva/.test(s), r);
  }
  assert.ok(procitaj("admin/o/[handle]/[zbirka].astro").includes('if (!z.pise) return new Response("Nemaš pravo mijenjati ovu zbirku", { status: 403 })'));
  assert.ok(procitaj("admin/zadaci/[id]/index.astro").includes("!novi && Astro.request.method === \"POST\" && !pise"));
  assert.ok(procitaj("admin/zadaci/[id]/dijete.astro").includes("!z.pise) return new Response"));
  assert.ok(procitaj("admin/biljeznice/[id]/dijete.astro").includes("status: b.pise ? 405 : 403"));
});
