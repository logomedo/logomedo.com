// Bilježnice: tematski niz zadataka s javnom poveznicom /b/<slug> (docs/biljeznice.md).
// Javni prikaz koristi samo ODOBRENE slike (cdn.logomedo.com): prvo stil bilježnice
// (ilustracija), pa bojanku; riječ bez slike prikazuje se kao riječ.
import { env } from "cloudflare:workers";
import { slug as uSlug } from "./fonemi";
import { dodajURed, javniUrl } from "./generiranje";
import { novaGrupa, sZapisom } from "./aktivnost";
import { stil as nadjiStil } from "./katalog";
import { autorIOrg, stvori } from "./zadaci/baza";
import { normaliziraj, rijeciU, type Sadrzaj, type Vrsta } from "./zadaci/vrste";
import { brojSlogova, izvediRimu } from "./zadaci/rima";
import { poIds as pozadinePoId, pozadineU, type Pozadina } from "./pozadine";
import { TEME, type Tema } from "./teme";
import { tekstoviIgre } from "./zvukovi";
import { filtarCitanja, filtarPisanja, smijePisati, smijeVidjetiBiljeznicu, uvjetOrg, type Gledatelj } from "./org/pristup";
import { zbirkeStavke } from "./org/baza";

const DB = () => env.DB;

export interface Biljeznica {
  id: number; slug: string; naslov: string; podnaslov: string | null; tema: Tema; stil: string; javna: number; updated_at: string;
  /** Vlasnik (docs/organizacije/); NULL samo prije backfilla 0052. */
  org_id: number | null;
}
export interface ZadatakBiljeznice { id: number; vrsta: Vrsta; naslov: string; uputa: string | null; sadrzaj: Sadrzaj }
export interface RijecBiljeznice { id: number; rijec: string; rima: string | null; slogova: number; slika: string | null; znak?: boolean }
export interface PodaciBiljeznice { biljeznica: Biljeznica; zadaci: ZadatakBiljeznice[]; rijeci: RijecBiljeznice[]; pozadine: Pozadina[] }

const SQL_B = "SELECT id, slug, naslov, podnaslov, tema, stil, javna, updated_at, org_id FROM biljeznice";

// Pravo (docs/organizacije/, src/lib/org/pristup.ts): admin funkcije primaju gledatelja. Čitanje =
// organizacije u kojima je član, spremanje i brisanje = Write/Admin; superadmin sve. Javni
// /b/<slug> ide kroz poSlugu i ne gleda organizaciju (javna = 1).

export async function popis(g: Gledatelj): Promise<(Biljeznica & { zadataka: number; autor: string })[]> {
  return (await DB().prepare(
    `SELECT b.id, b.slug, b.naslov, b.podnaslov, b.tema, b.stil, b.javna, b.updated_at, b.org_id, k.email AS autor,
       (SELECT COUNT(*) FROM biljeznica_zadaci bz WHERE bz.biljeznica_id = b.id) AS zadataka
     FROM biljeznice b JOIN korisnici k ON k.id = b.autor_id
     WHERE ${uvjetOrg("b.org_id", "?1")} ORDER BY b.updated_at DESC`,
  ).bind(filtarCitanja(g)).all<Biljeznica & { zadataka: number; autor: string }>()).results
    .map((b) => (g.superadmin ? b : { ...b, autor: "" })); // e-mail autora samo superadmin (S9 revizija)
}

/**
 * Bilježnica za admin; izvan organizacija gledatelja je null, kao nepostojeća. Sve akcije na bilježnici
 * idu kroz ovo; one koje pišu još traže smijePisati (ili obrisi/spremi, koji same filtriraju pisanje).
 */
export const poId = (id: number, g: Gledatelj) =>
  DB().prepare(`${SQL_B} WHERE id = ?1 AND ${uvjetOrg("org_id", "?2")}`).bind(id, filtarCitanja(g)).first<Biljeznica>();

/**
 * Bilježnica za admin stranicu: član organizacije kao `poId` (`pise` po pravu pisanja), a uz to gledatelj
 * koji je vidi kroz zbirku (docs/organizacije/, S4), samo za čitanje (`pise: false`, `krozZbirku: true`).
 */
