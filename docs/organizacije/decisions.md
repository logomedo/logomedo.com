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
