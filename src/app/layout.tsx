import type { Metadata } from "next";
import "./globals.css";
import { Navbar } from "@/components/Navbar";

export const metadata: Metadata = {
  title: "ipoFirst · 港股打新多维观点与量化决策台",
  description:
    "聚合全网公开大V打新观点与原文溯源，提供严格隔离舆论的AI 6维独立量化评级、同业估值对标与招股书财报速览。",
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="zh-CN" suppressHydrationWarning>
      <head>
        <script
          dangerouslySetInnerHTML={{
            __html: `(function(){try{var t=localStorage.getItem('ipofirst-theme');if(t==='dark'||(!t&&window.matchMedia('(prefers-color-scheme: dark)').matches)){document.documentElement.classList.add('dark');}}catch(e){}})();`,
          }}
        />
      </head>
      <body className="min-h-screen flex flex-col">
        <Navbar />
        <main className="flex-1 w-full max-w-7xl mx-auto px-4 sm:px-6 py-5">
          {children}
        </main>
        <footer
          className="mt-10 border-t py-5 text-xs"
          style={{ borderColor: "var(--border)", color: "var(--muted)" }}
        >
          <div className="max-w-7xl mx-auto px-4 sm:px-6 flex flex-wrap items-center justify-between gap-2">
            <div>
              <strong style={{ color: "var(--fg)" }}>ipoFirst</strong> ·
              港股打新聚合决策台（个人/小团队轻量版）
            </div>
            <div>
              免责声明：本站公开观点均溯源原平台，AI量化评分基于客观数据模型，仅供参考，不构成任何证券投资建议。
            </div>
          </div>
        </footer>
      </body>
    </html>
  );
}
