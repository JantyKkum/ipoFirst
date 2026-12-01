"use client";

import { ExternalLink, X } from "lucide-react";
import { SerializedOpinion, STANCE_META } from "@/lib/types";

export function SourceModal({
  opinion,
  onClose,
}: {
  opinion: SerializedOpinion | null;
  onClose: () => void;
}) {
  if (!opinion) return null;

  const group = STANCE_META[opinion.stance]?.group ?? "neutral";
  const badgeTone =
    group === "bullish"
      ? "tone-success"
      : group === "neutral"
        ? "tone-warning"
        : "tone-error";

  const publishedText = new Date(opinion.publishedAt).toLocaleString("zh-CN", {
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
  });

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4"
      style={{
        backgroundColor: "color-mix(in srgb, var(--bg) 78%, transparent)",
        backdropFilter: "blur(4px)",
      }}
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="w-full max-w-2xl rounded-xl surface-card shadow-2xl overflow-hidden">
        <div
          className="px-5 py-3.5 border-b flex items-center justify-between gap-3"
          style={{ borderColor: "var(--border)" }}
        >
          <div className="flex items-center gap-2 min-w-0">
            <span className="text-xs px-2 py-0.5 rounded border tone-primary font-medium shrink-0">
              {opinion.kol.platform}
            </span>
            <h3 className="font-semibold text-sm truncate">{opinion.title}</h3>
          </div>
          <button
            onClick={onClose}
            className="w-7 h-7 rounded-lg border flex items-center justify-center cursor-pointer hover:opacity-80"
            style={{ borderColor: "var(--border)" }}
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-5 space-y-4 max-h-[72vh] overflow-y-auto">
          <div
            className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b"
            style={{ borderColor: "var(--border)" }}
          >
            <div className="flex items-center gap-2.5">
              <div
                className="w-9 h-9 rounded-full border surface-subtle flex items-center justify-center font-bold text-xs"
                style={{ borderColor: "var(--border)" }}
              >
                {opinion.kol.name.slice(0, 2)}
              </div>
              <div>
                <div className="font-semibold text-sm">{opinion.kol.name}</div>
                <div className="text-xs" style={{ color: "var(--muted)" }}>
                  {opinion.kol.platform} · {opinion.kol.followersText} ·{" "}
                  {opinion.kol.totalCalls > 0 ? (
                    <>
                      历史打新胜率{" "}
                      <strong style={{ color: "var(--success)" }}>
                        {opinion.kol.winRatePct}%
                      </strong>{" "}
                      ({opinion.kol.winCalls}/{opinion.kol.totalCalls})
                    </>
                  ) : (
                    <span>历史胜率：待上市复盘统计</span>
                  )}
                </div>
              </div>
            </div>
            <span
              className={`px-2.5 py-1 rounded-full border text-xs font-semibold ${badgeTone}`}
            >
              标准化评级：{opinion.stanceLabel}
            </span>
          </div>

          {opinion.quote && (
            <div className="space-y-1.5">
              <div
                className="text-xs font-semibold uppercase tracking-wider"
                style={{ color: "var(--muted)" }}
              >
                原文关键段落摘录
              </div>
              <blockquote
                className="p-3.5 rounded-lg border surface-subtle text-sm leading-relaxed"
                style={{ borderColor: "var(--border)" }}
              >
                {opinion.quote}
              </blockquote>
            </div>
          )}

          {opinion.summary.length > 0 && (
            <div className="space-y-1.5">
              <div
                className="text-xs font-semibold uppercase tracking-wider"
                style={{ color: "var(--muted)" }}
              >
                提炼核心论据
              </div>
              <ul className="space-y-1.5 text-xs leading-relaxed">
                {opinion.summary.map((s, idx) => (
                  <li key={idx} className="flex items-start gap-2">
                    <span
                      className="mt-1.5 w-1.5 h-1.5 rounded-full shrink-0"
                      style={{ backgroundColor: "var(--primary)" }}
                    />
                    <span>{s}</span>
                  </li>
                ))}
              </ul>
            </div>
          )}

          <div className="p-3 rounded-lg border tone-primary text-xs space-y-1">
            <div className="font-semibold">评级标准化归类溯源</div>
            <div>{opinion.aiExtractNote}</div>
          </div>

          {opinion.sourceUrl && (
            <div
              className="text-xs break-all"
              style={{ color: "var(--muted)" }}
            >
              原始出处链接：<span className="font-mono">{opinion.sourceUrl}</span>
            </div>
          )}
        </div>

        <div
          className="px-5 py-3 border-t surface-subtle flex flex-wrap items-center justify-between gap-3 text-xs"
          style={{ borderColor: "var(--border)" }}
        >
          <span style={{ color: "var(--muted)" }}>
            发布时间：{publishedText} · 快照留存防删帖核验
          </span>
          <div className="flex items-center gap-2">
            <button
              onClick={onClose}
              className="px-3 py-1.5 rounded-lg border cursor-pointer hover:opacity-80"
              style={{
                borderColor: "var(--border)",
                backgroundColor: "var(--card)",
              }}
            >
              关闭
            </button>
            {opinion.sourceUrl && (
              <a
                href={opinion.sourceUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="px-3.5 py-1.5 rounded-lg font-medium inline-flex items-center gap-1.5 hover:opacity-90"
                style={{
                  backgroundColor: "var(--primary)",
                  color: "var(--primary-fg)",
                }}
              >
                <span>前往原平台查看全文</span>
                <ExternalLink className="w-3.5 h-3.5" />
              </a>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
