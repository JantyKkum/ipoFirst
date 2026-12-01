import type { Metadata } from "next";
import "./globals.css";
import { Navbar } from "@/components/Navbar";

export const metadata: Metadata = {
  title: "ipoFirst — 港股打新多维观点与独立量化研究台",
  description:
    "聚合港股新股实名大V观点并直连原文溯源，提供严格隔离舆论的AI六维独立量化评级、同业估值对标与招股书财报速览。",
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="zh-CN" suppressHydrationWarning>
      <head>
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link
          rel="preconnect"
          href="https://fonts.gstatic.com"
          crossOrigin="anonymous"
        />
        <link
          href="https://fonts.googleapis.com/css2?family=JetBrains+Mono:wght@400;500;600&family=Noto+Sans+SC:wght@400;500;600;700&family=Noto+Serif+SC:wght@600;700&family=Plus+Jakarta+Sans:wght@400;500;600;700&display=swap"
          rel="stylesheet"
        />
        <script
          dangerouslySetInnerHTML={{
            __html: `(function(){try{var t=localStorage.getItem('ipofirst-theme');if(t==='dark'||(!t&&window.matchMedia('(prefers-color-scheme: dark)').matches)){document.documentElement.classList.add('dark');}}catch(e){}})();`,
          }}
        />
      </head>
      <body className="min-h-screen flex flex-col">
        <Navbar />
        <main className="flex-1 w-full max-w-[1240px] mx-auto px-4 sm:px-6 lg:px-8 py-7 sm:py-9">
          {children}
        </main>
        <footer
          className="mt-14 border-t py-6 text-xs"
          style={{
            borderColor: "var(--border)",
            backgroundColor: "color-mix(in srgb, var(--card) 82%, transparent)",
            color: "var(--muted)",
          }}
        >
          <div className="max-w-[1240px] mx-auto px-4 sm:px-6 lg:px-8 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              <span
                className="font-serif-display font-bold text-sm"
                style={{ color: "var(--fg)" }}
              >
                ipoFirst
              </span>
              <span
                className="h-3 w-px inline-block"
                style={{ backgroundColor: "var(--border-strong)" }}
              />
              <span>港股打新多维观点与独立量化研究台</span>
            </div>
            <div className="max-w-xl leading-relaxed">
              免责声明：公开观点均溯源原平台实名出处，AI 量化评分基于客观财报、估值与发行机制计算，仅供参考，不构成证券投资建议。
            </div>
          </div>
        </footer>
      </body>
    </html>
  );
}
