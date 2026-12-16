// Instagram: primero la web pública (varias puertas), después APIs con clave.

import { NAVEGADOR, esBloqueo, pedir } from "./http";
import type { Perfil, Proveedor } from "./tipos";
import { decodeJsonString, numero, soloHandle } from "./util";

function normalizar(data: any, username: string, proveedor: string): Perfil | null {
  if (!data) return null;
  const u =
    data.data?.user ??
    data.user ??
    data.author ??
    (Array.isArray(data) ? data[0] : null) ??
    (Array.isArray(data?.data) ? data.data[0] : null) ??
    data.profile ??
    (data.username || data.full_name || data.followers !== undefined ? data : null);
  if (!u) return null;

  const seguidores =
    u.edge_followed_by?.count ??
    u.followersCount ??
    u.followers_count ??
    u.follower_count ??
    u.followers ??
    u.edge_follow?.count;

  const seguidoresNum = numero(seguidores);
  // Apify devuelve un perfil vacío para un usuario inventado: sin seguidores no
  // hay prueba de que la cuenta exista. Las demás fuentes sí traen el usuario.
  if (proveedor === "Apify" && (seguidoresNum === null || seguidoresNum === undefined)) return null;

  return {
    existe: true,
    privada: Boolean(u.is_private ?? u.private ?? u.isPrivate ?? false),
    seguidores: seguidoresNum,
    nombre: u.full_name ?? u.fullName ?? u.display_name ?? u.name ?? username,
    foto: u.profile_pic_url_hd ?? u.profile_pic_url ?? u.profilePicUrlHD ?? u.profilePicUrl ?? u.avatar_url ?? null,
    username: u.username ?? u.user_name ?? u.handle ?? undefined,
    proveedor,
  };
}

const IG_APP_ID = "936619743392459";

/** 1. Endpoint web interno (público, sin clave, sin sesión). */
const webProfileInfo: Proveedor = {
  nombre: "Instagram (web_profile_info)",
  tipo: "servidor",
  timeoutMs: 5000,
  async consultar(usuario) {
    const username = soloHandle(usuario);
    if (!username) return null;
    const r = await pedir(
      `https://i.instagram.com/api/v1/users/web_profile_info/?username=${encodeURIComponent(username)}`,
      {
        headers: {
          ...NAVEGADOR,
          Accept: "*/*",
          "X-IG-App-ID": IG_APP_ID,
          "X-Requested-With": "XMLHttpRequest",
          Referer: `https://www.instagram.com/${username}/`,
        },
        ms: 5000,
      }
    );
    if (!r.json) return null;
    return normalizar(r.json, username, "Instagram (web_profile_info)");
  },
};

/** 2. Página pública del perfil. */
const pagina: Proveedor = {
  nombre: "Instagram (página pública)",
  tipo: "servidor",
  timeoutMs: 5500,
  async consultar(usuario) {
    const username = soloHandle(usuario);
    if (!username) return null;
    const r = await pedir(`https://www.instagram.com/${encodeURIComponent(username)}/`, {
      headers: { ...NAVEGADOR, Referer: "https://www.instagram.com/" },
      ms: 5500,
    });
    if (!r.ok || !r.texto) return null;

    const inicio = r.texto.indexOf('"xig_user_by_username"');
    if (inicio === -1) return null;
    const bloque = r.texto.slice(inicio, inicio + 8000);

    const seguidores = bloque.match(/"follower_count":(\d+)/)?.[1];
    if (!seguidores) return null;

    const nombre = bloque.match(/"full_name":"((?:[^"\\]|\\.)*)"/)?.[1];
    const foto = bloque.match(/"profile_pic_url":"((?:[^"\\]|\\.)*)"/)?.[1];
    const privada = bloque.match(/"is_private":(true|false)/)?.[1];

    return {
      existe: true,
      privada: privada === "true",
      seguidores: Number(seguidores),
      nombre: nombre ? decodeJsonString(nombre) : username,
      foto: foto ? decodeJsonString(foto) : null,
      username,
      proveedor: "Instagram (página pública)",
    };
  },
};

/** 3. JSON antiguo ?__a=1 (a veces sigue respondiendo). */
const jsonA1: Proveedor = {
  nombre: "Instagram (?__a=1)",
  tipo: "servidor",
  timeoutMs: 4500,
  async consultar(usuario) {
    const username = soloHandle(usuario);
    if (!username) return null;
    const r = await pedir(
      `https://www.instagram.com/${encodeURIComponent(username)}/?__a=1&__d=dis`,
      { headers: { ...NAVEGADOR, "X-IG-App-ID": IG_APP_ID, Accept: "application/json" }, ms: 4500 }
    );
    if (!r.json || esBloqueo(r.texto)) return null;
    return normalizar(r.json, username, "Instagram (?__a=1)");
  },
};

