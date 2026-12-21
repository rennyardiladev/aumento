"use client";

import { useState, useCallback, useEffect } from "react";
import { PLAT, PAQUETES_LIKES, paquetesDe, USUARIO_RE, usuarioLimpio, type Plat, type Paquete, type Servicio } from "@/lib/plataformas";
import { consultarPerfil } from "@/app/actions/perfil";
import { registrarPedido, registrarPedidoCripto } from "@/app/actions/pedido";
import { CFG } from "@/lib/config";
import { Hero } from "./Hero";
import { Header } from "./Header";
import { UserPreview } from "./UserPreview";
import Footer from "./Footer";
import { SeoContenido } from "./SeoContenido";

type Metodo = "nequi" | "usdt" | "nowpay";
type Resp = Awaited<ReturnType<typeof consultarPerfil>>;
const fmt = (n: number) => n.toLocaleString("es-CO");

// Tipos de servicio de la web. Seguidores y likes tienen precio; los demás
// quedan a la vista pero apagados hasta que haya precio (no se inventa).
const TIPOS_SERVICIO = [
  { id: "seguidores", nombre: "Seguidores", listo: true },
  { id: "likes", nombre: "Likes", listo: true },
  { id: "comentarios", nombre: "Comentarios", listo: false },
  { id: "guardados", nombre: "Guardados", listo: false },
  { id: "compartidos", nombre: "Compartidos", listo: false },
  { id: "vistas", nombre: "Vistas", listo: false },
];

