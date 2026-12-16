// Facebook: primero la página pública (og:description trae los seguidores),
// después APIs con clave (Graph oficial y agregadores).

import { NAVEGADOR, esBloqueo, pedir } from "./http";
import type { Perfil, Proveedor } from "./tipos";
import { numero, numeroDeTexto, soloHandle } from "./util";

function destino(usuario: string): string {
  const limpio = usuario.trim();
  if (/profile\.php\?id=\d+/i.test(limpio)) {
    const id = limpio.match(/id=(\d+)/)?.[1];
    return `https://www.facebook.com/profile.php?id=${id}`;
  }
  const slug = soloHandle(limpio.replace(/^https?:\/\/(www\.|m\.|web\.)?facebook\.com\//i, ""));
  return `https://www.facebook.com/${encodeURIComponent(slug)}`;
}

function meta(html: string, propiedad: string): string | null {
  const re = new RegExp(`<meta[^>]+(?:property|name)=["']${propiedad}["'][^>]+content=["']([^"']*)["']`, "i");
  return html.match(re)?.[1] ?? null;
}

function leerHtml(html: string, url: string): Perfil | null {
  const descripcion = meta(html, "og:description") ?? meta(html, "description");
  const titulo = meta(html, "og:title") ?? html.match(/<title>([^<]*)<\/title>/i)?.[1] ?? null;

  const seguidoresTexto = descripcion?.match(/([\d.,]+\s*[KMB]?)\s*(?:followers|seguidores|personas siguen)/i)?.[1]
    ?? html.match(/([\d.,]+\s*[KMB]?)\s*followers/i)?.[1]
    ?? null;

  const seguidores = numeroDeTexto(seguidoresTexto);
  if (seguidores === null && !titulo) return null;
  if (seguidores === null) return null;

  return {
    existe: true,
    privada: false,
    seguidores,
    nombre: titulo?.replace(/\s*\|\s*Facebook\s*$/i, "").trim() || undefined,
    foto: meta(html, "og:image"),
    username: soloHandle(url.replace(/^https?:\/\/(www\.)?facebook\.com\//i, "")),
    proveedor: "Facebook (página pública)",
  };
}

/** 1. Página pública con cabeceras de navegador real. */
const pagina: Proveedor = {
  nombre: "Facebook (página pública)",
  tipo: "servidor",
  timeoutMs: 6000,
  async consultar(usuario) {
    const url = destino(usuario);
    if (!url) return null;
    const r = await pedir(`${url}/?locale=en_US`, { headers: NAVEGADOR, ms: 6000 });
    if (!r.ok) return null;
    if (esBloqueo(r.texto) && !/followers/i.test(r.texto.slice(0, 20000))) return null;
    return leerHtml(r.texto, url);
  },
};

/** 2. Variante móvil (a veces responde cuando la web no). */
const movil: Proveedor = {
  nombre: "Facebook (vista móvil)",
  tipo: "servidor",
  timeoutMs: 5000,
  async consultar(usuario) {
    const url = destino(usuario).replace("www.facebook.com", "m.facebook.com");
    const r = await pedir(url, {
      headers: { ...NAVEGADOR, "User-Agent": "Mozilla/5.0 (Linux; Android 13; Pixel 7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Mobile Safari/537.36" },
      ms: 5000,
    });
    if (!r.ok) return null;
    return leerHtml(r.texto, url);
  },
};

/** 3. Graph API oficial: necesita un token de app (gratis). */
const graph: Proveedor = {
  nombre: "Facebook Graph API",
  tipo: "api-clave",
  clave: "FACEBOOK_TOKEN",
  timeoutMs: 5000,
  async consultar(usuario) {
    const token = process.env.FACEBOOK_TOKEN || process.env.FB_TOKEN || process.env.META_TOKEN;
    if (!token) return null;
    const slug = soloHandle(destino(usuario).replace(/^https?:\/\/www\.facebook\.com\//, ""));
    const r = await pedir(
      `https://graph.facebook.com/v19.0/${encodeURIComponent(slug)}?fields=name,followers_count,followers_count_count,fan_count,picture.type=large&access_token=${encodeURIComponent(token)}`,
      { ms: 5000 }
    );
    const d = r.json;
    if (!d || d.error) return null;
    const seguidores = numero(d.followers_count ?? d.fan_count);
    if (seguidores === null && !d.name) return null;
    return {
      existe: true,
      privada: false,
      seguidores,
      nombre: d.name ?? slug,
      foto: d.picture?.data?.url ?? null,
      username: slug,
      proveedor: "Facebook Graph API",
    };
  },
};

function apiClave(
  nombre: string,
  clave: string,
  timeoutMs: number,
  construir: (slug: string, valor: string) => { url: string; init?: RequestInit }
): Proveedor {
  return {
    nombre,
    tipo: "api-clave",
    clave,
    timeoutMs,
    async consultar(usuario) {
      const valor = process.env[clave];
      if (!valor) return null;
      const slug = soloHandle(destino(usuario).replace(/^https?:\/\/www\.facebook\.com\//, ""));
      if (!slug) return null;
      const { url, init } = construir(slug, valor);
      const r = await pedir(url, { ...init, ms: timeoutMs });
      const d = r.json;
      if (!d) return null;
      const perfil = Array.isArray(d) ? d[0] : d.data ?? d.result ?? d;
      if (!perfil) return null;
      const seguidores = numero(
        perfil.followers ?? perfil.followers_count ?? perfil.follower_count ?? perfil.followersCount ?? perfil.page_followers
      );
      if (seguidores === null && !perfil.name && !perfil.page_name) return null;
      return {
        existe: true,
        privada: false,
        seguidores,
        nombre: perfil.name ?? perfil.page_name ?? perfil.display_name ?? slug,
        foto: perfil.profile_photo ?? perfil.profile_picture ?? perfil.image ?? perfil.logo ?? null,
        username: slug,
        proveedor: nombre,
      };
    },
  };
}

const socialCrawl = apiClave("SocialCrawl", "SOCIALCRAWL_API_KEY", 6000, (s, k) => ({
  url: `https://www.socialcrawl.dev/v1/facebook/profile?url=${encodeURIComponent(`https://www.facebook.com/${s}`)}`,
  init: { headers: { "x-api-key": k, Accept: "application/json" } },
}));

const socialApis = apiClave("SocialAPIs", "SOCIALAPIS_API_TOKEN", 6000, (s, k) => ({
  url: `https://api.socialapis.io/facebook/pages/details?url=${encodeURIComponent(`https://www.facebook.com/${s}`)}`,
  init: { headers: { Authorization: `Bearer ${k}`, Accept: "application/json" } },
}));

const apify = apiClave("Apify", "APIFY_TOKEN", 8000, (s, k) => ({
  url: `https://api.apify.com/v2/acts/apify~facebook-pages-scraper/run-sync-get-dataset-items?token=${encodeURIComponent(k)}`,
  init: {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ startUrls: [{ url: `https://www.facebook.com/${s}` }] }),
  },
}));

const brightData: Proveedor = {
  nombre: "Bright Data",
  tipo: "api-clave",
  clave: "BRIGHTDATA_API_KEY",
  timeoutMs: 7000,
  async consultar(usuario) {
    const token = process.env.BRIGHTDATA_API_KEY;
    if (!token) return null;
    const slug = soloHandle(destino(usuario).replace(/^https?:\/\/www\.facebook\.com\//, ""));
    const r = await pedir(
      "https://api.brightdata.com/datasets/v3/scrape?dataset_id=gd_mf124a0511bauquyow&notify=false&include_errors=true",
      {
        method: "POST",
        headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
        body: JSON.stringify({ input: [{ url: `https://www.facebook.com/${slug}` }], limit_per_input: 1 }),
        ms: 7000,
      }
    );
    const d = r.json;
    if (!d) return null;
    const p = Array.isArray(d) ? d[0] : d.data?.[0] ?? d;
    if (!p || p.snapshot_id) return null;
    const seguidores = numero(p.followers ?? p.followers_count ?? p.follower_count);
    if (seguidores === null && !p.name) return null;
    return {
      existe: true,
      privada: false,
      seguidores,
      nombre: p.name ?? p.page_name ?? slug,
      foto: p.profile_photo ?? p.image ?? null,
      username: slug,
      proveedor: "Bright Data",
    };
  },
};

export const FACEBOOK: Proveedor[] = [pagina, movil, graph, socialCrawl, socialApis, apify, brightData];