/** 4. Vista embed del perfil. */
const embed: Proveedor = {
  nombre: "Instagram (embed)",
  tipo: "servidor",
  timeoutMs: 4500,
  async consultar(usuario) {
    const username = soloHandle(usuario);
    if (!username) return null;
    const r = await pedir(`https://www.instagram.com/${encodeURIComponent(username)}/embed/`, {
      headers: NAVEGADOR,
      ms: 4500,
    });
    if (!r.ok) return null;
    const seguidores = r.texto.match(/"edge_followed_by":\{"count":(\d+)/)?.[1]
      ?? r.texto.match(/"follower_count":(\d+)/)?.[1];
    if (!seguidores) return null;
    const nombre = r.texto.match(/"full_name":"((?:[^"\\]|\\.)*)"/)?.[1];
    const foto = r.texto.match(/"profile_pic_url":"((?:[^"\\]|\\.)*)"/)?.[1];
    return {
      existe: true,
      privada: false,
      seguidores: Number(seguidores),
      nombre: nombre ? decodeJsonString(nombre) : username,
      foto: foto ? decodeJsonString(foto) : null,
      username,
      proveedor: "Instagram (embed)",
    };
  },
};

function api(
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
      const username = soloHandle(usuario);
      if (!username) return null;
      const { url, init } = construir(username, valor);
      const r = await pedir(url, { ...init, ms: timeoutMs });
      if (!r.ok || !r.json) return null;
      return normalizar(r.json, username, nombre);
    },
  };
}

const hasData = api("HasData", "HASDATA_API_KEY", 6000, (u, k) => ({
  url: `https://api.hasdata.com/scrape/instagram/profile?handle=${encodeURIComponent(u)}`,
  init: { headers: { "x-api-key": k, Accept: "application/json" } },
}));

const socialCrawl = api("SocialCrawl", "SOCIALCRAWL_API_KEY", 6000, (u, k) => ({
  url: `https://www.socialcrawl.dev/v1/instagram/profile?handle=${encodeURIComponent(u)}`,
  init: { headers: { "x-api-key": k, Accept: "application/json" } },
}));

const profileQuery = api("ProfileQuery", "PROFILEQUERY_TOKEN", 6000, (u, k) => ({
  url: `https://api.profilequery.com/v1/profile?handle=${encodeURIComponent(u)}`,
  init: { headers: { Authorization: `Bearer ${k}`, Accept: "application/json" } },
}));

const ensembleData = api("EnsembleData", "ENSEMBLEDATA_TOKEN", 6000, (u, k) => ({
  url: `https://ensembledata.com/apis/instagram/user/detailed-info?username=${encodeURIComponent(u)}&token=${encodeURIComponent(k)}`,
}));

const rapidApi = api("RapidAPI", "IG_RAPID_KEY", 6000, (u, k) => ({
  url: `https://instagram-statistics-api.p.rapidapi.com/community2?username=${encodeURIComponent(u)}`,
  init: {
    headers: {
      "x-rapidapi-key": k,
      "x-rapidapi-host": "instagram-statistics-api.p.rapidapi.com",
      Accept: "application/json",
    },
  },
}));

const apify: Proveedor = {
  nombre: "Apify",
  tipo: "api-clave",
  clave: "APIFY_TOKEN",
  timeoutMs: 8000,
  async consultar(usuario) {
    const token = process.env.APIFY_TOKEN;
    if (!token) return null;
    const username = soloHandle(usuario);
    if (!username) return null;
    const r = await pedir(
      `https://api.apify.com/v2/acts/apify~instagram-profile-scraper/run-sync-get-dataset-items?token=${encodeURIComponent(token)}`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ usernames: [username] }),
        ms: 8000,
      }
    );
    if (!r.ok || !r.json) return null;
    return normalizar(r.json, username, "Apify");
  },
};

/** Bright Data solo en modo síncrono: nunca deja la petición en "processing". */
const brightData: Proveedor = {
  nombre: "Bright Data",
  tipo: "api-clave",
  clave: "BRIGHTDATA_API_KEY",
  timeoutMs: 7000,
  async consultar(usuario) {
    const token = process.env.BRIGHTDATA_API_KEY;
    if (!token) return null;
    const username = soloHandle(usuario);
    if (!username) return null;
    const r = await pedir(
      "https://api.brightdata.com/datasets/v3/scrape?dataset_id=gd_l1vikfch901nx3by4&notify=false&include_errors=true",
      {
        method: "POST",
        headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
        body: JSON.stringify({ input: [{ url: `https://www.instagram.com/${username}/` }], limit_per_input: 1 }),
        ms: 7000,
      }
    );
    if (!r.ok || !r.json) return null;
    return normalizar(r.json, username, "Bright Data");
  },
};

export const INSTAGRAM: Proveedor[] = [
  webProfileInfo,
  pagina,
  jsonA1,
  embed,
  hasData,
  socialCrawl,
  profileQuery,
  apify,
  rapidApi,
  ensembleData,
  brightData,
];