export default function Home({ pagos = {} }: { pagos?: Record<string, string> }) {
  const [plat, setPlat] = useState<Plat>("instagram");
  const [servicio, setServicio] = useState<Servicio>("seguidores");
  const [input, setInput] = useState("");
  const [usuario, setUsuario] = useState("");
  const [loading, setLoading] = useState(false);
  const [polling, setPolling] = useState(false);
  const [progress, setProgress] = useState<number | null>(null);
  const [perfil, setPerfil] = useState<Resp | null>(null);
  const [err, setErr] = useState("");
  const [sel, setSel] = useState<Paquete | null>(null);
  const [pago, setPago] = useState(false);
  const [metodo, setMetodo] = useState<Metodo>("nequi");
  const [tel, setTel] = useState("");
  const [telErr, setTelErr] = useState(false);
  const [orden, setOrden] = useState("");
  const [nombre, setNombre] = useState("");
  const [correo, setCorreo] = useState("");
  const [comprobante, setComprobante] = useState<File | null>(null);
  const [enviando, setEnviando] = useState(false);
  const [errorPedido, setErrorPedido] = useState("");
  const [comprobanteTexto, setComprobanteTexto] = useState("");
  const [btnProgress, setBtnProgress] = useState(0);
  const [manualMode, setManualMode] = useState(false);
  const [manualLink, setManualLink] = useState("");
  const [manualErr, setManualErr] = useState("");
  const [allUsers, setAllUsers] = useState<string[]>([]);
  const [toast, setToast] = useState<string | null>(null);

  const copyToClipboard = (text: string, label: string) => {
    navigator.clipboard.writeText(text);
    setToast(`${label} copiado: ${text}`);
    setTimeout(() => setToast(null), 3000);
  };

  const P = PLAT[plat];
  const unidad = servicio === "likes" ? "likes" : P.u;
  const bloqueada = !!perfil?.privada && P.privada;
  const listo = !!perfil?.existe && !bloqueada;

  function cambiar(k: Plat) {
    setPlat(k); setInput(""); setPerfil(null); setErr(""); setSel(null); setOrden(""); setPolling(false); setProgress(null); setManualMode(false); setManualLink("");
  }

  // Los usuarios de ejemplo se cargan solo cuando el cliente ya eligió paquete:
  // así no se bajan 77 KB en la primera visita.
  useEffect(() => {
    if (!sel || allUsers.length > 0) return;
    let vivo = true;
    fetch("/users.txt")
      .then(r => r.text())
      .then(text => {
        if (!vivo) return;
        const users = text.split("\n").map(u => u.trim()).filter(u => u.length > 0);
        setAllUsers(users);
      })
      .catch(() => setAllUsers([]));
    return () => { vivo = false; };
  }, [sel, allUsers.length]);

  // Polling para Facebook/TikTok async con progreso
  const pollPerfil = useCallback(async (
    plataforma: Plat,
    user: string,
    snapshotId: string,
    onProgress: (data: Resp) => void,
    onComplete: (data: Resp) => void,
    onError: (error: string) => void
  ) => {
    const maxAttempts = 30;
    const delayMs = 3000;
    let attempt = 0;

    for (attempt = 1; attempt <= maxAttempts; attempt++) {
      await new Promise(resolve => setTimeout(resolve, delayMs));

      try {
        const data = await consultarPerfil(plataforma, user, snapshotId);

        if (data.processing) {
          const runningTime = data.running_time || 0;
          const estimatedProgress = Math.min(95, Math.round((runningTime / 60000) * 100));
          setProgress(estimatedProgress);
          onProgress(data);
          continue;
        }

        setProgress(100);
        if (data.error === undefined && data.existe !== false) {
          onComplete(data);
          return;
        }

        setProgress(null);
        onError(data.error || "Perfil no encontrado");
        return;
      } catch {
        setProgress(null);
        onError("Error de conexión");
        return;
      }
    }

    setProgress(null);
    onError("Tiempo de espera agotado");
  }, []);

  async function verificar() {
    // 1. Quitamos la arroba inicial, eliminamos TODOS los espacios (tanto al rededor como en medio) y pasamos a minúsculas
    const u = input.trim().replace(/^@/, "").replace(/\s+/g, "").toLowerCase();
    
    // Actualizamos el input visualmente para que el usuario note cómo quedó unido
    setInput(u);

    setPerfil(null); setSel(null); setErr(""); setPolling(false); setBtnProgress(0);
    
    // Permitir URLs en Instagram, TikTok, YouTube, Facebook y Spotify
    const esURL = u.includes("instagram.com") || u.includes("tiktok.com") || u.includes("youtube.com") || u.includes("facebook.com") || u.includes("open.spotify.com");
    const esSpotifyID = plat === "spotify" && /^[a-zA-Z0-9]{22}$/.test(u);
    
    if (!esURL && !esSpotifyID && !USUARIO_RE.test(u)) {
      setErr("Usuario no válido. Solo letras, números, punto, guion y guion bajo.");
      return;
    }
    
    setLoading(true);
    const inicio = Date.now();
    setBtnProgress(0);

    const progressInterval = setInterval(() => {
      const seg = (Date.now() - inicio) / 1000;
      setBtnProgress(Math.round(seg * 10) / 10);
    }, 100);

    // Timeout de 1 minuto -> modo manual
    const timeoutMs = 60000;
    const timeoutId = setTimeout(() => {
      clearInterval(progressInterval);
      setManualMode(true);
      setLoading(false);
      setBtnProgress(0);
    }, timeoutMs);

    try {
      const d = await consultarPerfil(plat, u);

      clearInterval(progressInterval);
      clearTimeout(timeoutId);
      setBtnProgress(100);

      // Facebook/TikTok/Instagram async: primera respuesta es processing
      if (d.processing && d.snapshotId && (plat === "facebook" || plat === "tiktok" || plat === "instagram")) {
        setLoading(false);
        setPolling(true);

        pollPerfil(
          plat,
          u,
          d.snapshotId,
          (progressData) => {
            console.log(`[${plat}] Polling:`, progressData);
          },
          (finalData) => {
            setPolling(false);
            setUsuario(u);
            setPerfil(finalData);
          },
          () => {
            setPolling(false);
            setManualMode(true);
            setErr("");
          }
        );
        return;
      }

      // Respuesta directa
      if (d.error) {
        setManualMode(true);
        setErr("");
      } else if (!d.existe) {
        setManualMode(true);
        setErr("");
      } else { 
        setUsuario(u); 
        setPerfil(d); 
      }
    } catch {
      clearInterval(progressInterval);
      clearTimeout(timeoutId);
      setManualMode(true);
      setErr("");
    } finally {
      setLoading(false);
      setTimeout(() => setBtnProgress(0), 600);
    }
  }

  async function verificarManual() {
    // Si pegan el link, se guarda solo el nombre de usuario: nunca "@https://...".
    const u = usuarioLimpio(manualLink, plat);
    if (!u) {
      setManualErr("No pudimos leer el usuario de ese link. Escribe tu usuario, por ejemplo @tuusuario.");
      return;
    }
    setManualErr("");
    setManualMode(false);
    setUsuario(u);
    setPerfil({ existe: true, privada: false, seguidores: null, nombre: undefined, foto: null });
  }

  // Si la red no tiene precios de likes, se vuelve a seguidores.
  useEffect(() => {
    if (servicio === "likes" && !PAQUETES_LIKES[plat]) {
      setServicio("seguidores");
      setSel(null);
    }
  }, [plat, servicio]);

  const criptoActivo = pagos.cripto === "1";
  const etiquetaMetodo = metodo === "nequi" ? "Nequi" : metodo === "nowpay" ? "Cripto automatico" : "USDT";
  const digits = tel.replace(/\D/g, "");
  const tasa = Number(pagos.tasa ?? CFG.trm) || CFG.trm;
  const usdt = sel ? (sel.p / tasa).toFixed(2) : "0.00";
  const usd = usdt;
  const resumen = sel ? `${fmt(sel.n)} ${unidad} para ${usuario} en ${P.nombre}` : "";

  async function confirmar() {
    if (!nombre.trim()) { setErrorPedido("Falta tu nombre."); return; }
    if (correo.trim() && !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(correo.trim())) { setErrorPedido("Revisa el correo o déjalo vacío."); return; }
    if (digits.length < 8) { setTelErr(true); setErrorPedido("Falta tu WhatsApp."); return; }
    if (!comprobanteTexto.trim()) { setErrorPedido("Falta el número de comprobante."); return; }
    setTelErr(false);
    setErrorPedido("");
    if (!sel) return;
    setEnviando(true);
    try {
      const fd = new FormData();
      fd.set("nombre", nombre.trim());
      fd.set("whatsapp", digits);
      fd.set("correo", correo.trim());
      fd.set("plataforma", plat);
      fd.set("usuario", usuario);
      fd.set("seguidores", String(perfil?.seguidores ?? ""));
      fd.set("paquete", String(sel.n));
      fd.set("precio", String(sel.p));
      fd.set("servicio", servicio);
      fd.set("metodo", metodo);
      fd.set("comprobante_texto", comprobanteTexto.trim());
      if (comprobante) fd.set("comprobante", comprobante);
      const res = await registrarPedido(fd);
      if (res.ok && res.id) {
        setOrden(res.id);
        // El pedido ya tiene su sesión: el cliente cae en su panel. Si la sesión
        // no quedó guardada, se queda en esta pantalla con su código y el botón
        // de WhatsApp, que es la información que necesita para reclamarlo.
        try {
          const s = await fetch("/api/sesion", { cache: "no-store" }).then((r) => r.json());
          if (s?.cliente) {
            window.location.href = "/mi-pedido";
            return;
          }
        } catch {
          /* sin sesión confirmada: se queda en la pantalla de pedido recibido */
        }
      } else {
        setErrorPedido(res.error ?? "No se pudo guardar el pedido.");
      }
    } catch {
      setErrorPedido("No se pudo guardar el pedido. Intenta otra vez.");
    } finally {
      setEnviando(false);
    }
  }


  async function pagarCripto() {
    if (!nombre.trim()) { setErrorPedido("Falta tu nombre."); return; }
    if (correo.trim() && !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(correo.trim())) { setErrorPedido("Revisa el correo o déjalo vacío."); return; }
    if (digits.length < 8) { setTelErr(true); setErrorPedido("Falta tu WhatsApp."); return; }
    setTelErr(false);
    setErrorPedido("");
    if (!sel) return;
    setEnviando(true);
    try {
      const fd = new FormData();
      fd.set("nombre", nombre.trim());
      fd.set("whatsapp", digits);
      fd.set("correo", correo.trim());
      fd.set("plataforma", plat);
      fd.set("usuario", usuario);
      fd.set("seguidores", String(perfil?.seguidores ?? ""));
      fd.set("paquete", String(sel.n));
      fd.set("precio", String(sel.p));
      fd.set("servicio", servicio);
      fd.set("metodo", "nowpay");
      const res = await registrarPedidoCripto(fd);
      if (res.ok && res.invoice_url) {
        window.location.href = res.invoice_url;
        return;
      }
      setErrorPedido(res.error ?? "No se pudo abrir el pago con cripto.");
    } catch {
      setErrorPedido("No se pudo abrir el pago con cripto. Intenta otra vez.");
    } finally {
      setEnviando(false);
    }
  }

  const wa = (msg: string) =>
    `https://wa.me/${CFG.wa}?text=` +
    encodeURIComponent(
      `Hola! Pedido ${orden}\n${resumen}\nTotal: $${fmt(sel?.p ?? 0)} ${CFG.moneda}\nMétodo: ${etiquetaMetodo}\n${msg}\nMi WhatsApp: ${digits}`
    );

  return (
    <div style={{ "--g": P.g, "--acc": P.acc } as React.CSSProperties}>
      {!pago ? (
        <>
          <Header activePlat={plat} />
          <Hero activePlat={plat} onChange={cambiar} />
        </>
      ) : (
        <header className="hero" style={{ padding: "24px 16px 32px" }}>
          <h1>Finalizar pedido</h1>
          <p style={{ opacity: .95 }}>Elige cómo pagar. Solo necesitamos tu WhatsApp.</p>
        </header>
      )}

      <main>
        {!pago && (
          <>
            <section className="card">
              <label htmlFor="u"><b>2. Tu usuario de {P.nombre}</b></label>
              
              {!manualMode ? (
                <>
                  <div className="row" style={{ marginTop: 10 }}>
                    <input
                      id="u" value={input} placeholder={P.ph} autoComplete="off" autoCapitalize="off"
                      onChange={(e) => setInput(e.target.value)}
                      onKeyDown={(e) => e.key === "Enter" && verificar()}
                      disabled={loading || polling}
                    />
                    <button onClick={verificar} disabled={loading || polling} style={{ position: "relative", overflow: "hidden", background: loading ? "transparent" : "var(--g)", color: loading ? "var(--tx)" : "#fff" }}>
                      {loading && (
                        <div style={{
                          position: "absolute",
                          inset: 0,
                          width: `${Math.min(95, (btnProgress / 4) * 100)}%`,
                          background: `linear-gradient(90deg, var(--acc), var(--g))`,
                          transition: "width 0.3s ease",
                          zIndex: 0,
                        }} />
                      )}
                      <span style={{ position: "relative", zIndex: 1 }}>
                        {loading
                          ? btnProgress < 1
                            ? "Verificando…"
                            : btnProgress < 2.5
                              ? "Buscando en otra fuente…"
                              : "Casi listo…"
                          : polling
                            ? "Consultando…"
                            : "Verificar"}
                      </span>
                    </button>
                  </div>
                </>
              ) : (
                <div style={{ marginTop: 10 }}>
                  <div className="msg info" style={{ background: "rgba(29,185,84,.15)", border: "1px solid var(--acc)" }}>
                    <b>😊 ¡No te preocupes!</b> No pudimos leer la cuenta automáticamente.
                    <br /><br />
                    Pega aquí el <b>link directo del perfil</b> y continuamos con tu pedido.
                    <br />
                    Si prefieres, al final puedes enviarnos una <b>captura del perfil</b> por WhatsApp.
                  </div>
                  <div className="row" style={{ marginTop: 10 }}>
                    <input
                      id="manual-link"
                      value={manualLink}
                      placeholder="https://www.instagram.com/tuusuario/ o @tuusuario"
                      autoComplete="off"
                      autoCapitalize="off"
                      onChange={(e) => { setManualLink(e.target.value); setManualErr(""); }}
                      onKeyDown={(e) => e.key === "Enter" && verificarManual()}
                    />
                    <button onClick={verificarManual} style={{ background: "var(--acc)" }}>Continuar</button>
                  </div>
                  {manualErr && <div className="msg warn">{manualErr}</div>}
                  <button onClick={() => { setManualMode(false); setManualLink(""); }} style={{ marginTop: 10, background: "transparent", color: "var(--mu)", border: "1px solid var(--bd)" }}>
                    ← Volver a buscar por usuario
                  </button>
                </div>
              )}
              
              {err && !manualMode && <div className="msg warn">{err}</div>}
              {polling && (
                <div style={{ marginTop: 12 }}>
                  <div className="msg info">Consultando {P.nombre}, por favor espere...</div>
                  <div style={{
                    width: "100%",
                    height: 8,
                    backgroundColor: "#efefef",
                    borderRadius: 4,
                    overflow: "hidden",
                    marginTop: 8
                  }}>
                    <div style={{
                      width: `${progress ?? 0}%`,
                      height: "100%",
                      background: `linear-gradient(90deg, var(--acc), var(--g))`,
                      borderRadius: 4,
                      transition: "width 0.5s ease",
                      minWidth: progress ? "2%" : 0
                    }} />
                  </div>
                  <div style={{ textAlign: "right", fontSize: 12, color: "var(--mu)", marginTop: 4 }}>
                    {progress !== null ? `${progress}%` : "Iniciando..."}
                  </div>
                </div>
              )}
              {perfil?.existe && (
                <>
                  <div className="profile" style={{ marginTop: 14 }}>
                    <div className="av">
                      {perfil.foto ? (
                        <img src={perfil.foto} alt={usuario} referrerPolicy="no-referrer" />
                      ) : (
                        usuario[0]?.toUpperCase()
                      )}
                    </div>
                    <div>
                      <b>{perfil.nombre && perfil.nombre !== usuario ? `${perfil.nombre} · ` : ""}@{usuario}</b><br />
                      <span style={{ color: "var(--mu)" }}>
                        {perfil.seguidores == null ? "—" : fmt(perfil.seguidores)} {P.u}
                      </span>
                    </div>
                  </div>
                  {bloqueada ? (
                    <div className="msg warn">Tu cuenta es <b>privada</b>. Cámbiala a pública para poder procesar el pedido y vuelve a verificar.</div>
                  ) : (
                    <div className="msg ok">Cuenta pública verificada ✔</div>
                  )}
                </>
              )}
              <div className="sm" style={{ marginTop: 18, marginBottom: 0 }}>3. Tipo de servicio</div>
                <div className="tipos" role="group" aria-label="Tipo de servicio">
                  {TIPOS_SERVICIO.map((t) => {
                    const disponible = t.listo && (t.id === "seguidores" || (t.id === "likes" && Boolean(PAQUETES_LIKES[plat])));
                    return (
                      <button
                        key={t.id}
                        type="button"
                        className={`tipo${t.id === servicio ? " on" : ""}`}
                        disabled={!disponible}
                        aria-disabled={!disponible}
                        onClick={() => {
                          if (!disponible) return;
                          setServicio(t.id as Servicio);
                          setSel(null);
                          setOrden("");
                          setErrorPedido("");
                        }}
                      >
                        {t.nombre}
                        {!disponible && <span className="prox">Próximamente</span>}
                      </button>
                    );
                  })}
                </div>
            </section>

            {listo && (
              <section className="card">
                <b>4. Elige el paquete</b>
                <div className="pk">
                  {paquetesDe(plat, servicio).map((x) => (
                    <div key={x.n} className={`opt${sel?.n === x.n ? " sel" : ""}`} onClick={() => { setSel(x); setOrden(""); setErrorPedido(""); }}>
                      <b>{fmt(x.n)}</b>{unidad}<br />${fmt(x.p)} {CFG.moneda}
                    </div>
                  ))}
                </div>

                {!sel && <p className="sm" style={{ marginTop: 10 }}>Toca un paquete para seguir.</p>}

                {sel && !orden && (
                  <div style={{ marginTop: 16 }}>
                    <div style={{ border: "1px solid var(--bd)", borderRadius: 12, padding: 14, marginBottom: 14 }}>
                      <b>{fmt(sel.n)} {unidad} en {P.nombre}</b>
                      <div style={{ marginTop: 2 }}><b>${fmt(sel.p)} {CFG.moneda}</b> · pago único</div>
                      <div className="sm" style={{ marginTop: 4 }}>
                        Para @{usuario} · hoy tiene {fmt(perfil?.seguidores ?? 0)} {P.u}
                      </div>
                    </div>

                    <input value={nombre} onChange={(e) => setNombre(e.target.value)} placeholder="Nombre completo" autoComplete="name"
                      style={{ display: "block", width: "100%", marginBottom: 10, padding: "14px 16px", borderRadius: 12, border: "2px solid var(--bd)", fontSize: 16 }} />
                    <input type="email" value={correo} onChange={(e) => setCorreo(e.target.value)} placeholder="Correo (opcional)" autoComplete="email"
                      style={{ display: "block", width: "100%", marginBottom: 10, padding: "14px 16px", borderRadius: 12, border: "2px solid var(--bd)", fontSize: 16 }} />
                    <input type="tel" value={tel} onChange={(e) => setTel(e.target.value)} placeholder="WhatsApp" autoComplete="tel"
                      style={{ display: "block", width: "100%", marginBottom: 14, padding: "14px 16px", borderRadius: 12, border: telErr ? "2px solid #dc3c3c" : "2px solid var(--bd)", fontSize: 16 }} />

                    <b style={{ display: "block", margin: "0 0 8px" }}>Cómo vas a pagar</b>
                    <label style={{ display: "flex", gap: 10, alignItems: "flex-start", padding: 12, borderRadius: 12, border: metodo === "nequi" ? "2px solid var(--acc)" : "1px solid var(--bd)", marginBottom: 8, cursor: "pointer" }}>
                      <input type="radio" name="metodo" checked={metodo === "nequi"} onChange={() => setMetodo("nequi")} style={{ marginTop: 3 }} />
                      <span><b>Nequi</b><br /><span className="sm">Transferencia inmediata a un número.</span></span>
                    </label>
                    <label style={{ display: "flex", gap: 10, alignItems: "flex-start", padding: 12, borderRadius: 12, border: metodo === "usdt" ? "2px solid var(--acc)" : "1px solid var(--bd)", marginBottom: 12, cursor: "pointer" }}>
                      <input type="radio" name="metodo" checked={metodo === "usdt"} onChange={() => setMetodo("usdt")} style={{ marginTop: 3 }} />
                      <span><b>USDT</b><br /><span className="sm">Cripto por {pagos.red || "BNB Smart Chain (BEP20)"}.</span></span>
                    </label>
                    {criptoActivo && (
                      <label style={{ display: "flex", gap: 10, alignItems: "flex-start", padding: 12, borderRadius: 12, border: metodo === "nowpay" ? "2px solid var(--acc)" : "1px solid var(--bd)", marginBottom: 12, cursor: "pointer" }}>
                        <input type="radio" name="metodo" checked={metodo === "nowpay"} onChange={() => { setMetodo("nowpay"); setErrorPedido(""); }} style={{ marginTop: 3 }} />
                        <span><b>Cripto automático</b><br /><span className="sm">USDT por {pagos.red || "BNB Smart Chain (BEP20)"}. El pedido se activa solo cuando el pago se confirma.</span></span>
                      </label>
                    )}

                    {metodo === "nowpay" ? (
                      <div style={{ background: "rgba(0,0,0,.04)", borderRadius: 12, padding: 14, marginBottom: 12 }}>
                        <b>Cripto automático</b><br />
                        Monto: <b>US${usd}</b> <span className="sm">(≈ ${fmt(sel.p)} {CFG.moneda})</span>
                        <p className="sm" style={{ margin: "10px 0 0" }}>
                          Te llevamos a la pasarela segura de NOWPayments para pagar con USDT por {pagos.red || "BNB Smart Chain (BEP20)"}.
                          Cuando el pago se confirma en la red, el pedido queda activo solo: no hay que mandar comprobante.
                        </p>
                      </div>
                    ) : (
                      <>
                    <div style={{ background: "rgba(0,0,0,.04)", borderRadius: 12, padding: 14, marginBottom: 12 }}>
                      <b>{metodo === "nequi" ? "Nequi" : "USDT"}</b><br />
                      {metodo === "nequi"
                        ? <>Número: <code>{pagos.nequi || CFG.nequi}</code></>
                        : <>Dirección: <code style={{ wordBreak: "break-all", fontSize: 12 }}>{pagos.usdt}</code></>}
                      <br />Monto: <b>{metodo === "nequi" ? `$${fmt(sel.p)} ${CFG.moneda}` : `${usdt} USDT`}</b>
                      <p className="sm" style={{ margin: "10px 0 0" }}>
                        {metodo === "nequi"
                          ? "Nequi te va a mostrar el nombre del destinatario antes de confirmar el envío. Revísalo ahí y envía."
                          : "Revisa la red antes de enviar: solo " + (pagos.red || "BNB Smart Chain (BEP20)") + "."}
                      </p>
                      <button onClick={() => copyToClipboard(metodo === "nequi" ? (pagos.nequi || CFG.nequi) : pagos.usdt, "Dato")}
                        style={{ marginTop: 10, padding: "10px 14px", borderRadius: 10, border: "1px solid var(--bd)", background: "#fff", fontWeight: 600, color: "var(--tx)" }}>
                        Copiar {metodo === "nequi" ? "número" : "dirección"}
                      </button>
                    </div>

                    <label className="sm" htmlFor="comp" style={{ display: "block", marginBottom: 4 }}>Número de comprobante o celular desde el que enviaste</label>
                    <input id="comp" value={comprobanteTexto} onChange={(e) => setComprobanteTexto(e.target.value)} placeholder="Ej: 123456 o 300 000 0000"
                      style={{ display: "block", width: "100%", marginBottom: 12, padding: "14px 16px", borderRadius: 12, border: "2px solid var(--bd)", fontSize: 16 }} />

                    <label className="sm" htmlFor="cp" style={{ display: "block", marginBottom: 4 }}>Captura del comprobante (opcional)</label>
                    <input id="cp" type="file" accept="image/*,application/pdf" onChange={(e) => setComprobante(e.target.files?.[0] ?? null)}
                      style={{ display: "block", width: "100%", fontSize: 14, marginBottom: 6 }} />

                      </>
                    )}

                    {errorPedido && <div className="msg warn">{errorPedido}</div>}

                    <button className="btn-primary" onClick={metodo === "nowpay" ? pagarCripto : confirmar} disabled={enviando} style={{ marginTop: 14 }}>
                      {enviando ? "Abriendo el pago…" : metodo === "nowpay" ? `Pagar US$${usd} con cripto` : "Ya pagué, enviar comprobante"}
                    </button>
                  </div>
                )}

                {sel && orden && (
                  <div style={{ marginTop: 16 }}>
                    <h3 style={{ marginTop: 0 }}>Pedido recibido</h3>
                    <p className="sm">Guardamos tu comprobante. Lo revisamos y activamos el pedido el mismo día, normalmente en menos de dos horas. Te escribimos por WhatsApp.</p>
                    <div className="code">{orden.slice(0, 8).toUpperCase()}</div>
                    <a className="btn-primary" target="_blank" rel="noopener noreferrer" href={wa("Ya pagué, adjunto el comprobante.")} style={{ marginTop: 10, textAlign: "center" }}>
                      Mandar el comprobante por WhatsApp
                    </a>
                  </div>
                )}
              </section>
            )}
          </>
        )}
      </main>
      <SeoContenido />
      <Footer />
      {toast && <div className="toast">{toast}</div>}
    </div>
  );
}