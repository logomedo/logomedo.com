# Mjesta vlasništva zadataka i bilježnica (S1, 5. 12. 2026.)

Popis svih mjesta u kodu koja danas odlučuju tko vidi ili mijenja zadatak (`zadaci`) ili bilježnicu
(`biljeznice`, `biljeznica_zadaci`), da S2 svako zamijeni pravom po `org_id` iz `src/lib/org/pristup.ts`.

Napravljeno ovim grepovima (bez `*.test.ts`), pa pozivatelji svake funkcije iz `baza.ts` i `biljeznice.ts`:

```sh
grep -rn "autorFiltar\|AutorFiltar\|autor_id\|korisnikId" src | grep -v '\.test\.ts'
grep -rn "FROM zadaci\|UPDATE zadaci\|INTO zadaci\|FROM biljeznice\|UPDATE biljeznice\|INTO biljeznice\|biljeznica_zadaci\|JOIN zadaci\|JOIN biljeznice\|zadatak_verzije\|rjesavanj" src
grep -rn "import .*from .*\(zadaci/baza\|biljeznice\)\"" src
```

Linije su sa stanja grane `organizacije` na commitu `75ede39`.

## Popis

### Knjižnica (`src/lib/zadaci/baza.ts`, `src/lib/biljeznice.ts`)

