# Zadaci: predlošci, instance, rješavanja

Status (2026-11-14): radni listić po glasovima. Na `/admin/predlosci` kartica „Radni listić” ima višestruki izbor glasova
(riječ ima barem jedan, na odabranoj poziciji ili bilo gdje) i višestruki izbor glasova koji se isključuju (nema ih nigdje u riječi,
po fonemima: „bez L” ne izbacuje LJ). Ispod piše koliko će slika biti. S odabranim glasovima listić dobije sve takve riječi sa slikom
abecedno (do 150 kartica, 12 po stranici) i naslov „Glasovi L, R – inicijalna pozicija, bez Š”; samo isključivanje daje 12 nasumičnih.
Pravilo je u `src/lib/zadaci/listic-glas.ts` (+ test), isto u obrascu i na poslužitelju.
„Uz samoglasnike” (19. 11. 2026., kvačica ispod Pozicije, samo Radni listić i Prebrajanje): glas na odabranoj poziciji smije imati
do sebe samo samoglasnike (A E I O U), jer se S na početku najprije vježba uz samoglasnik: inicijalno SOK, SUNCE (ne STOL, SNIJEG),
medijalno KOSA (ne MASKA), finalno NOS (ne MOST). Računa se iz fonema riječi (`uzSamoglasnike`), ne iz `rijec_glas`, pa ne treba
migracija; pozicija u fonemima je ista kao u `pojave` (prvi, zadnji, ostalo). Uz „Skupine” se ne može uključiti. Polje `uz_samoglasnike=1`
u `POST /admin/api/zadatak`; zadatku se ne pamti (listić nema `po_glasovima`), vidi se samo u naslovu „…, uz samoglasnike”.
Slogovni R (SRCE, PRST) se ne računa kao samoglasnik.
Logopedski mod (`/admin/postavke`, `korisnici.logopedski_mod`, migracija 0029, zadano uključen): samo s njim predlošci imaju
„Po glasovima…”, i to Radni listić, Prebrajanje, Uparivanje, Povezivanje, Izbaci uljeza, Prvi glas, Koji glas čuješ i Gdje je glas (jedan dijalog, polja po vrsti).
Prebrajanje uzima samo riječi s glasom; rima traži skupinu rime s riječi s glasom i stavlja je kao zadanu (lijevu) sliku, ostale
su slobodne (`Postavke.cilj` u `slozi`); „bez” vrijedi za sve slike. Prvi glas: odabrani glasovi su krugovi (do 6), bez pozicije.
Scena i Vizualna percepcija gumb nemaju (scenu slaže logoped, percepcija se ne izgovara). Dijalog broji građu funkcijom `moguce`.
Zašto rima samo na zadanoj slici (produkcija 14. 11. 2026., 575 riječi sa slikom, rima do 3 sloga nije uračunata): parova rime s
glasom R 32, K 29, L 29, S 25, M 14, Š 11, G 10, Z 9, Č 8, C 5, Ž 2, DŽ/Đ 0; skupina od 3+ za uljeza R 14, K/L 12, S 9, ostali 0–7.
Traženje glasa na svim slikama reda ostavilo bi zadatak praznim za većinu glasova.
Veličina slika listića: „Prema broju slika” (`auto`) ili fiksna mreža stupaca × redova (`raspored: "2x3"`; gumbi 1×1, 1×2, 2×2,
2×3, 3×3, 3×4 i vlastita do 5 × 6). Na stranicu stane stupaca × redova slika (`poStraniciListica`), isto u PDF-u i HTML ispisu.
Gumb „Složi” u editoru i dalje slaže nasumično, bez glasa.
Slogovi i prvi glas ne uzimaju izraze od više riječi (razmak ili crtica: ČAROBNI ŠTAPIĆ, LUK-STRIJELA, MORSKI PAS, KAMP KUĆICA),
ni generator ni ručni izbor slike (`jednaRijec` u `vrste.ts`); listić i ostale vrste ih i dalje nude.
Status (2026-11-07): vrsta `prvi_glas` (kolo slova, izdvajanje prvog glasa) i teme boja kola na produkciji
(migracija 0022, deploy 827268e0; Time Travel bookmark prije migracije `00000316-00000000-0000511c-2e2ec4f124f229bf0fb1ae028f8363fc`).
Provjereno u Braveu na produkciji: zadatak 43 (editor, „Dijete rješava”, Ispis, PDF složen bez preuzimanja) i probna javna
bilježnica `/b/proba-kolo-slova` (id 6, još postoji: obrisati ili zadržati za Anitu). Zvuk i uspravni prikaz na produkciji nisu provjereni.
Status (2026-11-02, navečer): vrsta `percepcija` (vizualna percepcija: pronađi različitu / dvije iste) na produkciji
(migracija 0016, deploy 6fbc6ea3; Time Travel bookmark prije migracije `0000008a-00000182-00005117-78b34e56455b0d3413ecebd7a5cb87ee`).
Na produkciji još nema nijednog zadatka te vrste.
Status (2026-11-02, kasnije): Flutter aplikacija igra scene i bilježnice (`/api/v1/admin/biljeznice`, `/zadaci`; ostale vrste u aplikaciji još nemaju renderer).
Status (2026-11-02): vrsta `scena` i pozadine na produkciji (migracija 0010, deploy 2. 11.); na produkciji još nema nijedne pozadine.
Status (2026-10-31): baza (`migrations/0004_zadaci.sql`) i admin za sve četiri vrste su na produkciji
(`/admin/predlosci` za novi zadatak iz vrste, `/admin/zadaci` za gotove zadatke s mekim brisanjem i vraćanjem): editor, pregled „Dijete rješava” i A4 ispis. Djeca i spremanje rješavanja još nemaju UI. Vrste zadataka se dopisuju
u odjeljak „Vrste zadataka” kako ih Matija opisuje.

## Opseg (odluka 2026-10-31)

Ova aplikacija je **samo admin**: izrada strukture sadržaja (katalog, vrste zadataka, zadaci).
Aplikacije za krajnje korisnike (logopedi, djeca) bit će zasebni frontendi koji čitaju isti
sadržaj preko API-ja. Zato se pitanja tko rješava, uvoz starih korisnika i prijava logopeda
odgađaju do prvog takvog frontenda. Model ih i dalje predviđa (`autor_id`, `rjesavanja`), ali se
sada ne grade.

Analiza starih listića i koji su podaci kvalitetni: `../preuzimanje/docs/legacy-kvaliteta.md`.

## Pojmovi

| Pojam | Što je | Tko ga stvara |
|---|---|---|
| **Vrsta zadatka** (predložak) | Tip zadatka: kakav sadržaj prima, kako se uređuje, rješava, ispisuje i boduje | developer, u kodu |
| **Zadatak** (instanca) | Jedna vrsta + konkretan sadržaj (riječi, slike, rečenice, naslov). Stari radni listić je jedna instanca vrste `listic` | logoped |
| **Rješavanje** | Jedan pokušaj jednog rješavatelja na jednoj verziji zadatka: odgovori, rezultat, vrijeme | rješavatelj |

```mermaid
flowchart LR
  V["Vrsta zadatka<br/>(kod: schema + editor + rješavač + ispis)"] -->|1:N| Z["Zadatak<br/>(logoped, sadržaj JSON)"]
  Z -->|1:N| ZV["Verzija zadatka<br/>(nepromjenjiv snapshot)"]
  ZV -->|1:N| R["Rješavanje<br/>(rješavatelj, odgovori, rezultat)"]
  L[Logoped] -->|autor| Z
  K[Rješavatelj] -->|rješava| R
  Z -.->|sadržaj se poziva na| KAT[(Katalog: riječi, slike)]
```

## Odluke u modelu

1. **Vrsta zadatka živi u kodu, ne u bazi.** Svaka vrsta treba vlastiti editor, rješavač i
   ispis, pa je to TS modul (`src/zadaci/<kod>/`): `schema` (zod) za sadržaj, `Editor`,
   `Rjesavac`, `Ispis` (PDF/print) i `ocijeni(sadrzaj, odgovori)`. U bazi je samo `kod`.
2. **Sadržaj instance je JSON** validiran schemom vrste. Slike i riječi se referenciraju po
   `rijec_id` / `slika_id` iz kataloga, ne kopiraju; vlastiti tekst (rečenica umjesto naslova
   kartice) ide u JSON.
3. **Verzije.** Kad logoped uredi zadatak koji je već netko rješavao, nastaje nova verzija;
   rješavanja ostaju vezana uz verziju koju su vidjela. Inače bi stari rezultati značili nešto drugo.
4. **Listić = zadatak.** Stari listić (naslov + kartice slika/riječ) je vrsta `listic`; ispis
   kao danas, a rješavanje je opcionalno (vrsta može biti samo za ispis).
5. **Multiuser.** Svaki zadatak ima `autor_id`; vidljivost `privatno | dijeljeno | javno`
   (javno = drugi logopedi mogu kopirati u svoje, s `izvor_id`).
6. **Prijava logopeda nije Cloudflare Access.** Access ostaje za admin. Logopedi: e-mail
   (magic link / OTP) + passkey, ista mehanika kao admin sesije, zasebne tablice.
7. **Dijete nema račun (odluka 2026-10-31).** Zadatke uvijek ispunjava dijete s logopedom, na
   logopedovom uređaju, u logopedovoj sesiji. Logoped vodi svoju bazu djece; svako rješavanje
   bilježi koje dijete, koji zadatak (i verziju) i kada, pa se po djetetu vidi kronologija.
   Dijete pripada jednom logopedu i drugi logopedi ga ne vide. O djetetu se čuva minimum
   (nadimak ili šifra koju logoped razumije, godina rođenja, napomena), ne puno ime ni OIB:
   to su podaci o zdravlju maloljetnika (GDPR čl. 9).

## Implementacija

