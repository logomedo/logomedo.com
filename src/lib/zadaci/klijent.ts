// Editor zadatka u pregledniku: tri pogleda istog sadržaja.
//   Uredi  – slotovi za slike, točan odgovor, upozorenja, spremanje
//   Dijete – interaktivno rješavanje na tabletu/ekranu (pregled; ne sprema se)
//   Ispis  – A4 stranica za papir: „Preuzmi PDF" (pdf-lib u pregledniku) ili window.print
// Sve se crta iz `stanje`; svaka promjena zove `osvjezi()`.

import { obrisiNacrt, zapisiNacrt } from "./nacrti";
import { brojSlogova, izvediRimu } from "./rima.ts";
import { brojeviGlasova, ciljeviGlasova, glasaUz, naslovListica, odgovara, redovaZaGlasove, uBrojuGlasova, type RijecGlasova, type VrstaOdnosa, brojeviSlogova, slogaUz, uBrojuSlogova } from "./listic-glas.ts";
import { jeZadanaUputa, ODNOSI, odnosiZa, oznakaKljuca, uOdnosu, type Odnos } from "./odnosi.ts";
import {
  BROJ_STAVKI, brojStavki, brojUZadatku, odnosOd, provjeri, rijeciU, zadanaUputa, slikaUStilu, slozi, slozRed, tocnaPolja, izmjenaCss, VRSTE, IZMJENE, PONUDENIH, U_REDU, MAX_GUMBA, MAX_REDOVA, POLJA_MIN, POLJA_MAX, UPUTE_PERCEPCIJE,
  BOJE_DULJINE, DUGA_OD, izbroji, jedinica, krugovaZa, KRUGOVA_MIN, KRUGOVA_MAX, SLOGOVA_MAX, SLOGOVI_SLIKA_MAX, UPUTE_SLOGOVA, jeDuga, slozSlogove, type NacinSlogova, type Slogovi,
  LISTIC_PO_STRANICI, MREZA_MAX, SLOVARICA_PO_STRANICI, DVOSLOV, FONTOVI_NASLOVA, type FontNaslova, bojaSlova, obliciSlova, OBLICI_SLOVA, JEDNE_BOJE_SLOVA, rasporedSlovarice, slozSlovaricu, MREZE_LISTICA, mrezaListica, poStraniciListica, rasporedListica, type RasporedListica,
  ABECEDA, BOJE_KOLA, jednaRijec, SLIKA_MIN, SLIKA_MAX, prviGlas, slozKrug, tocneSlike, type Krug, type PrviGlas,
  KATEGORIJA_MIN, KATEGORIJA_MAX, PRAVILA_RAZVRSTAVANJA, RAZVRSTAVANJE_BROJ_MAX, RAZVRSTAVANJE_SLIKA_MAX, TEME_RAZVRSTAVANJA, kategorijaRijeci, slozRazvrstavanje, uputeRazvrstavanja,
  type PraviloRazvrstavanja, type Razvrstavanje, type TemaRazvrstavanja,
  KOJE_SLOVO_MAX, POZICIJA_SLIKA_MAX, slozKojeSlovo, slozPozicije, uputaPozicije, glasSlike, glasoviPozicije, jeUputaPozicije, type KojeSlovo, type PozicijaGlasa,
  type GlasoviZadatka, type Izmjena, type Listic, type Odabir, type Percepcija, type Polje, type Povezivanje, type RijecZadatka, type Sadrzaj, type Scena, type Trazi, type Uljez, type Vrsta, zaGenerator,
} from "./vrste.ts";
import { usporediZnakove } from "../znakovi.ts";
import { spremnikSvg } from "../spremnici.ts";
import { GRAFEMA_MAX, GRAFEMA_MIN, POZICIJE, pozicijaGlasa, prikazSlova, razbaci, razbacanaSlova, slozPonudeno, type Pozicija } from "./slusanje.ts";
import { izvorni, jeNapisano, mapaRijeci, novoPoljeNapisano, postaviUlogu, uObliku, ulogaNapisana, ulogeNapisano, VRSTE_NAPISANO } from "./napisano.ts";
import { slikaZa, vidljiviGumbi, type PozadinaPrikaz } from "../scena-prikaz.ts";
import { A4 as A4_MM, GOTOVI, imaOkvir, isti, KUTOVI, MASNE, normalizirajOkvir, okvirSvg, podrucje as podrucjeOkvira, RUBOVI, UKRASI, urlUkrasa, type Kutovi, type Okvir } from "../okviri.ts";

export interface Podaci {
  zadatak: { id: number; vrsta: Vrsta; naslov: string; uputa: string | null; podrucje_id: number | null; aktivna_verzija: number; rjesavanja: number; stil: string; sadrzaj: Sadrzaj; okvir: Okvir };

  rijeci: RijecZadatka[];
  /** Samo kad je zadatak složen po glasovima: id riječi → [id glasa, pozicija][]. */
  glasoviRijeci?: Record<number, [number, string][]>;
  podrucja: { id: number; naziv: string }[];
  stilovi: { kod: string; naziv: string }[];
  /** Samo za vrstu `scena`: sve pozadine za izbor. */
  pozadine?: PozadinaPrikaz[];
  /** Samo za slušne vrste: glas → URL primarne snimke (/admin/zvukovi/snimke). */
  snimkeGlasova?: Record<string, string>;
  /** Nacrt (zadatak.id = 0): ključ u localStorageu (nacrti.ts); zadatak nije u bazi dok se ne spremi. */
  nacrt?: { kljuc: string };
  /** Samo za čitanje (tuđi zadatak kroz zbirku, Read član): izmjene se vide, ali se ne spremaju (docs/organizacije/, S4). */
  samoCitanje?: boolean;
}

type Dijete = Node | string | null | undefined | false;
function h<K extends keyof HTMLElementTagNameMap>(tag: K, a: Record<string, unknown> = {}, ...djeca: Dijete[]): HTMLElementTagNameMap[K] {
  const e = document.createElement(tag);
  for (const [k, v] of Object.entries(a)) {
    if (v === undefined || v === null || v === false) continue;
    if (k.startsWith("on")) e.addEventListener(k.slice(2), v as EventListener);
    else if (k === "class") e.className = String(v);
    else if (k === "style") e.setAttribute("style", String(v));
    else if (k === "value") (e as any).value = String(v);
    else if (k in e && typeof v !== "string") (e as any)[k] = v;
    else e.setAttribute(k, v === true ? "" : String(v));
  }
  dodaj(e, ...djeca);
  return e;
}
// Tipovi Workera (HTMLRewriter) prepisuju globalni Element, pa DOM append/replaceChildren idu kroz ove dvije.
const cisto = (d: Dijete[]) => d.filter((x): x is Node | string => x !== null && x !== undefined && x !== false);
function dodaj(e: unknown, ...d: Dijete[]) { (e as any).append(...cisto(d)); }
function zamijeni(e: unknown, ...d: Dijete[]) { (e as any).replaceChildren(...cisto(d)); }
const VELIKO = (s: string) => s.toLocaleUpperCase("hr");

