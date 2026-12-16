// Limpieza de entradas y conversión de números tipo "1,2 M".

export function limpiarUsuario(valor: string): string {
  return valor
    .trim()
    .replace(/^https?:\/\/(www\.)?/i, "")
    .replace(/^@/, "")
    .split("?")[0]
    .split("#")[0]
    .replace(/\/+$/, "")
    .trim();
}

export function soloHandle(valor: string): string {
  return limpiarUsuario(valor)
    .replace(/^(www\.)?[^/]*\//, "")
    .replace(/^@/, "")
    .split("/")[0]
    .trim();
}

export function numero(valor: unknown): number | null {
  if (valor === null || valor === undefined || valor === "") return null;
  if (typeof valor === "number") return Number.isFinite(valor) ? valor : null;
  const texto = String(valor).replace(/\s/g, "").replace(/,/g, "");
  const n = Number(texto);
  return Number.isFinite(n) ? n : null;
}

/** "28,739,085 followers" / "1.2K seguidores" / "15,2 M" -> número */
export function numeroDeTexto(valor: string | null | undefined): number | null {
  if (!valor) return null;
  const limpio = valor.replace(/\u00a0/g, " ").replace(/[\u200e\u200f\u2066-\u2069]/g, "");
  const m = limpio.match(/([\d][\d.,\s]*)\s*([KkMmBb])?\s*(thousand|million|billion|mil|millones?|mil\s+millones)?/i);
  if (!m) return null;
  const bruto = m[1].replace(/\s/g, "");
  const palabra = (m[3] || "").toLowerCase();
  const sufijo = palabra.startsWith("mil m") || palabra === "billion"
    ? "B"
    : palabra === "million" || palabra === "millones" || palabra === "millón"
      ? "M"
      : palabra === "thousand" || palabra === "mil"
        ? "K"
        : (m[2] || "").toUpperCase();
  const normalizado = /,\d{1,2}$/.test(bruto) && bruto.includes(".")
    ? bruto.replace(/\./g, "").replace(",", ".")
    : bruto.replace(/,/g, "");
  const base = Number(normalizado);
  if (!Number.isFinite(base)) return null;
  const factor = sufijo === "K" ? 1e3 : sufijo === "M" ? 1e6 : sufijo === "B" ? 1e9 : 1;
  return Math.round(base * factor);
}

export function decodeJsonString(bruto: string): string {
  try {
    return JSON.parse(`"${bruto}"`);
  } catch {
    return bruto;
  }
}

export function unico<T>(lista: T[]): T[] {
  return Array.from(new Set(lista));
}
