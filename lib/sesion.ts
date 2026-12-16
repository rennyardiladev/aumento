// Sesión del cliente sin contraseñas: un token firmado con el id de su pedido.
// Se guarda un año en el teléfono y aguanta cerrar el navegador o reiniciarlo.
// Sin el secreto del servidor el token no se puede fabricar ni adivinar, y solo
// abre el pedido al que pertenece: nunca se puede listar los pedidos de otro.

import { createHmac, timingSafeEqual } from "node:crypto";

export const COOKIE = "pedido_sesion";
export const DURACION_SEG = 60 * 60 * 24 * 365; // un año

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function secreto(): string {
  return process.env.SESION_SECRETO || process.env.SUPABASE_SERVICE_KEY || "";
}

function firma(id: string): string {
  return createHmac("sha256", secreto()).update(id).digest("base64url");
}

/** Token del pedido: el id y su firma. Largo, aleatorio y propio de ese pedido. */
export function crearToken(id: string): string | null {
  if (!secreto() || !UUID.test(id)) return null;
  return `${id}.${firma(id)}`;
}

/** Devuelve el id del pedido solo si la firma es válida. */
export function idDelToken(token: string | null | undefined): string | null {
  if (!token || !secreto()) return null;
  const corte = token.indexOf(".");
  if (corte < 1) return null;
  const id = token.slice(0, corte);
  if (!UUID.test(id)) return null;
  const recibida = Buffer.from(token.slice(corte + 1));
  const esperada = Buffer.from(firma(id));
  if (recibida.length !== esperada.length) return null;
  return timingSafeEqual(recibida, esperada) ? id : null;
}

/** El código corto que ve el cliente: los primeros 8 caracteres del pedido. */
export function codigoCorto(id: string): string {
  return id.replace(/-/g, "").slice(0, 8).toUpperCase();
}

/** Inicial para el ícono de la cabecera. */
export function inicial(nombre: string): string {
  const limpio = nombre.trim();
  return limpio ? limpio[0].toUpperCase() : "?";
}

export function opcionesCookie() {
  return {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax" as const,
    path: "/",
    maxAge: DURACION_SEG,
  };
}
