// S7 (docs/organizacije/): „Kopiraj u svoje”: zadatak, bilježnica i zbirka u organizaciju gdje gledatelj uređuje.
// Nevidljiv izvor = 404, cilj bez Write = 403, izmjena kopije ne dira izvor, dvostruki klik ne pravi drugu kopiju,
// kopija radi i kad je izvor obrisan, „Kopirano od” i broj kopija, ograničenje veličine. Nad svim migracijama,
// bez mreže. Fixturei samo `primjer.test`.
import { kolacici } from "../test/kolacici.ts";
import { test, beforeEach } from "node:test";
import assert from "node:assert/strict";
import { napraviD1 } from "../test/d1.ts";
import { env } from "../test/cloudflare-workers.ts";
import { naredbeOsobneOrg, osobnaOrgId } from "./osobna.ts";
import { ucitajGledatelja } from "./baza.ts";
import type { Gledatelj, UlogaOrg, Vidljivost } from "./pristup.ts";
import { spremiJavniProfil } from "./profil.ts";
import { dodajStavke, obrisiZbirku, stvoriZbirku, ucitajZbirku } from "./zbirke.ts";
import {
  KOPIJA_MAX_ZADATAKA, PROZOR_SEKUNDI, ciljeviKopije, kopirajBiljeznicu, kopirajZadatak, kopirajZbirku, podrijetlo,
} from "./kopije.ts";
import * as zadaci from "../zadaci/baza.ts";
import * as biljeznice from "../biljeznice.ts";
import { POST as apiKopiraj } from "../../pages/admin/api/kopiraj.ts";

const SA = "sa@primjer.test";
const ANA = "ana@primjer.test";
const BORIS = "boris@primjer.test";
const CVITA = "cvita@primjer.test";

const db = () => env.DB as D1Database;
let ana = 0, boris = 0;
let gAna: Gledatelj, gBoris: Gledatelj;
const SADA = new Date("2026-12-05T12:00:00Z");
const kasnije = (s: number) => new Date(SADA.getTime() + s * 1000);

async function logoped(email: string, ime: string): Promise<number> {
  await db().batch([
    db().prepare("INSERT INTO korisnici (email, ime, uloga) VALUES (?, ?, 'logoped')").bind(email, ime),
    ...naredbeOsobneOrg(db(), email),
  ]);
  return (await db().prepare("SELECT id FROM korisnici WHERE email = ?").bind(email).first<number>("id"))!;
}
const gledatelj = (korisnikId: number) => ucitajGledatelja({ uloga: "logoped", korisnikId }, db());
const orgOd = async (email: string) => (await osobnaOrgId(email, db()))!;
async function clan(korisnik: number, vlasnikEmail: string, uloga: UlogaOrg) {
  await db().prepare("INSERT INTO clanstva (org_id, korisnik_id, uloga) VALUES (?, ?, ?)").bind(await orgOd(vlasnikEmail), korisnik, uloga).run();
}
async function noviZadatak(email: string, naslov: string, rijec = 1): Promise<number> {
  const { autorId, orgId } = await zadaci.autorIOrg(email);
  return zadaci.stvori(autorId, orgId, "odabir", null, naslov, "Uputa", { odnos: "rima", stavke: [{ rijec }] } as never);
}
async function novaB(email: string, naslov: string, ids: number[], g: Gledatelj) {
  const id = await biljeznice.nova(email, { naslov, podnaslov: "Pod", slug: "", tema: "bozic" });
  await biljeznice.spremi(id, email, { naslov, podnaslov: "Pod", slug: naslov.toLowerCase(), javna: true, tema: "bozic", zadaci: ids }, g);
  return id;
}
async function zbirka(g: Gledatelj, email: string, naziv: string, vidljivost: Vidljivost = "javno") {
  const r = await stvoriZbirku(g, await orgOd(email), { naziv, opis: "Opis", vidljivost }, db());
  assert.ok(r.ok, JSON.stringify(r));
  return r as { ok: true; id: number; adresa: string; orgHandle: string };
}
const sadrzaj = async (id: number) =>
  (await db().prepare("SELECT v.sadrzaj FROM zadaci z JOIN zadatak_verzije v ON v.zadatak_id = z.id AND v.verzija = z.aktivna_verzija WHERE z.id = ?")
    .bind(id).first<string>("sadrzaj"))!;
