// Radni listić / bilježnica kao PDF, složen u pregledniku (pdf-lib + fontkit, isti pristup
// kao potvrda u energy.domovina.ai). Čista funkcija nad bajtovima fontova i slika: radi i
// u testu (node) i u pregledniku, bez dijaloga za ispis i bez mreže u trenutku slaganja.
//
// Raspored prati HTML ispis (/b/<slug>/ispis i pogled „Ispis" u editoru): A4, mjere u mm.
// Fontovi (Nunito 800/900, OFL) ugrađuju se kao podskup, pa hrvatska slova rade svugdje.

import { concatTransformationMatrix, degrees, LineCapStyle, popGraphicsState, pushGraphicsState, PDFDocument, rgb, type PDFFont, type PDFImage, type PDFPage } from "pdf-lib";
import { bojaSlova, obliciSlova, DVOSLOV, rasporedListica, rasporedSlovarice, type Izmjena } from "../zadaci/vrste.ts";
import fontkit from "@pdf-lib/fontkit";
import { prelomi } from "./sirine.ts";
import { TEME } from "../teme.ts";
import { GRANCICA } from "../ukrasi.ts";
import { podrucje, RUB_KARTICE, slojevi } from "../okviri.ts";
import { POZICIJA_KRUG, POZICIJA_RAZMAK, modPozicije, rasporedKojegSlova, rasporedPozicije, rasporedRazvrstavanja, type DokumentPdf, type SlikaPdf, type StranicaPdf } from "./model.ts";
import { OZNAKA, SPREMNICI, SPREMNIK_VB, spremnikOblik, velicinaOznake } from "../spremnici.ts";
import { nacrtajSvg, omjer } from "./svg.ts";
import { razbacanaSlova } from "../zadaci/slusanje.ts";

/** `znak`: Andika (font za početno čitanje) za slova i brojke iz kataloga znakova; bez njega znak ide naslovnim fontom. */
/** `ukras`: font naslova slovarice (StranicaPdf.fontNaslova), samo kad ga dokument traži. */
export interface FontoviPdf { tekst: Uint8Array; naslov: Uint8Array; znak?: Uint8Array; ukras?: Uint8Array }
/** Slika po URL-u: JPEG ili PNG bajtovi (preglednik ih prije smanji, vidi preglednik.ts). */
export type SlikePdf = Map<string, Uint8Array>;

const MM = 72 / 25.4;
const A4 = { w: 210, h: 297 };
const TINTA = rgb(0x1d / 255, 0x19 / 255, 0x14 / 255);
const BLIJEDO = rgb(0x9a / 255, 0x90 / 255, 0x7f / 255);
const BEZ = rgb(0x5c / 255, 0x53 / 255, 0x45 / 255);
const BIJELO = rgb(1, 1, 1);
const hex = (h: string) => { const c = parseInt(h.slice(1), 16); return rgb((c >> 16) / 255, ((c >> 8) & 255) / 255, (c & 255) / 255); };
const CRNO = rgb(0, 0, 0);
/** Podloga ponuđenih slika u uparivanju: dovoljno svijetla da se na crno-bijelom pisaču vidi kao blaga siva. */
const LADICA = rgb(0xf1 / 255, 0xee / 255, 0xe8 / 255);
const LADICA_RUB = rgb(0xb5 / 255, 0xad / 255, 0x9f / 255);

/** Crtanje u mm s ishodištem gore lijevo (pdf-lib ima točke i ishodište dolje lijevo). */
class Platno {
  page: PDFPage;
  private f: { tekst: PDFFont; naslov: PDFFont; znak: PDFFont; ukras: PDFFont };
  constructor(page: PDFPage, f: { tekst: PDFFont; naslov: PDFFont; znak: PDFFont; ukras: PDFFont }) { this.page = page; this.f = f; }
  X = (mm: number) => mm * MM;
  Y = (mm: number) => (A4.h - mm) * MM;

  sirinaZnaka(t: string, pt: number) { return this.f.znak.widthOfTextAtSize(t, pt) / MM; }
  sirina(t: string, pt: number, naslov: boolean | "ukras" = false) { return (naslov === "ukras" ? this.f.ukras : naslov ? this.f.naslov : this.f.tekst).widthOfTextAtSize(t, pt) / MM; }

  /** Tekst centriran oko `cx`; `y` je vrh retka. Vraća visinu u mm. */
  tekst(t: string, cx: number, y: number, pt: number, o: { naslov?: boolean | "ukras"; boja?: ReturnType<typeof rgb>; sirina?: number; poravnanje?: "c" | "l" | "d" } = {}) {
    const font = o.naslov === "ukras" ? this.f.ukras : o.naslov ? this.f.naslov : this.f.tekst;
    const redovi = o.sirina ? prelomi(t, (s) => this.sirina(s, pt, o.naslov), o.sirina) : [t];
    const razmak = (pt * 1.25) / MM;
    redovi.forEach((r, i) => {
      const w = this.sirina(r, pt, o.naslov);
      const x = o.poravnanje === "l" ? cx : o.poravnanje === "d" ? cx - w : cx - w / 2;
      // Osnovna crta je ~0.8 visine fonta ispod vrha retka.
      this.page.drawText(r, { x: this.X(x), y: this.Y(y + i * razmak + (pt * 0.95) / MM), size: pt, font, color: o.boja ?? TINTA });
    });
    return redovi.length * razmak;
  }

