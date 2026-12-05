-- Kopiranje u svoje (docs/organizacije/, S7, odluka 6 i 700+). `zadaci.izvor_id` (0004) i
-- `zbirke.izvor_zbirka_id` (0052) već postoje; bilježnica dobiva svoj izvor, za „Kopirano od” i
-- protiv dvostrukog klika. Bilježnica se briše stvarno (DELETE), pa izvor kopije tada postane NULL:
-- kopija ostaje i piše samo „Kopirano” (odluka 6).
ALTER TABLE biljeznice ADD COLUMN izvor_id INTEGER REFERENCES biljeznice(id) ON DELETE SET NULL;
CREATE INDEX biljeznice_izvor ON biljeznice (izvor_id) WHERE izvor_id IS NOT NULL;
CREATE INDEX zadaci_izvor ON zadaci (izvor_id) WHERE izvor_id IS NOT NULL;