export async function biljeznicaZaGledatelja(id: number, g: Gledatelj): Promise<(Biljeznica & { pise: boolean; krozZbirku: boolean }) | null> {
  const b = await poId(id, g);
  if (b) return { ...b, pise: smijePisati(g, b), krozZbirku: false };
  if (g.superadmin || !Number.isInteger(id)) return null;
  const r = await DB().prepare(`SELECT b.id, b.slug, b.naslov, b.podnaslov, b.tema, b.stil, b.javna, b.updated_at, b.org_id
    FROM biljeznice b JOIN organizacije o ON o.id = b.org_id WHERE b.id = ? AND o.obrisan_at IS NULL`).bind(id).first<Biljeznica>();
  if (!r || !smijeVidjetiBiljeznicu(g, r, await zbirkeStavke("biljeznica", id))) return null;
  return { ...r, pise: false, krozZbirku: true };
}
export const poSlugu = (s: string) => DB().prepare(`${SQL_B} WHERE slug = ?`).bind(s).first<Biljeznica>();

/** Zadaci bilježnice redom, s aktivnom verzijom sadržaja. */
export async function zadaciBiljeznice(id: number): Promise<ZadatakBiljeznice[]> {
  const { results } = await DB().prepare(
    `SELECT z.id, z.vrsta, z.naslov, z.uputa, v.sadrzaj FROM biljeznica_zadaci bz
     JOIN zadaci z ON z.id = bz.zadatak_id AND z.obrisan_at IS NULL
     JOIN zadatak_verzije v ON v.zadatak_id = z.id AND v.verzija = z.aktivna_verzija
     WHERE bz.biljeznica_id = ? ORDER BY bz.redoslijed`,
  ).bind(id).all<{ id: number; vrsta: Vrsta; naslov: string; uputa: string | null; sadrzaj: string }>();
  return results.map((z) => ({ ...z, sadrzaj: normaliziraj(z.vrsta, JSON.parse(z.sadrzaj)) }));
}

/** Sve što treba javna stranica (igra i ispis). */
export async function podaci(b: Biljeznica): Promise<PodaciBiljeznice> {
  const zadaci = await zadaciBiljeznice(b.id);
  return { biljeznica: b, zadaci, ...(await rijeciIPozadine(zadaci, b.stil)) };
}

/**
 * Riječi (s odobrenom slikom, prvo u stilu `stil`) i pozadine koje zadaci spominju.
 * Dijele ga javna bilježnica i /api/v1 (aplikacija crta isti JSON).
 */
export async function rijeciIPozadine(zadaci: { vrsta: Vrsta; sadrzaj: Sadrzaj }[], stil: string): Promise<{ rijeci: RijecBiljeznice[]; pozadine: Pozadina[] }> {
  const ids = [...new Set(zadaci.flatMap((z) => rijeciU(z.vrsta, z.sadrzaj)))];
  const { results } = await DB().prepare(
    `SELECT r.id, r.rijec, r.rima AS rima_rucno, r.vrsta,
       (SELECT s.r2_kljuc FROM slike s JOIN stilovi st ON st.id = s.stil_id
        WHERE s.rijec_id = r.id AND s.status = 'odobrena'
        ORDER BY CASE st.kod WHEN ?2 THEN 0 ELSE 1 END LIMIT 1) AS kljuc
     FROM rijeci r WHERE r.id IN (SELECT value FROM json_each(?1))`,
  ).bind(JSON.stringify(ids), stil).all<{ id: number; rijec: string; rima_rucno: string | null; vrsta: string; kljuc: string | null }>();
  return {
    pozadine: await pozadinePoId(pozadineU(zadaci)),
    rijeci: results.map((r) => r.vrsta === "znak" ? { id: r.id, rijec: r.rijec, rima: null, slogova: 0, slika: null, znak: true } : ({
      id: r.id, rijec: r.rijec, rima: r.rima_rucno ?? izvediRimu(r.rijec), slogova: brojSlogova(r.rijec),
      slika: r.kljuc ? javniUrl(r.kljuc) : null,
    })),
  };
}

/** Ključevi svih tekstova koje igra bilježnice izgovara (za red izgovora i javnu igru). */
export async function tekstoviBiljeznice(b: Biljeznica): Promise<string[]> {
  const p = await podaci(b);
  return tekstoviIgre(p.zadaci, p.rijeci, (TEME[b.tema] ?? TEME.bozic).kraj);
}

