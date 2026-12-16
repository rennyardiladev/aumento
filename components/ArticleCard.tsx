import Link from "next/link";
import { Logos } from "./Logos";
import type { Plat } from "@/lib/plataformas";

interface ArticleCardProps {
  article: {
    slug: string;
    title: string;
    excerpt?: string;
    category: string;
    readTime: string;
    date: string;
  };
  red?: Plat | null;
  gradiente?: string;
}

const fmtFecha = (f: string) =>
  new Date(f).toLocaleDateString("es-CO", { day: "numeric", month: "short", year: "numeric" });

export function ArticleCard({ article, red, gradiente }: ArticleCardProps) {
  const Logo = red ? Logos[red] : null;
  return (
    <Link href={`/blog/${article.slug}`} className="bcard">
      <span className="bcard-thumb" style={{ background: gradiente || "var(--g)" }} aria-hidden="true">
        {Logo ? <Logo /> : <span className="bcard-dot" />}
      </span>
      <span className="bcard-body">
        <span className="bcard-title">{article.title}</span>
        <span className="bcard-meta">
          {fmtFecha(article.date)} · {article.readTime}
        </span>
      </span>
    </Link>
  );
}