const red = (id: number) => db().prepare("SELECT * FROM zadaci WHERE id = ?").bind(id).first<Record<string, unknown>>();
const stanje = (r: { ok: boolean; status?: number }) => (r.ok ? 200 : r.status);
const ok = <T extends { ok: boolean }>(r: T) => { assert.ok(r.ok, JSON.stringify(r)); return r as Extract<T, { ok: true }>; };

beforeEach(async () => {
  env.DB = napraviD1();
  env.ADMIN_EMAILS = SA;
  ana = await logoped(ANA, "Ana Čolić");
  boris = await logoped(BORIS, "Boris Horvat");
  await logoped(CVITA, "Cvita K");
  gAna = await gledatelj(ana);
  gBoris = await gledatelj(boris);
  await spremiJavniProfil({ korisnikId: ana, orgId: await orgOd(ANA) }, { handle: "ana-c", javni: "1", opis: "" }, db());
});

test("zadatak kroz javnu zbirku: nova kopija u osobnoj, izvor_id, autor = ja, ista aktivna verzija kao v1", async () => {
  const t = await noviZadatak(ANA, "Glas R");
  // Izvor ima dvije verzije (rješavanje otvara novu); kopija dobiva aktivnu kao verziju 1.
  await db().prepare("UPDATE zadaci SET aktivna_verzija = 2 WHERE id = ?").bind(t).run();
  await db().prepare("INSERT INTO zadatak_verzije (zadatak_id, verzija, sadrzaj) VALUES (?, 2, ?)").bind(t, JSON.stringify({ odnos: "rima", stavke: [{ rijec: 7 }] })).run();
  const z = await zbirka(gAna, ANA, "Javna");
  await dodajStavke(z.id, gAna, "zadatak", [t], db());
  const k = ok(await kopirajZadatak(gBoris, t, await orgOd(BORIS), SADA, db()));
  assert.equal(k.vec, false);
  assert.equal(k.href, `/admin/zadaci/${k.id}`);
  const n = (await red(k.id))!;
  assert.equal(n.izvor_id, t);
  assert.equal(n.autor_id, boris);
  assert.equal(n.org_id, await orgOd(BORIS));
  assert.equal(n.naslov, "Glas R");
  assert.equal(n.aktivna_verzija, 1);
  assert.equal(n.legacy_path, null, "privremena oznaka je skinuta");
  assert.equal(await sadrzaj(k.id), await sadrzaj(t));
  // Boris kopiju vidi i piše kao svoju; „Kopirano od” s poveznicom, izvor broji 1 kopiju.
  const gB = await gledatelj(boris);
  assert.equal((await zadaci.zadatakZaGledatelja(k.id, gB))?.pise, true);
  assert.deepEqual(await podrijetlo(gB, "zadatak", k.id, db()), { izvor: { naziv: "Ana Čolić / Glas R", href: `/admin/zadaci/${t}` }, kopija: 0 });
  assert.deepEqual(await podrijetlo(gAna, "zadatak", t, db()), { izvor: null, kopija: 1 });
  // Ana Borisovu kopiju ne vidi (privatno, izvan zbirki).
  assert.equal(await zadaci.zadatakZaGledatelja(k.id, gAna), null);
});

