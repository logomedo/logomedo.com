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

## S4 (5. 12. 2026.)

**400. Zbirke su `src/lib/org/zbirke.ts`, pravilo u `pristup.ts`.** Stranice `/admin/zbirke` (moje zbirke, nova,
vraćanje obrisanih) i `/admin/o/<handle>/<zbirka>` (prikaz; za Write/Admin postavke, stavke, redoslijed, brisanje).
Svaka funkcija vraća `{ ok: false, status: 404 | 403 | 400 }`: ne vidi = 404, vidi a ne piše = 403 (odluka 14),
neispravan unos = 400. Nova zbirka ide u osobnu organizaciju (izbor organizacije u S8). „Moje zbirke” su zbirke
organizacija u kojima je gledatelj član; superadmin tu vidi samo svoje, ne sve (tuđe otvara s profila).

**401. Adresa zbirke** nastaje iz naziva (mala slova, bez dijakritika, crtice, do 60 znakova), jedinstvena u
organizaciji (`-2`, `-3`…), prazno = `zbirka`. Rezervirano: `clanovi`, `zahtjevi`, `postavke`, `zbirke`, `nova`,
`novi`, `uredi`, `kopije`, `prijatelji` (rute ispod `/admin/o/<handle>/`, odluka 11). Adresa se može promijeniti u
postavkama zbirke; stara se ne preusmjerava (kao handle, odluka 10). Naziv do 80, opis do 500 znakova.

**402. Bilježnica u zbirci nosi svoje zadatke.** Zadatak je vidljiv kroz zbirku ako je u njoj izravno **ili** je u
bilježnici koja je u njoj, ali samo zadatak iste organizacije kao zbirka (`zbirkeStavke`): tuđi zadatak u
bilježnici se tako ne otvara. Stavka mora biti iz organizacije zbirke i neobrisana (tuđe ide kroz kopiju, S7);
obrisan zadatak ostaje stavka, ali se ne prikazuje ni ne otvara. Brisanje bilježnice briše i njene stavke zbirki
(FK). Na stagingu e2e: zadatak 166 bio je vidljiv drugom korisniku jer je u bilježnici iz javne zbirke.

**403. Javna zbirka samo uz javan profil** (5. 12., pitanje orkestratoru, odgovor b, auto, potvrditi). Dok profil
organizacije nije javan (opt-in, izabran handle, aktivan vlasnik; isto pravilo kao `smijeVidjetiProfil`), „javno”
se strancima ponaša kao „privatno”; članovi i prijatelji vide kao prije. `ZbirkaPristup.profil_javan` je obavezno
polje (SQL `profilJavanSql` u `baza.ts`), da ga nijedan izvor ne zaboravi. Vlasnik na stranici zbirke dobiva
obavijest s poveznicom na Postavke. Razlog: odluka 9, a privremeni `k<broj>` je lako pogoditi. Dodatne organizacije
(S8) zasad nemaju javan profil, pa ni javne zbirke za strance; S8 odlučuje.

**404. Čitanje tuđeg** ide kroz `zadatakZaGledatelja` (`zadaci/baza.ts`) i `biljeznicaZaGledatelja` (`biljeznice.ts`):
član kao prije (`pise` po pravu pisanja), inače `smijeVidjetiSadrzaj` sa zbirkama (`pise: false`, `krozZbirku`).
Kroz zbirku se `autor` (e-mail) ne vraća. Urednik zadatka dobiva `samoCitanje`: izmjene se vide, ali nema gumba
Spremi ni ⌘S, a „Dijete rješava” otvara spremljenu verziju (GET). Ispis i „Preuzmi PDF” rade u pregledniku.
Svaki POST čitatelja je 403: `/admin/api/zadatak/<id>` (spremi, obriši), urednik (zvukovi), `/dijete` (nacrt),
bilježnica, zbirka. `/api/v1`, popis Zadataka i birač u bilježnici ostaju samo za članove (odluka 1).

**405. Bilježnica samo za čitanje**: naslov, podnaslov, popis zadataka (poveznice), „Dijete rješava” na novoj ruti
`/admin/biljeznice/<id>/dijete` (GET, i za vlasnika; nejavna bilježnica se tako može pustiti djetetu iz admina).
„Otvori igru” i „Ispis” (`/b/<slug>`) samo kad je bilježnica javna ili gledatelj piše. PDF cijele bilježnice za
čitatelja nema (javni `/b/<slug>/ispis` traži `javna = 1`); PDF ide po zadatku (potvrditi; S9 ako zatreba).
Stranica bilježnice je preseljena u `src/pages/admin/biljeznice/[id]/index.astro`.

