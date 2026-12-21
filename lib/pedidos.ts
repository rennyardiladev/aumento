// Acceso a la base de pedidos (Supabase). Solo se usa en el servidor.

import { codigoCorto } from "./sesion";

const URL_BASE = process.env.SUPABASE_URL ?? "";
const LLAVE = process.env.SUPABASE_SERVICE_KEY ?? "";

export interface Pedido {
  id: string;
  creado_en: string;
  cliente_nombre: string;
  cliente_whatsapp: string;
  cliente_correo: string | null;
  plataforma: string;
  usuario: string;
  seguidores: number | null;
  paquete: number;
  precio_cop: number;
  metodo: string;
  cuenta_destino: string;
  comprobante_url: string | null;
  comprobante_texto: string | null;
  estado: "pendiente" | "aprobado" | "rechazado";
  aprobado_por: string | null;
  aprobado_en: string | null;
  notas: string | null;
}

export interface DatosPedido {
  nombre: string;
  whatsapp: string;
  correo?: string;
  plataforma: string;
  usuario: string;
  seguidores?: number | null;
  paquete: number;
  precio: number;
  metodo: string;
  cuenta: string;
  comprobante_texto?: string;
  comprobante_url?: string;
}

export function baseLista(): boolean {
  return Boolean(URL_BASE && LLAVE);
}

async function pedir(ruta: string, init: RequestInit = {}): Promise<Response> {
  if (!baseLista()) throw new Error("Base de datos sin configurar");
  return fetch(`${URL_BASE}${ruta}`, {
    ...init,
    headers: {
      apikey: LLAVE,
      Authorization: `Bearer ${LLAVE}`,
      "Content-Type": "application/json",
      ...(init.headers ?? {}),
    },
    cache: "no-store",
  });
}

/** Configuración de pagos guardada en la base (Nequi, USDT, WhatsApp). */
export async function leerConfig(): Promise<Record<string, string>> {
  if (!baseLista()) return {};
  try {
    const r = await pedir("/rest/v1/config?select=clave,valor");
    if (!r.ok) return {};
    const filas = (await r.json()) as { clave: string; valor: string }[];
    return Object.fromEntries(filas.map((f) => [f.clave, f.valor]));
  } catch {
    return {};
  }
}

export async function crearPedido(datos: DatosPedido): Promise<string> {
  const r = await pedir("/rest/v1/rpc/crear_pedido", {
    method: "POST",
    body: JSON.stringify({ p: datos }),
  });
  const cuerpo = await r.text();
  if (!r.ok) throw new Error(`No se pudo guardar el pedido: ${cuerpo.slice(0, 200)}`);
  const data = JSON.parse(cuerpo) as { id: string };
  return data.id;
}

export async function subirComprobante(id: string, archivo: File): Promise<string | null> {
  if (!baseLista()) return null;
  const nombre = `${id}-${archivo.name.replace(/[^a-zA-Z0-9._-]/g, "_").slice(-60)}`;
  const r = await fetch(`${URL_BASE}/storage/v1/object/comprobantes/${nombre}`, {
    method: "POST",
    headers: {
      apikey: LLAVE,
      Authorization: `Bearer ${LLAVE}`,
      "Content-Type": archivo.type || "application/octet-stream",
      "x-upsert": "true",
    },
    body: Buffer.from(await archivo.arrayBuffer()),
  });
  if (!r.ok) {
    console.error("[pedidos] no se pudo subir el comprobante:", r.status, (await r.text()).slice(0, 200));
    return null;
  }
  return `${URL_BASE}/storage/v1/object/comprobantes/${nombre}`;
}

export async function marcarComprobante(id: string, url: string): Promise<void> {
  await pedir(`/rest/v1/pedidos?id=eq.${encodeURIComponent(id)}`, {
    method: "PATCH",
    headers: { Prefer: "return=minimal" },
    body: JSON.stringify({ comprobante_url: url }),
  });
}

export async function listarPedidos(estado?: string): Promise<Pedido[]> {
  const filtro = estado ? `&estado=eq.${estado}` : "";
  const r = await pedir(`/rest/v1/pedidos?select=*&order=creado_en.desc&limit=200${filtro}`);
  if (!r.ok) return [];
  return (await r.json()) as Pedido[];
}

