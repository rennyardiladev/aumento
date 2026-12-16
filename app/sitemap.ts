import type { MetadataRoute } from "next";
import { CATEGORIAS_BLOG } from "@/lib/blogCategorias";

const base = process.env.NEXT_PUBLIC_SITE_URL || "https://aumento-two.vercel.app";

export default function sitemap(): MetadataRoute.Sitemap {
  const hoy = new Date();
  const slugs = CATEGORIAS_BLOG.flatMap((c) => c.slugs);
  return [
    { url: `${base}/`, lastModified: hoy, changeFrequency: "weekly", priority: 1 },
    { url: `${base}/blog`, lastModified: hoy, changeFrequency: "weekly", priority: 0.9 },
    ...slugs.map((s) => ({
      url: `${base}/blog/${s}`,
      lastModified: hoy,
      changeFrequency: "monthly" as const,
      priority: 0.7,
    })),
  ];
}
