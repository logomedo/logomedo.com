// S6 (docs/organizacije/): zahtjevi za pristup i članstva. Tok zahtjeva (jedan otvoreni po paru, povlačenje,
// odbijanje s rokom), odobrenje s ulogom, uloge × radnje (Read vidi privatno a ne sprema, Write sprema, Admin
// upravlja), zadnji Admin i vlasnik osobne organizacije, uklonjeni član odmah gubi pristup (odluka 13).
// Nad svim migracijama, bez mreže. Fixturei samo `primjer.test`.
import { test, beforeEach } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { napraviD1 } from "../test/d1.ts";
import { env } from "../test/cloudflare-workers.ts";
import { naredbeOsobneOrg, osobnaOrgId } from "./osobna.ts";
import { ucitajGledatelja } from "./baza.ts";
import type { Gledatelj, UlogaOrg, Vidljivost } from "./pristup.ts";
import { spremiJavniProfil } from "./profil.ts";
import { dodajStavke, stvoriZbirku, ucitajZbirku, urediZbirku } from "./zbirke.ts";
import {
  brojZahtjevaPristupa, mojeOrganizacije, odluci, orgSaZahtjevima, PORUKA_MAX, povuciZahtjev, promijeniUlogu,
  stanjePristupa, ucitajClanove, ukloniClana, zatraziPristup,
} from "./clanovi.ts";
import { ODBIJENO_DANA } from "./prijatelji.ts";
import * as zadaci from "../zadaci/baza.ts";
import * as biljeznice from "../biljeznice.ts";
import { POST as apiZadatak } from "../../pages/admin/api/zadatak/[id].ts";

const SA = "sa@primjer.test";
const ANA = "ana@primjer.test";
const BORIS = "boris@primjer.test";
const CVITA = "cvita@primjer.test";

const db = () => env.DB as D1Database;
let ana = 0, boris = 0, cvita = 0, orgAna = 0;

async function logoped(email: string, ime: string): Promise<number> {
  await db().batch([
    db().prepare("INSERT INTO korisnici (email, ime, uloga) VALUES (?, ?, 'logoped')").bind(email, ime),
    ...naredbeOsobneOrg(db(), email),
  ]);
  return (await db().prepare("SELECT id FROM korisnici WHERE email = ?").bind(email).first<number>("id"))!;
}
const g = (korisnikId: number) => ucitajGledatelja({ uloga: "logoped", korisnikId }, db());
const gSa = () => ucitajGledatelja({ uloga: "superadmin", korisnikId: null }, db());
const D0 = new Date("2026-12-05T10:00:00Z");
const nakon = (dana: number) => new Date(D0.getTime() + dana * 86_400_000);
const st = (r: { ok: boolean; status?: number }) => (r.ok ? 200 : r.status);
const zatrazi = async (k: number, orgId = orgAna, poruka: unknown = "Bok", sada = D0) => zatraziPristup(await g(k), orgId, poruka, sada, db());
const zahtjevId = async (k: number, orgId = orgAna) =>
  (await db().prepare("SELECT id FROM zahtjevi_clanstva WHERE korisnik_id = ? AND org_id = ? AND status = 'ceka'").bind(k, orgId).first<number>("id"))!;
const uloga = async (k: number, orgId = orgAna) =>
  (await db().prepare("SELECT uloga FROM clanstva WHERE korisnik_id = ? AND org_id = ?").bind(k, orgId).first<string>("uloga")) ?? null;

