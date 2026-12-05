# Odluke: organizacije, profili, prijateljstva, zbirke, fork

Svaka odluka ima broj, datum, razlog i uvjet revizije. Odluka se ne briše nego zamjenjuje novom („zamjenjuje N”).
Blokovi po sesiji: S0 1–99, S1 100–199, S2 200–299 … S9 900–949, S10 950–999.

## S0 (5. 12. 2026.)

**1. Opseg.** Samo `logomedo.com` (admin). `/api/v1` i Flutter aplikacija (`../app`) ne dobivaju ništa novo; `/api/v1`
mora i dalje vraćati iste zadatke i bilježnice (S2 to provjerava). `../preuzimanje` se ne dira.

**2. Uzor je GitHub, uz četiri odluke korisnika (5. 12. 2026.):** (a) zbirka = repozitorij, novi pojam unutar
organizacije; pristup se daje na organizaciju i vrijedi za sve njene zbirke; (b) profil i zbirke vide samo
prijavljeni, bez indeksiranja, internet kasnije; (c) fork = kopija + oznaka izvora, bez povlačenja izmjena;
(d) vidljivost zbirke privatno / prijatelji / javno, a „javno” znači svi prijavljeni. Revizija: kad se profil otvara
internetu.

**3. Organizacija je vlasnik.** Zadaci, bilježnice i zbirke dobivaju `org_id`. `autor_id` ostaje (tko je napravio, za
„Poslao”, aktivnost i statistiku), ali o pravu odlučuje `org_id`. Razlog: dodatne organizacije i Write članovi moraju
uređivati tuđi sadržaj bez prepisivanja autora.

**4. Osobna organizacija.** Svaki korisnik ima točno jednu (`organizacije.osobna_korisnik_id` UNIQUE), nastaje u
backfillu i pri prvoj prijavi novog korisnika (pozivnica, kupon). Ne može se obrisati ni napustiti; vlasnik je u njoj
Admin. Njena stranica je njegov profil. Handle organizacije = handle korisnika.

**5. Uloge u organizaciji: `read`, `write`, `admin`**, u tablici `clanstva`, provjera u kodu
(`src/lib/org/pristup.ts`). Read: vidi sve zbirke, zadatke i bilježnice organizacije (i privatne), može ih forkati.
Write: uz to stvara i mijenja zadatke, bilježnice i zbirke organizacije. Admin: uz to članovi, zahtjevi, uloge,
postavke i brisanje organizacije. Nema uloga po zbirci. Revizija: prva potreba za pristupom samo jednoj zbirci.

**6. Fork** stvara nove retke `zadaci` (+ `zadatak_verzije` aktivne verzije) s `izvor_id` na original; fork zbirke
stvara novu zbirku s `izvor_zbirka_id` i forka sve njene zadatke i bilježnice. Slike, izgovori i riječi su zajednički
katalog i ne kopiraju se. Rješavanja, djeca i komentari ne idu s kopijom. Ako je izvor obrisan ili postane nevidljiv,
kopija ostaje i piše samo „kopirano” bez poveznice. Revizija: zahtjev za „preuzmi novosti iz izvora”.

**7. Prijateljstvo je obostrano**: zahtjev → prihvati / odbij; svaka strana ga može ukloniti; odbijeni zahtjev se ne
ponavlja 30 dana (protiv spama, broj potvrditi u S5). Prijateljstvo samo otvara zbirke s vidljivošću „prijatelji”;
ne daje članstvo. Revizija: potreba za praćenjem bez prihvaćanja.

**8. Zahtjev za pristup organizaciji** šalje prijavljeni korisnik s porukom; Admin organizacije ga odobrava uz izbor
uloge (zadano Read) ili odbija. Osobna organizacija također prima zahtjeve (Write u tuđoj osobnoj organizaciji =
suradnja na njenim zadacima). Obavijest u aplikaciji (traka, broj); mail ne u ovom lancu.

**9. Profil je opt-in.** Svaki korisnik dobiva osobnu organizaciju, ali drugi je nalaze (traženje, profil, zahtjevi)
tek kad u Postavkama uključi „Javni profil” i izabere handle. Razlog: alfa korisnici nisu pristali da ih drugi vide.
Članovi organizacije i prijatelji se vide međusobno. Revizija: korisnik odluči da je profil zadano uključen.