**406. „Dodaj u zbirku”** na Gotovim zadacima: kvačice + izbor zbirke (samo neobrisane zbirke gdje piše), isti put
kao „Obriši odabrane”. Zadatak smije biti u više zbirki. Na stranici zbirke: dodaj zadatak ili bilježnicu na kraj,
✕ makni, redni brojevi + „Spremi redoslijed” (0 = makni), kao u bilježnici. Bez povlačenja (drag) zasad.

**407. Profil** prikazuje zbirke koje gledatelj smije vidjeti, s poveznicom i brojem zadataka (izravnih,
neobrisanih) i bilježnica. U traci je nova stavka „Zbirke” (Vježbe); čitatelj tuđeg zadatka i bilježnice ima
istaknute Zbirke, a mrvice vode natrag u zbirku (`?iz=<organizacija>/<zbirka>`).

**408. Staging (5. 12.):** bez migracije. Deploy `d6f03abd` (pregazio `2734c840`, S3), `ae36cea1` (odluka 403) i
`27ce557e` (traka). e2e curlom s dvije testne sesije (A sa sadržajem, B bez): uz skriven profil A javna zbirka B-u
404; A uključi profil (testno ime) → javna zbirka, njen zadatak i bilježnica 200 samo za čitanje (bez e-maila A),
privatna zbirka i zadatak samo iz nje 404, zadatak izvan zbirki 404; svi POST-ovi B (API spremi/obriši, urednik,
dijete, bilježnica, zbirka) 403, na privatnu zbirku 404; „Dijete rješava” zadatka i bilježnice 200; bez prijave
302 na login. POST bez zaglavlja `Origin` middleware odbija (403), pa ga curl mora slati. Snimke (playwright-core):
stranica zbirke vlasnika i čitatelja (390 px), urednik čitatelja na Ispisu. Poslije: testne zbirke obrisane, handle A
vraćen na `k3`, `javni_profil` svima 0, `limit_uredaja` NULL, testne sesije i uređaji (≥ 15:25 UTC) obrisani.

## S5 (5. 12. 2026.)

**500. Prijateljstva su `src/lib/org/prijatelji.ts`**, bez nove migracije (tablica `prijateljstva` iz 0052, jedan
redak po paru kroz `prijateljstva_par`). Stanja: zahtjev → prihvaćeno / odbijeno; povlačenje i uklanjanje brišu
redak (nakon uklanjanja novi zahtjev ide odmah). Dvostruki zahtjev ne radi ništa; unakrsni (drugi je meni već poslao)
= prihvaćeno, i kad je pošiljateljev profil skriven, jer se on javio prvi. Ishodi: nedopušteno i nepostojeće 404
(odluka 14), sebi 400, odbijen prije roka 429. Radnje (i one s profila) idu kroz POST `/admin/prijatelji`
(`akcija` = zahtjev | prihvati | odbij | povuci | ukloni; `natrag` samo `/admin/o/<handle>`).

**501. Rok nakon odbijanja: 30 dana** (odluka 7, broj potvrđen bez promjene; potvrditi). Rok vrijedi samo za istog
pošiljatelja; onaj koji je odbio smije sam poslati zahtjev odmah (redak se okreće). Odbijeni zahtjev se ne može
povući (inače bi povlačenje zaobišlo rok). Pošiljatelj na profilu vidi „Zahtjev nije prihvaćen; novi možeš poslati
od <datum>”; onaj koji je odbio ne vidi ništa (potvrditi: druga opcija je sakriti odbijanje kao „Zahtjev poslan”).

**502. Tko smije poslati zahtjev:** profil primatelja mi je vidljiv kao običnom korisniku (javan, ili sam član ili
prijatelj njegove osobne organizacije) **ili** smo članovi iste neobrisane organizacije; primatelj mora biti aktivan.
Superadmin ovdje nema prednost (skriven profil ostaje skriven i za zahtjeve). Prijateljstvo je samo između osoba:
gumb je samo na profilu osobne organizacije.