/** Stanje slika riječi bilježnice u stilu bilježnice: za admin i gumb „Generiraj ilustracije”. */
export async function stanjeSlika(b: Biljeznica) {
  const zadaci = await zadaciBiljeznice(b.id);
  const ids = [...new Set(zadaci.flatMap((z) => rijeciU(z.vrsta, z.sadrzaj)))];
  return (await DB().prepare(
    `SELECT r.id, r.rijec, r.slug,
       (SELECT s.id FROM slike s JOIN stilovi st ON st.id = s.stil_id WHERE s.rijec_id = r.id AND st.kod = ?2 AND s.status = 'odobrena' ORDER BY s.id DESC LIMIT 1) AS odobrena,
       (SELECT COUNT(*) FROM slike s JOIN stilovi st ON st.id = s.stil_id WHERE s.rijec_id = r.id AND st.kod = ?2 AND s.status = 'kandidat') AS kandidata,
       (SELECT COUNT(*) FROM generiranja q JOIN stilovi st ON st.id = q.stil_id WHERE q.rijec_id = r.id AND st.kod = ?2 AND q.status IN ('ceka','radi')) AS u_redu
     FROM rijeci r WHERE r.id IN (SELECT value FROM json_each(?1)) AND r.vrsta = 'rijec' ORDER BY r.rijec`,
  ).bind(JSON.stringify(ids), b.stil).all<{ id: number; rijec: string; slug: string; odobrena: number | null; kandidata: number; u_redu: number }>()).results;
}

/** U red za generiranje: riječi bez odobrene slike, kandidata i posla u stilu bilježnice. */
export async function generirajSlike(b: Biljeznica, email: string): Promise<number> {
  const bez = (await stanjeSlika(b)).filter((r) => !r.odobrena && !r.kandidata && !r.u_redu).map((r) => r.id);
  return dodajURed(await nadjiStil(b.stil), bez, email);
}

/** Provjera naslova i poveznice (nova bilježnica i spremanje); vraća poruku ili null. */
export async function provjeriPolja(x: { naslov: string; slug: string }, id: number | null, g: Gledatelj): Promise<string | null> {
  if (x.naslov.trim().length < 3) return "Naslov mora imati barem 3 znaka.";
  const s = uSlug(x.slug);
  if (x.slug.trim() && s.length < 3) return "Poveznica mora imati barem 3 slova ili broja.";
  if (s) {
    const ista = await poSlugu(s);
    // Slug je globalan; naslov tuđe bilježnice (izvan organizacija gledatelja) se ne otkriva.
    if (ista && ista.id !== id) {
      return smijeVidjetiBiljeznicu(g, ista) ? `Poveznica /b/${s} je već zauzeta („${ista.naslov}”).` : `Poveznica /b/${s} je već zauzeta.`;
    }
  }
  return null;
}

/** Prazna bilježnica; poveznica iz naslova ako nije zadana (s brojem ako je zauzeta). */
export async function nova(
  email: string, x: { naslov: string; podnaslov: string; slug: string; tema: Tema },
  /** Organizacija iz osobne (S8): izabrana ili trenutna; bez nje osobna. Upis i dalje traži Write/Admin. */
  uOrg: (osobna: number) => number = (o) => o,
): Promise<number> {
  const osnova = uSlug(x.slug) || uSlug(x.naslov) || "biljeznica";
  let slug = osnova;
  for (let n = 2; await poSlugu(slug); n++) slug = `${osnova}-${n}`;
  const { autorId, orgId } = await autorIOrg(email);
  return novaBiljeznica(autorId, uOrg(orgId), slug, x.naslov.trim().slice(0, 120), x.podnaslov.trim().slice(0, 200) || null, x.tema);
}

/** Upis bilježnice u organizaciju; kao stvori() za zadatak: samo ako je autor Write/Admin u njoj, inače baca. */
async function novaBiljeznica(autorId: number, orgId: number, slug: string, naslov: string, podnaslov: string | null, tema: Tema): Promise<number> {
  const b = await DB().prepare(
    `INSERT INTO biljeznice (slug, naslov, podnaslov, tema, autor_id, org_id)
     SELECT ?1, ?2, ?3, ?4, ?5, ?6 WHERE EXISTS (SELECT 1 FROM clanstva c JOIN organizacije o ON o.id = c.org_id
       WHERE c.org_id = ?6 AND c.korisnik_id = ?5 AND c.uloga IN ('write', 'admin') AND o.obrisan_at IS NULL)
     RETURNING id`,
  ).bind(slug, naslov, podnaslov, tema, autorId, orgId).first<{ id: number }>();
  if (!b) throw new Error("autor ne smije pisati u tu organizaciju");
  return b.id;
}

/** Bilježnica u koju gledatelj smije pisati (?1 = id, ?2 = filtarPisanja). */
const VLASTITA = `id = ?1 AND ${uvjetOrg("org_id", "?2")}`;

