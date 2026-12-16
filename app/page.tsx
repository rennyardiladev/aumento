import Home from "@/components/Home";
import { leerConfig } from "@/lib/pedidos";

export const dynamic = "force-dynamic";

export default async function Page() {
  const config = await leerConfig();
  const pagos: Record<string, string> = {
    nequi: config.nequi_numero ?? "",
    usdt: config.usdt_direccion ?? "",
    red: config.usdt_red ?? "BNB Smart Chain (BEP20)",
    tasa: config.usdt_tasa_cop ?? "3550",
    whatsapp: config.whatsapp_negocio ?? "",
  };
  return <Home pagos={pagos} />;
}
