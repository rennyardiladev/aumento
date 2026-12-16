import Link from "next/link";
import { PLAT, PLAT_KEYS, PAQUETES_POR_PLATAFORMA } from "@/lib/plataformas";

const fmt = (n: number) => n.toLocaleString("es-CO");

const PREGUNTAS = [
  {
    q: "¿Cuánto tardan en llegar los seguidores?",
    a: "El pedido se activa el mismo día, normalmente en menos de dos horas después de confirmar el pago. Te avisamos por WhatsApp cuando queda listo.",
  },
  {
    q: "¿Necesito dar mi contraseña?",
    a: "No. Solo el nombre de usuario o el enlace del perfil. El perfil tiene que estar público mientras se entrega el pedido.",
  },
  {
    q: "¿Cómo se paga?",
    a: "Por Nequi o por USDT (BNB Smart Chain, BEP20). Envías el pago, mandas el número de comprobante y revisamos el pedido a mano.",
  },
  {
    q: "¿Sirve para Colombia y Venezuela?",
    a: "Sí. Se atiende desde cualquier país de Latinoamérica; los precios están en pesos colombianos y el pago en USDT se calcula con la tasa del día.",
  },
  {
    q: "¿Los seguidores se caen?",
    a: "Puede haber una caída normal en las primeras 24 horas. Si baja mucho, escríbenos por WhatsApp y lo reponemos.",
  },
];

const ARTICULOS = [
  { slug: "comprar-seguidores-vs-organico", t: "Comprar seguidores o crecer orgánico: qué conviene" },
  { slug: "como-aumentar-seguidores-instagram-2024", t: "Cómo aumentar seguidores en Instagram" },
  { slug: "algoritmo-tiktok-viral-2024", t: "Cómo funciona el algoritmo de TikTok" },
];

export function SeoContenido() {
  const faq = {
    "@context": "https://schema.org",
    "@type": "FAQPage",
    mainEntity: PREGUNTAS.map((p) => ({
      "@type": "Question",
      name: p.q,
      acceptedAnswer: { "@type": "Answer", text: p.a },
    })),
  };

  return (
    <section className="card" style={{ marginTop: 8 }}>
      <h2 style={{ fontSize: 19, marginTop: 0, marginBottom: 10 }}>Cómo comprar seguidores en Colombia, paso a paso</h2>
      <ol style={{ paddingLeft: 20, margin: "8px 0 18px", lineHeight: 1.6 }}>
        <li>Escribe tu usuario y pulsa <b>Verificar</b>. Leemos tu perfil público y te mostramos cuántos seguidores tienes hoy.</li>
        <li>Elige el paquete. El precio por cada 1.000 seguidores cambia según la plataforma y está a la vista, sin letra pequeña.</li>
        <li>Paga por <b>Nequi</b> o <b>USDT</b>, manda el número de comprobante y listo: el pedido se activa el mismo día.</li>
      </ol>

      <h2 style={{ fontSize: 19, marginTop: 26, marginBottom: 6 }}>Precio de seguidores por plataforma</h2>
      <p className="sm" style={{ marginTop: 0 }}>
        Precio por cada 1.000 seguidores, en pesos colombianos. Se paga una sola vez, sin suscripción.
      </p>
      <div style={{ overflowX: "auto", margin: "10px 0 18px" }}>
        <table style={{ width: "100%", borderCollapse: "collapse", fontSize: 14 }}>
          <thead>
            <tr style={{ textAlign: "left", borderBottom: "1px solid var(--bd)" }}>
              <th style={{ padding: "8px 6px" }}>Plataforma</th>
              <th style={{ padding: "8px 6px" }}>Por 1.000</th>
              <th style={{ padding: "8px 6px" }}>Paquete de 1.000</th>
            </tr>
          </thead>
          <tbody>
            {PLAT_KEYS.map((k) => {
              const mil = PAQUETES_POR_PLATAFORMA[k].find((p) => p.n === 1000);
              const base = PAQUETES_POR_PLATAFORMA[k][0];
              return (
                <tr key={k} style={{ borderBottom: "1px solid var(--bd)" }}>
                  <td style={{ padding: "8px 6px" }}>{PLAT[k].nombre}</td>
                  <td style={{ padding: "8px 6px" }}>${fmt(base ? (base.p / base.n) * 1000 : 0)}</td>
                  <td style={{ padding: "8px 6px" }}>${fmt(mil?.p ?? 0)}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      <h2 style={{ fontSize: 20 }}>Preguntas frecuentes</h2>
      <div style={{ marginTop: 8 }}>
        {PREGUNTAS.map((p) => (
          <details key={p.q} style={{ borderBottom: "1px solid var(--bd)", padding: "10px 0" }}>
            <summary style={{ cursor: "pointer", fontWeight: 600 }}>{p.q}</summary>
            <p className="sm" style={{ margin: "8px 0 0" }}>{p.a}</p>
          </details>
        ))}
      </div>

      <h2 style={{ fontSize: 20, marginTop: 22 }}>Para aprender antes de comprar</h2>
      <ul style={{ paddingLeft: 18, margin: "8px 0 0", lineHeight: 1.8 }}>
        {ARTICULOS.map((a) => (
          <li key={a.slug}>
            <Link href={`/blog/${a.slug}`}>{a.t}</Link>
          </li>
        ))}
        <li><Link href="/blog">Ver todos los artículos del blog</Link></li>
      </ul>

      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(faq) }} />
    </section>
  );
}
