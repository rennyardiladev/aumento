export type Plat = "instagram" | "facebook" | "tiktok" | "youtube" | "spotify";

export interface PlatInfo {
  nombre: string;
  g: string; // degradado de fondo
  acc: string; // color de acento
  u: string; // unidad: seguidores / suscriptores
  ph: string; // placeholder del campo
  privada: boolean; // ¿existen cuentas privadas?
}

export const PLAT: Record<Plat, PlatInfo> = {
  instagram: { nombre: "Instagram", g: "linear-gradient(45deg,#FEDA75,#FA7E1E,#D62976,#962FBF,#4F5BD5)", acc: "#D62976", u: "seguidores", ph: "@usuario o link de Instagram", privada: true },
  facebook: { nombre: "Facebook", g: "linear-gradient(45deg,#0a4fbf,#1877F2,#5aa0ff)", acc: "#1877F2", u: "seguidores", ph: "página o link de Facebook", privada: true },
  tiktok: { nombre: "TikTok", g: "linear-gradient(45deg,#010101,#25F4EE 55%,#FE2C55)", acc: "#FE2C55", u: "seguidores", ph: "@usuario o link de TikTok", privada: true },
  youtube: { nombre: "YouTube", g: "linear-gradient(45deg,#8e0000,#FF0000,#ff6a5c)", acc: "#FF0000", u: "suscriptores", ph: "@canal o link de YouTube", privada: false },
  spotify: { nombre: "Spotify", g: "linear-gradient(45deg,#0b6b30,#1DB954,#191414)", acc: "#1DB954", u: "seguidores", ph: "link del perfil o artista", privada: false },
};

export const PLAT_KEYS = Object.keys(PLAT) as Plat[];

export interface Paquete { n: number; p: number } // cantidad y precio en COP

// Precios base por 1000 (en COP)

export interface PlatInfo {
  nombre: string;
  g: string; // degradado de fondo
  acc: string; // color de acento
  u: string; // unidad: seguidores / suscriptores
  ph: string; // placeholder del campo
  privada: boolean; // ¿existen cuentas privadas?
}

export const PLAT: Record<Plat, PlatInfo> = {
  instagram: { nombre: "Instagram", g: "linear-gradient(45deg,#FEDA75,#FA7E1E,#D62976,#962FBF,#4F5BD5)", acc: "#D62976", u: "seguidores", ph: "@usuario o link de Instagram", privada: true },
  facebook: { nombre: "Facebook", g: "linear-gradient(45deg,#0a4fbf,#1877F2,#5aa0ff)", acc: "#1877F2", u: "seguidores", ph: "página o link de Facebook", privada: true },
  tiktok: { nombre: "TikTok", g: "linear-gradient(45deg,#010101,#25F4EE 55%,#FE2C55)", acc: "#FE2C55", u: "seguidores", ph: "@usuario o link de TikTok", privada: true },
  youtube: { nombre: "YouTube", g: "linear-gradient(45deg,#8e0000,#FF0000,#ff6a5c)", acc: "#FF0000", u: "suscriptores", ph: "@canal o link de YouTube", privada: false },
  spotify: { nombre: "Spotify", g: "linear-gradient(45deg,#0b6b30,#1DB954,#191414)", acc: "#1DB954", u: "seguidores", ph: "link del perfil o artista", privada: false },
};

export const PLAT_KEYS = Object.keys(PLAT) as Plat[];

export interface Paquete { n: number; p: number } // cantidad y precio en COP

// Precios base por 1000 (en COP)
const BASE_PRICES: Record<Plat, number> = {
  instagram: 40000,
  facebook: 12000,
  tiktok: 80000,
  youtube: 129000,
  spotify: 20000,
};

// Cantidades que se ofrecen en cada red.
const RATIOS: Record<Plat, number[]> = {
  instagram: [100, 500, 1000, 5000, 10000],
  facebook: [100, 500, 1000, 5000],
  tiktok: [100, 500, 1000, 5000],
  youtube: [100, 500, 1000, 5000],
  spotify: [100, 500, 1000, 5000],
};

// Precio cerrado para paquetes que no van a la tarifa por mil.
const PRECIOS_FIJOS: Partial<Record<Plat, Record<number, number>>> = {
  instagram: { 5000: 180000, 10000: 350000 },
};

function calcularPaquetes(plataforma: Plat): Paquete[] {
  const base = BASE_PRICES[plataforma];
  const fijos = PRECIOS_FIJOS[plataforma] ?? {};
  return RATIOS[plataforma].map((n) => {
    if (fijos[n]) return { n, p: fijos[n] };
    const precioBase = (base / 1000) * n;
    // Redondear a múltiplos de 100
    const p = Math.round(precioBase / 100) * 100;
    return { n, p };
  });
}

export const PAQUETES_POR_PLATAFORMA: Record<Plat, Paquete[]> = {
  instagram: calcularPaquetes("instagram"),
  facebook: calcularPaquetes("facebook"),
  tiktok: calcularPaquetes("tiktok"),
  youtube: calcularPaquetes("youtube"),
  spotify: calcularPaquetes("spotify"),
};

// Paquetes de likes. Solo Instagram tiene precios aprobados por ahora.
export type Servicio = "seguidores" | "likes";

export const PAQUETES_LIKES: Partial<Record<Plat, Paquete[]>> = {
  instagram: [
    { n: 1000, p: 15000 },
    { n: 5000, p: 70000 },
    { n: 10000, p: 120000 },
  ],
};

/** Paquetes del servicio elegido. Likes solo existe donde hay precio. */
export function paquetesDe(plataforma: Plat, servicio: Servicio): Paquete[] {
  if (servicio === "likes") return PAQUETES_LIKES[plataforma] ?? [];
  return PAQUETES_POR_PLATAFORMA[plataforma];
}

// Legacy export for backward compatibility
export const PAQUETES = PAQUETES_POR_PLATAFORMA.tiktok;

export interface Perfil {
  existe: boolean;
  privada?: boolean;
  seguidores?: number | null;
  nombre?: string;
  foto?: string | null;
}
export const USUARIO_RE = /^[\p{L}\p{N} ._-]{1,60}$/u;

/** Deja solo el nombre de usuario, aunque peguen el link del perfil. */
export function usuarioLimpio(entrada: string, plataforma: Plat): string {
  const texto = (entrada ?? "").trim();
  if (!texto) return "";

  const esLink = /^https?:\/\//i.test(texto) || /(instagram|tiktok|facebook|youtube|spotify)\.com\//i.test(texto);
  if (!esLink) return normalizarUsuario(texto.replace(/^@+/, ""));

  let url: URL;
  try {
    url = new URL(/^https?:\/\//i.test(texto) ? texto : `https://${texto}`);
  } catch {
    return "";
  }

  const partes = url.pathname.split("/").filter(Boolean);
  let nombre = partes[0] ?? "";

  if (nombre.startsWith("@")) nombre = nombre.slice(1);
  if (["c", "user", "channel", "artist", "playlist", "album"].includes(nombre.toLowerCase())) {
    nombre = partes[1] ?? "";
  }
  // Rutas que no son un perfil.
  if (["p", "reel", "reels", "stories", "share", "profile.php", "watch", "video", "explore"].includes(nombre.toLowerCase())) {
    return "";
  }
  return normalizarUsuario(nombre);
}

function normalizarUsuario(nombre: string): string {
  const limpio = nombre.split("?")[0].split("#")[0].trim();
  return /^[\p{L}\p{N}._-]{1,60}$/u.test(limpio) ? limpio : "";
}
