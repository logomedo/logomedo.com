import { test } from "node:test";
import assert from "node:assert/strict";
import { GreskaElevenLabs, razloziGresku, zastojRacuna, type Pretplata } from "./elevenlabs.ts";

test("neplaćena pretplata je greška računa i privremena", () => {
  // Stvarno tijelo odgovora od 5. 12. 2026. (HTTP 401).
  const t = '{"detail":{"type":"payment_required","code":"payment_issue","message":"Your subscription has a failed or incomplete payment.","status":"payment_issue"}}';
  const { kod, poruka } = razloziGresku(t);
  assert.equal(kod, "payment_issue");
  assert.match(poruka, /failed or incomplete payment/);
  const e = new GreskaElevenLabs(401, "x", kod);
  assert.ok(e.racun);
  assert.ok(e.privremena);
});

test("opozvan ključ čeka zamjenu (rotacija); 422 nije privremena, 429 i 5xx jesu", () => {
  assert.ok(new GreskaElevenLabs(401, "x", razloziGresku('{"detail":{"status":"invalid_api_key","message":"bad"}}').kod).privremena);
  assert.equal(new GreskaElevenLabs(401, "x", "missing_permissions").privremena, false);
  assert.equal(new GreskaElevenLabs(422, "x").privremena, false);
  assert.ok(new GreskaElevenLabs(429, "x").privremena);
  assert.ok(new GreskaElevenLabs(503, "x").privremena);
  assert.deepEqual(razloziGresku('{"detail":"Voice not found"}'), { poruka: "Voice not found", kod: "" });
  assert.deepEqual(razloziGresku("nije json"), { poruka: "nije json", kod: "" });
});

test("zastojRacuna: past_due i potrošeni znakovi", () => {
  const p = (x: Partial<Pretplata>): Pretplata => ({ tier: "starter", status: "active", character_count: 0, character_limit: 40000,
    voice_slots_used: 0, voice_limit: 10, can_use_instant_voice_cloning: true, can_use_professional_voice_cloning: false, ...x });
  assert.equal(zastojRacuna(null), null);
  assert.equal(zastojRacuna(p({})), null);
  assert.match(zastojRacuna(p({ status: "past_due" }))!, /nije plaćena/);
  assert.match(zastojRacuna(p({ character_count: 40000 }))!, /znakovi/);
});
