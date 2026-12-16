// Caché en memoria por instancia: evita repetir consultas y comerse bloqueos.

import type { Verificacion } from "./tipos";

const TTL_OK = 10 * 60 * 1000; // 10 min un resultado bueno
const TTL_FALLO = 2 * 60 * 1000; // 2 min un fallo, para reintentar pronto
const MAX = 500;

const cache = new Map<string, { at: number; data: Verificacion }>();

export function leer(clave: string): Verificacion | null {
  const hit = cache.get(clave);
  if (!hit) return null;
  const ttl = hit.data.existe ? TTL_OK : TTL_FALLO;
  if (Date.now() - hit.at > ttl) {
    cache.delete(clave);
    return null;
  }
  return { ...hit.data, intentos: [{ proveedor: "cache", tipo: "servidor", ok: true, ms: 0, nota: "resultado guardado" }] };
}

export function guardar(clave: string, data: Verificacion): void {
  if (cache.size >= MAX) {
    const primera = cache.keys().next().value;
    if (primera) cache.delete(primera);
  }
  cache.set(clave, { at: Date.now(), data });
}
