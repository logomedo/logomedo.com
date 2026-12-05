-- Organizacije, članstva, zbirke, prijateljstva i zahtjevi za pristup (docs/organizacije/, S1).
-- Organizacija posjeduje zadatke, bilježnice i zbirke (odluka 3); pravo računa src/lib/org/pristup.ts.
-- Svaki korisnik ima točno jednu osobnu organizaciju (odluka 4) i Admin je u njoj; backfill je na dnu.
-- `autor_id` ostaje (tko je napravio); o pravu odlučuje `org_id`. `zadaci.vidljivost` je zastario
-- (odluka 15): vidljivost nosi zbirka; stupac ostaje jer ga SQLite ne briše bez kopije tablice.

-- Handle je jedan prostor za korisnike i organizacije: handle osobne organizacije = handle korisnika
-- (odluka 101). Pravila (3–30, rezervirana imena) su u kodu (src/lib/org/handle.ts); baza drži samo
-- skup znakova i duljinu 2–30, jer privremeni handle iz backfilla je `k<id>` (npr. `k7`).
CREATE TABLE organizacije (
  id                 INTEGER PRIMARY KEY,
  handle             TEXT NOT NULL UNIQUE
                       CHECK (length(handle) BETWEEN 2 AND 30 AND handle NOT GLOB '*[^a-z0-9-]*'),
  naziv              TEXT,                                  -- NULL: osobna, prikazuje se ime korisnika
  opis               TEXT,
  osobna_korisnik_id INTEGER UNIQUE REFERENCES korisnici(id),
  created_at         TEXT NOT NULL DEFAULT (datetime('now')),
  obrisan_at         TEXT,
  CHECK (osobna_korisnik_id IS NOT NULL OR naziv IS NOT NULL)
);

-- Uloga vrijedi za cijelu organizaciju, sve njene zbirke (odluka 5).
CREATE TABLE clanstva (
  org_id      INTEGER NOT NULL REFERENCES organizacije(id),
  korisnik_id INTEGER NOT NULL REFERENCES korisnici(id),
  uloga       TEXT NOT NULL CHECK (uloga IN ('read', 'write', 'admin')),
  created_at  TEXT NOT NULL DEFAULT (datetime('now')),
  PRIMARY KEY (org_id, korisnik_id)
);
CREATE INDEX clanstva_korisnik ON clanstva (korisnik_id);

-- Zbirka = repozitorij (odluka 2a). Handle je jedinstven unutar organizacije.
CREATE TABLE zbirke (
  id              INTEGER PRIMARY KEY,
  org_id          INTEGER NOT NULL REFERENCES organizacije(id),
  handle          TEXT NOT NULL
                    CHECK (length(handle) BETWEEN 1 AND 60 AND handle NOT GLOB '*[^a-z0-9-]*'),
  naziv           TEXT NOT NULL,
  opis            TEXT,
  vidljivost      TEXT NOT NULL DEFAULT 'privatno' CHECK (vidljivost IN ('privatno', 'prijatelji', 'javno')),
  izvor_zbirka_id INTEGER REFERENCES zbirke(id),            -- kopija (fork, odluka 6)
  autor_id        INTEGER NOT NULL REFERENCES korisnici(id),
  created_at      TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at      TEXT NOT NULL DEFAULT (datetime('now')),
  obrisan_at      TEXT,
  UNIQUE (org_id, handle)
);
CREATE INDEX zbirke_izvor ON zbirke (izvor_zbirka_id) WHERE izvor_zbirka_id IS NOT NULL;

-- Stavka je zadatak ili bilježnica, nikad oboje.
CREATE TABLE zbirka_stavke (
  id            INTEGER PRIMARY KEY,
  zbirka_id     INTEGER NOT NULL REFERENCES zbirke(id) ON DELETE CASCADE,
  zadatak_id    INTEGER REFERENCES zadaci(id),
  biljeznica_id INTEGER REFERENCES biljeznice(id),
  redoslijed    INTEGER NOT NULL,
  created_at    TEXT NOT NULL DEFAULT (datetime('now')),
  CHECK ((zadatak_id IS NULL) != (biljeznica_id IS NULL)),
  UNIQUE (zbirka_id, zadatak_id),
  UNIQUE (zbirka_id, biljeznica_id)
);
CREATE INDEX zbirka_stavke_zadatak ON zbirka_stavke (zadatak_id) WHERE zadatak_id IS NOT NULL;
CREATE INDEX zbirka_stavke_biljeznica ON zbirka_stavke (biljeznica_id) WHERE biljeznica_id IS NOT NULL;

