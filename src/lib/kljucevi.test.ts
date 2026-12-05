// API ključevi (docs/kljucevi.md): opseg, blokada, rotacija ElevenLabs poziva, šifriranje.
import { test, beforeEach, afterEach } from "node:test";
import assert from "node:assert/strict";
import { napraviD1 } from "./test/d1.ts";
import { env } from "./test/cloudflare-workers.ts";
import { blokiraj, desifriraj, dodaj, kljuceviElevenLabs, sifriraj, vertexZa, type NoviKljuc } from "./kljucevi.ts";
import { GreskaElevenLabs, izgovori } from "./elevenlabs.ts";

const SA = "sa@primjer.test";
const prazno: NoviKljuc = { pruzatelj: "elevenlabs", naziv: "", opseg: "globalno", opsegId: "", tajna: "", projekt: "", racun: "", prioritet: "0" };
const el = (naziv: string, tajna: string, x: Partial<NoviKljuc> = {}) => dodaj({ ...prazno, naziv, tajna, ...x }, SA);
const vx = (naziv: string, projekt: string, x: Partial<NoviKljuc> = {}) =>
  dodaj({ ...prazno, pruzatelj: "vertex", naziv, projekt, racun: "runner@primjer.test", ...x }, SA);
const id = (r: Awaited<ReturnType<typeof dodaj>>) => { assert.ok(r.ok, JSON.stringify(r)); return (r as { id: number }).id; };

const pravi = globalThis.fetch;
beforeEach(() => {
  env.DB = napraviD1();
  env.KLJUCEVI_TAJNA = btoa(String.fromCharCode(...new Uint8Array(32).map((_, i) => i + 1)));
  env.ELEVENLABS_API_KEY = "sk_iz_okoline_000000000000";
});
afterEach(() => { globalThis.fetch = pravi; });

test("šifriranje: tajna se vraća, u bazi nije čista", async () => {
  const s = await sifriraj("sk_tajna_1234567890abcdef");
  assert.equal(await desifriraj(s), "sk_tajna_1234567890abcdef");
  const k = id(await el("A", "sk_tajna_1234567890abcdef"));
  const red = await (env.DB as D1Database).prepare("SELECT tajna, zavrsetak FROM api_kljucevi WHERE id = ?").bind(k).first<{ tajna: string; zavrsetak: string }>();
  assert.ok(!red!.tajna.includes("sk_tajna"));
  assert.equal(red!.zavrsetak, "cdef");
});

test("bez ključeva u tablici vrijedi ELEVENLABS_API_KEY, s njima ne", async () => {
  assert.deepEqual((await kljuceviElevenLabs()).map((k) => k.id), [null]);
  id(await el("Globalni", "sk_globalni_00000000000000"));
  assert.deepEqual((await kljuceviElevenLabs()).map((k) => k.naziv), ["Globalni"]);
});

test("opseg: korisnikov ključ ima prednost i ne pada na globalni", async () => {
  id(await el("Globalni", "sk_globalni_00000000000000"));
  const k = id(await el("Ana", "sk_ana_000000000000000000", { opseg: "korisnik", opsegId: "Ana@Vrtic.test" }));
  assert.deepEqual((await kljuceviElevenLabs({ email: "ana@vrtic.test" })).map((x) => x.naziv), ["Ana"]);
  assert.deepEqual((await kljuceviElevenLabs({ email: "drugi@vrtic.test" })).map((x) => x.naziv), ["Globalni"]);
  await blokiraj(k, "payment_issue");
  assert.deepEqual(await kljuceviElevenLabs({ email: "ana@vrtic.test" }), []);
});

test("prioritet i blokada redaju globalne ključeve", async () => {
  const a = id(await el("A", "sk_a_0000000000000000000000", { prioritet: "1" }));
  id(await el("B", "sk_b_0000000000000000000000", { prioritet: "5" }));
  assert.deepEqual((await kljuceviElevenLabs()).map((x) => x.naziv), ["B", "A"]);
  await blokiraj(a, "x", -1);   // blokada u prošlosti = istekla
  assert.equal((await kljuceviElevenLabs()).length, 2);
});

