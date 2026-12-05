// Tablica slučajeva pristupa (docs/organizacije/, odluke 5, 9, 12–16): tko × vidljivost × obrisano.
import { test } from "node:test";
import assert from "node:assert/strict";
import {
  filtarCitanja, filtarPisanja, imaUlogu, jePrijatelj, napraviGledatelja, smijePisati, smijeUpravljati,
  smijeVidjetiProfil, smijeVidjetiSadrzaj, smijeVidjetiZbirku, ulogaUOrg, uvjetOrg, type Gledatelj, type Vidljivost,
} from "./pristup.ts";
import { normalizirajHandle, provjeriHandle, jePrivremeniHandle, REZERVIRANO } from "./handle.ts";

const ORG = 10;
const DRUGA = 20;

const tko: Record<string, Gledatelj> = {
  superadmin: napraviGledatelja({ uloga: "superadmin", korisnikId: null }),
  read: napraviGledatelja({ uloga: "logoped", korisnikId: 2 }, [{ org_id: ORG, uloga: "read" }]),
  write: napraviGledatelja({ uloga: "logoped", korisnikId: 3 }, [{ org_id: ORG, uloga: "write" }]),
  admin: napraviGledatelja({ uloga: "logoped", korisnikId: 1 }, [{ org_id: ORG, uloga: "admin" }]),
  prijatelj: napraviGledatelja({ uloga: "logoped", korisnikId: 4 }, [{ org_id: DRUGA, uloga: "admin" }], [ORG]),
  stranac: napraviGledatelja({ uloga: "logoped", korisnikId: 5 }, [{ org_id: DRUGA, uloga: "admin" }]),
};

// Očekivano za zbirku organizacije ORG: [privatno, prijatelji, javno] za neobrisanu, pa za obrisanu.
const ZBIRKA: Record<string, { ziva: [boolean, boolean, boolean]; obrisana: boolean }> = {
  superadmin: { ziva: [true, true, true], obrisana: true },
  admin: { ziva: [true, true, true], obrisana: true },
  write: { ziva: [true, true, true], obrisana: true },
  read: { ziva: [true, true, true], obrisana: false },
  prijatelj: { ziva: [false, true, true], obrisana: false },
  stranac: { ziva: [false, false, true], obrisana: false },
};
const VIDLJIVOSTI: Vidljivost[] = ["privatno", "prijatelji", "javno"];

for (const [ime, ocek] of Object.entries(ZBIRKA)) {
  VIDLJIVOSTI.forEach((v, i) => {
    test(`zbirka ${v}: ${ime} → ${ocek.ziva[i] ? "vidi" : "404"}`, () => {
      assert.equal(smijeVidjetiZbirku(tko[ime], { org_id: ORG, vidljivost: v, obrisan_at: null, profil_javan: true }), ocek.ziva[i]);
    });
    test(`obrisana zbirka ${v}: ${ime} → ${ocek.obrisana ? "vidi (koš)" : "404"}`, () => {
      assert.equal(smijeVidjetiZbirku(tko[ime], { org_id: ORG, vidljivost: v, obrisan_at: "2026-12-01", profil_javan: true }), ocek.obrisana);
    });
  });
}

test("obrisana organizacija: zbirke i sadržaj vidi samo superadmin, piše samo superadmin", () => {
  for (const [ime, g] of Object.entries(tko)) {
    const z = { org_id: ORG, vidljivost: "javno" as const, obrisan_at: null, org_obrisan_at: "2026-12-01", profil_javan: true };
    assert.equal(smijeVidjetiZbirku(g, z), ime === "superadmin", ime);
    assert.equal(smijeVidjetiSadrzaj(g, { org_id: ORG, org_obrisan_at: "2026-12-01" }), ime === "superadmin", ime);
    assert.equal(smijePisati(g, { org_id: ORG, org_obrisan_at: "2026-12-01" }), ime === "superadmin", ime);
  }
});