-- Prijateljstvo je obostrano (odluka 7): jedan par = jedan redak, bez obzira tko je poslao.
CREATE TABLE prijateljstva (
  id            INTEGER PRIMARY KEY,
  od_id         INTEGER NOT NULL REFERENCES korisnici(id),  -- tko je poslao zahtjev
  za_id         INTEGER NOT NULL REFERENCES korisnici(id),
  status        TEXT NOT NULL DEFAULT 'zahtjev' CHECK (status IN ('zahtjev', 'prihvaceno', 'odbijeno')),
  created_at    TEXT NOT NULL DEFAULT (datetime('now')),
  odgovoreno_at TEXT,
  CHECK (od_id != za_id)
);
CREATE UNIQUE INDEX prijateljstva_par ON prijateljstva (min(od_id, za_id), max(od_id, za_id));
CREATE INDEX prijateljstva_za ON prijateljstva (za_id, status);

-- Zahtjev za pristup organizaciji (odluka 8); Admin odobrava i bira ulogu.
CREATE TABLE zahtjevi_clanstva (
  id           INTEGER PRIMARY KEY,
  org_id       INTEGER NOT NULL REFERENCES organizacije(id),
  korisnik_id  INTEGER NOT NULL REFERENCES korisnici(id),
  poruka       TEXT,
  status       TEXT NOT NULL DEFAULT 'ceka' CHECK (status IN ('ceka', 'odobren', 'odbijen', 'povucen')),
  uloga        TEXT CHECK (uloga IN ('read', 'write', 'admin')),  -- dodijeljena pri odobrenju
  odlucio_id   INTEGER REFERENCES korisnici(id),
  created_at   TEXT NOT NULL DEFAULT (datetime('now')),
  odluceno_at  TEXT,
  CHECK (status != 'odobren' OR uloga IS NOT NULL)
);
CREATE UNIQUE INDEX zahtjevi_clanstva_otvoren ON zahtjevi_clanstva (org_id, korisnik_id) WHERE status = 'ceka';
CREATE INDEX zahtjevi_clanstva_korisnik ON zahtjevi_clanstva (korisnik_id);

-- Vlasnik sadržaja. NULL samo prije backfilla; novi retci dobivaju org_id u kodu (S2).
ALTER TABLE zadaci ADD COLUMN org_id INTEGER REFERENCES organizacije(id);
ALTER TABLE biljeznice ADD COLUMN org_id INTEGER REFERENCES organizacije(id);
CREATE INDEX zadaci_org ON zadaci (org_id, updated_at);
CREATE INDEX biljeznice_org ON biljeznice (org_id);

-- Profil je opt-in (odluka 9).
ALTER TABLE korisnici ADD COLUMN javni_profil INTEGER NOT NULL DEFAULT 0;

-- Backfill: osobna organizacija i Admin za svaki redak `korisnici` (i neaktivne, odluka 102),
-- pa zadaci i bilježnice u osobnu organizaciju autora. Isto radi src/lib/org/osobna.ts za nove.
INSERT INTO organizacije (handle, osobna_korisnik_id, created_at)
  SELECT 'k' || id, id, created_at FROM korisnici;
INSERT INTO clanstva (org_id, korisnik_id, uloga)
  SELECT id, osobna_korisnik_id, 'admin' FROM organizacije WHERE osobna_korisnik_id IS NOT NULL;
UPDATE zadaci SET org_id = (SELECT o.id FROM organizacije o WHERE o.osobna_korisnik_id = zadaci.autor_id);
UPDATE biljeznice SET org_id = (SELECT o.id FROM organizacije o WHERE o.osobna_korisnik_id = biljeznice.autor_id);
