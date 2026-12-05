// S9 (docs/organizacije/research/2026-12-05-revizija.md): e-mail drugog korisnika ne smije u HTML ni JSON.
// Zadatak i bilježnica nose `autor` (e-mail) iz SQL-a; član tuđe organizacije (Čita/Uređuje) ga ne dobiva,
// jer urednik zadatka serijalizira cijeli zadatak u `#podaci`. Superadmin i dalje vidi stupac „Autor”.
// Nad svim migracijama, bez mreže. Fixturei samo `primjer.test`.
import { test, beforeEach } from "node:test";
import assert from "node:assert/strict";
import { napraviD1 } from "../test/d1.ts";
import { env } from "../test/cloudflare-workers.ts";
import { naredbeOsobneOrg, osobnaOrgId } from "./osobna.ts";
import { ucitajGledatelja } from "./baza.ts";
import * as zadaci from "../zadaci/baza.ts";
import * as biljeznice from "../biljeznice.ts";

const SA = "sa@primjer.test";
const ANA = "ana@primjer.test";
const BORIS = "boris@primjer.test";
const db = () => env.DB as D1Database;
let ana = 0, boris = 0, orgAna = 0;

async function logoped(email: string, ime: string): Promise<number> {
  await db().batch([
    db().prepare("INSERT INTO korisnici (email, ime, uloga) VALUES (?, ?, 'logoped')").bind(email, ime),
    ...naredbeOsobneOrg(db(), email),
  ]);
  return (await db().prepare("SELECT id FROM korisnici WHERE email = ?").bind(email).first<number>("id"))!;
}
const g = (korisnikId: number) => ucitajGledatelja({ uloga: "logoped", korisnikId }, db());
const gSa = () => ucitajGledatelja({ uloga: "superadmin", korisnikId: null }, db());

beforeEach(async () => {
  env.DB = napraviD1();
  env.ADMIN_EMAILS = SA;
  ana = await logoped(ANA, "Ana Čolić");
  boris = await logoped(BORIS, "Boris Horvat");
  orgAna = (await osobnaOrgId(ANA, db()))!;
});

for (const uloga of ["read", "write"] as const) {
  test(`član ${uloga} tuđe organizacije ne dobiva e-mail autora zadatka ni bilježnice`, async () => {
    const { autorId, orgId } = await zadaci.autorIOrg(ANA);
    const t = await zadaci.stvori(autorId, orgId, "odabir", null, "Zadatak", "", { odnos: "rima", stavke: [] } as never);
    await biljeznice.nova(ANA, { naslov: "Bilježnica", podnaslov: "", slug: "", tema: "bozic" });
    await db().prepare("INSERT INTO clanstva (org_id, korisnik_id, uloga) VALUES (?, ?, ?)").bind(orgAna, boris, uloga).run();
    const gb = await g(boris);

    const z = await zadaci.zadatakZaGledatelja(t, gb);
    assert.ok(z);
    assert.equal(z.autor, "");
    assert.ok(!JSON.stringify(z).includes("@"), "nijedan e-mail u JSON-u zadatka");
    for (const r of await zadaci.popis(gb)) assert.equal(r.autor, "");
    const bs = await biljeznice.popis(gb);
    assert.equal(bs.length, 1);
    assert.ok(!JSON.stringify(bs).includes("@"), "nijedan e-mail u popisu bilježnica");

    // Ni sama autorica ga ne treba (stupac „Autor” je samo za superadmina); superadmin ga vidi.
    assert.equal((await zadaci.zadatak(t, await g(ana)))?.autor, "");
    assert.equal((await zadaci.zadatak(t, await gSa()))?.autor, ANA);
    assert.equal((await zadaci.popis(await gSa()))[0].autor, ANA);
    assert.equal((await biljeznice.popis(await gSa()))[0].autor, ANA);
  });
}
