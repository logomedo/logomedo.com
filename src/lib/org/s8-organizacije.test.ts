// S8 (docs/organizacije/): dodatne organizacije. Nova organizacija (stvaratelj Admin, handle u istom prostoru imena,
// ograničenje broja), javni profil dodatne (opt-in Admina, odluka 802), postavke i meko brisanje (samo Admin, samo
// prazna, uz potvrdu), trenutna organizacija za novi zadatak / bilježnicu / zbirku, i e2e: nova org, zbirka u njoj,
// drugi korisnik dobiva Write kroz zahtjev (S6). Nad svim migracijama, bez mreže. Fixturei samo `primjer.test`.
import { test, beforeEach } from "node:test";
import assert from "node:assert/strict";
import { napraviD1 } from "../test/d1.ts";
import { env } from "../test/cloudflare-workers.ts";
import { kolacici } from "../test/kolacici.ts";
import { naredbeOsobneOrg, osobnaOrgId } from "./osobna.ts";
import { ucitajGledatelja } from "./baza.ts";
import { napraviGledatelja } from "./pristup.ts";
import { spremiJavniProfil, traziLogopede, ucitajProfil } from "./profil.ts";
import { stvoriZbirku, ucitajZbirku, urediZbirku } from "./zbirke.ts";
import { mojeOrganizacije, odluci, zatraziPristup } from "./clanovi.ts";
import { ciljeviKopije, kopiraj } from "./kopije.ts";
import {
  brojDodatnih, DODATNIH_MAX, handleIzNaziva, KOLACIC_ORG, obrisiOrganizaciju, orgZaNovo, popisOrganizacija,
  postavkeOrganizacije, stvoriOrganizaciju, trenutnaOrganizacija, urediOrganizaciju,
} from "./organizacije.ts";
import * as zadaci from "../zadaci/baza.ts";
import * as biljeznice from "../biljeznice.ts";
import { POST as apiNoviZadatak } from "../../pages/admin/api/zadatak/index.ts";
import { POST as apiZadatak } from "../../pages/admin/api/zadatak/[id].ts";

const SA = "sa@primjer.test";
const ANA = "ana@primjer.test";
const BORIS = "boris@primjer.test";
const CVITA = "cvita@primjer.test";

const db = () => env.DB as D1Database;
let ana = 0, boris = 0, cvita = 0;
const D0 = new Date("2026-12-05T10:00:00Z");

async function logoped(email: string, ime: string): Promise<number> {
  await db().batch([
    db().prepare("INSERT INTO korisnici (email, ime, uloga) VALUES (?, ?, 'logoped')").bind(email, ime),
    ...naredbeOsobneOrg(db(), email),
  ]);
  return (await db().prepare("SELECT id FROM korisnici WHERE email = ?").bind(email).first<number>("id"))!;
}
const g = (korisnikId: number) => ucitajGledatelja({ uloga: "logoped", korisnikId }, db());
const gSa = () => ucitajGledatelja({ uloga: "superadmin", korisnikId: null }, db());
const st = (r: { ok: boolean; status?: number }) => (r.ok ? 200 : r.status);
const uloga = async (k: number, orgId: number) =>
  (await db().prepare("SELECT uloga FROM clanstva WHERE korisnik_id = ? AND org_id = ?").bind(k, orgId).first<string>("uloga")) ?? null;

async function novaOrg(k: number, naziv: string, handle = "") {
  const r = await stvoriOrganizaciju(await g(k), { naziv, handle, opis: "" }, db());
  assert.ok(r.ok, JSON.stringify(r));
  return r as { ok: true; id: number; handle: string };
}
const sesija = (email: string, korisnikId: number | null, u: "logoped" | "superadmin" = "logoped") =>
  ({ email, uloga: u, korisnikId, method: "passkey", expiresAt: "2099-01-01", createdAt: "2026-12-05" });
const nacrt = (org?: unknown) => ({ vrsta: "odabir", naslov: "Novi", sadrzaj: { odnos: "rima", stavke: [] }, ...(org === undefined ? {} : { org }) });
function apiNovi(email: string, korisnikId: number, tijelo: unknown, kol = kolacici()) {
  const request = new Request("https://logomedo.com/admin/api/zadatak", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(tijelo) });
  return apiNoviZadatak({ request, params: {}, locals: { admin: sesija(email, korisnikId) }, url: new URL(request.url), cookies: kol } as never);
}
const orgZadatka = (id: number) => db().prepare("SELECT org_id FROM zadaci WHERE id = ?").bind(id).first<number>("org_id");

