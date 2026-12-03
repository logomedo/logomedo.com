// Radni listić po glasovima: koje riječi ulaze. Isto pravilo u obrascu (broj slika uživo) i na
// poslužitelju (slaganje), pa broj na gumbu odgovara listiću.
import { fonemi, SAMOGLASNICI } from "../fonemi.ts";
import { brojGlasova, brojSlogova } from "./rima.ts";
import { pozicijaGlasa } from "./slusanje.ts";
import { kljuc, poCiljevima, type Odnos } from "./odnosi.ts";
import { MAX_PAROVA, MAX_REDOVA } from "./vrste.ts";

/** Riječ sa slikom i pojavama glasova iz kataloga (`rijec_glas`: id glasa, pozicija). */
export interface RijecGlasova { id: number; rijec: string; rima?: string | null; grupa?: number | null; g: [number, string][] }
/**
 * `glasovi`: riječ ima barem jedan od njih na `pozicija` (prazno = bilo gdje); prazan popis = svaka riječ.
 * `bez`: nijedan od tih glasova nije nigdje u riječi (po fonemima: „bez L” ne izbacuje LJULJAČKU).
 * `uz`: oznake odabranih glasova kad je uključeno „uz samoglasnike”: glas na toj poziciji ima do sebe samo
 * samoglasnike (inicijalno SOK, SAT, ne STOL ni SNIJEG; medijalno KOSA, ne MASKA; finalno NOS, ne PAS-T…).
 */
/**
 * Broj glasova u riječi (2. 12. 2026., Anita): LJ, NJ, DŽ su jedan glas (`brojGlasova`). Točan broj, bez skupina
 * („6+” je bio zbunjujući): nude se samo brojevi koje riječi stvarno imaju, uz broj riječi („3 – 12”). Prazan izbor
 * = bilo koja duljina. Isto u Katalogu, „Po glasovima…” i biraču slike.
 */
export const BROJ_GLASOVA_MAX = 30;
/** Izraz od više riječi (ČAROBNI ŠTAPIĆ, LUK-STRIJELA): samo za radni listić, broj glasova nema. */
export const jeIzraz = (rijec: string) => /[\s-]/.test(rijec.trim());
export const uBrojuGlasova = (rijec: string, odabrani: readonly number[]) => !odabrani.length || (!jeIzraz(rijec) && odabrani.includes(brojGlasova(rijec)));
/** Brojevi glasova koji postoje među riječima, s brojem riječi: [[2, 4], [3, 12], …], rastuće. */
export function brojeviGlasova(rijeci: readonly { rijec: string }[]): [number, number][] {
  return brojevi(rijeci, brojGlasova);
}
/**
 * Broj slogova u riječi (3. 12. 2026., Anita): `brojSlogova` (IJE je jedan slog, slogotvorno R se broji).
 * Ne ovisi o tome gdje je granica sloga (BRA-ŠNO / BRAŠ-NO). Isto kao broj glasova: točan broj, samo brojevi
 * koji postoje, prazan izbor = bilo koja duljina, izraz od više riječi nema broj.
 */
