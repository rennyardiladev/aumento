// Cobro automatico con cripto por la API de NOWPayments. Solo se usa en el servidor.
//
// Variables (secretos del Worker, nunca en el codigo):
//   NOWPAYMENTS_API_KEY      clave de API de la cuenta (obligatoria para activar el cobro)
//   NOWPAYMENTS_IPN_SECRET   secreto de IPN, si se tiene: activa la revision de la firma
//   NOWPAYMENTS_API_BASE     opcional, para pruebas (https://api-sandbox.nowpayments.io/v1)
//   NOWPAYMENTS_PAY_CURRENCY opcional, fija la moneda (ej. usdtbsc). Vacio = el cliente elige.

import { createHmac, timingSafeEqual } from "node:crypto";

const API = (process.env.NOWPAYMENTS_API_BASE || "https://api.nowpayments.io/v1").replace(/\/+$/, "");
const LLAVE = process.env.NOWPAYMENTS_API_KEY || "";
const SECRETO_IPN = process.env.NOWPAYMENTS_IPN_SECRET || "";

/** Estados en los que el dinero ya esta confirmado en la red. */
export const PAGADOS = new Set(["confirmed", "finished"]);

/**
 * Cuanto se acepta de menos sin dejar el pedido colgado. Las casas de cambio
 * (Binance y otras) cobran la comision de retiro del monto, asi que casi nunca
 * llega el centavo exacto. Con 0.98 un pago corto de verdad sigue pendiente.
 */
export const TOLERANCIA = (() => {
  const v = Number(process.env.NOWPAYMENTS_TOLERANCIA ?? 0.98);
  return Number.isFinite(v) && v > 0 && v <= 1 ? v : 0.98;
})();

export function criptoListo(): boolean {
  return Boolean(LLAVE);
}

export interface Factura {
  id: string;
  url: string;
}

/** Crea la factura (invoice) y devuelve el enlace de la pasarela. */
export async function crearFactura(datos: {
  pedidoId: string;
  montoUsd: number;
  descripcion: string;
  ipnUrl: string;
  volverUrl: string;
  cancelarUrl: string;
}): Promise<Factura> {
  if (!criptoListo()) throw new Error("El cobro con cripto no esta configurado.");

  const cuerpo: Record<string, unknown> = {
    price_amount: Number(datos.montoUsd.toFixed(2)),
    price_currency: "usd",
    order_id: datos.pedidoId,
    order_description: datos.descripcion.slice(0, 200),
    ipn_callback_url: datos.ipnUrl,
    success_url: datos.volverUrl,
    cancel_url: datos.cancelarUrl,
    is_fixed_rate: false,
    is_fee_paid_by_user: false,
  };
  // La factura se crea en USDT por BSC (BEP20): la misma red de la billetera de
  // Renny y la de minimo mas bajo, asi ningun paquete queda por debajo.
  cuerpo.pay_currency = process.env.NOWPAYMENTS_PAY_CURRENCY || "usdtbsc";

  const r = await fetch(`${API}/invoice`, {
    method: "POST",
    headers: { "x-api-key": LLAVE, "Content-Type": "application/json" },
    body: JSON.stringify(cuerpo),
    cache: "no-store",
  });
  const texto = await r.text();
  if (!r.ok) throw new Error(`NOWPayments respondio ${r.status}: ${texto.slice(0, 300)}`);

  let data: { id?: string | number; invoice_url?: string };
  try {
    data = JSON.parse(texto);
  } catch {
    throw new Error("NOWPayments devolvio una respuesta que no se entiende.");
  }
  if (!data.invoice_url) throw new Error("NOWPayments no devolvio el enlace de pago.");
  return { id: String(data.id ?? ""), url: String(data.invoice_url) };
}

/** Ordena las claves de arriba a abajo, como pide NOWPayments para firmar. */
function ordenar(valor: unknown): unknown {
  if (Array.isArray(valor)) return valor.map(ordenar);
  if (valor && typeof valor === "object") {
    const objeto = valor as Record<string, unknown>;
    const salida: Record<string, unknown> = {};
    for (const clave of Object.keys(objeto).sort()) salida[clave] = ordenar(objeto[clave]);
    return salida;
  }
  return valor;
}

/** Firma del IPN: HMAC-SHA512 del cuerpo ordenado, con el secreto de IPN. */
export function firmaValida(cuerpoCrudo: string, firma: string | null): boolean {
  if (!SECRETO_IPN || !firma) return false;
  let datos: unknown;
  try {
    datos = JSON.parse(cuerpoCrudo);
  } catch {
    return false;
  }
  const esperada = createHmac("sha512", SECRETO_IPN).update(JSON.stringify(ordenar(datos))).digest("hex");
  const a = Buffer.from(esperada, "utf8");
  const b = Buffer.from(firma.trim().toLowerCase(), "utf8");
  return a.length === b.length && timingSafeEqual(a, b);
}

export function ipnConSecreto(): boolean {
  return Boolean(SECRETO_IPN);
}

export interface Pago {
  estado: string;
  orderId: string;
  montoUsd: number;
  montoEsperado: number;
  moneda: string;
  pagadoReal: number;
}

/**
 * Un pago vale si la pasarela lo da por bueno Y llego al menos la tolerancia.
 * El monto se revisa siempre: la pasarela puede marcar como "finished" un pago
 * que llego corto (ajuste de depositos), y el pedido no se aprueba por eso.
 */
export function pagoSuficiente(p: Pago): boolean {
  if (!PAGADOS.has(p.estado) && p.estado !== "partially_paid") return false;
  if (!p.montoEsperado || p.montoEsperado <= 0) return false;
  return p.pagadoReal / p.montoEsperado >= TOLERANCIA;
}

/**
 * Consulta el pago en NOWPayments. Esta es la revision que manda: un aviso
 * falso no puede inventar un pago que la cuenta no tenga.
 */
export async function estadoPago(paymentId: string): Promise<Pago | null> {
  if (!criptoListo() || !paymentId) return null;
  const r = await fetch(`${API}/payment/${encodeURIComponent(paymentId)}`, {
    headers: { "x-api-key": LLAVE },
    cache: "no-store",
  });
  if (!r.ok) return null;
  let d: Record<string, unknown>;
  try {
    d = await r.json();
  } catch {
    return null;
  }
  return {
    estado: String(d.payment_status ?? ""),
    orderId: String(d.order_id ?? ""),
    montoUsd: Number(d.price_amount ?? 0),
    montoEsperado: Number(d.pay_amount ?? 0),
    moneda: String(d.pay_currency ?? ""),
    pagadoReal: Number(d.actually_paid ?? 0),
  };
}
