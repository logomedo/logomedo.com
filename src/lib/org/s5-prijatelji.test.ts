// S5 (docs/organizacije/): prijateljstva. Tok (zahtjev, prihvati, odbij, povuci, ukloni), jedan redak po paru,
// dvostruki i unakrsni zahtjev, rok nakon odbijanja (odluka 7/501), tko smije poslati zahtjev, vidljivost
// „prijatelji” (osobna = prijatelji vlasnika, dodatna = prijatelji Admina; odluka 503) i da uklanjanje odmah gasi
// pristup. Nad svim migracijama, bez mreže. Fixturei samo `primjer.test`.
import { test, beforeEach } from "node:test";
import assert from "node:assert/strict";
import { napraviD1 } from "../test/d1.ts";
import { env } from "../test/cloudflare-workers.ts";
import { naredbeOsobneOrg, osobnaOrgId } from "./osobna.ts";
import { ucitajGledatelja } from "./baza.ts";
import type { Gledatelj, Vidljivost } from "./pristup.ts";
import { spremiJavniProfil, ucitajProfil } from "./profil.ts";
import { stvoriZbirku, ucitajZbirku } from "./zbirke.ts";
import {
  brojDolaznih, mojiPrijatelji, ODBIJENO_DANA, odgovori, posaljiZahtjev, povuci, stanjePrijateljstva, ukloni, vlasnikProfila,
} from "./prijatelji.ts";

const SA = "sa@primjer.test";
const ANA = "ana@primjer.test";
const BORIS = "boris@primjer.test";
const CVITA = "cvita@primjer.test";
const DORA = "dora@primjer.test";

const db = () => env.DB as D1Database;
let ana = 0, boris = 0, cvita = 0, dora = 0;

async function logoped(email: string, ime: string): Promise<number> {
  await db().batch([
    db().prepare("INSERT INTO korisnici (email, ime, uloga) VALUES (?, ?, 'logoped')").bind(email, ime),
    ...naredbeOsobneOrg(db(), email),
  ]);
  return (await db().prepare("SELECT id FROM korisnici WHERE email = ?").bind(email).first<number>("id"))!;
}
const g = (korisnikId: number) => ucitajGledatelja({ uloga: "logoped", korisnikId }, db());
const orgOd = async (email: string) => (await osobnaOrgId(email, db()))!;
const redaka = async () => (await db().prepare("SELECT COUNT(*) AS n FROM prijateljstva").first<number>("n"))!;
const D0 = new Date("2026-12-05T10:00:00Z");
const nakon = (dana: number) => new Date(D0.getTime() + dana * 86_400_000);
const posalji = async (od: number, za: number, sada = D0) => posaljiZahtjev(await g(od), za, sada, db());
const ok = (r: { ok: boolean; status?: number }) => (r.ok ? 200 : r.status);

async function zbirka(email: string, korisnikId: number, naziv: string, vidljivost: Vidljivost, orgId?: number) {
  const r = await stvoriZbirku(await g(korisnikId), orgId ?? await orgOd(email), { naziv, opis: "", vidljivost }, db());
  assert.ok(r.ok, JSON.stringify(r));
  return r as { ok: true; id: number; adresa: string; orgHandle: string };
}
const vidi = async (korisnikId: number, z: { orgHandle: string; adresa: string }) =>
  (await ucitajZbirku(z.orgHandle, z.adresa, await g(korisnikId), db())) != null;

beforeEach(async () => {
  env.DB = napraviD1();
  env.ADMIN_EMAILS = SA;
  ana = await logoped(ANA, "Ana Čolić");
  boris = await logoped(BORIS, "Boris Horvat");
  cvita = await logoped(CVITA, "Cvita K");
  dora = await logoped(DORA, "Dora M");
  // Ana ima javan profil; ostali skriven.
  await spremiJavniProfil({ korisnikId: ana, orgId: await orgOd(ANA) }, { handle: "ana-c", javni: "1", opis: "" }, db());
});