// Zadatak/bilježnica organizacije ORG: izvan zbirke, u javnoj, u „prijatelji”, u privatnoj, u obrisanoj javnoj.
const SADRZAJ: Record<string, { izvan: boolean; javna: boolean; prijatelji: boolean; privatna: boolean; obrisanaJavna: boolean; obrisan: boolean; pise: boolean }> = {
  superadmin: { izvan: true, javna: true, prijatelji: true, privatna: true, obrisanaJavna: true, obrisan: true, pise: true },
  admin: { izvan: true, javna: true, prijatelji: true, privatna: true, obrisanaJavna: true, obrisan: true, pise: true },
  write: { izvan: true, javna: true, prijatelji: true, privatna: true, obrisanaJavna: true, obrisan: true, pise: true },
  read: { izvan: true, javna: true, prijatelji: true, privatna: true, obrisanaJavna: true, obrisan: false, pise: false },
  prijatelj: { izvan: false, javna: true, prijatelji: true, privatna: false, obrisanaJavna: false, obrisan: false, pise: false },
  stranac: { izvan: false, javna: true, prijatelji: false, privatna: false, obrisanaJavna: false, obrisan: false, pise: false },
};

const zb = (v: Vidljivost, obrisan_at: string | null = null) => ({ org_id: ORG, vidljivost: v, obrisan_at, profil_javan: true });

for (const [ime, o] of Object.entries(SADRZAJ)) {
  const g = tko[ime];
  const s = { org_id: ORG, obrisan_at: null };
  test(`zadatak: ${ime}`, () => {
    assert.equal(smijeVidjetiSadrzaj(g, s), o.izvan, "izvan zbirke");
    assert.equal(smijeVidjetiSadrzaj(g, s, [zb("javno")]), o.javna, "u javnoj zbirci");
    assert.equal(smijeVidjetiSadrzaj(g, s, [zb("prijatelji")]), o.prijatelji, "u zbirci za prijatelje");
    assert.equal(smijeVidjetiSadrzaj(g, s, [zb("privatno")]), o.privatna, "u privatnoj zbirci");
    assert.equal(smijeVidjetiSadrzaj(g, s, [zb("javno", "2026-12-01")]), o.obrisanaJavna, "samo u obrisanoj javnoj zbirci");
    assert.equal(smijeVidjetiSadrzaj(g, { org_id: ORG, obrisan_at: "2026-12-01" }, [zb("javno")]), o.obrisan, "obrisan zadatak (koš)");
    assert.equal(smijePisati(g, s), o.pise, "piše");
  });
}

test("zadatak tuđe organizacije u zbirci treće organizacije ne otvara pristup bez prava na tu zbirku", () => {
  const zbirkaTrece = { org_id: 30, vidljivost: "privatno" as const, obrisan_at: null, profil_javan: true };
  assert.equal(smijeVidjetiSadrzaj(tko.stranac, { org_id: ORG }, [zbirkaTrece]), false);
  assert.equal(smijeVidjetiSadrzaj(tko.stranac, { org_id: ORG }, [zbirkaTrece, zb("javno")]), true, "dovoljna je jedna vidljiva zbirka");
});

test("sadržaj bez org_id (prije backfilla) vidi samo superadmin", () => {
  for (const [ime, g] of Object.entries(tko)) assert.equal(smijeVidjetiSadrzaj(g, { org_id: null }), ime === "superadmin", ime);
  assert.equal(smijePisati(tko.admin, { org_id: null }), false);
});

test("uloge: ulogaUOrg, imaUlogu, smijeUpravljati, jePrijatelj", () => {
  assert.equal(ulogaUOrg(tko.read, ORG), "read");
  assert.equal(ulogaUOrg(tko.superadmin, ORG), null, "superadmin nije član (odluka 12)");
  assert.equal(ulogaUOrg(tko.admin, null), null);
  assert.equal(imaUlogu(tko.write, ORG, "read"), true);
  assert.equal(imaUlogu(tko.write, ORG, "admin"), false);
  assert.deepEqual(Object.entries(tko).map(([i, g]) => [i, smijeUpravljati(g, ORG)]),
    [["superadmin", true], ["read", false], ["write", false], ["admin", true], ["prijatelj", false], ["stranac", false]]);
  assert.equal(jePrijatelj(tko.prijatelj, ORG), true);
  assert.equal(jePrijatelj(tko.prijatelj, DRUGA), false, "prijateljstvo nije članstvo ni obrnuto");
  assert.equal(jePrijatelj(tko.stranac, ORG), false);
});