  /** Zaobljeni pravokutnik (x, y gore lijevo, mm). */
  okvir(x: number, y: number, w: number, h: number, r: number, debljinaPt: number, boja = BIJELO, rub = CRNO) {
    const d = `M${r} 0 H${w - r} Q${w} 0 ${w} ${r} V${h - r} Q${w} ${h} ${w - r} ${h} H${r} Q0 ${h} 0 ${h - r} V${r} Q0 0 ${r} 0 Z`;
    this.page.drawSvgPath(d, { x: this.X(x), y: this.Y(y), scale: MM, color: boja, borderColor: rub, borderWidth: debljinaPt / MM });
  }

  /** Puna strelica udesno od x1 do x2 na visini y (mm): crta i trokutasti vrh. */
  strelica(x1: number, y: number, x2: number, debljinaPt: number) {
    const vrh = 5, pola = 3.6;
    this.page.drawLine({ start: { x: this.X(x1), y: this.Y(y) }, end: { x: this.X(x2 - vrh + 0.5), y: this.Y(y) }, thickness: debljinaPt, color: CRNO, lineCap: LineCapStyle.Round });
    this.page.drawSvgPath(`M0 ${-pola} L${vrh} 0 L0 ${pola} Z`, { x: this.X(x2 - vrh), y: this.Y(y), scale: MM, color: CRNO });
  }


  crta(x1: number, y: number, x2: number) {
    this.page.drawLine({ start: { x: this.X(x1), y: this.Y(y) }, end: { x: this.X(x2), y: this.Y(y) }, thickness: 0.75, color: CRNO });
  }

  tocka(cx: number, cy: number, r: number) {
    this.page.drawCircle({ x: this.X(cx), y: this.Y(cy), size: r * MM, color: CRNO });
  }

  /**
   * Znak (slovo, brojka) centriran u (cx, cy) mm, s izmjenom kao u `izmjenaCss`: zrcalo i okreti su
   * matrica oko središta (pdf-lib drawText ne zna zrcaliti), siva je ionako crna. `kutCss` je zakret u
   * stupnjevima kao CSS `rotate()` (u smjeru kazaljke; u PDF-u os y gleda gore, pa se oduzima).
   */
  znak(t: string, cx: number, cy: number, pt: number, izmjena: Izmjena = "", kutCss = 0, boja = TINTA) {
    const X = this.X(cx), Y = this.Y(cy);
    const kut = (izmjena === "naopako" ? Math.PI : izmjena === "lijevo" ? Math.PI / 2 : izmjena === "desno" ? -Math.PI / 2 : 0) - (kutCss * Math.PI) / 180;
    const sx = (izmjena === "zrcalo" ? -1 : 1) * (izmjena === "mala" ? 0.68 : 1), sy = izmjena === "mala" ? 0.68 : 1;
    const c = Math.cos(kut), s = Math.sin(kut);
    // M = T(X,Y) · R(kut) · S(sx,sy) · T(-X,-Y)
    const a = c * sx, b = s * sx, cc = -s * sy, d = c * sy;
    this.page.pushOperators(pushGraphicsState(), concatTransformationMatrix(a, b, cc, d, X - a * X - cc * Y, Y - b * X - d * Y));
    const w = this.f.znak.widthOfTextAtSize(t, pt);
    // Osnovna crta tako da je visina velikog slova (~0.7 pt) centrirana oko cy.
    this.page.drawText(t, { x: X - w / 2, y: Y - pt * 0.35, size: pt, font: this.f.znak, color: boja });
    this.page.pushOperators(popGraphicsState());
  }

  slika(img: PDFImage, x: number, y: number, w: number, h: number, izmjena: Izmjena = "") {
    const m = smjestiSliku(img.width, img.height, { x: this.X(x), y: this.Y(y + h), w: w * MM, h: h * MM }, izmjena);
    this.page.drawImage(img, { ...m, rotate: degrees(m.kut) });
  }
}

/**
 * Gdje pdf-lib crta sliku da bude kao `object-fit: contain` + CSS transform iz `izmjenaCss`:
 * okrenuta/zrcaljena oko središta okvira. Okvir je u PDF točkama (x, y = donji lijevi kut).
 * pdf-lib crta jedinični kvadrat kroz translate → rotate → scale, pa se početak računa iz
 * središta. CSS rotate(90deg) ide u smjeru kazaljke, a PDF kut suprotno (os y gleda gore).
 */
