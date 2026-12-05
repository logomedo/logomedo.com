# Organizacije, profili, zbirke i kopije

Logopedi dijele zadatke i bilježnice kao na GitHubu: svaki korisnik ima **osobnu organizaciju** (ujedno njegov
profil), organizacija posjeduje zadatke, bilježnice i **zbirke**, a drugi ih vide kroz zbirke, prijateljstvo ili
članstvo i mogu ih **kopirati u svoje**. Sve je iza prijave admina, s `noindex`. Plan i odluke: `docs/organizacije/`
(`plan.md`, `decisions.md`); revizija pristupa: `docs/organizacije/research/2026-12-05-revizija.md`.

## Pojmovi

| Pojam | Što je | U UI-ju |
|---|---|---|
| Organizacija | vlasnik sadržaja (`zadaci.org_id`, `biljeznice.org_id`, `zbirke.org_id`) | „Organizacija” |
| Osobna organizacija | nastaje sama za svakog korisnika (backfill, pozivnica, kupon); ne briše se i ne napušta; vlasnik je Admin | „Moj profil” |
| Dodatna organizacija | stvara je korisnik (najviše 3, superadmin bez ograničenja), stvaratelj je Admin | „Organizacije” |
| Ime u adresi (handle) | `a-z`, `0-9`, `-`, 3–30 znakova, jedinstveno za sve organizacije; privremeno `k<id>` dok ga korisnik ne izabere | `@ana-k` |
| Profil | stranica organizacije `/admin/o/<handle>`: ime, opis, zbirke koje gledatelj smije vidjeti | „Javni profil” |
| Uloga | `read` / `write` / `admin` u tablici `clanstva`, vrijedi za sve zbirke organizacije | „Čita” / „Uređuje” / „Admin” |
| Zbirka | popis zadataka i bilježnica iste organizacije s vidljivošću | „Zbirka” |
| Vidljivost | `privatno` (članovi), `prijatelji` (+ prijatelji vlasnika osobne / Admina dodatne), `javno` (svi prijavljeni, ali samo dok je profil javan) | „Privatno”, „Prijatelji”, „Javno” |
| Prijateljstvo | obostrano: zahtjev → prihvati / odbij; otvara samo zbirke „prijatelji”, ne daje članstvo | „Prijatelji” |
| Zahtjev za pristup | korisnik koji vidi profil traži članstvo; Admin odobrava s ulogom ili odbija | „Zatraži pristup” |
| Kopija | novi zadatak / bilježnica / zbirka u organizaciji gdje uređujem, s `izvor_id`; slike i izgovori se ne kopiraju (zajednički katalog) | „Kopiraj u svoje”, „Kopirano od” |
| Trenutna organizacija | kolačić `lm_org`: zadani izbor za novi zadatak, bilježnicu, zbirku i kopiju. **Nije pravo**: svaka ruta ponovno provjerava članstvo | „Radi u ovoj” |

## Pravila pristupa

Jedino mjesto pravila je `src/lib/org/pristup.ts` (čisti TS), gledatelja (članstva, prijatelji) puni
`src/lib/org/baza.ts` (`ucitajGledatelja`) **po zahtjevu**, pa uklonjen član ili prijatelj gubi pristup odmah.

- **Vidi zadatak ili bilježnicu**: član organizacije vlasnika, ili je stavka zbirke koju smije vidjeti (tada samo za
  čitanje: pregled, „Dijete rješava”, PDF). Izvan zbirke ga vide samo članovi.
- **Mijenja**: Write ili Admin u organizaciji vlasnika. `autor_id` ostaje onaj tko je napravio.
- **Upravlja** (članovi, zahtjevi, uloge, postavke, brisanje): Admin. Vlasnik osobne uvijek ostaje Admin;
  organizacija ne smije ostati bez aktivnog Admina (čuvar u SQL-u).
- **Profil** je opt-in: drugi ga nalaze i vide tek kad vlasnik uključi „Javni profil” i izabere ime u adresi
  (osobna: Postavke; dodatna: postavke organizacije, `organizacije.javni`). Inače ga vide samo članovi, prijatelji i
  superadmin; ostalima je 404, isto kao nepostojeći.
- **Nepostojeće i nedopušteno izgledaju isto (404)**; tko vidi, a pokuša pisati, dobiva 403.
- **Superadmin** vidi i mijenja sve, a nije član tuđih organizacija.
- **E-mail drugog korisnika se nikad ne prikazuje** ni u HTML-u ni u JSON-u: ime, a bez imena ime u adresi.
  `autor` (e-mail) iz upita zadataka i bilježnica dobiva samo superadmin.
