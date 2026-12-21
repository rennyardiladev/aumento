// Aviso por correo cuando entra un pedido. Si falta la clave, no hace nada.

export interface ResumenPedido {
  id: string;
  nombre: string;
  whatsapp: string;
  correo?: string;
  plataforma: string;
  usuario: string;
  paquete: number;
  precio: number;
  metodo: string;
  servicio?: string;
}

export async function avisarPedido(p: ResumenPedido): Promise<void> {
  const clave = process.env.RESEND_API_KEY;
  if (!clave) return;

  const destino = process.env.AVISO_EMAIL || "rennyardiladev@gmail.com";
  const corto = p.id.slice(0, 8).toUpperCase();
  const texto = [
    `Pedido ${corto}`,
    "",
    `Cliente: ${p.nombre} · ${p.whatsapp}${p.correo ? " · " + p.correo : ""}`,
    `Perfil: ${p.plataforma} @${p.usuario}`,
    `Paquete: ${p.paquete} ${p.servicio === "likes" ? "likes" : "seguidores"}`,
    `Monto: $${p.precio.toLocaleString("es-CO")} COP`,
    `Método: ${p.metodo === "usdt" ? "USDT" : p.metodo === "nowpay" ? "Cripto automático (NOWPayments)" : "Nequi"}`,
    "",
    "Revísalo en el panel: https://aumento-two.vercel.app/panel",
  ].join("\n");

  try {
    const r = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: { Authorization: `Bearer ${clave}`, "Content-Type": "application/json" },
      body: JSON.stringify({
        from: process.env.AVISO_FROM || "Aumento de Seguidores <onboarding@resend.dev>",
        to: [destino],
        subject: `Pedido nuevo ${corto} · ${p.paquete} ${p.servicio === "likes" ? "likes" : "seguidores"} en ${p.plataforma}`,
        text: texto,
      }),
    });
    if (!r.ok) console.error("[aviso] Resend respondió", r.status, (await r.text()).slice(0, 200));
  } catch (error) {
    console.error("[aviso] no se pudo enviar el correo:", error);
  }
}
