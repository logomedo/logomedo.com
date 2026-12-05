// S3 (docs/organizacije/): handle, javni profil (opt-in), stranica /admin/o/<handle> i traženje logopeda.
// Nad svim migracijama, bez mreže. Fixturei samo `primjer.test`.
import { test, beforeEach } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { napraviD1 } from "../test/d1.ts";
import { env } from "../test/cloudflare-workers.ts";
import { naredbeOsobneOrg, osobnaOrgId } from "./osobna.ts";
import { ucitajGledatelja } from "./baza.ts";
import type { Gledatelj } from "./pristup.ts";
import { OPIS_MAX, TRAZI_MAX, mojProfil, provjeriSlobodan, spremiJavniProfil, traziLogopede, ucitajProfil } from "./profil.ts";
import * as zadaci from "../zadaci/baza.ts";
import { GET as apiHandle } from "../../pages/admin/api/handle.ts";

const SA = "sa@primjer.test";
const ANA = "ana@primjer.test";
const BORIS = "boris@primjer.test";

const db = () => env.DB as D1Database;
let ana = 0, boris = 0;
let gAna: Gledatelj, gBoris: Gledatelj, gSa: Gledatelj;

async function logoped(email: string, ime: string | null = null): Promise<number> {
  await db().batch([
    db().prepare("INSERT INTO korisnici (email, ime, uloga) VALUES (?, ?, 'logoped')").bind(email, ime),
    ...naredbeOsobneOrg(db(), email),
  ]);
  return (await db().prepare("SELECT id FROM korisnici WHERE email = ?").bind(email).first<number>("id"))!;
}
const kor = async (id: number, email: string) => ({ korisnikId: id, orgId: (await osobnaOrgId(email, db()))! });
const ukljuci = async (id: number, email: string, handle: string, opis = "") => {
  const r = await spremiJavniProfil(await kor(id, email), { handle, javni: "1", opis }, db());
  assert.deepEqual(r, { ok: true });
};

beforeEach(async () => {
  env.DB = napraviD1();
  env.ADMIN_EMAILS = SA;
  ana = await logoped(ANA, "Ana Čolić");
  boris = await logoped(BORIS, "Boris Horvat");
  gAna = await ucitajGledatelja({ uloga: "logoped", korisnikId: ana }, db());
  gBoris = await ucitajGledatelja({ uloga: "logoped", korisnikId: boris }, db());
  gSa = await ucitajGledatelja({ uloga: "superadmin", korisnikId: await zadaci.korisnikId(SA) }, db());
});

// ---- Handle: oblik, rezervirana imena, zauzetost (jedan prostor s organizacijama) ----

test("handle: normalizira se, rezervirana imena i privremeni k<id> nisu dostupni", async () => {
  const org = await osobnaOrgId(ANA, db());
  assert.deepEqual(await provjeriSlobodan("  Ana Čolić ", org, db()), { handle: "ana-colic", greska: null });
  for (const h of ["ja", "o"]) assert.ok((await provjeriSlobodan(h, org, db())).greska, h);
  for (const h of ["admin", "zbirke", "prijatelji", "logomedo", "k123"]) {
    assert.equal((await provjeriSlobodan(h, org, db())).greska, "To ime nije dostupno.", h);
  }
  assert.match((await provjeriSlobodan("ab", org, db())).greska!, /od 3 do 30/);
  assert.match((await provjeriSlobodan("-ana", org, db())).greska!, /mala slova/);
});

test("handle: tuđi (korisnik ili organizacija) je zauzet, vlastiti nije", async () => {
  await ukljuci(boris, BORIS, "boris-h");
  await db().prepare("INSERT INTO organizacije (handle, naziv) VALUES ('vrtic-sunce', 'Vrtić Sunce')").run();
  const anaOrg = await osobnaOrgId(ANA, db());
  assert.equal((await provjeriSlobodan("boris-h", anaOrg, db())).greska, "To ime je zauzeto.");
  assert.equal((await provjeriSlobodan("Vrtic-Sunce", anaOrg, db())).greska, "To ime je zauzeto.");
  const r = await spremiJavniProfil(await kor(ana, ANA), { handle: "vrtic-sunce", javni: "1", opis: "" }, db());
  assert.deepEqual(r, { ok: false, greska: "To ime je zauzeto." });
  // Boris ponovno sprema svoje ime: nije „zauzeto”.
  assert.equal((await provjeriSlobodan("boris-h", await osobnaOrgId(BORIS, db()), db())).greska, null);
  await ukljuci(boris, BORIS, "boris-h", "novi opis");
});