| Što | Gdje |
|---|---|
| Tablice | `migrations/0004_zadaci.sql` |
| Vrste: normalizacija, provjere, ocjena, generator | `src/lib/zadaci/vrste.ts` (+ test) |
| Ključ rime, slogovi | `src/lib/zadaci/rima.ts` (+ test) |
| Odnosi (rima, prvi glas/slog, zadnji glas) | `src/lib/zadaci/odnosi.ts` (+ test) |
| Upiti, verzije | `src/lib/zadaci/baza.ts` |
| Editor i A4 ispis (DOM u pregledniku); pregled za dijete je igra bilježnice | `src/lib/zadaci/klijent.ts`, `src/pages/admin/zadaci/[id]/index.astro`, `[id]/dijete.astro`, `src/components/IgraDjeteta.astro` |
| PDF za ispis (u pregledniku, pdf-lib + fontkit) | `src/lib/pdf/`: `model.ts` (stranice), `ispis-pdf.ts` (crtanje, + test), `svg.ts` (bor i grančice kao vektor), `preglednik.ts` (fontovi, slike, preuzimanje); slike s CDN-a kroz `/cdn/<ključ>` (`src/pages/cdn/[...kljuc].ts`) |
| API | `POST /admin/api/zadatak` (novi), `POST /admin/api/zadatak/:id` (JSON spremi, form obriši), `POST /admin/api/rijeci` (nova riječ) |

**PDF.** Glavni ispis je „Preuzmi PDF” (pogled Ispis u editoru i `/b/<slug>/ispis`), kao u starom
LogoMedu (pdfmake). PDF se slaže u pregledniku: Nunito 800/900 iz `public/fonts/` kao podskup (hrvatska
slova), slike smanjene na ≤ 800 px JPEG (PDF bilježnice ~1–2 MB, ne 6 MB), raspored kao HTML ispis
(odabir 3 reda, uljez 4, povezivanje 1 stranica, listić 3 × 4). Slike idu kroz `/cdn/` jer
cdn.logomedo.com nema CORS, a CSP stranice dopušta `connect-src 'self'`. Gumb „Ispiši” (dijalog
preglednika) je uklonjen 14. 11. 2026.: ispis iz preglednika imao je dosta problema, PDF je jasniji.
HTML pogled Ispis ostaje kao pregled.

Izmjereno na produkciji 1. 11. 2026. (Božićna rima, 6 stranica, 14 slika): 1009 KB, ~1,5 s od klika.
Bez smanjivanja slika isti PDF ima 5,8 MB. Zamke: u `drawSvgPath` pdf-lib skalira i debljinu crte i
crtkanje (pišu se u SVG jedinicama, ne u točkama); `color` bez `borderWidth` samo puni, bez obruba. U
lokalnom devu prvi `import()` pdf-lib-a zna izazvati Vite reload stranice (optimizacija ovisnosti).
Gumb u admin editoru nije isproban u pregledniku (prijava passkeyem), dijeli kod s javnim ispisom.

U editoru se slika bira iz cijelog kataloga (pretraga po riječi ili `-rima`, filtri „rimuje se / ne rimuje
se s …”); riječ koje nema može se odmah dodati u katalog (bez glasa), a slika joj se generira na
stranici riječi. Dok riječ nema sliku, prikazuje se riječ.

Stil slika je po zadatku (`zadaci.stil`, zadano `ilustracija`, migracija 0018), izbor „Slike” u
ploči editora. Redoslijed: odobrena u stilu zadatka, odobrena u drugom stilu, kandidat u stilu,
bilo koji kandidat (`slikaUStilu`). Vrijedi za editor, ispis i `/api/v1/admin/zadaci/{id}`; u
bilježnici vrijedi stil bilježnice. Prije (do 3. 11. 2026.) editor je uzimao zadnju sliku bez obzira
na stil, pa je npr. SNJEGOVIĆ bio bojanka iako ima odobrenu ilustraciju.

## Skica tablica (D1)

```sql
korisnici        (id, email UNIQUE, ime, uloga 'logoped'|'admin', legacy_uid, created_at)
zadaci           (id, autor_id, vrsta, naslov, vidljivost, izvor_id, aktivna_verzija, created_at, updated_at, obrisan_at)
zadatak_verzije  (zadatak_id, verzija, sadrzaj JSON, created_at, PRIMARY KEY (zadatak_id, verzija))
djeca            (id, logoped_id, nadimak, godina_rodenja, napomena, created_at, arhivirano_at)
rjesavanja       (id, logoped_id, dijete_id, zadatak_id, verzija, odgovori JSON, rezultat, zapoceto_at, zavrseno_at)
-- kronologija djeteta: INDEX rjesavanja (dijete_id, zapoceto_at)
-- logoped_id je u rješavanju i kad dijete kasnije prijeđe drugom logopedu: tko je vodio taj sat
```

Nema tablice dodjela ni poveznica: dijete ne dobiva zadatke izvan sata kod logopeda. Ako se
kasnije uvede „plan terapije” (koji zadaci za koje dijete), to je zasebna tablica, ne preduvjet.

## Otvorena pitanja (odgođeno do frontenda za krajnje korisnike)

1. ~~Tko rješava?~~ Riješeno: odluka 7.
2. **Stari korisnici** (130 u Auth, s scrypt hashevima): uvesti s istim lozinkama, uvesti samo
   e-mailove (prijava novim načinom), ili krenuti od nule?
3. **Stari listići** (468): uvesti kao zadatke vrste `listic` njihovim autorima?

## Područja (taksonomija)

Područje → podpodručje je podatak u bazi (admin ga uređuje), vrsta zadatka je kod. Jedna vrsta
može služiti u više podpodručja.

| Područje | Podpodručje | Vrste |
|---|---|---|
| Korekcija artikulacije | Slogovi: duljina riječi i slogovna analiza (prvo podpodručje) | `slogovi` |
| Korekcija artikulacije | glas × pozicija (postojeći katalog) | `listic` |
| Predvještine čitanja i pisanja | Prepoznavanje rime | `odabir`, `povezivanje`, `uljez` |
| Predvještine čitanja i pisanja | Vizualna percepcija | `percepcija` |
| Predvještine čitanja i pisanja | Prvi glas u riječi | `prvi_glas` |
| Predvještine čitanja i pisanja | Orijentacija: red i stupac, prvi i zadnji (plan 9. 11.) | `orijentacija` |
| Razumijevanje i rječnik | Situacije: što pripada | `scena` |

```sql
podrucja  (id, roditelj_id, naziv, slug, redoslijed)   -- stablo, 2 razine zasad
zadaci    (..., podrucje_id)                           -- podpodručje kojem instanca pripada
```

## Vrste zadataka

**Mehanika je vrsta, odnos je parametar.** Tri zadatka za rimu su tri mehanike: odaberi jedan od
ponuđenih, poveži parove, pronađi uljeza. Rima je samo odnos po kojem je sadržaj složen. Iste
mehanike kasnije nose „isti prvi glas”, „isti broj slogova”, „isti zadnji glas”, pa se ne pišu
tri nova modula. Zato:

- sadržaj instance **eksplicitno** sadrži točan odgovor (koju sliku, koji par), ne računa se pri
  rješavanju; logoped ima zadnju riječ, a automatsko prepoznavanje rime je samo pomoć pri izradi
- `odnos` je polje sadržaja: služi generatoru, filtriranju, uputi i opisu, ne ocjenjivanju
- jedna instanca ima **više stavki** (redaka), kao listić: 4–6 redaka je jedna stranica ispisa
- rješavanje bilježi **što je dijete odabralo**, ne samo točno/netočno: koji distraktor zbunjuje
  je logopedu korisna informacija

### Odnosi (15. 11. 2026.)

`odabir`, `povezivanje` i `uljez` nose `odnos` (`src/lib/zadaci/odnosi.ts`, + test). Svaki odnos je **ključ
riječi**; dvije riječi su u odnosu ako imaju isti ključ:

| `odnos` | Gumb | Ključ | Podpodručje predloška |
|---|---|---|---|
| `rima` | Rima | ključ rime (`rima.ts`, ručni ili iz pravopisa) | Prepoznavanje rime |
| `pocetni_glas` | Isti prvi glas | prvi fonem (LJ, NJ, DŽ su jedan) | Prvi glas u riječi |
| `pocetni_slog` | Isti prvi slog | jednosložna riječ cijela (LAV), inače do prvog samoglasnika, otvoreni slog (MA-ČKA, RIJE-KA, KR-TICA) | Slogovi |
| `zavrsni_glas` | Isti zadnji glas | zadnji fonem | (nema, prazno) |

Glas i slog uzimaju samo jednu riječ (izraz ČAROBNI ŠTAPIĆ nema ključ); rima gleda zadnju riječ izraza.
Prvi slog kao otvoreni slog je odluka: MAČKA je MA-, ne MAČ-, pa MAČKA i MAJMUN idu zajedno, a LAV i LAMA ne.
Odnos bira gumb predloška (`nacin` u `POST /admin/api/zadatak`), izbornik „Odnos” u „Po glasovima…” i prekidač
„Što povezuje slike” u editoru. Prekidač na zadatku sa slikama pita „Složiti nove slike po odnosu …?” i na „Da”
složi zadatak iznova po novom odnosu (`slozIznova` u `klijent.ts`, isto kao „Složi automatski”, s trenutnim brojem
redova i napisanim stupcima; izlazak iz „Riječ i slika” vraća slike); na „Odustani” ne mijenja ništa. Prazan zadatak
samo promijeni odnos. Do 17. 11. 2026. prekidač nije dirao slike, pa se na zadatku ništa nije vidjelo („nema
smisla da se može klikati”). Zadanu uputu zamijeni uputom novog odnosa; vlastitu uputu ostavlja. Stari zadaci bez polja su `rima`. Uputa za papir (PDF, ispis
bilježnice) ide iz odnosa (`zadanaUputa`). Građa na produkciji 15. 11. 2026. (riječi sa slikom do 3 sloga):
skupina 3+ za uljeza ima rima 46, prvi glas 27, prvi slog 53, zadnji glas 25.