**10. Handle**: mala slova, znamenke i crtica, 3–30 znakova, bez dijakritika (`ana-k`), jedinstven za korisnike i
organizacije zajedno, rezervirana imena (`admin`, `api`, `uprava`, `novi`, `logomedo`, …) u kodu. Promjena handlea
dopuštena; stari se ne preusmjerava (alfa). Revizija: prve vanjske poveznice na profil.

**11. Rute** su u adminu, iza sesije, s `noindex`: `/admin/o/<handle>` (profil / organizacija),
`/admin/o/<handle>/<zbirka>` (zbirka), `/admin/o/<handle>/clanovi`, `/admin/prijatelji`, `/admin/zbirke` (moje).
Postojeće `/admin/zadaci/<id>` ostaje adresa zadatka; čitatelj tuđeg zadatka ga dobiva samo za čitanje.

**12. Superadmin** zadržava „sve” (rbac odluka 2) i ne pojavljuje se kao član tuđih organizacija. Ako nema redak u
`korisnici`, S1 odlučuje stvara li ga backfill (preporuka: da, s osobnom organizacijom, jer i on objavljuje zbirke).

**13. Pravo se računa po zahtjevu** (kao uloga u rbac odluci 103): uklonjen član ili prijatelj gubi pristup odmah,
bez predmemorije.

**14. Nepostojeće i nedopušteno izgleda isto (404)**, osim kad korisnik vidi zbirku, a pokuša pisati: 403 s porukom.

**15. Vidljivost zadatka.** Stari stupac `zadaci.vidljivost` (privatno/dijeljeno/javno) nije u upotrebi; vidljivost
nosi zbirka. S1 zapisuje stupac kao zastario (ne briše ga, SQLite ALTER). Zadatak izvan zbirke vide samo članovi
organizacije.

**16. Brisanje.** Zbirka i organizacija meko (`obrisan_at`); brisanje zbirke ne briše zadatke (ostaju u organizaciji).

**17. Testovi** kao u rbac odluci 11: `node --test`, `node:sqlite` nad svim migracijama, bez mreže, `skipped 0`.
Pravila pristupa kao tablica slučajeva (uloga × vidljivost × prijatelj) u `pristup.test.ts`. e2e na stagingu u Braveu
s dva testna korisnika (+aliasi).

**18. Radna kopija** je `/Users/ms/git/logomedo/logomedo.com-org`, grana `organizacije` iz `origin/main`; staging
deploy s nje; produkcija tek u S10 (merge u `main`).

**19. Javnost plana.** Repo je javan: plan, fixturei i `research/` bez e-mailova, imena testera i sadržaja zadataka.

**20. Autonomno do produkcije** (5. 12. 2026., korisnik). Vrata nakon S4 i prije S10 odobrena unaprijed, S8 se radi.
Produkcija ide bez pitanja ako su S9 revizija (bez otvorenih ZATVORITI), e2e i testovi zeleni. Zamjenjuje vrata iz
plana; zaštita ostaje uvjet u `S10.md` i Time Travel bookmark prije migracije.

## S1 (5. 12. 2026.)

**100. Migracija je `0052_organizacije.sql`.** `0051` je zauzeta (`0051_api_kljucevi.sql`, lokalni nepushani commit
na `main`, na staging D1 već primijenjena). Kad `main` dobije 0051, `organizacije` je samo rebasea; `d1.test.ts`
asertira zadnju migraciju (`0052`). Napomena za merge: `api_kljucevi.opseg = 'organizacija'` ima `opseg_id TEXT`
„id organizacije”; uskladiti s `organizacije.id` (INTEGER) kad oba budu u `main` (potvrditi).

**101. Handle je samo na `organizacije`.** `korisnici.handle` ne postoji: handle korisnika = handle njegove osobne
organizacije (odluka 4), pa je jedinstvenost „korisnici i organizacije zajedno” (odluka 10) samo `UNIQUE` na jednom
stupcu. `korisnici.javni_profil` (0) je na korisniku. Baza drži skup znakova i duljinu 2–30 (privremeni `k<id>`
može imati 2 znaka); pravila 3–30, bez rubnih i dvostrukih crtica, rezervirana imena i zabrana `k<broj>` su u
`src/lib/org/handle.ts` s testom. `organizacije.naziv` je NULL za osobnu: prikazuje se `korisnici.ime`, bez kopije
koja bi zastarjela. Revizija: S3 (Postavke).

