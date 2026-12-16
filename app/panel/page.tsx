import { cookies } from "next/headers";
import { listarPedidos, baseLista, type Pedido } from "@/lib/pedidos";
import { aprobar, entrar, rechazar, salir } from "./actions";
import { horaCO } from "@/lib/fechas";

export const dynamic = "force-dynamic";

const fmt = (n: number) => n.toLocaleString("es-CO");

function fecha(iso: string): string {
  // Hora de Colombia, no la del servidor (UTC).
  return horaCO(iso);
}

function Tarjeta({ p }: { p: Pedido }) {
  return (
    <article style={{ border: "1px solid var(--bd, #e5e5e5)", borderRadius: 12, padding: 14, marginBottom: 12 }}>
      <div style={{ display: "flex", justifyContent: "space-between", gap: 12, flexWrap: "wrap" }}>
        <div>
          <b>{p.cliente_nombre}</b> · {p.cliente_whatsapp}
          {p.cliente_correo ? <span style={{ opacity: 0.7 }}> · {p.cliente_correo}</span> : null}
          <div style={{ fontSize: 13, opacity: 0.75 }}>{fecha(p.creado_en)}</div>
        </div>
        <div style={{ textAlign: "right" }}>
          <b>${fmt(p.precio_cop)} COP</b>
          <div style={{ fontSize: 13 }}>
            {fmt(p.paquete)} en {p.plataforma} · @{p.usuario}
          </div>
          <div style={{ fontSize: 13, opacity: 0.75 }}>
            {p.metodo.toUpperCase()} → {p.cuenta_destino}
          </div>
        </div>
      </div>

      <div style={{ fontSize: 13, marginTop: 8 }}>
        {p.comprobante_url ? (
          <a href={p.comprobante_url} target="_blank" rel="noreferrer">Ver comprobante</a>
        ) : (
          <span style={{ opacity: 0.6 }}>Sin comprobante adjunto</span>
        )}
      </div>

      <form action={p.estado === "pendiente" ? aprobar : aprobar} style={{ display: "flex", gap: 8, marginTop: 10 }}>
        <input type="hidden" name="id" value={p.id} />
        <input name="notas" placeholder="Nota (opcional)" style={{ flex: 1, padding: 8, borderRadius: 8, border: "1px solid #ddd" }} />
        <button formAction={aprobar} style={{ padding: "8px 14px", borderRadius: 8, border: 0, background: "#128c4a", color: "#fff", fontWeight: 600 }}>Aprobar</button>
        <button formAction={rechazar} style={{ padding: "8px 14px", borderRadius: 8, border: "1px solid #ddd", background: "#fff", color: "#b3261e", fontWeight: 600 }}>Rechazar</button>
      </form>
    </article>
  );
}

export default async function Panel() {
  const clave = (await cookies()).get("panel_aumento")?.value;
  const autorizado = Boolean(clave && process.env.PANEL_CLAVE && clave === process.env.PANEL_CLAVE);

  if (!autorizado) {
    return (
      <main style={{ maxWidth: 420, margin: "80px auto", padding: 20 }}>
        <h1 style={{ fontSize: 22, marginBottom: 12 }}>Panel de pedidos</h1>
        <form action={entrar} style={{ display: "flex", flexDirection: "column", gap: 10 }}>
          <input name="clave" type="password" placeholder="Clave del panel" autoComplete="current-password"
                 style={{ padding: 12, borderRadius: 10, border: "1px solid #ddd" }} />
          <button style={{ padding: 12, borderRadius: 10, border: 0, background: "#111", color: "#fff", fontWeight: 700 }}>
            Entrar
          </button>
        </form>
      </main>
    );
  }

  if (!baseLista()) {
    return <main style={{ maxWidth: 700, margin: "60px auto", padding: 20 }}>La base de datos no está configurada.</main>;
  }

  const pedidos = await listarPedidos();
  const pendientes = pedidos.filter((p) => p.estado === "pendiente");
  const otros = pedidos.filter((p) => p.estado !== "pendiente");

  return (
    <main style={{ maxWidth: 860, margin: "40px auto", padding: 20 }}>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
        <h1 style={{ fontSize: 24 }}>Pedidos · {pendientes.length} pendientes</h1>
        <form action={salir}><button style={{ background: "none", border: 0, color: "#666", cursor: "pointer" }}>Salir</button></form>
      </div>

      <h2 style={{ fontSize: 16, margin: "20px 0 10px" }}>Pendientes</h2>
      {pendientes.length === 0 && <p style={{ opacity: 0.6 }}>No hay pedidos pendientes.</p>}
      {pendientes.map((p) => <Tarjeta key={p.id} p={p} />)}

      <h2 style={{ fontSize: 16, margin: "28px 0 10px" }}>Aprobados y rechazados</h2>
      {otros.length === 0 && <p style={{ opacity: 0.6 }}>Todavía no hay pedidos cerrados.</p>}
      {otros.map((p) => (
        <div key={p.id} style={{ fontSize: 14, padding: "8px 0", borderBottom: "1px solid #eee" }}>
          <b>{p.estado}</b> · {p.cliente_nombre} · {fmt(p.paquete)} en {p.plataforma} @{p.usuario} · ${fmt(p.precio_cop)}
          {p.aprobado_en ? <span style={{ opacity: 0.6 }}> · {fecha(p.aprobado_en)}</span> : null}
          {p.notas ? <span style={{ opacity: 0.6 }}> · {p.notas}</span> : null}
        </div>
      ))}
    </main>
  );
}
