"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import {
  AlertTriangle,
  ArrowUpRight,
  Plus,
  Search,
} from "lucide-react";
import { SerializedIpo, scoreToGrade } from "@/lib/types";
import {
  DimMiniBars,
  ScoreRing,
  SentimentBar,
  SignalIcon,
  cleanBadgeText,
} from "./Visuals";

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

  // Pick the most actionable live spotlight (prefer open divergence or highest AI score)
  const spotlightIpo = useMemo(() => {
    const openDiv = initialIpos.find(
      (i) => i.status === "open" && i.signalType.startsWith("divergence")
    );
    if (openDiv) return openDiv;
    const openSorted = initialIpos
      .filter((i) => i.status === "open")
      .sort((a, b) => b.aiScore - a.aiScore);
    return openSorted[0] ?? initialIpos[0] ?? null;
  }, [initialIpos]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return initialIpos.filter((ipo) => {
      if (
        statusFilter === "open" &&
        ipo.status !== "open" &&
        ipo.status !== "upcoming"
      )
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
    <div className="space-y-7 animate-sheet">
      {/* Editorial Desk Masthead + Live Spotlight */}
      <section className="rounded-lg surface-card overflow-hidden">
        <div
          className="h-[3px] w-full"
          style={{ backgroundColor: "var(--primary)" }}
        />
        <div className="p-6 sm:p-7 grid grid-cols-1 lg:grid-cols-12 gap-7 items-center">
          {/* Left: Desk Thesis & Inline Ledger */}
          <div className="lg:col-span-7 space-y-5">
            <div className="space-y-2.5">
              <h1
                className="font-serif-display text-2xl sm:text-[30px] font-bold leading-tight"
                style={{ color: "var(--fg)" }}
              >
                港股新股多维观点与量化研究雷达
              </h1>
              <p
                className="text-sm leading-relaxed max-w-2xl"
                style={{ color: "var(--fg-secondary)" }}
              >
                将实名公开大V的申购共识与严格隔离舆论的 AI 六维客观评分并列对照，在一页内看清估值折溢价、回拨筹码与情绪分歧。
              </p>
            </div>

            {/* Quiet Hairline-Divided Desk Ledger */}
            <div
              className="pt-4 border-t grid grid-cols-2 sm:grid-cols-4 gap-y-3 sm:divide-x"
              style={{ borderColor: "var(--border)" }}
            >
              <div className="sm:pr-4">
                <div className="text-xs" style={{ color: "var(--muted)" }}>
                  开放招股中
                </div>
                <div className="mt-1 flex items-baseline gap-1">
                  <span className="font-serif-display text-2xl font-bold">
                    {stats.openCount}
                  </span>
                  <span className="text-xs" style={{ color: "var(--muted)" }}>
                    只新股
                  </span>
                </div>
              </div>

              <div className="sm:px-4" style={{ borderColor: "var(--border)" }}>
                <div className="text-xs" style={{ color: "var(--muted)" }}>
                  实名大V原文
                </div>
                <div className="mt-1 flex items-baseline gap-1">
                  <span className="font-serif-display text-2xl font-bold">
                    {stats.totalOpinions}
                  </span>
                  <span className="text-xs" style={{ color: "var(--muted)" }}>
                    篇溯源
                  </span>
                </div>
              </div>

              <div className="sm:px-4" style={{ borderColor: "var(--border)" }}>
                <div className="text-xs" style={{ color: "var(--muted)" }}>
                  AI 与舆论分歧
                </div>
                <div className="mt-1 flex items-baseline gap-1">
                  <span
                    className="font-serif-display text-2xl font-bold"
                    style={{
                      color:
                        stats.divergenceCount > 0
                          ? "var(--warning)"
                          : "var(--fg)",
                    }}
                  >
                    {stats.divergenceCount}
                  </span>
                  <span className="text-xs" style={{ color: "var(--muted)" }}>
                    只预警
                  </span>
                </div>
              </div>

              <div className="sm:pl-4" style={{ borderColor: "var(--border)" }}>
                <div className="text-xs" style={{ color: "var(--muted)" }}>
                  招股合计孖展
                </div>
                <div className="mt-1 flex items-baseline gap-1">
                  <span className="font-mono-num text-xl font-semibold">
                    {stats.totalMargin.toFixed(1)}
                  </span>
                  <span className="text-xs" style={{ color: "var(--muted)" }}>
                    亿港元
                  </span>
                </div>
              </div>
            </div>
          </div>

          {/* Right: Live Focal Divergence Spotlight */}
          <div className="lg:col-span-5">
            {spotlightIpo ? (
              <div
                className="rounded-md border p-5 space-y-3.5"
                style={{
                  borderColor: "color-mix(in srgb, var(--primary) 28%, var(--border))",
                  backgroundColor: "color-mix(in srgb, var(--primary) 4%, var(--subtle))",
                }}
              >
                <div className="flex items-center justify-between gap-2 text-xs">
                  <span
                    className="inline-flex items-center gap-1.5 font-semibold"
                    style={{ color: "var(--primary)" }}
                  >
                    <SignalIcon
                      signalType={spotlightIpo.signalType}
                      className="w-3.5 h-3.5"
                    />
                    <span>当期焦点标的</span>
                  </span>
                  <span
                    className="font-mono-num"
                    style={{ color: "var(--muted)" }}
                  >
                    {spotlightIpo.code}
                  </span>
                </div>

                <div className="flex items-center justify-between gap-4">
                  <div className="min-w-0 space-y-1">
                    <Link
                      href={`/ipo/${spotlightIpo.slug}`}
                      className="font-serif-display text-xl font-bold hover:underline block truncate"
                    >
                      {spotlightIpo.name}
                    </Link>
                    <p
                      className="text-xs leading-relaxed line-clamp-2 text-pretty"
                      style={{ color: "var(--fg-secondary)" }}
                    >
                      {spotlightIpo.signalTitle || spotlightIpo.aiVerdict}
                    </p>
                  </div>
                  <ScoreRing score={spotlightIpo.aiScore} size={74} />
                </div>

                <div
                  className="pt-3 border-t flex items-center justify-between gap-2 text-xs"
                  style={{ borderColor: "var(--border)" }}
                >
                  <span style={{ color: "var(--muted)" }}>
                    公开大V {spotlightIpo.publicSummary.bullPct}% 积极（
                    {spotlightIpo.publicSummary.total} 篇）
                  </span>
                  <Link
                    href={`/ipo/${spotlightIpo.slug}`}
                    className="font-semibold inline-flex items-center gap-1 hover:underline"
                    style={{ color: "var(--primary)" }}
                  >
                    <span>打开研究单</span>
                    <ArrowUpRight className="w-3.5 h-3.5" />
                  </Link>
                </div>
              </div>
            ) : (
              <div
                className="rounded-md border p-5 text-xs space-y-2"
                style={{
                  borderColor: "var(--border)",
                  backgroundColor: "var(--subtle)",
                  color: "var(--muted)",
                }}
              >
                <div className="font-semibold" style={{ color: "var(--fg)" }}>
                  数据库尚无新股记录
                </div>
                <p>前往数据工作台，可一键从 AAStocks 同步当前招股与近期上市标的。</p>
              </div>
            )}
          </div>
        </div>
      </section>

      {/* Filter & Search Bar — Flat Architectural Strip */}
      <section className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2.5">
          <div
            className="inline-flex rounded border p-0.5 text-xs"
            style={{
              borderColor: "var(--border)",
              backgroundColor: "var(--card)",
            }}
          >
            {(
              [
                ["all", `全部 (${initialIpos.length})`],
                ["open", `招股中 (${stats.openCount})`],
                ["listed", `已上市复盘 (${stats.listedCount})`],
              ] as const
            ).map(([k, label]) => (
              <button
                key={k}
                onClick={() => setStatusFilter(k)}
                className="px-3 py-1.5 rounded-[3px] cursor-pointer transition-colors"
                style={
                  statusFilter === k
                    ? {
                        backgroundColor: "var(--primary)",
                        color: "var(--primary-fg)",
                        fontWeight: 600,
                      }
                    : { color: "var(--muted)", fontWeight: 500 }
                }
              >
                {label}
              </button>
            ))}
          </div>

          <button
            onClick={() => setOnlyDivergence((v) => !v)}
            className={`px-3 py-1.5 rounded border text-xs font-medium cursor-pointer inline-flex items-center gap-1.5 transition-colors ${
              onlyDivergence ? "tone-warning" : ""
            }`}
            style={
              !onlyDivergence
                ? {
                    borderColor: "var(--border)",
                    backgroundColor: "var(--card)",
                    color: "var(--fg-secondary)",
                  }
                : undefined
            }
          >
            <AlertTriangle className="w-3.5 h-3.5" />
            <span>仅看分歧预警</span>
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
              placeholder="搜索公司名称、代码或行业"
              className="w-full pl-8 pr-3 py-1.5 rounded border text-xs"
              style={{
                borderColor: "var(--border)",
                backgroundColor: "var(--card)",
                color: "var(--fg)",
              }}
            />
          </div>
          <Link
            href="/admin?tab=sync"
            className="px-3 py-1.5 rounded border text-xs font-medium inline-flex items-center gap-1 whitespace-nowrap transition-colors hover:opacity-85"
            style={{
              borderColor: "var(--border-strong)",
              backgroundColor: "var(--card)",
              color: "var(--fg)",
            }}
          >
            <Plus className="w-3.5 h-3.5" />
            <span>同步新股</span>
          </Link>
        </div>
      </section>

      {/* Research Tear-Sheet Feed */}
      <section className="space-y-4">
        {filtered.length === 0 ? (
          <div
            className="p-12 rounded-lg surface-card text-center space-y-2"
            style={{ color: "var(--muted)" }}
          >
            <p className="text-sm font-medium" style={{ color: "var(--fg)" }}>
              没有符合当前筛选条件的新股
            </p>
            <p className="text-xs">
              你可以清除搜索关键词，或前往数据工作台从公开日历同步新股。
            </p>
          </div>
        ) : (
          filtered.map((ipo) => {
            const aiGrade = scoreToGrade(ipo.aiScore);
            const spineColor =
              ipo.signalType === "divergence_bear"
                ? "var(--warning)"
                : ipo.signalType === "divergence_bull"
                  ? "var(--primary)"
                  : ipo.signalType === "resonance_bull"
                    ? "var(--success)"
                    : ipo.signalType === "resonance_bear"
                      ? "var(--error)"
                      : ipo.status === "listed" &&
                          (ipo.firstDayReturnPct ?? 0) < 0
                        ? "var(--error)"
                        : ipo.status === "listed" &&
                            (ipo.firstDayReturnPct ?? 0) > 0
                          ? "var(--success)"
                          : "var(--border-strong)";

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

            const topAuthors = Array.from(
              new Set(ipo.opinions.map((o) => o.kol.name))
            ).slice(0, 4);

            return (
              <article
                key={ipo.id}
                className="rounded-lg surface-card overflow-hidden"
                style={{ borderLeft: `3px solid ${spineColor}` }}
              >
                {/* Sheet Header */}
                <div
                  className="px-5 py-3.5 border-b flex flex-wrap items-center justify-between gap-3"
                  style={{ borderColor: "var(--border)" }}
                >
                  <div className="flex flex-wrap items-baseline gap-2.5">
                    <Link
                      href={`/ipo/${ipo.slug}`}
                      className="font-serif-display text-lg font-bold hover:underline"
                      style={{ color: "var(--fg)" }}
                    >
                      {ipo.name}
                    </Link>
                    <span
                      className="font-mono-num text-xs font-medium"
                      style={{ color: "var(--muted)" }}
                    >
                      {ipo.code}
                    </span>
                    <span
                      className="text-xs px-2 py-0.5 rounded border"
                      style={{
                        borderColor: "var(--border)",
                        color: "var(--fg-secondary)",
                        backgroundColor: "var(--subtle)",
                      }}
                    >
                      {ipo.sector}
                    </span>
                    <span
                      className={`text-xs px-2 py-0.5 rounded border font-medium ${
                        ipo.status === "open"
                          ? "tone-success"
                          : ipo.firstDayReturnPct != null &&
                              ipo.firstDayReturnPct < 0
                            ? "tone-error"
                            : ipo.firstDayReturnPct != null &&
                                ipo.firstDayReturnPct > 0
                              ? "tone-success"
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
                  </div>

                  <Link
                    href={`/ipo/${ipo.slug}`}
                    className="px-3.5 py-1.5 rounded text-xs font-semibold inline-flex items-center gap-1 transition-opacity hover:opacity-90"
                    style={{
                      backgroundColor: "var(--primary)",
                      color: "var(--primary-fg)",
                    }}
                  >
                    <span>进入决策台</span>
                    <ArrowUpRight className="w-3.5 h-3.5" />
                  </Link>
                </div>

                {/* 3-Zone Tear-Sheet Comparison Body */}
                <div
                  className="grid grid-cols-1 lg:grid-cols-12 lg:divide-x"
                  style={{ borderColor: "var(--border)" }}
                >
                  {/* Zone 1: Company Profile & Key Issuance Ledger */}
                  <div className="lg:col-span-4 p-5 flex flex-col justify-between gap-4">
                    <p
                      className="text-[13px] leading-relaxed line-clamp-2"
                      style={{ color: "var(--fg-secondary)" }}
                    >
                      {ipo.oneLiner}
                    </p>

                    <div
                      className="pt-3.5 border-t grid grid-cols-3 gap-2 text-xs"
                      style={{ borderColor: "var(--border)" }}
                    >
                      <div>
                        <div
                          className="text-[11px]"
                          style={{ color: "var(--muted)" }}
                        >
                          入场费
                        </div>
                        <div className="font-mono-num font-semibold mt-0.5">
                          HK${Math.round(ipo.entryFee).toLocaleString()}
                        </div>
                      </div>
                      <div>
                        <div
                          className="text-[11px]"
                          style={{ color: "var(--muted)" }}
                        >
                          超购 / 机制
                        </div>
                        <div className="font-mono-num font-semibold mt-0.5">
                          {ipo.oversubscribed}x · {ipo.mechanismType}
                        </div>
                      </div>
                      <div>
                        <div
                          className="text-[11px]"
                          style={{ color: "var(--muted)" }}
                        >
                          基石 / 绿鞋
                        </div>
                        <div className="font-semibold mt-0.5">
                          {ipo.cornerstonePct}% /{" "}
                          {ipo.hasGreenshoe ? "有" : "无"}
                        </div>
                      </div>
                    </div>
                  </div>

                  {/* Zone 2: Public Multi-Source KOL Consensus */}
                  <div
                    className="lg:col-span-4 p-5 flex flex-col justify-between gap-3 border-t lg:border-t-0"
                    style={{ borderColor: "var(--border)" }}
                  >
                    <div className="space-y-3">
                      <div className="flex items-center justify-between gap-2">
                        <div className="text-xs font-semibold">
                          公开大V观点聚合
                          <span
                            className="ml-1.5 font-mono-num font-normal"
                            style={{ color: "var(--muted)" }}
                          >
                            ({ipo.publicSummary.total} 篇)
                          </span>
                        </div>
                        <span
                          className={`text-[11px] px-2 py-0.5 rounded border font-semibold tone-${ipo.publicSummary.consensusTone}`}
                        >
                          {ipo.publicSummary.consensusLabel}
                        </span>
                      </div>
                      <SentimentBar pub={ipo.publicSummary} />
                    </div>

                    <div className="flex items-center justify-between gap-2 text-xs pt-1">
                      <span
                        className="truncate"
                        style={{ color: "var(--muted)" }}
                        title={topAuthors.join("、")}
                      >
                        {topAuthors.length > 0
                          ? `收录：${topAuthors.join("、")}`
                          : "暂无实名观点"}
                      </span>
                      <Link
                        href={`/ipo/${ipo.slug}?tab=public`}
                        className="shrink-0 font-medium hover:underline"
                        style={{ color: "var(--link)" }}
                      >
                        看原文
                      </Link>
                    </div>
                  </div>

                  {/* Zone 3: Independent AI 6-Dim Quantitative Rating */}
                  <div
                    className="lg:col-span-4 p-5 flex items-center gap-4 border-t lg:border-t-0"
                    style={{ borderColor: "var(--border)" }}
                  >
                    <ScoreRing score={ipo.aiScore} size={78} />
                    <div className="min-w-0 flex-1 space-y-2">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-xs font-semibold">
                          AI 独立量化
                        </span>
                        <div className="flex items-center gap-2">
                          <span
                            className={`text-[11px] px-2 py-0.5 rounded border font-semibold tone-${aiGrade.tone}`}
                          >
                            {aiGrade.label}
                          </span>
                          <Link
                            href={`/ipo/${ipo.slug}?tab=ai`}
                            className="text-xs font-medium hover:underline"
                            style={{ color: "var(--link)" }}
                          >
                            明细
                          </Link>
                        </div>
                      </div>

                      <DimMiniBars dimScores={ipo.aiDimScores} />

                      <p
                        className="text-[11px] leading-snug line-clamp-1 pt-0.5"
                        style={{ color: "var(--muted)" }}
                        title={ipo.aiDimScores.valuation?.summary || ipo.aiVerdict}
                      >
                        {ipo.aiDimScores.valuation?.summary || ipo.aiVerdict}
                      </p>
                    </div>
                  </div>
                </div>

                {/* Bottom Divergence / Signal Note */}
                {ipo.signalBadge && (
                  <div
                    className="px-5 py-2.5 border-t flex flex-wrap items-center justify-between gap-2 text-xs"
                    style={{
                      borderColor: "var(--border)",
                      backgroundColor: "var(--subtle)",
                    }}
                  >
                    <div className="flex flex-wrap items-center gap-2 min-w-0">
                      <span
                        className={`inline-flex items-center gap-1.5 px-2 py-0.5 rounded border font-semibold shrink-0 ${signalToneClass}`}
                      >
                        <SignalIcon
                          signalType={ipo.signalType}
                          className="w-3 h-3"
                        />
                        <span>{cleanBadgeText(ipo.signalBadge)}</span>
                      </span>
                      <span
                        className="truncate"
                        style={{ color: "var(--fg-secondary)" }}
                      >
                        {ipo.signalTitle}
                      </span>
                    </div>
                    <Link
                      href={`/ipo/${ipo.slug}?tab=quickread`}
                      className="shrink-0 font-medium hover:underline"
                      style={{ color: "var(--muted)" }}
                    >
                      新股业务与财报速览
                    </Link>
                  </div>
                )}
              </article>
            );
          })
        )}
      </section>
    </div>
  );
}