**102. Superadmin (odluka 12).** Backfill daje osobnu organizaciju svakom retku `korisnici`, i retcima
`uloga='admin'`. Superadmin bez retka dobiva redak i organizaciju lijeno, pri prvom spremanju (`korisnikId`) ili
promjeni logopedskog moda, u istom batchu. Migracija ne zna `ADMIN_EMAILS` (secret), pa ne može unaprijed. Mjerenje:
na stagingu 2 retka `admin`, oba s organizacijom nakon migracije. Superadmin nije član tuđih organizacija; „sve”
daje `pristup.ts` (`superadmin: true`), ne članstvo.

**103. Neaktivni autori i uvezeni zadaci.** Sadržaj ide u osobnu organizaciju autora, i kad je autor deaktiviran;
deaktivirani ostaje Admin svoje organizacije, ali bez prijave ne vidi ništa, pa sadržaj kao i danas vidi samo
superadmin. Mjerenje na stagingu: 0 deaktiviranih, 0 `legacy_path`, 0 bilježnica s tuđim zadatkom (sve iz research
dokumenta). Revizija: prvi deaktivirani autor čiji sadržaj netko treba preuzeti (S8: prijenos u drugu organizaciju).

**104. Osobna organizacija novog korisnika** nastaje naredbama u istom `db.batch` u kojem nastaje redak
`korisnici` (`naredbeOsobneOrg`: pozivnica, a kupon ide kroz pozivnicu; superadmin u `zadaci/baza.ts`), a
`osigurajOsobnuOrg(email)` je idempotentan omotač. Nije SQLite trigger: pravilo ostaje u kodu i testu, a trigger bi
stvarao organizaciju i za retke koje testovi i skripte umeću ručno (potvrditi).

**105. Prijatelj organizacije** je prihvaćeni prijatelj nekog njenog Admina (osobna: vlasnika). Otvara samo zbirke
„prijatelji” (odluka 7). Za dodatne organizacije (S8) to znači da više Admina širi krug prijatelja (potvrditi u S5).

**106. Obrisano.** Obrisanu zbirku i obrisan zadatak (koš) vide Write/Admin organizacije i superadmin; Read ne.
Obrisana organizacija skriva sve svoje i ne prima pisanje (osim superadmina). Sadržaj bez `org_id` vidi samo
superadmin (obrana ako S2 propusti upis `org_id`).

**107. Filtar za SQL** (nasljednik `AutorFiltar`) je `OrgFiltar = string | null`: null = superadmin (sve), inače
JSON niz org_id-ova za `(?n IS NULL OR x.org_id IN (SELECT value FROM json_each(?n)))` (`uvjetOrg`). `[]` znači
ništa. `filtarCitanja` = sve organizacije u kojima je član, `filtarPisanja` = Write/Admin. Tuđe zbirke nisu u filtru
popisa: pregled tuđeg zadatka ide kroz `smijeVidjetiSadrzaj` sa `zbirkeStavke` (S4). Gledatelj se učitava po zahtjevu
jednim batchom od dva upita (`ucitajGledatelja`, odluka 13).

**108. Staging:** migracija 0052 primijenjena 5. 12. (bookmark prije u research dokumentu), provjere 0. Kod nije
deployan (S1 ne mijenja ponašanje); do S2 deploya pozivnica na stagingu ne stvara osobnu organizaciju, pa S2 prije
deploya ponovi provjeru „korisnik bez osobne organizacije”.

## S2 (5. 12. 2026.)

**200. Knjižnice primaju gledatelja, ne filtar.** `zadaci/baza.ts`, `biljeznice.ts` i `aktivnost.vrati` primaju
`Gledatelj` i same biraju `filtarCitanja` (popis, otvaranje, birač zadataka) ili `filtarPisanja` (spremanje,
brisanje, vraćanje, koš). Ruta tako ne može pomiješati filtar čitanja i pisanja. `AutorFiltar`/`autorFiltar` su
uklonjeni (`vlasnistvo.ts` drži samo `aktivnostFiltar` i `pregledFiltar`); test #46 drži da ih nema u kodu.
Gledatelja ruta učitava jednim pozivom `ucitajGledatelja(Astro.locals.admin!)`.