**503. Vidljivost „prijatelji”** (`ucitajGledatelja`, pravilo u `pristup.ts` nepromijenjeno): osobna organizacija =
članovi + prijatelji **vlasnika** (ne i prijatelji drugih Admina koje S6 doda u osobnu organizaciju); dodatna
organizacija (S8) = članovi + prijatelji **bilo kojeg njenog Admina**. Zamjenjuje odluku 105 za osobne organizacije.
Razlog: osobna je profil jedne osobe; tuđi prijatelji ne bi smjeli vidjeti njene zbirke kroz suradnika.

**504. `/admin/prijatelji`**: Zahtjevi za tebe (Prihvati / Odbij), Prijatelji (Ukloni), Poslani zahtjevi (Povuci).
Prikazuje ime i ime profila (privremeni `k<broj>` se ne prikazuje), nikad e-mail; deaktivirani korisnici se ne
prikazuju i ne broje. Dolazni nemaju poveznicu na profil (može biti skriven dok zahtjev ne prihvatiš). U traci je
„Prijatelji” u dnu, uz „Moj profil”, s brojem dolaznih (samo područje Sadržaj). Obavijest mailom nema (odluka 8).
Na profilu: Dodaj prijatelja / Zahtjev poslan + Povuci / Prihvati + Odbij / Prijatelji + Ukloni prijatelja.

**505. Staging (5. 12.):** bez migracije. Deploy `3afcf9f5` (pregazio `27ce557e`, S4). e2e curlom (A sa sadržajem, B
bez): A javan profil (testno ime), zbirka „prijatelji”: B 404 → zahtjev (303, dvostruki bez novog retka, „Zahtjev
poslan”) → B još 404 → B prihvaća svoj (404) → A vidi 1 dolazni, broj 1 u traci, bez e-maila B → A prihvaća → B 200,
A vidi skriven profil B, POST B na zbirku 403 → B uklanja → B 404, 0 redaka; bez prijave 302. Poslije: testna
zbirka i prijateljstvo obrisani, handle A `k3`, `javni_profil` 0, `limit_uredaja` NULL, testne sesije i uređaji obrisani.

## S6 (5. 12. 2026.)

**600. Članstva su `src/lib/org/clanovi.ts`**, bez nove migracije (`clanstva`, `zahtjevi_clanstva` iz 0052; modul nije
`clanstva.ts` jer test ruta S4 u rutama zabranjuje riječ `clanstva`, znak SQL-a u ruti). Zahtjev smije poslati onaj
kome je profil organizacije vidljiv kao običnom korisniku (isto pravilo kao `smijeVidjetiProfil`; superadmin nema
prednost, kao 502, i ne dobiva gumb jer nije član tuđih, odluka 12). Poruka do 500 znakova, nije obavezna. Jedan
otvoreni po paru (`zahtjevi_clanstva_otvoren`); dvostruki i zahtjev člana ne rade ništa. Povlači samo podnositelj
(`povucen`). Ishodi: nepostojeće i nedopušteno 404 (odluka 14), ne-Admin član na radnju Admina 403, neispravno 400.

**601. Odluka o zahtjevu**: Admin (i superadmin) odobrava s ulogom (zadano Čita) ili odbija; članstvo i stanje
zahtjeva u istom batchu, odobrenje samo dok je `ceka`. Već član zadržava svoju ulogu. Zahtjev deaktiviranog korisnika
se ne broji, ne prikazuje i može se samo odbiti.

**602. Rok nakon odbijanja: 30 dana** (`ODBIJENO_DANA` iz prijateljstava, odluka 501), samo za istog podnositelja;
profil mu piše „Pristup nije odobren; novi zahtjev možeš poslati od <datum>” (potvrditi, kao 501).

**603. Zadnji Admin i vlasnik.** Vlasnik osobne organizacije uvijek ostaje Admin: ne mijenja mu se uloga, ne uklanja
se i ne odlazi (odluka 4). Promjena uloge ili odlazak ne smije ostaviti organizaciju bez **aktivnog** Admina
(neaktivni se ne broje). Čuvar je u SQL-u (`CUVAJ_ADMINA`, protiv utrke), poruka iz provjere prije. Svaki član može
sam otići („Napusti”); sadržaj koji je napravio ostaje organizaciji (`org_id`), `autor_id` ostaje njegov.

