// Utilidades HTTP: todas las peticiones llevan timeout para que nada se cuelgue.

export const UA =
  "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36";

export const NAVEGADOR = {
  "User-Agent": UA,
  Accept: "text/html,application/xhtml+xml,application/xml;q=0.9,image/avif,image/webp,*/*;q=0.8",
  "Accept-Language": "en-US,en;q=0.9",
  "sec-fetch-mode": "navigate",
  "sec-fetch-site": "none",
  "sec-fetch-user": "?1",
  "upgrade-insecure-requests": "1",
  "Cache-Control": "no-cache",
  Pragma: "no-cache",
};

export interface Respuesta {
  ok: boolean;
  status: number;
  url: string;
  texto: string;
  json: any | null;
}

export async function pedir(
  url: string,
  opciones: RequestInit & { ms?: number } = {}
): Promise<Respuesta> {
  const { ms = 6000, ...init } = opciones;
  const r = await fetch(url, {
    ...init,
    cache: "no-store",
    redirect: "follow",
    signal: AbortSignal.timeout(ms),
  });

  const texto = await r.text();
  let json: any | null = null;
  if (texto && (texto[0] === "{" || texto[0] === "[")) {
    try {
      json = JSON.parse(texto);
    } catch {
      json = null;
    }
  }
  return { ok: r.ok, status: r.status, url: r.url || url, texto, json };
}

/** Página de bloqueo / captcha / muro de login. */
export function esBloqueo(texto: string): boolean {
  const t = texto.slice(0, 4000).toLowerCase();
  return (
    t.includes("just a moment") ||
    t.includes("cf-challenge") ||
    t.includes("captcha") ||
    t.includes("log into facebook") ||
    t.includes("inicia sesión") ||
    t.includes("before you continue")
  );
}