test("filtri za SQL: superadmin null; član = njegove organizacije; pisanje samo Write/Admin; prazno je [] a ne null", () => {
  assert.equal(filtarCitanja(tko.superadmin), null);
  assert.equal(filtarPisanja(tko.superadmin), null);
  const vise = napraviGledatelja({ uloga: "logoped", korisnikId: 7 }, [
    { org_id: 30, uloga: "read" }, { org_id: 5, uloga: "admin" }, { org_id: 12, uloga: "write" },
  ]);
  assert.equal(filtarCitanja(vise), "[5,12,30]");
  assert.equal(filtarPisanja(vise), "[5,12]");
  const nitko = napraviGledatelja({ uloga: "logoped", korisnikId: 8 });
  assert.equal(filtarCitanja(nitko), "[]");
  assert.equal(uvjetOrg("z.org_id", "?2"), "(?2 IS NULL OR z.org_id IN (SELECT value FROM json_each(?2)))");
});

test("handle: oblik, duljina, rezervirana imena, privremeni k<id>", () => {
  for (const h of ["ana-k", "abc", "logoped-zg-2", "a".repeat(30)]) assert.equal(provjeriHandle(h), null, h);
  for (const h of ["ab", "a".repeat(31), "-ana", "ana-", "ana--k", "Ana", "ana_k", "ana k", "ćup"]) assert.ok(provjeriHandle(h), h);
  for (const h of ["admin", "api", "uprava", "novi", "logomedo", "zbirke", "prijatelji"]) {
    assert.ok(REZERVIRANO.has(h), h);
    assert.equal(provjeriHandle(h), "To ime nije dostupno.", h);
  }
  assert.equal(provjeriHandle("k12"), "To ime nije dostupno.");
  assert.equal(provjeriHandle("k12a"), null);
  assert.equal(jePrivremeniHandle("k7"), true);
  assert.equal(jePrivremeniHandle("kata"), false);
  assert.equal(normalizirajHandle("  Ana Čakić_Đurđa "), "ana-cakic-durda");
  for (const h of REZERVIRANO) assert.ok(/^[a-z0-9-]+$/.test(h), `rezervirano je u obliku handlea: ${h}`);
});

// ---- Profil (S3, odluke 9 i 300+): opt-in ----

test("profil: bez opt-ina vide ga samo članovi, prijatelji i superadmin; s opt-inom i handleom svi prijavljeni", () => {
  const p = (javni: boolean, izabran_handle = true, vlasnik_aktivan = true) => ({ org_id: ORG, javni, izabran_handle, vlasnik_aktivan });
  for (const [ime, g] of Object.entries(tko)) {
    const blizak = ime !== "stranac";
    assert.equal(smijeVidjetiProfil(g, p(false)), blizak, `skriven: ${ime}`);
    assert.equal(smijeVidjetiProfil(g, p(true)), true, `javan: ${ime}`);
    assert.equal(smijeVidjetiProfil(g, p(true, false)), blizak, `javan bez handlea: ${ime}`);
    assert.equal(smijeVidjetiProfil(g, p(true, true, false)), blizak, `deaktiviran vlasnik: ${ime}`);
    assert.equal(smijeVidjetiProfil(g, { ...p(true), org_obrisan_at: "2026-12-01" }), ime === "superadmin", `obrisana: ${ime}`);
  }
});

test("javna zbirka uz skriven profil (odluka 403): kao privatna, članovi i dalje vide", () => {
  for (const [ime, ocek] of Object.entries(ZBIRKA)) {
    const z = { org_id: ORG, vidljivost: "javno" as const, obrisan_at: null, profil_javan: 0 };
    assert.equal(smijeVidjetiZbirku(tko[ime], z), ocek.ziva[0], ime);
  }
});
