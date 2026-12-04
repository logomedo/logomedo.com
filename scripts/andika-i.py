#!/usr/bin/env python3
"""Andika s velikim I bez crtica (prečki) gore i dolje (3. 12. 2026., Anita: crtice zbunjuju djecu).

Andika nema takvu inačicu slova, pa se obris glifa `I` zamijeni ravnom crtom iste debljine (kao
okomica slova H), a složeni glifi s I (Í, Ì, Î…) pomaknu naglasak na novu sredinu. Izlaz:
  public/fonts/andika-700.ttf   – PDF (pdf-lib, preglednik.ts)
  public/fonts/andika-700.woff2 – web (@font-face u src/styles/andika.css), samo latinica
Uz to malo l dobije kukicu na dnu da se ne miješa s I.
Pokreće se jednom; drugi put ne mijenja ništa (I je već crta). Treba fontTools i brotli.
"""
from pathlib import Path
from fontTools.ttLib import TTFont
from fontTools.pens.ttGlyphPen import TTGlyphPen
from fontTools import subset

KORIJEN = Path(__file__).resolve().parent.parent
TTF = KORIJEN / "public/fonts/andika-700.ttf"
WOFF2 = KORIJEN / "public/fonts/andika-700.woff2"

f = TTFont(TTF)
gl, hmtx = f["glyf"], f["hmtx"]
# Glifovi poravnati na 4 bajta kao u izvornoj Andiki: fontTools ih inače sprema bez poravnanja, a pdf-lib
# (fontkit) pri podskupu tada izgubi većinu slova u PDF-u (4. 12. 2026.; test u ispis-pdf.test.ts).
gl.padding = 4
staro = gl["I"]
if len(list(staro.getCoordinates(gl)[0])) == 4:
    print("I je već ravna crta")
else:
    # Okomica starog I: x 370–655 (285 jedinica), visina 0–1460; nova crta s 150 sa svake strane.
    x = [p[0] for p in staro.getCoordinates(gl)[0]]
    lijevo, desno = sorted(set(x))[1], sorted(set(x))[2]
    debljina, rub, vrh = desno - lijevo, 150, staro.yMax
    stara_sredina, nova_sirina = hmtx["I"][0] / 2, debljina + 2 * rub
    pen = TTGlyphPen(None)
    pen.moveTo((rub, 0)); pen.lineTo((rub, vrh)); pen.lineTo((rub + debljina, vrh)); pen.lineTo((rub + debljina, 0)); pen.closePath()
    gl["I"] = pen.glyph()
    hmtx["I"] = (nova_sirina, rub)
    pomak = round(nova_sirina / 2 - stara_sredina)
    for ime in f.getGlyphOrder():
        g = gl[ime]
        if g.isComposite() and g.components[0].glyphName == "I":
            for c in g.components[1:]:
                c.x += pomak
            hmtx[ime] = (nova_sirina, rub)
            g.recalcBounds(gl)
    f.save(TTF)
    print(f"I: crta {debljina} jedinica, širina {nova_sirina}, naglasci pomaknuti {pomak}")

# Malo l s kukicom na dnu (3. 12. 2026., Anita): bez nje se ne razlikuje od novog velikog I.
if gl["l"].xMax > 500:
    print("l već ima kukicu")
else:
    pen = TTGlyphPen(None)
    pen.moveTo((180, 330)); pen.lineTo((180, 1130)); pen.qCurveTo((180, 1423), (160, 1600)); pen.lineTo((460, 1600))
    pen.lineTo((460, 420)); pen.qCurveTo((460, 255), (600, 255)); pen.lineTo((690, 255)); pen.lineTo((690, -15))
    pen.lineTo((570, -15)); pen.qCurveTo((180, -15), (180, 330)); pen.closePath()
    gl["l"] = pen.glyph(); gl["l"].recalcBounds(gl)
    sirina = 690 + 100
    pomak = sirina - hmtx["l"][0]
    hmtx["l"] = (sirina, 160)
    for ime in f.getGlyphOrder():
        g = gl[ime]
        if g.isComposite() and g.components[0].glyphName == "l":
            for c in g.components[1:]:
                if c.glyphName == "j": c.x += pomak  # ǉ: j ide desno od kukice
            hmtx[ime] = (hmtx[ime][0] + pomak, hmtx[ime][1])
            g.recalcBounds(gl)
    f.save(TTF)
    print(f"l: kukica, širina {sirina}")

# Web: latinica (s hrvatskim slovima) i interpunkcija, woff2.
o = subset.Options(); o.flavor = "woff2"; o.layout_features = ["*"]
s = subset.Subsetter(o)
s.populate(unicodes=list(range(0x20, 0x250)) + list(range(0x1E00, 0x1F00)) + list(range(0x2000, 0x2070)) + [0x20AC, 0x2122])
w = TTFont(TTF); s.subset(w); w.flavor = "woff2"; w.save(WOFF2)
print(f"{WOFF2.name}: {WOFF2.stat().st_size // 1024} KB")