test("spremanje: javni profil traži izabrano ime, opis najviše 280, prazno ime ne mijenja handle", async () => {
  const k = await kor(ana, ANA);
  assert.deepEqual(await spremiJavniProfil(k, { handle: "", javni: "1", opis: "" }, db()),
    { ok: false, greska: "Za javni profil prvo izaberi ime profila." });
  assert.match((await spremiJavniProfil(k, { handle: "ana-c", javni: null, opis: "x".repeat(OPIS_MAX + 1) }, db()) as { greska: string }).greska, /280/);
  assert.deepEqual(await spremiJavniProfil(k, { handle: "ana-c", javni: null, opis: "  Logopedinja,\n  Zagreb " }, db()), { ok: true });
  assert.deepEqual(await mojProfil(ana, db()), { orgId: k.orgId, handle: "ana-c", izabran: true, javni: false, opis: "Logopedinja, Zagreb" });
  assert.deepEqual(await spremiJavniProfil(k, { handle: "", javni: "1", opis: "" }, db()), { ok: true });
  assert.equal((await mojProfil(ana, db()))?.handle, "ana-c");
  assert.equal((await mojProfil(ana, db()))?.javni, true);
  // Tuđa organizacija u zahtjevu se ne mijenja.
  assert.equal((await spremiJavniProfil({ korisnikId: ana, orgId: (await osobnaOrgId(BORIS, db()))! }, { handle: "x-y", javni: null, opis: "" }, db())).ok, false);
});

// ---- Stranica profila: opt-in, 404, e-mail se ne vidi ----

test("profil bez opt-ina: 404 drugima, vidi ga vlasnik i superadmin; s opt-inom ga vidi drugi logoped", async () => {
  await spremiJavniProfil(await kor(ana, ANA), { handle: "ana-c", javni: null, opis: "Opis" }, db());
  assert.equal(await ucitajProfil("ana-c", gBoris, db()), null);
  const svoj = await ucitajProfil("ana-c", gAna, db());
  assert.equal(svoj?.moj, true);
  assert.equal(svoj?.javni, false);
  assert.equal((await ucitajProfil("ana-c", gSa, db()))?.moj, false);
  await ukljuci(ana, ANA, "ana-c", "Opis");
  const p = await ucitajProfil("ANA-C", gBoris, db());
  assert.deepEqual({ ime: p?.ime, handle: p?.handle, opis: p?.opis, moj: p?.moj, zbirke: p?.zbirke },
    { ime: "Ana Čolić", handle: "ana-c", opis: "Opis", moj: false, zbirke: [] });
  assert.ok(!JSON.stringify(p).includes("@primjer.test"), "e-mail se ne vraća");
  // Isključen = opet 404.
  await spremiJavniProfil(await kor(ana, ANA), { handle: "ana-c", javni: null, opis: "" }, db());
  assert.equal(await ucitajProfil("ana-c", gBoris, db()), null);
});

test("profil: nepostojeći, privremeni handle i deaktiviran vlasnik = 404 drugima", async () => {
  assert.equal(await ucitajProfil("nema-ga", gBoris, db()), null);
  const privremeni = (await mojProfil(ana, db()))!.handle;
  assert.match(privremeni, /^k\d+$/);
  assert.equal(await ucitajProfil(privremeni, gBoris, db()), null);
  assert.equal((await ucitajProfil(privremeni, gAna, db()))?.moj, true);
  await ukljuci(ana, ANA, "ana-c");
  await db().prepare("UPDATE korisnici SET aktivan = 0 WHERE id = ?").bind(ana).run();
  assert.equal(await ucitajProfil("ana-c", gBoris, db()), null);
  assert.ok(await ucitajProfil("ana-c", gSa, db()));
});

