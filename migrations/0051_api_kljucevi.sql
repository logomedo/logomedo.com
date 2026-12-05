-- API ključevi pružatelja (docs/kljucevi.md): rotacija i opseg (globalno, organizacija, korisnik).
-- ElevenLabs: `tajna` je API ključ šifriran AES-GCM-om (secret KLJUCEVI_TAJNA), u bazi nikad čist.
-- Vertex: `projekt` + `racun` (gcloud račun); token drži runner lokalno, tajna se ne sprema.
-- Bez ijednog retka vrijedi stari put: ELEVENLABS_API_KEY i VERTEX_PROJECT/VERTEX_ACCOUNT runnera.
CREATE TABLE api_kljucevi (
  id                 INTEGER PRIMARY KEY,
  pruzatelj          TEXT NOT NULL CHECK (pruzatelj IN ('elevenlabs', 'vertex')),
  naziv              TEXT NOT NULL,
  opseg              TEXT NOT NULL DEFAULT 'globalno' CHECK (opseg IN ('globalno', 'organizacija', 'korisnik')),
  opseg_id           TEXT,                       -- e-mail (mala slova) ili id organizacije; NULL za globalno
  tajna              TEXT,                       -- ElevenLabs: base64(iv ‖ AES-GCM)
  zavrsetak          TEXT,                       -- zadnja 4 znaka ključa, samo za prikaz
  projekt            TEXT,                       -- Vertex: GCP projekt
  racun              TEXT,                       -- Vertex: gcloud račun za token
  prioritet          INTEGER NOT NULL DEFAULT 0, -- veći ide prvi unutar istog opsega
  aktivan            INTEGER NOT NULL DEFAULT 1,
  blokiran_do        TEXT,                       -- nakon greške računa: preskače se do tada
  zadnja_greska      TEXT,
  zadnja_greska_at   TEXT,
  zadnja_upotreba_at TEXT,
  dodao              TEXT NOT NULL,
  created_at         TEXT NOT NULL DEFAULT (datetime('now')),
  CHECK ((opseg = 'globalno') = (opseg_id IS NULL)),
  CHECK (pruzatelj != 'elevenlabs' OR tajna IS NOT NULL),
  CHECK (pruzatelj != 'vertex' OR (projekt IS NOT NULL AND racun IS NOT NULL))
);
CREATE INDEX api_kljucevi_opseg ON api_kljucevi (pruzatelj, opseg, opseg_id);