test("zahtjev → prihvati: jedan redak, stanje s obje strane, broj dolaznih", async () => {
  assert.equal(ok(await posalji(boris, ana)), 200);
  assert.deepEqual((await stanjePrijateljstva(boris, ana, db())).vrsta, "poslan");
  const dolazni = await stanjePrijateljstva(ana, boris, db());
  assert.equal(dolazni.vrsta, "dolazni");
  assert.equal(await brojDolaznih(ana, db()), 1);
  assert.equal(await brojDolaznih(boris, db()), 0);
  // Samo primatelj odgovara.
  assert.equal(ok(await odgovori(boris, (dolazni as { id: number }).id, "prihvati", D0, db())), 404);
  assert.equal(ok(await odgovori(cvita, (dolazni as { id: number }).id, "prihvati", D0, db())), 404);
  assert.equal(ok(await odgovori(ana, (dolazni as { id: number }).id, "prihvati", D0, db())), 200);
  assert.equal((await stanjePrijateljstva(boris, ana, db())).vrsta, "prijatelji");
  assert.equal((await stanjePrijateljstva(ana, boris, db())).vrsta, "prijatelji");
  assert.equal(await brojDolaznih(ana, db()), 0);
  assert.equal(await redaka(), 1);
  // Već prijatelji: novi zahtjev ne radi ništa.
  assert.deepEqual(await posalji(ana, boris), { ok: true, stanje: "prijatelji" });
  assert.equal(await redaka(), 1);
});

test("dvostruki zahtjev ne stvara drugi redak; unakrsni = prihvaćeno, i kad je profil pošiljatelja skriven", async () => {
  assert.equal(ok(await posalji(boris, ana)), 200);
  assert.deepEqual(await posalji(boris, ana), { ok: true, stanje: "poslan" });
  assert.equal(await redaka(), 1);
  // Boris ima skriven profil, ali on se javio prvi: Anin „zahtjev” je prihvaćanje.
  assert.deepEqual(await posalji(ana, boris), { ok: true, stanje: "prijatelji" });
  assert.equal(await redaka(), 1);
  assert.equal((await stanjePrijateljstva(boris, ana, db())).vrsta, "prijatelji");
});

test("zahtjev samo uz javan profil ili zajedničku organizaciju; sebi 400; nepostojeći 404", async () => {
  // Cvita ima skriven profil i nema zajedničke organizacije s Borisom.
  assert.equal(ok(await posalji(boris, cvita)), 404);
  assert.equal(ok(await posalji(boris, boris)), 400);
  assert.equal(ok(await posalji(boris, 99999)), 404);
  // Član Dorine osobne organizacije vidi njen profil, pa smije.
  await db().prepare("INSERT INTO clanstva (org_id, korisnik_id, uloga) VALUES (?, ?, 'read')").bind(await orgOd(DORA), cvita).run();
  assert.equal(ok(await posalji(cvita, dora)), 200);
  // Zajednička treća organizacija (S8 oblik): Boris i Cvita.
  await db().prepare("INSERT INTO organizacije (handle, naziv) VALUES ('zajednicka', 'Zajednička')").run();
  const o = (await db().prepare("SELECT id FROM organizacije WHERE handle = 'zajednicka'").first<number>("id"))!;
  await db().batch([
    db().prepare("INSERT INTO clanstva (org_id, korisnik_id, uloga) VALUES (?, ?, 'admin')").bind(o, boris),
    db().prepare("INSERT INTO clanstva (org_id, korisnik_id, uloga) VALUES (?, ?, 'read')").bind(o, cvita),
  ]);
  assert.equal(ok(await posalji(boris, cvita)), 200);
  // Superadmin nema prednost: skriven profil ostaje skriven (odluka 502).
  await db().batch([
    db().prepare("INSERT INTO korisnici (email, ime, uloga) VALUES (?, 'Sa', 'logoped')").bind(SA),
    ...naredbeOsobneOrg(db(), SA),
  ]);
  const sa = (await db().prepare("SELECT id FROM korisnici WHERE email = ?").bind(SA).first<number>("id"))!;
  const gSa = await ucitajGledatelja({ uloga: "superadmin", korisnikId: sa }, db());
  assert.equal(ok(await posaljiZahtjev(gSa, dora, D0, db())), 404);
  assert.equal(ok(await posaljiZahtjev(gSa, ana, D0, db())), 200);
});

test("deaktiviran korisnik ne prima zahtjeve i ne pojavljuje se na popisima", async () => {
  assert.equal(ok(await posalji(boris, ana)), 200);
  await db().prepare("UPDATE korisnici SET aktivan = 0 WHERE id = ?").bind(boris).run();
  assert.equal((await mojiPrijatelji(ana, db())).dolazni.length, 0);
  assert.equal(await brojDolaznih(ana, db()), 0);
  await db().prepare("UPDATE korisnici SET aktivan = 0 WHERE id = ?").bind(ana).run();
  await db().prepare("UPDATE korisnici SET aktivan = 1 WHERE id = ?").bind(boris).run();
  await povuci(boris, (await stanjePrijateljstva(boris, ana, db()) as { id: number }).id, db());
  assert.equal(ok(await posalji(boris, ana)), 404);
});

