import type { APIRoute } from "astro";
import { blokiraj } from "../../../../lib/kljucevi";

/**
 * Runner: Vertex ključ (projekt + račun) pao zbog računa ili ovlasti (403, billing): preskače se BLOKADA_MIN
 * minuta, sljedeći posao dobiva idući ključ (docs/kljucevi.md). Posao runner sam vraća u red (odgodi).
 */
export const POST: APIRoute = async ({ request, params }) => {
  const id = Number(params.id);
  if (!Number.isInteger(id) || id <= 0) return Response.json({ ok: false }, { status: 400 });
  const b = await request.json<{ greska?: string }>().catch(() => ({ greska: undefined }));
  await blokiraj(id, b.greska || "Vertex: greška računa");
  return Response.json({ ok: true });
};
