"use server";

import { cookies } from "next/headers";
import { crearPedido, leerConfig, marcarComprobante, subirComprobante } from "@/lib/pedidos";
import { avisarPedido } from "@/lib/notificar";
import { usuarioLimpio, type Plat } from "@/lib/plataformas";
import { COOKIE, crearToken, opcionesCookie } from "@/lib/sesion";

export interface ResultadoPedido {
  ok: boolean;
  id?: string;
  error?: string;
}

function texto(fd: FormData, clave: string): string {
  return String(fd.get(clave) ?? "").trim();
}

export async function registrarPedido(fd: FormData): Promise<ResultadoPedido> {
  try {
    const nombre = texto(fd, "nombre");
    const whatsapp = texto(fd, "whatsapp");
    const plataforma = texto(fd, "plataforma");
    // Si llega el link del perfil, se guarda solo el nombre de usuario.
    const usuario = usuarioLimpio(texto(fd, "usuario"), plataforma as Plat);
    const paquete = Number(texto(fd, "paquete"));
    const precio = Number(texto(fd, "precio"));
    const metodo = texto(fd, "metodo") === "usdt" ? "usdt" : "nequi";
    const servicio = texto(fd, "servicio") === "likes" ? "likes" : "seguidores";
    const correo = texto(fd, "correo");
    const comprobanteTexto = texto(fd, "comprobante_texto");

    if (!nombre || !whatsapp) return { ok: false, error: "Faltan tu nombre o tu WhatsApp." };
    if (!comprobanteTexto) return { ok: false, error: "Falta el número de comprobante." };
    if (!usuario || !plataforma) return { ok: false, error: "Falta el usuario verificado." };
    if (!Number.isFinite(paquete) || paquete <= 0 || !Number.isFinite(precio) || precio <= 0) {
      return { ok: false, error: "Paquete o precio inválido." };
    }

    const config = await leerConfig();
    const cuenta = metodo === "usdt" ? (config.usdt_direccion ?? "") : (config.nequi_numero ?? "");

    const id = await crearPedido({
      nombre,
      whatsapp,
      correo,
      plataforma,
      usuario,
      seguidores: Number(texto(fd, "seguidores")) || null,
      paquete,
      precio,
      metodo,
      cuenta,
      comprobante_texto: comprobanteTexto,
    });

    const archivo = fd.get("comprobante");
    if (archivo instanceof File && archivo.size > 0 && archivo.size <= 8 * 1024 * 1024) {
      const url = await subirComprobante(id, archivo);
      if (url) await marcarComprobante(id, url);
    }

    // La sesión queda abierta en este teléfono por un año: al volver, el
    // cliente cae directo en su panel sin escribir nada.
    const token = crearToken(id);
    if (token) (await cookies()).set(COOKIE, token, opcionesCookie());

    await avisarPedido({ id, nombre, whatsapp, correo: correo || undefined, plataforma, usuario, paquete, precio, metodo, servicio });

    return { ok: true, id };
  } catch (error) {
    console.error("[pedido] error:", error);
    return { ok: false, error: error instanceof Error ? error.message : "No se pudo guardar el pedido." };
  }
}