beforeEach(async () => {
  env.DB = napraviD1();
  env.ADMIN_EMAILS = SA;
  ana = await logoped(ANA, "Ana Čolić");
  boris = await logoped(BORIS, "Boris Horvat");
  cvita = await logoped(CVITA, "Cvita K");
});

test("nova organizacija: stvaratelj Admin, handle iz naziva, isti prostor imena, ograničenje broja", async () => {
  const o = await novaOrg(ana, "Vrtić Sunce");
  assert.equal(o.handle, "vrtic-sunce");
  assert.equal(await uloga(ana, o.id), "admin");
  assert.equal(await db().prepare("SELECT autor_id FROM organizacije WHERE id = ?").bind(o.id).first<number>("autor_id"), ana);
  assert.equal(handleIzNaziva("  Škola  Đuro_x! "), "skola-duro-x");
  // Zauzet handle (i korisnikov), rezervirano, prekratak naziv, predug opis: 400.
  await spremiJavniProfil({ korisnikId: boris, orgId: (await osobnaOrgId(BORIS, db()))! }, { handle: "boris-h", javni: "", opis: "" }, db());
  for (const unos of [
    { naziv: "Bilo što", handle: "boris-h", opis: "" }, { naziv: "Bilo što", handle: "vrtic-sunce", opis: "" },
    { naziv: "Bilo što", handle: "admin", opis: "" }, { naziv: "Bilo što", handle: "k12", opis: "" },
    { naziv: "x", handle: "", opis: "" }, { naziv: "Dobar naziv", handle: "", opis: "o".repeat(281) },
    { naziv: "Uprava", handle: "", opis: "" },
  ]) assert.equal(st(await stvoriOrganizaciju(await g(ana), unos, db())), 400, JSON.stringify(unos));
  // Ograničenje: DODATNIH_MAX neobrisanih koje je stvorio; obrisana se ne broji; superadmin bez ograničenja.
  for (let i = 2; i <= DODATNIH_MAX; i++) await novaOrg(ana, `Tim ${i}`);
  assert.equal(await brojDodatnih(ana, db()), DODATNIH_MAX);
  const r = await stvoriOrganizaciju(await g(ana), { naziv: "Još jedna", handle: "", opis: "" }, db());
  assert.equal(st(r), 400);
  assert.match((r as { greska: string }).greska, /najviše 3/);
  assert.equal(st(await obrisiOrganizaciju(await g(ana), o.id, o.handle, D0, db())), 200);
  await novaOrg(ana, "Još jedna");
  // Bez retka `korisnici` (superadmin prije prvog spremanja): 400.
  assert.equal(st(await stvoriOrganizaciju(await gSa(), { naziv: "SA tim", handle: "", opis: "" }, db())), 400);
  const sa = napraviGledatelja({ uloga: "superadmin", korisnikId: cvita });
  for (let i = 0; i <= DODATNIH_MAX; i++) assert.ok((await stvoriOrganizaciju(sa, { naziv: `SA ${i}`, handle: "", opis: "" }, db())).ok);
});

test("popis mojih organizacija: osobna prva, uloga, članovi i zahtjevi samo Adminu", async () => {
  const o = await novaOrg(ana, "Tim A");
  await urediOrganizaciju(await g(ana), o.id, { naziv: "Tim A", handle: "", opis: "", javni: "1" }, db());
  assert.equal(st(await zatraziPristup(await g(boris), o.id, "", D0, db())), 200);
  const p = await popisOrganizacija(await g(ana), db());
  assert.deepEqual(p.map((x) => [x.ime, x.uloga, x.moja, x.clanova, x.zahtjeva]), [["Ana Čolić", "admin", true, 1, 0], ["Tim A", "admin", false, 1, 1]]);
  assert.deepEqual((await popisOrganizacija(await g(boris), db())).map((x) => x.moja), [true]);
});

