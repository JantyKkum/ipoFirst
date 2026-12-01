"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import {
  AlertOctagon,
  AlertTriangle,
  ArrowLeft,
  Calculator,
  Check,
  CheckCircle2,
  ExternalLink,
  RefreshCw,
  SlidersHorizontal,
  X,
} from "lucide-react";
import {
  DIMENSION_META,
  DimensionKey,
  STANCE_META,
  STRATEGY_PRESETS,
  SerializedIpo,
  SerializedOpinion,
  WeightMap,
  computeWeightedAiScore,
  scoreToGrade,
} from "@/lib/types";
import {
  FinancialBarChart,
  ScoreRing,
  SentimentBar,
  SignalIcon,
  cleanBadgeText,
} from "./Visuals";
import { SourceModal } from "./SourceModal";

type TabKey = "overview" | "public" | "ai" | "quickread";

export function IpoWorkspaceClient({
  initialIpo,
  allIpos,
  initialTab = "overview",
}: {
  initialIpo: SerializedIpo;
  allIpos: { slug: string; name: string; code: string; status: string }[];
  initialTab?: TabKey;
}) {
  const [ipo, setIpo] = useState<SerializedIpo>(initialIpo);
  const [tab, setTab] = useState<TabKey>(initialTab);
  const [activeOpinion, setActiveOpinion] = useState<SerializedOpinion | null>(
    null
  );

  // Public Opinions filters
  const [stanceFilter, setStanceFilter] = useState<
    "all" | "bullish" | "hold" | "bearish"
  >("all");
  const [platformFilter, setPlatformFilter] = useState<string>("all");
  const [sortBy, setSortBy] = useState<"recent" | "winrate">("recent");

  // AI Weight Simulator
  const [preset, setPreset] = useState<"balanced" | "value" | "chips" | "custom">(
    "balanced"
  );
  const [weights, setWeights] = useState<WeightMap>({
    ...STRATEGY_PRESETS.balanced.weights,
  });

  // Breakeven Calculator
  const [calcLots, setCalcLots] = useState(10);
  const [calcLeverage, setCalcLeverage] = useState(10);
  const [calcRate, setCalcRate] = useState(3.98);
  const [calcDays, setCalcDays] = useState(4);
  const [calcFee, setCalcFee] = useState(100);

  // Live Actions
  const [recalcLoading, setRecalcLoading] = useState(false);
  const [crawlingOpinions, setCrawlingOpinions] = useState(false);
  const [syncingProfile, setSyncingProfile] = useState(false);
  const [toastMsg, setToastMsg] = useState<string | null>(null);

  function showToast(msg: string) {
    setToastMsg(msg);
    setTimeout(() => setToastMsg((prev) => (prev === msg ? null : prev)), 4500);
  }

  async function handleCrawlOpinions() {
    setCrawlingOpinions(true);
    try {
      const res = await fetch(`/api/ipos/${ipo.slug}/crawl-opinions`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ maxItems: 8 }),
      });
      const data = (await res.json()) as {
        error?: string;
        item?: SerializedIpo;
        crawledCount?: number;
        addedCount?: number;
        skippedCount?: number;
      };
      if (!res.ok) throw new Error(data.error || "抓取失败");
      if (data.item) setIpo(data.item);
      showToast(
        `已抓取 ${data.crawledCount ?? 0} 篇实名大V观点（新增 ${data.addedCount ?? 0} 篇，去重跳过 ${data.skippedCount ?? 0} 篇）`
      );
    } catch (err) {
      showToast(err instanceof Error ? err.message : "抓取失败");
    } finally {
      setCrawlingOpinions(false);
    }
  }

  async function handleSyncProfile() {
    setSyncingProfile(true);
    try {
      const res = await fetch(`/api/ipos/${ipo.slug}/sync-profile`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ useLlm: true }),
      });
      const data = (await res.json()) as {
        error?: string;
        item?: SerializedIpo;
        synced?: boolean;
      };
      if (!res.ok) throw new Error(data.error || "同步失败");
      if (data.item) setIpo(data.item);
      showToast("已同步 AAStocks 真实招股书业务、近3年财报与港股同业估值。");
    } catch (err) {
      showToast(err instanceof Error ? err.message : "同步失败");
    } finally {
      setSyncingProfile(false);
    }
  }

  async function handleRecalculate(refreshPeers: boolean) {
    setRecalcLoading(true);
    try {
      const res = await fetch(`/api/ipos/${ipo.slug}/recalculate`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ useLlm: true, refreshPeers }),
      });
      const data = (await res.json()) as {
        error?: string;
        item?: SerializedIpo;
        refreshedPeers?: string[];
        usedLlm?: boolean;
      };
      if (!res.ok) throw new Error(data.error || "重算失败");
      if (data.item) setIpo(data.item);
      const refreshedCount = data.refreshedPeers?.length ?? 0;
      const peerNote =
        refreshPeers && refreshedCount > 0
          ? `已刷新 ${refreshedCount} 家同业行情；`
          : refreshPeers
            ? "未匹配到可刷新同业代码（保留原值）；"
            : "";
      showToast(
        `${peerNote}AI 六维量化重算完成（${data.usedLlm ? "含 OpenAI 研判润色" : "规则引擎模式"}）。`
      );
    } catch (err) {
      showToast(err instanceof Error ? err.message : "操作失败");
    } finally {
      setRecalcLoading(false);
    }
  }

  const simulatedScore = useMemo(
    () => computeWeightedAiScore(ipo.aiDimScores, weights),
    [ipo.aiDimScores, weights]
  );
  const simulatedGrade = scoreToGrade(simulatedScore);
  const totalWeight = useMemo(
    () =>
      DIMENSION_META.reduce((acc, d) => acc + Number(weights[d.key] || 0), 0),
    [weights]
  );

  // Filtered Public Opinions
  const platforms = useMemo(
    () => ["all", ...Array.from(new Set(ipo.opinions.map((o) => o.kol.platform)))],
    [ipo.opinions]
  );

  const filteredOpinions = useMemo(() => {
    let list = ipo.opinions.filter((op) => {
      const grp = STANCE_META[op.stance]?.group ?? "neutral";
      if (stanceFilter === "bullish" && grp !== "bullish") return false;
      if (stanceFilter === "hold" && grp !== "neutral") return false;
      if (stanceFilter === "bearish" && grp !== "bearish") return false;
      if (platformFilter !== "all" && op.kol.platform !== platformFilter)
        return false;
      return true;
    });
    if (sortBy === "winrate") {
      list = [...list].sort((a, b) => b.kol.winRatePct - a.kol.winRatePct);
    }
    return list;
  }, [ipo.opinions, stanceFilter, platformFilter, sortBy]);

  // Breakeven calculation
  const calc = useMemo(() => {
    const totalSubAmount = ipo.entryFee * calcLots;
    const ownCapital =
      calcLeverage <= 1 ? totalSubAmount : totalSubAmount / calcLeverage;
    const borrowAmount = Math.max(0, totalSubAmount - ownCapital);
    const interest = borrowAmount * (calcRate / 100) * (calcDays / 365);
    const totalCost = calcFee + interest;
    const estAllottedLots = Math.max(
      1,
      Math.round(
        calcLots * (ipo.oneLotWinRate / 100) * 0.65 + (calcLots >= 20 ? 1 : 0)
      )
    );
    const estAllottedValue = estAllottedLots * ipo.lotSize * ipo.midPrice;
    const sellFeeRate = 0.0028;
    const breakevenPct =
      estAllottedValue > 0
        ? (totalCost / estAllottedValue + sellFeeRate) * 100
        : 0;
    const pnlPlus15 =
      estAllottedValue * 0.15 - totalCost - estAllottedValue * sellFeeRate;
    const pnlMinus10 =
      estAllottedValue * -0.1 - totalCost - estAllottedValue * sellFeeRate;
    return {
      ownCapital,
      totalCost,
      estAllottedLots,
      breakevenPct,
      pnlPlus15,
      pnlMinus10,
    };
  }, [ipo, calcLots, calcLeverage, calcRate, calcDays, calcFee]);

  const signalBorderColor =
    ipo.signalType === "divergence_bear"
      ? "var(--warning)"
      : ipo.signalType === "divergence_bull"
        ? "var(--primary)"
        : ipo.signalType === "resonance_bull"
          ? "var(--success)"
          : ipo.signalType === "resonance_bear"
            ? "var(--error)"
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

  const chartColors = [
    "var(--chart-1)",
    "var(--chart-2)",
    "var(--chart-3)",
    "var(--chart-4)",
  ];

  return (
    <div className="space-y-6 animate-sheet">
      {/* Top Stock Switcher Rail */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-1.5">
          <Link
            href="/"
            className="px-2.5 py-1.5 rounded border text-xs inline-flex items-center gap-1 transition-opacity hover:opacity-80"
            style={{
              borderColor: "var(--border)",
              backgroundColor: "var(--card)",
              color: "var(--fg-secondary)",
            }}
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            <span>返回雷达</span>
          </Link>
          <span
            className="h-4 w-px mx-1 hidden sm:inline-block"
            style={{ backgroundColor: "var(--border-strong)" }}
          />
          {allIpos.map((item) => {
            const isCurrent = item.slug === ipo.slug;
            return (
              <Link
                key={item.slug}
                href={`/ipo/${item.slug}`}
                className="px-3 py-1.5 rounded border text-xs transition-colors"
                style={
                  isCurrent
                    ? {
                        backgroundColor: "var(--primary)",
                        color: "var(--primary-fg)",
                        borderColor: "var(--primary)",
                        fontWeight: 600,
                      }
                    : {
                        borderColor: "var(--border)",
                        backgroundColor: "var(--card)",
                        color: "var(--fg-secondary)",
                      }
                }
              >
                <span>{item.name}</span>
                <span className="font-mono-num ml-1.5 opacity-75">
                  {item.slug}
                </span>
              </Link>
            );
          })}
        </div>

        <button
          onClick={() => handleRecalculate(true)}
          disabled={recalcLoading}
          className="px-3 py-1.5 rounded border text-xs font-medium inline-flex items-center gap-1.5 cursor-pointer transition-opacity hover:opacity-85 disabled:opacity-50"
          style={{
            borderColor: "var(--border-strong)",
            backgroundColor: "var(--card)",
            color: "var(--fg)",
          }}
        >
          <RefreshCw
            className={`w-3.5 h-3.5 ${recalcLoading ? "animate-spin" : ""}`}
          />
          <span>{recalcLoading ? "刷新同业并重算中..." : "刷新同业估值并重算AI"}</span>
        </button>
      </div>

      {/* Executive Research Tear-Sheet Header */}
      <section className="rounded-lg surface-card overflow-hidden">
        <div
          className="h-[3px] w-full"
          style={{ backgroundColor: "var(--primary)" }}
        />

        {/* Identity & Margin Top Strip */}
        <div className="p-6 space-y-5">
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div className="space-y-2">
              <div className="flex flex-wrap items-baseline gap-2.5">
                <h1 className="font-serif-display text-2xl sm:text-[28px] font-bold tracking-tight">
                  {ipo.name}
                </h1>
                <span
                  className="font-mono-num text-sm font-medium"
                  style={{ color: "var(--muted)" }}
                >
                  {ipo.code}
                </span>
                <span
                  className="text-xs px-2 py-0.5 rounded border"
                  style={{
                    borderColor: "var(--border)",
                    backgroundColor: "var(--subtle)",
                    color: "var(--fg-secondary)",
                  }}
                >
                  {ipo.sector}
                </span>
                <span
                  className={`text-xs px-2.5 py-0.5 rounded border font-semibold ${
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
                  {ipo.firstDayReturnPct != null
                    ? ` · 首日 ${ipo.firstDayReturnPct >= 0 ? "+" : ""}${ipo.firstDayReturnPct}%`
                    : ipo.offerEnd
                      ? ` · 截止 ${ipo.offerEnd}`
                      : ""}
                </span>
              </div>
              <p
                className="text-[13px] leading-relaxed max-w-3xl"
                style={{ color: "var(--fg-secondary)" }}
              >
                {ipo.oneLiner}
              </p>
            </div>

            <div className="text-left sm:text-right shrink-0">
              <div className="text-xs" style={{ color: "var(--muted)" }}>
                公开发售超购倍数
              </div>
              <div className="mt-0.5 flex items-baseline sm:justify-end gap-2">
                <span className="font-serif-display text-2xl font-bold">
                  {ipo.oversubscribed}x
                </span>
                <span
                  className="font-mono-num text-xs"
                  style={{ color: "var(--muted)" }}
                >
                  ({ipo.marginAmountHKD} 亿港元)
                </span>
              </div>
            </div>
          </div>

          {/* Hairline Issuance Terms Bar */}
          <div
            className="pt-4 border-t grid grid-cols-2 lg:grid-cols-4 gap-4 text-xs"
            style={{ borderColor: "var(--border)" }}
          >
            <div>
              <div style={{ color: "var(--muted)" }}>招股价区间</div>
              <div className="font-mono-num font-semibold mt-1 text-[13px]">
                {ipo.finalPrice
                  ? `定价 HK$ ${ipo.finalPrice}`
                  : `HK$ ${ipo.priceMin} – ${ipo.priceMax}`}
              </div>
            </div>
            <div>
              <div style={{ color: "var(--muted)" }}>一手入场费</div>
              <div className="font-mono-num font-semibold mt-1 text-[13px]">
                HK$ {Math.round(ipo.entryFee).toLocaleString()}
                <span
                  className="font-normal ml-1.5"
                  style={{ color: "var(--muted)" }}
                >
                  ({ipo.lotSize}股)
                </span>
              </div>
            </div>
            <div>
              <div style={{ color: "var(--muted)" }}>分配与回拨机制</div>
              <div className="font-semibold mt-1 text-[13px]">
                {ipo.mechanismDesc}
              </div>
            </div>
            <div>
              <div style={{ color: "var(--muted)" }}>保荐人</div>
              <div className="font-semibold mt-1 text-[13px] truncate" title={ipo.sponsors}>
                {ipo.sponsors}
              </div>
            </div>
          </div>
        </div>

        {/* Dual-Track Tension Panel: Public Consensus vs Independent AI */}
        <div
          className="border-t surface-subtle grid grid-cols-1 md:grid-cols-2 md:divide-x"
          style={{ borderColor: "var(--border)" }}
        >
          {/* Left Track: Public KOL Consensus */}
          <div className="p-5 sm:p-6 space-y-3.5">
            <div className="flex items-start justify-between gap-3">
              <div>
                <div className="text-xs font-medium" style={{ color: "var(--muted)" }}>
                  维度一 · 公开多方大V观点聚合
                </div>
                <div className="mt-1 flex items-baseline gap-2.5">
                  <span className="font-serif-display text-xl font-bold">
                    {ipo.publicSummary.consensusLabel}
                  </span>
                  <span
                    className="font-mono-num text-xs"
                    style={{ color: "var(--muted)" }}
                  >
                    共 {ipo.publicSummary.total} 篇实名来源
                  </span>
                </div>
              </div>
              <button
                onClick={() => setTab("public")}
                className="px-3 py-1.5 rounded border text-xs font-medium cursor-pointer transition-opacity hover:opacity-80"
                style={{
                  borderColor: "var(--border-strong)",
                  backgroundColor: "var(--card)",
                  color: "var(--fg)",
                }}
              >
                查看原文 ({ipo.opinions.length})
              </button>
            </div>
            <SentimentBar pub={ipo.publicSummary} />
          </div>

          {/* Right Track: Independent AI Rating */}
          <div
            className="p-5 sm:p-6 flex items-center justify-between gap-4 border-t md:border-t-0"
            style={{ borderColor: "var(--border)" }}
          >
            <div className="flex items-center gap-4 min-w-0">
              <ScoreRing score={simulatedScore} size={82} />
              <div className="min-w-0 space-y-1">
                <div className="text-xs font-medium" style={{ color: "var(--muted)" }}>
                  维度二 · AI 独立量化评级（严格隔离舆论）
                </div>
                <div className="font-serif-display text-lg font-bold truncate">
                  {ipo.aiVerdict || simulatedGrade.label}
                </div>
                <div className="text-xs" style={{ color: "var(--muted)" }}>
                  {preset !== "balanced"
                    ? `自定义权重得分 ${simulatedScore}（默认 ${ipo.aiScore}）`
                    : `六维客观数据加权 · ${ipo.aiModelSource === "quant+llm" ? "量化引擎 + OpenAI" : "六维量化引擎"}`}
                </div>
              </div>
            </div>
            <button
              onClick={() => setTab("ai")}
              className="px-3 py-1.5 rounded border text-xs font-medium shrink-0 cursor-pointer transition-opacity hover:opacity-80"
              style={{
                borderColor: "var(--border-strong)",
                backgroundColor: "var(--card)",
                color: "var(--fg)",
              }}
            >
              评分明细
            </button>
          </div>
        </div>

        {/* Divergence / Signal Callout Strip */}
        {ipo.signalTitle && (
          <div
            className="px-6 py-3.5 border-t space-y-1"
            style={{
              borderColor: "var(--border)",
              borderLeft: `3px solid ${signalBorderColor}`,
            }}
          >
            <div className="flex flex-wrap items-center gap-2 text-xs">
              <span
                className={`inline-flex items-center gap-1.5 px-2 py-0.5 rounded border font-semibold ${signalToneClass}`}
              >
                <SignalIcon
                  signalType={ipo.signalType}
                  className="w-3.5 h-3.5"
                />
                <span>{cleanBadgeText(ipo.signalBadge)}</span>
              </span>
              <span className="font-semibold" style={{ color: "var(--fg)" }}>
                {ipo.signalTitle}
              </span>
            </div>
            <p
              className="text-xs leading-relaxed"
              style={{ color: "var(--fg-secondary)" }}
            >
              {ipo.signalDetail}
            </p>
          </div>
        )}
      </section>

      {/* Architectural Underline Tab Navigation */}
      <div
        className="border-b flex items-center gap-2 sm:gap-5 overflow-x-auto"
        style={{ borderColor: "var(--border)" }}
      >
        {(
          [
            ["overview", "全景决策与测算"],
            ["public", `公开观点聚合 (${ipo.publicSummary.total})`],
            ["ai", `AI 独立研判 (${simulatedScore}分 · ${simulatedGrade.grade}级)`],
            ["quickread", "新股业务与财报速览"],
          ] as const
        ).map(([key, label]) => {
          const active = tab === key;
          return (
            <button
              key={key}
              onClick={() => setTab(key)}
              className="relative pb-3 pt-1 px-1 text-[13px] whitespace-nowrap cursor-pointer transition-colors"
              style={{
                color: active ? "var(--fg)" : "var(--muted)",
                fontWeight: active ? 600 : 500,
              }}
            >
              <span>{label}</span>
              {active && (
                <span
                  className="absolute bottom-0 left-0 right-0 h-[2px]"
                  style={{ backgroundColor: "var(--primary)" }}
                />
              )}
            </button>
          );
        })}
      </div>

      {/* ===================================================================== */}
      {/* TAB 1: OVERVIEW                                                       */}
      {/* ===================================================================== */}
      {tab === "overview" && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
          <div className="lg:col-span-7 space-y-5">
            {/* Chronological IPO Timeline */}
            {ipo.timeline.length > 0 && (
              <div className="p-5 rounded-lg surface-card space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h2 className="font-serif-display text-base font-bold">
                    招股与上市时间轴
                  </h2>
                  <span
                    className="font-mono-num text-xs"
                    style={{ color: "var(--muted)" }}
                  >
                    募资 {ipo.raiseAmountHKD} 亿 · 市值 {ipo.marketCapMinHKD}–
                    {ipo.marketCapMaxHKD} 亿港元
                  </span>
                </div>
                <div className="grid grid-cols-2 sm:grid-cols-5 gap-3">
                  {ipo.timeline.map((step, i) => (
                    <div
                      key={i}
                      className="pt-2.5 border-t-2 space-y-1"
                      style={{
                        borderColor:
                          step.state === "active"
                            ? "var(--primary)"
                            : step.state === "done"
                              ? "var(--success)"
                              : "var(--border)",
                      }}
                    >
                      <div
                        className="text-[11px] font-mono-num"
                        style={{
                          color:
                            step.state === "active"
                              ? "var(--primary)"
                              : "var(--muted)",
                        }}
                      >
                        0{i + 1} · {step.step}
                      </div>
                      <div className="font-mono-num text-xs font-semibold">
                        {step.date}
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* AI 6-Dim Bars */}
            <div className="p-5 rounded-lg surface-card space-y-4">
              <div className="flex items-center justify-between">
                <h2 className="font-serif-display text-base font-bold">
                  AI 六维定量评估拆解
                </h2>
                <button
                  onClick={() => setTab("ai")}
                  className="text-xs font-medium hover:underline cursor-pointer"
                  style={{ color: "var(--link)" }}
                >
                  查看同行对标与权重模拟
                </button>
              </div>
              <div className="space-y-3.5">
                {DIMENSION_META.map((dim) => {
                  const s = ipo.aiDimScores[dim.key] ?? {
                    score: 60,
                    summary: "",
                    metrics: [],
                  };
                  const barColor =
                    s.score >= 78
                      ? "var(--success)"
                      : s.score >= 58
                        ? "var(--warning)"
                        : "var(--error)";
                  return (
                    <div key={dim.key} className="space-y-1.5">
                      <div className="flex items-center justify-between text-xs">
                        <span className="font-semibold">
                          {dim.label}
                          <span
                            className="font-mono-num font-normal ml-1.5"
                            style={{ color: "var(--muted)" }}
                          >
                            权重 {weights[dim.key]}%
                          </span>
                        </span>
                        <span
                          className="font-mono-num font-semibold"
                          style={{ color: barColor }}
                        >
                          {s.score} / 100
                        </span>
                      </div>
                      <div className="h-1.5 rounded-[2px] bar-track overflow-hidden">
                        <div
                          className="h-full rounded-[2px]"
                          style={{
                            width: `${s.score}%`,
                            backgroundColor: barColor,
                          }}
                        />
                      </div>
                      <div className="text-xs" style={{ color: "var(--muted)" }}>
                        {s.summary}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>

            {/* Bull vs Bear Ledger */}
            <div className="rounded-lg surface-card grid grid-cols-1 sm:grid-cols-2 sm:divide-x overflow-hidden">
              <div className="p-5 space-y-2.5">
                <div
                  className="text-xs font-semibold inline-flex items-center gap-1.5"
                  style={{ color: "var(--success)" }}
                >
                  <Check className="w-3.5 h-3.5" />
                  <span>核心看多数据支撑</span>
                </div>
                <ul
                  className="space-y-2 text-xs leading-relaxed"
                  style={{ color: "var(--fg-secondary)" }}
                >
                  {ipo.aiBullPoints.map((p, i) => (
                    <li key={i} className="flex items-start gap-2">
                      <span
                        className="mt-1.5 w-1.5 h-1.5 rounded-full shrink-0"
                        style={{ backgroundColor: "var(--success)" }}
                      />
                      <span>{p}</span>
                    </li>
                  ))}
                </ul>
              </div>
              <div
                className="p-5 space-y-2.5 border-t sm:border-t-0"
                style={{ borderColor: "var(--border)" }}
              >
                <div
                  className="text-xs font-semibold inline-flex items-center gap-1.5"
                  style={{ color: "var(--error)" }}
                >
                  <X className="w-3.5 h-3.5" />
                  <span>核心风险与扣分项</span>
                </div>
                <ul
                  className="space-y-2 text-xs leading-relaxed"
                  style={{ color: "var(--fg-secondary)" }}
                >
                  {ipo.aiBearPoints.map((p, i) => (
                    <li key={i} className="flex items-start gap-2">
                      <span
                        className="mt-1.5 w-1.5 h-1.5 rounded-full shrink-0"
                        style={{ backgroundColor: "var(--error)" }}
                      />
                      <span>{p}</span>
                    </li>
                  ))}
                </ul>
              </div>
            </div>
          </div>

          {/* Right Column: Breakeven Calculator + Featured Real KOL Quotes */}
          <div className="lg:col-span-5 space-y-5">
            <div className="p-5 rounded-lg surface-card space-y-4">
              <div className="flex items-center justify-between">
                <h2 className="font-serif-display text-base font-bold inline-flex items-center gap-2">
                  <Calculator
                    className="w-4 h-4"
                    style={{ color: "var(--primary)" }}
                  />
                  <span>申购成本与打和点测算</span>
                </h2>
                <span
                  className="font-mono-num text-xs"
                  style={{ color: "var(--muted)" }}
                >
                  参考价 HK${ipo.midPrice}
                </span>
              </div>

              <div className="grid grid-cols-2 gap-3.5 text-xs">
                <label className="space-y-1.5">
                  <span style={{ color: "var(--muted)" }} className="block">
                    申购手数{" "}
                    <strong
                      className="font-mono-num"
                      style={{ color: "var(--fg)" }}
                    >
                      {calcLots} 手
                    </strong>
                  </span>
                  <input
                    type="range"
                    min={1}
                    max={100}
                    value={calcLots}
                    onChange={(e) => setCalcLots(Number(e.target.value))}
                    className="w-full"
                  />
                </label>
                <label className="space-y-1.5">
                  <span style={{ color: "var(--muted)" }} className="block">
                    融资杠杆{" "}
                    <strong
                      className="font-mono-num"
                      style={{ color: "var(--fg)" }}
                    >
                      {calcLeverage === 1 ? "现金 1x" : `${calcLeverage}x 孖展`}
                    </strong>
                  </span>
                  <input
                    type="range"
                    min={1}
                    max={20}
                    value={calcLeverage}
                    onChange={(e) => setCalcLeverage(Number(e.target.value))}
                    className="w-full"
                  />
                </label>
                <label className="space-y-1">
                  <span style={{ color: "var(--muted)" }} className="block">
                    年化利率 (%)
                  </span>
                  <input
                    type="number"
                    step="0.1"
                    value={calcRate}
                    onChange={(e) => setCalcRate(Number(e.target.value))}
                    className="w-full px-2.5 py-1.5 rounded border font-mono-num text-xs"
                    style={{
                      borderColor: "var(--border)",
                      backgroundColor: "var(--bg)",
                    }}
                  />
                </label>
                <label className="space-y-1">
                  <span style={{ color: "var(--muted)" }} className="block">
                    计息天数 / 手续费
                  </span>
                  <div className="grid grid-cols-2 gap-1.5">
                    <input
                      type="number"
                      min={0}
                      max={15}
                      value={calcDays}
                      onChange={(e) => setCalcDays(Number(e.target.value))}
                      className="w-full px-2.5 py-1.5 rounded border font-mono-num text-xs"
                      style={{
                        borderColor: "var(--border)",
                        backgroundColor: "var(--bg)",
                      }}
                    />
                    <input
                      type="number"
                      min={0}
                      max={500}
                      value={calcFee}
                      onChange={(e) => setCalcFee(Number(e.target.value))}
                      className="w-full px-2.5 py-1.5 rounded border font-mono-num text-xs"
                      style={{
                        borderColor: "var(--border)",
                        backgroundColor: "var(--bg)",
                      }}
                    />
                  </div>
                </label>
              </div>

              {/* Clean Ledger Output */}
              <div
                className="pt-4 border-t grid grid-cols-2 gap-4 text-xs"
                style={{ borderColor: "var(--border)" }}
              >
                <div>
                  <div style={{ color: "var(--muted)" }}>需占用本金</div>
                  <div className="font-mono-num text-sm font-semibold mt-0.5">
                    HK$ {Math.round(calc.ownCapital).toLocaleString()}
                  </div>
                </div>
                <div>
                  <div style={{ color: "var(--muted)" }}>利息与手续费</div>
                  <div className="font-mono-num text-sm font-semibold mt-0.5">
                    HK$ {Math.round(calc.totalCost).toLocaleString()}
                  </div>
                </div>
                <div
                  className="p-3 rounded border tone-primary"
                >
                  <div className="text-[11px] opacity-85">
                    假设中 {calc.estAllottedLots} 手 · 打和涨幅
                  </div>
                  <div className="font-serif-display text-xl font-bold mt-0.5">
                    +{calc.breakevenPct.toFixed(2)}%
                  </div>
                </div>
                <div
                  className="p-3 rounded border surface-subtle"
                  style={{ borderColor: "var(--border)" }}
                >
                  <div className="text-[11px]" style={{ color: "var(--muted)" }}>
                    首日 +15% / -10% 净盈亏
                  </div>
                  <div className="font-mono-num text-xs font-semibold mt-1.5">
                    <span style={{ color: "var(--success)" }}>
                      +{Math.round(calc.pnlPlus15).toLocaleString()}
                    </span>
                    <span className="mx-1.5" style={{ color: "var(--muted)" }}>
                      /
                    </span>
                    <span style={{ color: "var(--error)" }}>
                      {Math.round(calc.pnlMinus10).toLocaleString()}
                    </span>
                  </div>
                </div>
              </div>
            </div>

            {/* Featured Real KOL Excerpts */}
            <div className="p-5 rounded-lg surface-card space-y-4">
              <div className="flex items-center justify-between">
                <h2 className="font-serif-display text-base font-bold">
                  实名大V观点精选
                </h2>
                <button
                  onClick={() => setTab("public")}
                  className="text-xs font-medium hover:underline cursor-pointer"
                  style={{ color: "var(--link)" }}
                >
                  查看全部 ({ipo.opinions.length})
                </button>
              </div>
              {ipo.opinions.length === 0 ? (
                <div className="text-xs py-4 space-y-2" style={{ color: "var(--muted)" }}>
                  <p>暂未收录大V观点。</p>
                  <button
                    onClick={handleCrawlOpinions}
                    disabled={crawlingOpinions}
                    className="px-3 py-1.5 rounded border text-xs font-medium cursor-pointer"
                    style={{
                      borderColor: "var(--primary)",
                      color: "var(--primary)",
                    }}
                  >
                    {crawlingOpinions ? "抓取中..." : "立即抓取公开大V观点"}
                  </button>
                </div>
              ) : (
                <div className="divide-y" style={{ borderColor: "var(--border)" }}>
                  {ipo.opinions.slice(0, 3).map((op) => {
                    const grp = STANCE_META[op.stance]?.group ?? "neutral";
                    const tone =
                      grp === "bullish"
                        ? "tone-success"
                        : grp === "neutral"
                          ? "tone-warning"
                          : "tone-error";
                    return (
                      <div key={op.id} className="py-3.5 first:pt-0 last:pb-0 space-y-2">
                        <div className="flex items-center justify-between gap-2 text-xs">
                          <div className="font-semibold">
                            {op.kol.name}
                            <span
                              className="font-normal ml-1.5"
                              style={{ color: "var(--muted)" }}
                            >
                              {op.kol.platform}
                            </span>
                          </div>
                          <span
                            className={`px-2 py-0.5 rounded border text-[11px] font-semibold ${tone}`}
                          >
                            {op.stanceLabel}
                          </span>
                        </div>
                        <p
                          className="editorial-quote text-xs leading-relaxed line-clamp-2"
                          style={{ color: "var(--fg-secondary)" }}
                        >
                          {op.quote || op.title}
                        </p>
                        <div className="flex items-center justify-between text-xs">
                          <span style={{ color: "var(--muted)" }}>
                            {op.kol.totalCalls > 0
                              ? `历史胜率 ${op.kol.winRatePct}% (${op.kol.winCalls}/${op.kol.totalCalls})`
                              : "胜率待复盘统计"}
                          </span>
                          <button
                            onClick={() => setActiveOpinion(op)}
                            className="font-medium hover:underline cursor-pointer inline-flex items-center gap-1"
                            style={{ color: "var(--link)" }}
                          >
                            <span>查看原文</span>
                            <ExternalLink className="w-3 h-3" />
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* ===================================================================== */}
      {/* TAB 2: PUBLIC OPINIONS                                                */}
      {/* ===================================================================== */}
      {tab === "public" && (
        <div className="space-y-5">
          {/* Summary & Crawl Action Sheet */}
          <div className="p-5 rounded-lg surface-card grid grid-cols-1 lg:grid-cols-12 gap-5 items-center">
            <div className="lg:col-span-5 space-y-2.5">
              <div className="flex items-center justify-between">
                <span className="font-serif-display text-base font-bold">
                  多方实名情绪分布
                  <span
                    className="font-mono-num text-xs font-normal ml-2"
                    style={{ color: "var(--muted)" }}
                  >
                    ({ipo.publicSummary.total} 篇)
                  </span>
                </span>
                <span
                  className={`text-xs px-2 py-0.5 rounded border font-semibold tone-${ipo.publicSummary.consensusTone}`}
                >
                  {ipo.publicSummary.consensusLabel}
                </span>
              </div>
              <SentimentBar pub={ipo.publicSummary} />
            </div>

            <div
              className="lg:col-span-7 flex flex-wrap items-center justify-between gap-3 lg:border-l lg:pl-5"
              style={{ borderColor: "var(--border)" }}
            >
              <div className="flex flex-wrap items-center gap-1.5">
                <span className="text-xs mr-1" style={{ color: "var(--muted)" }}>
                  热议关键词：
                </span>
                {ipo.publicSummary.hotKeywords.map((kw) => (
                  <span
                    key={kw}
                    className="text-xs px-2 py-0.5 rounded border surface-subtle"
                    style={{
                      borderColor: "var(--border)",
                      color: "var(--fg-secondary)",
                    }}
                  >
                    {kw}
                  </span>
                ))}
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <button
                  onClick={handleCrawlOpinions}
                  disabled={crawlingOpinions}
                  className="px-3.5 py-1.5 rounded border text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer transition-opacity hover:opacity-85 disabled:opacity-50"
                  style={{
                    borderColor: "var(--primary)",
                    backgroundColor: "var(--card)",
                    color: "var(--primary)",
                  }}
                >
                  <RefreshCw
                    className={`w-3.5 h-3.5 ${crawlingOpinions ? "animate-spin" : ""}`}
                  />
                  <span>
                    {crawlingOpinions ? "正在抓取..." : "抓取最新真实大V观点"}
                  </span>
                </button>
                <Link
                  href={`/admin?tab=opinion&ipo=${ipo.slug}`}
                  className="px-3.5 py-1.5 rounded text-xs font-semibold hover:opacity-90"
                  style={{
                    backgroundColor: "var(--primary)",
                    color: "var(--primary-fg)",
                  }}
                >
                  手动粘贴收录
                </Link>
              </div>
            </div>
          </div>

          {/* Filter Rail */}
          <div className="flex flex-wrap items-center justify-between gap-3 text-xs">
            <div
              className="inline-flex rounded border p-0.5"
              style={{
                borderColor: "var(--border)",
                backgroundColor: "var(--card)",
              }}
            >
              {(
                [
                  ["all", "全部立场"],
                  ["bullish", "积极申购"],
                  ["hold", "谨慎观望"],
                  ["bearish", "偏空 / 放弃"],
                ] as const
              ).map(([k, label]) => (
                <button
                  key={k}
                  onClick={() => setStanceFilter(k)}
                  className="px-3 py-1.5 rounded-[3px] cursor-pointer transition-colors"
                  style={
                    stanceFilter === k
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

            <div className="flex flex-wrap items-center gap-2">
              <select
                value={platformFilter}
                onChange={(e) => setPlatformFilter(e.target.value)}
                className="px-2.5 py-1.5 rounded border text-xs"
                style={{
                  borderColor: "var(--border)",
                  backgroundColor: "var(--card)",
                }}
              >
                {platforms.map((p) => (
                  <option key={p} value={p}>
                    {p === "all" ? "全部来源渠道" : p}
                  </option>
                ))}
              </select>
              <select
                value={sortBy}
                onChange={(e) =>
                  setSortBy(e.target.value as "recent" | "winrate")
                }
                className="px-2.5 py-1.5 rounded border text-xs"
                style={{
                  borderColor: "var(--border)",
                  backgroundColor: "var(--card)",
                }}
              >
                <option value="recent">按最新发布排序</option>
                <option value="winrate">按大V胜率优先</option>
              </select>
            </div>
          </div>

          {/* Editorial Opinion Feed */}
          <div className="space-y-3.5">
            {filteredOpinions.length === 0 ? (
              <div
                className="p-10 rounded-lg surface-card text-center text-xs"
                style={{ color: "var(--muted)" }}
              >
                当前筛选条件下暂无对应大V观点。
              </div>
            ) : (
              filteredOpinions.map((op) => {
                const grp = STANCE_META[op.stance]?.group ?? "neutral";
                const tone =
                  grp === "bullish"
                    ? "tone-success"
                    : grp === "neutral"
                      ? "tone-warning"
                      : "tone-error";
                const leftAccent =
                  grp === "bullish"
                    ? "var(--success)"
                    : grp === "neutral"
                      ? "var(--warning)"
                      : "var(--error)";

                return (
                  <article
                    key={op.id}
                    className="p-5 rounded-lg surface-card space-y-3.5"
                    style={{ borderLeft: `3px solid ${leftAccent}` }}
                  >
                    <div className="flex flex-wrap items-start justify-between gap-3">
                      <div className="flex items-center gap-3">
                        <div
                          className="w-9 h-9 rounded border surface-subtle flex items-center justify-center font-serif-display font-bold text-xs shrink-0"
                          style={{
                            borderColor: "var(--border-strong)",
                            color: "var(--primary)",
                          }}
                        >
                          {op.kol.name.slice(0, 2)}
                        </div>
                        <div>
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="font-bold text-sm">
                              {op.kol.name}
                            </span>
                            <span
                              className="text-[11px] px-1.5 py-0.5 rounded border"
                              style={{
                                borderColor: "var(--border)",
                                backgroundColor: "var(--subtle)",
                                color: "var(--fg-secondary)",
                              }}
                            >
                              {op.kol.platform}
                            </span>
                            <span
                              className="text-xs"
                              style={{ color: "var(--muted)" }}
                            >
                              {op.kol.followersText}
                            </span>
                            <span className="text-[11px] px-2 py-0.5 rounded border tone-muted">
                              {op.kol.totalCalls > 0 ? (
                                <>
                                  历史胜率{" "}
                                  <strong
                                    className="font-mono-num"
                                    style={{ color: "var(--success)" }}
                                  >
                                    {op.kol.winRatePct}%
                                  </strong>
                                </>
                              ) : (
                                "胜率待复盘统计"
                              )}
                            </span>
                            {op.isHit !== null && (
                              <span
                                className={`text-[11px] px-2 py-0.5 rounded border font-medium ${
                                  op.isHit ? "tone-success" : "tone-error"
                                }`}
                              >
                                {op.isHit ? "复盘命中" : "复盘误判"}
                              </span>
                            )}
                          </div>
                          <div
                            className="font-mono-num text-[11px] mt-0.5"
                            style={{ color: "var(--muted)" }}
                          >
                            发布于{" "}
                            {new Date(op.publishedAt).toLocaleString("zh-CN", {
                              year: "numeric",
                              month: "2-digit",
                              day: "2-digit",
                              hour: "2-digit",
                              minute: "2-digit",
                            })}
                          </div>
                        </div>
                      </div>
                      <span
                        className={`px-2.5 py-1 rounded border text-xs font-semibold ${tone}`}
                      >
                        {op.stanceLabel}
                      </span>
                    </div>

                    <div className="space-y-2.5">
                      <h3 className="font-serif-display text-[15px] font-bold leading-snug">
                        {op.title}
                      </h3>

                      {op.quote && (
                        <blockquote
                          className="editorial-quote text-[13px] leading-relaxed"
                          style={{ color: "var(--fg)" }}
                        >
                          {op.quote}
                        </blockquote>
                      )}

                      {op.summary.length > 0 && (
                        <ul
                          className="space-y-1.5 text-xs leading-relaxed pt-0.5"
                          style={{ color: "var(--fg-secondary)" }}
                        >
                          {op.summary.map((line, i) => (
                            <li key={i} className="flex items-start gap-2">
                              <span
                                className="mt-1.5 w-1.5 h-1.5 rounded-full shrink-0"
                                style={{ backgroundColor: "var(--border-strong)" }}
                              />
                              <span>{line}</span>
                            </li>
                          ))}
                        </ul>
                      )}
                    </div>

                    <div
                      className="pt-3 border-t flex flex-wrap items-center justify-between gap-2 text-xs"
                      style={{ borderColor: "var(--border)" }}
                    >
                      <span style={{ color: "var(--muted)" }}>
                        归类依据：{op.aiExtractNote}
                      </span>
                      <button
                        onClick={() => setActiveOpinion(op)}
                        className="px-3 py-1.5 rounded border font-semibold cursor-pointer inline-flex items-center gap-1.5 transition-opacity hover:opacity-80"
                        style={{
                          borderColor: "var(--border-strong)",
                          backgroundColor: "var(--subtle)",
                          color: "var(--fg)",
                        }}
                      >
                        <span>查看来源与原文</span>
                        <ExternalLink className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </article>
                );
              })
            )}
          </div>
        </div>
      )}

      {/* ===================================================================== */}
      {/* TAB 3: AI INDEPENDENT QUANT ANALYSIS                                  */}
      {/* ===================================================================== */}
      {tab === "ai" && (
        <div className="space-y-5">
          {/* AI Executive Verdict Band */}
          <div className="p-6 rounded-lg surface-card grid grid-cols-1 lg:grid-cols-12 gap-6 items-center">
            <div className="lg:col-span-4 flex items-center gap-4">
              <ScoreRing score={simulatedScore} size={96} />
              <div className="space-y-1.5">
                <div className="text-xs" style={{ color: "var(--muted)" }}>
                  AI 独立量化综合得分
                </div>
                <div className="font-serif-display text-xl font-bold">
                  {simulatedGrade.grade} 级 · {simulatedGrade.label}
                </div>
                <div
                  className={`text-xs px-2 py-0.5 rounded border inline-block font-semibold tone-${simulatedGrade.tone}`}
                >
                  {ipo.aiVerdict}
                </div>
              </div>
            </div>

            <div
              className="lg:col-span-8 space-y-3 lg:border-l lg:pl-6"
              style={{ borderColor: "var(--border)" }}
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="text-xs font-semibold">
                  独立策略研判（严格隔离大V情绪，仅锚定客观量化指标）
                </div>
                <button
                  onClick={() => handleRecalculate(false)}
                  disabled={recalcLoading}
                  className="text-xs font-medium hover:underline cursor-pointer"
                  style={{ color: "var(--link)" }}
                >
                  {recalcLoading ? "重算中..." : "用 OpenAI 重新润色研判"}
                </button>
              </div>
              <p
                className="text-sm leading-relaxed"
                style={{ color: "var(--fg)" }}
              >
                {ipo.aiStrategyAdvice}
              </p>
              <div
                className="p-3 rounded border text-xs leading-relaxed"
                style={{
                  borderColor: "color-mix(in srgb, var(--warning) 35%, var(--border))",
                  borderLeft: "3px solid var(--warning)",
                  backgroundColor: "color-mix(in srgb, var(--warning) 6%, var(--card))",
                }}
              >
                <strong style={{ color: "var(--warning)" }}>
                  证伪红线与动态修正条件：
                </strong>
                <span style={{ color: "var(--fg-secondary)" }}>
                  {ipo.aiInvalidationRule.replace(/^红线证伪条件[：:]\s*/, "")}
                </span>
              </div>
            </div>
          </div>

          {/* Peer Valuation Table */}
          <div className="p-5 sm:p-6 rounded-lg surface-card space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="font-serif-display text-base font-bold">
                  同行业可比公司估值对标
                </h2>
                <p className="text-xs mt-0.5" style={{ color: "var(--muted)" }}>
                  所有估值评分均锚定港股已上市同赛道核心可比公司实盘倍数
                </p>
              </div>
              <div className="flex items-center gap-2.5">
                <button
                  onClick={() => handleRecalculate(true)}
                  disabled={recalcLoading}
                  className="px-3 py-1.5 rounded border text-xs font-medium inline-flex items-center gap-1.5 cursor-pointer hover:opacity-80"
                  style={{
                    borderColor: "var(--border-strong)",
                    backgroundColor: "var(--subtle)",
                  }}
                >
                  <RefreshCw
                    className={`w-3.5 h-3.5 ${recalcLoading ? "animate-spin" : ""}`}
                  />
                  <span>刷新同业行情</span>
                </button>
                <span
                  className={`text-xs px-2.5 py-1 rounded border font-mono-num font-semibold ${
                    (ipo.aiDimScores.valuation?.score ?? 60) >= 75
                      ? "tone-success"
                      : (ipo.aiDimScores.valuation?.score ?? 60) >= 58
                        ? "tone-warning"
                        : "tone-error"
                  }`}
                >
                  估值维度 {ipo.aiDimScores.valuation?.score ?? 60} / 100
                </span>
              </div>
            </div>

            {ipo.peers.length === 0 ? (
              <div className="text-xs py-4" style={{ color: "var(--muted)" }}>
                暂未录入同行业可比公司表，可点击「同步AAStocks财报」自动拉取港股可比同行。
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-xs text-left border-collapse">
                  <thead>
                    <tr
                      className="border-b"
                      style={{
                        borderColor: "var(--border-strong)",
                        color: "var(--muted)",
                      }}
                    >
                      <th className="py-2.5 px-3 font-medium">标的 / 可比公司</th>
                      <th className="py-2.5 px-3 font-medium">市场</th>
                      <th className="py-2.5 px-3 font-medium text-right">参考市值</th>
                      <th className="py-2.5 px-3 font-medium text-right">核心估值倍数</th>
                      <th className="py-2.5 px-3 font-medium text-right">近期表现 / 成长</th>
                      <th className="py-2.5 px-3 font-medium text-right">市净率 / 利润率</th>
                      <th className="py-2.5 px-3 font-medium text-right">估值定位</th>
                    </tr>
                  </thead>
                  <tbody>
                    {ipo.peers.map((p) => (
                      <tr
                        key={p.id}
                        className="border-b"
                        style={{
                          borderColor: "var(--border)",
                          backgroundColor: p.isTarget
                            ? "color-mix(in srgb, var(--primary) 7%, transparent)"
                            : p.isAnchor
                              ? "var(--subtle)"
                              : undefined,
                          fontWeight: p.isTarget || p.isAnchor ? 600 : 400,
                        }}
                      >
                        <td className="py-3 px-3">
                          <span>{p.name}</span>
                          {p.ticker && (
                            <span
                              className="font-mono-num ml-1.5"
                              style={{ color: "var(--muted)" }}
                            >
                              {p.ticker}
                            </span>
                          )}
                        </td>
                        <td className="py-3 px-3" style={{ color: "var(--muted)" }}>
                          {p.market}
                        </td>
                        <td className="py-3 px-3 text-right font-mono-num">
                          {p.marketCapText}
                        </td>
                        <td className="py-3 px-3 text-right font-mono-num">
                          <span style={{ color: "var(--muted)" }} className="mr-1">
                            {p.metricLabel}
                          </span>
                          <strong>{p.metricDisplay}</strong>
                        </td>
                        <td className="py-3 px-3 text-right font-mono-num">
                          {p.growthText}
                        </td>
                        <td className="py-3 px-3 text-right font-mono-num">
                          {p.grossMarginText}
                        </td>
                        <td className="py-3 px-3 text-right">
                          <span
                            className={`px-2 py-0.5 rounded border text-[11px] ${
                              p.diffText.includes("折价")
                                ? "tone-success"
                                : p.diffText.includes("溢价") && p.isTarget
                                  ? "tone-error"
                                  : "tone-muted"
                            }`}
                          >
                            {p.diffText || (p.isAnchor ? "估值锚点" : "港股同业")}
                          </span>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>

          {/* 6 Quantitative Dimension Breakdown Grid */}
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {DIMENSION_META.map((dim) => {
              const d = ipo.aiDimScores[dim.key] ?? {
                score: 60,
                summary: "",
                metrics: [],
              };
              const barColor =
                d.score >= 78
                  ? "var(--success)"
                  : d.score >= 58
                    ? "var(--warning)"
                    : "var(--error)";
              return (
                <div
                  key={dim.key}
                  className="p-5 rounded-lg surface-card space-y-3"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <div className="font-serif-display text-sm font-bold">
                        {dim.label}
                      </div>
                      <div
                        className="font-mono-num text-[11px] mt-0.5"
                        style={{ color: "var(--muted)" }}
                      >
                        权重 {weights[dim.key]}%
                      </div>
                    </div>
                    <span
                      className="font-serif-display text-xl font-bold leading-none"
                      style={{ color: barColor }}
                    >
                      {d.score}
                    </span>
                  </div>

                  <div className="h-1 rounded-[2px] bar-track overflow-hidden">
                    <div
                      className="h-full rounded-[2px]"
                      style={{ width: `${d.score}%`, backgroundColor: barColor }}
                    />
                  </div>

                  <p className="text-xs font-medium leading-relaxed">
                    {d.summary}
                  </p>

                  <ul
                    className="space-y-1.5 pt-2.5 border-t text-xs"
                    style={{
                      borderColor: "var(--border)",
                      color: "var(--muted)",
                    }}
                  >
                    {d.metrics.map((m, idx) => (
                      <li key={idx} className="leading-relaxed">
                        {m}
                      </li>
                    ))}
                  </ul>
                </div>
              );
            })}
          </div>

          {/* Interactive Strategy Weight Simulator */}
          <div className="p-5 sm:p-6 rounded-lg surface-card space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="font-serif-display text-base font-bold inline-flex items-center gap-2">
                  <SlidersHorizontal
                    className="w-4 h-4"
                    style={{ color: "var(--primary)" }}
                  />
                  <span>个人打新风格权重模拟器</span>
                </h2>
                <p className="text-xs mt-0.5" style={{ color: "var(--muted)" }}>
                  切换投研流派或自定义权重，实时重算综合得分，评分口径完全透明
                </p>
              </div>
              <div
                className="inline-flex rounded border p-0.5 text-xs"
                style={{
                  borderColor: "var(--border)",
                  backgroundColor: "var(--subtle)",
                }}
              >
                {(
                  Object.entries(STRATEGY_PRESETS) as [
                    "balanced" | "value" | "chips",
                    { name: string; weights: WeightMap },
                  ][]
                ).map(([k, p]) => (
                  <button
                    key={k}
                    onClick={() => {
                      setPreset(k);
                      setWeights({ ...p.weights });
                    }}
                    className="px-2.5 py-1 rounded-[3px] cursor-pointer transition-colors"
                    style={
                      preset === k
                        ? {
                            backgroundColor: "var(--primary)",
                            color: "var(--primary-fg)",
                            fontWeight: 600,
                          }
                        : { color: "var(--muted)" }
                    }
                  >
                    {p.name}
                  </button>
                ))}
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4 text-xs">
              {DIMENSION_META.map((dim) => (
                <label
                  key={dim.key}
                  className="pt-3 border-t space-y-2"
                  style={{ borderColor: "var(--border)" }}
                >
                  <div className="flex items-center justify-between">
                    <span className="font-medium">{dim.label}</span>
                    <span className="font-mono-num font-semibold">
                      {weights[dim.key]}%
                      <span
                        className="font-normal ml-1.5"
                        style={{ color: "var(--muted)" }}
                      >
                        ({ipo.aiDimScores[dim.key]?.score ?? 60}分)
                      </span>
                    </span>
                  </div>
                  <input
                    type="range"
                    min={0}
                    max={50}
                    step={5}
                    value={weights[dim.key]}
                    onChange={(e) => {
                      setPreset("custom");
                      setWeights((prev) => ({
                        ...prev,
                        [dim.key as DimensionKey]: Number(e.target.value),
                      }));
                    }}
                    className="w-full"
                  />
                </label>
              ))}
            </div>

            <div
              className="flex flex-wrap items-center justify-between gap-2 pt-3 border-t text-xs"
              style={{ borderColor: "var(--border)" }}
            >
              <span style={{ color: "var(--muted)" }}>
                当前权重合计{" "}
                <strong className="font-mono-num">{totalWeight}%</strong>
                （按比例归一化计算）
              </span>
              <span className="flex items-center gap-2">
                <span style={{ color: "var(--muted)" }}>
                  默认模型 {ipo.aiScore} 分
                </span>
                <span style={{ color: "var(--border-strong)" }}>/</span>
                <strong
                  className="font-serif-display text-base"
                  style={{ color: "var(--primary)" }}
                >
                  模拟得分 {simulatedScore} 分（{simulatedGrade.grade}级 ·{" "}
                  {simulatedGrade.label}）
                </strong>
              </span>
            </div>
          </div>

          {/* Score History Snapshots */}
          {ipo.aiSnapshots.length > 0 && (
            <div className="p-5 rounded-lg surface-card space-y-3">
              <h2 className="font-serif-display text-base font-bold">
                AI 评分动态追踪日志
              </h2>
              <div className="divide-y text-xs" style={{ borderColor: "var(--border)" }}>
                {ipo.aiSnapshots.map((s) => (
                  <div
                    key={s.id}
                    className="py-2.5 flex flex-wrap items-center justify-between gap-2"
                  >
                    <div className="flex items-center gap-3">
                      <span className="font-mono-num font-semibold">
                        {s.score} 分 ({s.grade}级)
                      </span>
                      <span style={{ color: "var(--fg-secondary)" }}>
                        超购 {s.oversubscribed}x · {s.note}
                      </span>
                    </div>
                    <span
                      className="font-mono-num"
                      style={{ color: "var(--muted)" }}
                    >
                      {new Date(s.createdAt).toLocaleString("zh-CN")}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      )}

      {/* ===================================================================== */}
      {/* TAB 4: QUICK READ                                                     */}
      {/* ===================================================================== */}
      {tab === "quickread" && (
        <div className="space-y-5">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
            <div className="lg:col-span-7 p-6 rounded-lg surface-card space-y-5">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div className="space-y-2 flex-1 min-w-0">
                  <div
                    className="text-xs font-semibold"
                    style={{ color: "var(--primary)" }}
                  >
                    招股书主营业务精华摘览
                  </div>
                  <p className="font-serif-display text-base leading-relaxed font-semibold">
                    {ipo.oneLiner}
                  </p>
                  {ipo.businessDetail && (
                    <p
                      className="text-[13px] leading-relaxed"
                      style={{ color: "var(--fg-secondary)" }}
                    >
                      {ipo.businessDetail}
                    </p>
                  )}
                </div>

                <div className="flex items-center gap-2 shrink-0">
                  <button
                    onClick={handleSyncProfile}
                    disabled={syncingProfile}
                    className="px-3 py-1.5 rounded border text-xs font-medium inline-flex items-center gap-1.5 cursor-pointer hover:opacity-80 disabled:opacity-50"
                    style={{
                      borderColor: "var(--border-strong)",
                      backgroundColor: "var(--subtle)",
                    }}
                  >
                    <RefreshCw
                      className={`w-3.5 h-3.5 ${syncingProfile ? "animate-spin" : ""}`}
                    />
                    <span>{syncingProfile ? "同步中..." : "同步AAStocks财报"}</span>
                  </button>
                  {ipo.prospectusUrl && (
                    <a
                      href={ipo.prospectusUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="px-3 py-1.5 rounded border text-xs font-medium inline-flex items-center gap-1 hover:opacity-80"
                      style={{
                        borderColor: "var(--border)",
                        backgroundColor: "var(--card)",
                      }}
                    >
                      <span>AAStocks 招股页</span>
                      <ExternalLink className="w-3 h-3" />
                    </a>
                  )}
                </div>
              </div>

              {ipo.revenueMix.length > 0 && (
                <div
                  className="space-y-2.5 pt-4 border-t"
                  style={{ borderColor: "var(--border)" }}
                >
                  <div className="text-xs font-semibold">主营业务收入结构</div>
                  <div className="h-2.5 w-full rounded-[2px] overflow-hidden flex gap-[2px] bar-track">
                    {ipo.revenueMix.map((item, idx) => (
                      <div
                        key={item.name}
                        style={{
                          width: `${item.pct}%`,
                          backgroundColor: chartColors[idx % chartColors.length],
                        }}
                        title={`${item.name} ${item.pct}%`}
                      />
                    ))}
                  </div>
                  <div className="flex flex-wrap items-center gap-4 text-xs pt-0.5">
                    {ipo.revenueMix.map((item, idx) => (
                      <div key={item.name} className="flex items-center gap-1.5">
                        <span
                          className="w-2 h-2 rounded-[2px] inline-block"
                          style={{
                            backgroundColor:
                              chartColors[idx % chartColors.length],
                          }}
                        />
                        <span>
                          {item.name}{" "}
                          <strong className="font-mono-num">{item.pct}%</strong>
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {ipo.useOfProceeds.length > 0 && (
                <div
                  className="space-y-2.5 pt-4 border-t"
                  style={{ borderColor: "var(--border)" }}
                >
                  <div className="text-xs font-semibold">募资净额用途分布</div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                    {ipo.useOfProceeds.map((u) => (
                      <div key={u.label} className="space-y-1.5">
                        <div className="flex items-center justify-between">
                          <span style={{ color: "var(--fg-secondary)" }}>
                            {u.label}
                          </span>
                          <strong className="font-mono-num">{u.pct}%</strong>
                        </div>
                        <div className="h-1.5 rounded-[2px] bar-track overflow-hidden">
                          <div
                            className="h-full rounded-[2px]"
                            style={{
                              width: `${u.pct}%`,
                              backgroundColor: "var(--primary)",
                            }}
                          />
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>

            {/* Risk Traffic Lights — Crisp Lucide Icons, Zero Emojis */}
            <div className="lg:col-span-5 p-6 rounded-lg surface-card space-y-4">
              <div className="flex items-center justify-between">
                <h2 className="font-serif-display text-base font-bold">
                  财报与发行排雷速查
                </h2>
                <span className="text-xs" style={{ color: "var(--muted)" }}>
                  风控关键项
                </span>
              </div>
              <div className="space-y-3">
                {ipo.redFlags.map((f, idx) => {
                  const accent =
                    f.level === "error"
                      ? "var(--error)"
                      : f.level === "warning"
                        ? "var(--warning)"
                        : "var(--success)";
                  const Icon =
                    f.level === "error"
                      ? AlertOctagon
                      : f.level === "warning"
                        ? AlertTriangle
                        : CheckCircle2;
                  const levelTag =
                    f.level === "error"
                      ? "高危提示"
                      : f.level === "warning"
                        ? "重点关注"
                        : "健康指标";
                  return (
                    <div
                      key={idx}
                      className="p-3.5 rounded border space-y-1"
                      style={{
                        borderColor: "var(--border)",
                        borderLeft: `3px solid ${accent}`,
                        backgroundColor: "var(--subtle)",
                      }}
                    >
                      <div
                        className="text-xs font-semibold flex items-center gap-1.5"
                        style={{ color: accent }}
                      >
                        <Icon className="w-3.5 h-3.5 shrink-0" />
                        <span>
                          {levelTag} · {f.title}
                        </span>
                      </div>
                      <p
                        className="text-xs leading-relaxed"
                        style={{ color: "var(--fg-secondary)" }}
                      >
                        {f.desc}
                      </p>
                    </div>
                  );
                })}
              </div>
            </div>
          </div>

          {/* Financials Chart & Table */}
          <div className="p-6 rounded-lg surface-card grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
            <div className="lg:col-span-7">
              <h2 className="font-serif-display text-base font-bold mb-3">
                核心财报业绩趋势
              </h2>
              <FinancialBarChart
                financials={ipo.financials}
                unit={ipo.financialUnit}
              />
            </div>
            <div className="lg:col-span-5 space-y-3">
              <h2 className="font-serif-display text-base font-bold">
                财务指标明细
                <span
                  className="text-xs font-normal ml-2"
                  style={{ color: "var(--muted)" }}
                >
                  单位：{ipo.financialUnit}
                </span>
              </h2>
              <div className="overflow-x-auto">
                <table className="w-full text-xs text-right border-collapse">
                  <thead>
                    <tr
                      className="border-b"
                      style={{
                        borderColor: "var(--border-strong)",
                        color: "var(--muted)",
                      }}
                    >
                      <th className="py-2.5 px-2 text-left font-medium">报告期</th>
                      <th className="py-2.5 px-2 font-medium">营收</th>
                      <th className="py-2.5 px-2 font-medium">归母/经调净利</th>
                      <th className="py-2.5 px-2 font-medium">营运/毛利率</th>
                      <th className="py-2.5 px-2 font-medium">经营现金流</th>
                    </tr>
                  </thead>
                  <tbody>
                    {ipo.financials.map((f) => (
                      <tr
                        key={f.id}
                        className="border-b"
                        style={{ borderColor: "var(--border)" }}
                      >
                        <td className="py-2.5 px-2 text-left font-mono-num font-semibold">
                          {f.period}
                        </td>
                        <td className="py-2.5 px-2 font-mono-num font-semibold">
                          {f.revenue}
                        </td>
                        <td
                          className="py-2.5 px-2 font-mono-num font-semibold"
                          style={{
                            color:
                              f.netProfit >= 0
                                ? "var(--success)"
                                : "var(--error)",
                          }}
                        >
                          {f.netProfit > 0 ? "+" : ""}
                          {f.netProfit}
                        </td>
                        <td className="py-2.5 px-2 font-mono-num">
                          {f.grossMargin}%
                        </td>
                        <td
                          className="py-2.5 px-2 font-mono-num"
                          style={{
                            color:
                              f.opCashFlow >= 0
                                ? "var(--success)"
                                : "var(--error)",
                          }}
                        >
                          {f.opCashFlow > 0 ? "+" : ""}
                          {f.opCashFlow}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          </div>

          {/* Issuance Ledger & Cornerstones */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
            <div className="lg:col-span-6 p-6 rounded-lg surface-card space-y-3">
              <h2 className="font-serif-display text-base font-bold">
                IPO 发行核心参数
              </h2>
              <dl
                className="divide-y text-xs"
                style={{ borderColor: "var(--border)" }}
              >
                {[
                  [
                    "发行价格区间",
                    ipo.finalPrice
                      ? `定价 HK$ ${ipo.finalPrice}`
                      : `HK$ ${ipo.priceMin} – ${ipo.priceMax}`,
                  ],
                  [
                    "每手股数 / 入场费",
                    `${ipo.lotSize} 股 / HK$ ${Math.round(ipo.entryFee).toLocaleString()}`,
                  ],
                  ["全球发售募资额", `${ipo.raiseAmountHKD} 亿港元`],
                  [
                    "发行总市值区间",
                    `${ipo.marketCapMinHKD} – ${ipo.marketCapMaxHKD} 亿港元`,
                  ],
                  ["公开发售分配机制", ipo.mechanismDesc],
                  ["保荐机构", ipo.sponsors],
                  ["基石认购总占比", `${ipo.cornerstonePct}%`],
                  [
                    "绿鞋 / 老股发售",
                    `${ipo.greenshoeDesc} · 老股 ${ipo.oldSharesPct}%`,
                  ],
                ].map(([k, v]) => (
                  <div
                    key={k}
                    className="py-2.5 flex items-baseline justify-between gap-4"
                  >
                    <dt style={{ color: "var(--muted)" }} className="shrink-0">
                      {k}
                    </dt>
                    <dd className="font-semibold text-right">{v}</dd>
                  </div>
                ))}
              </dl>
            </div>

            <div className="lg:col-span-6 p-6 rounded-lg surface-card space-y-3">
              <div className="flex items-center justify-between">
                <h2 className="font-serif-display text-base font-bold">
                  基石投资者明细（合计 {ipo.cornerstonePct}%）
                </h2>
                <span className="text-xs" style={{ color: "var(--muted)" }}>
                  禁售期内不可减持
                </span>
              </div>
              {ipo.cornerstones.length === 0 ? (
                <div className="text-xs py-6" style={{ color: "var(--muted)" }}>
                  {ipo.cornerstonePct === 0
                    ? "该新股本次全球发售未引入基石投资者。"
                    : "暂无明细基石机构记录，可在数据工作台通过招股书解析补全。"}
                </div>
              ) : (
                <table className="w-full text-xs text-left border-collapse">
                  <thead>
                    <tr
                      className="border-b"
                      style={{
                        borderColor: "var(--border-strong)",
                        color: "var(--muted)",
                      }}
                    >
                      <th className="py-2.5 px-2 font-medium">基石机构</th>
                      <th className="py-2.5 px-2 font-medium text-right">认购额</th>
                      <th className="py-2.5 px-2 font-medium text-right">占比</th>
                      <th className="py-2.5 px-2 font-medium text-right">禁售期</th>
                    </tr>
                  </thead>
                  <tbody>
                    {ipo.cornerstones.map((c) => (
                      <tr
                        key={c.id}
                        className="border-b"
                        style={{ borderColor: "var(--border)" }}
                      >
                        <td className="py-3 px-2 font-medium">{c.name}</td>
                        <td className="py-3 px-2 text-right font-mono-num">
                          {c.amountHKD} 亿HKD
                        </td>
                        <td className="py-3 px-2 text-right font-mono-num font-semibold">
                          {c.pctOfOffer}%
                        </td>
                        <td className="py-3 px-2 text-right font-mono-num">
                          {c.lockupMonths} 个月
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Source Trace Modal */}
      <SourceModal
        opinion={activeOpinion}
        onClose={() => setActiveOpinion(null)}
      />

      {/* Toast */}
      {toastMsg && (
        <div
          className="fixed bottom-5 right-5 z-50 px-4 py-3 rounded-lg surface-card text-xs max-w-md border"
          style={{
            borderColor: "var(--primary)",
            borderLeft: "3px solid var(--primary)",
            boxShadow: "var(--shadow-modal)",
          }}
        >
          {toastMsg}
        </div>
      )}
    </div>
  );
}
