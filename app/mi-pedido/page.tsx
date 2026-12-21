// El panel del cliente: solo su pedido, y solo con su token.
// Si no hay sesión en el teléfono, aquí mismo puede recuperarla con su
// WhatsApp y el código del pedido.

import type { Metadata } from "next";
import Link from "next/link";
import { cookies } from "next/headers";
import { cerrar, recuperar } from "@/app/actions/sesion";
import { CFG } from "@/lib/config";
import { baseLista, pedidoPorId, type Pedido } from "@/lib/pedidos";
import { COOKIE, codigoCorto, idDelToken } from "@/lib/sesion";
import { CO_MS, diaCO, enCO, horaCO, horaTextoCO, sumarHabiles } from "@/lib/fechas";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Mi pedido",
  robots: { index: false, follow: false },
};

const fmt = (n: number) => n.toLocaleString("es-CO");

// Nombre del metodo de pago tal como lo ve el cliente.
const METODO: Record<string, string> = {
  nequi: "Nequi",
  usdt: "USDT",
  nowpay: "Cripto (automático)",
};
const metodoTexto = (m: string) => METODO[m] ?? m;

function enlaceWhatsApp(p: Pedido): string {
  const codigo = codigoCorto(p.id);
  const texto =
    p.estado === "pendiente"
      ? p.metodo === "nowpay"
        ? `Hola! Pedido ${codigo}: pagué ${fmt(p.precio_cop)} COP con cripto y quiero confirmar que el pago les llegó.`
        : `Hola! Pedido ${codigo}: ya pagué ${fmt(p.precio_cop)} COP por ${metodoTexto(p.metodo)}. Quiero confirmar que les llegó el comprobante.`
      : `Hola! Quiero saber cómo va el pedido ${codigo} (${fmt(p.paquete)} ${p.plataforma} para @${p.usuario}).`;
  return `https://wa.me/${CFG.wa}?text=${encodeURIComponent(texto)}`;
}

const ETIQUETA: Record<Pedido["estado"], string> = {
  pendiente: "En revisión",
  aprobado: "Activo",
  rechazado: "Rechazado",
};

function Estado({ pedido }: { pedido: Pedido }) {
  if (pedido.estado === "aprobado") {
    const aprobado = enCO(pedido.aprobado_en ?? pedido.creado_en);
    return (
      <>
        <h1 className="panel-titulo">Tu pedido está activo</h1>
        <p className="panel-linea">
          Empezamos a enviar los seguidores. El aumento se completa en 1 a 3 días hábiles.
        </p>
        <p className="panel-linea">
          Aprobado el <b>{horaCO(pedido.aprobado_en ?? pedido.creado_en)}</b>.
        </p>
        <p className="panel-linea">
          Se completa entre el <b>{diaCO(sumarHabiles(aprobado, 1))}</b> y el{" "}
          <b>{diaCO(sumarHabiles(aprobado, 3))}</b>.
        </p>
      </>
    );
  }

  if (pedido.estado === "rechazado") {
    return (
      <>
        <h1 className="panel-titulo">No pudimos activar el pedido</h1>
        <p className="panel-linea">
          El pago no quedó confirmado. Escríbenos por WhatsApp con tu código y lo revisamos el mismo día.
        </p>
      </>
    );
  }

  const estimado = new Date(enCO(pedido.creado_en).getTime() + 2 * 3600 * 1000);
  const vencido = estimado.getTime() < Date.now() + CO_MS;

  return (
    <>
      <h1 className="panel-titulo">Estamos revisando tu pago</h1>
      <p className="panel-linea">
        {pedido.metodo === "nowpay"
          ? "Estamos esperando que la red confirme el pago. En cuanto se confirma, el pedido se activa solo: recarga esta página en unos minutos."
          : "Revisamos tu comprobante y activamos el pedido el mismo día, normalmente en menos de dos horas."}
      </p>
      <p className="panel-linea">
        {vencido ? (
          <>La activación está al caer: si quieres, escríbenos por WhatsApp y la revisamos.</>
        ) : (
          <>
            Activación estimada: antes de las <b>{horaTextoCO(estimado)}</b> del <b>{diaCO(estimado)}</b>.
          </>
        )}
      </p>
    </>
  );
}

