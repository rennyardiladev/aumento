"use server";

import { buscar } from "@/lib/perfiles";
import type { Plat, Perfil } from "@/lib/plataformas";
import type { Intento } from "@/lib/verify/tipos";

export interface PerfilActionResult extends Perfil {
  processing?: boolean;
  snapshotId?: string;
  running_time?: number;
  proveedor?: string;
  intentos?: Intento[];
  error?: string;
}

export async function consultarPerfil(
  plataforma: Plat,
  usuario: string,
  _snapshotId?: string
): Promise<PerfilActionResult> {
  try {
    const result = await buscar(plataforma, usuario);
    return { ...result };
  } catch (error) {
    console.error(`[perfil] Error en ${plataforma}:`, error);
    return {
      existe: false,
      error: error instanceof Error ? error.message : "Error interno",
    };
  }
}
