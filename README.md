# aumentodeseguidores.com (Next.js + TypeScript)

## Arrancar
```bash
npm install
cp .env.example .env.local   # opcional: sin claves funciona igual
npm run dev                  # http://localhost:3000
```

## Verificación de perfiles
`lib/verify/` es la cadena que comprueba un usuario de Instagram, TikTok,
YouTube, Facebook o Spotify. Siempre en este orden:

1. **Servidor propio** (`tipo: "servidor"`): se lee la página pública del
   perfil y se sacan los seguidores del HTML. No usa ninguna API de terceros.
   Todas las fuentes propias de una plataforma se lanzan en paralelo.
2. **APIs gratis sin clave** (`tipo: "api-gratis"`): se intentan una por una.
3. **APIs con clave** (`tipo: "api-clave"`): cada una se activa solo si su
   variable de entorno existe. Sin clave se salta, sin romper nada.
4. Si nada responde en el presupuesto de tiempo (8,5 s), la web pasa a
   **modo manual**: el cliente deja el link del perfil y puede mandar una
   captura por WhatsApp. Nunca se queda en "Verificando…".

Los resultados se guardan 10 minutos en caché (2 minutos los fallos) para no
repetir consultas ni comerse bloqueos.

## Variables de entorno
Todas son opcionales; ver `.env.example`. Sin ninguna clave el sitio funciona
con la etapa 1.

| Variable | Para qué | Plan |
| --- | --- | --- |
| `YOUTUBE_API_KEY` | YouTube Data API v3 | gratis, 10.000/día |
| `FACEBOOK_TOKEN` | Graph API de Facebook | gratis |
| `SPOTIFY_CLIENT_ID` + `SPOTIFY_CLIENT_SECRET` | Spotify Web API | gratis |
| `HASDATA_API_KEY` | respaldo Instagram/TikTok | gratis limitado |
| `SOCIALCRAWL_API_KEY` | respaldo Instagram/Facebook | gratis limitado |
| `PROFILEQUERY_TOKEN` | respaldo Instagram | gratis limitado |
| `APIFY_TOKEN` | respaldo Instagram/TikTok/Facebook | gratis limitado (US$5) |
| `ENSEMBLEDATA_TOKEN` | respaldo Instagram/TikTok | gratis limitado |
| `IG_RAPID_KEY` | respaldo Instagram | gratis limitado |
| `BRIGHTDATA_API_KEY` | respaldo final | prueba gratis |
| `SOCIALAPIS_API_TOKEN` | respaldo Facebook | prueba gratis |

## Diagnóstico
`GET /api/verificar?plat=tiktok&u=nasa` devuelve el perfil y la lista de
fuentes intentadas con sus tiempos.

## Estructura
- `lib/verify/` — cadena de verificación (una fuente por archivo)
- `lib/perfiles.ts` — punto de entrada `buscar(plataforma, usuario)`
- `app/actions/perfil.ts` — server action `consultarPerfil(...)` usada por el cliente
- `app/api/verificar/route.ts` — diagnóstico por HTTP
- `lib/plataformas.ts` — colores, textos y paquetes/precios
- `lib/config.ts` — Nequi, PayPal, WhatsApp, TRM y enlaces a tus redes
- `components/` — Home (flujo completo), Logos, Footer

## Publicar
Push a `main` en GitHub; Vercel despliega solo.
