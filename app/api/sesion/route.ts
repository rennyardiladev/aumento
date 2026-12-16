// Lo que la cabecera necesita saber: si este teléfono tiene una sesión abierta.
// Nunca devuelve el pedido completo, solo la inicial y el nombre del cliente.

import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import { pedidoPorId } from "@/lib/pedidos";
import { COOKIE, idDelToken, inicial } from "@/lib/sesion";

export const dynamic = "force-dynamic";

export async function GET() {
  const sinCache = { headers: { "cache-control": "no-store" } };
  const id = idDelToken((await cookies()).get(COOKIE)?.value);
  if (!id) return NextResponse.json({ cliente: null }, sinCache);

  const pedido = await pedidoPorId(id);
  if (!pedido) return NextResponse.json({ cliente: null }, sinCache);

  return NextResponse.json(
    { cliente: { inicial: inicial(pedido.cliente_nombre), nombre: pedido.cliente_nombre } },
    sinCache
  );
}