**604. Stranica `/admin/o/<handle>/clanovi`** (rezervirana adresa, odluka 401): vide je članovi i superadmin (članovi
se vide međusobno, odluka 9), ostali 404. Admin vidi zahtjeve (ime, ime profila, poruka; nikad e-mail) s izborom
uloge, mijenja uloge i uklanja; ostali vide popis i „Napusti”. Uloge u UI-ju: „Čita”, „Uređuje”, „Admin”. Radnje s
profila (zatraži, povuci) idu na istu rutu kao POST; `natrag` samo na profil iste organizacije. Greška zahtjeva s
profila (preduga poruka, rok) vraća se kao tekst, jer nečlan nema tu stranicu (potvrditi; rijetko: `maxlength` i rok
na profilu to sprječavaju).

**605. Profil**: „Zatraži pristup” (sklopiva forma s porukom) tko vidi profil a nije član; „Pristup zatražen” +
Povuci; član vidi „Članovi” (Admin s brojem zahtjeva) i obavijest o svojoj ulozi. `Profil.moj` je sada samo vlastiti
profil (vlasnik osobne; za dodatnu Admin): Admin tuđe osobne ne dobiva „Uredi profil” ni svoje prijateljske gumbe.
Novo `Profil.uloga` i `Profil.upravlja`.

**606. Broj u traci** (`Brojac` „pristupa”) je na „Moj profil”: otvoreni zahtjevi u organizacijama gdje je korisnik
Admin. Dok ih ima, `/admin/o/ja` vodi na članove prve takve organizacije (prvo osobne), inače na profil.

**607. Write i Read** nisu tražili novi kod pristupa: S1/S2/S4 već čitaju pravo kroz `filtarCitanja`/`filtarPisanja`
i `smijePisati`. Read vidi sve (i privatne) zbirke, zadatke i bilježnice organizacije, ne sprema (API 403, zbirka
403), nema koša. Write sprema zadatke, bilježnice i zbirke organizacije; `autor_id` postojećeg se ne mijenja.
**Nova zbirka** dobiva izbor organizacije (gdje uređujem) kad ih je više; `autor_id` = ja, `org_id` = izabrana.
**Novi zadatak i bilježnica** i dalje nastaju u osobnoj organizaciji: izbor „trenutne” organizacije je paket S8
(stavka 2), jer nacrt zadatka nastaje u pregledniku i ide kroz više formi (potvrditi).

**608. „Gotovi zadaci” dobivaju filtar po organizaciji** (`?org=<handle>`: Svi / Moji / <organizacija>) samo kad je
gledatelj član više organizacija. Popis i dalje čita `filtarCitanja` (sve organizacije u kojima je član).

**609. Aktivnost i Poništi/Vrati** (pitanje orkestratoru, odgovor a, auto, potvrditi): ostaje kao sada, svatko vidi i
poništava samo svoje izmjene (`aktivnostFiltar` = e-mail); Admin ne vidi izmjene Write članova u Aktivnosti. Razlog:
dnevnik pamti e-mail (`tko`), koji se drugima ne prikazuje, i `aktivnost.ts` je izvan opsega lanca. Uklonjeni član ne
može poništiti svoju staru izmjenu bilježnice (traži pravo pisanja, S2). Opcija b (Admin vidi izmjene bilježnica
organizacije s imenom umjesto e-maila) je moguća stavka za S9.

**610. Staging (5. 12.):** bez migracije. Deploy `04c7e993` (pregazio `3afcf9f5`, S5). e2e curlom (A sa sadržajem,
B bez; testni zadatak i privatna zbirka u A, profil A javan s testnim imenom): B privatna zbirka, zadatak i članovi
404 → zahtjev 303 (dvostruki bez novog retka), „Pristup zatražen” → A „Moj profil” 302 na članove, vidi poruku,
broj 1 u traci, bez e-maila B → B sam ne odobrava (404) → A odobri Čita → B zbirka i zadatak 200, spremi 403, POST
zbirka 403, promjena uloge 403 → A Uređuje → B spremi 200 (autor i organizacija nepromijenjeni), zadatak u filtru
`?org=` → A ne uklanja sebe (poruka vlasnik) → A ukloni B → B zbirka, zadatak, spremi i članovi 404; bez prijave
302. Poslije: testni zadatak, zbirka i zahtjev obrisani, handle A `k3`, `javni_profil` 0, `limit_uredaja` NULL,
testne sesije i uređaji (≥ 15:44 UTC) obrisani.

## S7 (5. 12. 2026.)