test("nevidljiv izvor = 404 (privatna zbirka, izvan zbirki, nepostojeći); obrisan = 400 za Write, 404 za ostale", async () => {
  const t = await noviZadatak(ANA, "Privatni");
  const cilj = await orgOd(BORIS);
  assert.equal(stanje(await kopirajZadatak(gBoris, t, cilj, SADA, db())), 404);
  const z = await zbirka(gAna, ANA, "Tajna", "privatno");
  await dodajStavke(z.id, gAna, "zadatak", [t], db());
  assert.equal(stanje(await kopirajZadatak(gBoris, t, cilj, SADA, db())), 404);
  assert.equal(stanje(await kopirajZbirku(gBoris, z.id, cilj, SADA, db())), 404);
  assert.equal(stanje(await kopirajZadatak(gBoris, 99999, cilj, SADA, db())), 404);
  assert.equal(stanje(await kopirajZbirku(gBoris, 99999, cilj, SADA, db())), 404);
  assert.equal(stanje(await kopirajBiljeznicu(gBoris, 99999, cilj, SADA, db())), 404);
  // Bilježnica izvan zbirki: tuđa = 404.
  const b = await novaB(ANA, "Biljeznica", [t], gAna);
  assert.equal(stanje(await kopirajBiljeznicu(gBoris, b, cilj, SADA, db())), 404);
  // Obrisani: Ana (Write) 400; obrisana javna zbirka Borisu 404.
  await zadaci.obrisi(t, gAna);
  assert.equal(stanje(await kopirajZadatak(gAna, t, await orgOd(ANA), SADA, db())), 400);
  const j = await zbirka(gAna, ANA, "Javna");
  await obrisiZbirku(j.id, gAna, db());
  assert.equal(stanje(await kopirajZbirku(gBoris, j.id, cilj, SADA, db())), 404);
  assert.equal(stanje(await kopirajZbirku(gAna, j.id, await orgOd(ANA), SADA, db())), 400);
  assert.equal((await db().prepare("SELECT COUNT(*) AS n FROM zadaci WHERE izvor_id IS NOT NULL").first<number>("n")), 0);
});

test("cilj: Read = 403, nije član = 404; Read član izvora smije kopirati u svoju (odluka 5); izbor ciljeva bez Read", async () => {
  const t = await noviZadatak(ANA, "U Aninoj");
  await clan(boris, ANA, "read");
  const gB = await gledatelj(boris);
  // Boris čita Aninu organizaciju: vidi privatni zadatak, ali u nju ne kopira (403).
  assert.equal(stanje(await kopirajZadatak(gB, t, await orgOd(ANA), SADA, db())), 403);
  // Cvitina organizacija: nije član = 404.
  assert.equal(stanje(await kopirajZadatak(gB, t, await orgOd(CVITA), SADA, db())), 404);
  assert.equal(stanje(await kopirajZadatak(gB, t, Number.NaN, SADA, db())), 404);
  // U svoju smije (Read u izvoru, odluka 5).
  ok(await kopirajZadatak(gB, t, await orgOd(BORIS), SADA, db()));
  assert.deepEqual((await ciljeviKopije(gB, db())).map((o) => o.id), [await orgOd(BORIS)]);
  // Write u Aninoj: sad je i ona cilj, i kopija u nju radi.
  await db().prepare("UPDATE clanstva SET uloga = 'write' WHERE org_id = ? AND korisnik_id = ?").bind(await orgOd(ANA), boris).run();
  const gW = await gledatelj(boris);
  assert.deepEqual((await ciljeviKopije(gW, db())).map((o) => o.id), [await orgOd(BORIS), await orgOd(ANA)]);
  const k = ok(await kopirajZadatak(gW, t, await orgOd(ANA), SADA, db()));
  assert.equal((await red(k.id))!.org_id, await orgOd(ANA));
  assert.equal((await red(k.id))!.autor_id, boris);
});

