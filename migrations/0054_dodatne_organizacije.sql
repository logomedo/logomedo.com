-- Dodatne organizacije (docs/organizacije/, S8, odluke 800+). Organizacija koju korisnik stvori uz svoju osobnu:
-- `autor_id` = tko ju je stvorio (ograničenje broja po korisniku, odluka 801), `javni` = opt-in profila dodatne
-- organizacije (odluka 802; osobna i dalje čita `korisnici.javni_profil`). Postojeći retci: osobne, javni 0.
ALTER TABLE organizacije ADD COLUMN autor_id INTEGER REFERENCES korisnici(id);
ALTER TABLE organizacije ADD COLUMN javni INTEGER NOT NULL DEFAULT 0 CHECK (javni IN (0, 1));
CREATE INDEX organizacije_autor ON organizacije (autor_id) WHERE autor_id IS NOT NULL;
