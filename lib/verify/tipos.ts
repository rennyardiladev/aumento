// Tipos compartidos por la cadena de verificación de perfiles.

export type TipoFuente = "servidor" | "api-gratis" | "api-clave";

export interface Perfil {
  existe: boolean;
  privada?: boolean;
  seguidores?: number | null;
  nombre?: string;
  foto?: string | null;
  username?: string;
  proveedor?: string;
}

export interface Intento {
  proveedor: string;
  tipo: TipoFuente;
  ok: boolean;
  ms: number;
  nota?: string;
}

export interface Verificacion extends Perfil {
  intentos: Intento[];
  error?: string;
}

/** Un proveedor devuelve null cuando no pudo responder (bloqueo, sin clave, timeout). */
export interface Proveedor {
  nombre: string;
  tipo: TipoFuente;
  /** Variable de entorno que lo activa. Si falta, el proveedor se salta. */
  clave?: string;
  timeoutMs: number;
  consultar: (usuario: string) => Promise<Perfil | null>;
}