test("javni profil dodatne organizacije: skriven dok ga Admin ne uključi; tada traženje, javne zbirke i zahtjev", async () => {
  const o = await novaOrg(ana, "Logopedi Sjever", "sjever");
  const z = await stvoriZbirku(await g(ana), o.id, { naziv: "Glas R", opis: "", vidljivost: "javno" }, db());
  assert.ok(z.ok);
  // Skriveno: stranac ne vidi profil ni javnu zbirku, ne nalazi je, zahtjev 404. Član (Ana) vidi.
  assert.equal(await ucitajProfil("sjever", await g(boris), db()), null);
  assert.equal(await ucitajZbirku("sjever", "glas-r", await g(boris), db()), null);
  assert.deepEqual(await traziLogopede("sjever", db()), []);
  assert.equal(st(await zatraziPristup(await g(boris), o.id, "", D0, db())), 404);
  assert.equal((await ucitajProfil("sjever", await g(ana), db()))?.zbirke.length, 1);
  // Admin uključi: vidljivo, nađe se po nazivu, zahtjev prolazi.
  assert.equal(st(await urediOrganizaciju(await g(ana), o.id, { naziv: "Logopedi Sjever", handle: "", opis: "Tim", javni: "on" }, db())), 200);
  const p = await ucitajProfil("sjever", await g(boris), db());
  assert.equal(p?.ime, "Logopedi Sjever");
  assert.equal(p?.zbirke.length, 1);
  assert.ok(await ucitajZbirku("sjever", "glas-r", await g(boris), db()));
  assert.deepEqual((await traziLogopede("sjever", db())).map((l) => l.handle), ["sjever"]);
  assert.equal(st(await zatraziPristup(await g(boris), o.id, "Bok", D0, db())), 200);
  // Isključi: opet 404 strancu (Cvita), Boris nije član pa ni on.
  await urediOrganizaciju(await g(ana), o.id, { naziv: "Logopedi Sjever", handle: "", opis: "", javni: "" }, db());
  assert.equal(await ucitajProfil("sjever", await g(cvita), db()), null);
  assert.equal(await ucitajZbirku("sjever", "glas-r", await g(cvita), db()), null);
});

test("postavke: samo Admin (član 403, stranac i osobna 404), promjena naziva i handlea", async () => {
  const o = await novaOrg(ana, "Tim B");
  const osobna = (await osobnaOrgId(ANA, db()))!;
  assert.equal(st(await postavkeOrganizacije(await g(boris), o.id, db())), 404);
  assert.equal(st(await postavkeOrganizacije(await g(ana), osobna, db())), 404);
  assert.equal(st(await postavkeOrganizacije(await g(ana), 9999, db())), 404);
  await urediOrganizaciju(await g(ana), o.id, { naziv: "Tim B", handle: "", opis: "", javni: "1" }, db());
  await zatraziPristup(await g(boris), o.id, "", D0, db());
  const zid = (await db().prepare("SELECT id FROM zahtjevi_clanstva WHERE korisnik_id = ?").bind(boris).first<number>("id"))!;
  assert.equal(st(await odluci(await g(ana), zid, "odobri", "write", D0, db())), 200);
  assert.equal(st(await postavkeOrganizacije(await g(boris), o.id, db())), 403);
  assert.equal(st(await urediOrganizaciju(await g(boris), o.id, { naziv: "Hak", handle: "", opis: "", javni: "" }, db())), 403);
  assert.equal(st(await obrisiOrganizaciju(await g(boris), o.id, o.handle, D0, db())), 403);
  const r = await urediOrganizaciju(await g(ana), o.id, { naziv: "Tim Bravo", handle: "Tim Bravo", opis: "  a  b ", javni: "1" }, db());
  assert.deepEqual(r, { ok: true, handle: "tim-bravo" });
  const p = await postavkeOrganizacije(await g(ana), o.id, db());
  assert.ok(p.ok);
  assert.deepEqual([p.naziv, p.handle, p.opis, p.javni], ["Tim Bravo", "tim-bravo", "a b", true]);
  // Superadmin smije (rbac odluka 2).
  assert.equal(st(await postavkeOrganizacije(await gSa(), o.id, db())), 200);
});