test("izmjena kopije ne dira izvor; kopija radi i kad je izvor obrisan (bez poveznice)", async () => {
  const t = await noviZadatak(ANA, "Original");
  const z = await zbirka(gAna, ANA, "Javna");
  await dodajStavke(z.id, gAna, "zadatak", [t], db());
  const prije = await sadrzaj(t);
  const k = ok(await kopirajZadatak(gBoris, t, await orgOd(BORIS), SADA, db()));
  const v = await zadaci.spremi(k.id, { naslov: "Moja", uputa: "", podrucje_id: null, stil: "ilustracija", sadrzaj: { odnos: "rima", stavke: [{ rijec: 9 }] } }, gBoris);
  assert.notEqual(v, null);
  assert.equal(await sadrzaj(t), prije);
  assert.equal((await red(t))!.naslov, "Original");
  // Ana briše izvor (koš): Borisova kopija i dalje radi, piše samo „Kopirano”, izvor ne broji obrisane kopije.
  await zadaci.obrisi(t, gAna);
  const gB = await gledatelj(boris);
  assert.equal((await zadaci.zadatakZaGledatelja(k.id, gB))?.naslov, "Moja");
  assert.deepEqual((await podrijetlo(gB, "zadatak", k.id, db())).izvor, { naziv: null, href: null });
  await zadaci.obrisi(k.id, gB);
  assert.equal((await podrijetlo(gAna, "zadatak", t, db())).kopija, 0);
});

test("izvor postane nevidljiv (zbirka privatna): kopija ostaje, „Kopirano” bez imena i poveznice", async () => {
  const t = await noviZadatak(ANA, "Tajno ime");
  const z = await zbirka(gAna, ANA, "Javna");
  await dodajStavke(z.id, gAna, "zadatak", [t], db());
  const k = ok(await kopirajZadatak(gBoris, t, await orgOd(BORIS), SADA, db()));
  await db().prepare("UPDATE zbirke SET vidljivost = 'privatno' WHERE id = ?").bind(z.id).run();
  assert.deepEqual(await podrijetlo(gBoris, "zadatak", k.id, db()), { izvor: { naziv: null, href: null }, kopija: 0 });
});

test("dvostruki klik: unutar prozora ista kopija (vec), poslije prozora nova", async () => {
  const t = await noviZadatak(ANA, "Dvaput");
  const cilj = await orgOd(ANA);
  const a = ok(await kopirajZadatak(gAna, t, cilj, SADA, db()));
  const b = ok(await kopirajZadatak(gAna, t, cilj, kasnije(5), db()));
  assert.equal(b.id, a.id);
  assert.equal(b.vec, true);
  assert.equal((await podrijetlo(gAna, "zadatak", t, db())).kopija, 1);
  const c = ok(await kopirajZadatak(gAna, t, cilj, kasnije(PROZOR_SEKUNDI + 1), db()));
  assert.notEqual(c.id, a.id);
  assert.equal((await podrijetlo(gAna, "zadatak", t, db())).kopija, 2);
  // Isto za bilježnicu i zbirku.
  const bi = await novaB(ANA, "Bilj", [t], gAna);
  const b1 = ok(await kopirajBiljeznicu(gAna, bi, cilj, SADA, db()));
  const b2 = ok(await kopirajBiljeznicu(gAna, bi, cilj, kasnije(1), db()));
  assert.deepEqual([b2.id, b2.vec], [b1.id, true]);
  const z = await zbirka(gAna, ANA, "Zb");
  await dodajStavke(z.id, gAna, "zadatak", [t], db());
  const z1 = ok(await kopirajZbirku(gAna, z.id, cilj, SADA, db()));
  const z2 = ok(await kopirajZbirku(gAna, z.id, cilj, kasnije(1), db()));
  assert.deepEqual([z2.id, z2.vec, z2.href], [z1.id, true, z1.href]);
  assert.equal((await db().prepare("SELECT COUNT(*) AS n FROM zbirke WHERE izvor_zbirka_id = ?").bind(z.id).first<number>("n")), 1);
});

