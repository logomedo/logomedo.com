// Filtar dnevnika aktivnosti (docs/rbac/, odluka 9). Pravo na zadatke i bilježnice (nekad autorFiltar)
// testira src/lib/org/s2-rute.test.ts, po ruti.
import { test } from "node:test";
import assert from "node:assert/strict";
import { aktivnostFiltar } from "./vlasnistvo.ts";

test("aktivnostFiltar: superadmin null, logoped svoj e-mail", () => {
  assert.equal(aktivnostFiltar({ uloga: "superadmin", email: "sa@primjer.test" }), null);
  assert.equal(aktivnostFiltar({ uloga: "logoped", email: "ana@primjer.test" }), "ana@primjer.test");
});