Po glasovima (isti dan, nakon isprobavanja: gumbi i „Po glasovima…” rade isto): u logopedskom modu gumb
odnosa otvara dijalog glasova s tim odnosom, a zasebnog „Po glasovima…” na te tri kartice nema. Redovi se slažu
**po jedan za svaki odabrani glas**, redom (`poCiljevima` u `odnosi.ts`, isto u brojanju dijaloga i na
poslužitelju); najmanje 4 (jedan glas daje 4 reda tog glasa), povezivanje do 8 parova. Prije je uvijek bilo 4
reda iz bilo kojeg odabranog glasa, pa je za 6 glasova davalo „4 para od 6 mogućih”.
Skupina se dijeli na više redova s različitim riječima (17. 11. 2026., `poCiljevima(…, velicina)`): prije je
svaka skupina davala najviše jedan red, pa je uljez „Isti prvi glas” s C (sve riječi na C su jedna skupina) imao
samo jedan red. Sad redova ima koliko traži „Broj redova”, dok ima neiskorištenih riječi s glasom; prvo idu
nenačete skupine, a ostala mjesta u redu prvo dobiju riječi bez glasa. Povezivanje iznimka: kad bi svi parovi bili
iz iste skupine (samo C, prvi glas), svaka lijeva ide uz svaku desnu i dijete može povezati bilo kako (zadatak 148),
pa je tada jedan par s glasom, a ostali iz drugih skupina (`slozi`, isto broji `rasporedOdnosa`). S više glasova
(C, S) parovi istog glasa smiju se ponoviti.

Odabir se sprema u sadržaj (`po_glasovima: { glasovi, oznake, pozicija, bez }`, samo za zadatke složene po
glasovima). Editor tada pri biranju slike bez uzora (zadana, lijeva, nova u uljezu) uključi filtar tih glasova
(gumb „Glasovi S, Z – inicijalna pozicija”, može se isključiti; uz uzor vrijedi filtar odnosa), a „Složi
automatski” slaže po njima. Pojave glasova editor dobiva iz `rijec_glas` (`glasoviRijeci()` u `baza.ts`).
Zadaci složeni prije 15. 11. 2026. navečer to polje nemaju. Odnos u dijalogu sam postavi poziciju glasa: prvi glas i prvi slog inicijalna, zadnji glas finalna, rima bilo gdje (može se promijeniti).

Sljedeće (traženo 15. 11.): odnosi po značenju (koja životinja što jede, suprotnosti). Oni nemaju ključ iz pisanja, nego
trebaju parove u katalogu (nova tablica parova riječi), pa ih `uOdnosu` neće računati iz ključa.

Svaka slika je `rijec_id` iz kataloga (slika se bira po stilu pri prikazu). Od 10. 11. 2026. to može biti i
**znak** (slovo, brojka) iz kataloga znakova: isti `rijec_id`, crta se kao znak (docs/katalog.md, „Znakovi”).

**Napisano umjesto slike** (16. 11. 2026., `src/lib/zadaci/napisano.ts`): u uparivanju, povezivanju i uljezu
svako polje može umjesto slike pokazati napisanu riječ (dijete čita). U sadržaju je to **negativan id**: `-id` je
riječ `id` iz kataloga, napisana. Odnosi i provjere rade kao za sliku (KRAVA napisano rimuje se s TRAVA), a
`rijeciU` vraća id riječi. Prikazi traže riječ kroz `mapaRijeci()`, koja uz svaku riječ dodaje napisanu inačicu
(`slika: null`, `napisano: true`): editor i igra je crtaju Andikom prema duljini riječi, igra bez zvučnika,
HTML ispis bez natpisa ispod, PDF Andikom (`SlikaPdf.napisano`). U editoru: „Slika | Riječ” ispod svakog polja (do 17. 11. 2026. gumb „Aa napiši / Aa napisano”) i
„Zadane / Ponuđene / Lijevi stupac / Desni stupac / Sva polja: napisano” odjednom; nova riječ u napisanom polju
ostaje napisana, „Složi automatski” zadržava napisane skupine. Brojke i slova nisu napisane riječi, nego znakovi.
Prazno polje (novi red, „+ Dodaj red/par”) preuzima oblik svoje skupine (`novoPoljeNapisano`): napisana skupina →
napisana riječ; mješovita skupina → slika; prazan zadatak „Riječ i slika” → zadane i desni stupac napisani. Do
17. 11. 2026. novi red je uvijek dobivao sliku (zadatak 141, peti red, `zadana: 7` umjesto `-7`).
Flutter app napisana polja još ne crta (ionako crta samo scenu).

**Odnos „Riječ i slika”** (`ista_rijec`, 16. 11. 2026., na traženje nakon isprobavanja): par je napisana riječ i
slika iste riječi, dijete čita. Uparivanje: zadana je napisana riječ, dolje tri slike, točna je slika te riječi.
Povezivanje: lijevo slike, desno iste riječi napisane. Ključ je sama riječ, pa su slika 5 i napisano −5 u odnosu,
a ista slika dvaput nije. Generator uzima samo riječi sa slikom; odabir ovog odnosa u editoru sam napiše zadane /
desni stupac i ostavi slike ponuđenima / lijevo. Uljez ga nema (`odnosiZa`). U predlošcima je gumb „Riječ i slika”
uz ostale odnose, bez vlastitog podpodručja.

**Odnos „Prvi glas i slika”** (`glas_slika`, 2. 12. 2026., Anita): veliko slovo iz kataloga znakova i slike koje
počinju tim glasom (LJULJAČKA uz LJ, ne uz L); svaki red (par) ima drugo slovo. Povezivanje: lijevo slovo, desno
slika. Uparivanje: zadano je slovo, tri slike, jedna počinje tim glasom. Uljez: u polju 0 slovo, pa tri slike; dvije
počinju glasom, uljez ne (slovo u igri nije klikabilno). Ključ je prvi glas (kao `pocetni_glas`); provjere slova i
slika u `provjeri` vrijede za svaki red sa slovom. Generator (`slozGlasSliku` u `vrste.ts`) dobiva znakove kroz `Postavke.znakovi` (inače ih `zaGenerator`
izbacuje); po glasovima prvo po jedan par za svaki odabrani glas, ostalo nasumična slova. U predlošcima je gumb
u podpodručju „Prvi glas u riječi” i u dijalogu „Po glasovima…” za sve tri vrste (uljez treba dvije slike glasa).

### `odabir`: zadana slika, odaberi onu koja ide uz nju

Gore jedna slika, ispod tri; jedna je u odnosu sa zadanom (rimuje se, isti prvi glas…).

