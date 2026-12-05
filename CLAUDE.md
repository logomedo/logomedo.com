# logomedo.com

Aplikacija (Astro 7 + Cloudflare Workers + D1 + R2). Radni prostor iznad (`..`) ima i
`preuzimanje/` sa starim podacima; vidi `../CLAUDE.md`.

- Pravila i shema kataloga: `docs/katalog.md`. Admin prijava: `docs/admin.md`.
- `/api/v1` je API za Flutter aplikaciju (`../app`), samo bearer token: `docs/app-api.md`.
- `src/lib/admin/*` i `src/middleware.ts` su iz omm.domovina.ai; sigurnosne izmjene držati u skladu.
- Imena u kodu i UI-ju su hrvatska (kao u omm/e-satnici).
- Slike generira `scripts/runner.sh` (Vertex AI, `gemini-nano-banana-2.1`). Ne pokretati ga u petlji iz Claude
  sesije s notifikacijama po slici: katalog ima 428 riječi, a Vertex se plaća.
- Izgovor (ElevenLabs) radi sam Worker kroz Cloudflare Queue, bez runnera: `docs/zvukovi.md`.
- API ključevi (ElevenLabs i Vertex): rotacija i opseg globalno/korisnik/organizacija, Uprava → API ključevi: `docs/kljucevi.md`.
- Klon glasa (ElevenLabs Instant, /admin/zvukovi/klonovi, samo superadmin): `docs/klon-glasa.md`.
- Cijene (`/cijene`) i pogodnosti nakon bete (`/admin/uprava/pogodnosti`, uz „Odobri” na zahtjevima): `docs/pogodnosti.md`.
- Kuponi na `/pristup` (`?kupon=KOD`, auto-odobravanje bez „Odobri”, `/admin/uprava/kuponi`): `docs/kuponi.md`.
- Naplata i računi kroz domovina-fiskal (ITalk tenant; simulirana uplata na `/admin/uprava/zahtjevi`, popis na `/admin/uprava/uplate`, zasad samo staging): `docs/naplata.md`.
- Uređaji (limit istovremenih uređaja po računu, protiv dijeljenja; `UREDAJI_PROVEDBA`): `docs/uredaji.md`.
- Organizacije, profili, zbirke, prijatelji, članovi i „Kopiraj u svoje” (`/admin/o/...`, pravila samo u `src/lib/org/pristup.ts`): `docs/organizacije.md`.
- Admin ima dva područja (`docs/uprava/plan.md`): Sadržaj (`/admin/...`) i Uprava (`/admin/uprava/...`, samo superadmin:
  korisnici, zahtjevi, uplate, pogodnosti, kuponi, poruke). Trake su u `src/lib/admin/navigacija.ts`.
- Prije commita: `npm test && npm run check && npm run build`.
- Staging (`staging.logomedo.com`, kopija produkcijske D1 iza lozinke): `docs/staging.md`. Staging
  naredbe uvijek kroz `npm run …:staging` ili s `--config wrangler.jsonc --env staging`.

## Lanac: RBAC (logopedi, pozivnica, AI kvota)

Plan od 16. 11. 2026. u `docs/rbac/` (`TODO.md`, `plan.md`, `decisions.md`, `handoffs/`). „Nastavi RBAC”
znači prvi red koji nije „gotovo” u „Stanje lanca” u `docs/rbac/handoffs/README.md`; prompt je `SN.md`.

## Lanac: landing stranice + staging

Završeno 19. 11. 2026. (landing na produkciji, `docs/landing/`). Uređivanje sadržaja landinga: prompt
`docs/landing/handoffs/uredivanje-sadrzaja.md`; tekstovi u `docs/landing/sadrzaj.md` i `src/landing/`.

## Lanac: inbox (odgovori na transakcijske mailove)

Plan od 19. 11. 2026. u `docs/inbox/` (`TODO.md`, `plan.md`, `decisions.md`, `handoffs/`), grana `inbox`.
„Nastavi inbox” znači prvi red koji nije „gotovo” u „Stanje lanca” u `docs/inbox/handoffs/README.md`; prompt je `SN.md`.
Slanje već radi: Resend (`src/lib/email.ts`, predlošci `emails/*.tsx` → `npm run emails`), `RESEND_API_KEY` u produkciji i (od 25. 11. 2026.) na stagingu, gdje `smijePrimiti` pušta samo ADMIN_EMAILS (+aliase) i @logomedo.com.
Gotovo 19. 11. 2026. (S1–S5, lanac zatvoren): kako radi, DNS, secreti i testiranje u `docs/inbox.md`. Google DKIM
apexa u S5 (odluka 500); DMARC `quarantine` je korisnikov korak nakon 2–4 tjedna izvještaja.

## Lanac: angažman (podsjetnici e-poštom, niz, ljestvica)

Plan od 25. 11. 2026. u `docs/angazman/` (`TODO.md`, `plan.md`, `decisions.md`, `handoffs/`), grana `angazman` u
`../logomedo.com-landing`. „Nastavi angažman” znači prvi red koji nije „gotovo” u „Stanje lanca” u
`docs/angazman/handoffs/README.md`; prompt je `SN.md`. Sve na stagingu; produkcija (S7) iza vrata.

## Lanac: organizacije, profili, zbirke, fork

Plan od 5. 12. 2026. u `docs/organizacije/` (`TODO.md`, `plan.md`, `decisions.md`, `handoffs/`), grana `organizacije`
u `../logomedo.com-org` (worktree, S1 ga napravi). „Nastavi organizacije” znači prvi red koji nije „gotovo” u
„Stanje lanca” u `docs/organizacije/handoffs/README.md`; prompt je `SN.md`. Staging; produkcija (S10) iza vrata.
