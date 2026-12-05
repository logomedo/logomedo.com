# Handoffi: organizacije, profili, zbirke, fork (S1–S10)

Plan je u `docs/organizacije/plan.md`, odluke u `docs/organizacije/decisions.md`, radna lista u `docs/organizacije/TODO.md`.
„Nastavi organizacije” (ili „nastavi zbirke / fork”) znači prvi red koji nije „gotovo” u „Stanje lanca”; prompt je
`SN.md`. Lanac se može vrtjeti i kroz `/todo-plan-exec docs/organizacije/handoffs`.

## Lanac

1. Sesija N počinje iz `docs/organizacije/handoffs/SN.md` i radi svoj paket po pravilima ispod.
2. Na kraju: označi `SN` u „Stanje lanca” (commit, testovi, napomena) i stavke u `TODO.md`; ako je naučila nešto što
   mijenja kasnije pakete, uredi `S(N+1).md` (nedovršeno ide na **vrh**); u `S(N+1).md` upiše polazni commit i brojke
   testova; `/wrap-up` uzima **sadržaj `S(N+1).md`** kao handoff (`~/.claude/handoffs/logomedo.com/`).
3. Bez konteksta usred paketa: nastavak je opet `SN`, s ostatkom na vrhu. Broj se ne povećava.
4. **Vrata:** (a) nakon S4 korisnik (i recenzentica) pregledaju profil i zbirke na stagingu; S5 ne počinje bez
   njihova „da” ili popisa izmjena (pitanje na vrhu `S5.md`). (b) S10 (produkcija) ne počinje bez korisnikova „go”
   (pitanje na vrhu `S10.md`).

**Odgovoreno unaprijed (5. 12. 2026.):** korisnik je oba vrata i S8 odobrio unaprijed („sve autonomno do kraja na
produkciju”); odgovori su na vrhu `S5.md`, `S8.md` i `S10.md`. Lanac staje samo na neuspjeloj provjeri, na uvjetu u
`S10.md` ili na passkeyu.

Handoff se mijenja samo prema naprijed.

## Stanje lanca

| Sesija | Paket | Stanje | Commit | Testovi | Napomena |
| --- | --- | --- | --- | --- | --- |
| S0 | Plan | gotovo | 326f1dc | 487 | plan, koda nema; odluke 1–19 |
| S1 | Popis mjesta, migracija + backfill, `pristup.ts` | gotovo | 032760d | 543 | 0052 na stagingu, provjere 0; 54 mjesta za S2; kod nije deployan; odluke 100–108 |
| S2 | Zadaci i bilježnice kroz organizaciju | gotovo | b27e921 | 560 | autorFiltar uklonjen, test po ruti; staging `513de5e0`, ručna provjera bez razlike; odluke 200–212 |
| S3 | Handle i javni profil | gotovo | 5e492fb | 570 | Postavke, `/admin/o/<handle>`, `/admin/o`, „Moj profil”; staging `2734c840`, e2e curl A/B zelen; odluke 300–305 |
| S4 | Zbirke, čitanje tuđeg | gotovo | 2891c41 | 585 | `/admin/zbirke`, zbirka, čitanje kroz zbirku (403 na POST); javna samo uz javan profil (403, auto); staging `27ce557e`, e2e A/B zelen; odluke 400–408 |
| S5 | Prijateljstva | gotovo | b74e606 | 594 | `prijatelji.ts`, `/admin/prijatelji`, gumbi na profilu, broj u traci; „prijatelji” osobne = prijatelji vlasnika (503); staging `3afcf9f5`, e2e A/B zelen; odluke 500–505 |
| S6 | Članstva i zahtjevi za pristup | gotovo | 16cb5a3 | 603 | `clanovi.ts`, `/admin/o/<handle>/clanovi`, „Zatraži pristup” na profilu, broj na „Moj profil”; Write/Read bez novog pravila; aktivnost kao prije (609, auto); staging `04c7e993`, e2e A/B zelen; odluke 600–610 |
| S7 | Fork | gotovo | 0bae304 | 613 | `kopije.ts`, „Kopiraj u svoje” na zadatku, bilježnici, zbirci; jedan batch (skupni INSERT, do 500 zadataka), dvostruki klik u SQL-u (60 s); migracija 0053 (`biljeznice.izvor_id`); staging `029368b0`, e2e N = 5 zelen; odluke 700–706 |
| S8 | Dodatne organizacije | gotovo | d7d0f5f | 621 | `organizacije.ts`, `/admin/organizacije` (nova, najviše 3, „Radi u ovoj”), `/admin/o/<handle>/postavke` (javni profil opt-in, 802 auto; brisanje samo prazne); trenutna organizacija (kolačić) za zadatak, bilježnicu, zbirku i kopiju; migracija 0054; staging `af162335`, e2e zelen; odluke 800–806 |
| S9 | Revizija, e2e, dokument | gotovo | 845e97b | 623 | revizija: 1 ZATVORITI (e-mail autora članu tuđe org) zatvoren, 0 otvorenih; e2e A/B/C 64/64 na stagingu `249ccbc6`; `docs/organizacije.md`; uvjet za S10 ispunjen; 609 a (900, auto); odluke 900–903 |
| S10 | Produkcija | čeka odgovor | 09c3d17 | 623 | migracije 0052–0054 na produkciji, provjere 0; `main` = `09c3d17`, deploy `20915a1a`; ručna provjera: preglednik (Claude in Chrome) nije spojen (pitanje na vrhu `S10.md`); odluke 950–952 |

