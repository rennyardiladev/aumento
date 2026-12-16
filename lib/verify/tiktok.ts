// TikTok: primero la página pública, después APIs sin clave y por último las de clave.

import { NAVEGADOR, pedir } from "./http";
import type { Perfil, Proveedor } from "./tipos";
import { decodeJsonString, numero, soloHandle } from "./util";

function limpiar(valor: string): string {
  return soloHandle(valor.replace(/^https?:\/\/(www\.)?tiktok\.com\//i, "")).replace(/^@/, "");
}

function delJson(data: any, username: string, proveedor: string): Perfil | null {
  const info =
    data?.__DEFAULT_SCOPE__?.["webapp.user-detail"]?.userInfo ??
    data?.userInfo ??
    data?.data?.userInfo ??
    null;
  const user = info?.user ?? info?.userInfo?.user ?? data?.user ?? data?.data?.user ?? null;
  const stats = info?.stats ?? data?.stats ?? data?.data?.stats ?? null;
  if (!user && !stats) return null;

  const seguidores = stats?.followerCount ?? stats?.follower_count ?? data?.followerCount ?? data?.data?.followerCount;
  if (seguidores === undefined && !user) return null;

  return {
    existe: true,
    privada: Boolean(user?.privateAccount ?? user?.secret ?? false),
    seguidores: numero(seguidores),
    nombre: user?.nickname ?? user?.uniqueId ?? username,
    foto: user?.avatarLarger ?? user?.avatarMedium ?? user?.avatarThumb ?? null,
    username: user?.uniqueId ?? user?.unique_id ?? username,
    proveedor,
  };
}

/** 1. Página pública del perfil (trae el JSON completo en el HTML). */
const pagina: Proveedor = {
  nombre: "TikTok (página pública)",
  tipo: "servidor",
  timeoutMs: 6000,
  async consultar(usuario) {
    const username = limpiar(usuario);
    if (!username) return null;

    const r = await pedir(`https://www.tiktok.com/@${encodeURIComponent(username)}?lang=en`, {
      headers: { ...NAVEGADOR, Referer: "https://www.tiktok.com/" },
      ms: 6000,
    });
    if (!r.ok || r.texto.length < 5000) return null;

    const marca = 'id="__UNIVERSAL_DATA_FOR_REHYDRATION__"';
    const pos = r.texto.indexOf(marca);
    if (pos !== -1) {
      const desde = r.texto.indexOf(">", pos) + 1;
      const hasta = r.texto.indexOf("</script>", desde);
      if (hasta > desde) {
        try {
          const data = JSON.parse(r.texto.slice(desde, hasta));
          const perfil = delJson(data, username, "TikTok (página pública)");
          if (perfil?.seguidores !== null && perfil?.seguidores !== undefined) return perfil;
          if (perfil) return perfil;
        } catch {
          // sigue con el plan B
        }
      }
    }

    const seguidores = r.texto.match(/"followerCount":(\d+)/)?.[1];
    if (!seguidores) return null;
    const nombre = r.texto.match(/"nickname":"((?:[^"\\]|\\.)*)"/)?.[1];
    const foto = r.texto.match(/"avatarLarger":"((?:[^"\\]|\\.)*)"/)?.[1];
    const uniqueId = r.texto.match(/"uniqueId":"((?:[^"\\]|\\.)*)"/)?.[1];

    return {
      existe: true,
      privada: false,
      seguidores: Number(seguidores),
      nombre: nombre ? decodeJsonString(nombre) : username,
      foto: foto ? decodeJsonString(foto) : null,
      username: uniqueId ? decodeJsonString(uniqueId) : username,
      proveedor: "TikTok (página pública)",
    };
  },
};

/** 2. oEmbed: confirma que existe y da nombre y foto (sin seguidores). */
const oembed: Proveedor = {
  nombre: "TikTok (oEmbed)",
  tipo: "servidor",
  timeoutMs: 4000,
  async consultar(usuario) {
    const username = limpiar(usuario);
    if (!username) return null;
    const r = await pedir(
      `https://www.tiktok.com/oembed?url=${encodeURIComponent(`https://www.tiktok.com/@${username}`)}`,
      { headers: { ...NAVEGADOR, Accept: "application/json" }, ms: 4000 }
    );
    if (!r.json?.author_name) return null;
    return {
      existe: true,
      privada: false,
      seguidores: null,
      nombre: r.json.author_name,
      foto: r.json.thumbnail_url ?? null,
      username,
      proveedor: "TikTok (oEmbed)",
    };
  },
};

