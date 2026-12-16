import { NextResponse } from "next/server";
import { buscar } from "@/lib/perfiles";
import { PLAT_KEYS, type Plat } from "@/lib/plataformas";

export const dynamic = "force-dynamic";
export const maxDuration = 30;

/**
 * Diagnóstico de la verificación: /api/verificar?plat=tiktok&u=nasa
 * Devuelve el perfil y qué fuente respondió, en orden.
 */
export async function GET(peticion: Request) {
  const url = new URL(peticion.url);
  const plat = (url.searchParams.get("plat") ?? "instagram") as Plat;
  const usuario = (url.searchParams.get("u") ?? "").trim();

  if (!PLAT_KEYS.includes(plat)) {
    return NextResponse.json({ error: `Plataforma no válida: ${plat}` }, { status: 400 });
  }
  if (!usuario) {
    return NextResponse.json({ error: "Falta el parámetro u" }, { status: 400 });
  }

  const inicio = Date.now();
  const resultado = await buscar(plat, usuario);
  return NextResponse.json({ ...resultado, total_ms: Date.now() - inicio });
}
