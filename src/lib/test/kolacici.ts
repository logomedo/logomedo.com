// Stub `Astro.cookies` / `context.cookies` za testove ruta: get/set/has/delete nad Mapom.
export function kolacici(pocetni: Record<string, string> = {}) {
  const m = new Map(Object.entries(pocetni));
  return {
    m,
    get: (k: string) => (m.has(k) ? { value: m.get(k)! } : undefined),
    has: (k: string) => m.has(k),
    set: (k: string, v: string) => { m.set(k, String(v)); },
    delete: (k: string) => { m.delete(k); },
  };
}