export const uBrojuSlogova = (rijec: string, odabrani: readonly number[]) => !odabrani.length || (!jeIzraz(rijec) && odabrani.includes(brojSlogova(rijec)));
export function brojeviSlogova(rijeci: readonly { rijec: string }[]): [number, number][] {
  return brojevi(rijeci, brojSlogova);
}
function brojevi(rijeci: readonly { rijec: string }[], izbroji: (r: string) => number): [number, number][] {
  const m = new Map<number, number>();
  for (const r of rijeci) { const n = jeIzraz(r.rijec) ? 0 : izbroji(r.rijec); if (n) m.set(n, (m.get(n) ?? 0) + 1); }
  return [...m].sort((a, b) => a[0] - b[0]);
}
/** „sloga” / „slogova” uz broj („od 2 sloga”, „od 5 slogova”). */
export const slogaUz = (n: number) => (n % 10 >= 1 && n % 10 <= 4 && (n % 100 < 11 || n % 100 > 14) ? "sloga" : "slogova");
/** Naziv uz broj u nominativu: „1 slog”, „3 sloga”, „5 slogova” (isto za glas). */
export const nazivUz = (n: number, jedan: "glas" | "slog") => (n % 10 === 1 && n % 100 !== 11 ? jedan : n % 10 >= 2 && n % 10 <= 4 && (n % 100 < 12 || n % 100 > 14) ? jedan + "a" : jedan + "ova");
/** „glas” / „glasa” / „glasova” uz broj („od 3 glasa”, „od 5 glasova”). */
export const glasaUz = (n: number) => (n % 10 >= 1 && n % 10 <= 4 && (n % 100 < 11 || n % 100 > 14) ? "glasa" : "glasova");
/** „riječi od 3 i 4 glasa” za naslov zadatka. */
export function opisBrojaGlasova(odabrani: readonly number[]): string {
  if (!odabrani.length) return "";
  const o = [...odabrani].sort((a, b) => a - b);
  return `riječi od ${o.length > 1 ? `${o.slice(0, -1).join(", ")} i ${o.at(-1)}` : o[0]} ${glasaUz(o.at(-1)!)}`;
}
/** „riječi od 2 i 3 sloga”; uz broj glasova: „riječi od 2 sloga i 5 glasova”. */
export function opisBrojaSlogova(slogova: readonly number[], glasova: readonly number[] = []): string {
  if (!slogova.length) return opisBrojaGlasova(glasova);
  const o = [...slogova].sort((a, b) => a - b);
  const sl = `${o.length > 1 ? `${o.slice(0, -1).join(", ")} i ${o.at(-1)}` : o[0]} ${slogaUz(o.at(-1)!)}`;
  return `riječi od ${sl}${glasova.length ? ` i ${opisBrojaGlasova(glasova).replace(/^riječi od /, "")}` : ""}`;
}

export interface FiltarListica { glasovi: number[]; pozicija: string; bez: string[]; uz?: string[] }

/** Pozicija pojave glasa u nizu fonema (bez skupine: ona nikad nije uz samoglasnik). */
const pozicijaU = (i: number, n: number) => (i === 0 ? "inicijalna" : i === n - 1 ? "finalna" : "medijalna");

/** Riječ ima neki od glasova `uz` na poziciji (prazno = bilo gdje) tako da su mu susjedi samoglasnici. */
export function uzSamoglasnike(rijec: string, uz: string[], pozicija: string): boolean {
  const f = fonemi(rijec);
  return f.some((g, i) => uz.includes(g) && (!pozicija || pozicijaU(i, f.length) === pozicija)
    && (i === 0 || SAMOGLASNICI.has(f[i - 1])) && (i === f.length - 1 || SAMOGLASNICI.has(f[i + 1])));
}

export const POZICIJE_LISTICA: Record<string, string> = {
  "": "bilo gdje", inicijalna: "inicijalna pozicija", medijalna: "medijalna pozicija", finalna: "finalna pozicija", skupina: "skupine",
};

export function odgovara(r: RijecGlasova, f: FiltarListica): boolean {
  if (f.glasovi.length && !r.g.some(([g, p]) => f.glasovi.includes(g) && (!f.pozicija || p === f.pozicija))) return false;
  if (f.uz?.length && !uzSamoglasnike(r.rijec, f.uz, f.pozicija)) return false;
  if (f.bez.length) {
    const ima = new Set(fonemi(r.rijec));
    if (f.bez.some((b) => ima.has(b))) return false;
  }
  return true;
}

/** „Glasovi L, R – inicijalna pozicija, uz samoglasnike, bez Š” */
export function naslovListica(oznake: string[], pozicija: string, bez: string[], uz = false): string {
  const dijelovi: string[] = [];
  if (oznake.length) dijelovi.push(`${oznake.length > 1 ? "Glasovi" : "Glas"} ${oznake.join(", ")}${pozicija ? ` – ${POZICIJE_LISTICA[pozicija]}` : ""}${uz ? (pozicija ? ", uz samoglasnike" : " uz samoglasnike") : ""}`);
  if (bez.length) dijelovi.push(`${oznake.length ? "bez" : "Bez"} ${bez.join(", ")}`);
  return dijelovi.join(", ");
}