/** Brisanje bilježnice (Write/Admin njene organizacije; superadmin bilo koje). Zadaci ostaju u Zadacima, poveznica /b/ prestaje raditi. */
export async function obrisi(id: number, email: string, g: Gledatelj) {
  const vlastita = VLASTITA;
  const autor = filtarPisanja(g);
  await DB().batch(sZapisom({ tko: email, radnja: "biljeznica.obrisana", tablica: "biljeznice", grupa: novaGrupa() }, id, [
    DB().prepare(`DELETE FROM biljeznica_zadaci WHERE biljeznica_id IN (SELECT id FROM biljeznice WHERE ${vlastita})`).bind(id, autor),
    // Stavka zbirke pokazuje na bilježnicu (FK): briše se s njom (docs/organizacije/, S4).
    DB().prepare(`DELETE FROM zbirka_stavke WHERE biljeznica_id IN (SELECT id FROM biljeznice WHERE ${vlastita})`).bind(id, autor),
    DB().prepare(`DELETE FROM biljeznice WHERE ${vlastita}`).bind(id, autor),
  ]));
}

/**
 * Spremanje; bilježnica u koju gledatelj ne smije pisati ostaje netaknuta. Zadatak ulazi samo ako
 * postoji i ako je iz organizacije u kojoj gledatelj smije čitati (isti skup kao birač, sviZadaci =
 * zadaci.popis) ili je već bio u ovoj bilježnici (npr. dodao ga superadmin): tako se tuđi zadatak ne
 * može izložiti na javnoj /b/<slug>, a spremanje ne izbacuje ono što je tamo već bilo.
 */
export async function spremi(id: number, email: string, x: { naslov: string; podnaslov: string; slug: string; javna: boolean; tema: Tema; zadaci: number[] }, g: Gledatelj) {
  const s = uSlug(x.slug) || `biljeznica-${id}`;
  const vlastita = VLASTITA;
  const autor = filtarPisanja(g);
  const bili = JSON.stringify((await DB().prepare(
    `SELECT zadatak_id FROM biljeznica_zadaci WHERE biljeznica_id IN (SELECT id FROM biljeznice WHERE ${vlastita})`,
  ).bind(id, autor).all<{ zadatak_id: number }>()).results.map((r) => r.zadatak_id));
  await DB().batch(sZapisom({ tko: email, radnja: "biljeznica.spremljena", tablica: "biljeznice", grupa: novaGrupa() }, id, [
    DB().prepare(`UPDATE biljeznice SET naslov = ?3, podnaslov = ?4, slug = ?5, javna = ?6, tema = ?7, updated_at = datetime('now') WHERE ${vlastita}`)
      .bind(id, autor, x.naslov.slice(0, 120), x.podnaslov.slice(0, 200) || null, s, x.javna ? 1 : 0, x.tema),
    DB().prepare(`DELETE FROM biljeznica_zadaci WHERE biljeznica_id IN (SELECT id FROM biljeznice WHERE ${vlastita})`).bind(id, autor),
    // Stavka zbirke pokazuje na bilježnicu (FK): briše se s njom (docs/organizacije/, S4).
    DB().prepare(`DELETE FROM zbirka_stavke WHERE biljeznica_id IN (SELECT id FROM biljeznice WHERE ${vlastita})`).bind(id, autor),
    ...x.zadaci.slice(0, 40).map((z, i) =>
      DB().prepare(
        `INSERT OR IGNORE INTO biljeznica_zadaci (biljeznica_id, zadatak_id, redoslijed)
         SELECT b.id, z.id, ?4 FROM biljeznice b JOIN zadaci z ON z.id = ?3
         WHERE b.id = ?1 AND (?2 IS NULL OR (b.org_id IN (SELECT value FROM json_each(?2))
           AND (z.org_id IN (SELECT value FROM json_each(?6)) OR z.id IN (SELECT value FROM json_each(?5)))))`,
      ).bind(id, autor, z, i, bili, filtarCitanja(g))),
  ]));
}