test("profil: zbirke samo one koje gledatelj smije vidjeti", async () => {
  await ukljuci(ana, ANA, "ana-c");
  const org = (await osobnaOrgId(ANA, db()))!;
  const zbirka = (h: string, v: string, obrisan: string | null = null) => db().prepare(
    "INSERT INTO zbirke (org_id, handle, naziv, vidljivost, autor_id, obrisan_at) VALUES (?, ?, ?, ?, ?, ?)",
  ).bind(org, h, h.toUpperCase(), v, ana, obrisan).run();
  await zbirka("privatna", "privatno");
  await zbirka("prijateljska", "prijatelji");
  await zbirka("javna", "javno");
  await zbirka("obrisana", "javno", "2026-12-01");
  const imena = async (g: Gledatelj) => (await ucitajProfil("ana-c", g, db()))!.zbirke.map((z) => z.handle).sort();
  assert.deepEqual(await imena(gBoris), ["javna"]);
  assert.deepEqual(await imena(gAna), ["javna", "prijateljska", "privatna"]);
  assert.deepEqual(await imena(gSa), ["javna", "prijateljska", "privatna"]);
});

// ---- Traženje ----

test("traženje: samo javni profili, po imenu bez dijakritika ili handleu, najviše 20, barem 2 znaka", async () => {
  await spremiJavniProfil(await kor(boris, BORIS), { handle: "boris-h", javni: null, opis: "" }, db()); // ime, ali skriven
  await ukljuci(ana, ANA, "ana-c", "Zagreb");
  assert.deepEqual(await traziLogopede("colic", db()), [{ handle: "ana-c", ime: "Ana Čolić", opis: "Zagreb" }]);
  assert.deepEqual((await traziLogopede("@ANA-C", db())).map((l) => l.handle), ["ana-c"]);
  assert.deepEqual(await traziLogopede("boris", db()), []);
  assert.deepEqual(await traziLogopede("a", db()), []);
  for (let i = 0; i < TRAZI_MAX + 5; i++) {
    const e = `l${i}@primjer.test`;
    const id = await logoped(e, `Logoped ${i}`);
    await ukljuci(id, e, `logoped-${i}`);
  }
  assert.equal((await traziLogopede("logoped", db())).length, TRAZI_MAX);
  // Deaktivirani se ne nalazi.
  await db().prepare("UPDATE korisnici SET aktivan = 0 WHERE id = ?").bind(ana).run();
  assert.deepEqual(await traziLogopede("colic", db()), []);
});

// ---- Rute ----

test("GET /admin/api/handle: oblik i zauzetost, vlastito ime slobodno", async () => {
  await ukljuci(boris, BORIS, "boris-h");
  const pitaj = async (email: string, h: string) => (await apiHandle({
    url: new URL(`https://primjer.test/admin/api/handle?h=${encodeURIComponent(h)}`),
    locals: { admin: { email, uloga: "logoped", korisnikId: null } },
  } as never)).json();
  assert.deepEqual(await pitaj(ANA, "boris-h"), { handle: "boris-h", greska: "To ime je zauzeto." });
  assert.deepEqual(await pitaj(BORIS, "boris-h"), { handle: "boris-h", greska: null });
  assert.deepEqual(await pitaj(ANA, "Admin"), { handle: "admin", greska: "To ime nije dostupno." });
  // Superadmin bez retka: ništa nije „njegovo”, provjera radi.
  assert.deepEqual(await pitaj("novi-sa@primjer.test", "ana-z"), { handle: "ana-z", greska: null });
});

test("stranice /admin/o: profil i Postavke idu kroz profil.ts i pristup.ts, 404 bez prava", () => {
  const procitaj = (r: string) => readFileSync(new URL(`../../pages/admin/${r}`, import.meta.url), "utf8");
  const profil = procitaj("o/[handle].astro");
  assert.ok(profil.includes("ucitajGledatelja(Astro.locals.admin!)"));
  assert.ok(profil.includes("ucitajProfil(Astro.params.handle"));
  assert.match(profil, /if \(!p\) return new Response\([^)]*status: 404/);
  assert.ok(!/email/.test(profil), "profil ne čita e-mail");
  assert.ok(procitaj("o/index.astro").includes("traziLogopede(q)"));
  assert.ok(procitaj("o/ja.astro").includes("mojProfil("));
  assert.ok(procitaj("postavke.astro").includes("spremiJavniProfil("));
});