/** Boris kroz zahtjev postaje član Anine organizacije s ulogom. */
async function primi(k: number, u: UlogaOrg) {
  assert.equal(st(await zatrazi(k)), 200);
  assert.equal(st(await odluci(await g(ana), await zahtjevId(k), "odobri", u, D0, db())), 200);
  assert.equal(await uloga(k), u);
}
async function noviZadatak(email: string, naslov: string): Promise<number> {
  const { autorId, orgId } = await zadaci.autorIOrg(email);
  return zadaci.stvori(autorId, orgId, "odabir", null, naslov, "", { odnos: "rima", stavke: [] } as never);
}
async function zbirka(gl: Gledatelj, naziv: string, vidljivost: Vidljivost) {
  const r = await stvoriZbirku(gl, orgAna, { naziv, opis: "", vidljivost }, db());
  assert.ok(r.ok, JSON.stringify(r));
  return r as { ok: true; id: number; adresa: string; orgHandle: string };
}
const izmjena = (naslov: string) => ({ naslov, uputa: "", podrucje_id: null, stil: "", sadrzaj: { odnos: "rima", stavke: [] } });
function apiSpremi(t: number, email: string, korisnikId: number) {
  const sesija = { email, uloga: "logoped", korisnikId, method: "passkey", expiresAt: "2099-01-01", createdAt: "2026-12-05" };
  return apiZadatak({
    request: new Request(`https://logomedo.com/admin/api/zadatak/${t}`, { method: "POST", headers: { "content-type": "application/json" },
      body: JSON.stringify(izmjena("Promijenjeno")) }),
    params: { id: String(t) }, locals: { admin: sesija }, url: new URL(`https://logomedo.com/admin/api/zadatak/${t}`),
  } as never);
}

beforeEach(async () => {
  env.DB = napraviD1();
  env.ADMIN_EMAILS = SA;
  ana = await logoped(ANA, "Ana Čolić");
  boris = await logoped(BORIS, "Boris Horvat");
  cvita = await logoped(CVITA, "Cvita K");
  orgAna = (await osobnaOrgId(ANA, db()))!;
  // Ana ima javan profil; Boris i Cvita skriven.
  await spremiJavniProfil({ korisnikId: ana, orgId: orgAna }, { handle: "ana-c", javni: "1", opis: "" }, db());
});

test("zahtjev: jedan otvoreni po paru, povlačenje, skriven profil 404, poruka do 500", async () => {
  assert.deepEqual(await stanjePristupa(await g(boris), orgAna, db()), { vrsta: "nista" });
  assert.equal(st(await zatrazi(boris, orgAna, "x".repeat(PORUKA_MAX + 1))), 400);
  assert.equal(st(await zatrazi(boris)), 200);
  assert.equal(st(await zatrazi(boris)), 200);
  assert.equal(await db().prepare("SELECT COUNT(*) AS n FROM zahtjevi_clanstva").first<number>("n"), 1);
  const id = await zahtjevId(boris);
  assert.deepEqual(await stanjePristupa(await g(boris), orgAna, db()), { vrsta: "ceka", id });
  // Skriven profil (Borisov) i nepostojeća organizacija: 404, bez retka.
  assert.equal(st(await zatrazi(cvita, (await osobnaOrgId(BORIS, db()))!)), 404);
  assert.equal(st(await zatrazi(cvita, 9999)), 404);
  // Superadmin nema prednost za skriven profil (kao odluka 502).
  assert.equal(st(await zatraziPristup(await gSa(), (await osobnaOrgId(BORIS, db()))!, "", D0, db())), 404);
  // Povlači samo podnositelj.
  assert.equal(st(await povuciZahtjev(cvita, id, D0, db())), 404);
  assert.equal(st(await povuciZahtjev(boris, id, D0, db())), 200);
  assert.deepEqual(await stanjePristupa(await g(boris), orgAna, db()), { vrsta: "nista" });
  assert.equal(st(await zatrazi(boris)), 200);
  // Vlasnik je već član: zahtjev ne radi ništa.
  assert.equal(st(await zatrazi(ana)), 200);
  assert.equal(await db().prepare("SELECT COUNT(*) AS n FROM zahtjevi_clanstva WHERE status = 'ceka'").first<number>("n"), 1);
});

