import type { APIRoute } from "astro";
import { ucitajGledatelja } from "../../../lib/org/baza";
import { kopiraj, type VrstaKopije } from "../../../lib/org/kopije";

const VRSTE: readonly VrstaKopije[] = ["zadatak", "biljeznica", "zbirka"];

/**
 * „Kopiraj u svoje” (docs/organizacije/, S7): forma `vrsta` (zadatak | biljeznica | zbirka), `id`, `org` (cilj).
 * Izvor koji gledatelj ne vidi: 404; cilj bez prava uređivanja: 403 (član Read) ili 404 (nije član). Uspjeh i
 * dvostruki klik: 303 na kopiju (`?kopirano=1`, odnosno `?kopirano=vec`). Pravo je u lib/org/kopije.ts.
 */
export const POST: APIRoute = async ({ request, locals }) => {
  const f = await request.formData();
  const vrsta = String(f.get("vrsta") ?? "") as VrstaKopije;
  if (!VRSTE.includes(vrsta)) return new Response("Nepoznata vrsta", { status: 400 });
  const g = await ucitajGledatelja(locals.admin!);
  const r = await kopiraj(g, vrsta, Number(f.get("id")), Number(f.get("org")));
  if (!r.ok) return new Response(r.greska, { status: r.status });
  const kamo = `${r.href}${r.href.includes("?") ? "&" : "?"}kopirano=${r.vec ? "vec" : "1"}`;
  return new Response(null, { status: 303, headers: { location: kamo } });
};