export function pokreni(korijen: HTMLElement, p: Podaci) {
  // ▶ uz glas u slušnim vrstama: pusti istu snimku koju pušta igra (primarnu).
  const svirac = new Audio();
  const cujGlas = (g: string | null, kratko = false) => {
    const url = g ? p.snimkeGlasova?.[g] : undefined;
    return h("button", {
      type: "button", class: "gumb mali z-cuj-glas", disabled: !url,
      title: !g ? "Odaberi glas" : url ? `Poslušaj glas ${g}` : `Glas ${g} nije snimljen (Izgovor → Snimke glasova)`,
      "aria-label": g ? `Poslušaj glas ${g}` : "Poslušaj glas",
      onclick: () => { if (url) { svirac.src = url; void svirac.play(); } },
    }, kratko ? "▶" : "▶ Poslušaj");
  };
  const z = p.zadatak;
  const vrsta = z.vrsta;
  // Uz svaku riječ i njezina napisana inačica (-id), napisano.ts.
  const rijeci = mapaRijeci(p.rijeci);
  /** Može li polje ove vrste biti napisana riječ (uparivanje, povezivanje, uljez). */
  const smijeNapisano = (VRSTE_NAPISANO as readonly string[]).includes(vrsta);
  const jeZnakId = (id: number) => !!R(id)?.znak;
  let sadrzaj: Sadrzaj = structuredClone(z.sadrzaj);
  let naslov = z.naslov, uputa = z.uputa ?? zadanaUputa(vrsta, z.sadrzaj), podrucje = z.podrucje_id, stil = z.stil;
  let okvir: Okvir = normalizirajOkvir(z.okvir);
  // Dijete rješava je zasebna stranica (/admin/zadaci/<id>/dijete), otvara se u novoj kartici.
  let pogled: "uredi" | "okvir" | "ispis" = (location.hash.slice(1) as any) || "uredi";
  if (!["uredi", "okvir", "ispis"].includes(pogled)) pogled = "uredi";
  // Nacrt nije u bazi: od početka je „nespremljen”, a svaka izmjena ide u localStorage.
  const nacrt = p.nacrt;
  const samoCitanje = !!p.samoCitanje && !nacrt;
  let promijenjeno = !!nacrt;
  let sRijecima = false;
  const glasovaZadatka = VRSTE[vrsta].odnos ? (sadrzaj as Odabir).po_glasovima?.glasovi.length ?? 0 : 0;
  // „Složi automatski” zadrži broj redova (parova, slika…) koji zadatak već ima.
  const postavke = { stavki: glasovaZadatka ? redovaZaGlasove(vrsta as VrstaOdnosa, glasovaZadatka, brojUZadatku(vrsta, sadrzaj)) : brojUZadatku(vrsta, sadrzaj), maxSlogova: 3, samoSaSlikom: false };

  /** Slike svih riječi u stilu zadatka (riječ bez slike u njemu uzima drugi stil). */
  function postaviStil(kod: string) {
    stil = kod;
    for (const r of p.rijeci) if (r.slike) r.slika = slikaUStilu(r.slike, stil);
  }
  const R = (id: number | null) => (id === null ? null : rijeci.get(id) ?? null);
  /** Odnos uparivanja, povezivanja i uljeza (rima, isti prvi glas…); ostale vrste prikazuju rimu. */
  const odnos = (): Odnos => (VRSTE[vrsta].odnos ? odnosOd(sadrzaj) : "rima");
  const oznakaRijeci = (r: RijecZadatka) => oznakaKljuca(odnos(), r);
  /** Glasovi odabrani pri izradi (predložak po glasovima), ako ih zadatak ima. */
  const poGlasovima = (): GlasoviZadatka | undefined => (VRSTE[vrsta].odnos ? (sadrzaj as Odabir).po_glasovima : undefined);
  const sGlasovima = (r: RijecZadatka): RijecGlasova => ({ id: r.id, rijec: r.rijec, rima: r.rima, g: p.glasoviRijeci?.[r.id] ?? [] });
  const naslovStranice = document.title;
  /** Stanje spremanja vidljivo u svim pogledima (i na Ispisu, gdje se preuzima PDF). */
  function stanjeSpremanja() {
    spremiGumb.classList.toggle("z-nespremljeno", promijenjeno);
    stanjeEl.hidden = !promijenjeno;
    document.title = promijenjeno ? `• ${naslovStranice}` : naslovStranice;
  }
  let lokalnoTimer = 0;
  const lokalno = () => nacrt && zapisiNacrt(nacrt.kljuc, { vrsta, naslov, uputa, podrucje_id: podrucje, stil, sadrzaj, okvir, po: !!poGlasovima() || !!(sadrzaj as { po_glasovima?: unknown }).po_glasovima });
  const oznaci = () => {
    if (samoCitanje) return;
    promijenjeno = true; spremiGumb.disabled = false; spremiGumb.textContent = nacrt ? "Spremi zadatak" : "Spremi"; stanjeSpremanja();
    if (nacrt) { clearTimeout(lokalnoTimer); lokalnoTimer = setTimeout(lokalno, 300) as unknown as number; }
  };
  if (nacrt && stil !== "ilustracija") postaviStil(stil);

  // ---------- Slike ----------

  /** Slika riječi: prava slika ili riječ kao privremena „slika” dok slike nema. */
  function slika(id: number | null, kl = "", natpis = sRijecima, izmjena: Izmjena = ""): HTMLElement {
    const r = R(id);
    if (!r) return h("div", { class: `z-slika prazna ${kl}` }, h("span", {}, "?"));
    const css = izmjenaCss(izmjena) || undefined;
    // Znak (slovo, brojka) je sam sebi slika: točno kako je upisan, izmjena (zrcalo, naopako) vrijedi i za njega.
    // Napisana riječ (napisano.ts): tiskana slova u polju, bez slike i natpisa.
    if (r.napisano) return h("div", { class: `z-slika z-napisano ${kl}` }, h("span", { class: "z-napisano-tekst", style: `--n:${[...r.rijec].length}` }, VELIKO(r.rijec)));
    if (r.znak) return h("div", { class: `z-slika z-znak-polje ${kl}` }, h("span", { class: "z-znak", style: [r.rijec.length > 1 ? `--m:${r.rijec.length > 2 ? 0.5 : 0.7}` : "", css ?? ""].filter(Boolean).join(";") || undefined }, r.rijec));
    return h("div", { class: `z-slika ${kl}` },
      r.slika ? h("img", { src: r.slika, alt: r.rijec, loading: "lazy", draggable: "false", style: css })
        : h("span", { class: "z-bez", style: [r.rijec.length > 7 ? `--m:${Math.max(0.55, 1 - (r.rijec.length - 7) * 0.08)}` : "", css ?? ""].filter(Boolean).join(";") || undefined }, VELIKO(r.rijec)),
      natpis && r.slika ? h("span", { class: "z-natpis" }, VELIKO(r.rijec)) : null,
    );
  }

  // ---------- Odabir riječi (dialog) ----------

  const dlg = h("dialog", { class: "z-birac" });
  dodaj(korijen, dlg);
  // Broj glasova u riječi (1–2, 3, 4, 5, 6+): izbor ostaje između otvaranja birača; zadano iz „Po glasovima…”.
  let biracGlasova: number[] = [...(poGlasovima()?.glasova ?? [])];
  let biracSlogova: number[] = [...(poGlasovima()?.slogova ?? [])];
  function biraj(trenutna: number | null, uzor: number | null, nacin: "rima" | "ne-rima" | null, gotovo: (id: number | null) => void, pocetak?: string) {
    // Slovarica: prvo riječi koje počinju slovom kartice.
    let naSlovo = !!pocetak;
    let filtar: "sve" | "rima" | "ne-rima" = nacin ?? "sve";
    let samoSlika = false;
    // Slogovi i prvi glas: samo jedna riječ (izraz poput ČAROBNI ŠTAPIĆ nema smisla brojati).
    // Izrazi (ČAROBNI ŠTAPIĆ) samo u radnom listiću (Anita, 2. 12. 2026.).
    const samoJedne = vrsta !== "listic";
    // Riječi (slike) ili znakovi (slova, brojke); polje koje već ima znak otvara znakove.
    let znakovi = !!R(trenutna)?.znak;
    const KORAK = 120;
    let koliko = KORAK; // „Učitaj još” povećava; nova pretraga ili filtar vraća na prvih KORAK
    const u = R(uzor);
    // Po glasovima zadatka: uključeno kad slika nema uzora (zadana, lijeva, prva u uljezu); uz uzor vrijedi odnos.
    const pg = poGlasovima();
    let poGlasu = !!pg && !u;
    const trazi = h("input", { type: "text", placeholder: "Traži riječ ili rimu (npr. -ava)…", autofocus: true });
    const lista = h("div", { class: "z-lista" });
    const filtri = h("div", { class: "z-filtri" });
    const crtaj = () => {
      const q = trazi.value.trim().toLocaleLowerCase("hr");
      const rima = q.startsWith("-") ? VELIKO(q.slice(1)) : null;
      zamijeni(filtri,
        ...([[false, "Riječi"], [true, "Znakovi"]] as const).map(([z, t]) =>
          h("button", { type: "button", class: `z-cip z-vrsta${znakovi === z ? " on" : ""}`, onclick: () => { znakovi = z; koliko = KORAK; crtaj(); } }, t)),
        ...(u && !znakovi ? ([["sve", "Sve"], ["rima", ODNOSI[odnos()].filtarDa(VELIKO(u.rijec))], ["ne-rima", ODNOSI[odnos()].filtarNe(VELIKO(u.rijec))]] as const).map(([k, t]) =>
          h("button", { type: "button", class: `z-cip${filtar === k ? " on" : ""}`, onclick: () => { filtar = k; koliko = KORAK; crtaj(); } }, t)) : []),
        znakovi ? null : h("button", { type: "button", class: `z-cip${samoSlika ? " on" : ""}`, onclick: () => { samoSlika = !samoSlika; koliko = KORAK; crtaj(); } }, "Samo sa slikom"),
        pocetak && !znakovi ? h("button", { type: "button", class: `z-cip${naSlovo ? " on" : ""}`, onclick: () => { naSlovo = !naSlovo; koliko = KORAK; crtaj(); } }, `Počinje glasom ${pocetak}`) : null,
        pg && !znakovi ? h("button", { type: "button", class: `z-cip${poGlasu ? " on" : ""}`, onclick: () => { poGlasu = !poGlasu; koliko = KORAK; crtaj(); } }, naslovListica(pg.oznake, pg.pozicija, pg.bez)) : null,
        znakovi ? null : h("span", { class: "z-filtri-glasova" }, h("span", { class: "sitno blijedo" }, "Broj glasova:"),
          // Samo brojevi koje riječi imaju, uz broj riječi: „3 – 12”.
          ...brojeviGlasova(p.rijeci.filter((r) => !r.znak && (!samoJedne || jednaRijec(r.rijec)))).map(([n, koliko_]) => h("button", {
            type: "button", class: `z-cip${biracGlasova.includes(n) ? " on" : ""}`, title: `${koliko_} riječi od ${n} ${glasaUz(n)}`,
            onclick: () => { biracGlasova = biracGlasova.includes(n) ? biracGlasova.filter((x) => x !== n) : [...biracGlasova, n]; koliko = KORAK; crtaj(); },
          }, `${n} – ${koliko_}`))),
        znakovi ? null : h("span", { class: "z-filtri-glasova" }, h("span", { class: "sitno blijedo" }, "Broj slogova:"),
          ...brojeviSlogova(p.rijeci.filter((r) => !r.znak && (!samoJedne || jednaRijec(r.rijec)))).map(([n, koliko_]) => h("button", {
            type: "button", class: `z-cip${biracSlogova.includes(n) ? " on" : ""}`, title: `${koliko_} riječi od ${n} ${slogaUz(n)}`,
            onclick: () => { biracSlogova = biracSlogova.includes(n) ? biracSlogova.filter((x) => x !== n) : [...biracSlogova, n]; koliko = KORAK; crtaj(); },
          }, `${n} – ${koliko_}`))),
      );
      if (znakovi) {
        // Znak se traži točno (b nije B), a mreža ide redom: velika, mala, brojke.
        const t = trazi.value.trim();
        const zn = p.rijeci.filter((r) => r.znak && (!t || r.rijec === t || r.rijec.toLocaleLowerCase("hr") === t.toLocaleLowerCase("hr"))).sort((a, b) => usporediZnakove(a.rijec, b.rijec));
        zamijeni(lista, h("div", { class: "z-znakovi" }, ...zn.map((r) => h("button", {
          type: "button", class: `z-izbor-znak${r.id === trenutna ? " on" : ""}`, title: r.rijec,
          onclick: () => { dlg.close(); gotovo(r.id); },
        }, r.rijec))),
        !zn.length ? h("p", { class: "blijedo" }, "Nema takvog znaka. Novi znak dodaje se u Katalog › Znakovi.") : null);
        return;
      }
      // „Riječ i slika”: uz sliku BAZEN nudi se ista riječ iz kataloga (u polju postaje napisana, slot → uPolje),
      // iako uOdnosu istu riječ ne broji (zadatak 143: desno polje uz sliku bilo je prazno).
      const svi = p.rijeci.filter((r) => !r.znak && (!samoJedne || jednaRijec(r.rijec)) &&
        (!q || (rima ? r.rima?.endsWith(rima) : r.rijec.toLocaleLowerCase("hr").includes(q))) &&
        (!samoSlika || r.slika) &&
        (!naSlovo || prviGlas(r.rijec) === pocetak) &&
        uBrojuGlasova(r.rijec, biracGlasova) && uBrojuSlogova(r.rijec, biracSlogova) &&
        (!poGlasu || odgovara(sGlasovima(r), pg!)) &&
        (!u || filtar === "sve" || (filtar === "rima" ? uOdnosu(odnos(), u, r) || (odnos() === "ista_rijec" && r.id === izvorni(u.id)) : !uOdnosu(odnos(), u, r) && r.id !== izvorni(u.id))));
      const pozicija = lista.scrollTop;
      zamijeni(lista, 
        ...svi.slice(0, koliko).map((r) => h("button", {
          type: "button", class: `z-izbor${trenutna !== null && r.id === izvorni(trenutna) ? " on" : ""}`,
          onclick: () => { dlg.close(); gotovo(r.id); },
        }, slika(r.id, "mala", false), h("b", {}, VELIKO(r.rijec)), h("small", {}, oznakaRijeci(r)))),
        svi.length > koliko ? h("div", { class: "z-jos" },
          h("button", { type: "button", class: "gumb", onclick: () => { koliko += KORAK; crtaj(); } }, `Učitaj još (${Math.min(KORAK, svi.length - koliko)})`),
          h("span", { class: "blijedo" }, `još ${svi.length - koliko} riječi`)) : null,
        !svi.length ? h("p", { class: "blijedo" }, "Nema takvih riječi.") : null,
      );
      lista.scrollTop = pozicija;
      const nova = trazi.value.trim();
      if (nova && !rima && !znakovi && !p.rijeci.some((r) => r.rijec.toLocaleLowerCase("hr") === nova.toLocaleLowerCase("hr"))) {
        dodaj(lista, h("button", { type: "button", class: "gumb mali", onclick: () => dodajRijec(nova) }, `+ Dodaj riječ „${VELIKO(nova)}” u katalog`));
      }
    };
    async function dodajRijec(t: string) {
      const o = await fetch("/admin/api/rijeci", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ rijec: t }) });
      const j: any = await o.json();
      if (!o.ok) { alert(j.error ?? "Nije uspjelo"); return; }
      p.rijeci.push(j); p.rijeci.sort((a, b) => a.rijec.localeCompare(b.rijec, "hr")); mapaRijeci([j], rijeci);
      dlg.close(); gotovo(j.id);
    }
    trazi.oninput = () => { koliko = KORAK; lista.scrollTop = 0; crtaj(); };
    zamijeni(dlg, 
      h("div", { class: "z-birac-vrh" },
        h("b", {}, u && !u.znak ? `Uz ${VELIKO(u.rijec)} (${oznakaRijeci(u)})` : "Odaberi sliku ili znak"),
        trenutna !== null ? h("button", { type: "button", class: "gumb mali tihi", onclick: () => { dlg.close(); gotovo(null); } }, "Isprazni") : null,
        h("button", { type: "button", class: "gumb mali tihi", onclick: () => dlg.close() }, "Zatvori")),
      trazi, filtri, lista);
    crtaj();
    dlg.showModal();
  }

  /** Prazno polje (novi red) preuzima oblik svoje uloge (napisano.ts, novoPoljeNapisano). */
  const ulogaJeNapisana = (kljuc: string) => novoPoljeNapisano(vrsta, sadrzaj, kljuc, odnos(), jeZnakId);

  /** Slot u editoru: klik otvara birač. `uloga`: kojoj skupini polje pripada (ulogeNapisano). */
  function slot(id: number | null, postavi: (id: number | null) => void, o: { uzor?: number | null; nacin?: "rima" | "ne-rima"; tocno?: boolean; naTocno?: () => void; oznakaTocno?: string; uloga?: string; slovo?: string } = {}) {
    const r = R(id);
    // Nova riječ u napisanom polju ostaje napisana, u praznom polju preuzima oblik svoje uloge (novi red
    // u napisanom stupcu je napisan); znak (slovo, brojka) je uvijek znak.
    const napisanoPolje = () => (id === null ? !!o.uloga && smijeNapisano && ulogaJeNapisana(o.uloga) : jeNapisano(id));
    const uPolje = (n: number | null) => (n !== null && !jeZnakId(n) && napisanoPolje() ? uObliku(n, true) : n);
    return h("div", { class: `z-slot${o.tocno ? " tocno" : ""}` },
      h("button", { type: "button", class: "z-slot-slika", title: "Promijeni sliku",
        onclick: () => biraj(id, o.uzor ?? null, o.nacin ?? null, (n) => { postavi(uPolje(n)); oznaci(); osvjezi(); }, o.slovo) },
        r ? slika(id, "", false) : h("div", { class: "z-slika prazna" }, h("span", {}, "+"))),
      h("div", { class: "z-slot-dno" },
        h("span", { class: "z-rijec" }, r ? VELIKO(r.rijec) : "prazno"),
        r && !r.znak && (r.rima || odnos() !== "rima") ? h("span", { class: "z-rima" }, oznakaRijeci(r)) : null),
      // Slika | Riječ: označeno je ono što polje prikazuje, klik na drugo prebacuje.
      smijeNapisano && r && !r.znak ? h("div", { class: "z-napisi", role: "group", "aria-label": "Prikaži kao" },
        ...([[false, "Slika", "Prikaži sliku"], [true, "Riječ", "Prikaži napisanu riječ umjesto slike"]] as const).map(([n, t, title]) =>
          h("button", { type: "button", class: !!r.napisano === n ? "on" : "", title, "aria-pressed": String(!!r.napisano === n),
            onclick: () => { if (!!r.napisano === n) return; postavi(uObliku(id!, n)); oznaci(); osvjezi(); } }, t))) : null,
      o.naTocno ? h("button", { type: "button", class: `z-tocno${o.tocno ? " on" : ""}`, title: o.oznakaTocno, onclick: () => { o.naTocno!(); oznaci(); osvjezi(); } },
        o.tocno ? `✓ ${o.oznakaTocno}` : o.oznakaTocno) : null,
    );
  }

  const redGumbi = (niz: unknown[], i: number) => h("div", { class: "z-red-gumbi" },
    h("button", { type: "button", class: "gumb mali tihi", title: "Gore", disabled: i === 0, onclick: () => { [niz[i - 1], niz[i]] = [niz[i], niz[i - 1]]; oznaci(); osvjezi(); } }, "↑"),
    h("button", { type: "button", class: "gumb mali tihi", title: "Dolje", disabled: i === niz.length - 1, onclick: () => { [niz[i + 1], niz[i]] = [niz[i], niz[i + 1]]; oznaci(); osvjezi(); } }, "↓"),
    h("button", { type: "button", class: "gumb mali tihi opasno", title: "Makni", onclick: () => { niz.splice(i, 1); oznaci(); osvjezi(); } }, "×"));

  // ---------- Pogled: Uredi ----------

  const pozadine = p.pozadine ?? [];
  const pozadina = (id: number | null) => pozadine.find((x) => x.id === id) ?? null;

  function urediScenu(): HTMLElement {
    const s = sadrzaj as Scena;
    const odabrana = pozadina(s.pozadina_id);
    const sliciPozadine = (x: PozadinaPrikaz) => {
      const sl = x.vodoravno ?? x.uspravno;
      return h("button", { type: "button", class: `z-pozadina${x.id === s.pozadina_id ? " on" : ""}`, onclick: () => { s.pozadina_id = x.id; oznaci(); osvjezi(); } },
        sl ? h("img", { src: sl.url, alt: "", loading: "lazy" }) : h("span", { class: "z-bez" }, "bez slike"),
        h("b", {}, x.naziv),
        h("small", {}, [x.uspravno ? "uspravna" : null, x.vodoravno ? "vodoravna" : null].filter(Boolean).join(" + ") || "nema slika"));
    };
    const pomakni = (i: number, d: number) => { const g = s.gumbi; [g[i], g[i + d]] = [g[i + d], g[i]]; oznaci(); osvjezi(); };
    return h("div", { class: "z-uredi" },
      h("div", { class: "ploha z-scena-dio" },
        h("div", { class: "z-dio-glava" }, h("b", {}, "1. Situacija"),
          h("a", { class: "gumb mali tihi", href: "/admin/situacije", target: "_blank" }, "Upravljaj situacijama ↗")),
        pozadine.length
          ? h("div", { class: "z-pozadine" }, ...pozadine.map(sliciPozadine))
          : h("p", { class: "blijedo" }, "Još nema situacija. ", h("a", { href: "/admin/situacije", target: "_blank" }, "Dodaj prvu"), " pa osvježi ovu stranicu."),
        odabrana && (!odabrana.uspravno || !odabrana.vodoravno)
          ? h("p", { class: "sitno z-greska-polja" }, `„${odabrana.naziv}” nema ${odabrana.uspravno ? "vodoravnu" : "uspravnu"} sliku: na takvom ekranu se prikazuje ona koja postoji, s obrubom.`) : null),
      h("div", { class: "ploha z-scena-dio" },
        h("div", { class: "z-dio-glava" }, h("b", {}, "2. Pitanje"), h("span", { class: "sitno blijedo" }, "piše se na vrhu scene i čita naglas")),
        h("input", { type: "text", value: uputa, maxLength: 120, placeholder: "npr. Pečemo kolačiće! Što nam sve treba?", class: uputa.trim() ? "" : "neispravno",
          oninput: (e: Event) => { uputa = (e.target as HTMLInputElement).value; oznaci(); const el = e.target as HTMLInputElement; el.classList.toggle("neispravno", !uputa.trim()); osvjeziPlocu(); } }),
        !uputa.trim() ? h("p", { class: "sitno z-greska-polja" }, "Pitanje je obavezno.") : null),
      h("div", { class: "ploha z-scena-dio" },
        h("div", { class: "z-dio-glava" }, h("b", {}, `3. Slike (${s.gumbi.length}/${MAX_GUMBA})`),
          h("span", { class: "sitno blijedo" }, "označi koje pripadaju situaciji; ostale su ometači")),
        h("div", { class: "z-gumbi-scene" }, ...s.gumbi.map((g, i) => h("div", { class: `z-gumb-scene${g.tocno ? " tocno" : " ometac"}` },
          slot(g.rijec_id, (n) => (g.rijec_id = n)),
          h("div", { class: "z-prekidac" },
            h("button", { type: "button", class: `z-tocno${g.tocno ? " on" : ""}`, onclick: () => { g.tocno = true; oznaci(); osvjezi(); } }, "✓ pripada"),
            h("button", { type: "button", class: `z-tocno ometac${!g.tocno ? " on" : ""}`, onclick: () => { g.tocno = false; oznaci(); osvjezi(); } }, "✗ ometač")),
          h("div", { class: "z-red-gumbi" },
            h("button", { type: "button", class: "gumb mali tihi", title: "Lijevo", disabled: i === 0, onclick: () => pomakni(i, -1) }, "←"),
            h("button", { type: "button", class: "gumb mali tihi", title: "Desno", disabled: i === s.gumbi.length - 1, onclick: () => pomakni(i, 1) }, "→"),
            h("button", { type: "button", class: "gumb mali tihi opasno", title: "Makni", onclick: () => { s.gumbi.splice(i, 1); oznaci(); osvjezi(); } }, "×"))))),
        h("div", { class: "z-gumbi" },
          s.gumbi.length < MAX_GUMBA ? h("button", { type: "button", class: "gumb", onclick: () => { s.gumbi.push({ rijec_id: null, tocno: true }); oznaci(); osvjezi(); } }, "+ Slika koja pripada") : null,
          s.gumbi.length < MAX_GUMBA ? h("button", { type: "button", class: "gumb tihi", onclick: () => { s.gumbi.push({ rijec_id: null, tocno: false }); oznaci(); osvjezi(); } }, "+ Ometač") : null,
          h("button", { type: "button", class: "gumb tihi", onclick: () => { s.gumbi = promijesaj(s.gumbi); oznaci(); osvjezi(); } }, "Promiješaj redoslijed"))),
      h("p", { class: "sitno blijedo" }, "Pregled u kartici „Dijete rješava”, uspravno i vodoravno."));
  }

  function promijesaj<T>(a: T[]): T[] {
    const b = [...a];
    for (let i = b.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [b[i], b[j]] = [b[j], b[i]]; }
    return b;
  }

  /** Kad sadržaj reda jednoznačno kaže koja su polja točna, oznaka ih prati sama. */
  function uskladi(x: Percepcija["stavke"][0], trazi: Trazi) {
    const t = tocnaPolja(x.polja, trazi);
    const isto = (a: Polje, b: Polje) => a.rijec_id === b.rijec_id && a.izmjena === b.izmjena;
    const ostala = x.polja.filter((_, j) => !t.includes(j));
    const ok = trazi === "razlicitu"
      ? ostala.every((p) => isto(p, ostala[0])) && !isto(x.polja[t[0]], ostala[0])
      : isto(x.polja[t[0]], x.polja[t[1]]) && [x.polja[t[0]], ...ostala].every((p, a, sve) => sve.every((q, b) => a === b || !isto(p, q)));
    if (ok) x.tocno = t;
  }

  function urediPercepciju(): HTMLElement {
    const s = sadrzaj as Percepcija;
    const izmjene = Object.entries(IZMJENE) as [Izmjena, string][];
    const promijeniTrazi = (t: Trazi) => {
      if (t === s.trazi) return;
      if (uputa === UPUTE_PERCEPCIJE[s.trazi].ispis || !uputa.trim()) uputa = UPUTE_PERCEPCIJE[t].ispis;
      s.trazi = t;
      s.stavke = s.stavke.map((x) => slozRed(x.polja.find((p) => p.rijec_id !== null)?.rijec_id ?? null, x.polja.length, t));
      oznaci(); osvjezi();
    };
    const oznaka = s.trazi === "razlicitu" ? "različita" : "par";
    return h("div", { class: "z-uredi" },
      h("div", { class: "ploha z-scena-dio" },
        h("div", { class: "z-dio-glava" }, h("b", {}, "Što dijete traži")),
        h("div", { class: "z-prekidac" },
          ...([["razlicitu", "Jednu koja je drukčija"], ["par", "Dvije iste"]] as const).map(([k, t]) =>
            h("button", { type: "button", class: `z-tocno${s.trazi === k ? " on" : ""}`, onclick: () => promijeniTrazi(k) }, t))),
        h("p", { class: "sitno blijedo" }, s.trazi === "razlicitu"
          ? "Sve slike u redu su iste osim jedne. Promjena izmjene sama pomiče oznaku."
          : "Sve slike u redu su različite osim dvije. Promjena izmjene sama pomiče oznaku para."),
        h("p", { class: "sitno blijedo" }, "Simetrične slike (lopta, jabuka) zrcaljene izgledaju isto: za njih odaberi okretanje ili boju.")),
      ...s.stavke.map((x, i) => {
        const prva = x.polja.find((p) => p.rijec_id !== null)?.rijec_id ?? null;
        const promjena = () => { uskladi(x, s.trazi); oznaci(); osvjezi(); };
        return h("div", { class: "ploha z-red-uredi z-percepcija-red" },
          h("div", { class: "z-red-broj" }, String(i + 1)),
          h("div", { class: "z-percepcija-polja" }, ...x.polja.map((p, j) => {
            const tocno = x.tocno.includes(j);
            return h("div", { class: `z-slot${tocno ? " tocno" : ""}` },
              h("button", { type: "button", class: "z-slot-slika", title: "Druga slika samo u ovom polju",
                onclick: () => biraj(p.rijec_id, null, null, (n) => { p.rijec_id = n; promjena(); }) },
                p.rijec_id !== null ? slika(p.rijec_id, "", false, p.izmjena) : h("div", { class: "z-slika prazna" }, h("span", {}, "+"))),
              h("select", { class: "z-izmjena", onchange: (e: Event) => { p.izmjena = (e.target as HTMLSelectElement).value as Izmjena; promjena(); } },
                ...izmjene.map(([k, t]) => h("option", { value: k, selected: k === p.izmjena }, t))),
              h("button", { type: "button", class: `z-tocno${tocno ? " on" : ""}`, onclick: () => {
                if (s.trazi === "razlicitu") x.tocno = [j];
                else if (tocno) return;
                else x.tocno = [x.tocno[x.tocno.length - 1], j].sort((a, b) => a - b);
                oznaci(); osvjezi();
              } }, tocno ? `✓ ${oznaka}` : oznaka));
          })),
          h("div", { class: "z-red-gumbi z-percepcija-alati" },
            h("button", { type: "button", class: "gumb mali", title: "Ista slika u svim poljima reda",
              onclick: () => biraj(prva, null, null, (n) => { x.polja.forEach((p) => (p.rijec_id = n)); promjena(); }) }, "Slika reda"),
            h("button", { type: "button", class: "gumb mali tihi", title: "Nove izmjene i redoslijed", onclick: () => { s.stavke[i] = slozRed(prva, x.polja.length, s.trazi); oznaci(); osvjezi(); } }, "Nasumično"),
            h("button", { type: "button", class: "gumb mali tihi", title: "Polje manje", disabled: x.polja.length <= POLJA_MIN, onclick: () => { s.stavke[i] = slozRed(prva, x.polja.length - 1, s.trazi); oznaci(); osvjezi(); } }, "−"),
            h("button", { type: "button", class: "gumb mali tihi", title: "Polje više", disabled: x.polja.length >= POLJA_MAX, onclick: () => { s.stavke[i] = slozRed(prva, x.polja.length + 1, s.trazi); oznaci(); osvjezi(); } }, "+"),
            redGumbi(s.stavke, i)));
      }),
      h("button", { type: "button", class: "gumb", disabled: s.stavke.length >= MAX_REDOVA, title: s.stavke.length >= MAX_REDOVA ? `Najviše ${MAX_REDOVA} redova` : undefined, onclick: () => { s.stavke.push(slozRed(null, s.stavke.at(-1)?.polja.length ?? 4, s.trazi)); oznaci(); osvjezi(); } }, "+ Dodaj red"));
  }

  /** Točne slike kruga uvijek prate riječi i slovo (prvi glas je pravopisan, ne bira se rukom). */
  const uskladiKrug = (k: Krug) => { k.tocno = tocneSlike(k, (id) => R(id)?.rijec); };
  /** Riječi za slaganje kruga: sa slikom ako ih ima dovoljno (zadatak je slikovni). */
  const zaKrug = () => { const rij = zaGenerator(p.rijeci).filter((r) => jednaRijec(r.rijec)), sa = rij.filter((r) => r.slika); return sa.length >= SLIKA_MIN ? sa : rij; };
  const brojSlova = (sl: string) => zaKrug().filter((r) => prviGlas(r.rijec) === sl).length;

  function urediPrviGlas(): HTMLElement {
    const s = sadrzaj as PrviGlas;
    s.krugovi.forEach(uskladiKrug);
    const naKolu = (sl: string) => s.kolo.includes(sl);
    const slovaKrugova = ABECEDA.filter((sl) => s.krugovi.some((k) => k.slovo === sl));
    const prebaci = (sl: string) => {
      const novo = naKolu(sl) ? s.kolo.filter((x) => x !== sl) : [...s.kolo, sl];
      if (novo.length < 2) return;
      s.kolo = ABECEDA.filter((x) => novo.includes(x));
      // Krug čije slovo nije na kolu ostaje u editoru, ali ga igra i pregled preskaču.
     
      oznaci(); osvjezi();
    };
    const nasumicnoSlovo = () => {
      const moguca = s.kolo.filter((sl) => brojSlova(sl) >= 3);
      const iz = moguca.length ? moguca : s.kolo;
      return iz[Math.floor(Math.random() * iz.length)];
    };
    return h("div", { class: "z-uredi" },
      h("div", { class: "ploha z-scena-dio" },
        h("div", { class: "z-dio-glava" }, h("b", {}, `Slova na kolu (${s.kolo.length}/${ABECEDA.length})`),
          s.kolo.length < ABECEDA.length ? h("button", { type: "button", class: "gumb mali tihi", onclick: () => { s.kolo = [...ABECEDA]; oznaci(); osvjezi(); } }, "Sva slova") : null,
          // Kolo samo sa slovima na koja staje (barem 2, inače se ne bi imalo što vrtjeti).
          slovaKrugova.length >= 2 && slovaKrugova.join() !== s.kolo.join()
            ? h("button", { type: "button", class: "gumb mali tihi", title: "Na kolu ostaju samo slova odabrana u krugovima", onclick: () => { s.kolo = [...slovaKrugova]; oznaci(); osvjezi(); } }, "Samo slova krugova") : null),
        h("div", { class: "z-kolo-slova" }, ...ABECEDA.map((sl) => h("button", { type: "button", class: `z-cip${naKolu(sl) ? " on" : ""}`, title: `${brojSlova(sl)} riječi u katalogu`, onclick: () => prebaci(sl) }, sl))),
        h("div", { class: "z-dio-glava" }, h("b", {}, "Boje kola")),
        h("div", { class: "z-kolo-boje" }, ...(Object.entries(BOJE_KOLA) as [keyof typeof BOJE_KOLA, (typeof BOJE_KOLA)[keyof typeof BOJE_KOLA]][]).map(([kod, b]) =>
          h("button", { type: "button", class: `z-cip${(s.boje ?? "sareno") === kod ? " on" : ""}`, onclick: () => { s.boje = kod; oznaci(); osvjezi(); } },
            h("span", { class: "z-kolo-uzorak", style: `background:conic-gradient(${b.polja.flatMap((c, i, a) => [`${c} ${(i / a.length) * 100}%`, `${c} ${((i + 1) / a.length) * 100}%`]).join(",")})` }), b.naziv))),
        h("p", { class: "sitno blijedo" }, "Dodirom na slovo ono se makne s kola ili vrati na njega. Kolo izgleda nasumično, a stane na slovo kruga. Slike koje počinju tim glasom označe se same (LJ, NJ i DŽ su jedan glas: LJULJAČKA ne počinje glasom L).")),
      ...s.krugovi.map((k, i) => {
        const tocnih = k.tocno.length;
        const promijeni = (n: number) => { s.krugovi[i] = slozKrug(k.slovo, zaKrug(), n); oznaci(); osvjezi(); };
        return h("div", { class: "ploha z-krug" },
          h("div", { class: "z-krug-glava" },
            h("div", { class: "z-red-broj" }, String(i + 1)),
            h("label", { class: "z-krug-slovo" }, "Kolo stane na ",
              h("select", { class: k.slovo && naKolu(k.slovo) ? "" : "neispravno", onchange: (e: Event) => { k.slovo = (e.target as HTMLSelectElement).value || null; uskladiKrug(k); oznaci(); osvjezi(); } },
                h("option", { value: "" }, "—"),
                // Slovo maknuto s kola ostaje vidljivo, da se zna zašto igra preskače krug.
                k.slovo && !naKolu(k.slovo) ? h("option", { value: k.slovo, selected: true }, `${k.slovo} (nije na kolu)`) : null,
                ...s.kolo.map((sl) => h("option", { value: sl, selected: sl === k.slovo }, sl)))),
            k.slovo && !naKolu(k.slovo) ? h("span", { class: "sitno", style: "color:var(--greska)" }, "Slovo nije na kolu: igra preskače ovaj krug.") : null,
            k.slovo ? h("span", { class: "sitno blijedo" }, `${tocnih} od ${k.slike.filter((x) => x !== null).length} slika počinje glasom ${k.slovo}`) : null,
            h("div", { class: "z-red-gumbi z-percepcija-alati" },
              h("button", { type: "button", class: "gumb mali", disabled: !k.slovo, title: "Nove slike iz kataloga za ovo slovo", onclick: () => promijeni(k.slike.length) }, "Složi slike"),
              h("button", { type: "button", class: "gumb mali tihi", title: "Drugo slovo i nove slike", onclick: () => { s.krugovi[i] = slozKrug(nasumicnoSlovo(), zaKrug(), k.slike.length); oznaci(); osvjezi(); } }, "Nasumično slovo"),
              h("button", { type: "button", class: "gumb mali tihi", title: "Slika manje", disabled: k.slike.length <= SLIKA_MIN, onclick: () => { k.slike.pop(); uskladiKrug(k); oznaci(); osvjezi(); } }, "−"),
              h("button", { type: "button", class: "gumb mali tihi", title: "Slika više", disabled: k.slike.length >= SLIKA_MAX, onclick: () => { k.slike.push(null); oznaci(); osvjezi(); } }, "+"),
              redGumbi(s.krugovi, i))),
          h("div", { class: "z-krug-slike" }, ...k.slike.map((id, j) => slot(id, (n) => { k.slike[j] = n; uskladiKrug(k); }, { tocno: k.tocno.includes(j) }))),
          h("div", { class: "z-gumbi" },
            h("button", { type: "button", class: "gumb mali tihi", onclick: () => { k.slike = promijesaj(k.slike); uskladiKrug(k); oznaci(); osvjezi(); } }, "Promiješaj redoslijed")));
      }),
      h("button", { type: "button", class: "gumb", disabled: s.krugovi.length >= MAX_REDOVA, onclick: () => { s.krugovi.push(slozKrug(nasumicnoSlovo(), zaKrug())); oznaci(); osvjezi(); } }, "+ Dodaj krug"));
  }

  /** Krugovi slogova (prazni ili obojeni do `obojeno`). */
  // Do 4 kruga u jednom redu, više u dva ujednačena reda (7 → 4 + 3), kao u PDF-u.
  const kruzici = (n: number, obojeno = 0, kl = "z-slog-krugovi") => h("div", { class: kl, style: `--k:${n <= 4 ? n : Math.ceil(n / 2)};grid-template-columns:repeat(var(--k),auto)` }, ...Array.from({ length: n }, (_, i) => h("i", { class: i < obojeno ? "on" : "" })));
  const oznakaDuljine = (slogova: number) => { const k = jeDuga(slogova) ? "duga" : "kratka"; return h("span", { class: "z-duljina", style: `--b:${BOJE_DULJINE[k].boja}` }, BOJE_DULJINE[k].naziv); };

  function urediSlogove(): HTMLElement {
    const s = sadrzaj as Slogovi;
    const promijeniNacin = (n: NacinSlogova) => {
      if (n === s.nacin) return;
      if (uputa === UPUTE_SLOGOVA[s.nacin].ispis || !uputa.trim()) uputa = UPUTE_SLOGOVA[n].ispis;
      // Prelazak na glasove ili sa njih mijenja što se broji: brojevi se računaju iznova iz riječi.
      if ((n === "glasovi") !== (s.nacin === "glasovi")) for (const x of s.slike) { const r = R(x.rijec_id); if (r) x.slogova = izbroji(n, r.rijec); }
      s.nacin = n;
      if (n !== "duljina") dosegniKrugove();
      oznaci(); osvjezi();
    };
    /** Krugova nikad manje nego što treba najduža riječ (da dijete može obojiti sve). */
    const dosegniKrugove = () => { s.krugova = Math.max(s.krugova, krugovaZa(s.slike, KRUGOVA_MIN)); };
    return h("div", { class: "z-uredi" },
      h("div", { class: "ploha z-scena-dio" },
        h("div", { class: "z-dio-glava" }, h("b", {}, "Što dijete radi")),
        h("div", { class: "z-prekidac" },
          ...([["duljina", "Dugačke i kratke riječi"], ["analiza", "Slogovi u riječi (krugovi)"], ["glasovi", "Glasovi u riječi (krugovi)"]] as const).map(([k, t]) =>
            h("button", { type: "button", class: `z-tocno${s.nacin === k ? " on" : ""}`, onclick: () => promijeniNacin(k) }, t))),
        s.nacin === "duljina"
          ? h("p", { class: "sitno blijedo" }, `Dugačka riječ ima ${DUGA_OD} ili više slogova (${BOJE_DULJINE.duga.bojom} bojom), kratka 1 ili 2 (${BOJE_DULJINE.kratka.bojom}). Broj slogova se računa iz riječi; ispravi ga s − i + ako pravilo griješi.`)
          : h("div", { class: "z-krug-glava" },
            h("span", {}, `Krugova ispod slike: ${s.krugova}`),
            h("button", { type: "button", class: "gumb mali tihi", disabled: s.krugova <= KRUGOVA_MIN, onclick: () => { s.krugova--; oznaci(); osvjezi(); } }, "−"),
            h("button", { type: "button", class: "gumb mali tihi", disabled: s.krugova >= KRUGOVA_MAX, onclick: () => { s.krugova++; oznaci(); osvjezi(); } }, "+"),
            h("button", { type: "button", class: "gumb mali tihi", title: "Koliko treba najduža riječ", onclick: () => { s.krugova = krugovaZa(s.slike, KRUGOVA_MIN); oznaci(); osvjezi(); } }, "Prema riječima"),
            h("span", { class: "sitno blijedo" }, "Isti broj krugova ispod svake slike, da broj krugova ne oda odgovor. Raste sam kad dodaš dužu riječ."))),
      h("div", { class: "ploha z-slogovi-slike" }, ...s.slike.map((x, i) => h("div", { class: "z-slog-slot" },
        slot(x.rijec_id, (n) => { x.rijec_id = n; const r = R(n); x.slogova = r ? izbroji(s.nacin, r.rijec) : 1; dosegniKrugove(); }),
        h("div", { class: "z-slog-broj" },
          h("button", { type: "button", class: "gumb mali tihi", title: "Jedan manje", disabled: x.slogova <= 1, onclick: () => { x.slogova--; oznaci(); osvjezi(); } }, "−"),
          h("span", {}, jedinica(s.nacin, x.slogova)),
          h("button", { type: "button", class: "gumb mali tihi", title: "Jedan više", disabled: x.slogova >= SLOGOVA_MAX, onclick: () => { x.slogova++; dosegniKrugove(); oznaci(); osvjezi(); } }, "+")),
        s.nacin === "duljina" ? oznakaDuljine(x.slogova) : kruzici(s.krugova, x.slogova),
        h("div", { class: "z-red-gumbi" },
          h("button", { type: "button", class: "gumb mali tihi", title: "Ranije", disabled: i === 0, onclick: () => { [s.slike[i - 1], s.slike[i]] = [s.slike[i], s.slike[i - 1]]; oznaci(); osvjezi(); } }, "←"),
          h("button", { type: "button", class: "gumb mali tihi", title: "Kasnije", disabled: i === s.slike.length - 1, onclick: () => { [s.slike[i + 1], s.slike[i]] = [s.slike[i], s.slike[i + 1]]; oznaci(); osvjezi(); } }, "→"),
          h("button", { type: "button", class: "gumb mali tihi opasno", title: "Makni", onclick: () => { s.slike.splice(i, 1); oznaci(); osvjezi(); } }, "×"))))),
      h("div", { class: "z-gumbi" },
        h("button", { type: "button", class: "gumb", disabled: s.slike.length >= SLOGOVI_SLIKA_MAX, onclick: () => { s.slike.push({ rijec_id: null, slogova: 1 }); oznaci(); osvjezi(); } }, "+ Dodaj sliku"),
        h("button", { type: "button", class: "gumb mali tihi", onclick: () => { s.slike = promijesaj(s.slike); oznaci(); osvjezi(); } }, "Promiješaj redoslijed")));
  }

  /** Spremnik (vreća, košara, kutija) s oznakom kao element. */
  const spremnik = (tema: TemaRazvrstavanja, oznaka: string | null, kl = "z-spremnik") => { const d = h("div", { class: kl }); d.innerHTML = spremnikSvg(tema, oznaka); return d; };

  function urediRazvrstavanje(): HTMLElement {
    const s = sadrzaj as Razvrstavanje;
    const P = PRAVILA_RAZVRSTAVANJA[s.pravilo];
    /** Kategorija riječi po pravilu, ako je među kategorijama zadatka. */
    const poPravilu = (id: number | null) => { const r = R(id); const k = r ? kategorijaRijeci(s.pravilo, r.rijec) : null; const i = k === null ? -1 : s.kategorije.indexOf(k); return i < 0 ? null : i; };
    const rasporedi = () => { for (const x of s.slike) { const i = poPravilu(x.rijec_id); if (i !== null) x.kategorija = i; } };
    const promijeniUputu = (prije: Pick<Razvrstavanje, "pravilo" | "tema">) => { if (uputa === uputeRazvrstavanja(prije).ispis || !uputa.trim()) uputa = uputeRazvrstavanja(s).ispis; };
    const promijeniPravilo = (n: PraviloRazvrstavanja) => {
      if (n === s.pravilo) return;
      // Pravilo mijenja i oznake i slike: nove se slažu iz kataloga (kao promjena odnosa).
      const imaSlika = rijeciU(vrsta, s).length > 0;
      if (imaSlika && !confirm(`Složiti nove slike i oznake po pravilu „${PRAVILA_RAZVRSTAVANJA[n].naziv}”? Sadašnje slike se zamjenjuju.`)) return;
      const prije = { pravilo: s.pravilo, tema: s.tema };
      const novo = slozRazvrstavanje(n, zaGenerator(p.rijeci), Math.max(BROJ_STAVKI.razvrstavanje!.min, s.slike.length), { kategorija: s.kategorije.length });
      sadrzaj = { ...novo, tema: s.tema, ...(s.po_glasovima ? { po_glasovima: s.po_glasovima } : {}) };
      promijeniUputu(prije);
      oznaci(); osvjezi();
    };
    const promijeniTemu = (t: TemaRazvrstavanja) => { const prije = { pravilo: s.pravilo, tema: s.tema }; s.tema = t; promijeniUputu(prije); oznaci(); osvjezi(); };
    /**
     * Nova oznaka spremnika: slike tog spremnika se zamijene riječima s novom oznakom (sa slikom ako ih ima
     * dovoljno), isti broj; ostale slike ostaju. Prazan (tek dodan) spremnik dobije nove slike. Kad katalog nema dovoljno riječi, višak mjesta ostane prazan.
     */
    const postaviOznaku = (i: number, k: string | null) => {
      const stara = s.kategorije[i];
      s.kategorije[i] = k;
      if (k !== null && k !== stara) {
        const zauzete = new Set(s.slike.filter((x) => x.kategorija !== i).map((x) => x.rijec_id));
        const sve = zaGenerator(p.rijeci).filter((r) => kategorijaRijeci(s.pravilo, r.rijec) === k && !zauzete.has(r.id));
        let mjesta = s.slike.filter((x) => x.kategorija === i);
        if (!mjesta.length) {
          // Nova (prazna) vreća dobije koliko u prosjeku imaju ostale; do 12 ukupno, pa se po potrebi
          // smanje najpune vreće (8 + 4 + 4 → 4 + 4 + 4).
          const ostale = s.kategorije.length - 1 || 1;
          let n = Math.max(1, Math.round(s.slike.length / ostale));
          if (s.slike.length + n > RAZVRSTAVANJE_SLIKA_MAX) {
            n = Math.floor(RAZVRSTAVANJE_SLIKA_MAX / s.kategorije.length);
            while (s.slike.length + n > RAZVRSTAVANJE_SLIKA_MAX) {
              const broj = s.kategorije.map((_, j) => (j === i ? -1 : s.slike.filter((x) => x.kategorija === j).length));
              const naj = broj.indexOf(Math.max(...broj));
              s.slike.splice(s.slike.map((x) => x.kategorija).lastIndexOf(naj), 1);
            }
          }
          // Nove slike na nasumična mjesta među postojećima.
          mjesta = Array.from({ length: n }, () => ({ rijec_id: null, kategorija: i }));
          for (const x of mjesta) s.slike.splice(Math.floor(Math.random() * (s.slike.length + 1)), 0, x);
        }
        const sa = sve.filter((r) => r.slika);
        const nove = promijesaj(sa.length >= mjesta.length ? sa : sve);
        mjesta.forEach((x, j) => { x.rijec_id = nove[j]?.id ?? null; });
      }
      rasporedi(); oznaci(); osvjezi();
    };
    const brojRijeci = (k: string) => zaGenerator(p.rijeci).filter((r) => r.slika && kategorijaRijeci(s.pravilo, r.rijec) === k).length;
    const oznakaKat = (i: number) => {
      const k = s.kategorije[i];
      if (P.broj) {
        const n = Number(k ?? 0);
        return h("div", { class: "z-slog-broj" },
          h("button", { type: "button", class: "gumb mali tihi", title: "Jedan manje", disabled: n <= 1, onclick: () => postaviOznaku(i, String(Math.max(1, n - 1))) }, "−"),
          h("span", {}, k === null ? "—" : jedinica(s.pravilo === "glasovi" ? "glasovi" : "analiza", n)),
          h("button", { type: "button", class: "gumb mali tihi", title: "Jedan više", disabled: n >= RAZVRSTAVANJE_BROJ_MAX, onclick: () => postaviOznaku(i, String(Math.min(RAZVRSTAVANJE_BROJ_MAX, n + 1))) }, "+"));
      }
      return h("label", { class: "z-krug-slovo" }, "Glas ",
        h("select", { class: k ? "" : "neispravno", onchange: (e: Event) => postaviOznaku(i, (e.target as HTMLSelectElement).value || null) },
          h("option", { value: "" }, "—"),
          ...ABECEDA.map((sl) => h("option", { value: sl, selected: sl === k, disabled: sl !== k && s.kategorije.includes(sl) }, `${sl} (${brojRijeci(sl)})`))));
    };
    return h("div", { class: "z-uredi" },
      h("div", { class: "ploha z-scena-dio" },
        h("div", { class: "z-dio-glava" }, h("b", {}, "Po čemu dijete razvrstava")),
        h("div", { class: "z-prekidac" },
          ...(Object.keys(PRAVILA_RAZVRSTAVANJA) as PraviloRazvrstavanja[]).map((k) =>
            h("button", { type: "button", class: `z-tocno${s.pravilo === k ? " on" : ""}`, onclick: () => promijeniPravilo(k) }, PRAVILA_RAZVRSTAVANJA[k].naziv))),
        h("p", { class: "sitno blijedo" }, "Drugo pravilo odmah složi nove oznake i slike. LJ, NJ i DŽ su jedan glas (LJUTO ima 4 glasa)."),
        h("div", { class: "z-dio-glava" }, h("b", {}, "Izgled")),
        h("div", { class: "z-prekidac" },
          ...(Object.keys(TEME_RAZVRSTAVANJA) as TemaRazvrstavanja[]).map((t) =>
            h("button", { type: "button", class: `z-tocno${s.tema === t ? " on" : ""}`, onclick: () => promijeniTemu(t) }, TEME_RAZVRSTAVANJA[t].naziv)))),
      h("div", { class: "ploha z-razvrstaj-kategorije" },
        ...s.kategorije.map((k, i) => h("div", { class: "z-kategorija" },
          spremnik(s.tema, k),
          oznakaKat(i),
          h("span", { class: "sitno blijedo" }, `${s.slike.filter((x) => x.rijec_id !== null && x.kategorija === i).length} slika`),
          s.kategorije.length > KATEGORIJA_MIN ? h("button", { type: "button", class: "gumb mali tihi opasno", title: "Makni kategoriju", onclick: () => {
            s.kategorije.splice(i, 1);
            for (const x of s.slike) x.kategorija = x.kategorija === i ? 0 : x.kategorija > i ? x.kategorija - 1 : x.kategorija;
            rasporedi(); oznaci(); osvjezi();
          } }, "×") : null)),
        s.kategorije.length < KATEGORIJA_MAX ? h("button", { type: "button", class: "gumb", onclick: () => { s.kategorije.push(null); oznaci(); osvjezi(); } }, `+ ${TEME_RAZVRSTAVANJA[s.tema].naziv.slice(0, -1)}a`) : null),
      h("div", { class: "ploha z-slogovi-slike" }, ...s.slike.map((x, i) => h("div", { class: "z-slog-slot" },
        slot(x.rijec_id, (n) => { x.rijec_id = n; const k = poPravilu(n); if (k !== null) x.kategorija = k; }),
        // Kategorija slike: sama iz pravila, ručno se može prepisati.
        h("div", { class: "z-prekidac z-kat-slike" }, ...s.kategorije.map((k, j) =>
          h("button", { type: "button", class: `z-tocno${x.kategorija === j ? " on" : ""}`, title: `U ${k ?? j + 1}`, onclick: () => { x.kategorija = j; oznaci(); osvjezi(); } }, k ?? "?"))),
        h("div", { class: "z-red-gumbi" },
          h("button", { type: "button", class: "gumb mali tihi", title: "Ranije", disabled: i === 0, onclick: () => { [s.slike[i - 1], s.slike[i]] = [s.slike[i], s.slike[i - 1]]; oznaci(); osvjezi(); } }, "←"),
          h("button", { type: "button", class: "gumb mali tihi", title: "Kasnije", disabled: i === s.slike.length - 1, onclick: () => { [s.slike[i + 1], s.slike[i]] = [s.slike[i], s.slike[i + 1]]; oznaci(); osvjezi(); } }, "→"),
          h("button", { type: "button", class: "gumb mali tihi opasno", title: "Makni", onclick: () => { s.slike.splice(i, 1); oznaci(); osvjezi(); } }, "×"))))),
      h("div", { class: "z-gumbi" },
        h("button", { type: "button", class: "gumb", disabled: s.slike.length >= RAZVRSTAVANJE_SLIKA_MAX, onclick: () => { s.slike.push({ rijec_id: null, kategorija: 0 }); oznaci(); osvjezi(); } }, "+ Dodaj sliku"),
        h("button", { type: "button", class: "gumb mali tihi", title: "Svaku sliku stavi u kategoriju po pravilu", onclick: () => { rasporedi(); oznaci(); osvjezi(); } }, "Rasporedi po pravilu"),
        h("button", { type: "button", class: "gumb mali tihi", onclick: () => { s.slike = promijesaj(s.slike); oznaci(); osvjezi(); } }, "Promiješaj redoslijed")));
  }

  /** Razbacana slova kao u igri i na papiru (isti `razbaci`), traženo slovo istaknuto. */
  function poljeSlova(st: KojeSlovo["stavke"][0], i: number, velika: KojeSlovo["slova"], kl = "z-slova-polje", istakni = true): HTMLElement {
    const { mjesta, stupaca, redova } = razbaci(st.ponudeno.length, `${i}|${st.ponudeno.join(",")}`, 1.6);
    return h("div", { class: kl, style: `--cel:${Math.min(100 / stupaca, (100 / redova) / 1.6)}` },
      ...st.ponudeno.map((sl, j) => h("span", { class: `z-razbacano${istakni && sl === st.glas ? " on" : ""}`, style: `left:${mjesta[j].x * 100}%;top:${mjesta[j].y * 100}%;--kut:${mjesta[j].kut}deg` }, prikazSlova(sl, velika))));
  }

  function urediKojeSlovo(): HTMLElement {
    const s = sadrzaj as KojeSlovo;
    // Po glasovima: ostali odabrani glasovi ostaju ometači i kod „Nova slova”.
    const ometaci = s.po_glasovima?.oznake.filter((o) => ABECEDA.includes(o)) ?? [];
    const novaSlova = (st: KojeSlovo["stavke"][0]) => { if (st.glas) st.ponudeno = slozPonudeno(st.glas, s.grafema, Math.random, ometaci); };
    const glasStavke = (st: KojeSlovo["stavke"][0], g: string | null) => {
      st.glas = g;
      // Novi glas: ako ga nema među slovima, složi nova (slična prva); inače slova ostaju.
      if (g && !st.ponudeno.includes(g)) novaSlova(st);
    };
    return h("div", { class: "z-uredi" },
      h("div", { class: "ploha z-scena-dio" },
        h("div", { class: "z-dio-glava" }, h("b", {}, "Slova")),
        h("div", { class: "z-prekidac" },
          ...(["velika", "mala"] as const).map((v) => h("button", { type: "button", class: `z-tocno${s.slova === v ? " on" : ""}`, onclick: () => { s.slova = v; oznaci(); osvjezi(); } }, v === "velika" ? "Velika (S, DŽ)" : "Mala (s, dž)"))),
        h("div", { class: "z-dio-glava" }, h("b", {}, "Koliko slova u svakom zadatku")),
        h("div", { class: "z-slog-broj" },
          h("button", { type: "button", class: "gumb mali tihi", disabled: s.grafema <= GRAFEMA_MIN, onclick: () => { s.grafema--; s.stavke.forEach(novaSlova); oznaci(); osvjezi(); } }, "−"),
          h("span", {}, `${s.grafema} slova`),
          h("button", { type: "button", class: "gumb mali tihi", disabled: s.grafema >= GRAFEMA_MAX, onclick: () => { s.grafema++; s.stavke.forEach(novaSlova); oznaci(); osvjezi(); } }, "+")),
        h("p", { class: "sitno blijedo" }, "Dijete u igri pritisne zvučnik i čuje snimku glasa (Izgovor → Snimke glasova, ★ primarna); ▶ ovdje pušta istu. Na papiru glas izgovori logoped; ključ je sitno na dnu stranice.")),
      ...s.stavke.map((st, i) => h("div", { class: "ploha z-koje-slovo" },
        h("div", { class: "z-ks-glava" }, h("span", { class: "z-red-broj" }, String(i + 1)),
          h("label", { class: "z-krug-slovo" }, "Glas ",
            h("select", { class: st.glas ? "" : "neispravno", onchange: (e: Event) => { glasStavke(st, (e.target as HTMLSelectElement).value || null); oznaci(); osvjezi(); } },
              h("option", { value: "" }, "—"), ...ABECEDA.map((sl) => h("option", { value: sl, selected: sl === st.glas }, sl)))),
          cujGlas(st.glas),
          h("button", { type: "button", class: "gumb mali tihi", disabled: !st.glas, title: "Druga slova oko glasa", onclick: () => { novaSlova(st); oznaci(); osvjezi(); } }, "Nova slova"),
          redGumbi(s.stavke, i)),
        poljeSlova(st, i, s.slova),
        h("div", { class: "z-slova-cipovi" },
          ...st.ponudeno.map((sl, j) => h("span", { class: `z-cip${sl === st.glas ? " on" : ""}` }, prikazSlova(sl, s.slova),
            sl === st.glas ? null : h("button", { type: "button", title: `Makni ${sl}`, onclick: () => { st.ponudeno.splice(j, 1); oznaci(); osvjezi(); } }, "×"))),
          st.ponudeno.length < GRAFEMA_MAX ? h("select", { class: "z-dodaj-slovo", title: "Dodaj slovo", onchange: (e: Event) => { const v = (e.target as HTMLSelectElement).value; if (v) { st.ponudeno.splice(Math.floor(Math.random() * (st.ponudeno.length + 1)), 0, v); oznaci(); osvjezi(); } } },
            h("option", { value: "" }, "+ slovo"), ...ABECEDA.filter((x) => !st.ponudeno.includes(x)).map((x) => h("option", { value: x }, x))) : null))),
      h("div", { class: "z-gumbi" },
        h("button", { type: "button", class: "gumb", disabled: s.stavke.length >= KOJE_SLOVO_MAX, onclick: () => { s.stavke.push({ glas: null, ponudeno: [] }); oznaci(); osvjezi(); } }, "+ Dodaj zadatak")));
  }

  function urediPoziciju(): HTMLElement {
    const s = sadrzaj as PozicijaGlasa;
    // Više glasova (2. 12. 2026.): svaka slika ima svoj glas (slovo iznad slike); inače jedan glas za sve.
    const vise = s.slike.some((x) => x.glas);
    const poRijeci = (x: { glas?: string }, id: number | null) => { const r = R(id), g = glasSlike(s, x as PozicijaGlasa["slike"][0]); return r && g ? pozicijaGlasa(g, r.rijec) : null; };
    const rasporedi = () => { for (const x of s.slike) { const q = poRijeci(x, x.rijec_id); if (q !== null) x.pozicija = q; } };
    const brojRijeci = (g: string) => zaGenerator(p.rijeci).filter((r) => r.slika && pozicijaGlasa(g, r.rijec) !== null).length;
    const novaUputa = () => { if (jeUputaPozicije(uputa)) uputa = uputaPozicije(glasoviPozicije(s)); };
    const promijeniGlas = (g: string | null) => {
      if (g === s.glas) return;
      if (g && rijeciU(vrsta, s).length && confirm(`Složiti nove slike s glasom ${g}? Sadašnje slike se zamjenjuju.`)) {
        const novo = slozPozicije(g, zaGenerator(p.rijeci), Math.max(BROJ_STAVKI.pozicija_glasa!.min, s.slike.length));
        s.slike = novo.slike;
      }
      s.glas = g;
      novaUputa(); rasporedi(); oznaci(); osvjezi();
    };
    const prebaciVise = () => {
      if (vise) { for (const x of s.slike) delete x.glas; }
      else for (const x of s.slike) x.glas = s.glas ?? undefined;
      if (!vise) for (const x of s.slike) if (!x.glas) delete x.glas;
      novaUputa(); oznaci(); osvjezi();
    };
    const izbornikGlasa = (trenutni: string | null, na: (g: string | null) => void, brojevi = true) =>
      h("select", { class: trenutni ? "" : "neispravno", onchange: (e: Event) => na((e.target as HTMLSelectElement).value || null) },
        h("option", { value: "" }, "—"), ...ABECEDA.map((sl) => h("option", { value: sl, selected: sl === trenutni }, brojevi ? `${sl} (${brojRijeci(sl)})` : sl)));
    return h("div", { class: "z-uredi" },
      h("div", { class: "ploha z-scena-dio" },
        h("div", { class: "z-dio-glava" }, h("b", {}, "Glas")),
        vise ? null : h("label", { class: "z-krug-slovo" }, "Gdje je glas ", izbornikGlasa(s.glas, promijeniGlas), " ", cujGlas(s.glas)),
        h("label", { class: "z-kvacica" }, h("input", { type: "checkbox", checked: vise, onchange: prebaciVise }),
          " Različiti glasovi: svaka slika ima svoj glas (slovo iznad slike)"),
        h("p", { class: "sitno blijedo" }, vise
          ? "Glas biraš ispod svake slike. „Složi automatski” slaže nove slike s istim glasovima."
          : "Glas je napisan jednom, veliko, prije slika. U zagradi je broj riječi sa slikom koje imaju glas točno jednom. Riječ s glasom dvaput (LULA za L) nije jednoznačna. Igra pusti uputu, snimku glasa i riječ.")),
      h("div", { class: "ploha z-slogovi-slike" }, ...s.slike.map((x, i) => h("div", { class: "z-slog-slot" },
        // Slovo iznad slike kao na papiru: veliko, ▶ uz njega pusti snimku glasa.
        vise ? h("div", { class: "z-pozicija-glas" }, izbornikGlasa(x.glas ?? null, (g) => {
          if (g) x.glas = g; else delete x.glas;
          const q = poRijeci(x, x.rijec_id); if (q !== null) x.pozicija = q;
          novaUputa(); oznaci(); osvjezi();
        }, false), cujGlas(x.glas ?? null, true)) : null,
        slot(x.rijec_id, (n) => { x.rijec_id = n; const q = poRijeci(x, n); if (q !== null) x.pozicija = q; }),
        // Pozicija: sama iz riječi, ručno se može prepisati.
        h("div", { class: "z-pozicija-krugovi" }, ...([0, 1, 2] as Pozicija[]).map((q) =>
          h("button", { type: "button", class: x.pozicija === q ? "on" : "", title: POZICIJE[q].naziv, "aria-label": POZICIJE[q].naziv, onclick: () => { x.pozicija = q; oznaci(); osvjezi(); } }))),
        h("span", { class: "sitno blijedo" }, POZICIJE[x.pozicija].naziv),
        h("div", { class: "z-red-gumbi" },
          h("button", { type: "button", class: "gumb mali tihi", title: "Ranije", disabled: i === 0, onclick: () => { [s.slike[i - 1], s.slike[i]] = [s.slike[i], s.slike[i - 1]]; oznaci(); osvjezi(); } }, "←"),
          h("button", { type: "button", class: "gumb mali tihi", title: "Kasnije", disabled: i === s.slike.length - 1, onclick: () => { [s.slike[i + 1], s.slike[i]] = [s.slike[i], s.slike[i + 1]]; oznaci(); osvjezi(); } }, "→"),
          h("button", { type: "button", class: "gumb mali tihi opasno", title: "Makni", onclick: () => { s.slike.splice(i, 1); oznaci(); osvjezi(); } }, "×"))))),
      h("div", { class: "z-gumbi" },
        h("button", { type: "button", class: "gumb", disabled: s.slike.length >= POZICIJA_SLIKA_MAX, onclick: () => { s.slike.push({ rijec_id: null, pozicija: 0, ...(vise ? { glas: s.slike.at(-1)?.glas ?? s.glas ?? undefined } : {}) }); oznaci(); osvjezi(); } }, "+ Dodaj sliku"),
        h("button", { type: "button", class: "gumb mali tihi", title: "Svakoj slici postavi krug po riječi", onclick: () => { rasporedi(); oznaci(); osvjezi(); } }, "Krugovi po riječima"),
        h("button", { type: "button", class: "gumb mali tihi", onclick: () => { s.slike = promijesaj(s.slike); oznaci(); osvjezi(); } }, "Promiješaj redoslijed")));
  }

  /** Što povezuje slike: promjena odnosa zadržava slike (upozorenja pokažu što ne odgovara) i zadanu uputu mijenja novom. */
  /** „Složi automatski”: novi sadržaj iz kataloga sa `stavki` redova, po odnosu i napisanim stupcima sadašnjeg. */
  function slozIznova(stavki: number) {
    const prije = sadrzaj;
    const napisane = ulogeNapisano(vrsta, prije).filter((u) => ulogaNapisana(u, jeZnakId)).map((u) => u.kljuc);
    const pg = poGlasovima();
    // Slovarica: ista slova, za svako nova nasumična slika s tim glasom.
    const slovarica = vrsta === "listic" && (prije as Listic).slovarica;
    if (slovarica) {
      const slova = (prije as Listic).kartice.flatMap((k) => (k.slovo ? [k.slovo] : []));
      // Izgled (oblik i boja slova, riječi, naslov) ostaje.
      const { kartice: _, slovarica: __, raspored: ___, ...izgled } = prije as Listic;
      sadrzaj = { ...slozSlovaricu(zaGenerator(p.rijeci), Math.random, slova.length ? slova : ABECEDA), ...izgled };
    } else if (vrsta === "slogovi") sadrzaj = slozSlogove((prije as Slogovi).nacin, zaGenerator(p.rijeci), stavki, (prije as Slogovi).krugova);
    else if (vrsta === "koje_slovo") {
      // Isti broj slova i velika/mala; glasovi nasumični, a po glasovima zadatka odabrani (jedni drugima ometači).
      const k = prije as KojeSlovo;
      const slova = k.po_glasovima?.oznake.filter((o) => ABECEDA.includes(o));
      sadrzaj = { ...slozKojeSlovo(stavki, slova?.length ? slova : undefined, Math.random, k.grafema), slova: k.slova, ...(k.po_glasovima ? { po_glasovima: k.po_glasovima } : {}) };
    } else if (vrsta === "pozicija_glasa") {
      // Isti glas (bez glasa: generator ga bira), nove slike.
      const q = prije as PozicijaGlasa;
      // Više glasova: isti glasovi, nove slike.
      sadrzaj = { ...slozPozicije(glasoviPozicije(q).length > 1 ? glasoviPozicije(q) : q.glas, zaGenerator(p.rijeci), stavki), ...(q.po_glasovima ? { po_glasovima: q.po_glasovima } : {}) };
      if (jeUputaPozicije(uputa)) uputa = uputaPozicije(glasoviPozicije(sadrzaj as PozicijaGlasa));
    } else if (vrsta === "razvrstavanje") {
      // Isto pravilo, izgled i broj kategorija; oznake iz kataloga (po glasovima: odabrana slova).
      const r = prije as Razvrstavanje;
      const slova = r.po_glasovima?.oznake.filter((o) => ABECEDA.includes(o));
      sadrzaj = { ...slozRazvrstavanje(r.pravilo, zaGenerator(p.rijeci), stavki, { kategorija: r.kategorije.length, slova: slova?.length ? slova : undefined }), tema: r.tema, ...(r.po_glasovima ? { po_glasovima: r.po_glasovima } : {}) };
    } else if (pg) {
      // Po glasovima zadatka: bez isključenih glasova, red po red redom po odabranim glasovima.
      const ciljevi = ciljeviGlasova(pg).map((c) => (r: RijecZadatka) => c(sGlasovima(r)));
      const izvor = zaGenerator(p.rijeci).filter((r) => odgovara(sGlasovima(r), { glasovi: [], pozicija: "", bez: pg.bez }) && uBrojuGlasova(r.rijec, pg.glasova ?? []) && uBrojuSlogova(r.rijec, pg.slogova ?? []));
      sadrzaj = slozi(vrsta, izvor, { ...postavke, stavki, nacin: odnosOd(prije), ciljevi: ciljevi.length ? ciljevi : undefined, znakovi: p.rijeci.filter((r) => r.znak) });
      (sadrzaj as Odabir).po_glasovima = pg;
    } else sadrzaj = slozi(vrsta, zaGenerator(p.rijeci), { ...postavke, stavki, nacin: VRSTE[vrsta].odnos ? odnosOd(prije) : undefined, znakovi: p.rijeci.filter((r) => r.znak) });
    // Napisani stupci (zadane, desni stupac…) ostaju napisani i u novom prijedlogu.
    for (const u of ulogeNapisano(vrsta, sadrzaj)) if (napisane.includes(u.kljuc)) postaviUlogu(u, true, jeZnakId);
    // Prvi glas zadržava odabir slova na kolu; slova krugova biraju se samo s kola.
    if (vrsta === "prvi_glas") {
      const kolo = (prije as PrviGlas).kolo, s = sadrzaj as PrviGlas;
      s.kolo = [...kolo]; s.boje = (prije as PrviGlas).boje;
      s.krugovi = s.krugovi.map((k) => { if (k.slovo && kolo.includes(k.slovo)) return k; const iz = kolo.filter((sl) => brojSlova(sl) >= 3); return slozKrug(iz[Math.floor(Math.random() * iz.length)] ?? kolo[0], zaKrug()); });
    }
    // Percepcija zadržava izbor „različita / dvije iste".
    if (vrsta === "percepcija" && (prije as Percepcija).trazi === "par") {
      const s = sadrzaj as Percepcija;
      s.trazi = "par"; s.stavke = s.stavke.map((x) => slozRed(x.polja[0].rijec_id, x.polja.length, "par"));
    }
  }

  function prekidacOdnosa(s: Odabir | Povezivanje | Uljez): HTMLElement {
    const v = vrsta as "odabir" | "povezivanje" | "uljez";
    const promijeni = (o: Odnos) => {
      if (o === s.odnos) return;
      // Odnos je ono što slike povezuje, pa promjena odmah slaže nove slike po njemu (isti broj redova, isti
      // napisani stupci). Bez potvrde ostaje sve kako je; prazan zadatak samo mijenja odnos.
      const imaSlika = rijeciU(vrsta, s).length > 0;
      if (imaSlika && !confirm(`Složiti nove slike po odnosu „${ODNOSI[o].naziv}”? Sadašnje slike se zamjenjuju.`)) return;
      if (jeZadanaUputa(uputa)) uputa = ODNOSI[o].uputa[v];
      // Iz „Riječ i slika” u drugi odnos: napisani stupci su bili dio tog odnosa, nove slike su opet slike.
      if (s.odnos === "ista_rijec") for (const u of ulogeNapisano(vrsta, s)) postaviUlogu(u, false, jeZnakId);
      s.odnos = o;
      // Riječ i slika: zadane / desni stupac napisani, ponuđene / lijevi stupac slike.
      if (o === "ista_rijec") for (const u of ulogeNapisano(vrsta, s)) postaviUlogu(u, u.kljuc === "zadana" || u.kljuc === "desno", jeZnakId);
      if (imaSlika) slozIznova(brojUZadatku(vrsta, s));
      oznaci(); osvjezi();
    };
    return h("div", { class: "ploha z-scena-dio" },
      h("div", { class: "z-dio-glava" }, h("b", {}, "Što povezuje slike")),
      h("div", { class: "z-prekidac" },
        ...odnosiZa(v).map((o) => h("button", { type: "button", class: `z-tocno${s.odnos === o ? " on" : ""}`, onclick: () => promijeni(o) }, ODNOSI[o].naziv))),
      h("p", { class: "sitno blijedo" }, "Drugi odnos odmah složi nove slike po njemu (isti broj redova). Pojedinu sliku i dalje mijenjaš klikom na nju."),
      h("div", { class: "z-dio-glava" }, h("b", {}, "Napisane riječi umjesto slika"), h("span", { class: "sitno blijedo" }, "dijete čita; pojedino polje: „Slika | Riječ” ispod njega")),
      h("div", { class: "z-prekidac" },
        ...ulogeNapisano(vrsta, s).map((u) => {
          const on = ulogaNapisana(u, jeZnakId);
          return h("button", { type: "button", class: `z-tocno${on ? " on" : ""}`, disabled: !u.polja.some((x) => x.daj() !== null),
            onclick: () => { postaviUlogu(u, !on, jeZnakId); oznaci(); osvjezi(); } }, `${on ? "✓ " : ""}${u.naziv}: napisano`);
        })),
      h("p", { class: "sitno blijedo" }, "Brojke i slova biraju se kao znakovi (u biraču „Znakovi”)."));
  }

  function uredi(): HTMLElement {
    if (vrsta === "scena") return urediScenu();
    if (vrsta === "slogovi") return urediSlogove();
    if (vrsta === "razvrstavanje") return urediRazvrstavanje();
    if (vrsta === "koje_slovo") return urediKojeSlovo();
    if (vrsta === "pozicija_glasa") return urediPoziciju();
    if (vrsta === "prvi_glas") return urediPrviGlas();
    if (vrsta === "percepcija") return urediPercepciju();
    if (vrsta === "odabir") {
      const s = sadrzaj as Odabir;
      return h("div", { class: "z-uredi" }, prekidacOdnosa(s),
        ...s.stavke.map((x, i) => h("div", { class: "ploha z-red-uredi" },
          h("div", { class: "z-red-broj" }, String(i + 1)),
          h("div", { class: "z-odabir-zadana" }, h("small", {}, "Zadana"), slot(x.zadana, (n) => (x.zadana = n), { uzor: x.ponudeno[x.tocno], nacin: "rima", uloga: "zadana" })),
          h("div", { class: "z-strelica" }, "→"),
          h("div", { class: "z-ponudeno" }, ...x.ponudeno.map((pid, j) => slot(pid, (n) => (x.ponudeno[j] = n), {
            uzor: x.zadana, nacin: j === x.tocno ? "rima" : "ne-rima", tocno: j === x.tocno, naTocno: () => (x.tocno = j), oznakaTocno: ODNOSI[s.odnos].oznakaTocno, uloga: "ponudeno",
          }))),
          redGumbi(s.stavke, i))),
        h("button", { type: "button", class: "gumb", disabled: s.stavke.length >= MAX_REDOVA, title: s.stavke.length >= MAX_REDOVA ? `Najviše ${MAX_REDOVA} redova` : undefined, onclick: () => { s.stavke.push({ zadana: null, ponudeno: Array(PONUDENIH).fill(null), tocno: 0 }); oznaci(); osvjezi(); } }, "+ Dodaj red"));
    }
    if (vrsta === "uljez") {
      const s = sadrzaj as Uljez;
      return h("div", { class: "z-uredi" }, prekidacOdnosa(s),
        ...s.stavke.map((x, i) => {
          const uzor = x.slike.find((id, j) => j !== x.uljez && id !== null) ?? null;
          return h("div", { class: "ploha z-red-uredi" },
            h("div", { class: "z-red-broj" }, String(i + 1)),
            h("div", { class: "z-cetiri" }, ...x.slike.map((pid, j) => slot(pid, (n) => (x.slike[j] = n), {
              uzor: j === x.uljez ? uzor : x.slike.find((id, k) => k !== j && k !== x.uljez && id !== null) ?? null,
              nacin: j === x.uljez ? "ne-rima" : "rima", tocno: j === x.uljez, naTocno: () => (x.uljez = j), oznakaTocno: "uljez", uloga: "sve",
            }))),
            redGumbi(s.stavke, i));
        }),
        h("button", { type: "button", class: "gumb", disabled: s.stavke.length >= MAX_REDOVA, title: s.stavke.length >= MAX_REDOVA ? `Najviše ${MAX_REDOVA} redova` : undefined, onclick: () => { s.stavke.push({ slike: Array(U_REDU).fill(null), uljez: 0 }); oznaci(); osvjezi(); } }, "+ Dodaj red"));
    }
    if (vrsta === "povezivanje") {
      const s = sadrzaj as Povezivanje;
      const makni = (i: number) => {
        s.parovi.splice(i, 1);
        s.desno_redoslijed = s.desno_redoslijed.filter((x) => x !== i).map((x) => (x > i ? x - 1 : x));
        oznaci(); osvjezi();
      };
      return h("div", { class: "z-uredi" }, prekidacOdnosa(s),
        h("p", { class: "blijedo sitno" }, `Upiši parove koji ${ODNOSI[s.odnos].mnozina}. Desni stupac se na ekranu i papiru prikazuje promiješan (redoslijed vidiš u Ispisu).`),
        ...s.parovi.map((x, i) => h("div", { class: "ploha z-red-uredi" },
          h("div", { class: "z-red-broj" }, String(i + 1)),
          // Obje strane se ravnaju jedna po drugoj: koja je prva odabrana, druga nudi riječi u odnosu s njom.
          slot(x.lijevo, (n) => (x.lijevo = n), { uzor: x.desno, nacin: "rima", uloga: "lijevo" }),
          h("div", { class: "z-strelica" }, "⟷"),
          slot(x.desno, (n) => (x.desno = n), { uzor: x.lijevo, nacin: "rima", uloga: "desno" }),
          h("div", { class: "z-red-gumbi" }, h("button", { type: "button", class: "gumb mali tihi opasno", title: "Makni par", onclick: () => makni(i) }, "×")))),
        h("div", { class: "z-gumbi" },
          s.parovi.length < 8 ? h("button", { type: "button", class: "gumb", onclick: () => { s.parovi.push({ lijevo: null, desno: null }); s.desno_redoslijed.push(s.parovi.length - 1); oznaci(); osvjezi(); } }, "+ Dodaj par") : null,
          h("button", { type: "button", class: "gumb tihi", onclick: () => { s.desno_redoslijed = promijesajRed(s.parovi.length); oznaci(); osvjezi(); } }, "Promiješaj desni stupac")));
    }
    const s = sadrzaj as Listic;
    if (s.slovarica) return urediSlovaricu(s);
    const pune = s.kartice.filter((k) => k.rijec_id || k.tekst).length;
    const raspored = s.raspored ?? "3x4";
    const r = rasporedListica(Math.min(pune, poStraniciListica(raspored)), raspored, ...prostorListica(true));
    const postavi = (k: RasporedListica) => { s.raspored = k; oznaci(); osvjezi(); };
    // Vlastita mreža: zadnja upisana (ili trenutna kad nije među ponuđenima).
    const m = mrezaListica(raspored);
    const vlastita = m && !(MREZE_LISTICA as readonly string[]).includes(raspored);
    const broj = (v: number, max: number, naziv: string, promjena: (n: number) => void) => h("input", {
      type: "number", min: 1, max, value: v, class: "z-mreza-broj", "aria-label": naziv,
      onchange: (e: Event) => { const n = Math.round(Number((e.target as HTMLInputElement).value)); if (n >= 1 && n <= max) promjena(n); else osvjezi(); },
    });
    const mc = m?.stupaca ?? 4, mr = m?.redova ?? 5;
    const stranica = poStraniciListica(raspored);
    return h("div", { class: "z-uredi" },
      h("div", { class: "ploha z-scena-dio" },
        h("div", { class: "z-dio-glava" }, h("b", {}, "Veličina slika"), h("span", { class: "sitno blijedo" }, "stupaca × redova na stranici")),
        h("div", { class: "z-prekidac z-mreze" },
          h("button", { type: "button", class: `z-tocno${raspored === "auto" ? " on" : ""}`, onclick: () => postavi("auto") }, "Prema broju slika"),
          ...MREZE_LISTICA.map((k) => h("button", { type: "button", class: `z-tocno${raspored === k ? " on" : ""}`, onclick: () => postavi(k) }, k.replace("x", " × "))),
          h("span", { class: `z-mreza-vlastita${vlastita ? " on" : ""}` },
            broj(mc, MREZA_MAX.stupaca, "Stupaca", (n) => postavi(`${n}x${mr}`)), "×",
            broj(mr, MREZA_MAX.redova, "Redova", (n) => postavi(`${mc}x${n}`)),
            vlastita ? null : h("button", { type: "button", class: "z-tocno", onclick: () => postavi(`${mc}x${mr}`) }, "Primijeni"))),
        h("p", { class: "sitno blijedo" }, raspored === "auto"
          ? `Manje slika, veće slike. Sad ${pune} ${pune === 1 ? "slika" : pune < 5 ? "slike" : "slika"}: ${r.stupaca} × ${r.redova}, slika oko ${Math.floor(r.s / 10)} cm.${pune > LISTIC_PO_STRANICI ? ` Na stranicu stane ${LISTIC_PO_STRANICI}, ostale idu na sljedeću.` : ""}`
          : `${stranica} ${stranica === 1 ? "slika" : stranica % 10 >= 2 && stranica % 10 <= 4 && (stranica < 12 || stranica > 14) ? "slike" : "slika"} na stranici, oko ${Math.floor(r.s / 10)} cm.${pune > stranica ? ` Ima ih ${pune}, pa listić ima ${Math.ceil(pune / stranica)} ${Math.ceil(pune / stranica) < 5 ? "stranice" : "stranica"}.` : ""}`)),
      h("div", { class: "z-listic-uredi" }, ...s.kartice.map((k, i) => h("div", { class: "ploha z-kartica-uredi" },
        slot(k.rijec_id, (n) => { const stara = R(k.rijec_id); k.rijec_id = n; if (!k.tekst || (stara && k.tekst === VELIKO(stara.rijec))) k.tekst = n ? VELIKO(R(n)!.rijec) : ""; }),
        h("input", { type: "text", value: k.tekst, placeholder: "Tekst ispod slike", maxLength: 200, oninput: (e: Event) => { k.tekst = (e.target as HTMLInputElement).value; oznaci(); } }),
        redGumbi(s.kartice, i)))),
      h("button", { type: "button", class: "gumb", onclick: () => { s.kartice.push({ rijec_id: null, tekst: "" }); oznaci(); osvjezi(); } }, "+ Dodaj karticu"));
  }

  /** Slovarica (abeceda): kartica = slovo + slika (birač prvo nudi riječi s tim glasom) + riječ. */
  function urediSlovaricu(s: Listic): HTMLElement {
    const postaviRijec = (k: Listic["kartice"][number]) => (n: number | null) => {
      const stara = R(k.rijec_id); k.rijec_id = n;
      if (!k.tekst || (stara && k.tekst === VELIKO(stara.rijec))) k.tekst = n ? VELIKO(R(n)!.rijec) : "";
    };
    return h("div", { class: "z-uredi" },
      h("div", { class: "ploha z-scena-dio" },
        h("div", { class: "z-dio-glava" }, h("b", {}, "Abeceda"), h("span", { class: "sitno blijedo" }, `${s.kartice.length} slova, ${s.kartice.length <= SLOVARICA_PO_STRANICI ? "sva na jednoj stranici A4" : `po ${SLOVARICA_PO_STRANICI} na stranici A4`} (PDF i za A3)`)),
        h("p", { class: "sitno blijedo" }, "Za svako slovo odaberi sliku: birač prvo nudi riječi koje počinju tim glasom. Riječ koje nema u katalogu (za temu, npr. BOR, CIMET) upiši u biraču i klikni „+ Dodaj riječ”, a sliku joj napravi u Katalogu. Slovo bez slike ostaje na papiru s praznim mjestom."),
        // Oblik i boja slova za cijelu abecedu (4. 12. 2026., Anita).
        h("div", { class: "z-filtri" }, h("span", { class: "sitno blijedo" }, "Slova:"),
          ...OBLICI_SLOVA.map((o) => h("button", { type: "button", class: `z-cip${(s.oblik_slova ?? "oba") === o.kljuc ? " on" : ""}`,
            onclick: () => { if (o.kljuc === "oba") delete s.oblik_slova; else s.oblik_slova = o.kljuc; oznaci(); osvjezi(); } }, o.naziv))),
        h("div", { class: "z-filtri" }, h("span", { class: "sitno blijedo" }, "Naslov:"),
          ...([[false, "Lijevo"], [true, "U sredini"]] as const).map(([sr, t]) => h("button", { type: "button", class: `z-cip${!!s.naslov_sredina === sr ? " on" : ""}`,
            onclick: () => { if (sr) s.naslov_sredina = true; else delete s.naslov_sredina; oznaci(); osvjezi(); } }, t))),
        h("div", { class: "z-filtri" }, h("span", { class: "sitno blijedo" }, "Font naslova:"),
          h("button", { type: "button", class: `z-cip${s.font_naslova ? "" : " on"}`, onclick: () => { delete s.font_naslova; oznaci(); osvjezi(); } }, "Obični"),
          ...(Object.entries(FONTOVI_NASLOVA) as [FontNaslova, (typeof FONTOVI_NASLOVA)[FontNaslova]][]).map(([kl, f]) => h("button", { type: "button", class: `z-cip${s.font_naslova === kl ? " on" : ""}`,
            style: `font-family:"${f.css}";font-weight:${kl === "rukopisni" ? 400 : 800};font-size:1.05em`, onclick: () => { s.font_naslova = kl; oznaci(); osvjezi(); } }, f.naziv))),
        h("div", { class: "z-filtri" }, h("span", { class: "sitno blijedo" }, "Riječ ispod slike:"),
          ...([[false, "Da"], [true, "Ne, veća slika"]] as const).map(([bez, t]) => h("button", { type: "button", class: `z-cip${!!s.bez_rijeci === bez ? " on" : ""}`,
            onclick: () => { if (bez) s.bez_rijeci = true; else delete s.bez_rijeci; oznaci(); osvjezi(); } }, t))),
        h("div", { class: "z-filtri" }, h("span", { class: "sitno blijedo" }, "Boja slova:"),
          h("button", { type: "button", class: `z-cip${s.boja_slova ? "" : " on"}`, onclick: () => { delete s.boja_slova; oznaci(); osvjezi(); } },
            ...[0, 1, 2, 3].map((i) => h("span", { class: "z-boja-tocka", style: `background:${bojaSlova(i)}` })), " Šarena"),
          ...JEDNE_BOJE_SLOVA.map((b) => h("button", { type: "button", class: `z-cip z-boja-cip${s.boja_slova === b ? " on" : ""}`, title: b === "#1a1a1a" ? "Crna" : b, "aria-label": b === "#1a1a1a" ? "Crna" : `Boja ${b}`,
            onclick: () => { s.boja_slova = b; oznaci(); osvjezi(); } }, h("span", { class: "z-boja-tocka", style: `background:${b}` }))),
          h("label", { class: "z-cip z-boja-cip", title: "Druga boja" }, h("input", { type: "color", value: s.boja_slova ?? "#1d6fb8", "aria-label": "Druga boja",
            onchange: (e: Event) => { s.boja_slova = (e.target as HTMLInputElement).value.toLowerCase(); oznaci(); osvjezi(); } }), " Druga…"))),
      h("div", { class: "z-listic-uredi" }, ...s.kartice.map((k, i) => h("div", { class: "ploha z-kartica-uredi" },
        h("select", { class: "z-slovo-izbor", style: `color:${bojaSlova(i, s.boja_slova)}`, "aria-label": "Slovo", onchange: (e: Event) => { k.slovo = (e.target as HTMLSelectElement).value; oznaci(); osvjezi(); } },
          ...ABECEDA.map((sl) => h("option", { value: sl, selected: sl === k.slovo }, obliciSlova(sl, s.oblik_slova).join(" ")))),
        slot(k.rijec_id, postaviRijec(k), { slovo: k.slovo }),
        h("input", { type: "text", value: k.tekst, placeholder: "Riječ ispod slike", maxLength: 200, oninput: (e: Event) => { k.tekst = (e.target as HTMLInputElement).value; oznaci(); } }),
        redGumbi(s.kartice, i)))),
      h("button", { type: "button", class: "gumb", onclick: () => {
        const ima = new Set(s.kartice.map((k) => k.slovo));
        s.kartice.push({ slovo: ABECEDA.find((x) => !ima.has(x)) ?? "A", rijec_id: null, tekst: "" }); oznaci(); osvjezi();
      } }, "+ Dodaj slovo"));
  }

  function promijesajRed(n: number): number[] {
    const r = Array.from({ length: n }, (_, i) => i);
    for (let i = n - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [r[i], r[j]] = [r[j], r[i]]; }
    if (n > 1 && r.every((x, i) => x === i)) r.push(r.shift()!);
    return r;
  }

  /**
   * A4 bez rubova i zaglavlja (mm), za raspored listića u HTML ispisu; ostale stranice nemaju zaglavlje pa su više (kao PDF).
   * Bez okvira 180 × 222 (prva) i 180 × 255; okvir (ako se ispisuje) smanjuje prostor kao u PDF-u.
   */
  const prostorListica = (prva: boolean): [number, number] => {
    const o = podrucjeOkvira(okvirZaIspis());
    return [o.D - o.L, o.dno - o.vrh - (prva ? 41 : 8)];
  };
  /** Mreža listića; `dio` = kartice jedne A4 stranice, `prva` = stranica sa zaglavljem. Veličina i položaj kao u PDF-u (ispis-pdf.ts). */
  function listicMreza(s: Listic, a4 = false, dio?: Listic["kartice"], prva = true) {
    if (s.slovarica) return slovaricaMreza(s, a4, dio, prva);
    const pune = s.kartice.filter((k) => k.rijec_id || k.tekst);
    const kartice = dio ?? pune;
    const tekst = pune.some((k) => k.tekst) ? 9 : 0;
    // Na papiru: mreža i veličina iz rasporedListica za kartice te stranice (isto kao PDF).
    const r = rasporedListica(Math.min(kartice.length, poStraniciListica(s.raspored)), s.raspored, ...prostorListica(!a4 || prva), 7, tekst);
    // PDF: „prema broju slika” je mreža okomito centrirana, inače redovi raspoređeni po cijeloj visini.
    const okomito = s.raspored === "auto" ? "align-content:center" : `grid-template-rows:repeat(${r.redova},minmax(0,1fr));align-items:start`;
    const stil = a4 ? `grid-template-columns:repeat(${r.stupaca},${Math.floor(r.s)}mm);justify-content:center;flex:1;${okomito}${prva ? "" : ";margin-top:8mm"}` : s.raspored === "auto" && pune.length <= 6 ? `grid-template-columns:repeat(${r.stupaca},minmax(0,${pune.length <= 2 ? 340 : 240}px));justify-content:center` : undefined;
    return h("div", { class: "z-listic", style: stil }, ...kartice.map((k) =>
      h("figure", {}, slika(k.rijec_id, "", false), h("figcaption", {}, k.tekst))));
  }

  /**
   * Slovarica: kartice kao u PDF-u (vrste.ts `rasporedSlovarice`, ispis-pdf.ts): slovo lijevo, slika desno,
   * riječ dolje. Zaglavlje nema crtu za ime, pa je prostor za ~10 mm viši od listića.
   */
  function slovaricaMreza(s: Listic, a4: boolean, dio?: Listic["kartice"], prva = true) {
    const kartice = (dio ?? s.kartice).filter((k) => k.slovo || k.rijec_id || k.tekst);
    const o = podrucjeOkvira(okvirZaIspis());
    // Riječi kao PDF (model.ts): bez njih, ili kad nijedna kartica nema riječ, slika je veća.
    const rijeci = !s.bez_rijeci && kartice.some((k) => k.tekst);
    const m = rasporedSlovarice(kartice.length, o.D - o.L, o.dno - o.vrh - (prva ? 19 + (uputa ? 8 : 0) : 8), rijeci);
    const stil = a4
      ? `grid-template-columns:repeat(${m.stupaca},${mm(m.w)});grid-auto-rows:${mm(m.h)};gap:${mm(m.g)};justify-content:center;align-content:center;flex:1;--s:${mm(m.s)};--sy:${mm(m.sy)};--sx:${mm((m.w - m.s) / 2)};--t:${mm(m.tekst)};--v:${mm(m.v)}${prva ? "" : ";margin-top:8mm"}`
      : undefined;
    // Boja slova po mjestu na stranici, kao PDF.
    return h("div", { class: `z-slovarica${a4 ? " a4-slovarica" : ""}${m.gore ? " gore" : ""}`, style: stil }, ...kartice.map((k, i) =>
      h("figure", {},
        k.rijec_id ? h("div", { class: "z-slovarica-slika" }, slika(k.rijec_id, "", false)) : null,
        k.slovo ? h("b", { class: `z-slovarica-slovo${s.oblik_slova && s.oblik_slova !== "oba" ? " jedno" : ""}`, style: `color:${bojaSlova(i, s.boja_slova)}${k.slovo.length > 1 ? `;--m:${DVOSLOV}` : ""}` }, ...obliciSlova(k.slovo, s.oblik_slova).map((o) => h("span", {}, o))) : null,
        rijeci ? h("figcaption", {}, k.tekst) : null)));
  }

  // ---------- Pogled: Ispis (A4) ----------

  const uputaIspisa = () => (vrsta === "scena" ? `${uputa} ${VRSTE.scena.ispis}.` : uputa);
  /**
   * Stranice kao u PDF-u (pdf/model.ts `dokumentZadatka`): indeksi stavki po A4 stranici i veličina slike.
   * Dok se model ne učita, sve je na jednoj stranici.
   */
  function straniceIspisa(): { indeksi: number[] | null; velicina?: number }[] {
    if (!model) return [{ indeksi: null }];
    return model.dokumentZadatka({ vrsta, naslov, uputa: uputaIspisa(), sadrzaj, okvir }, p.rijeci, sRijecima, pozadine).stranice
      .map((x) => ({ indeksi: x.indeksi ?? [], velicina: x.velicina }));
  }
  const izbor = <T>(a: T[], ind: number[] | null) => (ind ? ind.map((i) => a[i]).filter((x) => x !== undefined) : a);
  const mm = (v: number | undefined) => (v && v > 0 ? `${Math.floor(v * 10) / 10}mm` : "");

  /** Tijelo jedne A4 stranice: samo stavke s te stranice. */
  function tijeloIspisa(ind: number[] | null, velicina?: number): HTMLElement {
    if (vrsta === "odabir") {
      return h("div", { class: "a4-odabir" }, ...izbor((sadrzaj as Odabir).stavke, ind).map((x) => h("div", { class: "a4-red" },
        h("div", { class: "a4-zadana" }, slika(x.zadana)), h("div", { class: "a4-strelica" }),
        h("div", { class: "a4-ladica" }, ...x.ponudeno.map((pid) => h("div", { class: "a4-izbor" }, slika(pid)))))));
    }
    if (vrsta === "uljez") {
      return h("div", { class: "a4-uljez" }, ...izbor((sadrzaj as Uljez).stavke, ind).map((x) => h("div", { class: "a4-red" },
        ...x.slike.map((pid) => h("div", { class: "a4-izbor" }, slika(pid))))));
    }
    if (vrsta === "percepcija") {
      return h("div", { class: "a4-uljez a4-percepcija" }, ...izbor((sadrzaj as Percepcija).stavke, ind).map((x) => h("div", { class: "a4-red", style: `--n:${x.polja.length}` },
        ...x.polja.map((p) => h("div", { class: "a4-izbor" }, slika(p.rijec_id, "", false, p.izmjena))))));
    }
    if (vrsta === "prvi_glas") {
      // PDF ima krug po stranici i krug bez slova preskače.
      const krugovi = ind ? izbor((sadrzaj as PrviGlas).krugovi, ind) : (sadrzaj as PrviGlas).krugovi.filter((k) => k.slovo);
      return h("div", { class: "a4-prvi-glas" }, ...krugovi.map((k) => h("section", { class: "a4-krug" },
        h("div", { class: "a4-slovo" }, k.slovo ?? "?"),
        h("div", { class: "a4-krug-slike", style: `--stupaca:${k.slike.filter((x) => x !== null).length > 12 ? 5 : 4};${velicina ? `--s:${mm(velicina)}` : ""}` },
          ...k.slike.filter((x) => x !== null).map((id) => h("div", { class: "a4-izbor" }, slika(id, "", false)))))));
    }
    if (vrsta === "slogovi") {
      const s = sadrzaj as Slogovi;
      const slike = ind ? izbor(s.slike, ind) : s.slike.filter((x) => x.rijec_id !== null);
      // Kao PDF (ispis-pdf.ts): s krugovima 3 stupca s razmakom 9 mm, slika najviše 46 mm i uža od prostora unutar
      // okvira (3. 12. 2026.: s okvirom su 4 stupca od 38 mm izlazila preko ruba).
      const W = prostorListica(true)[0], sKrug = s.nacin !== "duljina";
      const v = velicina ?? (sKrug ? Math.min(46, (W - 2 * 9) / 3) : Math.min(44, (W - 3 * 6) / 4));
      return h("div", { class: `a4-slogovi ${s.nacin}${sKrug ? " s-krugovima" : ""}`, style: `--s:${mm(v)}` },
        s.nacin === "duljina" ? h("div", { class: "a4-legenda" }, ...(["duga", "kratka"] as const).map((k) => h("span", { style: `--b:${BOJE_DULJINE[k].boja}` }, h("i", { class: "a4-krug-boje" }), BOJE_DULJINE[k].naziv))) : null,
        h("div", { class: "a4-slogovi-mreza" }, ...slike.map((x) => h("div", { class: "a4-izbor" }, slika(x.rijec_id, "", sRijecima),
          s.nacin !== "duljina" ? kruzici(s.krugova, 0, "a4-krugovi") : null))));
    }
    if (vrsta === "razvrstavanje") {
      // Kao PDF (model.ts rasporedRazvrstavanja): slike gore, prazan pojas za crte, spremnici s točkom dolje.
      const s = sadrzaj as Razvrstavanje;
      const slike = ind ? izbor(s.slike, ind) : s.slike.filter((x) => x.rijec_id !== null);
      const [W, H] = prostorListica(true);
      const r = model?.rasporedRazvrstavanja(slike.length, s.kategorije.length, W, H);
      const st = slike.length <= 4 ? Math.max(1, slike.length) : slike.length <= 6 ? 3 : 4;
      return h("div", { class: "a4-razvrstaj", style: `--stupaca:${st};--s:${mm(velicina ?? r?.s) || "38mm"};--S:${mm(r?.S ?? Math.min(56, (W - (s.kategorije.length - 1) * 14) / s.kategorije.length))}` },
        h("div", { class: "a4-razvrstaj-slike" }, ...slike.map((x) => h("div", { class: "a4-izbor" }, slika(x.rijec_id, "", false)))),
        h("div", { class: "a4-razvrstaj-spremnici" }, ...s.kategorije.map((k) => h("div", { class: "a4-spremnik" }, h("i", { class: "a4-tocka" }), spremnik(s.tema, k, "a4-spremnik-crtez")))));
    }
    if (vrsta === "koje_slovo") {
      // Kao PDF (model.ts rasporedKojegSlova): okvir po stavci, visina okvira = `velicina`, slova iz razbacanaSlova
      // (mm) za širinu okvira; broj u kutu teče kroz zadatak, ključ za logopeda na dnu stranice.
      const s = sadrzaj as KojeSlovo;
      const pune = s.stavke.flatMap((x, i) => (x.glas && x.ponudeno.includes(x.glas) ? [i] : []));
      const ovdje = ind ?? pune;
      const [W, H] = prostorListica(true);
      const v = velicina ?? Math.min(62, (H - 8 - (ovdje.length - 1) * 6) / Math.max(1, ovdje.length));
      return h("div", { class: "a4-koje-slovo" },
        ...ovdje.map((i) => {
          const st = s.stavke[i];
          const z = razbacanaSlova(st.ponudeno.length, `${i}|${st.ponudeno.join(",")}`, W, v);
          return h("div", { class: "a4-slova-okvir", style: `width:${W}mm;height:${v}mm` }, h("span", { class: "a4-slova-broj" }, `${pune.indexOf(i) + 1}.`),
            ...st.ponudeno.map((g, j) => h("span", { class: "a4-slovo-razbacano", style: `left:${z.mjesta[j].x}mm;top:${z.mjesta[j].y}mm;font-size:${z.velicina}mm;--kut:${z.mjesta[j].kut}deg` }, prikazSlova(g, s.slova))));
        }),
        h("p", { class: "a4-za-logopeda" }, `Za logopeda: ${ovdje.map((i) => `${pune.indexOf(i) + 1}. ${s.stavke[i].glas}`).join(" · ")}`));
    }
    if (vrsta === "pozicija_glasa") {
      // Kao PDF (model.ts rasporedPozicije): slike bez natpisa, ispod svake tri prazna kruga.
      // Jedan glas: slovo veliko prije slika; više glasova: slovo iznad svake slike (2. 12. 2026.).
      const s = sadrzaj as PozicijaGlasa;
      const pune = s.slike.filter((x) => x.rijec_id !== null);
      const slike = ind ? izbor(s.slike, ind) : pune;
      const vise = glasoviPozicije(s).length > 1;
      return h("div", {},
        !vise && s.glas ? h("div", { class: "a4-pozicija-glas" }, s.glas) : null,
        h("div", { class: "a4-pozicija", style: `--stupaca:${pune.length <= 4 ? 2 : 3};--s:${mm(velicina) || "46mm"}` },
          ...slike.map((x) => h("div", { class: "a4-izbor" }, vise ? h("div", { class: "a4-pozicija-slovo" }, glasSlike(s, x) ?? "") : null,
            slika(x.rijec_id, "", false), h("div", { class: "a4-pozicija-krugovi" }, h("i", {}), h("i", {}), h("i", {}))))));
    }
    if (vrsta === "povezivanje") {
      // Stranica je zaseban zadatak: desno samo parovi s te stranice, u promiješanom redoslijedu.
      const s = sadrzaj as Povezivanje;
      const parovi = ind ?? s.parovi.map((_, i) => i);
      return h("div", { class: "a4-povezi", style: velicina ? `--s:${mm(velicina)}` : undefined },
        h("div", { class: "a4-stupac" }, ...parovi.map((i) => h("div", { class: "a4-par" }, slika(s.parovi[i].lijevo), h("i", { class: "a4-tocka" })))),
        h("div", { class: "a4-stupac" }, ...s.desno_redoslijed.filter((i) => parovi.includes(i)).map((pi) => h("div", { class: "a4-par" }, h("i", { class: "a4-tocka" }), slika(s.parovi[pi].desno)))));
    }
    const s = sadrzaj as Scena;
    const poz = slikaZa(pozadina(s.pozadina_id), "uspravno");
    return h("div", { class: "a4-scena" },
      poz ? h("img", { class: "a4-pozadina", src: poz.slika.url, alt: "" }) : h("div", { class: "z-slika prazna a4-pozadina" }, h("span", {}, "pozadina")),
      h("div", { class: "a4-scena-gumbi" }, ...vidljiviGumbi(s).map((g) => h("div", { class: "a4-izbor" }, slika(g.rijec_id, "", true)))));
  }

  function ispis(): HTMLElement {
    if (vrsta === "listic") {
      // Listić po stranicama kao PDF: na stranicu stane koliko daje mreža, zaglavlje samo na prvoj.
      const l = sadrzaj as Listic;
      const pune = l.kartice.filter((k) => k.rijec_id || k.tekst || (l.slovarica && k.slovo));
      const n = l.slovarica ? SLOVARICA_PO_STRANICI : poStraniciListica(l.raspored);
      const dijelovi = pune.length ? Array.from({ length: Math.ceil(pune.length / n) }, (_, i) => pune.slice(i * n, i * n + n)) : [[]];
      return h("div", { class: "a4-okvir" }, ...dijelovi.map((dio, i) => h("article", a4Atributi(),
        okvirSloj(),
        i === 0 ? zaglavljeA4() : null,
        listicMreza(l, true, dio, i === 0),
        h("footer", {}, dijelovi.length > 1 ? `logomedo.com · ${i + 1}/${dijelovi.length}` : "logomedo.com"))));
    }
    // Ostale vrste: iste stranice kao PDF, svaka A4 fiksne visine (vidi se gdje je papir presječen).
    const stranice = straniceIspisa();
    return h("div", { class: "a4-okvir" }, ...stranice.map((st, i) => h("article", a4Atributi(true),
      okvirSloj(),
      i === 0 ? zaglavljeA4() : null,
      tijeloIspisa(st.indeksi, st.velicina),
      h("footer", {}, stranice.length > 1 ? `logomedo.com · ${i + 1}/${stranice.length}` : "logomedo.com"))));
  }

  /** Okvir na papiru samo kad ne smanjuje slike (isto pravilo kao PDF, `okvirDopusten`). */
  function okvirZaIspis(): Okvir | null { return imaOkvir(okvir) && okvirStanje.dopusten ? okvir : null; }
  /** Stranica s okvirom: unutarnji prostor kao u PDF-u (okviri.ts `podrucje`). */
  function a4Atributi(stranica = false) {
    const o = okvirZaIspis();
    const kl = `a4 a4-${vrsta}${stranica ? " a4-stranica" : ""}`;
    if (!o) return { class: kl };
    const g = podrucjeOkvira(o);
    return { class: `${kl} a4-s-okvirom${g.sredina ? " a4-sredina" : ""}`, style: `padding:${g.vrh}mm ${A4_MM.w - g.D}mm ${A4_MM.h - g.dno - 6}mm ${g.L}mm` };
  }
  function okvirSloj() {
    const svg = okvirSvg(okvirZaIspis());
    if (!svg) return null;
    const d = h("div", { class: "a4-okvir-pozadina" });
    d.innerHTML = svg;
    return d;
  }

  function zaglavljeA4() {
    // Slovarica je plakat: bez crte za ime (kao PDF).
    const slovarica = vrsta === "listic" && !!(sadrzaj as Listic).slovarica;
    const l = slovarica ? (sadrzaj as Listic) : null, fn = l?.font_naslova ? FONTOVI_NASLOVA[l.font_naslova] : null;
    return h("header", { class: l?.naslov_sredina ? "sredina" : undefined },
      h("h1", fn ? { class: `ukras ukras-${l!.font_naslova}`, style: `font-family:"${fn.css}",var(--font-slova)` } : {}, naslov || VRSTE[vrsta].naziv), uputa ? h("p", {}, uputa) : null,
      slovarica ? null : h("div", { class: "a4-ime" }, "Ime: ", h("span", {})));
  }

  async function preuzmiPdf(e: Event, a3 = false) {
    const gumb = e.currentTarget as HTMLButtonElement;
    const tekst = gumb.textContent;
    gumb.disabled = true; gumb.textContent = "Pripremam PDF…";
    try {
      const [{ dokumentZadatka }, pdf] = await Promise.all([import("../pdf/model.ts"), import("../pdf/preglednik.ts")]);
      const dok = dokumentZadatka({ vrsta, naslov, uputa: uputaIspisa(), sadrzaj, okvir }, p.rijeci, sRijecima, pozadine);
      await pdf.preuzmiPdf(dok, a3 ? pdf.imePdfa(dok.naslov).replace(/\.pdf$/, "-a3.pdf") : pdf.imePdfa(dok.naslov), (g, u) => { gumb.textContent = u ? `Slike ${g}/${u}…` : "Pripremam PDF…"; }, a3);
      gumb.textContent = tekst;
    } catch (err) {
      console.error(err);
      gumb.textContent = "PDF nije uspio";
    } finally {
      gumb.disabled = false;
    }
  }

  // ---------- Okvir: kartice pogleda, bočna ploča, spremanje ----------

  const spremiGumb = h("button", { type: "button", class: "gumb glavni mali", disabled: !nacrt, onclick: spremi, title: "Spremi (⌘S / Ctrl+S)" }, nacrt ? "Spremi zadatak" : "Spremljeno");
  const stanjeEl = h("span", { class: "z-stanje", hidden: true, role: "status" }, "● Promjene nisu spremljene");
  /** Nacrt: tek sad nastaje zadatak u bazi; nacrt iz preglednika se briše i urednik prelazi na pravi zadatak. */
  async function spremiNacrt(k: string) {
    spremiGumb.disabled = true; spremiGumb.textContent = "Spremam…";
    const o = await fetch("/admin/api/zadatak", {
      method: "POST", headers: { "content-type": "application/json" },
      // Organizacija nacrta (S8): izbor na stranici (#org-novog), inače poslužitelj uzme trenutnu.
      body: JSON.stringify({ vrsta, naslov, uputa, podrucje_id: podrucje, stil, sadrzaj, okvir,
        org: (document.getElementById("org-novog") as HTMLInputElement | HTMLSelectElement | null)?.value ?? null }),
    });
    const j: any = await o.json().catch(() => ({}));
    if (!o.ok || !j.id) { spremiGumb.disabled = false; spremiGumb.textContent = "Spremi (greška)"; alert(j.error ?? `Greška ${o.status}`); return; }
    obrisiNacrt(k); promijenjeno = false;
    location.replace(`/admin/zadaci/${j.id}?spremljeno=1${location.hash}`);
  }
  async function spremi() {
    if (samoCitanje) return;
    if (nacrt) return spremiNacrt(nacrt.kljuc);
    spremiGumb.disabled = true; spremiGumb.textContent = "Spremam…";
    const o = await fetch(`/admin/api/zadatak/${z.id}`, {
      method: "POST", headers: { "content-type": "application/json" },
      body: JSON.stringify({ naslov, uputa, podrucje_id: podrucje, stil, sadrzaj, okvir }),
    });
    const j: any = await o.json().catch(() => ({}));
    if (!o.ok) { spremiGumb.disabled = false; spremiGumb.textContent = "Spremi (greška)"; alert(j.error ?? `Greška ${o.status}`); return; }
    promijenjeno = false; spremiGumb.textContent = j.verzija !== z.aktivna_verzija ? `Spremljeno kao verzija ${j.verzija}` : "Spremljeno";
    z.aktivna_verzija = j.verzija;
    stanjeSpremanja();
  }
  // returnValue uz preventDefault: stariji Safari i neki Chromiumi bez njega ne pitaju.
  addEventListener("beforeunload", (e) => { if (promijenjeno) { if (nacrt) lokalno(); e.preventDefault(); e.returnValue = ""; } });
  // Traka nacrta (stranica): „Spremi zadatak” i „Odbaci nacrt”.
  if (nacrt) {
    lokalno();
    document.getElementById("nacrt-spremi")?.addEventListener("click", () => void spremi());
    document.getElementById("nacrt-odbaci")?.addEventListener("click", () => {
      if (!confirm("Odbaciti nacrt? Neće biti spremljen.")) return;
      obrisiNacrt(nacrt.kljuc); promijenjeno = false; location.href = "/admin/predlosci";
    });
  }
  addEventListener("keydown", (e) => { if ((e.metaKey || e.ctrlKey) && e.key === "s") { e.preventDefault(); if (promijenjeno) spremi(); } });

  function upozorenjaSvih() {
    const u = provjeri(vrsta, sadrzaj, rijeci);
    if (vrsta === "scena" && !uputa.trim()) u.unshift({ gdje: "scena", poruka: "Nema pitanja." });
    if (vrsta === "scena") {
      const s = sadrzaj as Scena;
      if (s.pozadina_id !== null && !pozadina(s.pozadina_id)) u.unshift({ gdje: "scena", poruka: "Odabrana pozadina je obrisana." });
      if (vidljiviGumbi(s).length < 2) u.push({ gdje: "scena", poruka: "Scena treba barem 2 slike." });
    }
    return u;
  }
  let plocaEl: HTMLElement | null = null;
  // ---------- Okvir radnog listića (okviri.ts) ----------
  // Pravilo kvalitete je u pdf/model.ts (učitava se dinamički, kao PDF); dok se ne učita, okvir je dopušten.
  let okvirStanje = { dopusten: true, bez: 0, s: 0 };
  let obavijestOkvira = "";
  let model: typeof import("../pdf/model.ts") | null = null;
  const ucitajModel = () => import("../pdf/model.ts").then((m) => { model = m; return m; });
  /** Ocjena okvira za trenutni sadržaj (sinkrono kad je model učitan). */
  function ocijeniOkvir(o: Okvir) {
    if (!model || !imaOkvir(o)) return { dopusten: true, bez: 0, s: 0 };
    return model.ocjenaOkvira({ vrsta, naslov, uputa: uputaIspisa(), sadrzaj }, p.rijeci, sRijecima, pozadine, o);
  }
  const cm = (mm: number) => `${(mm / 10).toFixed(1).replace(".", ",")} cm`;
  function zastoNe(o: Okvir) {
    const r = ocijeniOkvir(o);
    if (r.dopusten) return "";
    return r.s <= 0
      ? "S okvirom zadatak ne stane na stranicu, pa se za ovaj zadatak taj okvir ne može odabrati."
      : `S tim okvirom slike bi bile ${cm(r.s)} umjesto ${cm(r.bez)}, a manje od ${cm(model!.NAJMANJA_SLIKA)} su na papiru presitne. Za ovaj zadatak taj okvir se ne može odabrati: smanji broj slika, odaberi okvir bez ukrasa u kutovima ili bez okvira.`;
  }
  /** Novi okvir iz ploče: nedopušten se ne prihvaća, nego iskoči obavijest. */
  function postaviOkvir(o: Okvir) {
    const zasto = zastoNe(o);
    if (zasto) { obavijestOkvira = zasto; osvjeziPlocu(); return; }
    okvir = o; obavijestOkvira = ""; oznaci(); osvjeziOkvir();
  }
  function osvjeziOkvir() { okvirStanje = ocijeniOkvir(okvir); if (pogled === "uredi") osvjeziPlocu(); else osvjezi(); }
  /** Ponovno crtanje ne smije skočiti na vrh: pamti se pomak stranice i ploče s opcijama. */
  function bezSkoka(crtaj: () => void) {
    const ploha = () => document.querySelector<HTMLElement>(".z-okvir-pogled > .ploha, .z-ploca");
    const y = scrollY, p = ploha()?.scrollTop ?? 0;
    crtaj();
    const nova = ploha();
    if (nova) nova.scrollTop = p;
    scrollTo({ top: y, behavior: "instant" as ScrollBehavior });
  }
  ucitajModel().then(() => osvjeziOkvir()).catch(() => {});

  /** Kratki nazivi rubova za pločice (puni su u RUBOVI). */
  const KRATKO_RUB: Record<Okvir["rub"], string> = { bez: "Bez ruba", "kocke-crvene": "Crvene kockice", "kocke-zelene": "Zelene kockice", "pruge-zelene": "Zelene pruge", "prugice-crvene": "Crvene prugice" };
  /** Mala A4 stranica s okvirom (isti SVG kao Ispis i PDF). */
  function minijatura(o: Okvir, klasa = "") {
    const d = h("span", { class: `z-mini ${klasa}`.trim() });
    d.innerHTML = okvirSvg(o);
    return d;
  }

  function okvirPloca(): HTMLElement {
    const gotov = GOTOVI.find((g) => isti(g.okvir, okvir))?.kod ?? (imaOkvir(okvir) ? "vlastiti" : "bez");
    const s = (izmjena: Partial<Okvir>) => normalizirajOkvir({ ...okvir, ...izmjena, kutovi: [...(izmjena.kutovi ?? okvir.kutovi)] });
    /** Pločica izbora: sličica + naziv. Nedopušten izbor je blijed, a klik pokaže zašto (postaviOkvir). */
    const plocica = (o: Okvir, sadrzaj: Node, naziv: string, odabrano: boolean, klasa = "") => {
      const zasto = odabrano ? "" : zastoNe(o);
      return h("button", { type: "button", class: `z-plocica ${klasa}${odabrano ? " on" : ""}${zasto ? " ne" : ""}`, title: zasto ? `${naziv}: ne može (klikni za razlog)` : naziv,
        "aria-pressed": odabrano ? "true" : "false", onclick: () => postaviOkvir(o) }, sadrzaj, h("span", {}, naziv));
    };
    const slika = (url: string) => h("img", { src: url, alt: "", loading: "lazy" });
    const zaKut = (i: number, u: Kutovi[number]) => { const kutovi = [...okvir.kutovi] as Kutovi; kutovi[i] = u; return s({ kutovi }); };
    return plocaEl = h("div", { class: "ploha z-okvir" },
      h("h3", {}, "Okvir za ispis", imaOkvir(okvir) ? h("span", { class: "blijedo" }, ` · ${GOTOVI.find((g) => g.kod === gotov)?.naziv ?? "vlastiti"}`) : null),
      obavijestOkvira ? h("div", { class: "z-obavijest", role: "alert" }, h("b", {}, "Okvir se ne može odabrati"), h("p", {}, obavijestOkvira),
        h("button", { type: "button", class: "gumb mali", onclick: () => { obavijestOkvira = ""; osvjeziPlocu(); } }, "U redu")) : null,
      imaOkvir(okvir) && !okvirStanje.dopusten ? h("p", { class: "z-obavijest" }, "Uz sadašnji sadržaj okvir bi smanjio slike, pa se ne ispisuje (ni u PDF-u). ", zastoNe(okvir)) : null,

      h("label", {}, "Gotovi okvir"),
      h("div", { class: "z-plocice stranice" },
        plocica(normalizirajOkvir(null), minijatura(normalizirajOkvir(null)), "Bez okvira", gotov === "bez"),
        ...GOTOVI.map((g) => plocica(structuredClone(g.okvir), minijatura(g.okvir), g.naziv, gotov === g.kod))),
      h("label", {}, "Rub"),
      h("div", { class: "z-plocice rubovi" }, ...(Object.keys(RUBOVI) as Okvir["rub"][]).map((r) =>
        plocica(s({ rub: r }), minijatura({ rub: r, masna: null, kutovi: [null, null, null, null] }), KRATKO_RUB[r], okvir.rub === r))),
      h("label", {}, "Mašna gore"),
      h("div", { class: "z-plocice ukrasi" },
        plocica(s({ masna: null }), h("i", { class: "z-prazno" }, "—"), "Bez mašne", !okvir.masna),
        ...(Object.keys(MASNE) as NonNullable<Okvir["masna"]>[]).map((m) => plocica(s({ masna: m }), slika(urlUkrasa(`masna-${m}`)), MASNE[m], okvir.masna === m))),
      okvir.masna ? h("label", { class: "z-kvacica", title: zastoNe(normalizirajOkvir({ ...okvir, velikaMasna: !okvir.velikaMasna })) || undefined },
        h("input", { type: "checkbox", checked: !!okvir.velikaMasna, onchange: () => postaviOkvir(normalizirajOkvir({ ...okvir, velikaMasna: !okvir.velikaMasna })) }),
        " Velika mašna (zadatak počinje niže)") : null,
      h("label", {}, "Ukrasi u kutovima"),
      ...KUTOVI.map((kut, i) => h("div", { class: "z-izbor-kuta" },
        h("b", {}, kut),
        h("div", { class: "z-plocice ukrasi" },
          plocica(zaKut(i, null), h("i", { class: "z-prazno" }, "—"), "Bez ukrasa", !okvir.kutovi[i]),
          ...(Object.keys(UKRASI) as NonNullable<Kutovi[number]>[]).map((u) => plocica(zaKut(i, u), slika(urlUkrasa(u)), UKRASI[u], okvir.kutovi[i] === u))))),
      h("p", { class: "sitno blijedo" }, "Okvir je samo na papiru (PDF i Ispis). Ukrasi u gornjim kutovima i mašna stavljaju naslov u sredinu. Blijedi izbori ne mogu uz ovaj zadatak (slike bi bile premale)."));
  }

  function osvjeziPlocu() { const stara = plocaEl; if (stara) bezSkoka(() => (stara as any).replaceWith(pogled === "okvir" ? okvirPloca() : ploca())); }

  function ploca(): HTMLElement {
    const upozorenja = upozorenjaSvih();
    const granice = BROJ_STAVKI[vrsta];
    const slovarica = vrsta === "listic" && !!(sadrzaj as Listic).slovarica;
    const poljeBroja = h("input", { type: "number", min: granice?.min ?? 1, max: granice?.max ?? 12, value: postavke.stavki, oninput: (e: Event) => (postavke.stavki = brojStavki(vrsta, (e.target as HTMLInputElement).value)) });
    return plocaEl = h("aside", { class: "z-ploca" },
      h("div", { class: "ploha z-polja" },
        h("label", {}, "Naslov"),
        h("input", { type: "text", value: naslov, maxLength: 200, placeholder: VRSTE[vrsta].naziv, oninput: (e: Event) => { naslov = (e.target as HTMLInputElement).value; oznaci(); } }),
        vrsta === "scena" ? null : h("label", {}, "Uputa djetetu"),
        vrsta === "scena" ? null : h("textarea", { rows: 2, maxLength: 400, value: uputa, oninput: (e: Event) => { uputa = (e.target as HTMLTextAreaElement).value; oznaci(); } }),
        h("label", {}, "Područje"),
        h("select", { onchange: (e: Event) => { podrucje = Number((e.target as HTMLSelectElement).value) || null; oznaci(); } },
          h("option", { value: "" }, "—"),
          ...p.podrucja.map((x) => h("option", { value: x.id, selected: x.id === podrucje }, x.naziv))),
        p.stilovi.length > 1 ? h("label", {}, "Slike") : null,
        p.stilovi.length > 1 ? h("select", { title: "Riječ bez slike u ovom stilu uzima sliku drugog stila.", onchange: (e: Event) => { postaviStil((e.target as HTMLSelectElement).value); oznaci(); osvjezi(); } },
          ...p.stilovi.map((x) => h("option", { value: x.kod, selected: x.kod === stil }, x.naziv))) : null,
        z.rjesavanja > 0 ? h("p", { class: "sitno blijedo" }, `Verzija ${z.aktivna_verzija} je rješavana ${z.rjesavanja}×: spremanje otvara novu verziju.`) : null),
      h("div", { class: "ploha z-okvir-sazetak" },
        h("b", {}, "Okvir za ispis"),
        h("div", { class: "z-okvir-sazetak-red" }, minijatura(okvir),
          h("span", {}, imaOkvir(okvir) ? GOTOVI.find((g) => isti(g.okvir, okvir))?.naziv ?? "Vlastiti" : "Bez okvira",
            imaOkvir(okvir) && !okvirStanje.dopusten ? h("small", { class: "z-greska-tekst" }, " (ne ispisuje se: slike bi bile premale)") : null)),
        h("button", { type: "button", class: "gumb mali", onclick: () => { pogled = "okvir"; history.replaceState(null, "", "#okvir"); osvjezi(); } }, "Odaberi okvir")),
      upozorenja.length
        ? h("div", { class: "ploha z-upozorenja" }, h("b", {}, `Upozorenja (${upozorenja.length})`),
          h("ul", {}, ...upozorenja.map((u) => h("li", {}, h("span", { class: "blijedo" }, `${u.gdje}: `), u.poruka))))
        : h("div", { class: "ploha z-upozorenja ok" }, "✓ Zadatak je ispravan."),
      VRSTE[vrsta].odnos || vrsta === "listic" || vrsta === "percepcija" || vrsta === "prvi_glas" || vrsta === "slogovi" || vrsta === "razvrstavanje" || vrsta === "koje_slovo" || vrsta === "pozicija_glasa" ? h("details", { class: "ploha z-slozi" },
        h("summary", {}, "Složi automatski iz kataloga"),
        slovarica ? h("p", { class: "sitno blijedo" }, "Ista slova, za svako nasumična riječ sa slikom koja počinje tim glasom.") : h("label", {}, `${granice?.naziv ?? "Broj redova"} (do ${granice?.max ?? 12})`), slovarica ? null : poljeBroja,
        vrsta === "slogovi" ? h("p", { class: "sitno blijedo" }, (sadrzaj as Slogovi).nacin === "duljina" ? "Pola kratkih (1–2 sloga), pola dugačkih (3 i više) riječi sa slikom." : (sadrzaj as Slogovi).nacin === "glasovi" ? "Podjednako riječi od 3 do 7 glasova; krugova koliko treba najduža." : "Podjednako riječi od 1 sloga do broja krugova; krugova koliko treba najduža.") : null,
        vrsta === "percepcija" ? h("p", { class: "sitno blijedo" }, "Nasumične riječi sa slikom, po jedna u redu.") : null,
        vrsta === "razvrstavanje" ? h("p", { class: "sitno blijedo" }, `${PRAVILA_RAZVRSTAVANJA[(sadrzaj as Razvrstavanje).pravilo].naziv}: nove oznake s dovoljno riječi sa slikom (brojevi susjedni), slike ravnomjerno po kategorijama.`) : null,
        vrsta === "koje_slovo" ? h("p", { class: "sitno blijedo" }, `Nasumični glasovi, svaki među ${(sadrzaj as KojeSlovo).grafema} slova (najprije slična: S, Š, Z…).`) : null,
        vrsta === "pozicija_glasa" ? h("p", { class: "sitno blijedo" }, `${(sadrzaj as PozicijaGlasa).glas ? `Glas ${(sadrzaj as PozicijaGlasa).glas}` : "Glas koji katalog ima na sve tri pozicije"}: slike podjednako s glasom na početku, u sredini i na kraju.`) : null,
        vrsta === "prvi_glas" ? h("p", { class: "sitno blijedo" }, `Nasumična slova s kola, svako s ${SLIKA_MIN} slika: 3–5 počinje tim glasom, ostale ne.`) : null,
        slovarica || vrsta === "percepcija" || vrsta === "prvi_glas" || vrsta === "slogovi" || vrsta === "razvrstavanje" || vrsta === "koje_slovo" || vrsta === "pozicija_glasa" ? null : h("label", { class: "z-kvacica" }, h("input", { type: "checkbox", checked: postavke.maxSlogova === 3, onchange: (e: Event) => (postavke.maxSlogova = (e.target as HTMLInputElement).checked ? 3 : 0) }), " Najviše 3 sloga"),
        slovarica || vrsta === "percepcija" || vrsta === "prvi_glas" || vrsta === "slogovi" || vrsta === "razvrstavanje" || vrsta === "koje_slovo" || vrsta === "pozicija_glasa" ? null : h("label", { class: "z-kvacica" }, h("input", { type: "checkbox", checked: postavke.samoSaSlikom, onchange: (e: Event) => (postavke.samoSaSlikom = (e.target as HTMLInputElement).checked) }), " Samo riječi sa slikom"),
        h("button", { type: "button", class: "gumb", onclick: () => {
          if (rijeciU(vrsta, sadrzaj).length && !confirm("Zamijeniti sadržaj novim prijedlogom?")) return;
          slozIznova(postavke.stavki);
          oznaci(); osvjezi();
        } }, "Složi")) : null);
  }

  const kartice = h("nav", { class: "z-kartice" });
  const tijelo = h("div", { class: "z-tijelo" });
  dodaj(korijen, kartice, tijelo);

  /** Pregled za dijete u novoj kartici: POST trenutnog nacrta (nespremljene izmjene se vide, ništa se ne sprema). */
  function dijeteRjesava() {
    // Samo za čitanje: spremljena verzija (GET), jer se izmjene ne spremaju ni ne šalju.
    if (samoCitanje) { open(`/admin/zadaci/${z.id}/dijete`, "_blank", "noopener"); return; }
    const f = h("form", { method: "post", action: `/admin/zadaci/${nacrt ? "novi" : z.id}/dijete`, target: "_blank", hidden: true },
      ...([["sadrzaj", JSON.stringify(sadrzaj)], ["naslov", naslov], ["uputa", uputa], ["vrsta", vrsta], ["stil", stil]] as const).map(([name, value]) => h("input", { type: "hidden", name, value })));
    dodaj(globalThis.document.body, f); f.submit(); f.remove();
  }

  // ---------- Zoom lista (Okvir, Ispis) ----------
  // null = „stane”: list (210 mm ≈ 794 px) se smanji na širinu svog stupca; inače zadano mjerilo.
  let mjerilo: number | null = null, trenutno = 1;
  const zoomTekst = h("span", {}, "Stane");
  function primijeniMjerilo() {
    const okvirEl = tijelo.querySelector<HTMLElement>(".a4-okvir");
    if (!okvirEl) return;
    const stane = Math.min(1, (okvirEl.clientWidth - 56) / 794);
    trenutno = mjerilo ?? Math.max(0.25, stane);
    okvirEl.querySelectorAll<HTMLElement>(".a4").forEach((a) => (a.style.zoom = String(trenutno)));
    zoomTekst.textContent = `${mjerilo === null ? "Stane · " : ""}${Math.round(trenutno * 100)} %`;
  }
  function zoom(d: number) { mjerilo = Math.min(2, Math.max(0.25, Math.round((trenutno + d) * 10) / 10)); primijeniMjerilo(); }
  addEventListener("resize", () => { if (pogled !== "uredi") primijeniMjerilo(); });

  function osvjezi() {
    zamijeni(kartice, 
      ...([["uredi", "Uredi"], ["okvir", "Okvir"], ["ispis", "Ispis"]] as const).map(([k, t]) =>
        h("button", { type: "button", class: `z-kartica${pogled === k ? " on" : ""}`, onclick: () => { pogled = k; history.replaceState(null, "", `#${k}`); osvjezi(); } }, t)),
      h("button", { type: "button", class: "z-kartica", title: "Otvara se u novoj kartici, s trenutnim (i nespremljenim) izmjenama", onclick: dijeteRjesava }, "Dijete rješava ↗"),
      h("span", { class: "z-razmak" }),
      pogled !== "uredi" ? h("label", { class: "z-kvacica" }, h("input", { type: "checkbox", checked: sRijecima, onchange: (e: Event) => { sRijecima = (e.target as HTMLInputElement).checked; osvjezi(); } }), " Riječi ispod slika") : null,
      pogled !== "uredi" ? h("span", { class: "z-zoom", role: "group", "aria-label": "Veličina lista" },
        h("button", { type: "button", class: "gumb mali", title: "Smanji list", onclick: () => zoom(-0.1) }, "−"),
        h("button", { type: "button", class: "gumb mali z-zoom-posto", title: "Klikni: list stane u širinu", onclick: () => { mjerilo = null; primijeniMjerilo(); } }, zoomTekst),
        h("button", { type: "button", class: "gumb mali", title: "Povećaj list", onclick: () => zoom(0.1) }, "+")) : null,
      pogled === "ispis" ? h("button", { type: "button", class: "gumb glavni mali", onclick: (e: Event) => preuzmiPdf(e) }, "Preuzmi PDF") : null,
      pogled === "ispis" ? h("button", { type: "button", class: "gumb mali", title: "Ista stranica uvećana na A3 (npr. abeceda za zid)", onclick: (e: Event) => preuzmiPdf(e, true) }, "PDF za A3") : null,
      pogled !== "uredi" ? h("button", { type: "button", class: "gumb mali", onclick: () => document.documentElement.requestFullscreen?.() }, "Cijeli zaslon") : null,
      stanjeEl, samoCitanje ? null : spremiGumb,
    );
    bezSkoka(() => {
      if (pogled === "uredi") zamijeni(tijelo, h("div", { class: "z-raspored" }, uredi(), ploca()));
      // Okvir: lijevo prava stranica (kao Ispis), desno izbor sa sličicama; svi kutovi su stalno otvoreni.
      else if (pogled === "okvir") zamijeni(tijelo, h("div", { class: "z-okvir-pogled" }, ispis(), okvirPloca()));
      else zamijeni(tijelo, ispis());
      // Mjerilo odmah (prije vraćanja pomaka), da visina lista ne skoči nakon crtanja.
      if (pogled !== "uredi") primijeniMjerilo();
    });
  }
  osvjezi();
}

// Za konzolu i testiranje ključa rime iz preglednika.
(globalThis as any).logomedoRima = { izvediRimu, brojSlogova };