/** 3. tikwm.com: API pública, sin clave. */
const tikwm: Proveedor = {
  nombre: "tikwm.com (sin clave)",
  tipo: "api-gratis",
  timeoutMs: 5000,
  async consultar(usuario) {
    const username = limpiar(usuario);
    if (!username) return null;
    const r = await pedir(`https://www.tikwm.com/api/user/info?unique_id=${encodeURIComponent(username)}`, {
      headers: { Accept: "application/json" },
      ms: 5000,
    });
    const d = r.json;
    if (!d || d.code !== 0 || !d.data) return null;
    const u = d.data.user ?? d.data;
    const stats = d.data.stats ?? d.data;
    return {
      existe: true,
      privada: Boolean(u.privateAccount ?? false),
      seguidores: numero(stats.followerCount ?? u.followerCount),
      nombre: u.nickname ?? username,
      foto: u.avatarLarger ?? u.avatarMedium ?? u.avatarThumb ?? null,
      username: u.uniqueId ?? username,
      proveedor: "tikwm.com (sin clave)",
    };
  },
};

/** 4. countik.com: API pública, sin clave. */
const countik: Proveedor = {
  nombre: "countik.com (sin clave)",
  tipo: "api-gratis",
  timeoutMs: 5000,
  async consultar(usuario) {
    const username = limpiar(usuario);
    if (!username) return null;
    const r = await pedir(`https://countik.com/api/userinfo?username=${encodeURIComponent(username)}`, {
      headers: { Accept: "application/json", "User-Agent": NAVEGADOR["User-Agent"] },
      ms: 5000,
    });
    const d = r.json;
    if (!d || (!d.user && !d.stats)) return null;
    const stats = d.stats ?? d.user ?? d;
    return {
      existe: true,
      privada: false,
      seguidores: numero(stats.followerCount ?? stats.followers),
      nombre: d.user?.nickname ?? username,
      foto: d.user?.avatarLarger ?? d.user?.avatarThumb ?? null,
      username: d.user?.uniqueId ?? username,
      proveedor: "countik.com (sin clave)",
    };
  },
};

function apiClave(
  nombre: string,
  clave: string,
  timeoutMs: number,
  construir: (username: string, valor: string) => { url: string; init?: RequestInit }
): Proveedor {
  return {
    nombre,
    tipo: "api-clave",
    clave,
    timeoutMs,
    async consultar(usuario) {
      const valor = process.env[clave];
      if (!valor) return null;
      const username = limpiar(usuario);
      if (!username) return null;
      const { url, init } = construir(username, valor);
      const r = await pedir(url, { ...init, ms: timeoutMs });
      if (!r.ok || !r.json) return null;
      return delJson(r.json, username, nombre);
    },
  };
}

const ensembleData = apiClave("EnsembleData", "ENSEMBLEDATA_TOKEN", 6000, (u, k) => ({
  url: `https://ensembledata.com/apis/tt/user/info?username=${encodeURIComponent(u)}&token=${encodeURIComponent(k)}`,
}));

const hasData = apiClave("HasData", "HASDATA_API_KEY", 6000, (u, k) => ({
  url: `https://api.hasdata.com/scrape/tiktok/profile?handle=${encodeURIComponent(u)}`,
  init: { headers: { "x-api-key": k, Accept: "application/json" } },
}));

const apify = apiClave("Apify", "APIFY_TOKEN", 8000, (u, k) => ({
  url: `https://api.apify.com/v2/acts/clockworks~tiktok-scraper/run-sync-get-dataset-items?token=${encodeURIComponent(k)}`,
  init: {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ profiles: [u], resultsPerPage: 1, shouldDownloadVideos: false }),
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
    const username = limpiar(usuario);
    if (!username) return null;
    const r = await pedir(
      "https://api.brightdata.com/datasets/v3/scrape?dataset_id=gd_l1villgoiiidt09ci&notify=false&include_errors=true",
      {
        method: "POST",
        headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
        body: JSON.stringify({ input: [{ url: `https://www.tiktok.com/@${username}` }], limit_per_input: 1 }),
        ms: 7000,
      }
    );
    if (!r.ok || !r.json) return null;
    const primero = Array.isArray(r.json) ? r.json[0] : r.json?.data?.[0] ?? r.json;
    if (!primero || primero.snapshot_id) return null;
    return {
      existe: true,
      privada: Boolean(primero.privateAccount ?? primero.secret ?? false),
      seguidores: numero(primero.followerCount ?? primero.followers ?? primero.follower_count),
      nombre: primero.nickname ?? primero.unique_id ?? username,
      foto: primero.avatarLarger ?? primero.avatar_url ?? null,
      username: primero.unique_id ?? primero.uniqueId ?? username,
      proveedor: "Bright Data",
    };
  },
};

export const TIKTOK: Proveedor[] = [pagina, oembed, tikwm, countik, ensembleData, hasData, apify, brightData];