test("brisanje: samo prazna, uz upis imena; poslije je nema ni za članove, handle ostaje zauzet", async () => {
  const o = await novaOrg(ana, "Tim C");
  const z = await stvoriZbirku(await g(ana), o.id, { naziv: "Z", opis: "", vidljivost: "privatno" }, db());
  assert.equal(st(await obrisiOrganizaciju(await g(ana), o.id, "krivo", D0, db())), 400);
  assert.match((await obrisiOrganizaciju(await g(ana), o.id, o.handle, D0, db()) as { greska: string }).greska, /nije prazna/);
  // Zadatak i bilježnica isto blokiraju.
  const ga = await g(ana);
  const t = await zadaci.stvori(ana, o.id, "odabir", null, "T", "", { odnos: "rima", stavke: [] } as never);
  await db().prepare("UPDATE zbirke SET obrisan_at = datetime('now') WHERE id = ?").bind((z as { id: number }).id).run();
  assert.equal(st(await obrisiOrganizaciju(ga, o.id, o.handle, D0, db())), 400);
  await zadaci.obrisi(t, ga);
  const b = await biljeznice.nova(ANA, { naslov: "Bilj", podnaslov: "", slug: "", tema: "bozic" }, () => o.id);
  assert.equal(st(await obrisiOrganizaciju(ga, o.id, o.handle, D0, db())), 400);
  await db().prepare("DELETE FROM biljeznice WHERE id = ?").bind(b).run();
  assert.equal(st(await obrisiOrganizaciju(ga, o.id, ` ${o.handle.toUpperCase()} `, D0, db())), 200);
  // Nema je u mojim organizacijama, profil 404 i Adminu, nova zbirka u nju 404, handle zauzet.
  assert.deepEqual((await mojeOrganizacije(await g(ana), db())).map((x) => x.moja), [true]);
  assert.equal(await ucitajProfil(o.handle, await g(ana), db()), null);
  assert.equal(st(await stvoriZbirku(await g(ana), o.id, { naziv: "Z2", opis: "", vidljivost: "privatno" }, db())), 404);
  assert.equal(st(await stvoriOrganizaciju(await g(boris), { naziv: "Tim C", handle: "", opis: "" }, db())), 400);
  assert.equal(st(await obrisiOrganizaciju(await g(ana), o.id, o.handle, D0, db())), 404);
});

test("trenutna organizacija: kolačić samo ako uređujem, inače osobna; orgZaNovo: izabrana > kolačić > osobna", async () => {
  const o = await novaOrg(ana, "Tim D");
  const r = await novaOrg(boris, "Tim Borisa");
  await urediOrganizaciju(await g(boris), r.id, { naziv: "Tim Borisa", handle: "", opis: "", javni: "1" }, db());
  await zatraziPristup(await g(ana), r.id, "", D0, db());
  const zid = (await db().prepare("SELECT id FROM zahtjevi_clanstva WHERE korisnik_id = ?").bind(ana).first<number>("id"))!;
  await odluci(await g(boris), zid, "odobri", "read", D0, db());
  const ga = await g(ana);
  const ciljevi = await ciljeviKopije(ga, db());
  const osobna = (await osobnaOrgId(ANA, db()))!;
  assert.deepEqual(ciljevi.map((c) => c.id).sort(), [osobna, o.id].sort());
  assert.equal(trenutnaOrganizacija(ciljevi, String(o.id))?.id, o.id);
  assert.equal(trenutnaOrganizacija(ciljevi, String(r.id))?.id, osobna, "Read nije cilj");
  assert.equal(trenutnaOrganizacija(ciljevi, "abc")?.id, osobna);
  assert.equal(trenutnaOrganizacija([], "1"), null);
  assert.equal(orgZaNovo(ga, null, String(o.id), osobna), o.id);
  assert.equal(orgZaNovo(ga, "", String(r.id), osobna), osobna);
  assert.equal(orgZaNovo(ga, String(r.id), String(o.id), osobna), r.id, "izabrana prolazi, odbija je ruta/upis");
  assert.equal(orgZaNovo(ga, undefined, undefined, osobna), osobna);
});

test("ruta novog zadatka: izabrana org, trenutna iz kolačića, Read 403, tuđa 404; izbor se pamti", async () => {
  const o = await novaOrg(ana, "Tim E");
  const r = await novaOrg(boris, "Tim F");
  const osobna = (await osobnaOrgId(ANA, db()))!;
  // Bez izbora i kolačića: osobna (kao prije).
  let res = await apiNovi(ANA, ana, nacrt());
  assert.equal(await orgZadatka(((await res.json()) as { id: number }).id), osobna);
  // Izabrana: u njoj, i postaje trenutna.
  const kol = kolacici();
  res = await apiNovi(ANA, ana, nacrt(o.id), kol);
  assert.equal(res.status, 200);
  assert.equal(await orgZadatka(((await res.json()) as { id: number }).id), o.id);
  assert.equal(kol.m.get(KOLACIC_ORG), String(o.id));
  // Bez izbora, kolačić: trenutna.
  res = await apiNovi(ANA, ana, nacrt(null), kolacici({ [KOLACIC_ORG]: String(o.id) }));
  assert.equal(await orgZadatka(((await res.json()) as { id: number }).id), o.id);
  // Kolačić tuđe organizacije se ignorira (osobna); izabrana tuđa 404; Read 403.
  res = await apiNovi(ANA, ana, nacrt(), kolacici({ [KOLACIC_ORG]: String(r.id) }));
  assert.equal(await orgZadatka(((await res.json()) as { id: number }).id), osobna);
  assert.equal((await apiNovi(ANA, ana, nacrt(r.id))).status, 404);
  await db().prepare("INSERT INTO clanstva (org_id, korisnik_id, uloga) VALUES (?, ?, 'read')").bind(r.id, ana).run();
  assert.equal((await apiNovi(ANA, ana, nacrt(r.id))).status, 403);
  assert.equal(await db().prepare("SELECT COUNT(*) AS n FROM zadaci WHERE org_id = ?").bind(r.id).first<number>("n"), 0);
});

