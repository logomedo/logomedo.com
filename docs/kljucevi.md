# API ključevi: rotacija i opseg (ElevenLabs, Vertex AI)

Od 5. 12. 2026. Povod: ElevenLabs Starter je 2. 12. ostao neplaćen (`past_due`, 401 `payment_issue`) i
izgovor je stao, a jedini ključ je bio secret `ELEVENLABS_API_KEY`. Uskoro dolaze organizacije
(`docs/organizacije/`), a s njima i mogućnost da organizacija ili korisnik plaća svoj ključ.

## Što postoji

- Tablica `api_kljucevi` (migracija 0051), kod u `src/lib/kljucevi.ts`, stranica **Uprava → API ključevi**
  (`/admin/uprava/kljucevi`, samo superadmin).
- **ElevenLabs:** API ključ se sprema šifriran (AES-GCM, secret `KLJUCEVI_TAJNA`, 32 bajta u base64) i više se
  ne prikazuje, samo zadnja 4 znaka. Svi pozivi (`src/lib/elevenlabs.ts`, `zovi()`) idu kroz rotaciju.
- **Vertex:** ključ je par *GCP projekt + gcloud račun*. Tajna se ne sprema: token izdaje `gcloud` na Macu s
  runnerom. Worker na `/api/runner/uzmi` uz posao šalje `vertex: {id, projekt, racun}`, a runner koristi taj
  projekt i račun umjesto `VERTEX_PROJECT`/`VERTEX_ACCOUNT`.
- **Bez ijednog aktivnog ključa u tablici** ostaje sve kao prije: ElevenLabs koristi `ELEVENLABS_API_KEY`, a
  runner svoje zadane postavke. Prijelaz je zato bez rizika: dodaš ključ i on preuzima.

## Odabir ključa

1. Opseg za poziv (`Za`): e-mail onoga tko je zatražio posao (`zvuk_generiranja.zatrazio`,
   `generiranja.zatrazio`, `pozadina_generiranja.zatrazio`), kasnije i id organizacije.
2. Uzima se **najuži opseg koji ima ključeve**: korisnik → organizacija → globalno. Uži opseg **nikad ne pada**
   na širi: ako korisnikovi ključevi ne rade, njegov posao čeka, a ne troši naš račun (i obrnuto).
3. Unutar opsega: aktivni, neblokirani, po `prioritet` (veći prvi), pa noviji.

Probe glasova, popis glasova i klonovi idu na globalni ključ.

## Rotacija i blokada

- **ElevenLabs:** greška računa (`payment_issue`, `payment_required`, `quota_exceeded`, `insufficient_credits`,
  `invalid_api_key`) blokira taj ključ na 60 min (`blokiran_do`, `zadnja_greska`), a isti poziv odmah ide
  sljedećim ključem. Ako padnu svi, greška je „privremena”: posao izgovora ostaje „čeka”, a Queue ga ponavlja
  s pauzom od 30 min (`src/worker.ts`). Druge greške (404 glas, 422) ne rotiraju.
- **Vertex:** `scripts/vertex-slika.py` na HTTP 403 (billing isključen, API nije uključen, račun bez dozvole)
  vraća izlazni kod 5. Runner tada zove `POST /api/runner/kljuc/:id` (blokada 60 min) i vraća posao u red, pa
  sljedeći `uzmi` dobije idući ključ. Isto se događa kad gcloud nema token za račun ključa. Ako su blokirani
  svi ključevi opsega, posao dolazi s `vertex.ceka`: runner ga vraća u red i čeka (60 s, udvostručuje se do 30 min).
  Ograničenje: dok čeka, ne radi ni tuđe poslove iza njega.
- Blokadu ručno skida „Skini blokadu” (npr. odmah nakon plaćanja). Za planiranu rotaciju dodaj novi ključ s
  većim prioritetom, provjeri „Zadnja upotreba”, pa stari isključi i obriši.

## Zamke

- **Klon glasa je vezan uz ElevenLabs račun** na kojem je napravljen (`docs/klon-glasa.md`). S ključem drugog
  računa TTS klonom vraća 404 i ne rotira. Glasovi iz Voice Libraryja rade s bilo kojim računom.
- **`KLJUCEVI_TAJNA` se ne mijenja**: bez starog ključa spremljeni ElevenLabs ključevi postaju nečitljivi
  (stranica tada piše „ne mogu dešifrirati”), pa ih treba upisati ponovno. Secret je postavljen u produkciji,
  na stagingu i u `.dev.vars`.
- Vertex račun ključa mora biti prijavljen na runneru (`gcloud auth login <račun>`) i imati ulogu
  *Vertex AI User* na projektu. Service account: `gcloud auth activate-service-account --key-file …`.
- Natpis na `/admin/zvukovi` („Nove snimke izgovora trenutno se ne rade”) gleda prvi globalni ključ
  (`zastojIzgovora()`, 5 min memorije po izolatu).

## Za lanac organizacija

`opseg = 'organizacija'` i `opseg_id` (tekst) već postoje u shemi i u `kandidati()`/`vertexZa()` (polje
`Za.organizacija`). Kad postoji `org_id`: u pozive (`obradi` u `zvukovi.ts`, `uzmi`, `uzmiPozadinu`) proslijedi
`{ email, organizacija: String(org_id) }`, a u obrascu na `/admin/uprava/kljucevi` dodaj izbor organizacije.
Organizacijin Admin može kasnije sam upisivati ključ; sad to smije samo superadmin.