test("bilježnica: nova (privatna, nova poveznica, izvor_id) s kopijama svojih zadataka istim redom; tuđi zadatak ne ide", async () => {
  const t1 = await noviZadatak(ANA, "Prvi"), t2 = await noviZadatak(ANA, "Drugi");
  const b = await novaB(ANA, "Zima", [t2, t1], gAna);
  const z = await zbirka(gAna, ANA, "Javna");
  await dodajStavke(z.id, gAna, "biljeznica", [b], db());
  const k = ok(await kopirajBiljeznicu(gBoris, b, await orgOd(BORIS), SADA, db()));
  assert.equal(k.zadataka, 2);
  const nb = (await db().prepare("SELECT * FROM biljeznice WHERE id = ?").bind(k.id).first<Record<string, unknown>>())!;
  assert.deepEqual([nb.slug, nb.javna, nb.izvor_id, nb.autor_id, nb.org_id, nb.naslov, nb.podnaslov], ["zima-kopija", 0, b, boris, await orgOd(BORIS), "Zima", "Pod"]);
  const nz = (await db().prepare(
    "SELECT z.izvor_id FROM biljeznica_zadaci bz JOIN zadaci z ON z.id = bz.zadatak_id WHERE bz.biljeznica_id = ? ORDER BY bz.redoslijed",
  ).bind(k.id).all<{ izvor_id: number }>()).results.map((r) => r.izvor_id);
  assert.deepEqual(nz, [t2, t1]);
  const gB = await gledatelj(boris);
  assert.equal((await biljeznice.biljeznicaZaGledatelja(k.id, gB))?.pise, true);
  assert.deepEqual(await podrijetlo(gB, "biljeznica", k.id, db()), { izvor: { naziv: "Ana Čolić / Zima", href: `/admin/biljeznice/${b}` }, kopija: 0 });
  // Druga kopija iste bilježnice (poslije prozora) dobiva sljedeću slobodnu poveznicu.
  const k2 = ok(await kopirajBiljeznicu(gBoris, b, await orgOd(BORIS), kasnije(PROZOR_SEKUNDI + 1), db()));
  assert.equal((await db().prepare("SELECT slug FROM biljeznice WHERE id = ?").bind(k2.id).first<string>("slug")), "zima-kopija-2");
  // Izvor obrisan (DELETE): kopija ostaje, izvor_id postane NULL (FK ON DELETE SET NULL), zadaci kopije ostaju.
  await biljeznice.obrisi(b, ANA, gAna);
  assert.ok(await biljeznice.biljeznicaZaGledatelja(k.id, gB));
  assert.equal((await db().prepare("SELECT izvor_id FROM biljeznice WHERE id = ?").bind(k.id).first<number | null>("izvor_id")), null);
  assert.equal((await biljeznice.zadaciBiljeznice(k.id)).length, 2);
});