**700. Kopije su `src/lib/org/kopije.ts`**, ruta `POST /admin/api/kopiraj` (`vrsta` = zadatak | biljeznica | zbirka,
`id`, `org`), komponenta `KopirajUSvoje.astro` na zadatku, bilježnici i zbirci (ne na obrisanoj zbirci). Cilj su
`ciljeviKopije` = `mojeOrganizacije` bez Read (kao nova zbirka, odluka 607); jedna organizacija = skriveno polje,
više = izbor. Ishodi: izvor koji ne vidim 404, cilj gdje nisam član 404, cilj gdje sam Read 403 (odluka 14), obrisan
izvor 400 za Write (ostali ga ne vide, 404). Read član izvora smije kopirati u svoju (odluka 5). Superadmin nema
prednost u cilju: kopira samo u organizacije gdje je član, bez retka `korisnici` 400 (potvrditi).

**701. Jedan D1 batch sa skupnim `INSERT … SELECT`**, pa broj naredbi ne ovisi o broju zadataka: zadatak 3 naredbe,
bilježnica 5, zbirka do 8. Novi zadaci se unutar batcha prepoznaju po privremenoj oznaci `legacy_path =
'kopija:<uuid>'` (izvan transakcije je nitko ne vidi), zadnja naredba je briše. Ograničenje `KOPIJA_MAX_ZADATAKA =
500` po kopiji (zbirka sa svim bilježnicama), više = 400. Mjereno: 500 zadataka u jednom batchu na `node:sqlite`
(test), na stagingu zbirka s 5 zadataka; limit D1 „1000 upita po pozivu Workera” tako ne vrijedi. Veću zbirku na D1
izmjeriti u S9 ako zatreba (potvrditi).

**702. Dvostruki klik: idempotentno u SQL-u, bez potvrde.** Prva naredba batcha ne upisuje ništa ako isti autor ima
neobrisanu kopiju istog izvora u istoj organizaciji mlađu od `PROZOR_SEKUNDI = 60`; ostale naredbe tada ne nalaze
novi redak i ne rade ništa. Odgovor je 303 na postojeću kopiju s `?kopirano=vec` („nova nije potrebna”). Utrka dvaju
istodobnih zahtjeva za zbirku i bilježnicu pada na UNIQUE (adresa, poveznica) i cijeli batch se poništi. Gumb se uz to
isključi pri slanju. Namjerna druga kopija nakon 60 s radi (`-2` u adresi). Potvrda (confirm) nije potrebna jer je
kopija privatna i obrisiva (potvrditi).

**703. Što se kopira.** Zadatak: vrsta, područje, naslov, uputa, stil, okvir, aktivna verzija izvora kao verzija 1;
vidljivost `privatno`, `autor_id` = ja, `izvor_id` = izvor (izravni, ne prvi u lancu). Bilježnica: naslov, podnaslov,
tema, stil, **`javna = 0`** (poveznica za roditelje ne radi dok je autor ne objavi), nova poveznica `<izvor>-kopija`
(`-2`…, poveznica je globalna), zadaci iz organizacije bilježnice i neobrisani, istim redom. Zbirka: naziv, opis,
vidljivost **privatno**, adresa slobodna u cilju, stavke istim redom; zadatak koji je i izravno i u bilježnici
kopira se jednom. Ne kopira se: obrisani i tuđi (iz druge organizacije) zadaci, slike, izgovori (dijele se po
tekstu), riječi, rješavanja, djeca (odluka 6). Naslov ostaje isti (bez „(kopija)”); razliku nosi „Kopirano od”.

**704. Migracija `0053_kopije.sql`**: `biljeznice.izvor_id REFERENCES biljeznice(id) ON DELETE SET NULL` (bilježnica
se briše stvarno, pa kopija tada ostaje bez izvora), indeksi `biljeznice_izvor` i `zadaci_izvor`. Zadaci i zbirke se
brišu meko, pa njihov izvor ostaje. Staging 5. 12. (bookmark prije: `0000003b-00000000-00005138-ddabad137d6c12e5e3783e2aff947404`).

**705. Podrijetlo i broj kopija** (`podrijetlo`): „Kopirano od <organizacija> / <naslov>” s poveznicom samo dok izvor
smijem vidjeti i nije obrisan; inače samo „Kopirano”, bez imena (izvor koji je postao privatan ne odaje naslov).
Broj kopija = neobrisane kopije u svim organizacijama (i onima koje gledatelj ne vidi, samo broj, kao GitHub), na
zadatku, bilježnici i zbirci; prikazuje se kad je veći od 0.

