"use client";

import { useEffect } from "react";
import { createPortal } from "react-dom";
import { ExternalLink, X } from "lucide-react";
import { SerializedOpinion, STANCE_META } from "@/lib/types";

export function SourceModal({
  opinion,
  onClose,
}: {
  opinion: SerializedOpinion | null;
  onClose: () => void;
}) {
  useEffect(() => {
    if (!opinion) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    window.addEventListener("keydown", onKeyDown);
    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener("keydown", onKeyDown);
    };
  }, [opinion, onClose]);

  if (!opinion || typeof document === "undefined") return null;

  const group = STANCE_META[opinion.stance]?.group ?? "neutral";
  const badgeTone =
    group === "bullish"
      ? "tone-success"
      : group === "neutral"
        ? "tone-warning"
        : "tone-error";

  const publishedText = new Date(opinion.publishedAt).toLocaleString("zh-CN", {
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
  });

  const modalNode = (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4"
      style={{
        backgroundColor: "color-mix(in srgb, var(--fg) 42%, transparent)",
        backdropFilter: "blur(6px)",
      }}
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        className="w-full max-w-2xl rounded-lg border overflow-hidden animate-sheet"
        style={{
          backgroundColor: "var(--card)",
          borderColor: "var(--border-strong)",
          boxShadow: "var(--shadow-modal)",
        }}
      >
        {/* Modal Header */}
        <div
          className="px-6 py-4 border-b flex items-start justify-between gap-4"
          style={{ borderColor: "var(--border)" }}
        >
          <div className="space-y-1 min-w-0">
            <div className="flex items-center gap-2 text-xs">
              <span className="px-2 py-0.5 rounded border tone-primary font-medium">
                {opinion.kol.platform}
              </span>
              <span
                className="font-mono-num"
                style={{ color: "var(--muted)" }}
              >
                {publishedText}
              </span>
            </div>
            <h3 className="font-serif-display font-bold text-base leading-snug">
              {opinion.title}
            </h3>
          </div>
          <button
            onClick={onClose}
            aria-label="关闭弹窗"
            className="w-8 h-8 rounded border flex items-center justify-center shrink-0 cursor-pointer transition-opacity hover:opacity-75"
            style={{
              borderColor: "var(--border)",
              color: "var(--fg-secondary)",
            }}
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Modal Body */}
        <div className="p-6 space-y-5 max-h-[72vh] overflow-y-auto">
          {/* Author Ledger */}
          <div
            className="flex flex-wrap items-center justify-between gap-3 pb-4 border-b"
            style={{ borderColor: "var(--border)" }}
          >
            <div className="flex items-center gap-3">
              <div
                className="w-10 h-10 rounded border surface-subtle flex items-center justify-center font-serif-display font-bold text-sm"
                style={{
                  borderColor: "var(--border-strong)",
                  color: "var(--primary)",
                }}
              >
                {opinion.kol.name.slice(0, 2)}
              </div>
              <div>
                <div className="font-bold text-sm">{opinion.kol.name}</div>
                <div className="text-xs mt-0.5" style={{ color: "var(--muted)" }}>
                  {opinion.kol.followersText}
                  <span className="mx-2 opacity-50">|</span>
                  {opinion.kol.totalCalls > 0 ? (
                    <>
                      历史胜率{" "}
                      <strong
                        className="font-mono-num"
                        style={{ color: "var(--success)" }}
                      >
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
              className={`px-2.5 py-1 rounded border text-xs font-semibold ${badgeTone}`}
            >
              标准化评级：{opinion.stanceLabel}
            </span>
          </div>

          {opinion.quote && (
            <div className="space-y-2">
              <div
                className="text-xs font-semibold"
                style={{ color: "var(--muted)" }}
              >
                原文关键段落摘录
              </div>
              <blockquote
                className="editorial-quote py-1 text-sm leading-relaxed"
                style={{ color: "var(--fg)" }}
              >
                {opinion.quote}
              </blockquote>
            </div>
          )}

          {opinion.summary.length > 0 && (
            <div className="space-y-2">
              <div
                className="text-xs font-semibold"
                style={{ color: "var(--muted)" }}
              >
                提炼核心论据
              </div>
              <ul
                className="space-y-2 text-[13px] leading-relaxed"
                style={{ color: "var(--fg-secondary)" }}
              >
                {opinion.summary.map((s, idx) => (
                  <li key={idx} className="flex items-start gap-2.5">
                    <span
                      className="mt-2 w-1.5 h-1.5 rounded-full shrink-0"
                      style={{ backgroundColor: "var(--primary)" }}
                    />
                    <span>{s}</span>
                  </li>
                ))}
              </ul>
            </div>
          )}

          <div
            className="p-3.5 rounded border text-xs space-y-1"
            style={{
              borderColor: "var(--border)",
              backgroundColor: "var(--subtle)",
            }}
          >
            <div className="font-semibold" style={{ color: "var(--fg)" }}>
              评级标准化归类溯源
            </div>
            <div style={{ color: "var(--fg-secondary)" }}>
              {opinion.aiExtractNote}
            </div>
          </div>

          {opinion.sourceUrl && (
            <div className="space-y-1 text-xs">
              <div style={{ color: "var(--muted)" }}>原始出处链接</div>
              <div
                className="font-mono-num text-[11px] break-all p-2.5 rounded border surface-subtle"
                style={{
                  borderColor: "var(--border)",
                  color: "var(--fg-secondary)",
                }}
              >
                {opinion.sourceUrl}
              </div>
            </div>
          )}
        </div>

        {/* Modal Footer */}
        <div
          className="px-6 py-3.5 border-t surface-subtle flex flex-wrap items-center justify-between gap-3 text-xs"
          style={{ borderColor: "var(--border)" }}
        >
          <span style={{ color: "var(--muted)" }}>
            观点快照已留存，点击右侧直达原平台核对全文
          </span>
          <div className="flex items-center gap-2">
            <button
              onClick={onClose}
              className="px-3.5 py-1.5 rounded border cursor-pointer hover:opacity-80"
              style={{
                borderColor: "var(--border-strong)",
                backgroundColor: "var(--card)",
                color: "var(--fg)",
              }}
            >
              关闭
            </button>
            {opinion.sourceUrl && (
              <a
                href={opinion.sourceUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="px-4 py-1.5 rounded font-semibold inline-flex items-center gap-1.5 hover:opacity-90"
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

  return createPortal(modalNode, document.body);
}
