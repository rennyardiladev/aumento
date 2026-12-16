"use server";

import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { buscarPorWhatsappYCodigo } from "@/lib/pedidos";
import { COOKIE, crearToken, opcionesCookie } from "@/lib/sesion";

const soloDigitos = (s: string) => s.replace(/\D/g, "");

/**
 * Recuperar el acceso cuando ya no está la sesión en el teléfono:
 * el WhatsApp con el que se hizo el pedido y el código de 8 caracteres.
 */
export async function recuperar(fd: FormData): Promise<void> {
  const whatsapp = soloDigitos(String(fd.get("whatsapp") ?? ""));
  const codigo = String(fd.get("codigo") ?? "")
    .toUpperCase()
    .replace(/[^0-9A-Z]/g, "");

  if (whatsapp.length < 8 || codigo.length !== 8) redirect("/mi-pedido?error=1");

  const pedido = await buscarPorWhatsappYCodigo(whatsapp, codigo);
  if (!pedido) {
    // Una pausa corta frena los intentos a ciegas contra los códigos.
    await new Promise((r) => setTimeout(r, 800));
    redirect("/mi-pedido?error=1");
  }

  const token = crearToken(pedido.id);
  if (!token) redirect("/mi-pedido?error=1");

  (await cookies()).set(COOKIE, token, opcionesCookie());
  redirect("/mi-pedido");
}

export async function cerrar(): Promise<void> {
  (await cookies()).delete(COOKIE);
  redirect("/mi-pedido");
}
