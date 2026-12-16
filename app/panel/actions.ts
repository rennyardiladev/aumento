"use server";

import { revalidatePath } from "next/cache";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { cambiarEstado } from "@/lib/pedidos";

const COOKIE = "panel_aumento";

export async function entrar(fd: FormData): Promise<void> {
  const clave = String(fd.get("clave") ?? "");
  const esperada = process.env.PANEL_CLAVE ?? "";
  if (clave && esperada && clave === esperada) {
    (await cookies()).set(COOKIE, clave, {
      httpOnly: true,
      secure: true,
      sameSite: "lax",
      path: "/",
      maxAge: 60 * 60 * 12,
    });
  }
  redirect("/panel");
}

export async function salir(): Promise<void> {
  (await cookies()).delete(COOKIE);
  redirect("/panel");
}

export async function aprobar(fd: FormData): Promise<void> {
  const id = String(fd.get("id") ?? "");
  if (id) await cambiarEstado(id, "aprobado", String(fd.get("notas") ?? "") || undefined);
  revalidatePath("/panel");
}

export async function rechazar(fd: FormData): Promise<void> {
  const id = String(fd.get("id") ?? "");
  if (id) await cambiarEstado(id, "rechazado", String(fd.get("notas") ?? "") || undefined);
  revalidatePath("/panel");
}
