# Despliegue en Cloudflare Workers

La web corre en Cloudflare con el adaptador oficial de Next.js (OpenNext).
No hay reescritura: el mismo codigo de Next funciona igual.

- Direccion principal: https://aumentodeseguidores.fabricadepeluchesmundodisney-db9.workers.dev
  (Worker `aumentodeseguidores`, config `wrangler.aumentodeseguidores.jsonc`)
- Copia de pruebas: https://aumento.fabricadepeluchesmundodisney-db9.workers.dev
  (Worker `aumento`, config `wrangler.jsonc`)
- Archivos de configuracion: `wrangler.jsonc`, `wrangler.aumentodeseguidores.jsonc`,
  `open-next.config.ts`, `next.config.ts`

Cada Worker tiene sus propios secretos y su propio espacio KV: al desplegar uno hay que
cargarle las claves con `wrangler secret put` usando su `-c <config>`.

## Desplegar a mano

```bash
npm install
export CLOUDFLARE_API_TOKEN=...      # token con permiso Workers Scripts:Edit
export CLOUDFLARE_ACCOUNT_ID=...
npm run deploy:cf
# o, para la direccion principal:
npx wrangler deploy -c wrangler.aumentodeseguidores.jsonc
```

Las variables `NEXT_PUBLIC_*` se incrustan en el build, asi que tienen que estar
exportadas **antes** de compilar:

```bash
export NEXT_PUBLIC_WA=573161744421
export NEXT_PUBLIC_SITE_URL=https://aumento.fabricadepeluchesmundodisney-db9.workers.dev
```

Los secretos de ejecucion (SUPABASE_URL, SUPABASE_SERVICE_KEY, SESION_SECRETO, PANEL_CLAVE,
RESEND_API_KEY, HASDATA_API_KEY...) se cargan una sola vez y quedan guardados
en el Worker:

```bash
printf '%s' "$VALOR" | npx wrangler secret put SUPABASE_URL -c wrangler.aumentodeseguidores.jsonc
```

## El panel del cliente

Cada pedido tiene su enlace privado: `/mi-pedido`. No hay contraseñas.

- Al terminar de pagar, la web guarda una cookie `pedido_sesion` con un token firmado
  (HMAC-SHA256 con `SESION_SECRETO`) que dura un año en el telefono y sobrevive a
  cerrar el navegador y a reiniciar el telefono.
- El token solo abre el pedido al que pertenece; no hay forma de listar los pedidos
  de otra persona, ni de fabricar un token sin el secreto.
- Si se borran los datos del navegador, el cliente entra con su WhatsApp y el codigo
  de 8 caracteres del pedido.
- `SESION_SECRETO` tiene que ser el mismo en los dos Workers si se quiere que la
  sesion valga en las dos direcciones; si se cambia, todas las sesiones abiertas se
  cierran y el cliente vuelve a entrar con WhatsApp + codigo.

## El dia que se mueva el dominio

1. En Cloudflare, agregar `aumentoseguidores.com` como dominio del Worker
   (Workers & Pages -> aumento -> Settings -> Domains & Routes).
2. Cambiar `NEXT_PUBLIC_SITE_URL` a `https://aumentoseguidores.com` y volver a
   desplegar, para que sitemap.xml, robots.txt y los metadatos apunten al
   dominio nuevo.
3. Recien despues cambiar los nameservers en el registrador.

## Notas

- La portada usa ISR (`revalidate = 300`). En Cloudflare necesita un espacio KV
  (`NEXT_INC_CACHE_KV`) para regenerarse; sin el, se sirve la version del build.
- Los pedidos, el panel y la verificacion usan Supabase y APIs externas: no
  cambia nada respecto a Vercel.
