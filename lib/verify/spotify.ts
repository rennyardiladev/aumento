// Spotify: oEmbed público y, si hay credenciales, la API oficial (gratis).

import { NAVEGADOR, pedir } from "./http";
import type { Perfil, Proveedor } from "./tipos";
import { numero } from "./util";

function urlPerfil(entrada: string): string | null {
  const limpio = entrada.trim();
  if (/^https?:\/\/open\.spotify\.com\//i.test(limpio)) return limpio.split("?")[0];
  if (/^spotify:(artist|user|show|playlist):/i.test(limpio)) {
    const [, tipo, id] = limpio.split(":");
    return `https://open.spotify.com/${tipo}/${id}`;
  }
  if (/^[a-zA-Z0-9]{22}$/.test(limpio)) return `https://open.spotify.com/artist/${limpio}`;
  return null;
}

const oembed: Proveedor = {
  nombre: "Spotify (oEmbed)",
  tipo: "servidor",
  timeoutMs: 5000,
  async consultar(usuario) {
    const url = urlPerfil(usuario);
    if (!url) return null;
    const r = await pedir(`https://open.spotify.com/oembed?url=${encodeURIComponent(url)}`, {
      headers: { ...NAVEGADOR, Accept: "application/json" },
      ms: 5000,
    });
    if (r.status === 404) return { existe: false, proveedor: "Spotify (oEmbed)" };
    if (!r.json?.title) return null;
    return {
      existe: true,
      privada: false,
      seguidores: null,
      nombre: r.json.title,
      foto: r.json.thumbnail_url ?? null,
      username: url.split("/").filter(Boolean).pop(),
      proveedor: "Spotify (oEmbed)",
    };
  },
};

/** API oficial con client credentials: plan gratuito, sin usuarios. */
const oficial: Proveedor = {
  nombre: "Spotify Web API",
  tipo: "api-clave",
  clave: "SPOTIFY_CLIENT_ID",
  timeoutMs: 6000,
  async consultar(usuario) {
    const id = process.env.SPOTIFY_CLIENT_ID;
    const secreto = process.env.SPOTIFY_CLIENT_SECRET;
    if (!id || !secreto) return null;
    const url = urlPerfil(usuario);
    if (!url) return null;
    const partes = url.split("/").filter(Boolean);
    const tipo = partes[partes.length - 2];
    const spotifyId = partes[partes.length - 1];
    if (tipo !== "artist" && tipo !== "user" && tipo !== "show") return null;

    const tokenResp = await pedir("https://accounts.spotify.com/api/token", {
      method: "POST",
      headers: {
        "Content-Type": "application/x-www-form-urlencoded",
        Authorization: `Basic ${Buffer.from(`${id}:${secreto}`).toString("base64")}`,
      },
      body: "grant_type=client_credentials",
      ms: 5000,
    });
    const token = tokenResp.json?.access_token;
    if (!token) return null;

    const r = await pedir(`https://api.spotify.com/v1/${tipo}s/${encodeURIComponent(spotifyId)}`, {
      headers: { Authorization: `Bearer ${token}`, Accept: "application/json" },
      ms: 5000,
    });
    if (!r.json || r.json.error) return null;
    const d = r.json;
    return {
      existe: true,
      privada: false,
      seguidores: numero(d.followers?.total),
      nombre: d.name,
      foto: d.images?.[0]?.url ?? null,
      username: spotifyId,
      proveedor: "Spotify Web API",
    };
  },
};

export const SPOTIFY: Proveedor[] = [oembed, oficial];