**706. Staging (5. 12.):** migracija 0053, deploy `029368b0` (pregazio `04c7e993`, S6). e2e curlom (A sa sadržajem, B
bez; profil A javan s testnim imenom): A javna zbirka s 3 zadatka i bilježnicom (3 zadatka, jedan zajednički) → B
vidi „Kopiraj u svoje” → kopija 303 `?kopirano=1`, drugi klik 303 `?kopirano=vec`, 1 nova zbirka, **5 novih zadataka
s `izvor_id` (N = 5)**, oznaka `legacy_path` 0, bilježnica `-kopija` nejavna; kopija „Kopirano od” s poveznicom,
izvor „1 kopija”; B mijenja kopiju zadatka (200), izvor nepromijenjen; zadatak izvan zbirki 404, cilj A (nije član)
404, B Read u A: cilj A 403, privatni zadatak A u svoju 303, nakon uklanjanja 404; tuđi `Origin` 403, bez prijave 401.
Snimke 390 px (playwright-core): zbirka i kopija bez vodoravnog pomicanja; urednik zadatka 448 px od postojećeg
uređivača kola slova, ne od S7. Poslije: kopije, testne zbirke i članstvo obrisani, handle A `k3`, `javni_profil` 0,
`limit_uredaja` NULL, testne sesije i uređaji (≥ 15:56 UTC) obrisani.

## S8 (5. 12. 2026.)

**800. Dodatne organizacije su `src/lib/org/organizacije.ts`**, stranice `/admin/organizacije` (popis mojih s ulogom,
brojem članova i otvorenih zahtjeva za Admina; „Nova organizacija”; „Radi u ovoj”) i `/admin/o/<handle>/postavke`;
stavka „Organizacije” u traci (dno, ispod „Moj profil”). Nova: naziv 2–80 znakova, ime u adresi (handle, isti prostor
imena i pravila kao korisnik, odluka 10; prazno = iz naziva, npr. `vrtic-sunce`), opis do 280; stvaratelj je Admin
(organizacija i članstvo u jednom batchu, utrka na handle = „zauzeto”). Superadmin bez retka `korisnici` dobiva ga pri
stvaranju (kao nova zbirka). Migracija `0054_dodatne_organizacije.sql`: `organizacije.autor_id`, `organizacije.javni`.

**801. Najviše 3 dodatne organizacije po korisniku** (`DODATNIH_MAX`), brojeći neobrisane koje je on stvorio
(`autor_id`); organizacija u kojoj je postao Admin kroz zahtjev se ne broji; superadmin bez ograničenja (potvrditi).
Revizija: prvi korisnik kojem 3 nije dosta.

**802. Javni profil dodatne organizacije** (pitanje orkestratoru, odgovor a, auto, potvrditi): opt-in
`organizacije.javni` koji uključuje Admin u postavkama organizacije, zadano isključeno. Uključen: profil vide svi
prijavljeni, organizacija se nalazi u traženju (`/admin/o?q=`, po nazivu ili imenu u adresi), „javno” zbirke se vide
(odluka 403) i stranac može zatražiti pristup (S6). Zamjenjuje odluku 302. Isti izraz `profilJavanSql` za obje vrste.
Poziv člana od Admina (bez zahtjeva) nije napravljen; revizija: prva organizacija koja ne želi javan profil, a treba
članove.

**803. Brisanje: meko, samo Admin (i superadmin), samo prazna organizacija, uz upis imena u adresi.** Prazna = bez
neobrisanih zadataka, bilježnica i zbirki (uvjet je i u samom UPDATE-u, protiv utrke s novim zadatkom). Sadržaj se
prije brisanja briše ili kopira u svoje; tako se ništa ne skriva članovima bez njihova znanja. Ime u adresi ostaje
zauzeto (nitko ne preuzme staru adresu). Obrisana organizacija nestaje iz članstava (`ucitajGledatelja`), profila,
izbora i traženja; vratiti je može samo ručno superadmin u bazi (potvrditi). Osobna se ne briše (odluka 4): njene
postavke su u Postavkama korisnika, `/admin/o/<osobna>/postavke` je 404.