test("rotacija: neplaćen ključ se blokira, isti poziv prođe sljedećim", async () => {
  const a = id(await el("A", "sk_a_0000000000000000000000", { prioritet: "5" }));
  id(await el("B", "sk_b_0000000000000000000000"));
  const zvani: string[] = [];
  globalThis.fetch = (async (_u: string, init: RequestInit) => {
    const k = (init.headers as Record<string, string>)["xi-api-key"];
    zvani.push(k);
    if (k.startsWith("sk_a")) return new Response('{"detail":{"status":"payment_issue","message":"pay"}}', { status: 401 });
    return new Response(new Uint8Array([1, 2, 3]), { status: 200 });
  }) as typeof fetch;
  const mp3 = await izgovori("mama", "glas", "eleven_v4");
  assert.equal(mp3.byteLength, 3);
  assert.deepEqual(zvani.map((k) => k.slice(0, 4)), ["sk_a", "sk_b"]);
  const r = await (env.DB as D1Database).prepare("SELECT id, blokiran_do IS NOT NULL AS b, zadnja_upotreba_at IS NOT NULL AS u FROM api_kljucevi ORDER BY id").all<{ id: number; b: number; u: number }>();
  assert.deepEqual(r.results.map((x) => [x.id === a, x.b, x.u]), [[true, 1, 0], [false, 0, 1]]);
});

test("svi ključevi pali: privremena greška računa (posao čeka); greška zahtjeva ne rotira", async () => {
  id(await el("A", "sk_a_0000000000000000000000"));
  globalThis.fetch = (async () => new Response('{"detail":{"status":"quota_exceeded","message":"q"}}', { status: 401 })) as unknown as typeof fetch;
  await assert.rejects(izgovori("mama", "glas", "eleven_v4"), (e) => e instanceof GreskaElevenLabs && e.racun && e.privremena);
  await assert.rejects(izgovori("mama", "glas", "eleven_v4"), (e) => e instanceof GreskaElevenLabs && e.kod === "kljucevi_blokirani" && e.privremena);
  env.DB = napraviD1();
  id(await el("A", "sk_a_0000000000000000000000"));
  id(await el("B", "sk_b_0000000000000000000000"));
  let n = 0;
  globalThis.fetch = (async () => { n++; return new Response('{"detail":{"status":"voice_not_found","message":"nema"}}', { status: 404 }); }) as unknown as typeof fetch;
  await assert.rejects(izgovori("mama", "glas", "eleven_v4"), (e) => e instanceof GreskaElevenLabs && !e.privremena);
  assert.equal(n, 1);
});

test("Vertex: null bez ključeva, korisnikov projekt, svi blokirani = ceka", async () => {
  assert.equal(await vertexZa({ email: "ana@vrtic.test" }), null);
  id(await vx("Globalni", "projekt-glavni"));
  const k = id(await vx("Ana", "projekt-ana", { opseg: "korisnik", opsegId: "ana@vrtic.test" }));
  assert.equal((await vertexZa({ email: "ana@vrtic.test" }))!.projekt, "projekt-ana");
  assert.equal((await vertexZa({ email: "drugi@vrtic.test" }))!.projekt, "projekt-glavni");
  await blokiraj(k, "403 billing");
  assert.deepEqual(await vertexZa({ email: "ana@vrtic.test" }), { id: k, projekt: "projekt-ana", racun: "runner@primjer.test", ceka: true });
});

test("dodaj: provjere unosa", async () => {
  assert.equal((await el("", "sk_a_0000000000000000000000")).ok, false);
  assert.equal((await el("A", "kratko")).ok, false);
  assert.equal((await el("A", "sk_a_0000000000000000000000", { opseg: "korisnik", opsegId: "nije-mail" })).ok, false);
  assert.equal((await vx("V", "Loš Projekt")).ok, false);
  delete env.KLJUCEVI_TAJNA;
  await assert.rejects(el("A", "sk_a_0000000000000000000000"), /KLJUCEVI_TAJNA/);
});