test("zbirka s N zadataka i bilježnicom: N novih zadataka s izvor_id, zajednički zadatak jednom, izvor pokazuje 1 kopiju", async () => {
  const ts = [await noviZadatak(ANA, "A"), await noviZadatak(ANA, "B"), await noviZadatak(ANA, "C")];
  const samoUB = await noviZadatak(ANA, "D");
  const obrisan = await noviZadatak(ANA, "Obrisan");
  const tudi = await noviZadatak(CVITA, "Cvitin");
  const b = await novaB(ANA, "Proljeće", [ts[0], samoUB], gAna);
  const z = await zbirka(gAna, ANA, "Glas R, inicijalno");
  await dodajStavke(z.id, gAna, "zadatak", [...ts, obrisan], db());
  await dodajStavke(z.id, gAna, "biljeznica", [b], db());
  await dodajStavke(z.id, gAna, "zadatak", [tudi], db()); // tuđi se ne dodaje (odluka 402)
  await zadaci.obrisi(obrisan, gAna);
  const prijeIzvora = await ucitajZbirku("ana-c", z.adresa, gAna, db());

  const k = ok(await kopirajZbirku(gBoris, z.id, await orgOd(BORIS), SADA, db()));
  assert.equal(k.zadataka, 4, "A, B, C, D; A je i u bilježnici, ali se kopira jednom; obrisan ne");
  const handleB = (await db().prepare("SELECT handle FROM organizacije WHERE id = ?").bind(await orgOd(BORIS)).first<string>("handle"))!;
  assert.equal(k.href, `/admin/o/${handleB}/glas-r-inicijalno`);
  const nova = (await db().prepare("SELECT * FROM zbirke WHERE id = ?").bind(k.id).first<Record<string, unknown>>())!;
  assert.deepEqual([nova.vidljivost, nova.izvor_zbirka_id, nova.autor_id, nova.naziv, nova.opis], ["privatno", z.id, boris, "Glas R, inicijalno", "Opis"]);
  const kopije = (await db().prepare("SELECT id, izvor_id, org_id, autor_id, legacy_path FROM zadaci WHERE izvor_id IS NOT NULL ORDER BY izvor_id").all<Record<string, number | null>>()).results;
  assert.deepEqual(kopije.map((r) => r.izvor_id), [...ts, samoUB]);
  assert.ok(kopije.every((r) => r.org_id === nova.org_id && r.autor_id === boris && r.legacy_path === null));
  // Stavke nove zbirke: isti redoslijed, bilježnica pokazuje na novu bilježnicu s kopijama A i D.
  const gB = await gledatelj(boris);
  const nz = (await ucitajZbirku(handleB, "glas-r-inicijalno", gB, db()))!;
  assert.equal(nz.pise, true);
  assert.deepEqual(nz.stavke.map((s) => [s.vrsta, s.naslov]), prijeIzvora!.stavke.map((s) => [s.vrsta, s.naslov]));
  assert.ok(nz.stavke.every((s) => (s.vrsta === "zadatak" ? !ts.includes(s.cilj_id) : s.cilj_id !== b)));
  const novaB2 = nz.stavke.find((s) => s.vrsta === "biljeznica")!.cilj_id;
  const uB = (await biljeznice.zadaciBiljeznice(novaB2)).map((x) => x.id);
  const kopijaA = kopije.find((r) => r.izvor_id === ts[0])!.id;
  assert.deepEqual(uB, [kopijaA, kopije.find((r) => r.izvor_id === samoUB)!.id]);
  assert.ok(nz.stavke.some((s) => s.cilj_id === kopijaA), "isti zadatak i izravno i u bilježnici");
  // Podrijetlo: kopija „Kopirano od Ana / zbirka”, izvor 1 kopija; izvor nepromijenjen.
  assert.deepEqual(await podrijetlo(gB, "zbirka", k.id, db()), { izvor: { naziv: "Ana Čolić / Glas R, inicijalno", href: `/admin/o/ana-c/${z.adresa}` }, kopija: 0 });
  assert.equal((await podrijetlo(gAna, "zbirka", z.id, db())).kopija, 1);
  assert.deepEqual((await ucitajZbirku("ana-c", z.adresa, gAna, db()))!.stavke, prijeIzvora!.stavke);
  // Druga kopija u istu organizaciju (poslije prozora): slobodna adresa -2; izvor briše zbirku: kopije rade.
  const k2 = ok(await kopirajZbirku(gBoris, z.id, await orgOd(BORIS), kasnije(PROZOR_SEKUNDI + 1), db()));
  assert.equal(k2.href, `/admin/o/${handleB}/glas-r-inicijalno-2`);
  assert.equal((await podrijetlo(gAna, "zbirka", z.id, db())).kopija, 2);
  await obrisiZbirku(z.id, gAna, db());
  assert.deepEqual((await podrijetlo(gB, "zbirka", k.id, db())).izvor, { naziv: null, href: null });
  assert.equal((await ucitajZbirku(handleB, "glas-r-inicijalno", gB, db()))!.stavke.length, nz.stavke.length);
});