```ts
{ odnos: 'rima' | 'pocetni_glas' | 'pocetni_slog' | 'zavrsni_glas', stavke: [{ zadana: rijec_id, ponudeno: [rijec_id, rijec_id, rijec_id], tocno: 0..2 }] }
odgovori: [{ stavka, odabrano: 0..2, ms }]
```
Ispis: zaokruži. Distraktori ne smiju biti u odnosu sa zadanom (provjera u editoru).
Na papiru (od 14. 11. 2026.): zadana slika s debelim okvirom, puna strelica, a tri ponuđene u zajedničkoj
svijetlosivoj podlozi (#f1eee8), da se vidi da se bira jedna od njih. Prije su između stajale četiri crtice, što je
logopedici bilo nejasno. Isto u PDF-u (`ispis-pdf.ts`), HTML ispisu editora i `/b/<slug>/ispis`; u HTML-u
podloga i strelica trebaju `print-color-adjust: exact`, inače ih preglednik ne ispiše.

### `povezivanje`: dva stupca, poveži parove (rima ili drugi odnos)

```ts
{ odnos: 'rima', parovi: [{ lijevo: rijec_id, desno: rijec_id }], desno_redoslijed: [indeks_para, ...] }
// lijevi stupac ide redom parova; desni po desno_redoslijed (spremljen, isti na ekranu i papiru)
odgovori: [{ lijevo: i, desno: k, ms }]   // svaki pokušani spoj, i krivi; k = mjesto u desnom stupcu
```
Ispis: crte između stupaca. 3–5 parova. Nijedna slika iz `lijevo` ne smije biti u odnosu s dvije iz `desno`.

### `uljez`: četiri u redu, tri su u odnosu, jedna ne

```ts
{ odnos: 'rima', stavke: [{ slike: [rijec_id ×4], uljez: 0..3 }] }
odgovori: [{ stavka, odabrano: 0..3, ms }]
```
Ispis: prekriži uljeza.

### `scena`: ilustracija situacije, dijete bira sve što pripada

Prema primjeru Matije (2. 11. 2026., „Pečemo kolačiće! Što nam sve treba?”): preko cijelog ekrana je
ilustracija situacije, na vrhu pitanje sa zvučnikom (čita se naglas), uz donji rub traka gumba sa
slikama iz kataloga. Neke pripadaju situaciji, ostale su ometači (KIŠOBRAN, ČEKIĆ u kuhinji).

```ts
{ pozadina_id: Id, gumbi: [{ rijec_id: Id, tocno: boolean }] }   // do 10 gumba, redoslijed spremljen
// pitanje = zadaci.uputa
odgovori: [{ gumb: i, ms }]                                         // svaki dodir, i krivi
ocjena: svaki gumb je jedna odluka: točan dirnut ili ometač nedirnut = točno
```

- **Rješavanje:** točan gumb dobije kvačicu i ostaje označen, krivi se zatrese; gotovo kad su dirnuti
  svi točni, a ometači se tada ugase. U bilježnici je scena jedan ekran (jedna lampica), preko cijelog
  ekrana; nakon rješenja izblijedi pa se vidi bor.
- **Pozadina** je situacija s dvije slike, uspravnom i vodoravnom (`pozadine`, `pozadina_slike`,
  migracija 0010). Igra uzima onu koja odgovara ekranu i prebacuje pri okretanju (pogođeni ostaju);
  ako postoji samo jedna, prikazuje nju s obrubom (`object-fit: contain`). Ispis (A4) uzima uspravnu.
- **Raspored gumba se računa**, logoped bira samo slike: vodoravno jedan red, uspravno dva reda
  (više od 4 gumba). Mjere su u `cqmin`/`cqw` kontejnera scene, pa isto izgleda u adminu i na tabletu.
- **Jedan prikaz za admin i igru:** `src/lib/scena-prikaz.ts` + `src/lib/scena.css`. Admin
  „Dijete rješava” crta scenu u okviru tableta 4:3 ili 3:4 (prekidač), s brojem pogođenih i krivih.
- **Pozadine**, u sučelju **Situacije** (`/admin/situacije`, kartica u Katalogu; `/admin/pozadine` preusmjerava; `src/lib/pozadine.ts`): admin ih učitava i odmah su javne (isti
  ključ `pozadine/<id>/<hash16>.<ext>` u privatnom i javnom bucketu, bez pregleda kandidata).
  Zamjena slike iste orijentacije briše staru iz oba bucketa i iz edge cachea. Brisanje je meko i
  dopušteno samo dok je nijedan zadatak ne koristi. Admin slike čita kroz `/cdn/<ključ>` (radi i
  lokalno), javne stranice s `cdn.logomedo.com`. Generiranje pozadina kroz runner još ne postoji.
- **Validacija** (isto u pregledniku i na serveru): PNG/JPEG/WebP, najviše 8 MB, kraća strana barem
  600 px, ne kvadrat, omjer najviše 2,2 : 1, najviše dvije slike i ne obje iste orijentacije;
  orijentacija se čita iz zaglavlja datoteke (`src/lib/dimenzije.ts`), ne vjeruje se pregledniku.
  Naziv barem 3 znaka. U editoru su upozorenja: nema pozadine, nema pitanja, manje od 2 slike,
  nijedna točna, nema ometača, ista riječ dvaput, prazan gumb, pozadina bez jedne orijentacije.
  Spremanje je dopušteno i s upozorenjima (nacrt), ali bilježnica preskače scenu bez pozadine ili
  bez ijedne točne slike.
- **Druga orijentacija situacije** (`src/lib/pozadine-generiranje.ts`, migracija 0020): kad situacija ima samo
  uspravnu ili samo vodoravnu sliku, gumb „Izgeneriraj iz …” stavi posao u `pozadina_generiranja`. Lokalni runner
  ga uzima prije poslova riječi, šalje postojeću sliku Vertexu kao predložak (`VERTEX_PREDLOZAK=1`) s omjerom
  zamijenjenih stranica (3:4 → 4:3, zaokruženo na podržani) i uputom „ista slika, samo prošireni kadar”. Rezultat
  odmah postaje slika te orijentacije (`izvor = 'agy'`, bez pregleda); ako ne valja, makne se i ponovi.
- **Dupliciraj situaciju**: bez upute kopija s obje slike (datoteke se kopiraju pod novi ključ). S uputom
  („pomakni djecu gore, dolje dodaj snijega”) kopija ostaje bez slika, a posao u istom redu (`iz = u`, isti omjer)
  iz odabrane slike izvorne situacije napravi izmijenjenu (`promptIzmjene`). Neuspjeli posao: „Pokušaj ponovo”.

Zamka migracije 0010: CHECK se u SQLite ne mijenja, pa se `zadaci` slaže ponovno. `DROP TABLE` uz
uključene ključeve radi implicitni DELETE (kaskada bi obrisala verzije), a odgođene povrede od
`biljeznica_zadaci` `RENAME` ne poništava pa COMMIT pada. Zato se djeca prvo spreme sa strane i
obrišu, a nakon `RENAME` vrate. Provjereno na kopiji lokalne baze.

### `prvi_glas`: kolo slova, pronađi slike koje počinju glasom

Prema Matiji (7. 11. 2026.): kolo sa svim slovima hrvatske abecede, dijete ga stisne, kolo se
zavrti i stane na slovo, slovo iskoči, a dijete među 12–15 slika pronalazi one koje počinju tim
glasom.

```ts
{ kolo: string[] /* slova na kolu, zadano svih 30 */, boje: "sareno" | "crveno-bijelo" | "crveno-bijelo-plavo", krugovi: [{ slovo, slike: [rijec_id] /* 12–15 */, tocno: [i] }] }
odgovori: [{ stavka: krug, odabrano: slika, ms }]   // svaki dodir, i krivi
ocjena: krug je točan ako su pronađene sve slike s glasom bez ijednog krivog dodira
```

- **Kolo nije stvarno nasumično**: staje na `slovo` kruga (uz mali pomak unutar polja), jer slike
  kruga moraju odgovarati slovu, a isti krug ide i na papir. Logoped bira slovo ili „Nasumično
  slovo” (samo slova za koja katalog ima barem 3 riječi). Za više slova u jednom zadatku dodaje se
  više krugova; svaki krug je jedan ekran (lampica) u bilježnici.
- **Prvi glas iz pravopisa** (`prviGlas` = prvi element `fonemi()`): LJ, NJ i DŽ su jedan glas, pa
  LJULJAČKA ne počinje glasom L, a KONJ ne smeta. `tocno` je spremljen (za ocjenu bez riječi), ali
  ga editor uvijek preračuna iz riječi; ručno se ne označava.
- **Generator** (`slozKrug`): 3–5 riječi s glasom (koliko katalog ima), ostalo ometači s drugim
  prvim glasom, svaka riječ jednom; riječi sa slikom ako ih ima barem 12.
- **Upozorenja:** krug bez slova, slovo kojeg nema na kolu, prazne slike, nijedna ili sve slike s
  glasom, ista riječ dvaput.
- **Slova na kolu** (`kolo`, zadano svih 30): logoped dodirom na slovo u editoru makne ga s kola ili
  vrati (najmanje 2). „Samo slova krugova” ostavi na kolu samo slova na koja kolo staje (Matija,
  7. 11.: na kolo samo odabrana slova, ne sva). Do 8 slova polja su široka, pa su slova veća i
  bliže sredini polja (`kolo-slova.ts`).
- **Krug sa slovom koje nije na kolu** (8. 11.): ostaje u editoru (select „Z (nije na kolu)” i
  crvena napomena), ali ga igra bilježnice i „Dijete rješava” preskaču (`krugUIgri`). Prije je kolo
  u tom slučaju stalo na prvo polje (A), a dijete je tražilo slike drugog glasa. `koloSlova` za
  svaki slučaj ubaci cilj na kolo (`slovaKola`), da kolo i slike nikad ne govore različito.
- **Mobitel** (8. 11., Matija): uspravno i uže od 600px mreža slika ima 2 stupca (kartica 42vw u
  igri, 1fr u adminu), ekran igre se lista, a pitanje sa slovom je `sticky` na vrhu. Tablet ostaje
  3 (uspravno) ili 4–5 stupaca. Provjera: Playwright `devices["iPhone 13"]` / `["iPad (gen 7)"]`
  na /b/proba-kolo-slova; admin pregled na mobitelu nije gledan (passkey).
- **Boje kola** (`boje` u sadržaju, `BOJE_KOLA`): šareno (zadano), crveno-bijelo, crveno-bijelo-plavo; bira se u editoru
  uz slova. Na crveno-bijelim kolima pobjedničko polje zasvijetli žuto (bijelo se ne bi istaknulo).
  Crveno-bijelo s neparnim brojem slova: prvo i zadnje polje bi bila crvena jedno do drugog, pa se
  do 15 slova slova na kolu ponove dvaput (kolo stane na jedno od dva polja slova), a od 17 jedno
  polje bude zlatno.
- **Kolo** (`src/lib/kolo-slova.ts` + `.css`): SVG, okretanje kroz rAF s easeOutQuart (~4,6 s, uz
  `prefers-reduced-motion` 0,9 s); `naTik` na svakoj pregradi (u igri tihi klik iz WebAudija).
  Isti DOM u adminu i bilježnici.
- **Igra:** „Zavrti kolo!”, nakon zaustavljanja slovo iskoči i izgovori se („Glas B!”), pa pitanje
  sa slovom u kružiću i mreža 4 × 3 / 5 × 3 (uspravno 3 × 4 / 4 × 4). Kartice nemaju napisanu riječ
  (odala bi glas), ali imaju zvučnik. Tekstovi idu u `tekstoviIgre` za ElevenLabs.
- **Provjereno E2E na produkciji (7. 11. 2026., Brave):** zadatak 43 spremljen s kolom A, C, D, G, O
  crveno-bijelo (10 polja); u bilježnici /b/proba-kolo-slova sva 4 kruga: kolo stane na slovo kruga,
  tikovi, krivi dodir trese, lampice 1→4, „Bravo!”. Uspravno 390 × 844 (headless Chrome na produkciji)
  bez grešaka u konzoli. Snimki izgovora za tekstove kola još nema (govori preglednik).
- **Pozadina igre** je od 7. 11. u stilu ilustracija (generirane slike, ilustrirani bor/jabuka s
  lampicama po obrisu krošnje): `docs/biljeznice.md`.
- **Ispis:** krug po stranici: slovo u krugu, ispod mreža slika bez natpisa; uputa „Zaokruži sve
  slike koje počinju glasom iz kruga.” Flutter aplikacija vrstu još nema.

### `percepcija`: vizualna percepcija, nađi različitu ili dvije iste

Prema Matiji (2. 11. 2026.): u nizu je nekoliko sličnih slika, dijete bira onu koja se razlikuje.
Varijanta: u redu pronalazi dvije iste. Obje su jedna vrsta s parametrom `trazi`, jer dijele
sadržaj, editor, ispis i igru; razlikuju se samo u broju točnih polja (1 ili 2).

```ts
{ trazi: 'razlicitu' | 'par', stavke: [{ polja: [{ rijec_id, izmjena }] /* 3–6 */, tocno: [i] | [i, j] }] }
izmjena: '' | 'zrcalo' | 'naopako' | 'lijevo' | 'desno' | 'siva' | 'mala'
odgovori: [{ stavka, odabrano, ms }]   // svaki dodir, i krivi
ocjena: red je točan ako su pronađena sva točna polja bez ijednog krivog dodira
```

- **„Slične slike” su ista slika iz kataloga s izmjenom** (zrcaljena, okrenuta, naopako, bez
  boje, manja), pa radi s postojećim katalogom bez generiranja. Polje može imati i drugu riječ
  (kruška među jabukama). Izmjena se crta na jednom mjestu po mediju: `izmjenaCss` (editor, igra,
  HTML ispis) i `smjestiSliku` u `pdf/ispis-pdf.ts` (matrica slike oko središta okvira; testirano
  da ostaje u okviru). Siva u PDF-u je zaseban URL `…#siva`, preglednik je pretvori pri smanjivanju.
- **Editor:** prekidač „Jednu koja je drukčija / Dvije iste” (preslaže redove i mijenja uputu ako
  je bila zadana), po redu „Slika reda”, „Nasumično”, −/+ polje; izmjena po polju. Oznaka točnog
  prati sadržaj sama kad je jednoznačan (`tocnaPolja`), inače je logoped pomiče rukom.
- **Upozorenja:** nepopunjeno polje; `razlicitu`: neoznačene nisu sve iste, ili je označena ista
  kao ostale; `par`: označene nisu iste, ili postoji još jedan par.
- **Zamka: simetrične slike** (lopta, jabuka) zrcaljene izgledaju isto. Automatski se ne
  provjerava; editor to piše, a „Dijete rješava” pokazuje stvarni izgled.
- **Igra (bilježnica):** red je jedan ekran; kartice bez riječi i zvučnika (riječ bi odala
  različitu riječ i nije vidni zadatak). 3–5 u jednom redu, 6 kao 3 + 3; na mobitelu po 3.
  Uputa za papir („Prekriži je.”) se na ekranu zamijeni ekranskom.
- **Ispis:** 4 reda po stranici, bez natpisa ispod slika. Flutter aplikacija vrstu još nema
  (prikazuje zamjenski ekran).
- **Provjereno (2. 11. 2026.)** lokalno u headless Chromiumu: editor, „Dijete rješava” (ocjena 3/4
  uz jedan krivi dodir), A4 i PDF (sve izmjene, PDF se poklapa s HTML-om), igra 1180×820 i 390×844.
  Lokalni katalog ima samo jednu (simetričnu) sliku, pa je slika podmetnuta kroz Playwright `route`.
  Zamka pri takvom testu: `createImageBitmap` ne prima SVG blob, pa PDF iz SVG slike ostane prazan
  okvir; za PDF podmetati PNG. Nije provjereno: na produkciji s pravim slikama kataloga i na tabletu.

### `percepcija`, razina 2: varijante slike s razlikom u detalju (plan, 2. 11. 2026.)

Okretanje i boja su bazična razina. Matija želi pravi vidni zadatak: **svi snjegovići su
isti, a jedan ima drugačiji šal**. Odluke (2. 11. 2026.):

- **Razliku predlaže AI, a logoped bira ili upisuje svoju** („drugačiji šal”, „nema gumba”, „druga kapa”).
- **Varijanta ne ide u Anitin pregled.** Logoped je prihvati ili zatraži novu u editoru zadatka,
  jer nije slika kataloga.

Plan izvedbe:

1. **Model:** varijanta je slika izvedena iz odobrene slike riječi. Nova tablica `varijante`
   (`id, slika_id` roditelj, `opis` razlike hr, `uputa` za model, `r2_kljuc`, `status`
   `ceka|gotova|greska|odbacena`, `created_at`), ili stupci `varijanta_od`, `razlika` u `slike`
   (tada pazi da varijante ne izlaze u katalogu ni u pregledu). `Polje` dobiva `varijanta_id`
   (null = izvorna slika); `izmjena` ostaje i može se kombinirati.
2. **Generiranje kroz postojeći runner** (`scripts/runner.sh` → `scripts/vertex-slika.py`, Nano
   Banana 2.1 već prima slike kao `inlineData`). Novi način rada: jedna ulazna slika = slika koja se
   uređuje, a uputa glasi: „Edit this illustration: change ONLY <razlika>. Keep everything else
   pixel-identical: pose, framing, colours, line style, background.” Posao varijante ide u red s
   visokim prioritetom (`0015_prioritet`), jer logoped čeka u editoru. Cijena ~0,04 $ i ~20 s po
   varijanti. Za „nađi različitu” treba 1 varijanta po redu (ostale su ista datoteka, pa su
   sigurno iste), a za „dvije iste” n−1.
3. **Prijedlozi razlika:** jedan tekstni poziv s pogledom na sliku („predloži 5 malih, za dijete
   vidljivih razlika na ovoj ilustraciji, hrvatski, kratko”). Ide kroz runner kao vrsta posla
   (Worker nema Vertex vjerodajnice) ili kao statični popis po tipu (boja dijela, nedostaje dio,
   dodan predmet, drugi uzorak) dok runner ne zna tekst. Rezultat se kešira po `slika_id`.
4. **Editor reda:** „Slika reda” → gumb „Napravi varijantu”: prijedlozi kao čipovi + polje za
   svoju razliku; varijanta se pojavi u redu kad je gotova (polling ili WebSocket kao `RunnerZvono`),
   a uz nju idu „Prihvati”, „Nova” i „Odbaci”. Spremljene varijante slike dostupne su i drugim zadacima.
5. **Prikaz:** svugdje gdje se crta polje (editor, igra, HTML ispis, PDF model) URL slike je
   varijanta, ako je zadana. Javna kopija ide u `logomedo-javno` kao kod pozadina (odmah javna).
6. **Rizik za provjeriti prvo, ručno, na 3–4 slike (snjegović, jelka, mačka):** mijenja li
   Nano Banana samo traženi detalj ili „usput” pomakne stil i kadar. Ako pomakne, razlika je
   prevelika (lako je naći). Ublažavanje: varijantu tražiti i za „iste” slike (sve prolaze isti
   model), ili izrezati/poravnati. Mjerenje zapisati ovdje.

### Rima u katalogu

Polje `rijeci.rima`: NULL znači ključ iz pravopisa (`src/lib/zadaci/rima.ts`), upisano znači ručni
ispravak (na stranici riječi). Broj slogova se računa, ne sprema. Automatski prijedlog: od zadnjeg
samoglasnika ako riječ završava suglasnikom (DABAR, ORMAR → `AR`), od predzadnjeg ako završava
samoglasnikom (KRAVA, TRAVA → `AVA`); slogotvorno R se broji kao samoglasnik (CRKVA). Admin
može ključ prepisati. Na postojećih 632 riječi to daje ~40 skupina s ≥2 riječi (AR, AC, AK, OR,
AČ, IR, AN, ICA, ANJE, INA, AVA, ADA...).

Ograničenja koja treba znati:
- katalog je složen za artikulaciju (riječi s C, Č, L, R, S, Š, Z, Ž), pa nema tipičnih kratkih
  rima za predškolce (MIŠ–KIŠ, MED–LED, KOZA–ROZA). Za rimu treba dodati riječi; riječ
  u katalogu ne mora imati glas (`rijec_glas` je opcionalan)
- pravopisni ključ ne zna naglasak, pa je prijedlog, ne istina; editor upozorava, admin ispravlja
- složenice daju prelake rime (KIŠOBRAN–PADOBRAN): editor ih označi

### Otvoreno: rima po naglasku i granica sloga (16. 11. 2026., čeka odluku logopedice)

Nakon isprobavanja odnosa logopedica je javila dvije greške. Ništa još nije promijenjeno.

1. **Rima ne zna naglasak.** Ključ ide od predzadnjeg samoglasnika, pa KOŠARA, GITARA i
   MOČVARA ispadnu kao `-ARA`, a MOČVARA je naglašena na prvom slogu. Prijedlog: novo polje
   „naglašeni slog” po riječi, unaprijed popunjeno za ~590 riječi, ekran za pregled s dodirom
   za ispravak (sumnjive, tj. iste po slovima a možda različite po naglasku, prve). Ključ rime
   onda ide od naglašenog samoglasnika do kraja; ručni `rijeci.rima` ostaje jači. Treba D1
   migraciju (novi stupac) i upis prijedloga: na produkciji tek uz dopuštenje.
2. **Prvi slog je uvijek bio otvoren** (MAJMUN → `MA`). **Riješeno 17. 11. 2026.**: logopedica je
   potvrdila da hrvatski ima zatvorene slogove (POŠ-TAR) i uputila na nastava.hr/slogovi.
   Rastavljanje je u `src/lib/zadaci/slogovi.ts` (`slogovi()`), a `prviSlog()` uzima prvi slog:
   jedan suglasnik između samoglasnika ide u sljedeći slog (MA-MA), šumnik + zvonačnik oba u
   sljedeći (I-GRA, VE-SLO, PI-SMO), inače prvi suglasnik zatvara slog (POŠ-TAR, MAČ-KA, MAJ-MUN,
   SES-TRA), a iza prefiksa POD-, NAD-, OD-, IZ-, RAZ-, BEZ-, PRED- granica je na prefiksu
   (POD-MOR-NI-CA). IJE je jedan slog (ZVIJEZ-DA). Na katalogu (669 riječi) se prvi slog promijenio
   kod 100 riječi; u zadacima 103, 104, 112 i 135 („Isti prvi slog”) neki parovi po novom nisu par
   (npr. POŠ-TAR / POS-TE-LJA), editor ih označi, a podatke nismo dirali.
   **Dopuna 2. 12. 2026. (Anita):** šumnik + zvonačnik ostaje po izgovoru i kad njime ne počinje
   riječ (BRA-ŠNO, HLA-DNJAK, RU-ČNIK; broj slogova je isti). „Isti prvi slog” uzima samo riječi s
   jasnom granicom prvog sloga (`jasanPrviSlog()`): jednosložne, nula ili jedan suglasnik (MA-MA),
   skupina od zvonačnika osim V (LAM-PA, SUN-CE, MAJ-MUN) ili prefiks (POD-MOR-NI-CA). Dvojbene
   (MAČKA, POŠTAR, IGRA, BRAŠNO, OVCA) nemaju ključ: editor piše „slog nije jasan”. Na katalogu ispada
   127 od 669 riječi, ostaje 85 prvih slogova s parom. Spremljene zadatke nismo dirali.

Usput otvoreno: `zavrsni_glas` nema podpodručje (dodavanje je insert u produkcijski D1, pitati);
odnosi po značenju (tko što jede, suprotnosti) trebaju tablicu parova riječi.

### Generator

Novi zadatak se odmah složi (4 stavke, do 3 sloga); u editoru „Složi automatski” s brojem stavki,
„najviše 3 sloga” i „samo riječi sa slikom”. Generator (`slozi()` u `vrste.ts`) uzme skupine rima i nasumične distraktore
iz drugih skupina. Admin onda mijenja pojedinu sliku. Spremljen je samo rezultat, ne seed.

### `listic`: radni listić slika

Naslov + niz kartica (slika iz kataloga + uređivi tekst ispod). Ispis PDF. Prijenos starog
`working-sheets` dokumenta: `header.title` → `naslov`, `cards[].header.title` → tekst kartice,
`cards[].body.image` → `rijec_id` po staroj putanji iz `preuzimanje/data/catalog.csv`.

**Veličina slika (9. 11. 2026.)**: `raspored` u sadržaju. `auto` („Prema broju slika”, zadano za
nove listiće) bira mrežu s najvećom slikom za broj kartica na stranici (`rasporedListica`, ista
funkcija za PDF i HTML ispis): 1 → 1 × 1, 4 → 2 × 2 (oko 8 cm), 6 → 2 × 3, 12 → 3 × 4. Mreža s
praznim mjestima stoji okomito centrirano. `3x4` je stari raspored (12 po stranici bez obzira na
broj) i zadan je svim listićima spremljenim prije, da se ispis postojećih ne promijeni. Na
stranicu i dalje stane najviše 12 kartica. „Složi automatski” sad poštuje broj kartica (1–12).

**Abeceda / slovarica (3. 12. 2026., Anita)**: listić sa `slovarica: true`, gumb „Abeceda (slovarica)”
na kartici Radni listić u Predlošcima (`nacin=slovarica`, naslov „Abeceda”). Kartica ima `slovo`
(A … Ž iz `ABECEDA`, dvoslovi su jedno slovo); `slozSlovaricu` za svako slovo uzme nasumičnu riječ
sa slikom koja počinje tim glasom (`prviGlas`), a slovo bez takve riječi ostaje prazna kartica. Tema
(Božić…) je izbor slika: birač u kartici prvo nudi riječi s tim glasom („Počinje glasom X”), a nova
riječ ide kroz „+ Dodaj riječ” u biraču. Upozorenje kad riječ ne počinje slovom kartice. Na papiru
(`rasporedSlovarice`, isti za PDF i HTML): 30 slova na jednoj A4, 5 × 6 kartica, slovo veliko i malo
u boji (`BOJE_SLOVARICE`, Andika) lijevo, slika desno, riječ dolje, bez crte „Ime”. U prosincu 2026.
katalog ima sliku za svih 30 slova (najmanje E i NJ, po 2).

**Oblik i boja slova slovarice (4. 12. 2026., Anita)**: u uredniku Abecede „Slova: Velika i mala / Samo
velika / Samo mala” (`oblik_slova`, „oba” se ne sprema) i „Boja slova: Šarena / jedna od ponuđenih
(`JEDNE_BOJE_SLOVA`, i crna) / Druga…” (birač boje; `boja_slova` #rrggbb, šarena se ne sprema). Jedno
slovo stoji okomito na sredini mjesta za oba (`obliciSlova`, PDF i HTML isto). „Složi automatski” ih čuva.
„Riječ ispod slike: Da / Ne, veća slika” (`bez_rijeci`): riječ ostaje u sadržaju, ali se ne piše.
Bez riječi su slova u redu gore, a slika ispod preko cijele širine kartice (`gore`): 30 slova i dalje
5 × 6 (Anita: kompaktno, ne dvije same u zadnjem redu), slika ~24 mm umjesto ~20. Boja na papiru je
točno odabrana; „Druga…” lako da gotovo crnu (Anitina prva abeceda #3f0d0d).
„Naslov: Lijevo / U sredini” (`naslov_sredina`) i „Font naslova: Obični / Zaobljeni / Razigrani / Rukopisni”
(`font_naslova`, `FONTOVI_NASLOVA`: Baloo 2 800, Grandstander 800, Pacifico; OFL, statični TTF za PDF i woff2
u `styles/naslovi.css`, napravljeni fontTools instancerom + subsetom latinice s `glyf.padding = 4`). Samo
slovarica; ostaje opcija listića, ne zasebna vrsta (vrsta bi tražila migraciju CHECK-a bez koristi).
Okviri na slovarici (`ocjenaOkvira`): pravilo „slika barem `NAJMANJA_SLIKA` (30 mm)” nikad nije prolazilo
(slike ~20 mm), pa se okvir nije ispisivao; za slovaricu vrijedi „barem 80 % slike bez okvira” (s gotovim
okvirima ~19,5 mm s riječima, ~20 mm bez).

**PDF za A3 (3. 12. 2026.)**: gumb „PDF za A3” u Ispisu (sve vrste): isti A4 PDF, svaka stranica
uvećana √2 puta na A3 (`uA3` u ispis-pdf.ts; A3 je točno A4 × √2), slike se dohvaćaju √2 puta veće.

### `slogovi`: dugačke i kratke riječi, slogovna analiza (9. 11. 2026.)

Prvi predložak za artikulaciju (podpodručje „Slogovi”, migracija 0025). Jedna vrsta, dva načina
(`nacin`, kao `trazi` u percepciji):

```ts
{ nacin: "duljina" | "analiza", krugova: 3..6, slike: { rijec_id, slogova }[] }   // do 24 slike
```

- **`duljina`**: dijete jednom bojom zaokruži dugačke riječi, drugom kratke. Dugačka = 3 i više
  slogova (`DUGA_OD`), crvena; kratka = 1–2, plava (`BOJE_DULJINE`). Papir: legenda s bojom i
  dugom/kratkom crtom (dijete ne mora čitati), 4 × 3 slike po stranici. Igra: dvije bojice gore
  (dugačka/kratka crta), dijete uzme bojicu i dodirne sliku; kriva boja trese karticu, slika bez
  odabrane bojice trese bojice. Do 8 slika po ekranu, ravnomjerno (10 → 5 + 5).
- **`analiza`**: ispod svake slike `krugova` praznih krugova, isti broj ispod svake (da broj
  krugova ne oda odgovor); dijete oboji onoliko koliko riječ ima slogova. Papir 3 × 3. Igra: jedna
  velika slika po ekranu, ispod krugovi, bubanj i „Gotovo”. Udarac u bubanj (palice, zvuk, slika
  poskoči) oboji sljedeći krug; dodir kruga oboji krugove do njega (ponovni dodir zadnjeg ga
  skine, za ispravak); „Gotovo” provjeri. Uputa na ekranu: „Lupni po bubnju za svaki slog u riječi.”
- Kartice u igri nemaju napisanu riječ (odala bi duljinu), samo zvučnik.
- `slogova` se pri odabiru slike računa iz riječi (`brojSlogova`: IJE je jedan slog, slogotvorno
  R se broji), a logoped ga ispravlja s − / +. Provjera upozori kad upisano odstupa od pravila
  i kad u analizi riječ ima više slogova od krugova.
- Ocjena: prvi odgovor po slici (boja 1/0 ili broj obojenih krugova), kao odabir.
- Generator (`slozSlogove`): duljina pola kratkih (1 i 2 sloga naizmjence) i pola dugačkih
  (prednost 4+ sloga), analiza podjednako od 1 do `krugova` slogova; riječi sa slikom.
- Flutter aplikacija ovu vrstu još nema (kao ni percepciju i prvi glas).
- **Provjereno na produkciji (9. 11. 2026., Brave):** zadatak 48 u oba načina (editor, „Dijete
  rješava”, ispis, PDF), listić 49 sa 4 (2 × 2) i 6 (2 × 3) slika. Zamke pri automatizaciji:
  „Složi automatski” zove `confirm()` koji blokira karticu (prije klika `window.confirm = () => true`);
  PDF se ne da prikazati u stranici (CSP bez `blob:`), pa se provjerava presretanjem
  `URL.createObjectURL`; admin nakon deploya drži stari JS do ponovnog učitavanja.

### Plan (9. 11. 2026., skica logopedice): bubanj, sinteza, `orijentacija`

Redoslijed: bubanj → sinteza → orijentacija.

1. ~~**Bubanj u analizi**~~ napravljeno 9. 11. (gore, `analiza`).
2. **`slogovi` / `nacin: "sinteza"`** (glasovna sinteza, „ŽI – RA – FA”). Dijete pritisne ▷, čuje
   riječ rastavljenu na slogove i bira između 3 sličice. Stavka: `{ rijec_id, ponude: [rijec_id ×2] }`.
   Zvuk je novi ključ: riječ po slogovima s pauzama (`zvukovi-tekst.ts`), generira se i odobrava
   kao ostali izgovori. Papir: tri slike u redu, logoped čita riječ po slogovima, dijete zaokruži.
   Generator: ponude sa sličnim brojem slogova (da duljina ne oda odgovor).
3. **Nova vrsta `orijentacija`** (podpodručje „Orijentacija”, predvještine čitanja i pisanja).
   Mehanika je položaj u mreži, ne odnos riječi, pa je vrsta, a ne način. Mreža slika (npr. 4 × 4,
   bilo koje slike iz kataloga) + niz uputa: označi red / stupac (1. ili zadnji), prva / zadnja
   slika u redu. Kasnije gore/dolje, lijevo/desno, sredina.
   - Papir: upute s ikonom (red/stupac, strelica prvi/zadnji), dijete ne mora čitati.
   - Igra: uputa se čuje (ElevenLabs); za red/stupac dodir bilo koje slike oboji cijeli red ili
     stupac, za prvu/zadnju bira se jedna slika. Bilježi se odabrani položaj (zamjena reda i
     stupca, prvog i zadnjeg je logopedu korisna informacija).

### Prebrajanje: glasovi i broj krugova (14. 11. 2026.)

Vrsta `slogovi` se u UI-ju zove **Prebrajanje** (i podpodručje, migracija 0028; kod i slug ostaju
`slogovi`). Kružići ispod slike nisu samo slogovi: Matija je tražio i glasove, a kasnije riječi
u rečenici.

- Treći `nacin: "glasovi"`: `slogova` je broj glasova (`brojGlasova` u `rima.ts`: LJ, NJ, DŽ su
  jedan glas, razmaci i crtice se ne broje). Uputa „Izgovori riječ glas po glas…”, ekran „Lupni po
  bubnju za svaki glas u riječi.” Generator uzima podjednako riječi od 3 do 7 glasova.
- `KRUGOVA_MAX` i `SLOGOVA_MAX` 6 → 12. `krugova` je barem koliko treba najduža riječ
  (`krugovaZa`): generator ga postavi, editor ga sam povisi pri odabiru slike ili „+”, gumb
  „Prema riječima”. Povod: zadatak 79, UČITELJICA ima 5 slogova, a krugova je bilo 4.
- Više od 4 kruga ide u dva ujednačena reda (7 → 4 + 3) u editoru, HTML ispisu i PDF-u
  (`ispis-pdf.ts`: polumjer se smanji da stane u širinu slike); u igri se krugovi smanje
  prema `--n` (prije je pravilo za uspravni ekran držalo fiksnih 14vw i 7 krugova je izlazilo
  van ekrana).
- Predložak ima tri gumba: Slogovi u riječi, Glasovi u riječi, Dugačke i kratke riječi.
- Otvoreno: prebrajanje riječi u rečenici (treba rečenica uz sliku, katalog je nema).
  PDF s više od 4 kruga i igra u bilježnici nisu vizualno provjereni.

### Predlošci i pregled za dijete (14. 11. 2026.)

- `/admin/predlosci`: jedna mreža jednakih kartica (Matija nije htio naslove po glavnim
  područjima), bez izbornika podpodručja: podpodručje je samo oznaka i ne mijenja sadržaj, pa
  ga gumb postavi sam (mijenja se u uređivaču). Svaka vrsta ima 1..N gumba koji odmah naprave
  zadatak (`nacin` ide generatoru: percepcija `razlicitu`/`par`, prebrajanje tri načina).
  Listić po glasovima je u `<dialog>`.
- „Dijete rješava” više nije kartica u editoru nego stranica `/admin/zadaci/<id>/dijete`
  (nova kartica preglednika): ista igra kao bilježnica (`components/IgraDjeteta.astro`,
  izdvojeno iz `/b/[slug]`). Editor je otvara POST-om trenutnog nacrta, pa se vide i nespremljene
  izmjene; GET pokazuje spremljenu verziju, `?tema=proljece`. Stari pregled unutar admina
  (scena u okviru tableta, ocjena prvog pokušaja) je uklonjen. Listić u igri nema ekran.
- Igra govori **samo odobrene ElevenLabs snimke**; glas preglednika je uklonjen (Matija: „jako
  loš”). Bez snimke nema zvučnika, tekst se samo čita. Stranica zadatka ima „Generiraj zvukove”
  (tekstovi spremljene verzije + kraj zimske teme).
- Provjera mobitela: Brave prozor se ne da smanjiti, admin zabranjuje iframe; radi Chrome
  DevTools MCP (`new_page` s `isolatedContext`, kolačić sesije kroz `document.cookie` na
  `/admin/login`, `emulate` viewport `390x844x2,mobile,touch`).

### Deploy dok paralelna sesija radi u istoj mapi (2. 11. 2026.)

`npm run deploy` builda **radnu mapu**, ne commit. Kad druga sesija ima necommitane izmjene
(tog dana runner na Vertex: `generiranje.ts`, `api/runner/*`), deploy bi njezin nedovršeni kod
poslao na produkciju. Deploy iz čistog worktreeja zadnjeg commita:

14. 11. 2026. su dvije sesije deployale u razmaku od 4 s i druga je pregazila prvu (buildovi u
isti `dist/`). Nakon deploya provjeri da je tvoja verzija zadnja
(`wrangler deployments list | grep "Version(s)" | tail -1`); ako nije, `git fetch && git rebase
origin/main` i deploy ponovno.

```bash
W=$(mktemp -d)/wt; git worktree add --detach "$W" HEAD && ln -s "$PWD/node_modules" "$W/node_modules"
(cd "$W" && CLOUDFLARE_ACCOUNT_ID=7dc7167b7e2e00923bfa7cd697df14e4 npm run deploy); git worktree remove --force "$W"
```

### Granice sadržaja i stanje spremanja (4. 11. 2026.)

`normaliziraj` (`src/lib/zadaci/vrste.ts`) se primjenjuje **i pri spremanju i pri čitanju**, pa svaka
granica u njemu tiho reže podatke. Do 4. 11. odabir, uljez i percepcija imali su granicu od 12 redova, a
editor je puštao dodati koliko god: zadatak 27 („Koja se slika rimuje s prvom?”) preuzet je kao PDF sa
17 redova, a spremljen s 12. Sad je `MAX_REDOVA = 30`, a gumb „+ Dodaj red” se gasi na granici.
Pravilo: svaku granicu iz `normaliziraj` mora poštovati i editor, inače je izmjena tihi gubitak.

Zadnjih 5 redova zadatka 27 vraćeno je ručno iz PDF-a (vrtuljak, pšenica, žir, vlak, orašar) izravnim
`UPDATE zadatak_verzije` (zadatak nije bio rješavan, pa verzija 1).

„Spremi” i oznaka „● Promjene nisu spremljene” stoje u ljepljivoj traci s karticama (Uredi / Dijete
rješava / Ispis), a ne više samo u bočnoj ploči pogleda Uredi, gdje se s Ispisa nisu vidjeli. Naslov taba
dobiva `•`, a `beforeunload` postavlja i `returnValue`.

## Vrste iz vježbenice „Iz vrtića u školu” (procjena 10. 11. 2026.)

62 vrste zadataka iz vježbenice ocijenjene su 0–100 prema četiri mjerila: imamo li sadržaj (35),
koliko koda treba (30), treba li zvuk (15) i ima li smisla u appu (20). Ocjene i skice ekrana su u
privatnom dizajn-artefaktu (claude.ai, „Main” + skice), ovdje samo zaključak.

Stanje sadržaja na dan procjene: 576 aktivnih riječi (573 sa slikom), 65 s odobrenim izgovorom,
9 rečenica, 95 grupa rima (≥ 2 riječi, 405 riječi). Slogova: 1 → 96, 2 → 281, 3 → 147, 4+ → 45.
Rijetka početna slova: NJ 1, Ć 2, LJ 4, DŽ 5, Đ 5, Ž 7. Zadnji glas: A 198, R 53, E 44, K 33, O 32.

Najbolje ocijenjene, redom kojim ih vrijedi raditi:

| Vrsta | Ocjena | Napomena |
|---|---|---|
| Zadnji glas (zaokruži slike koje završavaju na S) | 88 | samo A ima dovoljno riječi bez truda; R, E, K, O za 3 × 4 listić |
| Slogovna sinteza (čuješ TI-GAR, odaberi od 3) | 88 | = `slogovi`/`nacin: "sinteza"` iz plana gore |
| Prvi glas od 3 slike | 86 | proširenje `prvi_glas` |
| Memory s rimama | 80 | 95 grupa rima |
| Broj glasova (koliko glasova ima riječ) | 80 | fonemi se već računaju |
| Slična slova (b/d/p, uljez među slovima) | 78 | **napravljeno** kroz znakove (dolje) i `percepcija` |
| Glasovna sinteza (S-I-R → slika) | 76 | treba zvuk po glasu ili logoped čita |

## Veliko I bez crtica (3. 12. 2026., Anita)

Andikino veliko I ima prečke gore i dolje, a to djecu zbunjuje. Andika nema inačicu bez njih, pa
`scripts/andika-i.py` zamijeni obris glifa I ravnom crtom (debljina okomice slova). Iz toga nastaju
`public/fonts/andika-700.ttf` (PDF) i `public/fonts/andika-700.woff2` (web, samo latinica, učitava ga
`src/styles/andika.css` umjesto `@fontsource/andika`). Vrijedi svugdje gdje je Andika: znakovi,
slovarica, kolo slova, Koji glas, igra, PDF. Da se veliko I i malo l ne miješaju (Il), isti skript malom l
doda kukicu na dnu (glif širi za 150 jedinica; ǉ pomakne j udesno).

## Izbor fonta za znakove (prijedlog, nije napravljeno)

Znakovi su sada uvijek Andika (editor, igra, PDF; `public/fonts/andika-700.ttf` se učitava samo kad
PDF ima znak). Matija je pitao može li se birati font. Prijedlog: izbor **po zadatku** (kao stil
slika), zadano Andika, ponuda Andika / Playwrite HR (hrvatska pisana slova) / OpenDyslexic / Nunito,
sve OFL. PDF treba TTF po fontu, učitan samo kad ga zadatak koristi. Font po bilježnici ili djetetu
odgođen do profila djeteta. Čeka Matijin odgovor na skup fontova.

### razvrstavanje (17. 11. 2026.)

Dijete razvrstava 4–12 slika u 2–4 vreće, košare ili kutije s oznakom (`tema`). Pravilo (`pravilo`): prvi glas,
zadnji glas (oznaka je slovo, LJ/NJ/DŽ su jedan glas), broj slogova ili broj glasova (oznaka je broj, LJUTO = 4).
Kategorija slike je spremljena (`slike[].kategorija`), računa se iz riječi (`kategorijaRijeci`), logoped je može
prepisati; upozorenje javlja sliku koja po pravilu ide drugamo. Izrazi od više riječi ne ulaze. Generator
(`slozRazvrstavanje`): 2 kategorije, od 9 slika 3; kod brojeva susjedni (2 i 3 sloga); slike ravnomjerno.

Četvrta vreća (18. 11. 2026.): dodana vreća s oznakom dobije prosjek ostalih, a do 12 slika ukupno se najpunije smanje
(4 + 4 + 4 → 3 + 3 + 3 + 3). Promjena oznake zamijeni slike te vreće riječima s novom oznakom.

- Papir (PDF i HTML ispis, `rasporedRazvrstavanja` u `pdf/model.ts`): slike gore bez natpisa (natpis bi odao
  glas), pojas za crte, spremnici s točkom dolje. Jedna stranica.
- Igra: jedan ekran; slika se povuče prstom u spremnik ili dodir slike pa spremnika. Kriva se vrati, prava uleti.
  Ocjena: prvi pokušaj po slici (`{stavka, odabrano}`).
- Spremnici su slike iz Vertexa (`scripts/spremnici-slike.sh` → `spremnici-obrada.py` → `public/spremnici/`), s
  praznim bijelim krugom; obrada ga izmjeri (`SPREMNICI` u `src/lib/spremnici.ts`), pa se slovo crta preko slike.
  Nove slike: pokreni oba skripta i prepiši brojeve iz ispisa obrade. Plan i odluke: `docs/razvrstavanje-plan.md`.

### koje_slovo i pozicija_glasa: slušne vrste (18. 11. 2026.)

Obje traže da dijete **čuje glas**, pa ih prati snimka glasa koju snima logopedica (`/admin/zvukovi/snimke`,
`docs/zvukovi.md` „Snimke glasova”). ElevenLabs izolirani glas ne zna izgovoriti logopedski („es” umjesto „sss”).
Model i pomoćne funkcije: `vrste.ts` (`KojeSlovo`, `PozicijaGlasa`) i `slusanje.ts` (+ testovi), migracija
`0035_slusne_vrste.sql` (CHECK + područja „Glas i slovo” i „Mjesto glasa u riječi” pod predvještinama).

**Koji glas čuješ?** (`koje_slovo`): igra pusti glas, ispod je 4–16 razbacanih slova (`ponudeno`, glas jednom), dijete
dodirne ono koje je čulo; krivo se trese i glas se ponovi. Stavka = ekran = okvir na papiru.
- Ometači (`slozPonudeno`): do 3 iz skupine sličnih (`SLICNA`: S Š Z Ž C, Č Ć DŽ Đ, L LJ J, N NJ M, zvučni/bezvučni
  parovi, samoglasnici), ostalo nasumično.
- Raspored (`razbaci`): mreža ćelija bez preklapanja, slovo pomaknuto i zakrenuto ±18°, deterministički iz ključa
  `i|slova`; isti na ekranu, u editoru i na papiru. Velika ili mala slova po zadatku (`slova`), Andika.
- Papir: logoped izgovori glas, dijete zaokruži slovo; ključ („Za logopeda: 1. S · 2. Š”) sitno na dnu stranice.
- Ocjena: prvi dodir po stavci (`{stavka, odabrano: indeks slova}`).

**Gdje je glas?** (`pozicija_glasa`): glas po zadatku, ispod svake slike tri kruga (početak, sredina, kraj).
Od 2. 12. 2026. (Anita, crtež): **jedan glas** je napisan jednom, veliko (Andika), prije slika; **više glasova**:
svaka slika nosi `glas` (`SlikaPozicije.glas`, `glasSlike`/`glasoviPozicije` u `vrste.ts`) i slovo stoji iznad nje.
Dijalog „Po glasovima…” prima više glasova (slike redom K, O, L…, svaki glas kroz početak/sredinu/kraj, riječ se
ne ponavlja); u uredniku kvačica „Različiti glasovi” i izbornik glasa ispod svake slike. Uputa za više glasova:
`UPUTE_POZICIJE.vise`. PDF: `rasporedPozicije(…, modPozicije(t))` oduzme mjesto za slovo (`POZICIJA_GLAS` 26 mm
gore ili `POZICIJA_SLOVO` 10 mm po redu). Kartica u predlošcima se zove „Pozicija glasa u riječi” i ima dva gumba
(Anitin prijedlog): „Gdje se nalazi glas” (jedan glas u različitim riječima, dijalog pušta jedan glas) i „Gdje se
nalaze glasovi” (različiti glasovi; bez logopedskog moda `nacin: "vise"` uzme tri nasumična glasa).
- `pozicijaGlasa(glas, rijec)` po fonemima (LJ je jedan glas): riječ bez glasa ili s glasom dvaput (LULA za L) nije
  jednoznačna i editor je javlja; pozicija se računa sama, logoped je može prepisati.
- Generator (`slozPozicije`) slaže podjednako po pozicijama; bez zadanog glasa bira glas koji katalog ima na sve tri.
- Igra: ekran po slici; izgovori uputu, snimku glasa i riječ (`govoriNiz`); slika bez napisane riječi (odala bi
  poziciju), dodir slike izgovori riječ. Papir: slike u mreži, ispod svake tri prazna kruga.
- Ocjena: prvi dodir po slici (`{stavka: indeks slike, odabrano: 0|1|2}`).

Papir (PDF, HTML ispis, A4 pregled): `razbacanaSlova` u `slusanje.ts`, `rasporedKojegSlova` i `rasporedPozicije` u `pdf/model.ts`.
„Po glasovima…” (18. 11. 2026., radi dosljednosti predložaka): Kod `koje_slovo` odabrani glasovi su stavke **i međusobni ometači** (čuje S, među slovima su
Š, Z, Ž: to razlikovanje je cilj vježbe); kod `pozicija_glasa` dijalog bira jedan ili više glasova (od 2. 12. 2026.).
- `koje_slovo`: stavki koliko odabranih glasova (najviše 12). `slozPonudeno(glas, n, rnd, ometaci)` stavi prvo
  ometače, pa do 3 slična, pa nasumična; `slozKojeSlovo` digne `grafema` da svi odabrani stanu (+ 2 druga).
  Sadržaj pamti `po_glasovima`, pa „Nova slova” i „Složi automatski” u editoru zadrže iste ometače.
- `pozicija_glasa`: odabir u dijalogu je jedan glas ili više njih (do 2. 12. 2026. samo jedan), broj slika s kartice; ispod piše koliko
  riječi sa slikom ima glas na početku, u sredini i na kraju (`poPozicijama`, isto pravilo kao `slozPozicije`).

## Nacrt: novi zadatak s predloška nije u bazi dok se ne spremi (20. 11. 2026.)

Predložak (`/admin/predlosci`) šalje formu na `/admin/zadaci/novi`, koji složi prijedlog (`src/lib/zadaci/nacrt.ts`,
`slozNacrt`) i otvori urednik **bez upisa u bazu**. Urednik nacrt drži u localStorageu (`src/lib/zadaci/nacrti.ts`,
`logomedo-nacrt:<ključ>`, adresa `/admin/zadaci/novi?vrsta=…&nacrt=<ključ>`, preživi osvježavanje), svaku izmjenu
odmah zapiše tamo i pita pri izlasku (beforeunload). Na vrhu je traka „Ovo je nacrt…” sa „Spremi zadatak” i
„Odbaci nacrt”. Tek „Spremi zadatak” (`POST /admin/api/zadatak`, JSON) stvori zadatak (verzija 1) i prebaci na
`/admin/zadaci/<id>?spremljeno=1`. Gotovi zadaci prikazuju samo spremljene; nespremljeni nacrti ovog preglednika
su u zasebnom bloku iznad popisa (odbacivi, brišu se sami nakon 14 dana). „Dijete rješava” za nacrt ide na
`/admin/zadaci/novi/dijete` (POST s vrstom i stilom). Izgovor (ElevenLabs) se generira tek za spremljen zadatak.

### Broj glasova u riječi (2. 12. 2026., Anita)

Riječi se mogu suziti po broju glasova (`brojGlasova` u `rima.ts`: LJ, NJ, DŽ su jedan glas; razmaci se ne broje).
Točan broj, bez skupina (Anita: „6+” i „1–2” zbunjuju): nude se samo brojevi koje riječi stvarno imaju, uz broj
riječi („3 – 12”, `brojeviGlasova` u `listic-glas.ts`); prazan izbor = bilo koja duljina.
Tri mjesta: **Katalog** (stranica glasa, `?n=3,4`, oznaka „N glasa” na kartici), **„Po glasovima…”** (polje
`glasova`; `nacrt.ts` filtrira riječi prije slaganja i dopiše „riječi od 3 glasa” u naslov; uparivanje,
povezivanje i uljez pamte ga u `po_glasovima.glasova` za „Složi automatski”) i **birač slike** u uredniku
(čipovi „Broj glasova”, izbor ostaje dok je urednik otvoren).

**Broj slogova (3. 12. 2026., Anita)** radi isto, na istim mjestima: `brojSlogova` (IJE jedan slog, slogotvorno
R se broji), `uBrojuSlogova`/`brojeviSlogova` u `listic-glas.ts`, Katalog `?s=2,3` i oznaka „N sloga” na kartici,
polje `slogova` u „Po glasovima…” (`po_glasovima.slogova`, naslov „riječi od 2 sloga i 5 glasova”,
`opisBrojaSlogova`), čipovi „Broj slogova” u biraču. Broj ne ovisi o tome gdje je granica sloga (BRA-ŠNO /
BRAŠ-NO); dvojbene granice Anita provjerava u artifactu (vidi „Prvi slog”, dopuna 2. 12.).

Izrazi od više riječi (ČAROBNI ŠTAPIĆ, LUK-STRIJELA, MORSKI PAS, KAMP KUĆICA na produkciji 2. 12. 2026.) idu
**samo u radni listić** (Anita, artikulacija): `slozi` ih izbaci za sve druge vrste, birač slike ih ne nudi,
dijalog ih ne broji, a Katalog umjesto broja glasova piše „izraz · samo listić”.