test("odbijeni zahtjev isti pošiljatelj ponavlja tek nakon roka; onaj koji je odbio smije odmah", async () => {
  await posalji(boris, ana);
  const id = (await stanjePrijateljstva(ana, boris, db()) as { id: number }).id;
  assert.deepEqual(await odgovori(ana, id, "odbij", D0, db()), { ok: true, stanje: "nista" });
  // Ana (odbila) ne vidi ništa; Boris vidi „odbijen” s datumom.
  assert.equal((await stanjePrijateljstva(ana, boris, db())).vrsta, "nista");
  const s = await stanjePrijateljstva(boris, ana, db());
  assert.equal(s.vrsta, "odbijen");
  assert.equal((s as { ponovoOd: string }).ponovoOd, "2027-01-04 10:00:00");
  assert.equal(ok(await posalji(boris, ana, nakon(1))), 429);
  assert.equal(ok(await posalji(boris, ana, nakon(ODBIJENO_DANA - 0.01))), 429);
  // Odbijeni se ne povlači (inače bi povlačenje zaobišlo rok).
  assert.equal(ok(await povuci(boris, id, db())), 404);
  assert.equal(ok(await posalji(boris, ana, nakon(ODBIJENO_DANA))), 200);
  assert.equal((await stanjePrijateljstva(ana, boris, db())).vrsta, "dolazni");
  assert.equal(await redaka(), 1);
  // Ponovo odbijen, a onda Ana sama pošalje Borisu: smije odmah (ona je odbila), redak se okreće.
  await odgovori(ana, id, "odbij", nakon(ODBIJENO_DANA), db());
  await db().prepare("INSERT INTO clanstva (org_id, korisnik_id, uloga) VALUES (?, ?, 'read')").bind(await orgOd(BORIS), ana).run();
  assert.equal(ok(await posalji(ana, boris, nakon(ODBIJENO_DANA))), 200);
  assert.equal((await stanjePrijateljstva(boris, ana, db())).vrsta, "dolazni");
  assert.equal(await redaka(), 1);
});

test("povuci samo pošiljatelj dok nije odgovoreno; ukloni bilo koja strana, samo prihvaćeno", async () => {
  await posalji(boris, ana);
  const id = (await stanjePrijateljstva(boris, ana, db()) as { id: number }).id;
  assert.equal(ok(await ukloni(boris, id, db())), 404);
  assert.equal(ok(await povuci(ana, id, db())), 404);
  assert.equal(ok(await povuci(boris, id, db())), 200);
  assert.equal(await redaka(), 0);
  await posalji(boris, ana);
  const id2 = (await stanjePrijateljstva(ana, boris, db()) as { id: number }).id;
  await odgovori(ana, id2, "prihvati", D0, db());
  assert.equal(ok(await povuci(boris, id2, db())), 404);
  assert.equal(ok(await ukloni(cvita, id2, db())), 404);
  assert.equal(ok(await ukloni(ana, id2, db())), 200);
  assert.equal(await redaka(), 0);
  // Nakon uklanjanja novi zahtjev ide odmah (nije odbijanje).
  assert.equal(ok(await posalji(boris, ana)), 200);
});

test("popis prijatelja: dolazni, poslani, prijatelji, bez e-maila", async () => {
  await db().prepare("UPDATE korisnici SET javni_profil = 1 WHERE id IN (?, ?)").bind(cvita, dora).run();
  await db().prepare("UPDATE organizacije SET handle = 'cvita' WHERE id = ?").bind(await orgOd(CVITA)).run();
  await db().prepare("UPDATE organizacije SET handle = 'dora' WHERE id = ?").bind(await orgOd(DORA)).run();
  await posalji(boris, ana);                 // Ana: dolazni
  await posalji(ana, cvita);                 // Ana: poslani
  await posalji(ana, dora);
  await odgovori(dora, (await stanjePrijateljstva(dora, ana, db()) as { id: number }).id, "prihvati", D0, db());
  const p = await mojiPrijatelji(ana, db());
  assert.deepEqual(p.dolazni.map((o) => o.ime), ["Boris Horvat"]);
  assert.deepEqual(p.poslani.map((o) => o.handle), ["cvita"]);
  assert.deepEqual(p.prijatelji.map((o) => [o.ime, o.handle]), [["Dora M", "dora"]]);
  assert.ok(!JSON.stringify(p).includes("@primjer.test"));
  assert.equal(p.dolazni[0].privremeni, true);
  assert.equal(await vlasnikProfila("ana-c", db()), ana);
  assert.equal(await vlasnikProfila("zajednicka", db()), null);
});