**201. Upis samo uz pravo pisanja.** `stvori` i upis bilježnice (`novaBiljeznica`, i za božićnu) rade
`INSERT … SELECT … WHERE EXISTS (članstvo write/admin autora u neobrisanoj org)` i bacaju ako redak ne nastane:
zadatak bez `org_id` ili u tuđoj organizaciji ne može nastati ni kad S8 doda izbor organizacije.

**202. Organizacija novog sadržaja** je zasad uvijek osobna (`autorIOrg(email)`); ako je nema (pozivnica
iskorištena prije S2 deploya, odluka 108), nastaje tu, idempotentno.

**203. `spremi(id, x, null)` u `POST /admin/api/zadatak` je nestao.** Stil i okvir novog zadatka upisuje isti
`spremi` s gledateljem učitanim nakon `autorIOrg` (kad osobna org sigurno postoji). Nema više iznimke bez filtra.

**204. 403 kad vidi, a ne smije pisati.** `POST /admin/api/zadatak/<id>` (spremi, obriši), POST na
`/admin/biljeznice/<id>` (spremi, obriši, generiraj, zvukovi) i „Generiraj zvukove” zadatka: izvan organizacija
404 (kao prije), Read član 403. Za postojeće korisnike nevidljivo (Read nastaje tek u S6).

**205. Koš zadataka = Write/Admin** (`obrisani` i `vrati` kroz `filtarPisanja`, odluka 106).

**206. Zauzeta poveznica** (`provjeriPolja`) pokazuje naslov druge bilježnice samo ako je gledatelj smije vidjeti;
inače samo „Poveznica /b/x je već zauzeta.” Slug ostaje globalan.

**207. Poništi/Vrati bilježnice** (`aktivnost.vrati`): uz postojeći uvjet po e-mailu (`tko`, ostaje) gledatelj mora
smjeti pisati u svaku bilježnicu grupe koja još postoji (403 inače); zadaci iz snimka ulaze po istom uvjetu kao
`biljeznice.spremi`: iz organizacije u kojoj smije čitati ili su sada u bilježnici. `obrisan_at` se ne gleda, kao ni
u `spremi` (potvrditi). Popis dnevnika i dalje po e-mailu; „član vidi tuđe izmjene bilježnica svoje org” je za S6.

**208. `/api/v1`** ide kroz `gledateljAplikacije(sesija)`: app uloga `admin` = superadmin (sve, kao prije), druga
uloga nema članstva pa ne vidi ništa dok aplikacija ne dobije logopede. `org_id` se reže iz odgovora (ugovor isti,
test s dva logopeda). `biljeznice/<slug>` provjerava `smijeVidjetiBiljeznicu` (superadmin i dalje vidi nejavne).

**209. INNER JOIN na `korisnici`** u `SQL_ZADATAK` i popisu bilježnica ostaje: retci `korisnici` se ne brišu
(deaktivacija), na stagingu 0 sadržaja bez autora (potvrditi; ako se uvede brisanje korisnika, prijeći na LEFT JOIN).