## Zajednička pravila (svaka sesija)

- **Radna kopija:** `/Users/ms/git/logomedo/logomedo.com-org`, grana `organizacije` (S1 je napravi iz `origin/main`
  kao `git worktree`). Git uvijek s `git -C /Users/ms/git/logomedo/logomedo.com-org`. `/Users/ms/git/logomedo/logomedo.com`
  (`main`) i `logomedo.com-landing` su radne kopije drugih sesija i lanac ih ne dira.
- **Polazak:** `git fetch && git rebase origin/main`, pa `npm test && npm run check && npm run build` i jedna rečenica
  da je zeleno. Ako nije, prvo to popravi.
- **Grane i deploy:** commit na `organizacije`, push `organizacije`. Staging: `npm run deploy:staging` (staging naredbe
  uvijek `--env staging`, `docs/staging.md`); prije deploya `wrangler deployments list --env staging`, jer i druge
  sesije deployaju staging, a poslije javi koju si verziju pregazio. Migracije na stagingu:
  `CLOUDFLARE_ACCOUNT_ID=7dc7167b7e2e00923bfa7cd697df14e4 npx wrangler d1 migrations apply logomedo-staging --remote --env staging`.
  Produkcija (`main`, `npm run deploy`, migracije na `logomedo`) **samo u S10**, migracije prije deploya (docs/admin.md).
- **Brojevi migracija:** prije nove migracije `git ls-tree origin/main migrations/ | tail -3` (paralelne sesije
  dodaju svoje); uzmi sljedeći slobodan broj u trenutku rebasea. Ako `main` u međuvremenu dobije isti broj,
  preimenuj svoju prije merge-a (staging `d1_migrations` tada popraviti ručno i zapisati).
- **Opseg:** `src/lib/org/`, `src/lib/admin/vlasnistvo.ts`, `src/lib/zadaci/baza.ts` i rute zadataka i bilježnica
  (samo filtar i `org_id`), `src/lib/admin/profil.ts` i Postavke (handle, javni profil), nove stranice pod
  `src/pages/admin/o/`, `/admin/zbirke`, `/admin/prijatelji`, traka (`src/lib/admin/navigacija.ts`), nove migracije,
  mjesta gdje nastaje korisnik (pozivnica, kupon) za osobnu organizaciju. Katalog, AI, Uprava, naplata se ne diraju.
- **Pristup samo kroz `src/lib/org/pristup.ts`.** Nijedna ruta ne piše svoje pravilo; svaka nova ruta dobiva test
  „tuđe = 404, čitatelj ne piše = 403”.
- **Javni repo:** nikakvi stvarni e-mailovi, imena, handleovi stvarnih ljudi, sadržaj zadataka, ključevi ni secreti u
  gitu, fixtureima, `research/` ni commit porukama. Brojke samo zbirno. Fixturei koriste `primjer.test`.
- **Tekstovi u UI-ju:** hrvatski, kratko, bez tehničkog žargona („Zbirka”, „Kopiraj u svoje”, „Zatraži pristup”;
  ne „fork”, „repo”, „scope”). Imena u kodu hrvatska.
- **Orkestracija:** Opus 5.5 subagenti, `effort` eksplicitno (`high` kod, `medium` čitanje), najviše 2 paralelno;
  Fable samo uz korisnikov izričit pristanak. Agenti ne diraju `docs/organizacije/TODO.md`, `plan.md` ni handoffe.
- **Testovi:** bez mreže, svježa D1 po testu (`src/lib/test/d1.ts`), `skipped 0`; vrijeme se ubacuje (`sada`).
- **Podaci:** staging D1 je kopija produkcije; čitati smiješ, backfill na stagingu je dio paketa. Produkcijsku D1
  dira samo S10.
- **Browser** (e2e na stagingu): Brave, `ms@ff.hr`, po `~/.claude/CLAUDE.md`; prijava na staging po memoriji
  projekta (Access gumb, passkey). Drugi testni korisnik kroz pozivnicu na +alias (staging mail pušta samo njih).
- **Brojke s naredbom**, odluke u svom bloku, commit svakog zelenog koraka, ~150k konteksta zatvori sesiju. Bez
  Monitora za napredak. Istraživanja u `docs/organizacije/research/YYYY-MM-DD-*.md`.