export function smjestiSliku(sirina: number, visina: number, o: { x: number; y: number; w: number; h: number }, izmjena: Izmjena = "") {
  const kut = izmjena === "naopako" ? 180 : izmjena === "lijevo" ? 90 : izmjena === "desno" ? -90 : 0;
  const okomito = kut !== 0 && kut !== 180;
  let k = okomito ? Math.min(o.w / visina, o.h / sirina) : Math.min(o.w / sirina, o.h / visina);
  if (izmjena === "mala") k *= 0.68;
  const sw = sirina * k * (izmjena === "zrcalo" ? -1 : 1), sh = visina * k;
  const r = (kut * Math.PI) / 180, cos = Math.round(Math.cos(r)), sin = Math.round(Math.sin(r));
  const cx = o.x + o.w / 2, cy = o.y + o.h / 2;
  return { x: cx - (cos * sw - sin * sh) / 2, y: cy - (sin * sw + cos * sh) / 2, width: sw, height: sh, kut };
}

export { prelomi } from "./sirine.ts";

/** A4 PDF na A3: svaka stranica uvećana √2 puta (A3 je točno A4 × √2), vektori i tekst ostaju oštri. */
export async function uA3(a4: Uint8Array): Promise<Uint8Array> {
  const izvor = await PDFDocument.load(a4);
  const pdf = await PDFDocument.create();
  pdf.setTitle(izvor.getTitle() ?? "");
  pdf.setCreator("logomedo.com");
  pdf.setProducer("logomedo.com");
  pdf.setLanguage("hr");
  const k = Math.SQRT2;
  const stranice = await pdf.embedPages(izvor.getPages());
  for (const s of stranice) pdf.addPage([A4.h * MM, A4.h * k * MM]).drawPage(s, { x: 0, y: 0, xScale: k, yScale: k });
  return pdf.save();
}