- Djeca i rješavanja ne idu kroz organizacije ni kopije: ostaju vezani uz logopeda.
- `/api/v1` (aplikacija) i javne bilježnice `/b/<slug>` rade kao prije.

## Rute

| Ruta | Što |
|---|---|
| `/admin/o` | traženje javnih profila (ime ili ime u adresi) |
| `/admin/o/ja` | moj profil (ili članovi, dok čeka zahtjev za pristup) |
| `/admin/o/<handle>` | profil organizacije; „Dodaj prijatelja”, „Zatraži pristup” |
| `/admin/o/<handle>/<zbirka>` | zbirka: stavke; Write uređuje, dodaje, slaže, briše i vraća |
| `/admin/o/<handle>/clanovi` | članovi (vide ih članovi), zahtjevi i uloge (Admin), „Napusti”; POST i za zatraži/povuci s profila |
| `/admin/o/<handle>/postavke` | naziv, ime u adresi, opis, „Javni profil”, brisanje (samo dodatna, samo Admin) |
| `/admin/organizacije` | moje organizacije, „Nova organizacija”, „Radi u ovoj” |
| `/admin/zbirke` | moje zbirke i zbirke organizacija gdje sam član, nova zbirka, obrisane |
| `/admin/prijatelji` | dolazni i poslani zahtjevi, prijatelji |
| `/admin/postavke#javni-profil` | javni profil osobne organizacije |
| `POST /admin/api/kopiraj` | „Kopiraj u svoje” (`vrsta`, `id`, `org`) |
| `GET /admin/api/handle?h=` | provjera imena u adresi uživo |

Sve POST rute prolaze CSRF provjeru (`Origin`) u `src/middleware.ts`.

## Dodatne organizacije

- **Nova**: naziv (2–80), ime u adresi (prazno = iz naziva), opis; stvaratelj je Admin i ona odmah postaje trenutna.
  Najviše 3 po korisniku (`DODATNIH_MAX`, broje se one koje je on stvorio).
- **Postavke**: samo Admin; „Javni profil” je zadano isključen. Uključen: profil vide svi prijavljeni, nalazi se u
  traženju, „Javno” zbirke se vide, stranci mogu zatražiti pristup.
- **Brisanje**: meko, samo Admin, samo **prazna** organizacija (bez zadataka, bilježnica i zbirki; uvjet i u samom
  UPDATE-u), uz upis imena u adresi. Ime ostaje zauzeto. Vratiti je može samo superadmin ručno u bazi.
  Osobna se ne briše.
- **Trenutna organizacija**: izbor pri stvaranju i kopiji postaje trenutna; „Radi u ovoj” je mijenja izravno.
  Tuđi ili zastarjeli id u kolačiću se tiho zanemari (osobna).

## Kopije

Jedan D1 batch (`src/lib/org/kopije.ts`), do 500 zadataka po kopiji. Zadatak: aktivna verzija izvora kao verzija 1,
privatno. Bilježnica: `javna = 0`, nova poveznica `<izvor>-kopija`. Zbirka: privatna, stavke istim redom. Dvostruki
klik u 60 s vodi na postojeću kopiju. „Kopirano od” ima poveznicu samo dok gledatelj vidi izvor; izvor pokazuje broj
kopija.

## Baza

Migracije `0052_organizacije.sql` (tablice `organizacije`, `clanstva`, `zbirke`, `zbirka_stavke`, `prijateljstva`,
`zahtjevi_clanstva`, `org_id` na zadacima i bilježnicama, `korisnici.javni_profil`, backfill osobnih organizacija),
`0053_kopije.sql` (`biljeznice.izvor_id`), `0054_dodatne_organizacije.sql` (`organizacije.autor_id`, `javni`).
`zadaci.vidljivost` je zastario (vidljivost nosi zbirka).

Provjera backfilla:

```sql
SELECT (SELECT COUNT(*) FROM zadaci WHERE org_id IS NULL) AS zadaci_bez_org,
       (SELECT COUNT(*) FROM biljeznice WHERE org_id IS NULL) AS biljeznice_bez_org,
       (SELECT COUNT(*) FROM korisnici k WHERE NOT EXISTS
          (SELECT 1 FROM organizacije o WHERE o.osobna_korisnik_id = k.id)) AS korisnici_bez_osobne;
```

## Testovi

`src/lib/org/*.test.ts`: tablica pravila (`pristup.test.ts`), „nepromijenjeno ponašanje” po ruti (`s2-rute.test.ts`),
po jedan paket po sesiji (`s3`–`s9`). e2e na stagingu je opisan u odlukama 108, 212, 305, 408, 505, 610, 706, 806 i 903.
