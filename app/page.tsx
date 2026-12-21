import Home from "@/components/Home";
import { leerConfig } from "@/lib/pedidos";
import { criptoListo } from "@/lib/nowpayments";

// La configuracion de pagos (Nequi, USDT, cripto) se lee en cada visita:
// asi un cambio en la base no queda pegado en una copia vieja.
export const dynamic = "force-dynamic";

export default async function Page() {
  const config = await leerConfig();
  const pagos: Record<string, string> = {
    nequi: config.nequi_numero ?? "",
    usdt: config.usdt_direccion ?? "",
    red: config.usdt_red ?? "BNB Smart Chain (BEP20)",
    tasa: config.usdt_tasa_cop ?? "3550",
    whatsapp: config.whatsapp_negocio ?? "",
    cripto: criptoListo() ? "1" : "",
  };
  return <Home pagos={pagos} />;
}