**210. Test po ruti** je `src/lib/org/s2-rute.test.ts`: API rute (`/admin/api/zadatak*`, `/admin/api/aktivnost/<id>`,
`/api/v1/admin/*`) zovu se kao handleri sa sesijom; `.astro` rute (#21–#25) kroz iste pozive knjižnice plus
statička provjera da učitavaju gledatelja i ne grade svoje pravilo. Read član je u testu upisan ručno u `clanstva`.

**211. Rebase na `origin/main`:** `main` je dobio `0051_api_kljucevi.sql`; konflikt samo u `d1.test.ts` (zadnja
migracija `0052`). Napomena iz odluke 100 (`api_kljucevi.opseg_id` TEXT naspram `organizacije.id` INTEGER) i dalje
otvorena, za S8 (potvrditi).

**212. Staging (5. 12.):** `PROVJERE` prije deploya sve 0; deploy verzija `513de5e0` (pregazila `1efb500c`, promjenu
secreta nad kodom od 26. 11.; `main` je nadskup). Ručno (curl s dvije testne sesije iz `scripts/staging-sesija.sh` i
Brave): logoped 8 zadataka / 2 bilježnice, tuđi zadatak i bilježnica 404, superadmin 75 / 8 s autorom, urednik,
Ispis, „Dijete rješava”, bilježnica i `/b/<slug>` (+ ispis) bez razlike. Novi zadatak logopeda nastao u osobnoj org
i obrisan (u košu na stagingu ostaje testni zadatak „S2 provjera 2”). Testne sesije i uređaji obrisani nakon
provjere; na stagingu je provedba uređaja i za superadmina, pa curl treba cookie jar (inače 409).

## S3 (5. 12. 2026.)

**300. Profil je `src/lib/org/profil.ts`, pravilo u `pristup.ts`.** `smijeVidjetiProfil`: superadmin uvijek; obrisana
organizacija nikome drugome; član ili prijatelj organizacije uvijek (odluka 9: „članovi i prijatelji se vide
međusobno”); ostali samo kad je „Javni profil” uključen, handle izabran (nije `k<id>`) i vlasnik aktivan. Inače 404
(odluka 14). Zbirke na profilu filtrira `smijeVidjetiZbirku`. Postavke profila nisu u `src/lib/admin/profil.ts`
(handoff) nego u `org/profil.ts`, uz profil i traženje, jer sve diraju organizaciju (potvrditi).

**301. Postavke → „Javni profil”**: ime profila (handle osobne organizacije), kratki opis (`organizacije.opis`, do 280
znakova, razmaci i novi redovi sažeti u jedan razmak) i prekidač (`korisnici.javni_profil`, zadano 0). Prazno ime =
bez promjene; javni profil bez izabranog imena se ne sprema („prvo izaberi ime profila”). Provjera uživo je
`GET /admin/api/handle?h=` (isto pravilo kao spremanje, `provjeriSlobodan`); utrka na isti handle završava na UNIQUE
i poruci „zauzeto”. Superadmin bez retka `korisnici` dobiva redak i osobnu org pri spremanju (`autorIOrg`, odluka 102).
Spremanje nema zapis u `aktivnost` (Poništi ne pokriva handle/opis; potvrditi). Stari handle se ne preusmjerava
(odluka 10).

**302. Dodatne organizacije (S8) zasad nemaju javni profil**: `/admin/o/<handle>` nije-osobne organizacije vide samo
članovi, prijatelji i superadmin. S8 odlučuje o opt-inu organizacije (stupac ili isto pravilo kao korisnik).

**303. Traženje** (`/admin/o?q=`): samo javni profili (i za superadmina), aktivni vlasnici, neobrisane organizacije,
bez privremenih handlea; barem 2 znaka, najviše 20, prvo oni kojima ime (bilo koja riječ) ili handle počinje upitom,
pa abecedno. Usporedba u kodu bez dijakritika („colic” nađe „Čolić”, SQLite `lower` ne zna č/ć), nad svim javnim
profilima jednim upitom. Revizija: više od ~1000 javnih profila (tada FTS ili stupac s presavijenim imenom).

**304. „Moj profil” u traci** (dno, iznad Postavki) vodi na `/admin/o/ja`, koja preusmjerava na `/admin/o/<handle>`
(`ja` je rezervirano, pa ne sudara). Vlasnik vidi svoj profil i dok je skriven, s obaviješću i poveznicom na Postavke.
Gumbi „Dodaj prijatelja” i „Zatraži pristup” su u stranici kao mjesta za S5/S6 (`PRIJATELJSTVO`/`PRISTUP` = false).

**305. Staging (5. 12.):** bez migracije; deploy `2734c840` (pregazio `513de5e0`, S2). e2e curlom s dvije testne
sesije (logoped sa sadržajem = A, logoped bez sadržaja = B) i snimke playwright-core: provjera uživo, A sprema ime bez
opt-ina → B 404 i ne nalazi; A uključi → B nađe (`/admin/o?q=`) i otvori (200, opis, `noindex`, bez e-maila);
`/admin/o/ja` → 302 na profil; A isključi → B 404 i ne nalazi; B rezervirano/tuđe ime → 400; bez prijave → login.
Za curl je limit uređaja A i B privremeno bio 10 (na stagingu A već ima dva aktivna uređaja), pa vraćen na NULL.
Poslije: handle A vraćen na `k3` bez opisa, `javni_profil` svima 0, testne sesije i uređaji (≥ 15:09 UTC) obrisani.
Uređaj A od 15:00 UTC nije iz S3 i ostao je.
