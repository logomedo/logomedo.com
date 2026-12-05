import type { APIRoute } from "astro";
import { admin, gledateljAplikacije, greska } from "../../../../lib/app/api";
import { popis } from "../../../../lib/biljeznice";

/** Sve bilježnice (i nejavne), zadnje mijenjane prve. */
export const GET: APIRoute = async (ctx) => {
  const s = admin(ctx);
  if (!s) return greska("forbidden", 403);
  // Aplikacija (uloga admin na /api/v1) vidi sve; e-mail autora i organizacija ne idu van (ugovor isti).
  const b = await popis(gledateljAplikacije(s));
  return Response.json(b.map(({ stil: _stil, autor: _autor, org_id: _org, ...x }) => ({ ...x, javna: x.javna === 1 })));
};
