import { test } from "node:test";
import assert from "node:assert/strict";
import { brojSlika, izaberi, moguce, naslovListica, odgovara, poPrvomGlasu, type RijecGlasova } from "./listic-glas.ts";

const L = 7, R = 8;
const rijeci: RijecGlasova[] = [
  { id: 1, rijec: "lav", g: [[L, "inicijalna"]] },
  { id: 2, rijec: "lopta", g: [[L, "inicijalna"]] },
  { id: 3, rijec: "ljuljačka", g: [] },
  { id: 4, rijec: "riba", g: [[R, "inicijalna"]] },
  { id: 5, rijec: "lisica", g: [[L, "inicijalna"]] },
  { id: 6, rijec: "lubenica", g: [[L, "inicijalna"]] },
  { id: 7, rijec: "ruka", g: [[R, "inicijalna"]] },
  { id: 8, rijec: "lokvanj", g: [[L, "inicijalna"]] },
  { id: 9, rijec: "lizalica", g: [[L, "inicijalna"], [L, "medijalna"]] },
  { id: 10, rijec: "lovor", g: [[L, "inicijalna"], [R, "finalna"]] },
];
const ids = (f: Parameters<typeof odgovara>[1]) => rijeci.filter((r) => odgovara(r, f)).map((r) => r.id);

test("listić po glasovima: više glasova, pozicija i isključeni glasovi", () => {
  assert.deepEqual(ids({ glasovi: [L, R], pozicija: "inicijalna", bez: [] }), [1, 2, 4, 5, 6, 7, 8, 9, 10]);
  assert.deepEqual(ids({ glasovi: [L], pozicija: "medijalna", bez: [] }), [9]);
  assert.deepEqual(ids({ glasovi: [L], pozicija: "", bez: ["R"] }), [1, 2, 5, 6, 8, 9]);
  assert.deepEqual(ids({ glasovi: [L], pozicija: "", bez: ["R", "C"] }), [1, 2, 8]);
  // „Bez L” ne izbacuje LJ (LJULJAČKA), a bez popisa glasova vrijedi za sve riječi.
  assert.deepEqual(ids({ glasovi: [], pozicija: "", bez: ["L"] }), [3, 4, 7]);
});

test("uz samoglasnike: glas do kojeg su samo samoglasnici", () => {
  const S = 20;
  const sr: RijecGlasova[] = [
    { id: 1, rijec: "sok", g: [[S, "inicijalna"]] },
    { id: 2, rijec: "stol", g: [[S, "inicijalna"]] },
    { id: 3, rijec: "snijeg", g: [[S, "inicijalna"]] },
    { id: 4, rijec: "sunce", g: [[S, "inicijalna"]] },
    { id: 5, rijec: "kosa", g: [[S, "medijalna"]] },
    { id: 6, rijec: "maska", g: [[S, "medijalna"]] },
    { id: 7, rijec: "nos", g: [[S, "finalna"]] },
    { id: 8, rijec: "most", g: [[S, "medijalna"]] },
  ];
  const s = (pozicija: string) => sr.filter((r) => odgovara(r, { glasovi: [S], pozicija, bez: [], uz: ["S"] })).map((r) => r.id);
  assert.deepEqual(s("inicijalna"), [1, 4]);
  assert.deepEqual(s("medijalna"), [5]);
  assert.deepEqual(s("finalna"), [7]);
  assert.deepEqual(s(""), [1, 4, 5, 7]);
  // Bez kvačice ostaje kako je bilo.
  assert.deepEqual(sr.filter((r) => odgovara(r, { glasovi: [S], pozicija: "inicijalna", bez: [] })).map((r) => r.id), [1, 2, 3, 4]);
});

test("naslov listića", () => {
  assert.equal(naslovListica(["S"], "inicijalna", [], true), "Glas S – inicijalna pozicija, uz samoglasnike");
  assert.equal(naslovListica(["S"], "", [], true), "Glas S uz samoglasnike");
  assert.equal(naslovListica(["L"], "inicijalna", []), "Glas L – inicijalna pozicija");
  assert.equal(naslovListica(["L", "R"], "", ["Š"]), "Glasovi L, R, bez Š");
  assert.equal(naslovListica([], "", ["R", "L"]), "Bez R, L");
});

test("broj slika: zadano 12, „sve” do najviše, nasumičnih n kad ih ima više", () => {
  assert.equal(brojSlika(null, 150), 12);
  assert.equal(brojSlika("8", 150), 8);
  assert.equal(brojSlika("sve", 150), 150);
  assert.equal(brojSlika("500", 150), 150);
  const sve = Array.from({ length: 30 }, (_, i) => i);
  const x = izaberi(sve, 12);
  assert.equal(x.length, 12);
  assert.equal(new Set(x).size, 12);
  assert.deepEqual(izaberi(sve.slice(0, 5), 12), [0, 1, 2, 3, 4]);
});

