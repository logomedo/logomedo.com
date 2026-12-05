import type { APIRoute } from "astro";
import { obrisi, spremi, zadatakZaGledatelja } from "../../../../lib/zadaci/baza";
import { ucitajGledatelja } from "../../../../lib/org/baza";

const json = (d: unknown, status = 200) => new Response(JSON.stringify(d), { status, headers: { "content-type": "application/json" } });

/**
 * JSON: spremanje iz editora. Form `akcija=obrisi`: meko brisanje. Zadatak izvan organizacija
 * gledatelja: 404; vidi ga, a ne smije pisati (Read član ili kroz zbirku): 403 (docs/organizacije/).
 */
export const POST: APIRoute = async ({ request, params, locals }) => {
  const id = Number(params.id);
  const g = await ucitajGledatelja(locals.admin!);
  const nijeSpremljeno = async () => ((await zadatakZaGledatelja(id, g)) ? 403 : 404);
  if ((request.headers.get("content-type") ?? "").startsWith("application/json")) {
    const b = (await request.json().catch(() => null)) as Record<string, unknown> | null;
    if (!b) return json({ error: "Neispravan JSON" }, 400);
    const verzija = await spremi(id, {
      naslov: String(b.naslov ?? ""), uputa: String(b.uputa ?? ""),
      podrucje_id: Number(b.podrucje_id) || null, stil: String(b.stil ?? ""), sadrzaj: b.sadrzaj, okvir: b.okvir,
    }, g);
    if (verzija !== null) return json({ verzija });
    const status = await nijeSpremljeno();
    return json({ error: status === 403 ? "Nemaš pravo mijenjati ovaj zadatak" : "Nema zadatka" }, status);
  }
  const f = await request.formData();
  if (f.get("akcija") === "obrisi" && !(await obrisi(id, g))) {
    const status = await nijeSpremljeno();
    return new Response(status === 403 ? "Nemaš pravo mijenjati ovaj zadatak" : "Nema tog zadatka", { status });
  }
  return new Response(null, { status: 303, headers: { location: "/admin/zadaci" } });
};
