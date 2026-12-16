// Punto de entrada único de la verificación de perfiles.
// La cadena vive en lib/verify: servidor propio primero, APIs de respaldo después.

import type { Plat, Perfil } from "./plataformas";
import { verificar } from "./verify";
import type { Intento } from "./verify/tipos";

export interface ResultadoVerificacion extends Perfil {
  proveedor?: string;
  intentos?: Intento[];
  error?: string;
}

export async function buscar(
  plataforma: Plat,
  usuario: string,
  _snapshotId?: string
): Promise<ResultadoVerificacion> {
  if (!(plataforma in { instagram: 1, tiktok: 1, youtube: 1, facebook: 1, spotify: 1 })) {
    throw new Error(`Plataforma no soportada: ${plataforma}`);
  }

  const resultado = await verificar(plataforma, usuario);
  console.log(
    `[verificar] ${plataforma}/${usuario}:`,
    resultado.existe ? `ok vía ${resultado.proveedor}` : "sin resultado",
    resultado.intentos.map((i) => `${i.proveedor}:${i.ok ? "ok" : "no"}(${i.ms}ms)`).join(" | ")
  );
  return resultado;
}