export async function cambiarEstado(id: string, estado: "aprobado" | "rechazado", notas?: string): Promise<boolean> {
  const r = await pedir(`/rest/v1/pedidos?id=eq.${encodeURIComponent(id)}`, {
    method: "PATCH",
    headers: { Prefer: "return=minimal" },
    body: JSON.stringify({
      estado,
      aprobado_por: "panel",
      aprobado_en: new Date().toISOString(),
      notas: notas ?? null,
    }),
  });
  return r.ok;
}

/** El mismo número escrito con y sin indicativo: se prueban las dos formas. */
function variantesWhatsapp(digitos: string): string[] {
  const formas = new Set<string>([digitos]);
  if (digitos.length > 10) formas.add(digitos.slice(-10));
  if (digitos.length === 10) formas.add(`57${digitos}`);
  return [...formas];
}

/** Un pedido por su id. Es la única lectura que usa la sesión del cliente. */
export async function pedidoPorId(id: string): Promise<Pedido | null> {
  if (!baseLista()) return null;
  const r = await pedir(`/rest/v1/pedidos?id=eq.${encodeURIComponent(id)}&select=*&limit=1`);
  if (!r.ok) return null;
  const filas = (await r.json()) as Pedido[];
  return filas[0] ?? null;
}

/**
 * Recuperar el acceso sin sesión: el WhatsApp con el que se hizo el pedido y el
 * código corto. Sin los dos no se devuelve nada.
 */
export async function buscarPorWhatsappYCodigo(whatsapp: string, codigo: string): Promise<Pedido | null> {
  if (!baseLista()) return null;
  const lista = variantesWhatsapp(whatsapp)
    .map((v) => encodeURIComponent(`"${v}"`))
    .join(",");
  const r = await pedir(
    `/rest/v1/pedidos?select=*&cliente_whatsapp=in.(${lista})&order=creado_en.desc&limit=50`
  );
  if (!r.ok) return null;
  const filas = (await r.json()) as Pedido[];
  const buscado = codigo.trim().toUpperCase();
  return filas.find((p) => codigoCorto(p.id) === buscado) ?? null;
}

export async function estadoPedido(id: string): Promise<{ estado: string } | null> {
  const r = await pedir(`/rest/v1/pedidos?id=eq.${encodeURIComponent(id)}&select=estado`);
  if (!r.ok) return null;
  const filas = (await r.json()) as { estado: string }[];
  return filas[0] ?? null;
}

/**
 * Marca el pedido como pagado cuando la pasarela confirma el pago.
 * Solo toca pedidos que siguen pendientes: si llega dos veces, la segunda no
 * hace nada y nunca se reescribe un pedido ya aprobado o rechazado a mano.
 */
export async function marcarPagado(
  id: string,
  datos: {
    paymentId: string;
    estado: string;
    montoUsd: number;
    montoRecibido?: number;
    montoEsperado?: number;
    moneda: string;
    firma: boolean;
  }
): Promise<boolean> {
  const notas = [
    `NOWPayments: pago ${datos.paymentId}`,
    `estado ${datos.estado}`,
    `${datos.montoUsd} USD en ${datos.moneda || "cripto"}`,
    datos.montoEsperado ? `recibido ${datos.montoRecibido ?? 0} de ${datos.montoEsperado}` : "",
    datos.firma ? "firma verificada" : "verificado por API",
  ].filter(Boolean).join(" · ");

  const r = await pedir(`/rest/v1/pedidos?id=eq.${encodeURIComponent(id)}&estado=eq.pendiente`, {
    method: "PATCH",
    headers: { Prefer: "return=minimal" },
    body: JSON.stringify({
      estado: "aprobado",
      aprobado_por: "nowpayments",
      aprobado_en: new Date().toISOString(),
      notas,
    }),
  });
  if (!r.ok) console.error("[pedidos] no se pudo marcar el pago:", r.status, (await r.text()).slice(0, 200));
  return r.ok;
}
