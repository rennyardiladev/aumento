// Los servidores dan la hora en UTC y la web habla de la hora de Colombia
// (UTC-5, sin horario de verano). Todo se pasa a esa hora antes de escribirla.

export const CO_MS = -5 * 3600 * 1000;

export function enCO(iso: string): Date {
  return new Date(new Date(iso).getTime() + CO_MS);
}

export function horaCO(iso: string): string {
  return enCO(iso).toLocaleString("es-CO", { dateStyle: "long", timeStyle: "short", timeZone: "UTC" });
}

export function diaCO(d: Date): string {
  return d.toLocaleDateString("es-CO", { day: "numeric", month: "long", timeZone: "UTC" });
}

export function horaTextoCO(d: Date): string {
  return d.toLocaleTimeString("es-CO", { hour: "2-digit", minute: "2-digit", timeZone: "UTC" });
}

/** Días hábiles: no se cuentan sábados ni domingos. */
export function sumarHabiles(d: Date, dias: number): Date {
  const r = new Date(d.getTime());
  let faltan = dias;
  while (faltan > 0) {
    r.setUTCDate(r.getUTCDate() + 1);
    const diaSemana = r.getUTCDay();
    if (diaSemana !== 0 && diaSemana !== 6) faltan -= 1;
  }
  return r;
}
