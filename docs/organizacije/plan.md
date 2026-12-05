# Plan: organizacije, profili, prijateljstva, zbirke i fork

Plan od 5. 12. 2026. (sesija S0). Lanac sesija: [handoffs/README.md](handoffs/README.md). Odluke: [decisions.md](decisions.md).
Radna lista: [TODO.md](TODO.md).

## Zašto

Danas svaki logoped vidi i mijenja samo svoje zadatke i bilježnice (docs/rbac/, odluka 8). Iskusna logopedinja želi
složiti **zbirke zadataka** (npr. „Glas R, inicijalno”) koje drugi logopedi pregledaju i **forkaju** u svoj prostor, kao
GitHub repozitorije. Za to treba: javni profil (samo za prijavljene), organizacija kao vlasnik sadržaja (svaki korisnik
ima osobnu, kasnije i dodatne), uloge u organizaciji (Read, Write, Admin), prijateljstva i zahtjevi za pristup.

## Model

```mermaid
erDiagram
  korisnici ||--|| organizacije : "osobna (osobna_korisnik_id)"
  organizacije ||--o{ clanstva : ima
  korisnici ||--o{ clanstva : "uloga read/write/admin"
  organizacije ||--o{ zbirke : posjeduje
  zbirke ||--o{ zbirka_stavke : sadrzi
  zbirka_stavke }o--|| zadaci : "zadatak"
  zbirka_stavke }o--|| biljeznice : "ili bilježnica"
  organizacije ||--o{ zadaci : "org_id (vlasnik)"
  organizacije ||--o{ biljeznice : "org_id (vlasnik)"
  zbirke |o--o{ zbirke : "izvor (fork)"
  zadaci |o--o{ zadaci : "izvor_id (fork, postoji od 0004)"
  korisnici ||--o{ prijateljstva : "zahtjev / prihvaćeno"
  organizacije ||--o{ zahtjevi_clanstva : "zahtjev za pristup"
```

| Pojam | GitHub | LogoMedo |
|---|---|---|
| Profil | `github.com/<user>` | stranica osobne organizacije, samo prijavljeni, `noindex` |
| Organizacija | org | vlasnik zadataka, bilježnica i zbirki; osobna nastaje sama, dodatne kasnije (S8) |
| Uloga | Read / Write / Admin | ista tri; Admin odobrava zahtjeve i mijenja uloge; vrijedi za sve zbirke organizacije |
| Repozitorij | repo | **zbirka**: ime, opis, vidljivost, popis zadataka i bilježnica |
| Vidljivost | private / public | privatno (samo članovi) / prijatelji (članovi + prijatelji vlasnika) / javno (svi prijavljeni) |
| Fork | kopija s oznakom izvora | kopija zadatka ili cijele zbirke u organizaciju gdje imam Write; „kopirano od …”; izvor vidi broj kopija; slike i izgovori se ne kopiraju (zajednički katalog); bez povlačenja izmjena |
| Star / follow | | nema (prijateljstvo je obostrano) |

Pravo „vidi zadatak” = član organizacije koja ga posjeduje **ili** zadatak je u zbirci koju gledatelj smije vidjeti.
Pravo „mijenja zadatak” = Write ili Admin u organizaciji vlasnika. Superadmin i dalje vidi i mijenja sve (rbac odluka 2).
Jedno mjesto pravila: `src/lib/org/pristup.ts` (čisti TS, kao `ovlasti.ts`), SQL upiti dobivaju gotov filtar.

## Tvrdi uvjeti (svaka sesija)

- Ponašanje za postojeće korisnike se ne smije promijeniti dok sami ne podijele nešto: nakon backfilla svatko je Admin
  samo svoje osobne organizacije i vidi točno ono što je vidio prije. Test to drži (S2).
- Ništa novo nije vidljivo bez prijave. Profil, zbirke i fork su iza sesije admina, s `noindex`. Javne bilježnice
  `/b/<slug>` ostaju kakve jesu.
- Profil je **opt-in** (odluka 9): dok korisnik ne uključi „Javni profil” u Postavkama, drugi ga ne nalaze.
- Djeca i rješavanja (`djeca`, `rjesavanja`) nikad ne idu kroz organizaciju ni fork: ostaju vezani uz logopeda.
- E-mail se nikad ne prikazuje drugim korisnicima (rbac revizija 18. 11.): profil pokazuje ime i handle.
- Migracije prvo na stagingu; produkcija samo u S10, iza vrata.

## Sesije