function Panel({ pedido }: { pedido: Pedido }) {
  return (
    <>
      <section className="card">
        <div className="pedido-cab">
          <div>
            <span className="sm" style={{ margin: 0 }}>
              Tu código de pedido
            </span>
            <div className="code" style={{ margin: "6px 0 0" }}>
              {codigoCorto(pedido.id)}
            </div>
          </div>
          <span className={`estado ${pedido.estado}`}>{ETIQUETA[pedido.estado]}</span>
        </div>

        <Estado pedido={pedido} />

        <a
          className="btn-primary"
          href={enlaceWhatsApp(pedido)}
          target="_blank"
          rel="noopener noreferrer"
          style={{ marginTop: 16, textAlign: "center" }}
        >
          {pedido.estado === "pendiente" && !pedido.comprobante_url
            ? "Mandar el comprobante por WhatsApp"
            : "Hablar por WhatsApp"}
        </a>
      </section>

      <section className="card">
        <b>Tu pedido</b>
        <div className="detalle">
          <span>Red</span>
          <span style={{ textTransform: "capitalize" }}>{pedido.plataforma}</span>
          <span>Cuenta</span>
          <span>@{pedido.usuario}</span>
          <span>Cantidad</span>
          <span>
            {fmt(pedido.paquete)} {pedido.plataforma === "youtube" ? "suscriptores" : "seguidores"}
          </span>
          <span>Total</span>
          <span>${fmt(pedido.precio_cop)} COP</span>
          <span>Pagaste con</span>
          <span>{metodoTexto(pedido.metodo)}</span>
          <span>Fecha del pedido</span>
          <span>{horaCO(pedido.creado_en)}</span>
        </div>
        <p className="tag" style={{ marginTop: 14 }}>
          Tu sesión queda abierta un año en este teléfono. Si borras los datos del navegador o cambias de
          teléfono, entra otra vez con tu WhatsApp y tu código de pedido.
        </p>
      </section>
    </>
  );
}

function Recuperar({ error }: { error: boolean }) {
  return (
    <section className="card">
      <h1 className="panel-titulo" style={{ marginTop: 0 }}>
        Mi pedido
      </h1>
      <p className="panel-linea" style={{ marginTop: 0 }}>
        Entra con el WhatsApp que usaste al comprar y el código de 8 caracteres que te dimos al terminar.
      </p>
      <form action={recuperar} style={{ marginTop: 16 }}>
        <input
          name="whatsapp"
          type="tel"
          placeholder="Tu WhatsApp"
          autoComplete="tel"
          required
          style={{ display: "block", width: "100%", marginBottom: 10, padding: "14px 16px", borderRadius: 12, border: "2px solid var(--bd)", fontSize: 16 }}
        />
        <input
          name="codigo"
          placeholder="Código del pedido"
          autoCapitalize="characters"
          autoComplete="off"
          required
          maxLength={9}
          style={{ display: "block", width: "100%", marginBottom: 12, padding: "14px 16px", borderRadius: 12, border: "2px solid var(--bd)", fontSize: 16, letterSpacing: 2, textTransform: "uppercase" }}
        />
        <button className="btn-primary" type="submit">
          Ver mi pedido
        </button>
      </form>
      {error ? (
        <div className="msg warn">
          No encontramos un pedido con ese código y ese WhatsApp. Revisa los datos o escríbenos por WhatsApp.
        </div>
      ) : null}
    </section>
  );
}

export default async function MiPedido({
  searchParams,
}: {
  searchParams: Promise<{ error?: string }>;
}) {
  const { error } = await searchParams;
  const id = idDelToken((await cookies()).get(COOKIE)?.value);
  const pedido = id && baseLista() ? await pedidoPorId(id) : null;

  return (
    <div>
      <header className="app-header">
        <div className="header-row">
          <Link href="/" className="logo-container" aria-label="Aumento de Seguidores, inicio">
            <img src="/aumentodeseguidores.webp" alt="Aumento de Seguidores" className="logo-img" />
          </Link>
          {pedido ? (
            <form action={cerrar}>
              <button className="salir" type="submit">
                Cerrar sesión
              </button>
            </form>
          ) : (
            <Link href="/" className="salir">
              Comprar
            </Link>
          )}
        </div>
      </header>

      <main>
        {pedido ? <Panel pedido={pedido} /> : <Recuperar error={error === "1"} />}
      </main>
    </div>
  );
}