test("zbirka „prijatelji” vidljiva tek nakon prihvaćanja i nestaje odmah nakon uklanjanja", async () => {
  const z = await zbirka(ANA, ana, "Za prijatelje", "prijatelji");
  assert.equal(await vidi(boris, z), false);
  await posalji(boris, ana);
  assert.equal(await vidi(boris, z), false);                // zahtjev još nije prijateljstvo
  const id = (await stanjePrijateljstva(ana, boris, db()) as { id: number }).id;
  await odgovori(ana, id, "prihvati", D0, db());
  assert.equal(await vidi(boris, z), true);
  assert.equal(await vidi(ana, z), true);
  // Profil (skriven ili javan) prijatelj vidi sa zbirkom.
  const profil = await ucitajProfil("ana-c", await g(boris), db());
  assert.deepEqual(profil?.zbirke.map((x) => x.naziv), ["Za prijatelje"]);
  // Privatna i dalje nije vidljiva prijatelju.
  const priv = await zbirka(ANA, ana, "Privatna", "privatno");
  assert.equal(await vidi(boris, priv), false);
  // Bez predmemorije (odluka 13): uklanjanje gasi pristup u istom trenu.
  await ukloni(boris, id, db());
  assert.equal(await vidi(boris, z), false);
  // Odbijeni zahtjev ne otvara ništa.
  await posalji(boris, ana);
  await odgovori(ana, (await stanjePrijateljstva(ana, boris, db()) as { id: number }).id, "odbij", D0, db());
  assert.equal(await vidi(boris, z), false);
});

test("osobna organizacija: prijatelj drugog Admina ne vidi „prijatelji”; dodatna: prijatelj bilo kojeg Admina (odluka 503)", async () => {
  // Cvita je Admin u Aninoj osobnoj organizaciji (S6 oblik), Boris je Cvitin prijatelj.
  await db().prepare("INSERT INTO clanstva (org_id, korisnik_id, uloga) VALUES (?, ?, 'admin')").bind(await orgOd(ANA), cvita).run();
  await db().prepare("INSERT INTO prijateljstva (od_id, za_id, status) VALUES (?, ?, 'prihvaceno')").bind(boris, cvita).run();
  const osobna = await zbirka(ANA, ana, "Osobna prijatelji", "prijatelji");
  assert.equal(await vidi(boris, osobna), false);
  // Dodatna organizacija s Cvitom kao Adminom: Boris vidi njenu zbirku „prijatelji”.
  await db().prepare("INSERT INTO organizacije (handle, naziv) VALUES ('udruga', 'Udruga')").run();
  const o = (await db().prepare("SELECT id FROM organizacije WHERE handle = 'udruga'").first<number>("id"))!;
  await db().prepare("INSERT INTO clanstva (org_id, korisnik_id, uloga) VALUES (?, ?, 'admin')").bind(o, cvita).run();
  const dodatna = await zbirka(CVITA, cvita, "Udruga prijatelji", "prijatelji", o);
  assert.equal(await vidi(boris, dodatna), true);
  // Cvita kao Write (ne Admin) dodatne organizacije: Boris više ne vidi.
  await db().prepare("UPDATE clanstva SET uloga = 'write' WHERE org_id = ? AND korisnik_id = ?").bind(o, cvita).run();
  await db().prepare("INSERT INTO clanstva (org_id, korisnik_id, uloga) VALUES (?, ?, 'admin')").bind(o, dora).run();
  assert.equal(await vidi(boris, dodatna), false);
  // Gledatelj: osobna organizacija vlasnika-prijatelja je „prijateljska”, Anina nije.
  const gB: Gledatelj = await g(boris);
  assert.ok(gB.prijateljskeOrg.has(await orgOd(CVITA)));
  assert.ok(!gB.prijateljskeOrg.has(await orgOd(ANA)));
});