test("odluka: samo Admin; zadano Read; odbijeni čeka rok", async () => {
  await zatrazi(boris);
  const id = await zahtjevId(boris);
  assert.equal(await brojZahtjevaPristupa(ana, db()), 1);
  assert.equal(await orgSaZahtjevima(ana, db()), "ana-c");
  assert.equal(await brojZahtjevaPristupa(boris, db()), 0);
  // Ne-Admin (i podnositelj sam) ne odlučuje.
  assert.equal(st(await odluci(await g(cvita), id, "odobri", "admin", D0, db())), 404);
  assert.equal(st(await odluci(await g(boris), id, "odobri", "admin", D0, db())), 404);
  assert.equal(st(await odluci(await g(ana), id, "odobri", undefined, D0, db())), 200);
  assert.equal(await uloga(boris), "read");
  assert.equal(await brojZahtjevaPristupa(ana, db()), 0);
  assert.equal(st(await odluci(await g(ana), id, "odbij", "read", D0, db())), 404);
  // Cvita: odbijena, rok 30 dana.
  await spremiJavniProfil({ korisnikId: ana, orgId: orgAna }, { handle: "ana-c", javni: "1", opis: "" }, db());
  await zatrazi(cvita);
  assert.equal(st(await odluci(await g(ana), await zahtjevId(cvita), "odbij", "read", D0, db())), 200);
  assert.equal(await uloga(cvita), null);
  assert.equal((await stanjePristupa(await g(cvita), orgAna, db())).vrsta, "odbijen");
  assert.equal(st(await zatrazi(cvita, orgAna, "", nakon(ODBIJENO_DANA - 1))), 429);
  assert.equal(st(await zatrazi(cvita, orgAna, "", nakon(ODBIJENO_DANA + 1))), 200);
});

test("zahtjev neaktivnog korisnika se ne odobrava i ne broji", async () => {
  await zatrazi(boris);
  await db().prepare("UPDATE korisnici SET aktivan = 0 WHERE id = ?").bind(boris).run();
  assert.equal(await brojZahtjevaPristupa(ana, db()), 0);
  assert.equal(st(await odluci(await g(ana), await zahtjevId(boris), "odobri", "write", D0, db())), 400);
  assert.equal(await uloga(boris), null);
});

test("Read: vidi privatnu zbirku i zadatak, ne sprema (API 403), nema koša", async () => {
  const t = await noviZadatak(ANA, "Original");
  const z = await zbirka(await g(ana), "Privatna", "privatno");
  await dodajStavke(z.id, await g(ana), "zadatak", [t], db());
  assert.equal(await ucitajZbirku(z.orgHandle, z.adresa, await g(boris), db()), null);
  await primi(boris, "read");
  const gb = await g(boris);
  assert.ok(await ucitajZbirku(z.orgHandle, z.adresa, gb, db()));
  assert.equal((await ucitajZbirku(z.orgHandle, z.adresa, gb, db()))!.pise, false);
  const zg = await zadaci.zadatakZaGledatelja(t, gb);
  assert.ok(zg);
  assert.equal(zg!.pise, false);
  assert.equal(zg!.krozZbirku, false);
  assert.ok((await zadaci.popis(gb)).some((r) => r.id === t));
  assert.equal(await zadaci.spremi(t, izmjena("X") as never, gb), null);
  assert.equal((await apiSpremi(t, BORIS, boris)).status, 403);
  assert.equal(await zadaci.obrisiVise([t], gb), 0);
  assert.equal(st(await urediZbirku(z.id, gb, { naziv: "X", opis: "", vidljivost: "javno" }, db())), 403);
  await zadaci.obrisi(t, await g(ana));
  assert.equal((await zadaci.obrisani(gb)).length, 0);
  assert.equal((await db().prepare("SELECT naslov FROM zadaci WHERE id = ?").bind(t).first<string>("naslov")), "Original");
});

