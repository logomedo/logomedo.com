import type { APIRoute } from "astro";
import { autorIOrg, spremi, stvori } from "../../../../lib/zadaci/baza";
import { jeVrsta, normaliziraj } from "../../../../lib/zadaci/vrste";
import { ucitajGledatelja } from "../../../../lib/org/baza";
import { imaUlogu } from "../../../../lib/org/pristup";
import { KOLACIC_ORG, KOLACIC_ORG_OPCIJE, orgZaNovo } from "../../../../lib/org/organizacije";

const json = (d: unknown, status = 200) => new Response(JSON.stringify(d), { status, headers: { "content-type": "application/json" } });

/**
 * JSON: spremi nacrt iz urednika kao novi zadatak (tek sad nastaje u bazi), vraća { id }.
 * Forma s predloška (stari put) ide na /admin/zadaci/novi, koji složi nacrt bez spremanja.
 * Zadatak nastaje u izabranoj organizaciji (`org` u JSON-u), inače u trenutnoj (kolačić), inače u osobnoj
 * (docs/organizacije/, S8, odluka 804). Izabrana bez prava uređivanja: 404 (nije član) ili 403 (Read).
 */
export const POST: APIRoute = async ({ request, locals, cookies }) => {
  if (!(request.headers.get("content-type") ?? "").startsWith("application/json"))
    return new Response(null, { status: 307, headers: { location: "/admin/zadaci/novi" } });
  const b = (await request.json().catch(() => null)) as Record<string, unknown> | null;
  const vrsta = String(b?.vrsta ?? "");
  if (!b || !jeVrsta(vrsta)) return json({ error: "Neispravan zadatak" }, 400);
  const admin = locals.admin!;
  const x = {
    naslov: String(b.naslov ?? ""), uputa: String(b.uputa ?? ""),
    podrucje_id: Number(b.podrucje_id) || null, stil: String(b.stil ?? ""), sadrzaj: b.sadrzaj, okvir: b.okvir,
  };
  const { autorId, orgId: osobna } = await autorIOrg(admin.email);
  // Gledatelj se učitava tek sad: autorIOrg je možda upravo napravio osobnu organizaciju (i korisnikId).
  const g = await ucitajGledatelja({ uloga: admin.uloga, korisnikId: admin.korisnikId ?? autorId });
  const orgId = orgZaNovo(g, b.org, cookies.get(KOLACIC_ORG)?.value, osobna);
  if (!imaUlogu(g, orgId, "read")) return json({ error: "Nema te organizacije" }, 404);
  if (!imaUlogu(g, orgId, "write")) return json({ error: "U ovoj organizaciji samo čitaš" }, 403);
  if (b.org != null && b.org !== "") cookies.set(KOLACIC_ORG, String(orgId), KOLACIC_ORG_OPCIJE);
  const id = await stvori(autorId, orgId, vrsta, x.podrucje_id, x.naslov.slice(0, 200), x.uputa.slice(0, 400), normaliziraj(vrsta, x.sadrzaj));
  // Stil i okvir (stvori ih ne zna) upiše spremi u istu verziju 1, kroz isto pravo pisanja kao urednik.
  await spremi(id, x, g);
  return json({ id });
};
