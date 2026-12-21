// Aviso de pago de NOWPayments (IPN). Aqui se marca el pedido como pagado.
//
// Como se protege:
//  1. Si el secreto de IPN esta configurado, la firma HMAC-SHA512 tiene que
//     coincidir; si no, se rechaza el aviso.
//  2. En todos los casos se le pregunta a la API de NOWPayments por ese pago.
//     Un aviso inventado no puede crear un pago que la cuenta no tiene, y el
//     pedido tiene que ser el mismo que responde la API.
//  3. Solo se aprueban pedidos que siguen pendientes.

import { marcarPagado, pedidoPorId } from "@/lib/pedidos";
import { estadoPago, firmaValida, ipnConSecreto, pagoSuficiente } from "@/lib/nowpayments";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

function responder(cuerpo: Record<string, unknown>, status = 200): Response {
  return new Response(JSON.stringify(cuerpo), {
    status,
    headers: { "Content-Type": "application/json", "Cache-Control": "no-store" },
  });
}

export async function POST(req: Request): Promise<Response> {
  const crudo = await req.text();

  let aviso: Record<string, unknown>;
  try {
    aviso = JSON.parse(crudo) as Record<string, unknown>;
  } catch {
    return responder({ ok: false, error: "cuerpo invalido" }, 400);
  }

  const paymentId = String(aviso.payment_id ?? "");
  const orderId = String(aviso.order_id ?? "");
  const estadoAviso = String(aviso.payment_status ?? "");
  if (!paymentId || !orderId) return responder({ ok: false, error: "faltan datos" }, 400);

  const firma = req.headers.get("x-nowpayments-sig");
  const porFirma = firmaValida(crudo, firma);
  if (ipnConSecreto() && !porFirma) {
    console.error("[nowpayments] firma invalida para el pago", paymentId);
    return responder({ ok: false, error: "firma invalida" }, 401);
  }

  const pago = await estadoPago(paymentId);
  if (!pago) return responder({ ok: false, error: "no se pudo verificar el pago" }, 502);
  if (pago.orderId !== orderId) return responder({ ok: false, error: "el pedido no coincide" }, 400);

  if (!pagoSuficiente(pago)) {
    return responder({ ok: true, estado: pago.estado, aplicado: false });
  }

  const pedido = await pedidoPorId(orderId);
  if (!pedido) return responder({ ok: false, error: "pedido desconocido" }, 404);
  if (pedido.estado === "aprobado") return responder({ ok: true, ya: true });

  const aplicado = await marcarPagado(orderId, {
    paymentId,
    estado: pago.estado,
    montoUsd: pago.montoUsd,
    montoRecibido: pago.pagadoReal,
    montoEsperado: pago.montoEsperado,
    moneda: pago.moneda,
    firma: porFirma,
  });

  return responder({ ok: aplicado, aplicado, estado: pago.estado, aviso: estadoAviso });
}

/** Una visita normal a esta direccion no hace nada. */
export async function GET(): Promise<Response> {
  return responder({ ok: true, uso: "IPN de NOWPayments" });
}