export async function napraviPdf(dok: DokumentPdf, slike: SlikePdf, fontovi: FontoviPdf): Promise<Uint8Array> {
  const pdf = await PDFDocument.create();
  pdf.registerFontkit(fontkit);
  pdf.setTitle(dok.naslov);
  pdf.setCreator("logomedo.com");
  pdf.setProducer("logomedo.com");
  pdf.setLanguage("hr");
  const f = {
    tekst: await pdf.embedFont(fontovi.tekst, { subset: true }),
    naslov: await pdf.embedFont(fontovi.naslov, { subset: true }),
  };
  const sF = { ...f, znak: fontovi.znak ? await pdf.embedFont(fontovi.znak, { subset: true }) : f.naslov,
    ukras: fontovi.ukras ? await pdf.embedFont(fontovi.ukras, { subset: true }) : f.naslov };

  // Svaka slika se ugrađuje jednom, koliko god se puta pojavila.
  const ugradene = new Map<string, PDFImage | null>();
  const ugradi = async (url: string | null) => {
    if (!url) return null;
    if (ugradene.has(url)) return ugradene.get(url)!;
    const b = slike.get(url);
    let img: PDFImage | null = null;
    if (b) {
      try { img = b[0] === 0x89 ? await pdf.embedPng(b) : await pdf.embedJpg(b); } catch { img = null; }
    }
    ugradene.set(url, img);
    return img;
  };

  // Okvir zadatka (okviri.ts): uzorak, bijela kartica i ukrasi ispod svega na stranici.
  const okvir = slojevi(dok.okvir);
  const nacrtajOkvir = async (p: Platno) => {
    for (const r of okvir.uzorak)
      p.page.drawRectangle({ x: p.X(r.x), y: p.Y(r.y + r.h), width: r.w * MM, height: r.h * MM, color: hex(r.boja), opacity: r.prozirnost });
    if (okvir.kartica) { const k = okvir.kartica; p.okvir(k.x, k.y, k.w, k.h, k.r, 1, BIJELO, hex(RUB_KARTICE)); }
    for (const sl of okvir.slike) { const img = await ugradi(sl.url); if (img) p.slika(img, sl.x, sl.y, sl.w, sl.h); }
  };
  const nova = () => {
    const p = new Platno(pdf.addPage([A4.w * MM, A4.h * MM]), sF);
    if (dok.ukrasi) {
      const k = 34, r = 4;
      for (const [x, y, zx, zy] of [[r, r, false, false], [A4.w - r - k, r, true, false], [r, A4.h - r - k, false, true], [A4.w - r - k, A4.h - r - k, true, true]] as const)
        nacrtajSvg(p.page, GRANCICA, { x: p.X(x), y: p.Y(y), sirina: k * MM, zrcaliX: zx, zrcaliY: zy });
    }
    return p;
  };
  const podnozje = (p: Platno, poravnanje: "c" | "d") =>
    p.tekst(dok.podnozje, poravnanje === "c" ? A4.w / 2 : A4.w - 15, A4.h - 10, 8, { boja: BLIJEDO, poravnanje });

  /** Slika u okviru s natpisom ispod; `y` je vrh okvira, `s` stranica kvadrata. Vraća ukupnu visinu. */
  const slikaUOkviru = async (p: Platno, sl: SlikaPdf, x: number, y: number, s: number, debljinaPt = 1.1) => {
    p.okvir(x, y, s, s, 4, debljinaPt);
    const img = await ugradi(sl.url);
    if (img) p.slika(img, x + 2, y + 2, s - 4, s - 4, sl.izmjena);
    else if (sl.napisano) {
      // Napisana riječ: Andika, što veća da stane u okvir (do ~30 % stranice okvira).
      let pt = (s * MM) * 0.3;
      while (pt > 8 && p.sirinaZnaka(sl.rijec, pt) > s - 6) pt -= 0.5;
      p.znak(sl.rijec, x + s / 2, y + s / 2, pt, sl.izmjena);
    } else if (sl.znak) {
      // Znak ispunjava okvir: oko 55 % visine, manje za dvoslove (DŽ) i više znakova.
      let pt = (s * MM) * (sl.rijec.length > 1 ? 0.42 : 0.6);
      while (pt > 10 && p.sirinaZnaka(sl.rijec, pt) > s - 6) pt -= 1;
      p.znak(sl.rijec, x + s / 2, y + s / 2, pt, sl.izmjena);
    } else {
      // Bez slike: riječ u okviru, smanjena da stane.
      let pt = 14;
      while (pt > 7 && p.sirina(sl.rijec, pt, true) > s - 5) pt -= 0.5;
      p.tekst(sl.rijec, x + s / 2, y + s / 2 - pt / MM / 1.6, pt, { naslov: true, boja: BEZ });
    }
    if (!sl.natpis) return s;
    let pt = 12;
    while (pt > 7 && p.sirina(sl.natpis, pt) > s + 4) pt -= 0.5;
    p.tekst(sl.natpis, x + s / 2, y + s + 1.5, pt);
    return s + 1.5 + (pt * 1.25) / MM;
  };
  const natpisa = (sl: SlikaPdf[]) => (sl.some((x) => x.natpis) ? 7 : 0);

  // ---------- Naslovnica bilježnice ----------
  if (dok.naslovnica) {
    const p = nova();
    const n = dok.naslovnica;
    let y = 28;
    y += p.tekst(n.naslov, A4.w / 2, y, 34, { naslov: true, sirina: 150 }) + 6;
    y += p.tekst(n.uputa, A4.w / 2, y, 14, { sirina: 150 }) + 8;
    const ime = A4.h - 14 - 10;
    const t = TEME[n.tema ?? "bozic"];
    const svg = t.ukras(n.lampica, { zaIspis: true });
    const visina = Math.min(175, ime - 8 - y);
    const sirina = visina / omjer(svg);
    nacrtajSvg(p.page, svg, { x: p.X(A4.w / 2 - sirina / 2), y: p.Y(y + (ime - 8 - y - visina) / 2), sirina: sirina * MM, klase: t.ispisStil });
    imeCrta(p, A4.w / 2, ime, 80, 13, true);
    podnozje(p, "c");
  }

  function imeCrta(p: Platno, x: number, y: number, duljina: number, pt: number, centrirano: boolean) {
    const oznaka = "Ime:";
    const w = p.sirina(oznaka, pt) + 2 + duljina;
    const x0 = centrirano ? x - w / 2 : x;
    p.tekst(oznaka, x0, y, pt, { poravnanje: "l" });
    p.crta(x0 + p.sirina(oznaka, pt) + 2, y + (pt * 1.1) / MM, x0 + w);
  }

  // ---------- Stranice zadataka ----------
  for (const s of dok.stranice) {
    const p = nova();
    // Bilježnica (grančice) ima svoje mjere; samostalan zadatak prostor iz okvira (bez okvira: 15 mm).
    const o = podrucje(dok.okvir);
    if (dok.okvir) await nacrtajOkvir(p);
    const L = dok.ukrasi ? 20 : o.L, D = A4.w - L;
    let y = dok.ukrasi ? 22 : o.vrh;
    // Ukrasi u gornjim kutovima ili mašna: zaglavlje u sredini, uže od kutova.
    const sredina = !dok.ukrasi && o.sredina, uze = 140;
    const fn = s.fontNaslova && fontovi.ukras ? "ukras" : true;
    if (s.naslov) y += sredina
      ? p.tekst(s.naslov, A4.w / 2, y, 22, { naslov: fn, sirina: uze }) + 1
      : s.naslovSredina ? p.tekst(s.naslov, A4.w / 2, y, 22, { naslov: fn, sirina: D - L }) + 1
      : p.tekst(s.naslov, L, y, 22, { naslov: fn, poravnanje: "l", sirina: D - L }) + 1;
    if (s.uputa) {
      y += dok.ukrasi
        ? p.tekst(s.uputa, A4.w / 2, y, 17, { naslov: true, sirina: D - L - 24 })
        : sredina ? p.tekst(s.uputa, A4.w / 2, y + 1, 13, { sirina: uze }) + 1
        : s.naslovSredina ? p.tekst(s.uputa, A4.w / 2, y + 1, 13, { sirina: D - L }) + 1
        : p.tekst(s.uputa, L, y + 1, 13, { poravnanje: "l", sirina: D - L }) + 1;
    }
    if (s.ime) { sredina ? imeCrta(p, A4.w / 2, y + 4, 70, 11, true) : imeCrta(p, L, y + 4, 70, 11, false); y += 10; }
    y += 8;
    const dno = dok.ukrasi ? A4.h - 22 : o.dno;
    await tijelo(p, s, L, D, y, dno);
    if (dok.okvir) p.tekst(dok.podnozje, A4.w / 2, o.podnozjeY, 8, { boja: BLIJEDO });
    else podnozje(p, dok.ukrasi ? "c" : "d");
  }

  async function tijelo(p: Platno, s: StranicaPdf, L: number, D: number, vrh: number, dno: number) {
    const t = s.tijelo;
    const W = D - L, H = dno - vrh;
    // Redovi raspoređeni po visini kao `justify-content: space-around`.
    const raspodijeli = (n: number, visinaReda: number, max: number) => {
      const razmak = Math.min(max, (H - n * visinaReda) / n);
      const pocetak = vrh + (H - n * (visinaReda + razmak)) / 2 + razmak / 2;
      return Array.from({ length: n }, (_, i) => pocetak + i * (visinaReda + razmak));
    };

    if (t.vrsta === "odabir") {
      // Zadana slika (debeli okvir) → strelica → tri ponuđene u zajedničkoj sivoj podlozi („jedna od ovih”).
      const z = 38, s3 = 30, g = 5, c = 13, pad = 3.5;
      const ladica = 2 * pad + 3 * s3 + 2 * g;
      const sirinaReda = z + g + c + g + ladica;
      const x0 = L + (W - sirinaReda) / 2;
      const nat = natpisa(t.redovi.flatMap((r) => [r.zadana, ...r.ponudeno]));
      const ys = raspodijeli(t.redovi.length, z + nat, 30);
      for (const [i, r] of t.redovi.entries()) {
        const y = ys[i];
        await slikaUOkviru(p, r.zadana, x0, y, z, 2.5);
        p.strelica(x0 + z + g, y + z / 2, x0 + z + g + c, 2.75);
        const lx = x0 + z + 2 * g + c, ly = y + (z - s3) / 2 - pad;
        p.okvir(lx, ly, ladica, s3 + 2 * pad + nat, 6, 0.75, LADICA, LADICA_RUB);
        for (const [j, sl] of r.ponudeno.entries()) await slikaUOkviru(p, sl, lx + pad + j * (s3 + g), ly + pad, s3);
      }
    }

    if (t.vrsta === "uljez") {
      const s4 = 37;
      const razmak = (W - 4 * s4) / 3;
      const ys = raspodijeli(t.redovi.length, s4 + natpisa(t.redovi.flat()), 25);
      for (const [i, red] of t.redovi.entries())
        for (const [j, sl] of red.entries()) await slikaUOkviru(p, sl, L + j * (s4 + razmak), ys[i], s4);
    }

    if (t.vrsta === "percepcija") {
      // Do 6 slika u redu: kvadrat se smanji da stane, red je centriran.
      const g = 5;
      const ys = raspodijeli(t.redovi.length, 37, 25);
      for (const [i, red] of t.redovi.entries()) {
        const s = Math.min(37, (W - (red.length - 1) * g) / red.length);
        const x0 = L + (W - (red.length * s + (red.length - 1) * g)) / 2;
        for (const [j, sl] of red.entries()) await slikaUOkviru(p, sl, x0 + j * (s + g), ys[i] + (37 - s) / 2, s);
      }
    }

    if (t.vrsta === "prvi_glas") {
      // Slovo u krugu gore, ispod mreža 4 ili 5 stupaca (12 → 4 × 3, 13–15 → 5 × 3).
      const r = 15;
      p.page.drawCircle({ x: p.X(L + W / 2), y: p.Y(vrh + r), size: r * MM, color: BIJELO, borderColor: CRNO, borderWidth: 2.5 });
      const pt = t.slovo.length > 1 ? 40 : 50;
      p.tekst(t.slovo, L + W / 2, vrh + r - (pt * 0.62) / MM, pt, { naslov: true });
      const stupaca = t.slike.length > 12 ? 5 : 4, redova = Math.ceil(t.slike.length / stupaca);
      const g = 6, y0 = vrh + 2 * r + 10;
      const s = Math.min((W - (stupaca - 1) * g) / stupaca, (dno - y0 - (redova - 1) * g) / redova, 38);
      const x0 = L + (W - (stupaca * s + (stupaca - 1) * g)) / 2;
      for (const [i, sl] of t.slike.entries())
        await slikaUOkviru(p, sl, x0 + (i % stupaca) * (s + g), y0 + Math.floor(i / stupaca) * (s + g), s);
    }

    if (t.vrsta === "povezivanje") {
      const n = Math.max(t.lijevo.length, t.desno.length, 1);
      const nat = natpisa([...t.lijevo, ...t.desno]);
      const s = Math.min(40, (H - 6 * (n - 1)) / n - nat);
      const ys = raspodijeli(n, s + nat, 25);
      const xl = L + 8, xd = D - 8 - s;
      for (const [i, sl] of t.lijevo.entries()) { await slikaUOkviru(p, sl, xl, ys[i], s); p.tocka(xl + s + 6, ys[i] + s / 2, 2); }
      for (const [i, sl] of t.desno.entries()) { await slikaUOkviru(p, sl, xd, ys[i], s); p.tocka(xd - 6, ys[i] + s / 2, 2); }
    }

    if (t.vrsta === "scena") {
      // Pozadina gore preko cijele širine, slike ispod u redovima po 5 (dijete zaokružuje).
      const poRedu = Math.min(5, Math.max(1, t.gumbi.length));
      const redova = Math.ceil(t.gumbi.length / poRedu);
      const g = 5, s5 = Math.min(32, (W - (poRedu - 1) * g) / poRedu);
      const nat = natpisa(t.gumbi);
      const visinaGumba = redova * (s5 + nat) + Math.max(0, redova - 1) * g;
      const hp = Math.max(60, H - visinaGumba - 8);
      const img = await ugradi(t.pozadina);
      if (img) {
        const k = Math.min(W / img.width, hp / img.height);
        const iw = img.width * k, ih = img.height * k;
        p.okvir(L + (W - iw) / 2, vrh, iw, ih, 3, 1.5);   // okvir puni bijelo, pa slika preko
        p.slika(img, L + (W - iw) / 2, vrh, iw, ih);
      } else p.okvir(L, vrh, W, hp, 3, 1.5);
      const y0 = vrh + (img ? Math.min(hp, (img.height * Math.min(W / img.width, hp / img.height))) : hp) + 8;
      for (const [i, sl] of t.gumbi.entries()) {
        const red = Math.floor(i / poRedu), u = Math.min(poRedu, t.gumbi.length - red * poRedu);
        const x0 = L + (W - (u * s5 + (u - 1) * g)) / 2;
        await slikaUOkviru(p, sl, x0 + (i % poRedu) * (s5 + g), y0 + red * (s5 + nat + g), s5);
      }
    }

    if (t.vrsta === "razvrstavanje") {
      // Slike gore, spremnici dolje (točka iznad svakoga), sve centrirano; između je mjesto za crte.
      const r = rasporedRazvrstavanja(t.slike.length, t.kategorije.length, W, H);
      const visina = r.redova * r.s + (r.redova - 1) * r.g + r.G + r.S;
      const y0 = vrh + Math.max(0, (H - visina) / 2);
      const x0 = L + (W - (r.stupaca * r.s + (r.stupaca - 1) * r.g)) / 2;
      for (const [i, sl] of t.slike.entries()) {
        const red = Math.floor(i / r.stupaca), u = Math.min(r.stupaca, t.slike.length - red * r.stupaca);
        const x = x0 + ((r.stupaca - u) * (r.s + r.g)) / 2 + (i % r.stupaca) * (r.s + r.g), y = y0 + red * (r.s + r.g);
        await slikaUOkviru(p, sl, x, y, r.s);
      }
      const ys = y0 + r.redova * r.s + (r.redova - 1) * r.g + r.G;
      const xs = L + (W - (t.kategorije.length * r.S + (t.kategorije.length - 1) * r.gs)) / 2;
      for (const [i, k] of t.kategorije.entries()) {
        const x = xs + i * (r.S + r.gs);
        // Slika iz Vertexa (public/spremnici); ako ne stigne, vektorski oblik s istim krugom.
        const img = await ugradi(SPREMNICI[t.tema].src);
        const o = img ? SPREMNICI[t.tema].oznaka : OZNAKA;
        if (img) p.slika(img, x, ys, r.S, r.S);
        else nacrtajSvg(p.page, spremnikOblik(t.tema), { x: p.X(x), y: p.Y(ys), sirina: r.S * MM });
        const k1 = r.S / SPREMNIK_VB;
        p.znak(k, x + o.cx * k1, ys + o.cy * k1, velicinaOznake(k, o.r) * k1 * MM);
        p.tocka(x + r.S / 2, ys - 3, 1.6);
      }
    }

    if (t.vrsta === "koje_slovo") {
      // Okviri jedan ispod drugoga, slova razbacana kao na ekranu (isti ključ), crna Andika; broj u kutu.
      // Na dnu sitno za logopeda koji glas izgovara za koji okvir.
      const r = rasporedKojegSlova(t.okviri.length, W, H);
      for (const [i, o] of t.okviri.entries()) {
        const y = vrh + i * (r.h + r.g);
        p.okvir(L, y, W, r.h, 5, 1.1);
        p.tekst(`${o.broj}.`, L + 3, y + 2, 9, { boja: BLIJEDO, poravnanje: "l" });
        const z = razbacanaSlova(o.slova.length, o.kljuc, W, r.h);
        o.slova.forEach((sl, j) => p.znak(sl, L + z.mjesta[j].x, y + z.mjesta[j].y, z.velicina * MM, "", z.mjesta[j].kut));
      }
      p.tekst(`Za logopeda: ${t.okviri.map((o) => `${o.broj}. ${o.glas}`).join(" · ")}`, L, dno - 5, 8, { boja: BLIJEDO, poravnanje: "l" });
    }

    if (t.vrsta === "pozicija_glasa") {
      // Mreža slika (bez natpisa), ispod svake tri prazna kruga: početak, sredina, kraj riječi.
      // Jedan glas: slovo veliko prije slika; više glasova: slovo iznad svake slike (Andika, kao znakovi).
      const r = rasporedPozicije(t.slike.length, t.stupaca, W, H, modPozicije(t));
      const x0 = L + (W - (t.stupaca * r.s + (t.stupaca - 1) * r.gx)) / 2, rk = POZICIJA_KRUG / 2;
      if (t.slovo && !t.slova?.length) p.znak(t.slovo, L + W / 2, vrh + r.gore / 2 - 2, 62);
      for (const [i, sl] of t.slike.entries()) {
        const x = x0 + (i % t.stupaca) * (r.s + r.gx), y = vrh + r.gore + r.iznad + Math.floor(i / t.stupaca) * (r.s + r.kr + r.g + r.iznad);
        if (t.slova?.[i]) p.znak(t.slova[i], x + r.s / 2, y - r.iznad / 2 - 0.5, 24);
        await slikaUOkviru(p, sl, x, y, r.s);
        for (let k = -1; k <= 1; k++)
          p.page.drawCircle({ x: p.X(x + r.s / 2 + k * (POZICIJA_KRUG + POZICIJA_RAZMAK)), y: p.Y(y + r.s + 3 + rk), size: rk * MM, color: BIJELO, borderColor: CRNO, borderWidth: 1.4 });
      }
    }

    if (t.vrsta === "slogovi") {
      // Legenda bojica: krug u boji (crveni = dugačka, plavi = kratka), kao trag kojim dijete zaokruži sliku.
      let y0 = vrh;
      if (t.legenda) {
        const pt = 13, d = 9;
        const sirine = t.legenda.map((x) => d + 3 + p.sirina(x.naziv, pt));
        let x = L + (W - sirine.reduce((a, b) => a + b, 0) - 14 * (sirine.length - 1)) / 2;
        for (const [i, l] of t.legenda.entries()) {
          const c = parseInt(l.boja.slice(1), 16);
          p.page.drawCircle({ x: p.X(x + d / 2), y: p.Y(y0 + 3), size: (d / 2 - 0.9) * MM, borderColor: rgb((c >> 16) / 255, ((c >> 8) & 255) / 255, (c & 255) / 255), borderWidth: 1.8 * MM });
          p.tekst(l.naziv, x + d + 3, y0 + 1.2, pt, { poravnanje: "l" });
          x += sirine[i] + 14;
        }
        y0 += 14;
      }
      const stupaca = t.krugova ? 3 : 4, redova = Math.max(1, Math.ceil(t.slike.length / stupaca));
      // Krugovi u jednom redu dok stanu (do 4 pune veličine), inače u dva reda.
      const redKrugova = t.krugova * 10.5 - 2.5 <= 46 ? 1 : 2, poRedu = Math.ceil(t.krugova / redKrugova);
      const nat = natpisa(t.slike), kr = t.krugova ? (redKrugova === 1 ? 12 : 21) : 0, g = t.krugova ? 9 : 6;
      const s = Math.min((W - (stupaca - 1) * g) / stupaca, (dno - y0 - (redova - 1) * g) / redova - nat - kr, t.krugova ? 46 : 44);
      const x0 = L + (W - (stupaca * s + (stupaca - 1) * g)) / 2;
      for (const [i, sl] of t.slike.entries()) {
        const x = x0 + (i % stupaca) * (s + g), y = y0 + Math.floor(i / stupaca) * (s + nat + kr + g);
        const h = await slikaUOkviru(p, sl, x, y, s);
        const razmak = 2.5, r = Math.min(4, (s - (poRedu - 1) * razmak) / (2 * poRedu));
        for (let k = 0; k < t.krugova; k++) {
          const red = Math.floor(k / poRedu), uRedu = Math.min(poRedu, t.krugova - red * poRedu), j = k % poRedu;
          const ukupno = uRedu * 2 * r + (uRedu - 1) * razmak;
          p.page.drawCircle({ x: p.X(x + (s - ukupno) / 2 + r + j * (2 * r + razmak)), y: p.Y(y + h + 3 + r + red * (2 * r + 2)), size: r * MM, color: BIJELO, borderColor: CRNO, borderWidth: 1.4 });
        }
      }
    }

    if (t.vrsta === "listic" && t.slovarica) {
      // Slovarica (vrste.ts rasporedSlovarice): kartica s rubom, slovo lijevo, slika desno, riječ dolje.
      // Slovo se crta poslije slike, pa dvoslov (DŽ) koji zađe u sliku ne prekrije njezina bijela podloga.
      const r = rasporedSlovarice(t.kartice.length, W, H, t.kartice.some((k) => k.tekst));
      const y0 = vrh + Math.max(0, (H - r.redova * r.h - (r.redova - 1) * r.g) / 2);
      for (const [i, k] of t.kartice.entries()) {
        const x = L + (i % r.stupaca) * (r.w + r.g), y = y0 + Math.floor(i / r.stupaca) * (r.h + r.g);
        p.okvir(x, y, r.w, r.h, 3, 0.8, BIJELO, LADICA_RUB);
        const img = k.slika ? await ugradi(k.slika.url) : null;
        if (img) p.slika(img, r.gore ? x + (r.w - r.s) / 2 : x + r.w - r.s - 1.5, y + r.sy, r.s, r.s, k.slika!.izmjena);
        if (k.slovo) {
          const boja = hex(bojaSlova(i, t.boja)), oblici = obliciSlova(k.slovo, t.oblik);
          // Visina velikog slova ~0.7 pt; dvoslovi (DŽ, LJ, NJ) manji, a i oni do pola kartice.
          let pt = (r.v / 0.7) * MM * (k.slovo.length > 1 ? DVOSLOV : 1);
          const razmak = (q: number) => (q * 0.7) / MM * 0.3;
          const sirinaReda = (q: number) => oblici.reduce((a, o) => a + p.sirinaZnaka(o, q), 0) + razmak(q) * (oblici.length - 1);
          while (pt > 8 && (r.gore ? sirinaReda(pt) > r.w - 4 : oblici.some((o) => p.sirinaZnaka(o, pt) > r.w * 0.5))) pt -= 0.5;
          const v = (pt * 0.7) / MM;
          if (r.gore) {
            // Bez riječi: slova u redu gore lijevo, veliko pa malo.
            let lx = x + 2;
            for (const o of oblici) { const sw = p.sirinaZnaka(o, pt); p.znak(o, lx + sw / 2, y + 2 + v / 2, pt, "", 0, boja); lx += sw + razmak(pt); }
          } else {
            // Veliko pa malo; samo jedno je okomito na sredini mjesta za oba.
            const sredine = oblici.length > 1 ? [v / 2, v * 1.55 + v / 2] : [v * 1.275];
            oblici.forEach((o, j) => p.znak(o, x + 2 + p.sirinaZnaka(o, pt) / 2, y + 2 + sredine[j], pt, "", 0, boja));
          }
        }
        if (k.tekst) {
          let pt = 10;
          while (pt > 6 && p.sirina(k.tekst, pt) > r.w - 3) pt -= 0.5;
          p.tekst(k.tekst, x + r.w / 2, y + r.h - r.tekst + (r.tekst - (pt * 1.25) / MM) / 2, pt);
        }
      }
    }
    else if (t.vrsta === "listic") {
      // 3 × 4, ili mreža prema broju kartica (manje kartica, veće slike); tekst ispod slike.
      const g = 7, tekst = t.kartice.some((k) => k.tekst) ? 9 : 0;
      const { stupaca, redova, s: velicina } = rasporedListica(t.kartice.length, t.raspored, W, H, g, tekst);
      const sirinaStupca = (W - (stupaca - 1) * g) / stupaca, visinaReda = (H - (redova - 1) * g) / redova;
      const s = Math.min(velicina, sirinaStupca);
      // Mreža je okomito centrirana kad slike ne popune visinu (npr. 2 × 1).
      const y0 = vrh + Math.max(0, (H - redova * (s + tekst) - (redova - 1) * g) / 2) * (t.raspored === "auto" ? 1 : 0);
      for (const [i, k] of t.kartice.entries()) {
        const x = L + (i % stupaca) * (sirinaStupca + g), y = t.raspored === "auto" ? y0 + Math.floor(i / stupaca) * (s + tekst + g) : vrh + Math.floor(i / stupaca) * (visinaReda + g);
        if (k.slika) await slikaUOkviru(p, k.slika, x + (sirinaStupca - s) / 2, y, s);
        if (k.tekst) p.tekst(k.tekst, x + sirinaStupca / 2, y + (k.slika ? s + 2 : s / 2), 12, { sirina: sirinaStupca });
      }
    }
  }

  return pdf.save();
}
