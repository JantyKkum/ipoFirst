"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import {
  AlertTriangle,
  ArrowRight,
  Bot,
  MessageSquareQuote,
  Search,
  Sparkles,
} from "lucide-react";
import { SerializedIpo, scoreToGrade } from "@/lib/types";
import { ScoreRing, SentimentBar } from "./Visuals";

export function RadarClient({ initialIpos }: { initialIpos: SerializedIpo[] }) {
  const [statusFilter, setStatusFilter] = useState<"all" | "open" | "listed">(
    "all"
  );
  const [onlyDivergence, setOnlyDivergence] = useState(false);
  const [query, setQuery] = useState("");

  const stats = useMemo(() => {
    const openIpos = initialIpos.filter((i) => i.status === "open");
    const totalMargin = openIpos.reduce((acc, i) => acc + i.marginAmountHKD, 0);
    const divergenceCount = initialIpos.filter((i) =>
      i.signalType.startsWith("divergence")
    ).length;
    const totalOpinions = initialIpos.reduce(
      (acc, i) => acc + i.publicSummary.total,
      0
    );
    const listedIpos = initialIpos.filter(
      (i) => i.status === "listed" && i.firstDayReturnPct !== null
    );
    return {
      openCount: openIpos.length,
      listedCount: listedIpos.length,
      totalMargin,
      divergenceCount,
      totalOpinions,
    };
  }, [initialIpos]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return initialIpos.filter((ipo) => {
      if (statusFilter === "open" && ipo.status !== "open" && ipo.status !== "upcoming")
        return false;
      if (statusFilter === "listed" && ipo.status !== "listed") return false;
      if (onlyDivergence && !ipo.signalType.startsWith("divergence"))
        return false;
      if (
        q &&
        !`${ipo.name} ${ipo.code} ${ipo.sector} ${ipo.enName}`
          .toLowerCase()
          .includes(q)
      ) {
        return false;
      }
      return true;
    });
  }, [initialIpos, statusFilter, onlyDivergence, query]);

  return (
    <div className="space-y-5">
      {/* KPI Overview Strip */}
      <section className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="p-4 rounded-xl surface-card">
          <div className="text-xs" style={{ color: "var(--muted)" }}>
            当前招股中标的
          </div>
          <div className="mt-1.5 flex items-baseline justify-between">
            <span className="text-2xl font-bold">
              {stats.openCount}{" "}
              <span
                className="text-xs font-normal"
                style={{ color: "var(--muted)" }}
              >
                只
              </span>
            </span>
            <span className="text-xs px-2 py-0.5 rounded border tone-success font-medium">
              实时追踪
            </span>
          </div>
          <div className="mt-1.5 text-xs" style={{ color: "var(--muted)" }}>
            合计实时孖展 {stats.totalMargin.toFixed(1)} 亿港元
          </div>
        </div>

        <div className="p-4 rounded-xl surface-card">
          <div className="text-xs" style={{ color: "var(--muted)" }}>
            AI 与大V 显著分歧预警
          </div>
          <div className="mt-1.5 flex items-baseline justify-between">
            <span
              className="text-2xl font-bold"
              style={{ color: "var(--warning)" }}
            >
              {stats.divergenceCount}{" "}
              <span
                className="text-xs font-normal"
                style={{ color: "var(--muted)" }}
              >
                只
              </span>
            </span>
            <button
              onClick={() => setOnlyDivergence((v) => !v)}
              className="text-xs underline cursor-pointer"
              style={{ color: "var(--link)" }}
            >
              {onlyDivergence ? "显示全部" : "立即筛选 →"}
            </button>
          </div>
          <div className="mt-1.5 text-xs" style={{ color: "var(--muted)" }}>
            识别过热溢价陷阱 & 冷门筹码机会
          </div>
        </div>

        <div className="p-4 rounded-xl surface-card">
          <div className="text-xs" style={{ color: "var(--muted)" }}>
            已聚合公开大V观点
          </div>
          <div className="mt-1.5 flex items-baseline justify-between">
            <span className="text-2xl font-bold">
              {stats.totalOpinions}{" "}
              <span
                className="text-xs font-normal"
                style={{ color: "var(--muted)" }}
              >
                篇
              </span>
            </span>
            <Link
              href="/admin?tab=opinion"
              className="text-xs underline"
              style={{ color: "var(--link)" }}
            >
              + 粘贴链接收录
            </Link>
          </div>
          <div className="mt-1.5 text-xs" style={{ color: "var(--muted)" }}>
            100% 附带原平台链接、摘录与评级溯源
          </div>
        </div>

        <div className="p-4 rounded-xl surface-card">
          <div className="text-xs" style={{ color: "var(--muted)" }}>
            AI 6维独立量化评分引擎
          </div>
          <div className="mt-1.5 flex items-baseline justify-between">
            <span
              className="text-xl font-bold"
              style={{ color: "var(--primary)" }}
            >
              严格隔离舆论
            </span>
            <Link
              href="/methodology"
              className="text-xs underline"
              style={{ color: "var(--link)" }}
            >
              看标准与复盘 →
            </Link>
          </div>
          <div className="mt-1.5 text-xs" style={{ color: "var(--muted)" }}>
            估值对标 · 机制A/B回拨 · 基石 · 筹码 · 财报
          </div>
        </div>
      </section>

      {/* Filter & Search Toolbar */}
      <section className="p-3.5 rounded-xl surface-card flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2">
          <div
            className="inline-flex rounded-lg border p-0.5 surface-subtle text-xs"
            style={{ borderColor: "var(--border)" }}
          >
            {(
              [
                ["all", `全部新股 (${initialIpos.length})`],
                ["open", `招股/待招股 (${stats.openCount})`],
                ["listed", `已上市复盘 (${stats.listedCount})`],
              ] as const
            ).map(([k, label]) => (
              <button
                key={k}
                onClick={() => setStatusFilter(k)}
                className="px-3 py-1.5 rounded-md cursor-pointer transition font-medium"
                style={
                  statusFilter === k
                    ? {
                        backgroundColor: "var(--primary)",
                        color: "var(--primary-fg)",
                      }
                    : { color: "var(--muted)" }
                }
              >
                {label}
              </button>
            ))}
          </div>

          <button
            onClick={() => setOnlyDivergence((v) => !v)}
            className={`px-3 py-1.5 rounded-lg border text-xs font-medium cursor-pointer inline-flex items-center gap-1.5 transition ${
              onlyDivergence ? "tone-warning" : "surface-subtle"
            }`}
            style={
              !onlyDivergence
                ? { borderColor: "var(--border)", color: "var(--muted)" }
                : undefined
            }
          >
            <AlertTriangle className="w-3.5 h-3.5" />
            <span>仅看 AI 与大V 分歧标的</span>
          </button>
        </div>

        <div className="flex items-center gap-2 w-full sm:w-auto">
          <div className="relative flex-1 sm:w-64">
            <Search
              className="w-3.5 h-3.5 absolute left-3 top-1/2 -translate-y-1/2"
              style={{ color: "var(--muted)" }}
            />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="搜索股票名 / 代码 / 行业..."
              className="w-full pl-8 pr-3 py-1.5 rounded-lg border text-xs focus:outline-none"
              style={{
                borderColor: "var(--border)",
                backgroundColor: "var(--bg)",
                color: "var(--fg)",
              }}
            />
          </div>
          <Link
            href="/admin"
            className="px-3 py-1.5 rounded-lg border text-xs font-medium whitespace-nowrap hover:opacity-85"
            style={{
              borderColor: "var(--border)",
              backgroundColor: "var(--subtle)",
            }}
          >
            + 导入新股
          </Link>
        </div>
      </section>

      {/* IPO Cards */}
      <section className="space-y-4">
        {filtered.length === 0 ? (
          <div
            className="p-10 rounded-xl surface-card text-center text-sm"
            style={{ color: "var(--muted)" }}
          >
            暂无匹配的新股标的，请调整筛选条件或在「数据与AI工作台」一键同步免费港股新股。
          </div>
        ) : (
          filtered.map((ipo) => {
            const aiGrade = scoreToGrade(ipo.aiScore);
            const signalToneClass =
              ipo.signalType === "divergence_bear"
                ? "tone-warning"
                : ipo.signalType === "divergence_bull"
                  ? "tone-primary"
                  : ipo.signalType === "resonance_bull"
                    ? "tone-success"
                    : ipo.signalType === "resonance_bear"
                      ? "tone-error"
                      : "tone-muted";

            return (
              <article
                key={ipo.id}
                className="rounded-xl surface-card overflow-hidden transition hover:shadow-md"
              >
                {/* Header */}
                <div
                  className="px-5 py-3.5 border-b surface-subtle flex flex-wrap items-center justify-between gap-3"
                  style={{ borderColor: "var(--border)" }}
                >
                  <div className="flex flex-wrap items-center gap-2">
                    <Link
                      href={`/ipo/${ipo.slug}`}
                      className="text-base font-bold hover:underline"
                    >
                      {ipo.name}
                    </Link>
                    <span
                      className="font-mono text-xs px-2 py-0.5 rounded border"
                      style={{
                        borderColor: "var(--border)",
                        backgroundColor: "var(--card)",
                      }}
                    >
                      {ipo.code}
                    </span>
                    <span className="text-xs px-2 py-0.5 rounded border tone-muted">
                      {ipo.sector}
                    </span>
                    {ipo.signalBadge && (
                      <span
                        className={`text-xs px-2 py-0.5 rounded border font-medium ${signalToneClass}`}
                      >
                        {ipo.signalBadge}
                      </span>
                    )}
                  </div>

                  <div className="flex items-center gap-2.5 text-xs">
                    <span
                      className={`px-2.5 py-0.5 rounded-full border font-medium ${
                        ipo.status === "open"
                          ? "tone-success"
                          : ipo.firstDayReturnPct != null &&
                              ipo.firstDayReturnPct < 0
                            ? "tone-error"
                            : "tone-muted"
                      }`}
                    >
                      {ipo.statusLabel}
                      {ipo.status === "open" && ipo.offerEnd
                        ? ` · 截止 ${ipo.offerEnd.slice(5)}`
                        : ipo.firstDayReturnPct != null
                          ? ` · 首日 ${ipo.firstDayReturnPct >= 0 ? "+" : ""}${ipo.firstDayReturnPct}%`
                          : ""}
                    </span>
                    <Link
                      href={`/ipo/${ipo.slug}`}
                      className="px-3.5 py-1.5 rounded-lg font-medium inline-flex items-center gap-1 hover:opacity-90"
                      style={{
                        backgroundColor: "var(--primary)",
                        color: "var(--primary-fg)",
                      }}
                    >
                      <span>进入决策台</span>
                      <ArrowRight className="w-3.5 h-3.5" />
                    </Link>
                  </div>
                </div>

                {/* 3-Column Comparison Body */}
                <div className="p-5 grid grid-cols-1 lg:grid-cols-12 gap-4 items-center">
                  {/* Col 1: Quick-Read & Params */}
                  <div className="lg:col-span-4 space-y-2.5">
                    <p
                      className="text-xs leading-relaxed line-clamp-2"
                      style={{ color: "var(--muted)" }}
                    >
                      {ipo.oneLiner}
                    </p>
                    <div className="grid grid-cols-2 gap-2 text-xs">
                      <div
                        className="p-2.5 rounded-lg border surface-subtle"
                        style={{ borderColor: "var(--border)" }}
                      >
                        <div style={{ color: "var(--muted)" }}>
                          入场费 / 招股价
                        </div>
                        <div className="font-semibold mt-0.5">
                          HK$ {ipo.entryFee.toLocaleString()}
                        </div>
                      </div>
                      <div
                        className="p-2.5 rounded-lg border surface-subtle"
                        style={{ borderColor: "var(--border)" }}
                      >
                        <div style={{ color: "var(--muted)" }}>
                          孖展超购 / 回拨
                        </div>
                        <div className="font-semibold mt-0.5">
                          {ipo.oversubscribed}x · 机制{ipo.mechanismType}{" "}
                          {ipo.clawbackEstPct}%
                        </div>
                      </div>
                    </div>
                    <div
                      className="flex flex-wrap items-center gap-2 text-xs"
                      style={{ color: "var(--muted)" }}
                    >
                      <Link
                        href={`/ipo/${ipo.slug}?tab=quickread`}
                        className="underline"
                        style={{ color: "var(--link)" }}
                      >
                        新股业务与财报速览
                      </Link>
                      <span>·</span>
                      <span>基石 {ipo.cornerstonePct}%</span>
                      <span>·</span>
                      <span>{ipo.greenshoeDesc}</span>
                    </div>
                  </div>

                  {/* Col 2: Public KOL Opinions */}
                  <div
                    className="lg:col-span-4 p-3.5 rounded-xl border surface-subtle space-y-2.5"
                    style={{ borderColor: "var(--border)" }}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <div className="text-xs font-semibold inline-flex items-center gap-1.5">
                        <MessageSquareQuote className="w-3.5 h-3.5" />
                        <span>公开大V共识</span>
                        <span
                          className="font-normal"
                          style={{ color: "var(--muted)" }}
                        >
                          ({ipo.publicSummary.total} 篇)
                        </span>
                      </div>
                      <span
                        className={`text-xs px-2 py-0.5 rounded border font-semibold tone-${ipo.publicSummary.consensusTone}`}
                      >
                        {ipo.publicSummary.consensusLabel}
                      </span>
                    </div>
                    <SentimentBar pub={ipo.publicSummary} />
                    <div className="flex items-center justify-between pt-0.5 text-xs">
                      <span
                        className="truncate pr-2"
                        style={{ color: "var(--muted)" }}
                      >
                        热词：{ipo.publicSummary.hotKeywords.slice(0, 2).join(" / ")}
                      </span>
                      <Link
                        href={`/ipo/${ipo.slug}?tab=public`}
                        className="shrink-0 underline"
                        style={{ color: "var(--link)" }}
                      >
                        看原文聚合 →
                      </Link>
                    </div>
                  </div>

                  {/* Col 3: Independent AI Quant Rating */}
                  <div
                    className="lg:col-span-4 p-3.5 rounded-xl border surface-subtle flex items-center gap-3.5"
                    style={{ borderColor: "var(--border)" }}
                  >
                    <ScoreRing score={ipo.aiScore} size={78} />
                    <div className="min-w-0 flex-1 space-y-1">
                      <div className="flex items-center justify-between gap-1">
                        <span className="text-xs font-semibold inline-flex items-center gap-1">
                          <Bot className="w-3.5 h-3.5" />
                          <span>AI 独立评级</span>
                        </span>
                        <span
                          className={`text-xs px-1.5 py-0.5 rounded border font-semibold tone-${aiGrade.tone}`}
                        >
                          {aiGrade.label}
                        </span>
                      </div>
                      <div
                        className="text-xs leading-snug line-clamp-2"
                        style={{ color: "var(--muted)" }}
                      >
                        {ipo.aiDimScores.valuation?.summary || ipo.aiVerdict}
                      </div>
                      <Link
                        href={`/ipo/${ipo.slug}?tab=ai`}
                        className="text-xs underline inline-flex items-center gap-1 pt-0.5"
                        style={{ color: "var(--link)" }}
                      >
                        <Sparkles className="w-3 h-3" />
                        <span>查看6维数据拆解 →</span>
                      </Link>
                    </div>
                  </div>
                </div>
              </article>
            );
          })
        )}
      </section>
    </div>
  );
}