// ---- Primjer: božićna rima ----
// Ciljne riječi su božićne/zimske, a rima je svakodnevna riječ koju dijete zna.
// Engleski opis ide u prompt slike: s hrvatskom riječju model promašuje (docs/katalog.md).
const OPIS: Record<string, string> = {
  bor: "a decorated Christmas fir tree", "šator": "a camping tent", "čaj": "a cup of hot tea", "šal": "a knitted winter scarf",
  poklon: "a wrapped Christmas gift box with a bow", slon: "an elephant", kapa: "a knitted winter hat with a pompom", "šapa": "a dog's paw",
  "svijeća": "a lit candle", "vreća": "Santa's big sack of presents", "kolač": "a slice of cake", "trubač": "a boy playing a trumpet",
  zmaj: "a friendly dragon", val: "a sea wave", snijeg: "falling snowflakes over a snowy ground", brijeg: "a small green hill",
  balon: "a toy balloon", sanjke: "a wooden sled", traktor: "a farm tractor", zvono: "a golden Christmas bell",
  "plivač": "a child swimming", sob: "a reindeer",
};
const ODABIR: [string, string, string, string][] = [   // zadana, točna, distraktor, distraktor
  ["bor", "šator", "čaj", "šal"], ["poklon", "slon", "kapa", "zvono"], ["kapa", "šapa", "sob", "svijeća"],
  ["svijeća", "vreća", "bor", "kolač"], ["kolač", "trubač", "snijeg", "zvono"], ["čaj", "zmaj", "poklon", "kapa"],
  ["šal", "val", "sanjke", "bor"], ["snijeg", "brijeg", "čaj", "sob"],
];
const ULJEZ: [string, string, string, string][] = [     // tri koje se rimuju, uljez
  ["poklon", "slon", "balon", "sanjke"], ["bor", "šator", "traktor", "zvono"], ["kolač", "trubač", "plivač", "snijeg"],
];
const POVEZI: [string, string][] = [["kapa", "šapa"], ["čaj", "zmaj"], ["šal", "val"], ["poklon", "slon"]];

export async function napraviBozicnu(email: string): Promise<number> {
  const { autorId: autor, orgId } = await autorIOrg(email);
  const sve = Object.keys(OPIS);
  await DB().batch(sve.map((r) => DB().prepare(
    `INSERT INTO rijeci (rijec, slug, opis_za_sliku, izvor, dodao) VALUES (?1, ?2, ?3, 'admin', lower(?4))
     ON CONFLICT(rijec) DO UPDATE SET aktivna = 1, opis_za_sliku = COALESCE(rijeci.opis_za_sliku, excluded.opis_za_sliku),
       dodao = COALESCE(rijeci.dodao, CASE WHEN rijeci.aktivna = 0 THEN excluded.dodao END)`,
  ).bind(r, uSlug(r), OPIS[r], email)));
  const { results } = await DB().prepare("SELECT id, rijec FROM rijeci WHERE rijec IN (SELECT value FROM json_each(?))")
    .bind(JSON.stringify(sve)).all<{ id: number; rijec: string }>();
  const id = (r: string) => results.find((x) => x.rijec === r)!.id;
  const promijesaj = <T>(a: T[]) => a.map((x) => [Math.random(), x] as const).sort((p, q) => p[0] - q[0]).map(([, x]) => x);

  const odabir = {
    odnos: "rima" as const,
    stavke: ODABIR.map(([z, t, ...d]) => {
      const ponudeno = promijesaj([t, ...d]);
      return { zadana: id(z), ponudeno: ponudeno.map(id), tocno: ponudeno.indexOf(t) };
    }),
  };
  const uljez = {
    odnos: "rima" as const,
    stavke: ULJEZ.map((red) => { const s = promijesaj(red); return { slike: s.map(id), uljez: s.indexOf(red[3]) }; }),
  };
  const povezi = { odnos: "rima" as const, parovi: POVEZI.map(([l, d]) => ({ lijevo: id(l), desno: id(d) })), desno_redoslijed: [2, 0, 3, 1] };
  const z1 = await stvori(autor, orgId, "odabir", 3, "Što se rimuje?", "Što se rimuje s riječi {zadana}?", odabir);
  const z2 = await stvori(autor, orgId, "uljez", 3, "Izbaci uljeza", "Koja se riječ ne rimuje s ostalima?", uljez);
  const z3 = await stvori(autor, orgId, "povezivanje", 3, "Poveži rime", "Poveži riječi koje se rimuju.", povezi);

  let slug = "bozicna-rima";
  for (let n = 2; await poSlugu(slug); n++) slug = `bozicna-rima-${n}`;
  const b = await novaBiljeznica(autor, orgId, slug, "Božićna rima", "Za svaki točan odgovor pali se jedna lampica na boru.", "bozic");
  // Sva tri zadatka su upravo nastala u istoj organizaciji, pa izravni upis ne zaobilazi pravo.
  await DB().batch([z1, z2, z3].map((z, i) =>
    DB().prepare("INSERT INTO biljeznica_zadaci (biljeznica_id, zadatak_id, redoslijed) VALUES (?, ?, ?)").bind(b, z, i)));
  return b;
}