/** Izbor broja slika za listić; „sve” = sve riječi koje odgovaraju (do najviše kartica listića). */
export const BROJEVI_LISTICA = [6, 8, 9, 12, 15, 16, 20, 24, 30, 36] as const;
export const ZADANO_SLIKA = 12;

/** Koliko slika: broj iz obrasca ili sve (`0`), najviše `max`. */
export function brojSlika(ulaz: string | null, max: number): number {
  if (ulaz === "sve") return max;
  const n = Number(ulaz);
  return Number.isInteger(n) && n > 0 ? Math.min(n, max) : ZADANO_SLIKA;
}

/** `n` riječi: kad ih ima više, nasumičnih `n` (redom kako su izvučene); inače sve, abecedno kako su došle. */
export function izaberi<T>(sve: T[], n: number, rnd: () => number = Math.random): T[] {
  if (sve.length <= n) return sve;
  const b = [...sve];
  for (let i = b.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [b[i], b[j]] = [b[j], b[i]]; }
  return b.slice(0, n);
}

// ---- Ostali predlošci po glasovima (logopedski mod) ----

/** Predlošci s gumbom „Po glasovima…”. Scena i vizualna percepcija ga nemaju (scenu slaže logoped, percepcija se ne izgovara). */
export const PO_GLASOVIMA = ["listic", "slogovi", "odabir", "povezivanje", "uljez", "prvi_glas", "koje_slovo", "pozicija_glasa"] as const;
export type VrstaPoGlasovima = (typeof PO_GLASOVIMA)[number];
export const jePoGlasovima = (v: string): v is VrstaPoGlasovima => (PO_GLASOVIMA as readonly string[]).includes(v);
/** Zadaci odnosa (rima, prvi glas…) uzimaju riječi do 3 sloga (isto kao poslužitelj: `maxSlogova`). */
export const RIMA_MAX_SLOGOVA = 3;

/**
 * Koliko građe ima predložak za filtar: listić i prebrajanje broje riječi s glasom; uparivanje i povezivanje
 * skupine odnosa (iste rime, istog prvog glasa…; 2+ riječi) u kojima je barem jedna s glasom, uljez takve
 * skupine od 3+. `bez` vrijedi za sve riječi.
 */
export function moguce(vrsta: Exclude<VrstaPoGlasovima, "prvi_glas" | "koje_slovo" | "pozicija_glasa">, rijeci: RijecGlasova[], f: FiltarListica, odnos: Odnos = "rima"): number {
  if (vrsta === "listic" || vrsta === "slogovi") return rijeci.filter((r) => odgovara(r, f)).length;
  const K = (r: RijecGlasova) => kljuc(odnos, r);
  const sve = rijeci.filter((r) => K(r) && brojSlogova(r.rijec) <= RIMA_MAX_SLOGOVA && odgovara(r, { glasovi: [], pozicija: "", bez: f.bez }));
  const skupine = new Map<string, RijecGlasova[]>();
  for (const r of sve) skupine.set(K(r)!, [...(skupine.get(K(r)!) ?? []), r]);
  const najmanje = vrsta === "uljez" ? 3 : 2;
  return [...skupine.values()].filter((g) => g.length >= najmanje && g.some((r) => odgovara(r, f))).length;
}

export type VrstaOdnosa = "odabir" | "povezivanje" | "uljez";
/**
 * Koliko redova (parova) po glasovima: odabrani broj (zadano 4), a barem po jedan za svaki odabrani glas
 * (s jednim glasom svi redovi tog glasa).
 */
export const redovaZaGlasove = (vrsta: VrstaOdnosa, glasova: number, zeljeno = 4) =>
  Math.min(Math.max(glasova, zeljeno), vrsta === "povezivanje" ? MAX_PAROVA : MAX_REDOVA);

/** Uvjet „riječ ima ovaj glas na poziciji” za svaki odabrani glas (redom kojim su odabrani). */
export const ciljeviGlasova = (f: FiltarListica) =>
  f.glasovi.map((g) => (r: RijecGlasova) => odgovara(r, { glasovi: [g], pozicija: f.pozicija, bez: [] }));