| # | Faza | Paket | Odluke | Gotovo kad |
|---|---|---|---|---|
| S0 | — | Plan | 1–19 | plan, koda nema |
| S1 | F0 | Popis mjesta s `autor_id`/`autorFiltar`, migracija (organizacije, članstva, zbirke, stavke, prijateljstva, zahtjevi, `org_id`, handle) + backfill, `src/lib/org/pristup.ts` s testovima | 100–199 | migracija prolazi na `node:sqlite` i na staging D1; backfill: svaki korisnik ima točno jednu osobnu org i Admin u njoj, svaki zadatak i bilježnica ima `org_id` (upit = 0 bez); `npm test` zeleno, `skipped 0` |
| S2 | F0 | Zadaci i bilježnice čitaju pravo kroz organizaciju (zamjena `autorFiltar` na svim mjestima iz S1 popisa); novi zadatak dobiva `org_id` | 200–299 | test „nepromijenjeno ponašanje” (logoped A ne vidi zadatak B, superadmin sve) zelen na svakoj ruti s popisa; `grep autorFiltar` samo u `pristup.ts`/testovima; staging deploy |
| S3 | F1 | Handle i javni profil: Postavke (handle, javni profil da/ne, kratki opis), stranica organizacije `/admin/o/<handle>`, traženje logopeda | 300–399 | e2e na stagingu: korisnik postavi handle, drugi testni korisnik ga nađe i otvori profil; bez opt-ina 404 |
| S4 | F1 | Zbirke: stvori, uredi, dodaj/makni zadatke i bilježnice, vidljivost, popis na profilu, pregled tuđe zbirke i zadatka samo za čitanje (Dijete rješava, PDF) | 400–499 | e2e: zbirka „javno” vidljiva drugom korisniku, „privatno” 404; čitatelj ne može spremiti (403) |
| — | vrata | Korisnik (i recenzentica) pogleda profil i zbirke na stagingu: nazivi („organizacija”, „zbirka”), raspored | | „da” ili popis izmjena na vrhu `S5.md` |
| S5 | F2 | Prijateljstva: zahtjev, prihvati, odbij, povuci, ukloni; obavijest u aplikaciji; vidljivost „prijatelji” | 500–599 | e2e: zbirka „prijatelji” vidljiva tek nakon prihvaćanja i nestaje nakon uklanjanja |
| S6 | F2 | Zahtjev za pristup organizaciji + članovi: Admin odobrava (bira Read/Write/Admin), mijenja, uklanja; zadnji Admin ne može otići; Write uređuje zadatke organizacije | 600–699 | e2e: Read vidi privatnu zbirku ali ne sprema; Write sprema; uklonjeni član gubi pristup odmah |
| S7 | F3 | Fork zadatka i zbirke (u organizaciju gdje imam Write), „kopirano od”, broj kopija na izvoru, izvor obrisan/privatiziran | 700–799 | e2e: fork javne zbirke s N zadataka daje N novih zadataka s `izvor_id`, izvor pokazuje 1 kopiju; izmjena kopije ne mijenja izvor |
| S8 | F3 | Dodatne organizacije: stvori organizaciju, naziv, handle, članovi kroz S6 | 800–899 | e2e: nova org, zbirka u njoj, drugi korisnik Write kroz zahtjev |
| S9 | F4 | Revizija pristupa (tablica ulaza kao `docs/rbac/2026-11-18-revizija-logoped-alfa.md`), e2e cijelog scenarija na stagingu, `docs/organizacije.md` | 900–949 | revizija bez otvorenih ZATVORITI; e2e scenarij prolazi; dokument napisan |
| — | vrata | Korisnik odobrava produkciju | | „go” na vrhu `S10.md` |
| S10 | F4 | Produkcija: migracije, backfill, deploy, provjera | 950–999 | `wrangler deployments list` = naša verzija; upit backfilla na produkciji = 0 bez `org_id` |

**Procjena:** 10 sesija (S1–S10), dvoja vrata (nakon S4 i prije S10). S5 i S6 ne dijele mnogo, ali obje diraju
`pristup.ts`, pa idu redom. S8 se smije preskočiti ako korisnik kaže da dodatne organizacije još ne trebaju.

**Najrizičnije:** S2 (zamjena filtra vlasništva na ~10 datoteka; propust = tuđi zadatak vidljiv ili izgubljen svoj),
zato ide prije ičeg vidljivog i s testom po ruti. S1 backfill: superadmin možda nema redak u `korisnici` (`korisnikId`
može biti `null`) i stari uvezeni zadaci (`legacy_path`) imaju autora koji nije logoped; S1 to mjeri prije migracije.

**Trošak:** nema AI poziva ni mailova. Fork ne kopira slike ni izgovore pa ne troši kvotu (odluka 6).

## Gdje smo

S0: plan, koda nema. S1 (5. 12.): migracija `0052` (+ backfill) na stagingu, `src/lib/org/` (pristup, handle, osobna
organizacija), popis 54 mjesta u `research/2026-12-05-mjesta-vlasnistva.md`. S2 (5. 12.): zadaci i bilježnice
kroz organizaciju (`pristup.ts` na svim mjestima, `autorFiltar` uklonjen), test po ruti, staging deploy. S3 (5. 12.):
Postavke „Javni profil” (ime profila, opis, opt-in), `/admin/o/<handle>`, traženje `/admin/o`, „Moj profil”; staging. S4 (5. 12.):
zbirke (`/admin/zbirke`, `/admin/o/<handle>/<zbirka>`), čitanje tuđeg zadatka i bilježnice kroz zbirku, javna zbirka samo uz
javan profil (odluka 403); staging. S5 (5. 12.): prijateljstva (`/admin/prijatelji`, gumbi na profilu, broj u traci),
„prijatelji” osobne organizacije = prijatelji vlasnika (odluka 503); staging. S6 (5. 12.): zahtjevi za pristup i članovi
(`/admin/o/<handle>/clanovi`, uloge Čita / Uređuje / Admin, zadnji Admin, broj u traci), filtar organizacije na Zadacima;
staging. S7 (5. 12.): „Kopiraj u svoje” (zadatak, bilježnica, zbirka; `kopije.ts`, `/admin/api/kopiraj`), „Kopirano od”
i broj kopija, migracija 0053; staging. S8 (5. 12.): dodatne organizacije (`/admin/organizacije`, nova, najviše 3, „Radi u
ovoj”), postavke s javnim profilom i brisanjem prazne (`/admin/o/<handle>/postavke`), trenutna organizacija za novi zadatak,
bilježnicu, zbirku i kopiju, migracija 0054; staging. S9 (5. 12.): revizija pristupa (jedan ZATVORITI zatvoren: e-mail autora
članu tuđe organizacije), e2e cijelog scenarija A/B/C na stagingu, `docs/organizacije.md`, priprema za produkciju. Sljedeće: S10.