test("po glasovima: rima broji skupine s glasom, prvi glas po slovima", () => {
  const G: RijecGlasova[] = [
    { id: 1, rijec: "krava", rima: "ava", g: [[R, "medijalna"]] },
    { id: 2, rijec: "glava", rima: "ava", g: [[L, "medijalna"]] },
    { id: 3, rijec: "trava", rima: "ava", g: [[R, "medijalna"]] },
    { id: 4, rijec: "sat", rima: "at", g: [] },
    { id: 5, rijec: "brat", rima: "at", g: [[R, "medijalna"]] },
    { id: 6, rijec: "lonac", rima: "onac", g: [[L, "inicijalna"]] },
    { id: 7, rijec: "ljuljačka", rima: "ačka", g: [] },
  ];
  assert.equal(moguce("odabir", G, { glasovi: [R], pozicija: "", bez: [] }), 2);
  assert.equal(moguce("uljez", G, { glasovi: [R], pozicija: "", bez: [] }), 1);
  assert.equal(moguce("povezivanje", G, { glasovi: [L], pozicija: "inicijalna", bez: [] }), 0);
  // „bez L” izbacuje GLAVU iz skupine pa za uljeza ostaju samo dvije.
  assert.equal(moguce("uljez", G, { glasovi: [R], pozicija: "", bez: ["L"] }), 0);
  assert.equal(moguce("slogovi", G, { glasovi: [R], pozicija: "", bez: [] }), 3);
  assert.deepEqual(poPrvomGlasu(G, ["L", "LJ", "Ž"]), { L: 1, LJ: 1, Ž: 0 });
});

import { poPozicijama } from "./listic-glas.ts";
test("po pozicijama: glas točno jednom na početku, u sredini, na kraju", () => {
  const R = (rijec: string) => ({ id: 1, rijec, g: [] as [number, string][] });
  assert.deepEqual(poPozicijama([R("SAT"), R("OSA"), R("NOS"), R("SOS"), R("LAV")], "S"), [1, 1, 1]);
});

test("broj glasova: LJ/NJ/DŽ jedan glas, točan broj, popis postojećih s brojem riječi, opis za naslov", async () => {
  const { brojeviGlasova, uBrojuGlasova, opisBrojaGlasova } = await import("./listic-glas.ts");
  assert.ok(uBrojuGlasova("KONJ", [3]) && uBrojuGlasova("DŽEP", [3]) && !uBrojuGlasova("KONJ", [4]) && uBrojuGlasova("KONJ", []));
  assert.ok(uBrojuGlasova("LJULJAČKA", [7]));
  assert.deepEqual(brojeviGlasova([{ rijec: "KONJ" }, { rijec: "KUĆA" }, { rijec: "OKO" }, { rijec: "LJULJAČKA" }]), [[3, 2], [4, 1], [7, 1]]);
  assert.equal(opisBrojaGlasova([3]), "riječi od 3 glasa");
  assert.equal(opisBrojaGlasova([4, 3]), "riječi od 3 i 4 glasa");
  assert.equal(opisBrojaGlasova([5]), "riječi od 5 glasova");
});

test("broj slogova: točan broj, izraz nema broj, opis za naslov", async () => {
  const { brojeviSlogova, uBrojuSlogova, opisBrojaSlogova, nazivUz } = await import("./listic-glas.ts");
  assert.ok(uBrojuSlogova("brašno", [2]) && uBrojuSlogova("ručnik", [2]) && uBrojuSlogova("rijeka", [2]) && uBrojuSlogova("krtica", [3]));
  assert.ok(!uBrojuSlogova("lopata", [2]) && !uBrojuSlogova("čarobni štapić", [4]) && uBrojuSlogova("čarobni štapić", []));
  assert.deepEqual(brojeviSlogova([{ rijec: "lav" }, { rijec: "mama" }, { rijec: "maca" }, { rijec: "luk-strijela" }]), [[1, 1], [2, 2]]);
  assert.equal(opisBrojaSlogova([2, 3]), "riječi od 2 i 3 sloga");
  assert.equal(opisBrojaSlogova([2], [5]), "riječi od 2 sloga i 5 glasova");
  assert.equal(opisBrojaSlogova([], [4]), "riječi od 4 glasa");
  assert.deepEqual([1, 2, 5, 11, 21, 22].map((n) => nazivUz(n, "slog")), ["slog", "sloga", "slogova", "slogova", "slog", "sloga"]);
});
