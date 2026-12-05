// Provjera handlea uživo u Postavkama (docs/organizacije/, S3): oblik i zauzetost, bez upisa.
// Isto pravilo kao spremanje (`provjeriSlobodan`), pa je odgovor samo pomoć; o upisu odlučuje POST Postavki.
import type { APIRoute } from "astro";
import { osobnaOrgId } from "../../../lib/org/osobna";
import { provjeriSlobodan } from "../../../lib/org/profil";

export const GET: APIRoute = async ({ url, locals }) => {
  const s = locals.admin!;
  const h = (url.searchParams.get("h") ?? "").slice(0, 100);
  const r = await provjeriSlobodan(h, await osobnaOrgId(s.email));
  return new Response(JSON.stringify(r), {
    headers: { "content-type": "application/json", "cache-control": "no-store" },
  });
};