test("Write: sprema zadatak, bilježnicu i zbirku organizacije; autor ostaje", async () => {
  const t = await noviZadatak(ANA, "Original");
  const b = await biljeznice.nova(ANA, { naslov: "Bilježnica", podnaslov: "", slug: "", tema: "bozic" });
  const z = await zbirka(await g(ana), "Privatna", "privatno");
  await primi(boris, "write");
  const gb = await g(boris);
  assert.equal((await zadaci.zadatakZaGledatelja(t, gb))!.pise, true);
  assert.equal((await apiSpremi(t, BORIS, boris)).status, 200);
  const r = await db().prepare("SELECT naslov, autor_id, org_id FROM zadaci WHERE id = ?").bind(t).first();
  assert.deepEqual({ ...r }, { naslov: "Promijenjeno", autor_id: ana, org_id: orgAna });
  await biljeznice.spremi(b, BORIS, { naslov: "Nova", podnaslov: "", slug: "", javna: false, tema: "bozic", zadaci: [t] }, gb);
  assert.equal(await db().prepare("SELECT naslov FROM biljeznice WHERE id = ?").bind(b).first<string>("naslov"), "Nova");
  assert.equal(st(await urediZbirku(z.id, gb, { naziv: "Uređena", opis: "", vidljivost: "privatno" }, db())), 200);
  assert.equal(st(await dodajStavke(z.id, gb, "zadatak", [t], db())), 200);
  // Nova zbirka u Aninoj organizaciji: autor Boris, vlasnik organizacija.
  const n = await stvoriZbirku(gb, orgAna, { naziv: "Borisova", opis: "", vidljivost: "privatno" }, db());
  assert.ok(n.ok);
  const zr = await db().prepare("SELECT autor_id, org_id FROM zbirke WHERE id = ?").bind((n as { id: number }).id).first();
  assert.deepEqual({ ...zr }, { autor_id: boris, org_id: orgAna });
  // Write ne upravlja članovima.
  await primi(cvita, "read");
  assert.equal(st(await promijeniUlogu(gb, orgAna, cvita, "write", db())), 403);
  assert.equal(st(await ukloniClana(gb, orgAna, cvita, db())), 403);
  const mo = await mojeOrganizacije(gb, db());
  assert.deepEqual(mo.map((o) => [o.handle, o.uloga, o.moja]), [[`k${boris}`, "admin", true], ["ana-c", "write", false]]);
});

test("uklonjeni član odmah gubi pristup (odluka 13); član može sam otići", async () => {
  const t = await noviZadatak(ANA, "Original");
  const z = await zbirka(await g(ana), "Privatna", "privatno");
  await primi(boris, "write");
  await primi(cvita, "read");
  assert.ok(await zadaci.zadatakZaGledatelja(t, await g(boris)));
  assert.equal(st(await ukloniClana(await g(ana), orgAna, boris, db())), 200);
  const gb = await g(boris);
  assert.equal(await zadaci.zadatakZaGledatelja(t, gb), null);
  assert.equal(await ucitajZbirku(z.orgHandle, z.adresa, gb, db()), null);
  assert.equal((await apiSpremi(t, BORIS, boris)).status, 404);
  assert.equal(await ucitajClanove("ana-c", gb, db()), null);
  // Cvita odlazi sama; ponovni odlazak 404 (nije član).
  assert.equal(st(await ukloniClana(await g(cvita), orgAna, cvita, db())), 200);
  assert.equal(await uloga(cvita), null);
  assert.equal(st(await ukloniClana(await g(cvita), orgAna, cvita, db())), 404);
  // Stranac ne vidi ni ne mijenja članove.
  assert.equal(st(await promijeniUlogu(await g(cvita), orgAna, ana, "read", db())), 404);
});

