// Acceso a la base de pedidos (Supabase). Solo se usa en el servidor.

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

export async function estadoPedido(id: string): Promise<{ estado: string } | null> {
  const r = await pedir(`/rest/v1/pedidos?id=eq.${encodeURIComponent(id)}&select=estado`);
  if (!r.ok) return null;
  const filas = (await r.json()) as { estado: string }[];
  return filas[0] ?? null;
}