/**
 * Uparivanje, povezivanje, uljez po glasovima: koliko redova će biti i koji odabrani glasovi nemaju nijedan
 * (nema skupine odnosa s tim glasom). Bez odabranih glasova: `zeljeno` nasumičnih skupina.
 */
export function rasporedOdnosa(vrsta: VrstaOdnosa, rijeci: RijecGlasova[], f: FiltarListica, odnos: Odnos, zeljeno = 4): { redova: number; mogucih: number; prazni: number[] } {
  const K = (r: RijecGlasova) => kljuc(odnos, r);
  if (odnos === "glas_slika") {
    // Prvi glas i slika: jedan red (par) po slovu (slozGlasSliku u vrste.ts), pa je moguće onoliko parova koliko ima prvih glasova.
    const glasovi = new Map<string, RijecGlasova[]>();
    for (const r of rijeci) if (K(r) && brojSlogova(r.rijec) <= RIMA_MAX_SLOGOVA && odgovara(r, { glasovi: [], pozicija: "", bez: f.bez })) glasovi.set(K(r)!, [...(glasovi.get(K(r)!) ?? []), r]);
    // Uljez treba dvije slike s glasom slova.
    if (vrsta === "uljez") for (const [k, g] of glasovi) if (g.length < 2) glasovi.delete(k);
    const n = redovaZaGlasove(vrsta, f.glasovi.length, zeljeno), C = ciljeviGlasova(f);
    const prazni = f.glasovi.filter((_, i) => ![...glasovi.values()].some((g) => g.some(C[i])));
    const redova = Math.min(n, glasovi.size);
    return { redova, mogucih: redova, prazni };
  }
  const skupine = new Map<string, RijecGlasova[]>();
  // Riječ i slika: svaka riječ je sama svoj par (napisana i slika).
  const par = odnos === "ista_rijec";
  for (const r of rijeci) if (K(r) && brojSlogova(r.rijec) <= RIMA_MAX_SLOGOVA && odgovara(r, { glasovi: [], pozicija: "", bez: f.bez })) skupine.set(K(r)!, par ? [r, r] : [...(skupine.get(K(r)!) ?? []), r]);
  const velike = [...skupine.values()].filter((g) => g.length >= (vrsta === "uljez" ? 3 : 2));
  if (!f.glasovi.length) return { redova: Math.min(velike.length, redovaZaGlasove(vrsta, 0, zeljeno)), mogucih: velike.length, prazni: [] };
  const n = redovaZaGlasove(vrsta, f.glasovi.length, zeljeno);
  const r = poCiljevima(velike, ciljeviGlasova(f), n, vrsta === "uljez" ? 3 : 2);
  const prazni = f.glasovi.filter((_, i) => !r.some((x) => x.cilj === i));
  // Povezivanje iz jedne skupine (samo C, prvi glas): jedan par s glasom, ostali iz drugih skupina (slozi u vrste.ts).
  if (vrsta === "povezivanje" && r.length > 1 && new Set(r.map((x) => K(x.skupina[0]))).size < 2) {
    const redova = 1 + Math.min(n - 1, velike.filter((g) => K(g[0]) !== K(r[0].skupina[0])).length);
    return { redova, mogucih: redova, prazni };
  }
  return { redova: r.length, mogucih: r.length, prazni };
}

/** Gdje je glas: koliko riječi ima glas točno jednom na početku, u sredini i na kraju (isto kao `slozPozicije`). */
export function poPozicijama(rijeci: RijecGlasova[], glas: string): [number, number, number] {
  const out: [number, number, number] = [0, 0, 0];
  for (const r of rijeci) { const p = pozicijaGlasa(glas, r.rijec); if (p !== null) out[p]++; }
  return out;
}

/** Prvi glas: koliko riječi počinje svakim slovom (slova kao u abecedi kola: LJ, DŽ…). */
export function poPrvomGlasu(rijeci: RijecGlasova[], slova: string[]): Record<string, number> {
  const out: Record<string, number> = Object.fromEntries(slova.map((s) => [s, 0]));
  for (const r of rijeci) {
    if (/[\s-]/.test(r.rijec.trim())) continue;
    const p = fonemi(r.rijec)[0];
    if (p && p in out) out[p]++;
  }
  return out;
}