| # | datoteka:linija | funkcija / ruta | čita / piše | kako danas odlučuje (filtar, tko vidi) | S2: što zamijeniti |
|---|---|---|---|---|---|
| 1 | src/lib/zadaci/baza.ts:38 | `korisnikId(email)` | čita (i piše `korisnici` za superadmina) | Nije filtar: e-mail → `korisnici.id`, koji pozivatelji upisuju u `autor_id`. Superadminu lijeno stvara redak | Ostaje (autor i dalje postoji). Uz njega pozivatelj mora znati i aktivnu organizaciju za upis `org_id` |
| 2 | src/lib/zadaci/baza.ts:100-102 | `SQL_ZADATAK` | čita | `JOIN korisnici k ON k.id = z.autor_id` (INNER) daje `autor` (e-mail) za stupac superadmina; broji `rjesavanja` svih logopeda | JOIN ostaje za prikaz autora; dodati `z.org_id` (i po potrebi naziv organizacije) u SELECT. Filtar ide u WHERE pozivatelja |
| 3 | src/lib/zadaci/baza.ts:107 | `popis(autor)` | čita | `(?1 IS NULL OR z.autor_id = ?1)`, `obrisan_at IS NULL` | `(?1 IS NULL OR z.autor_id = ?1)` → org filtar iz pristup.ts (`z.org_id IN (skup org_id)`, superadmin bez filtra) |
| 4 | src/lib/zadaci/baza.ts:112 | `zadatak(id, autor)` | čita | `id = ?1 AND (?2 IS NULL OR z.autor_id = ?2)`; tuđi = `null` (404) | Isto: org filtar (čitanje = Read u org). Tuđi i dalje `null` |
| 5 | src/lib/zadaci/baza.ts:121 | `stvori(autorId, …)` | piše | `INSERT INTO zadaci (autor_id, …)` bez ikakve provjere; `org_id` se ne upisuje | Dodati parametar `orgId` i upis `org_id`; pozivatelj ga uzima iz pristup.ts i provjerava smijePisati (Write/Admin) u toj org |
| 6 | src/lib/zadaci/baza.ts:132-151 | `spremi(id, x, autor)` | čita + piše | Provjera u SELECT-u `(?2 IS NULL OR autor_id = ?2)`; sam `UPDATE zadaci … WHERE id = ?` (146) i upis `zadatak_verzije` nemaju filtra, oslanjaju se na raniji SELECT | SELECT → org filtar s pravom pisanja (smijePisati: Write/Admin). UPDATE može ostati po `id` jer je provjera prije |
| 7 | src/lib/zadaci/baza.ts:154, 159-166 | `obrisi(id, autor)` → `obrisiVise(ids, autor)` | piše (meko brisanje) | `WHERE id IN (json) AND (?2 IS NULL OR autor_id = ?2)` | → `org_id IN (skup org_id gdje smijePisati)` (pisanje: Write/Admin) |
| 8 | src/lib/zadaci/baza.ts:169-171 | `vrati(id, autor)` | piše | `(?2 IS NULL OR autor_id = ?2)` | → org filtar s pravom pisanja |
| 9 | src/lib/zadaci/baza.ts:176-180 | `obrisani(autor)` | čita (koš) | `(?1 IS NULL OR autor_id = ?1)` | → org filtar (koš organizacije; odlučiti vidi li Read-član koš ili samo Write) |
| 10 | src/lib/biljeznice.ts:26 | `SQL_B` (tip `Biljeznica`, 19-21) | čita | Ne bira ni `autor_id` ni `org_id`; vlasništvo se gleda samo u WHERE pozivatelja | Dodati `org_id` u SELECT i tip, ako ga S2 treba (npr. za pisanje ili prikaz) |
| 11 | src/lib/biljeznice.ts:31-38 | `popis(autor)` | čita | `JOIN korisnici k ON k.id = b.autor_id`, `(?1 IS NULL OR b.autor_id = ?1)` | `(?1 IS NULL OR b.autor_id = ?1)` → org filtar iz pristup.ts (skup org_id) |
| 12 | src/lib/biljeznice.ts:41-42 | `poId(id, autor)` | čita | `id = ?1 AND (?2 IS NULL OR autor_id = ?2)`; „sve akcije na bilježnici idu kroz ovo” | → org filtar (čitanje); pozivatelji koji pišu dodatno smijePisati |
| 13 | src/lib/biljeznice.ts:43 | `poSlugu(s)` | čita | Bez filtra: slug je globalan | Ne dirati filtar (javni put i jedinstvenost sluga), vidi #16, #35, #37 |
| 14 | src/lib/biljeznice.ts:46-55 | `zadaciBiljeznice(id)` | čita | Bez filtra po zadatku: vraća sve zadatke u bilježnici, i tuđe, samo `obrisan_at IS NULL`. Pozivatelj mora već imati pravo na bilježnicu | Ne dodavati filtar (javna bilježnica mora pokazati sve). Provjeriti da svi pozivatelji imaju pravo na bilježnicu (#25, #37, #38) |
| 15 | src/lib/biljeznice.ts:57, 85, 91, 104 | `podaci(b)`, `tekstoviBiljeznice(b)`, `stanjeSlika(b)`, `generirajSlike(b, email)` | čita (`generirajSlike` piše red generiranja) | Bez filtra: primaju gotovu `Biljeznica` koju je pozivatelj dobio kroz `poId` ili `poSlugu` | Ne dirati; pravo ostaje na pozivatelju |
| 16 | src/lib/biljeznice.ts:110-120 | `provjeriPolja(x, id)` | čita | `poSlugu` globalno; poruka greške vraća **naslov** tuđe bilježnice („Poveznica … je već zauzeta („naslov”)”), i nejavne | Slug ostaje globalan; naslov tuđe (izvan svojih org) bilježnice ne pokazivati. S2 ili zaseban popravak |
| 17 | src/lib/biljeznice.ts:122-130 | `nova(email, x)` | piše | `INSERT … autor_id = korisnikId(email)`, bez `org_id` | Dodati `org_id` (aktivna org iz pristup.ts) i provjeru smijePisati u toj org |
| 18 | src/lib/biljeznice.ts:138-144 | `obrisi(id, email, autor)` | piše | `vlastita = "id = ?1 AND (?2 IS NULL OR autor_id = ?2)"` u DELETE stavki i bilježnice; zapis u aktivnost s `tko = email` | `vlastita` → org filtar s pravom pisanja (Write/Admin) |
| 19 | src/lib/biljeznice.ts:146-164 | `spremi(id, email, x, autor)` | čita + piše (`biljeznice`, `biljeznica_zadaci`) | `vlastita` za UPDATE/DELETE; **dodavanje zadatka** (158-160): `?2 IS NULL OR (b.autor_id = ?2 AND (z.autor_id = ?2 OR z.id IN bili))`: logoped dodaje samo svoj zadatak ili onaj koji je već bio u bilježnici; superadmin bilo koji | `vlastita` → org filtar s pravom pisanja; uvjet zadatka → `z.org_id IN (skup org_id koje korisnik smije čitati)` ILI već bio u bilježnici. Odluka: smije li zadatak iz org A ući u bilježnicu org B (javna /b/ ga tada izlaže) |
| 20 | src/lib/biljeznice.ts:186-223 | `napraviBozicnu(email)` | piše | `stvori(autor, …)` ×3 i `INSERT INTO biljeznice (…, autor_id)` + izravni `INSERT INTO biljeznica_zadaci` (221) bez provjere | Dodati `org_id` na sva tri zadatka i bilježnicu; provjera smijePisati |

### Admin stranice

| # | datoteka:linija | funkcija / ruta | čita / piše | kako danas odlučuje (filtar, tko vidi) | S2: što zamijeniti |
|---|---|---|---|---|---|
| 21 | src/pages/admin/zadaci/index.astro:9, 14, 15, 19, 53 | `/admin/zadaci` (popis, kvačice „Obriši odabrane”, „Vrati” iz koša) | čita + piše | `autorFiltar(admin)` → `popis`, `obrisiVise`, `vrati`, `obrisani`; stupac autora samo kad `autor === null` | `autorFiltar` → filtar iz pristup.ts; brisanje/vraćanje smijePisati; uvjet stupca autora (`autor === null`) prepisati (npr. prikaz autora članovima org) |
| 22 | src/pages/admin/zadaci/[id]/index.astro:42 | `/admin/zadaci/<id>` (urednik, GET i POST zvukova) | čita (POST zvukova piše red izgovora) | `nadji(id, autorFiltar(admin))`; tuđi = 404; `novi` je nacrt bez baze | → org filtar (Read za prikaz). Urednik za Read-člana: samo čitanje ili 403 na spremanje (#29) |
| 23 | src/pages/admin/zadaci/[id]/dijete.astro:18 | `/admin/zadaci/<id>/dijete` („Dijete rješava”) | čita | `nadji(id, autorFiltar(admin))`; POST nacrt se ne sprema; rješavanje se ne sprema u `rjesavanja` | → org filtar (Read) |
| 24 | src/pages/admin/biljeznice/index.astro:21, 25, 32, 93 | `/admin/biljeznice` (popis, „nova”, „božićna”) | čita + piše | `popis(autorFiltar)`; `nova(email)` i `napraviBozicnu(email)` bez filtra (stvaraju za sebe); autor u stupcu samo superadminu | `popis` → org filtar; `nova`/`napraviBozicnu` dobivaju `org_id` i smijePisati (#17, #20) |
| 25 | src/pages/admin/biljeznice/[id].astro:14-16, 24, 28, 32, 49, 61 | `/admin/biljeznice/<id>` (uredi, generiraj slike, zvukovi, obriši, spremi) | čita + piše | `poId(id, autor)` → 404 za tuđu, pa sve akcije na `b`; `obrisi`/`spremi` opet s `autor`; `zadaciBiljeznice(id)` bez filtra; birač zadataka `sviZadaci(autor)` = samo svoji | `poId` → org filtar (Read); akcije generiraj/zvukovi/obriši/spremi → smijePisati; birač `sviZadaci(autor)` → zadaci iz org koje korisnik smije dodati (isti skup kao uvjet u #19) |
| 26 | src/pages/admin/predlosci.astro:3, 75, 106 | `/admin/predlosci` | čita katalog | Nije vlasništvo: `zaListic`, `logopedskiMod`, `podrucja`; forme idu na `/admin/zadaci/novi` (nacrt u localStorage, u bazu tek na „Spremi” kroz #28) | Ne dirati |
| 27 | src/pages/admin/situacije.astro:47, 70, 80, 90 | `/admin/situacije` (pozadine) | čita + piše `pozadine` | Nije vlasništvo zadataka: `korisnikId` za `pozadine.autor_id`; `koristi()` broji zadatke globalno (#50) | Ne dirati (pozadine su katalog) |

### Admin API

| # | datoteka:linija | funkcija / ruta | čita / piše | kako danas odlučuje (filtar, tko vidi) | S2: što zamijeniti |
|---|---|---|---|---|---|
| 28 | src/pages/admin/api/zadatak/index.ts:22, 24 | `POST /admin/api/zadatak` (prvo spremanje nacrta) | piše | `stvori(korisnikId(email), …)` pa **`spremi(id, x, null)`**: `null` = superadmin filtar, namjerno jer je zadatak upravo nastao | `stvori` dobiva `org_id` (aktivna org) + smijePisati; `spremi(id, x, null)` zamijeniti nečim što ne zaobilazi pristup (npr. `stvori` upisuje i stil/okvir, ili interni put bez filtra koji nije izvezen) |
| 29 | src/pages/admin/api/zadatak/[id].ts:10, 14, 20 | `POST /admin/api/zadatak/<id>` (spremanje iz urednika, `akcija=obrisi`) | piše | `autorFiltar(admin)` → `spremi`, `obrisi`; tuđi = 404 | → filtar s pravom pisanja (smijePisati: Write/Admin); Read-član 403 ili 404 |
| 30 | src/pages/admin/api/aktivnost/index.ts:16 | `GET /admin/api/aktivnost` (dnevnik) | čita `aktivnost` | `aktivnostFiltar` = **e-mail** (`a.tko = email`), ne `autor_id` | Odlučiti: vidi li član promjene bilježnica svoje org koje su radili drugi. Ako da, filtar po `org_id` bilježnice umjesto `tko` |
| 31 | src/pages/admin/api/aktivnost/[id].ts:17-25 | `POST /admin/api/aktivnost/<id>` (Poništi/Vrati) | piše | Bez `katalog.uredivanje`: samo grupe s tablicama iz `LOGOPED_VRACA` (`smijeVratitiGrupu`); zatim `vrati(…, aktivnostFiltar)` = cijela grupa mora imati `tko = email` | Uz org: provjeriti smijePisati na bilježnici (`redak_id`) umjesto (ili uz) `tko = email`, vidi #43 |

### /api/v1 (mobilna aplikacija)

| # | datoteka:linija | funkcija / ruta | čita / piše | kako danas odlučuje (filtar, tko vidi) | S2: što zamijeniti |
|---|---|---|---|---|---|
| 32 | src/pages/api/v1/admin/zadaci.ts:8 | `GET /api/v1/admin/zadaci` | čita | `popis(null)`: svi zadaci; ruta samo za app ulogu `admin` (#36) | Ostaje `null` dok je app samo za superadmina; kad app dobije logopede → org filtar iz sesije aplikacije |
| 33 | src/pages/api/v1/admin/zadaci/[id].ts:12 | `GET /api/v1/admin/zadaci/<id>` | čita | `zadatak(id, null)` | Isto kao #32 |
| 34 | src/pages/api/v1/admin/biljeznice.ts:9 | `GET /api/v1/admin/biljeznice` | čita | `popis(null)`; e-mail autora se reže iz odgovora | Isto kao #32 (paziti da novi `org_id`/naziv org ne iscuri ako nije potreban) |
| 35 | src/pages/api/v1/admin/biljeznice/[slug].ts:13-15 | `GET /api/v1/admin/biljeznice/<slug>` | čita | `poSlugu` bez filtra i **bez provjere `javna`** (admin vidi i nejavne) | Isto kao #32; ako app dobije logopede, dodati org filtar ili `javna=1` |
| 36 | src/lib/app/api.ts:16-19; src/lib/app/sesija.ts:16; src/middleware.ts:157 | `admin(ctx)`, `uloga(email)`, prefiks `/api/v1/admin/` | – | App uloga `admin` = e-mail u `ADMIN_EMAILS` (superadmin); logoped nema app sesiju s ulogom | Ne dirati u S2; zapisati da #32-35 ovise o tome |

### Javno (`/b`, ispis)

| # | datoteka:linija | funkcija / ruta | čita / piše | kako danas odlučuje (filtar, tko vidi) | S2: što zamijeniti |
|---|---|---|---|---|---|
| 37 | src/pages/b/[slug].astro:7-9 | `/b/<slug>` (igra) | čita | `poSlugu` + `b.javna` (inače 404), pa `podaci(b)` sa svim zadacima bilježnice bez obzira na autora | Ostaje javno po `javna=1`, ne dirati |
| 38 | src/pages/b/[slug]/ispis.astro:16-18 | `/b/<slug>/ispis` (HTML ispis i PDF) | čita | Isto kao #37 | Ostaje javno po `javna=1`, ne dirati |
| 39 | src/lib/pdf/model.ts, ispis-pdf.ts, preglednik.ts | PDF u pregledniku | – | Nema pristupa bazi; dobiva podatke od #38 ili iz urednika (#22) | Nije vlasništvo, ne dirati |

### Aktivnost (Poništi/Vrati)

| # | datoteka:linija | funkcija / ruta | čita / piše | kako danas odlučuje (filtar, tko vidi) | S2: što zamijeniti |
|---|---|---|---|---|---|
| 40 | src/lib/aktivnost.ts:12, 29-30 | `Tablica`, snimak `biljeznice` | čita | Snimak bilježnice nosi i popis `zadaci` (id-jevi iz `biljeznica_zadaci`). Tablica `zadaci` **nije** u `Tablica`: izmjene zadataka se ne bilježe | Uz org: razmisliti treba li snimak nositi `org_id` (premještanje bilježnice između org) |
| 41 | src/lib/aktivnost.ts:108-125 | `popis(f, samo)` | čita | `samo` = e-mail: `a.tko = ?7` i bez tablica administracije; `LEFT JOIN biljeznice` samo za naslov | Vidi #30 |
| 42 | src/lib/aktivnost.ts:129-131 | `autori(samo)` | čita | Uz `samo` vraća samo taj e-mail | Vidi #30 |
| 43 | src/lib/aktivnost.ts:146-155, 196-208 | `vrati(zapisId, smjer, tko, samo)` | piše `biljeznice`, `biljeznica_zadaci` | Pravo: svi zapisi grupe imaju `tko = samo` (e-mail). Zatim `UPDATE biljeznice … WHERE id = ?2` i `INSERT … biljeznica_zadaci … WHERE value IN (SELECT id FROM zadaci)`: **bez filtra autora i bez `obrisan_at`** | Provjera prava → smijePisati na bilježnici u njenoj org (ne samo `tko`); ponovni upis zadataka ograničiti istim uvjetom kao #19 (zadatak iz dopuštenih org ili već bio) |
| 44 | src/lib/aktivnost-prikaz.ts:69-70 | `smijeVratitiGrupu(urednik, tablice)` | – | Po tablicama (`LOGOPED_VRACA`), ne po vlasniku | Ne dirati |
| 45 | src/pages/admin/aktivnost.astro:9, 28 | `/admin/aktivnost` | čita | `aktivnostFiltar` (e-mail) → `autori(samo)` i komponenta `Aktivnost` (#30) | Vidi #30 |

### Ostalo

| # | datoteka:linija | funkcija / ruta | čita / piše | kako danas odlučuje (filtar, tko vidi) | S2: što zamijeniti |
|---|---|---|---|---|---|
| 46 | src/lib/admin/vlasnistvo.ts:7-16 | `AutorFiltar`, `autorFiltar(s)` | – | Jedino mjesto koje iz sesije izvodi filtar: superadmin `null`, inače `korisnikId` (baca ako ga nema) | Zamijeniti ili preusmjeriti na pristup.ts; kad nema više pozivatelja, ukloniti (i `vlasnistvo.test.ts`). `aktivnostFiltar` (18-21) vidi #30; `pregledFiltar` (27-30) je za slike i izgovor, ne dirati |
| 47 | src/middleware.ts:66-77; src/lib/admin/rute.ts | sesija i `rutaSamoSuperadmin` | – | Middleware ne gleda vlasništvo; `/admin/zadaci`, `/admin/biljeznice`, `/admin/api/zadatak`, `/admin/aktivnost` nisu na popisu samo-superadmin | Nije vlasništvo, ne dirati (osim ako aktivna org ide u `locals`) |
| 48 | src/lib/generiranje.ts:629-635 | `brojZadatakaS(rijecId)` (spajanje riječi) | čita | Broji sve neobrisane zadatke svih autora | Globalni brojač za katalog, ne dirati |
| 49 | src/lib/znakovi-baza.ts:12-18 | `sviZnakovi()` (`/admin/znakovi`) | čita | Broji sve zadatke svih autora po znaku | Globalni brojač, ne dirati (vraća samo broj) |
| 50 | src/lib/pozadine.ts:106-112 | `koristi(pozadinaId)` (`/admin/situacije`) | čita | Broji sve scene svih autora koje koriste pozadinu; brisanje pozadine pada ako je koristi i tuđi zadatak | Globalni brojač, ne dirati |
| 51 | src/lib/kvota.ts:12, 64-66; src/components/AdminOkvir.astro:43; src/lib/admin/profil.ts:61; src/lib/pozadine.ts:47; src/lib/admin/sesija.ts:27 | kvota, okvir, profil, pozadine, sesija | – | Koriste `korisnikId` za kvotu, promjenu e-maila i autora pozadine | Nije vlasništvo zadataka/bilježnica, ne dirati |
| 52 | src/components/IgraDjeteta.astro | igra | – | Samo crta podatke koje dobije (#23, #37) | Nije vlasništvo, ne dirati |
| 53 | migrations/0004_zadaci.sql:59-84 (`djeca`, `rjesavanja`) | – | – | `djeca.logoped_id`, `rjesavanja.logoped_id`; u `src` nema upisa u `rjesavanja`, samo brojanje u #2 i #6 | Ostaju vezani uz logopeda (`logoped_id`), ne prevoditi na org |
| 54 | src/lib/admin/vlasnistvo.test.ts, src/lib/test/d1.test.ts, src/lib/kvota.test.ts | testovi | – | Testiraju `autorFiltar` i `autor_id` | Prilagoditi uz S2 (nije u tablici koda, ali `npm test` pada bez toga) |

## Rizici i neobičnosti

- **Upis bez `org_id`**: `stvori` (#5), `nova` (#17) i `napraviBozicnu` (#20) danas upisuju samo `autor_id`. Ako S2 zamijeni filtre, a ove ne, nov zadatak ili bilježnica ima `org_id` NULL ili zadani i postaje nevidljiv („svoj se izgubi”) ili vidljiv pogrešnoj org.
- **`spremi(id, x, null)` u `api/zadatak/index.ts` (#28)** zaobilazi filtar namjerno (zadatak je upravo nastao). Grep po `autorFiltar` ga ne nalazi; ako potpis `spremi` dobije org skup, ovaj `null` mora ostati svjesna iznimka ili nestati.
- **Mjesta bez ikakvog filtra** koja se oslanjaju na pozivatelja: `UPDATE zadaci … WHERE id = ?` u `spremi` (#6), `zadaciBiljeznice`, `podaci`, `stanjeSlika`, `generirajSlike`, `tekstoviBiljeznice` (#14, #15) i `poSlugu` (#13). Svaka nova ruta koja ih zove mimo `poId`/`zadatak` vidi sve.
- **Dodavanje tuđeg zadatka u bilježnicu**: `spremi` bilježnice (#19) pušta zadatak samo ako je autorov ili je već bio u bilježnici; superadmin (`null`) može dodati bilo koji. `vrati` u aktivnosti (#43) ponovno upisuje zadatke iz snimka uz uvjet `IN (SELECT id FROM zadaci)`, dakle bez autora, org i `obrisan_at`. S org pravilom oba mjesta moraju dobiti isti uvjet, inače Poništi može vratiti zadatak koji je u međuvremenu prešao u drugu org na javnu /b/.
- **Aktivnost po e-mailu, ne po `autor_id`**: `aktivnostFiltar` (#30, #41-#43) filtrira po `a.tko = email`. Kolegica u istoj org koja je spremila bilježnicu stvara zapise koje vlasnik ne vidi i ne može poništiti; obrnuto, nakon izlaska iz org korisnik i dalje može poništiti svoju staru grupu nad bilježnicom koja više nije njegova (provjera ne gleda bilježnicu). Promjena e-maila (#51, profil) mijenja `tko` kroz `STUPCI_EMAILA`.
- **Curenje naslova kroz jedinstvenost sluga**: `provjeriPolja` (#16) u poruci greške vraća naslov tuđe bilježnice, i nejavne. Slug ostaje globalan, ali poruka ne bi smjela otkriti naslov izvan svojih org.
- **Birač zadataka u bilježnici** (`sviZadaci(autor)` u #25) i uvjet u `spremi` (#19) moraju koristiti isti skup; ako se razlikuju, korisnik vidi zadatak koji ne može spremiti ili spremanje tiho izbaci (`INSERT OR IGNORE`) zadatak koji je odabrao.
- **„Uredi” iz bilježnice** vodi na `/admin/zadaci/<id>`: zadatak koji je u bilježnicu dodao netko drugi (npr. superadmin) logopedu danas daje 404 iako ga vidi u bilježnici (#14 vs #22). S org pravom isto vrijedi za zadatak iz druge org.
- **/api/v1 svugdje `null`** (#32-#35) jer app ulogu `admin` imaju samo e-mailovi iz `ADMIN_EMAILS`. `biljeznice/[slug]` ne provjerava ni `javna`. Čim aplikacija dobije logopede, sva četiri mjesta treba prebaciti na org filtar.
- **`SQL_ZADATAK` i `popis` bilježnica rade INNER JOIN na `korisnici` po `autor_id`**: zadatak ili bilježnica čiji autor nema redak (ili mu se redak obriše) nestaje s popisa i iz `zadatak()`, i to neovisno o org filtru.
- **Djeca i rješavanja** (#53) ostaju vezani uz logopeda (`logoped_id`); u kodu nema upisa u `rjesavanja` („Dijete rješava” ne sprema), ali broj rješavanja (#2) i nova verzija pri spremanju (#6) gledaju rješavanja svih logopeda, što je ispravno i s org.
- **Globalni brojači** (#48-#50) gledaju zadatke svih autora i trebaju tako ostati (brisanje pozadine ili riječi koju koristi tuđi zadatak mora pasti); S2 ih ne smije „popraviti” org filtrom.
- **Izmjene zadataka nisu u dnevniku aktivnosti** (`Tablica` nema `zadaci`, #40), pa se brisanje i vraćanje zadatka vidi samo kroz koš (#9), ne kroz Poništi.

## Mjerenje na staging D1 (5. 12. 2026., prije i poslije migracije 0052)

Staging D1 je kopija produkcije. Samo čitanje i zbirno; naredbe:

```sh
q(){ CLOUDFLARE_ACCOUNT_ID=7dc7167b7e2e00923bfa7cd697df14e4 npx wrangler d1 execute logomedo-staging --remote --env staging --json --command "$1"; }
q "SELECT uloga, aktivan, COUNT(*) n, SUM(legacy_uid IS NOT NULL) legacy FROM korisnici GROUP BY uloga, aktivan"
q "SELECT COUNT(*) zadaci, SUM(obrisan_at IS NOT NULL) obrisani, SUM(legacy_path IS NOT NULL) legacy, SUM(izvor_id IS NOT NULL) izvor, COUNT(DISTINCT autor_id) autora FROM zadaci"
q "SELECT k.uloga, k.aktivan, COUNT(*) zadaci, SUM(z.legacy_path IS NOT NULL) legacy, SUM(z.obrisan_at IS NULL) zivi FROM zadaci z JOIN korisnici k ON k.id=z.autor_id GROUP BY k.uloga, k.aktivan"
q "SELECT k.uloga, k.aktivan, COUNT(*) biljeznice, SUM(b.javna) javne FROM biljeznice b JOIN korisnici k ON k.id=b.autor_id GROUP BY k.uloga, k.aktivan"
q "SELECT COUNT(*) FROM zadaci WHERE autor_id NOT IN (SELECT id FROM korisnici)"      # i isto za biljeznice
q "SELECT COUNT(DISTINCT bz.biljeznica_id), COUNT(*) FROM biljeznica_zadaci bz JOIN biljeznice b ON b.id=bz.biljeznica_id JOIN zadaci z ON z.id=bz.zadatak_id WHERE z.autor_id != b.autor_id"
```

| Mjera | Broj |
|---|---|
| `korisnici` `uloga='admin'`, aktivni (superadmini s lijeno stvorenim retkom) | 2 |
| `korisnici` `uloga='logoped'`, aktivni | 2 |
| neaktivni (deaktivirani) korisnici | 0 |
| korisnici s `legacy_uid` | 0 |
| zadaci ukupno / obrisani / autora | 173 / 98 / 3 |
| zadaci autora `admin` (živi) | 165 (67) |
| zadaci aktivnih logopeda (živi) | 8 (8) |
| zadaci s `legacy_path` (uvezeni) | 0 |
| zadaci s `izvor_id` | 0 |
| bilježnice autora `admin` / logopeda (sve javne) | 6 / 2 |
| zadaci ili bilježnice bez retka autora | 0 / 0 |
| bilježnice s tuđim zadatkom (stavke) | 0 (0) od 8 bilježnica, 21 stavke |

Zaključci (odluke 100–102): svaki superadmin koji je išta spremio već ima redak `korisnici` (`uloga='admin'`);
neaktivnih autora i uvezenih (`legacy_path`) zadataka nema; bilježnica s tuđim zadatkom nema, pa backfill „sadržaj u
osobnu org autora” ne razdvaja nijednu bilježnicu od njenih zadataka.

### Migracija na stagingu i provjere

Time Travel bookmark prije: `00000034-00000000-00005138-6786e95e3cd02f2d312dedba9aafdfd2`.
`npx wrangler d1 migrations apply logomedo-staging --remote --env staging` → `0052_organizacije.sql ✅` (24 naredbe).
Provjerni upiti (isti kao `PROVJERE` u `src/lib/org/migracija-0052.test.ts`):

| Provjera | Staging |
|---|---|
| zadaci bez `org_id` | 0 |
| bilježnice bez `org_id` | 0 |
| korisnik bez osobne organizacije | 0 |
| osobna organizacija bez Admina (vlasnika) | 0 |
| `org_id` različit od osobne org autora | 0 |
| organizacije / članstva / korisnici s javnim profilom | 4 / 4 / 0 |

Napomena: kod koji stvara osobnu organizaciju novom korisniku (`src/lib/org/osobna.ts`) nije deployan na staging
(S1 ne mijenja ponašanje). Ako do S2 deploya na stagingu netko iskoristi pozivnicu, „korisnik bez osobne
organizacije” postane > 0; S2 prije deploya pokrene `osigurajOsobnuOrg` za takve ili ponovi backfill upit iz 0052
(idempotentan oblik u `naredbeOsobneOrg`).