**804. Trenutna organizacija je kolačić `lm_org`** (id, `path=/admin`, godinu dana, httpOnly). Vrijedi samo ako u njoj
uređujem (`trenutnaOrganizacija` nad `ciljeviKopije`), inače osobna; tuđi ili zastarjeli id (obrisana org, oduzeta
uloga) se tiho zanemari. Zadana je u izboru organizacije za novu zbirku, bilježnicu, nacrt zadatka („Spremi u”) i
„Kopiraj u svoje” (komponenta `IzborOrganizacije.astro`, izbor samo kad ih je više). Novi zadatak: `org` u JSON-u →
kolačić → osobna (`orgZaNovo`); izabrana bez prava 404 (nije član) ili 403 (Read). Izbor pri stvaranju i kopiji
postaje trenutna; „Radi u ovoj” na `/admin/organizacije` ga mijenja izravno. Nova organizacija odmah postaje trenutna.
Zamjenjuje dio odluke 607 („novi zadatak i bilježnica u osobnoj”).

**805. „Moj profil” i broj zahtjeva ostaju kao u S6 (odluka 606)**; uz to `/admin/organizacije` pokazuje broj otvorenih
zahtjeva po organizaciji s poveznicom na članove. Stranica dodatne organizacije: Admin vidi „Postavke” (umjesto „Uredi
profil”) i obavijest kad je profil skriven; nakon stvaranja poruka „sad je tvoja trenutna”.

**806. Staging (5. 12.):** migracija 0054 (bookmark prije: `0000003c-00000000-00005138-ee1d8209cefc6781a40bbb142ceaa219`),
deploy `af162335` (pregazio `029368b0`, S7). e2e curlom (A sa sadržajem, B bez; skripta u scratchpadu, 64 provjere,
sve OK): A nova org 303, Admin i `autor_id`, rezervirano ime 400 s porukom, popis i „Trenutna” → A zbirka u org (zadana
u izboru), nacrt zadatka bez `org` ide u trenutnu → B profil, zahtjev i postavke 404 dok je skrivena → A uključi Javni
profil → B je nađe u traženju, profil 200 sa „Zatraži pristup”, bez e-maila A; privatna zbirka, zadatak i novi zadatak
u org 404 → B zatraži, A vidi „1 zahtjev” na `/admin/organizacije`, odobri Uređuje → B privatna zbirka 200, sprema A-ov
zadatak (autor i org nepromijenjeni), novi zadatak i bilježnica (iz trenutne) u org s autorom B, postavke i brisanje
403, „Radi u ovoj” 303, org zadana i u „Kopiraj u svoje” → A brisanje neprazne 400 (poruka), kriva potvrda 400,
nakon brisanja sadržaja 303 → profil, zadatak 404 za oba, nema je u popisu; B novi zadatak s kolačićem obrisane ide u
osobnu; bez prijave 302. Snimke 390 px (playwright-core): `/admin/organizacije`, profil, postavke, `/admin/zbirke` bez
vodoravnog pomicanja. Poslije: testne organizacije (5, 6) i sav njihov sadržaj, članstva, zahtjev, zapis aktivnosti o
obrisanoj testnoj bilježnici, `limit_uredaja` NULL, testne sesije i uređaji (≥ 16:09 UTC) obrisani; provjera 0
dodatnih organizacija, 0 zahtjeva, 0 zadataka bez organizacije.

## S9 (5. 12. 2026.)

**900. Aktivnost ostaje osobna (609 a, zamjenjuje otvoreni dio 609).** Pitanje orkestratoru (609 b: Admin vidi izmjene
bilježnica organizacije s imenom umjesto e-maila); odgovor a, auto, potvrditi. Svatko vidi i poništava samo svoje
izmjene. Revizija: prvi Admin organizacije koji traži pregled izmjena članova.

**901. Revizija pristupa** (`research/2026-12-05-revizija.md`): svi ulazi lanca, jedan ZATVORITI, zatvoren u S9. Član
tuđe organizacije (Čita/Uređuje) dobivao je e-mail autora zadatka u `#podaci` urednika (i u podacima popisa
bilježnica). `autor` iz upita zadataka i bilježnica sad dobiva samo superadmin (`bezEmailaAutora`), i vlasnik ga više
ne dobiva jer mu nigdje ne treba. Test `s9-revizija.test.ts`; `s4-zbirke.test.ts` usklađen.

**902. `/admin/api/handle` otkriva samo zauzetost imena u adresi** (prijavljenima, bez imena osobe ni profila): nije
problem dok je admin iza prijave (odluka 2b). Revizija: kad profil izađe na internet.