test(`ograničenje: ${KOPIJA_MAX_ZADATAKA} zadataka stane u jedan batch, jedan više = 400`, async () => {
  const z = await zbirka(gAna, ANA, "Velika");
  const org = await orgOd(ANA);
  // Izvor skupno, izravno u bazu (brže od stvori × 500).
  await db().prepare(
    `WITH RECURSIVE n(i) AS (SELECT 1 UNION ALL SELECT i + 1 FROM n WHERE i < ?3)
     INSERT INTO zadaci (autor_id, org_id, vrsta, naslov) SELECT ?1, ?2, 'odabir', 'Z' || i FROM n`,
  ).bind(ana, org, KOPIJA_MAX_ZADATAKA + 1).run();
  await db().prepare("INSERT INTO zadatak_verzije (zadatak_id, verzija, sadrzaj) SELECT id, 1, '{\"odnos\":\"rima\",\"stavke\":[]}' FROM zadaci WHERE org_id = ?").bind(org).run();
  const ids = (await db().prepare("SELECT id FROM zadaci WHERE org_id = ? ORDER BY id").bind(org).all<{ id: number }>()).results.map((r) => r.id);
  await dodajStavke(z.id, gAna, "zadatak", ids.slice(0, KOPIJA_MAX_ZADATAKA), db());
  const pocetak = performance.now();
  const k = ok(await kopirajZbirku(gBoris, z.id, await orgOd(BORIS), SADA, db()));
  const ms = performance.now() - pocetak;
  assert.equal(k.zadataka, KOPIJA_MAX_ZADATAKA);
  assert.equal((await db().prepare("SELECT COUNT(*) AS n FROM zbirka_stavke WHERE zbirka_id = ?").bind(k.id).first<number>("n")), KOPIJA_MAX_ZADATAKA);
  assert.equal((await db().prepare("SELECT COUNT(*) AS n FROM zadatak_verzije v JOIN zadaci z ON z.id = v.zadatak_id WHERE z.org_id = ?").bind(await orgOd(BORIS)).first<number>("n")), KOPIJA_MAX_ZADATAKA);
  assert.ok(ms < 5000, `${ms} ms`);
  await dodajStavke(z.id, gAna, "zadatak", [ids[KOPIJA_MAX_ZADATAKA]], db());
  assert.equal(stanje(await kopirajZbirku(gBoris, z.id, await orgOd(BORIS), kasnije(PROZOR_SEKUNDI + 1), db())), 400);
});

test("ruta POST /admin/api/kopiraj: 303 na kopiju, 404 nevidljivo, 403 Read cilj, 400 nepoznata vrsta", async () => {
  const t = await noviZadatak(ANA, "Ruta");
  const z = await zbirka(gAna, ANA, "Javna");
  await dodajStavke(z.id, gAna, "zadatak", [t], db());
  const sesija = { email: BORIS, uloga: "logoped", korisnikId: boris, method: "passkey", expiresAt: "2099-01-01", createdAt: "2026-12-05" };
  const posalji = (polja: Record<string, string>) => apiKopiraj({
    request: new Request("https://logomedo.com/admin/api/kopiraj", { method: "POST", body: new URLSearchParams(polja) }),
    locals: { admin: sesija }, url: new URL("https://logomedo.com/admin/api/kopiraj"), params: {}, cookies: kolacici(),
  } as never);
  const r = await posalji({ vrsta: "zadatak", id: String(t), org: String(await orgOd(BORIS)) });
  assert.equal(r.status, 303);
  assert.match(r.headers.get("location")!, /^\/admin\/zadaci\/\d+\?kopirano=1$/);
  const r2 = await posalji({ vrsta: "zadatak", id: String(t), org: String(await orgOd(BORIS)) });
  assert.equal(r2.headers.get("location"), r.headers.get("location")!.replace("=1", "=vec"));
  assert.equal((await posalji({ vrsta: "zbirka", id: String(z.id), org: String(await orgOd(BORIS)) })).status, 303);
  assert.equal((await posalji({ vrsta: "zadatak", id: String(await noviZadatak(ANA, "Skriven")), org: String(await orgOd(BORIS)) })).status, 404);
  await clan(boris, ANA, "read");
  assert.equal((await posalji({ vrsta: "zadatak", id: String(t), org: String(await orgOd(ANA)) })).status, 403);
  assert.equal((await posalji({ vrsta: "repo", id: String(t), org: String(await orgOd(BORIS)) })).status, 400);
});
