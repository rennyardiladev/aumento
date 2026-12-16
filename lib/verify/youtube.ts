// YouTube: primero la página pública del canal, después la API oficial (gratis, con clave).

import { NAVEGADOR, esBloqueo, pedir } from "./http";
import type { Perfil, Proveedor } from "./tipos";
import { limpiarUsuario, numero, numeroDeTexto } from "./util";

const RE_CANAL = /^UC[\w-]{22}$/;

function canal(usuario: string): { url: string; handle: string | null; id: string | null } {
  const limpio = limpiarUsuario(usuario);
  if (RE_CANAL.test(limpio)) {
    return { url: `https://www.youtube.com/channel/${limpio}?hl=en&gl=US`, handle: null, id: limpio };
  }
  const porRuta = limpio.match(/(?:youtube\.com\/)(@|c\/|user\/|channel\/)([^/?]+)/i);
  if (porRuta) {
    const tipo = porRuta[1].toLowerCase();
    const valor = porRuta[2];
    if (tipo === "channel") {
      return { url: `https://www.youtube.com/channel/${valor}?hl=en&gl=US`, handle: null, id: valor };
    }
    if (tipo === "@") {
      return { url: `https://www.youtube.com/@${valor}?hl=en&gl=US`, handle: valor, id: null };
    }
    return { url: `https://www.youtube.com/${tipo}${valor}?hl=en&gl=US`, handle: valor, id: null };
  }
  const handle = limpio.replace(/^@/, "");
  return { url: `https://www.youtube.com/@${encodeURIComponent(handle)}?hl=en&gl=US`, handle, id: null };
}

/** Saca el JSON ytInitialData que YouTube deja en el HTML. */
function initialData(html: string): any | null {
  const m = html.match(/var ytInitialData\s*=\s*\{/);
  if (!m || m.index === undefined) return null;
  const inicio = m.index + m[0].length - 1;
  let profundidad = 0;
  for (let i = inicio; i < html.length; i++) {
    const c = html[i];
    if (c === '"') {
      i++;
      while (i < html.length && html[i] !== '"') {
        if (html[i] === "\\") i++;
        i++;
      }
      continue;
    }
    if (c === "{") profundidad++;
    else if (c === "}") {
      profundidad--;
      if (profundidad === 0) {
        try {
          return JSON.parse(html.slice(inicio, i + 1));
        } catch {
          return null;
        }
      }
    }
  }
  return null;
}

/** Cabecera del canal dentro de ytInitialData. */
function leerCabecera(html: string): Perfil | null {
  const data = initialData(html);
  const cabecera = data?.header;
  if (!cabecera) return null;

  const json = JSON.stringify(cabecera);
  const cab = cabecera.pageHeaderRenderer?.content?.pageHeaderViewModel ?? {};
  const viejo = cabecera.c4TabbedHeaderRenderer ?? {};

  const nombre =
    cab.title?.dynamicTextViewModel?.text?.content ??
    viejo.title ??
    data?.metadata?.channelMetadataRenderer?.title ??
    null;

  const etiqueta =
    json.match(/"accessibilityLabel":"([^"]*subscribers?)/)?.[1] ??
    cab.metadata?.contentMetadataViewModel?.metadataRows?.[0]?.metadataParts?.[0]?.text?.content ??
    viejo.subscriberCountText?.simpleText ??
    viejo.subscriberCountText?.runs?.[0]?.text ??
    json.match(/"content":"([^"]*subscribers?[^"]*)"/)?.[1] ??
    null;

  const seguidores = numeroDeTexto(etiqueta);
  if (seguidores === null) return null;

  return {
    existe: true,
    privada: false,
    seguidores,
    nombre: nombre ?? undefined,
    foto: json.match(/https:\/\/yt3\.[^"\\]+/)?.[0] ?? null,
    proveedor: "YouTube (página del canal)",
  };
}

/** Plan B cuando la página no trae ytInitialData: buscar el handle junto a "subscribers". */
function leerSuelto(html: string, handle: string | null): Perfil | null {
  const bloques = html.match(/"content":"[^"]*subscribers?[^"]*"/g) ?? [];
  const conHandle = handle
    ? bloques.find((b) => b.toLowerCase().includes(`@${handle.toLowerCase()}`))
    : undefined;
  const elegido = conHandle ?? bloques[0];
  if (!elegido) return null;

  const seguidores = numeroDeTexto(elegido.replace(/\\u2066|\\u2069|\\u200e|\\u200f/g, " ").replace(/"/g, ""));
  if (seguidores === null) return null;

  const nombre = html.match(/"title":\{"dynamicTextViewModel":\{"text":\{"content":"((?:[^"\\]|\\.)*)"/)?.[1];
  return {
    existe: true,
    privada: false,
    seguidores,
    nombre,
    foto: html.match(/https:\/\/yt3\.[^"\\]+/)?.[0] ?? null,
    proveedor: "YouTube (página del canal)",
  };
}

const servidor: Proveedor = {
  nombre: "YouTube (página del canal)",
  tipo: "servidor",
  timeoutMs: 6500,
  async consultar(usuario) {
    const { url, handle, id } = canal(usuario);
    if (!handle && !id) return null;
    const r = await pedir(url, { headers: NAVEGADOR, ms: 6500 });
    if (!r.ok || r.texto.length < 20000) return null;
    if (esBloqueo(r.texto.slice(0, 3000))) return null;

    const perfil = leerCabecera(r.texto) ?? leerSuelto(r.texto, handle);
    if (!perfil) return null;
    perfil.username = handle ?? id ?? undefined;
    return perfil;
  },
};

const apiOficial: Proveedor = {
  nombre: "YouTube Data API v3",
  tipo: "api-clave",
  clave: "YOUTUBE_API_KEY",
  timeoutMs: 5000,
  async consultar(usuario) {
    const key = process.env.YOUTUBE_API_KEY || process.env.YT_KEY;
    if (!key) return null;
    const { handle, id } = canal(usuario);

    const base = "https://www.googleapis.com/youtube/v3/channels?part=snippet,statistics";
    const url = id
      ? `${base}&id=${encodeURIComponent(id)}`
      : `${base}&forHandle=${encodeURIComponent("@" + (handle ?? ""))}`;
    const r = await pedir(`${url}&key=${encodeURIComponent(key)}`, { ms: 5000 });
    const c = r.json?.items?.[0];
    if (!c) return null;

    const s = c.statistics ?? {};
    return {
      existe: true,
      privada: false,
      seguidores: s.hiddenSubscriberCount ? null : numero(s.subscriberCount),
      nombre: c.snippet?.title,
      foto:
        c.snippet?.thumbnails?.high?.url ||
        c.snippet?.thumbnails?.medium?.url ||
        c.snippet?.thumbnails?.default?.url ||
        null,
      username: c.snippet?.customUrl?.replace(/^@/, "") ?? handle ?? id ?? undefined,
      proveedor: "YouTube Data API v3",
    };
  },
};

export const YOUTUBE: Proveedor[] = [servidor, apiOficial];
