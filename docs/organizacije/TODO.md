# TODO: organizacije, profili, prijateljstva, zbirke, fork

Radna lista. Čuva se u repou da napredak preživi između sesija. Označene stavke su gotove i provjerene
(`npm test && npm run check && npm run build` zeleno). Odluke idu u [decisions.md](decisions.md).

Plan po sesijama: [plan.md](plan.md). Handoff po sesiji: [handoffs/](handoffs/).

Legenda: `[x]` gotovo · `[ ]` otvoreno · `[~]` u radu · `(!)` traži korisnika · `→ Sn` planirana sesija

## Već postoji (5. 12. 2026.)

- [x] `zadaci.autor_id`, `biljeznice.autor_id`, `zadaci.izvor_id` (fork, neiskorišten), `zadaci.vidljivost` (neiskorišten)
- [x] RBAC superadmin / logoped (`src/lib/admin/ovlasti.ts`), filtar vlasništva `autorFiltar` (`src/lib/admin/vlasnistvo.ts`)
- [x] Profil u Postavkama: ime, e-mail (`src/lib/admin/profil.ts`)

## F0: model i pristup (ništa vidljivo)

- [x] Popis svih mjesta koja odlučuju o vlasništvu (`autorFiltar`, `autor_id`, `korisnikId` u upitima zadataka i
      bilježnica, `/api/v1`) → `research/` → S1
- [x] Mjerenje: korisnici bez retka (superadmin), zadaci/bilježnice čiji autor nije aktivan logoped, `legacy_path` → S1
- [x] Migracija: `organizacije`, `clanstva`, `zbirke`, `zbirka_stavke`, `prijateljstva`, `zahtjevi_clanstva`,
      `zadaci.org_id`, `biljeznice.org_id`, `korisnici.javni_profil` (handle samo na org, odluka 101), + backfill → S1
      (`0052`, staging 5. 12., provjere 0)
- [x] `src/lib/org/pristup.ts` (`ulogaUOrg`, `smijeVidjeti`, `smijePisati`, filtar za SQL) + tablica testova → S1
- [x] Osobna organizacija nastaje i za novog korisnika (pozivnica, kupon) → S1
- [x] Sva mjesta iz popisa prelaze na `pristup.ts`; novi zadatak/bilježnica dobiva `org_id` → S2
- [x] Test „nepromijenjeno ponašanje” po ruti, `/api/v1` isto → S2 (`src/lib/org/s2-rute.test.ts`, staging `513de5e0`)

## F1: profil i zbirke

- [x] Postavke: handle, „Javni profil”, kratki opis → S3 (provjera imena uživo)
- [x] `/admin/o/<handle>`: profil (ime, opis, javne zbirke), traženje logopeda po imenu/handleu → S3 (`/admin/o`, „Moj profil”, staging `2734c840`)
- [x] Zbirke: stvori/uredi/obriši, stavke (zadaci, bilježnice, redoslijed), vidljivost → S4 (`/admin/zbirke`, `/admin/o/<handle>/<zbirka>`, „Dodaj u zbirku”)
- [x] Tuđi zadatak i bilježnica samo za čitanje (pregled, Dijete rješava, PDF), bez spremanja → S4 (staging `27ce557e`, e2e A/B zelen)
- [x] (!) Vrata: korisnik i recenzentica pregledaju staging → nakon S4 (odobreno unaprijed, odluka 20; popis za pregled na vrhu `S5.md`)

## F2: ljudi

- [x] Prijateljstva: zahtjev, prihvati, odbij, povuci, ukloni, `/admin/prijatelji`, broj u traci → S5 (`prijatelji.ts`, staging `3afcf9f5`)
- [x] Vidljivost „prijatelji” → S5 (osobna: prijatelji vlasnika; dodatna: prijatelji Admina, odluka 503; e2e zelen)
- [x] Zahtjev za pristup organizaciji, Admin odobrava s ulogom, članovi, promjena uloge, uklanjanje, zadnji Admin → S6 (`clanovi.ts`, `/admin/o/<handle>/clanovi`, staging `04c7e993`)
- [x] Write član uređuje zadatke, bilježnice i zbirke organizacije → S6 (e2e zelen; filtar organizacije na Zadacima, organizacija nove zbirke)
- [x] Novi zadatak i bilježnica u izabranoj organizaciji → S8 (trenutna organizacija, kolačić, „Spremi u”, odluka 804)
- [x] ~~(moguće) Admin vidi izmjene bilježnica organizacije u Aktivnosti (609 b)~~ → ne, ostaje osobno (odluka 900, auto)

## F3: fork i organizacije

- [x] Fork zadatka i zbirke, „kopirano od”, broj kopija → S7 (`kopije.ts`, „Kopiraj u svoje”, migracija 0053, staging `029368b0`)
- [x] Nova organizacija (naziv, handle), popis mojih organizacija → S8 (`/admin/organizacije`, najviše 3, migracija 0054, staging `af162335`)
- [x] Postavke i javni profil dodatne organizacije, meko brisanje prazne → S8 (`/admin/o/<handle>/postavke`, odluke 802, 803)

## F4: revizija i produkcija

- [x] Revizija ulaza (tablica kao rbac 18. 11.) bez otvorenih ZATVORITI → S9 (`research/2026-12-05-revizija.md`, 1 zatvoren)
- [x] e2e scenarij na stagingu, `docs/organizacije.md` → S9 (64/64, staging `249ccbc6`)
- [x] (!) Vrata: „go” za produkciju → prije S10 (odobreno unaprijed, odluka 20; uvjet ispunjen, vrh `S10.md`)
- [x] Produkcija: migracije, deploy, provjera backfilla → S10 (odluke 950–952)
- [x] Ručna provjera na produkciji iza prijave (passkey, korisnik) → S10 (odluka 953, bez razlike)
