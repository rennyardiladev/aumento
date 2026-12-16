// Cadena de verificación: servidor propio primero, luego APIs de respaldo.
// Nunca deja una petición colgada: todo tiene presupuesto de tiempo.

import type { Plat } from "../plataformas";
import { guardar, leer } from "./cache";
import { FACEBOOK } from "./facebook";
import { INSTAGRAM } from "./instagram";
import { SPOTIFY } from "./spotify";
import { TIKTOK } from "./tiktok";
import { YOUTUBE } from "./youtube";
import type { Intento, Perfil, Proveedor, Verificacion } from "./tipos";

const PROVEEDORES: Record<Plat, Proveedor[]> = {
  instagram: INSTAGRAM,
  tiktok: TIKTOK,
  youtube: YOUTUBE,
  facebook: FACEBOOK,
  spotify: SPOTIFY,
};

/** Presupuesto total de una verificación (deja margen al límite de Vercel). */
const PRESUPUESTO_MS = 3000;
/** Instagram solo responde por una API con clave, que tarda un poco más. */
const PRESUPUESTO_POR_PLATAFORMA: Partial<Record<Plat, number>> = { instagram: 3600 };

function puntaje(p: Perfil): number {
  if (!p?.existe) return 0;
  let n = 10;
  if (p.seguidores !== null && p.seguidores !== undefined) n += 5;
  if (p.nombre) n += 1;
  if (p.foto) n += 1;
  return n;
}

/** El perfil devuelto tiene que ser el mismo usuario que se pidió. */
function esElMismo(devuelto: string | undefined, pedido: string): boolean {
  if (!devuelto) return true; // la fuente no dice el usuario: se confía
  const limpiar = (v: string) =>
    v.trim().replace(/^https?:\/\/[^/]+\//i, "").replace(/^@/, "").split(/[/?#]/)[0].toLowerCase();
  return limpiar(devuelto) === limpiar(pedido);
}

async function intentar(
  proveedor: Proveedor,
  usuario: string,
  limite: number
): Promise<{ perfil: Perfil | null; intento: Intento }> {
  const inicio = Date.now();
  const restante = Math.max(600, Math.min(proveedor.timeoutMs, limite - inicio));
  try {
    // Carrera contra el reloj: aunque la API se quede colgada, la verificación sigue.
    const crudo = await Promise.race<Perfil | null>([
      proveedor.consultar(usuario),
      new Promise<Perfil | null>((resolver) => setTimeout(() => resolver(null), restante)),
    ]);
    // Una API de respaldo puede devolver un perfil que no es el pedido.
    const perfil = crudo && crudo.existe && !esElMismo(crudo.username, usuario) ? null : crudo;
    return {
      perfil,
      intento: {
        proveedor: proveedor.nombre,
        tipo: proveedor.tipo,
        ok: Boolean(perfil?.existe),
        ms: Date.now() - inicio,
        nota: perfil ? undefined : "sin respuesta",
      },
    };
  } catch (error) {
    return {
      perfil: null,
      intento: {
        proveedor: proveedor.nombre,
        tipo: proveedor.tipo,
        ok: false,
        ms: Date.now() - inicio,
        nota: error instanceof Error ? error.message.slice(0, 120) : "error",
      },
    };
  }
}

/**
 * Lanza todas las fuentes a la vez y devuelve la primera que trae el perfil.
 * No espera a las lentas: en cuanto una responde, la verificación termina.
 */
function primeraQueResponde(
  proveedores: Proveedor[],
  usuario: string,
  limite: number,
  intentos: Intento[]
): Promise<Perfil | null> {
  return new Promise((resolver) => {
    let pendientes = proveedores.length;
    let listo = false;
    const cerrar = (valor: Perfil | null) => {
      if (listo) return;
      listo = true;
      resolver(valor);
    };
    const reloj = setTimeout(() => cerrar(null), Math.max(400, limite - Date.now()));

    proveedores.forEach(async (proveedor) => {
      const r = await intentar(proveedor, usuario, limite);
      intentos.push(r.intento);
      if (r.perfil?.existe) {
        clearTimeout(reloj);
        cerrar(r.perfil);
        return;
      }
      pendientes -= 1;
      if (pendientes === 0) {
        clearTimeout(reloj);
        cerrar(null);
      }
    });
  });
}

export async function verificar(plataforma: Plat, usuario: string): Promise<Verificacion> {
  const entrada = usuario.trim();
  if (!entrada) return { existe: false, intentos: [], error: "Usuario vacío" };

  const clave = `${plataforma}:${entrada.toLowerCase()}`;
  const guardado = leer(clave);
  if (guardado) return guardado;

  const proveedores = PROVEEDORES[plataforma] ?? [];
  const limite = Date.now() + (PRESUPUESTO_POR_PLATAFORMA[plataforma] ?? PRESUPUESTO_MS);
  const intentos: Intento[] = [];

  const disponibles = proveedores.filter((p) => !p.clave || process.env[p.clave]);
  const saltados = proveedores.filter((p) => p.clave && !process.env[p.clave]);

  // Etapa 1: todas las fuentes propias (páginas públicas) en paralelo.
  const propias = disponibles.filter((p) => p.tipo === "servidor");
  if (propias.length) {
    const ganador = await primeraQueResponde(propias, entrada, limite, intentos);
    if (ganador) {
      const verificado: Verificacion = { ...ganador, intentos: [...intentos] };
      guardar(clave, verificado);
      return verificado;
    }
  }

  // Etapa 2 y 3: APIs de respaldo, todas a la vez y gana la primera que responda.
  const respaldos = disponibles.filter((p) => p.tipo !== "servidor");
  if (respaldos.length) {
    const ganador = await primeraQueResponde(respaldos, entrada, limite, intentos);
    if (ganador) {
      const verificado: Verificacion = { ...ganador, intentos: [...intentos] };
      guardar(clave, verificado);
      return verificado;
    }
  }

  saltados.forEach((p) => {
    intentos.push({ proveedor: p.nombre, tipo: p.tipo, ok: false, ms: 0, nota: `falta ${p.clave}` });
  });

  const fallo: Verificacion = {
    existe: false,
    intentos,
    error:
      intentos.length > 0
        ? "No pudimos leer el perfil automáticamente. Sigue con el link o la captura."
        : "No hay fuentes disponibles para esta plataforma.",
  };
  guardar(clave, fallo);
  return fallo;
}