test("e2e: nova org, zbirka u njoj, drugi korisnik dobiva Write kroz zahtjev, sprema i stvara u njoj", async () => {
  // Ana napravi organizaciju i zbirku u njoj (privatnu), sa zadatkom.
  const o = await novaOrg(ana, "Centar Ana", "centar-ana");
  const kol = kolacici();
  const t = ((await (await apiNovi(ANA, ana, nacrt(o.id), kol)).json()) as { id: number }).id;
  const z = await stvoriZbirku(await g(ana), o.id, { naziv: "Vježbe S", opis: "", vidljivost: "privatno" }, db());
  assert.ok(z.ok);
  assert.ok(await ucitajZbirku("centar-ana", "vjezbe-s", await g(ana), db()));
  // Boris: skriven profil → 404; Ana uključi javni profil → Boris zatraži.
  assert.equal(st(await zatraziPristup(await g(boris), o.id, "", D0, db())), 404);
  await urediOrganizaciju(await g(ana), o.id, { naziv: "Centar Ana", handle: "", opis: "", javni: "1" }, db());
  assert.equal(await ucitajZbirku("centar-ana", "vjezbe-s", await g(boris), db()), null, "privatna zbirka ne prije članstva");
  assert.equal(st(await zatraziPristup(await g(boris), o.id, "Molim", D0, db())), 200);
  const zid = (await db().prepare("SELECT id FROM zahtjevi_clanstva WHERE korisnik_id = ? AND org_id = ?").bind(boris, o.id).first<number>("id"))!;
  assert.equal(st(await odluci(await g(ana), zid, "odobri", "write", D0, db())), 200);
  // Boris: vidi privatnu zbirku, sprema Anin zadatak, uređuje zbirku, stvara zadatak i zbirku u organizaciji.
  const gb = await g(boris);
  assert.ok(await ucitajZbirku("centar-ana", "vjezbe-s", gb, db()));
  const spremi = await apiZadatak({
    request: new Request(`https://logomedo.com/admin/api/zadatak/${t}`, { method: "POST", headers: { "content-type": "application/json" },
      body: JSON.stringify({ naslov: "Borisova izmjena", uputa: "", podrucje_id: null, stil: "", sadrzaj: { odnos: "rima", stavke: [] } }) }),
    params: { id: String(t) }, locals: { admin: sesija(BORIS, boris) }, url: new URL(`https://logomedo.com/admin/api/zadatak/${t}`), cookies: kolacici(),
  } as never);
  assert.equal(spremi.status, 200);
  assert.equal(st(await urediZbirku((z as { id: number }).id, gb, { naziv: "Vježbe S i Š", opis: "", vidljivost: "privatno" }, db())), 200);
  assert.ok((await ciljeviKopije(gb, db())).some((c) => c.id === o.id));
  const nov = ((await (await apiNovi(BORIS, boris, nacrt(o.id))).json()) as { id: number }).id;
  assert.equal(await orgZadatka(nov), o.id);
  assert.equal(await db().prepare("SELECT autor_id FROM zadaci WHERE id = ?").bind(nov).first<number>("autor_id"), boris);
  assert.ok((await stvoriZbirku(gb, o.id, { naziv: "Borisova", opis: "", vidljivost: "privatno" }, db())).ok);
  // Kopija u novu organizaciju (S7 cilj) radi.
  const k = await kopiraj(gb, "zadatak", t, o.id, D0, db());
  assert.ok(k.ok);
  // Boris ne upravlja organizacijom; Cvita (nije član) ne vidi ništa.
  assert.equal(st(await postavkeOrganizacije(gb, o.id, db())), 403);
  assert.equal(await ucitajZbirku("centar-ana", "vjezbe-s", await g(cvita), db()), null);
  assert.equal(await zadaci.zadatak(t, await g(cvita)), null);
});