test("vlasnik osobne uvijek Admin; zadnji aktivni Admin ostaje (dodatna organizacija)", async () => {
  await primi(boris, "admin");
  // Ni drugi Admin ni vlasnik sam ne mogu maknuti vlasnika osobne organizacije.
  assert.equal(st(await promijeniUlogu(await g(boris), orgAna, ana, "write", db())), 400);
  assert.equal(st(await ukloniClana(await g(boris), orgAna, ana, db())), 400);
  assert.equal(st(await ukloniClana(await g(ana), orgAna, ana, db())), 400);
  assert.equal(await uloga(ana), "admin");
  // Drugi Admin smije spustiti sebe i otići.
  assert.equal(st(await promijeniUlogu(await g(boris), orgAna, boris, "write", db())), 200);
  assert.equal(st(await promijeniUlogu(await g(ana), orgAna, boris, "admin", db())), 200);
  assert.equal(st(await ukloniClana(await g(boris), orgAna, boris, db())), 200);
  // Dodatna organizacija (S8; ovdje ručno): Ana i Boris Admini.
  const o = (await db().prepare("INSERT INTO organizacije (handle, naziv) VALUES ('udruga', 'Udruga') RETURNING id").first<number>("id"))!;
  await db().batch([ana, boris].map((k) => db().prepare("INSERT INTO clanstva (org_id, korisnik_id, uloga) VALUES (?, ?, 'admin')").bind(o, k)));
  assert.equal(st(await promijeniUlogu(await g(ana), o, ana, "read", db())), 200);
  assert.equal(st(await promijeniUlogu(await g(boris), o, boris, "write", db())), 400);
  assert.equal(st(await ukloniClana(await g(boris), o, boris, db())), 400);
  // Neaktivan Admin se ne broji: Ana opet Admin, pa Boris deaktiviran; Ana ostaje jedini aktivni.
  assert.equal(st(await promijeniUlogu(await g(boris), o, ana, "admin", db())), 200);
  await db().prepare("UPDATE korisnici SET aktivan = 0 WHERE id = ?").bind(boris).run();
  assert.equal(st(await ukloniClana(await g(ana), o, ana, db())), 400);
  assert.equal(st(await ukloniClana(await g(ana), o, boris, db())), 200);
  assert.equal(st(await promijeniUlogu(await g(ana), o, ana, "nesto", db())), 400);
});

test("stranica članova: članovi se vide bez e-maila, zahtjeve vidi samo Admin", async () => {
  await primi(boris, "read");
  await zatrazi(cvita, orgAna, "Molim pristup");
  const za = await ucitajClanove("ana-c", await g(ana), db());
  assert.ok(za);
  assert.equal(za!.upravlja, true);
  assert.deepEqual(za!.clanovi.map((c) => [c.ime, c.uloga, c.vlasnik]), [["Ana Čolić", "admin", true], ["Boris Horvat", "read", false]]);
  assert.deepEqual(za!.zahtjevi.map((z) => [z.ime, z.poruka]), [["Cvita K", "Molim pristup"]]);
  assert.ok(!JSON.stringify(za).includes("@primjer.test"));
  const zb = await ucitajClanove("ana-c", await g(boris), db());
  assert.equal(zb!.upravlja, false);
  assert.equal(zb!.zahtjevi.length, 0);
  assert.equal(await ucitajClanove("ana-c", await g(cvita), db()), null);
  assert.ok(await ucitajClanove("ana-c", await gSa(), db()));
  assert.equal(await ucitajClanove("nema", await g(ana), db()), null);
});

// ---- Rute (.astro): pravilo samo kroz knjižnicu, stranac 404, ne-Admin 403 ----

const SRC = join(import.meta.dirname, "..", "..");
test("rute S6: gledatelj iz sesije, bez vlastitog pravila; 404 i 403 iz knjižnice", () => {
  const procitaj = (r: string) => readFileSync(join(SRC, "pages", r), "utf8");
  for (const r of ["admin/o/[handle]/clanovi.astro", "admin/o/[handle].astro", "admin/zbirke/index.astro", "admin/zadaci/index.astro"]) {
    const s = procitaj(r);
    assert.ok(s.includes("ucitajGledatelja("), r);
    assert.ok(!/INSERT|UPDATE|DELETE|clanstva\s+(c|WHERE)/.test(s), r);
  }
  const c = procitaj("admin/o/[handle]/clanovi.astro");
  assert.ok(c.includes('if (!c) return new Response("Nema te organizacije", { status: 404 })'));
  assert.ok(c.includes("if (r.status === 403) return new Response(r.greska, { status: 403 })"));
  // Natrag samo na profil iste organizacije (bez otvorenog preusmjerenja).
  assert.ok(c.includes("natrag === `/admin/o/${handle}`"));
});
