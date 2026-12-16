// Agrupación del blog por red social. Los slugs son los mismos de app/blog/[slug].
export interface CategoriaBlog {
  id: string;
  nombre: string;
  descripcion: string;
  slugs: string[];
}

export const CATEGORIAS_BLOG: CategoriaBlog[] = [
  {
    id: "instagram",
    nombre: "Instagram",
    descripcion: "Seguidores, likes, comentarios y guardados en Instagram.",
    slugs: [
      "como-aumentar-seguidores-instagram-2024",
      "aumentar-likes-comentarios-instagram",
      "hashtags-estrategia-2024",
      "estrategias-visualizaciones-reels",
    ],
  },
  {
    id: "tiktok",
    nombre: "TikTok",
    descripcion: "Algoritmo, videos virales y ventas desde TikTok.",
    slugs: [
      "algoritmo-tiktok-viral-2024",
      "tiktok-shop-afiliados",
      "shorts-vs-reels-vs-tiktok",
    ],
  },
  {
    id: "youtube",
    nombre: "YouTube",
    descripcion: "Posicionar videos, ganar suscriptores y monetizar el canal.",
    slugs: ["seo-youtube-videos-posicionar", "monetizar-instagram-tiktok-youtube"],
  },
  {
    id: "facebook",
    nombre: "Facebook",
    descripcion: "Páginas, pauta y campañas que convierten.",
    slugs: ["facebook-ads-para-creadores"],
  },
  {
    id: "otras-redes",
    nombre: "Otras redes",
    descripcion: "LinkedIn, Pinterest y tráfico desde buscadores.",
    slugs: ["linkedin-personal-branding", "pinterest-trafico-web", "seo-local-negocios-fisicos"],
  },
  {
    id: "comprar",
    nombre: "Comprar y hacer crecer la cuenta",
    descripcion: "Qué comprar, cómo medirlo y cómo no perder plata.",
    slugs: [
      "comprar-seguidores-vs-organico",
      "analiticas-metricas-crecimiento",
      "marketing-influencers-colaboraciones",
      "community-management-escalado",
      "content-repurposing-workflow",
      "email-marketing-creadores",
      "web3-social-tokens-creadores",
    ],
  },
];

export const GRUPO_POR_SLUG: Record<string, string> = CATEGORIAS_BLOG.reduce(
  (acc, c) => {
    c.slugs.forEach((s) => { acc[s] = c.id; });
    return acc;
  },
  {} as Record<string, string>
);

export function categoriaDe(slug: string): CategoriaBlog | undefined {
  const id = GRUPO_POR_SLUG[slug];
  return CATEGORIAS_BLOG.find((c) => c.id === id);
}

export function relacionados(slug: string, cantidad = 3): string[] {
  const cat = categoriaDe(slug);
  if (!cat) return [];
  const propios = cat.slugs.filter((s) => s !== slug);
  if (propios.length >= cantidad) return propios.slice(0, cantidad);
  const otros = CATEGORIAS_BLOG.filter((c) => c.id !== cat.id).flatMap((c) => c.slugs);
  return [...propios, ...otros].slice(0, cantidad);
}