**903. Staging (5. 12.):** bez migracije. Deploy `249ccbc6` (pregazio `af162335`, S8). e2e cijelog scenarija curlom
(skripta u scratchpadu, 64 provjere, sve OK; A i B postojeći testni računi, C privremeni `@primjer.test` upisan u
staging D1 s osobnom organizacijom): A uključi javni profil, tri zbirke (javno, prijatelji, privatno) s testnim
zadacima → B nađe A u traženju, profil bez e-maila, javna 200, prijatelji i privatna 404 → B zahtjev prijateljstva,
A prihvati → B prijatelji 200, privatna 404, zadatak kroz javnu „samo za čitanje”, spremanje 403 → C privatna 404,
zatraži pristup (303 na profil), članovi 404 → A vidi zahtjev s imenom bez e-maila, C sam ne odobrava (404), A odobri
Čita → C privatna i zadatak 200, „samo za čitanje”, u `#podaci` `"autor":""` i bez e-maila A, spremanje, uređivanje
zbirke i promjena uloga 403 → S6 članovi: A uloga Uređuje 303, `natrag` tuđa adresa → članovi, `natrag` profil →
profil, vlasnik sebi ne miče Admina (poruka) → B kopira javnu zbirku (303), 1 novi zadatak s `izvor_id`, B mijenja
kopiju (200), original nepromijenjen, A vidi „1 kopija” → A ukloni C (privatna 404), B ukloni prijatelja (prijatelji
404); tuđi `Origin` 403, bez prijave GET 302 / POST 401, `x-robots-tag: noindex`. Poslije: testni zadaci (3), zbirke
(4), prijateljstvo, zahtjev, članstvo i korisnik C s organizacijom, sesije, uređaji i aktivnost od početka testa
obrisani; A vraćen na `k3`, skriven, `limit_uredaja` NULL. Provjera: 0 zbirki, 0 prijateljstava, 0 zahtjeva,
4 članstva, 4 korisnika, 0 zadataka bez organizacije.


## S10 (5. 12. 2026.)

**950. Produkcijska D1 prije migracije:** Time Travel bookmark
`00001451-00000000-00005138-c339fd8a2c7bd0d0e4f7596824fef65d` (povratak:
`wrangler d1 time-travel restore logomedo --bookmark=<bookmark>`, vraća cijelu bazu). Prije: zadnja migracija 0051,
13 korisnika, 221 zadatak, 3 bilježnice. `origin/main` (`9e1b863`) bio je predak grane, rebase nije trebao; testovi
623 pass, 0 fail, `skipped 0`, check i build zeleni.

**951. Migracije 0052, 0053, 0054 na produkciji, sve ✅.** Provjera: 0 zadataka i 0 bilježnica bez `org_id`,
0 korisnika bez osobne organizacije; 13 organizacija, 13 članstava (svaki vlasnik u svojoj); 0 zadataka i 0
bilježnica u organizaciji koja nije osobna organizacija autora (dakle svatko vidi točno svoje kao prije).

**952. Merge i deploy:** `organizacije` fast-forward u `main` (`9e1b863..09c3d17`), deploy iz čistog stabla
`20915a1a` (pregazio `81c71c0f` od 14:42, `origin/main` bez naših commita). Bez prijave: `/` 200, `/admin/zadaci`,
`/admin/zbirke`, `/admin/organizacije`, `/admin/o` 302 na login, nepostojeći `/b/...` 404. Ručna provjera iza
prijave čeka korisnika (passkey), pitanje na vrhu `S10.md`.

**953. Ručna provjera na produkciji (Brave `ms@ff.hr`, superadmin), bez razlike.** `/admin/zadaci` 121 gotovih
zadataka po područjima, autori kao prije; `/admin/o/ja` → `/admin/o/k1` (osobna, „bez imena profila”, profil
skriven, 0 zbirki); `/admin/organizacije` „k1 (osobna)”, Admin, 1 član; `/b/proba-kolo-slova` (0/4) i
`/b/bozicni-zadaci` (0/49) rade bez prijave. Zbirka: napravljena privatna „Provjera S10” u `k1`, popis za dodavanje
nudi samo vlastite zadatke (#43, #48, #49) i bilježnicu #6, pa obrisana (meko, ostaje pod „Obrisane”). Sitnica
(potvrditi): naslov profila bez naziva pokazuje privremeni handle `k1`; korisnik ga mijenja u Postavkama. Lanac
zatvoren.
