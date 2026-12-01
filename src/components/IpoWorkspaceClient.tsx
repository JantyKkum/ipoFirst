"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import {
  ArrowLeft,
  Bot,
  Calculator,
  ExternalLink,
  FileText,
  MessageSquareQuote,
  RefreshCw,
  SlidersHorizontal,
  Sparkles,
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
import { FinancialBarChart, ScoreRing, SentimentBar } from "./Visuals";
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

  // Live Recalculate / Refresh Peers / Crawl Opinions / Sync Profile state
  const [recalcLoading, setRecalcLoading] = useState(false);
  const [crawlingOpinions, setCrawlingOpinions] = useState(false);
  const [syncingProfile, setSyncingProfile] = useState(false);
  const [toastMsg, setToastMsg] = useState<string | null>(null);

  function showToast(msg: string) {
    setToastMsg(msg);
    setTimeout(() => setToastMsg((prev) => (prev === msg ? null : prev)), 4000);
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
        `已从东方财富财富号与公开财经专栏抓取 ${data.crawledCount ?? 0} 篇（新增 ${data.addedCount ?? 0} 篇，去重跳过 ${data.skippedCount ?? 0} 篇）`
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
      showToast("已同步 AAStocks 真实招股书业务、近3年财报及港股同业估值并重算 AI！");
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
          ? `已从免费行情源刷新 ${refreshedCount} 家同业实时估值；`
          : refreshPeers
            ? "未匹配到可联网刷新的同业代码（保留原值）；"
            : "";
      showToast(
        `${peerNote}AI 6维量化重算完成（${data.usedLlm ? "含 OpenAI 策略润色" : "规则引擎模式"}）`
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
    <div className="space-y-4">
      {/* Quick Switcher Bar */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-1.5">
          <Link
            href="/"
            className="px-2.5 py-1.5 rounded-lg border text-xs inline-flex items-center gap-1 hover:opacity-80"
            style={{
              borderColor: "var(--border)",
              backgroundColor: "var(--card)",
            }}
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            <span>返回雷达</span>
          </Link>
          {allIpos.map((item) => (
            <Link
              key={item.slug}
              href={`/ipo/${item.slug}`}
              className="px-3 py-1.5 rounded-lg border text-xs font-medium transition"
              style={
                item.slug === ipo.slug
                  ? {
                      backgroundColor: "var(--primary)",
                      color: "var(--primary-fg)",
                      borderColor: "var(--primary)",
                    }
                  : {
                      borderColor: "var(--border)",
                      backgroundColor: "var(--card)",
                      color: "var(--muted)",
                    }
              }
            >
              {item.name} <span className="font-mono opacity-75">{item.slug}</span>
            </Link>
          ))}
        </div>

        <button
          onClick={() => handleRecalculate(true)}
          disabled={recalcLoading}
          className="px-3 py-1.5 rounded-lg border text-xs font-medium inline-flex items-center gap-1.5 cursor-pointer hover:opacity-85 disabled:opacity-50"
          style={{
            borderColor: "var(--border)",
            backgroundColor: "var(--card)",
          }}
        >
          <RefreshCw className={`w-3.5 h-3.5 ${recalcLoading ? "animate-spin" : ""}`} />
          <span>{recalcLoading ? "正在刷新同业并重算..." : "刷新同业估值并重算AI"}</span>
        </button>
      </div>

      {/* Executive Decision Header */}
      <section className="rounded-xl surface-card p-5 space-y-4">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="space-y-1.5">
            <div className="flex flex-wrap items-center gap-2">
              <h1 className="text-xl font-bold tracking-tight">{ipo.name}</h1>
              <span
                className="font-mono text-xs px-2 py-0.5 rounded border surface-subtle"
                style={{ borderColor: "var(--border)" }}
              >
                {ipo.code}
              </span>
              <span className="text-xs px-2 py-0.5 rounded border tone-muted">
                {ipo.sector}
              </span>
              <span
                className={`text-xs px-2.5 py-0.5 rounded-full border font-medium ${
                  ipo.status === "open"
                    ? "tone-success"
                    : ipo.firstDayReturnPct != null && ipo.firstDayReturnPct < 0
                      ? "tone-error"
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
            <div
              className="text-xs flex flex-wrap items-center gap-x-4 gap-y-1"
              style={{ color: "var(--muted)" }}
            >
              <span>
                招股价：
                <strong style={{ color: "var(--fg)" }}>
                  {ipo.finalPrice
                    ? `定价 HK$ ${ipo.finalPrice}`
                    : `HK$ ${ipo.priceMin} - ${ipo.priceMax}`}
                </strong>
              </span>
              <span>
                入场费：
                <strong style={{ color: "var(--fg)" }}>
                  HK$ {ipo.entryFee.toLocaleString()}
                </strong>{" "}
                ({ipo.lotSize}股/手)
              </span>
              <span>
                分配机制：
                <strong style={{ color: "var(--fg)" }}>{ipo.mechanismDesc}</strong>
              </span>
              <span>
                保荐人：<strong style={{ color: "var(--fg)" }}>{ipo.sponsors}</strong>
              </span>
            </div>
          </div>

          <div
            className="px-3.5 py-2 rounded-lg border surface-subtle text-right text-xs"
            style={{ borderColor: "var(--border)" }}
          >
            <div style={{ color: "var(--muted)" }}>实时孖展超购</div>
            <div className="text-base font-bold mt-0.5">
              {ipo.oversubscribed}x{" "}
              <span className="text-xs font-normal" style={{ color: "var(--muted)" }}>
                ({ipo.marginAmountHKD} 亿港元)
              </span>
            </div>
          </div>
        </div>

        {/* Dual Core Rating Comparison */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
          {/* Card 1: Public Consensus */}
          <div
            className="p-4 rounded-xl border surface-subtle space-y-3"
            style={{ borderColor: "var(--border)" }}
          >
            <div className="flex items-center justify-between gap-2">
              <div>
                <div className="text-xs font-semibold" style={{ color: "var(--muted)" }}>
                  维度一 · 公开多方大V观点聚合
                </div>
                <div className="text-base font-bold mt-0.5 flex items-center gap-2">
                  <span>{ipo.publicSummary.consensusLabel}</span>
                  <span className="text-xs font-normal" style={{ color: "var(--muted)" }}>
                    共 {ipo.publicSummary.total} 篇实名来源
                  </span>
                </div>
              </div>
              <button
                onClick={() => setTab("public")}
                className="px-2.5 py-1 rounded-lg border text-xs cursor-pointer hover:opacity-80"
                style={{
                  borderColor: "var(--border)",
                  backgroundColor: "var(--card)",
                }}
              >
                查看原文 ({ipo.opinions.length})
              </button>
            </div>
            <SentimentBar pub={ipo.publicSummary} />
          </div>

          {/* Card 2: Independent AI Rating */}
          <div
            className="p-4 rounded-xl border surface-subtle flex items-center justify-between gap-4"
            style={{ borderColor: "var(--border)" }}
          >
            <div className="flex items-center gap-3.5 min-w-0">
              <ScoreRing score={simulatedScore} size={76} />
              <div className="min-w-0 space-y-1">
                <div className="text-xs font-semibold" style={{ color: "var(--muted)" }}>
                  维度二 · AI 独立量化评级（严格隔离舆论）
                </div>
                <div className="text-base font-bold truncate">
                  {ipo.aiVerdict || simulatedGrade.label}
                </div>
                <div className="text-xs" style={{ color: "var(--muted)" }}>
                  {preset !== "balanced"
                    ? `当前自定义权重得分 ${simulatedScore}（默认 ${ipo.aiScore}）`
                    : `6维客观数据加权 · 来源：${ipo.aiModelSource === "quant+llm" ? "量化引擎 + OpenAI" : "6维量化引擎"}`}
                </div>
              </div>
            </div>
            <button
              onClick={() => setTab("ai")}
              className="px-2.5 py-1 rounded-lg border text-xs shrink-0 cursor-pointer hover:opacity-80"
              style={{
                borderColor: "var(--border)",
                backgroundColor: "var(--card)",
              }}
            >
              看评分明细
            </button>
          </div>
        </div>

        {/* Divergence / Resonance Callout */}
        {ipo.signalTitle && (
          <div className={`p-3.5 rounded-xl border space-y-1 ${signalToneClass}`}>
            <div className="text-xs font-bold flex flex-wrap items-center gap-2">
              <span>{ipo.signalBadge}</span>
              <span>— {ipo.signalTitle}</span>
            </div>
            <p className="text-xs leading-relaxed opacity-95">{ipo.signalDetail}</p>
          </div>
        )}
      </section>

      {/* Sub-Tabs Navigation */}
      <div
        className="border-b flex items-center gap-1 overflow-x-auto"
        style={{ borderColor: "var(--border)" }}
      >
        {(
          [
            ["overview", "全景决策与测算", Calculator],
            ["public", `公开观点聚合 (${ipo.publicSummary.total})`, MessageSquareQuote],
            ["ai", `AI 独立研判 (${simulatedScore}分·${simulatedGrade.grade})`, Bot],
            ["quickread", "新股业务与财报速览", FileText],
          ] as const
        ).map(([key, label, Icon]) => {
          const active = tab === key;
          return (
            <button
              key={key}
              onClick={() => setTab(key)}
              className="px-4 py-2.5 text-xs inline-flex items-center gap-1.5 whitespace-nowrap cursor-pointer transition"
              style={
                active
                  ? {
                      color: "var(--primary)",
                      borderBottom: "2px solid var(--primary)",
                      fontWeight: 600,
                    }
                  : { color: "var(--muted)" }
              }
            >
              <Icon className="w-3.5 h-3.5" />
              <span>{label}</span>
            </button>
          );
        })}
      </div>

      {/* TAB 1: OVERVIEW */}
      {tab === "overview" && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
          <div className="lg:col-span-7 space-y-4">
            {/* Timeline */}
            {ipo.timeline.length > 0 && (
              <div className="p-4 rounded-xl surface-card space-y-3">
                <div className="flex items-center justify-between">
                  <h2 className="text-sm font-bold">招股与上市关键节点</h2>
                  <span className="text-xs" style={{ color: "var(--muted)" }}>
                    募资 {ipo.raiseAmountHKD} 亿 · 市值 {ipo.marketCapMinHKD}-
                    {ipo.marketCapMaxHKD} 亿HKD
                  </span>
                </div>
                <div className="grid grid-cols-2 sm:grid-cols-5 gap-2">
                  {ipo.timeline.map((step, i) => (
                    <div
                      key={i}
                      className={`p-2.5 rounded-lg border ${
                        step.state === "active"
                          ? "tone-primary"
                          : step.state === "done"
                            ? "tone-success"
                            : "surface-subtle"
                      }`}
                      style={
                        step.state === "upcoming"
                          ? { borderColor: "var(--border)" }
                          : undefined
                      }
                    >
                      <div className="text-xs opacity-75">
                        0{i + 1} · {step.step}
                      </div>
                      <div className="text-xs font-bold mt-1">{step.date}</div>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* AI 6-Dim Bars */}
            <div className="p-4 rounded-xl surface-card space-y-3">
              <div className="flex items-center justify-between">
                <h2 className="text-sm font-bold">AI 六维定量评估速览</h2>
                <button
                  onClick={() => setTab("ai")}
                  className="text-xs underline cursor-pointer"
                  style={{ color: "var(--link)" }}
                >
                  看同行对标与权重模拟 →
                </button>
              </div>
              <div className="space-y-2.5">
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
                    <div key={dim.key} className="space-y-1">
                      <div className="flex items-center justify-between text-xs">
                        <span className="font-medium">
                          {dim.label}{" "}
                          <span
                            className="font-normal"
                            style={{ color: "var(--muted)" }}
                          >
                            (权重 {weights[dim.key]}%)
                          </span>
                        </span>
                        <span className="font-bold" style={{ color: barColor }}>
                          {s.score} / 100
                        </span>
                      </div>
                      <div className="h-2 rounded-full bar-track overflow-hidden">
                        <div
                          className="h-full rounded-full transition-all"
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

            {/* Bull vs Bear */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
              <div className="p-4 rounded-xl surface-card space-y-2">
                <div
                  className="text-xs font-bold"
                  style={{ color: "var(--success)" }}
                >
                  ✓ 核心看多数据支撑
                </div>
                <ul className="space-y-1.5 text-xs leading-relaxed">
                  {ipo.aiBullPoints.map((p, i) => (
                    <li key={i} className="flex items-start gap-1.5">
                      <span style={{ color: "var(--success)" }}>•</span>
                      <span>{p}</span>
                    </li>
                  ))}
                </ul>
              </div>
              <div className="p-4 rounded-xl surface-card space-y-2">
                <div
                  className="text-xs font-bold"
                  style={{ color: "var(--error)" }}
                >
                  ✕ 核心风险与扣分项
                </div>
                <ul className="space-y-1.5 text-xs leading-relaxed">
                  {ipo.aiBearPoints.map((p, i) => (
                    <li key={i} className="flex items-start gap-1.5">
                      <span style={{ color: "var(--error)" }}>•</span>
                      <span>{p}</span>
                    </li>
                  ))}
                </ul>
              </div>
            </div>
          </div>

          {/* Right 5 Cols: Breakeven Calculator + Featured Opinions */}
          <div className="lg:col-span-5 space-y-4">
            <div className="p-4 rounded-xl surface-card space-y-3.5">
              <div className="flex items-center justify-between">
                <h2 className="text-sm font-bold inline-flex items-center gap-1.5">
                  <Calculator className="w-4 h-4" />
                  <span>打新成本与打和点测算器</span>
                </h2>
                <span className="text-xs px-2 py-0.5 rounded border tone-muted">
                  参考价 HK${ipo.midPrice}
                </span>
              </div>

              <div className="grid grid-cols-2 gap-3 text-xs">
                <label className="space-y-1">
                  <span style={{ color: "var(--muted)" }} className="block">
                    申购手数：<strong style={{ color: "var(--fg)" }}>{calcLots} 手</strong>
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
                <label className="space-y-1">
                  <span style={{ color: "var(--muted)" }} className="block">
                    融资杠杆：
                    <strong style={{ color: "var(--fg)" }}>
                      {calcLeverage === 1 ? "现金(1x)" : `${calcLeverage}倍孖展`}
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
                    融资年化利率 (%)
                  </span>
                  <input
                    type="number"
                    step="0.1"
                    value={calcRate}
                    onChange={(e) => setCalcRate(Number(e.target.value))}
                    className="w-full px-2.5 py-1.5 rounded-lg border text-xs"
                    style={{
                      borderColor: "var(--border)",
                      backgroundColor: "var(--bg)",
                    }}
                  />
                </label>
                <label className="space-y-1">
                  <span style={{ color: "var(--muted)" }} className="block">
                    计息天数 / 手续费(HK$)
                  </span>
                  <div className="grid grid-cols-2 gap-1.5">
                    <input
                      type="number"
                      min={0}
                      max={15}
                      value={calcDays}
                      onChange={(e) => setCalcDays(Number(e.target.value))}
                      className="w-full px-2 py-1.5 rounded-lg border text-xs"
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
                      className="w-full px-2 py-1.5 rounded-lg border text-xs"
                      style={{
                        borderColor: "var(--border)",
                        backgroundColor: "var(--bg)",
                      }}
                    />
                  </div>
                </label>
              </div>

              <div className="grid grid-cols-2 gap-2.5 text-xs">
                <div
                  className="p-2.5 rounded-lg border surface-subtle"
                  style={{ borderColor: "var(--border)" }}
                >
                  <div style={{ color: "var(--muted)" }}>需占用本金</div>
                  <div className="text-sm font-bold mt-0.5">
                    HK$ {Math.round(calc.ownCapital).toLocaleString()}
                  </div>
                </div>
                <div
                  className="p-2.5 rounded-lg border surface-subtle"
                  style={{ borderColor: "var(--border)" }}
                >
                  <div style={{ color: "var(--muted)" }}>利息 + 手续费成本</div>
                  <div className="text-sm font-bold mt-0.5">
                    HK$ {Math.round(calc.totalCost).toLocaleString()}
                  </div>
                </div>
                <div className="p-2.5 rounded-lg border tone-primary">
                  <div className="opacity-85">
                    假设中 {calc.estAllottedLots} 手 · 打和涨幅
                  </div>
                  <div className="text-base font-bold mt-0.5">
                    +{calc.breakevenPct.toFixed(2)}%
                  </div>
                </div>
                <div
                  className="p-2.5 rounded-lg border surface-subtle"
                  style={{ borderColor: "var(--border)" }}
                >
                  <div style={{ color: "var(--muted)" }}>
                    首日 +15% / -10% 净盈亏
                  </div>
                  <div className="text-xs font-bold mt-1">
                    <span style={{ color: "var(--success)" }}>
                      +{Math.round(calc.pnlPlus15).toLocaleString()}
                    </span>
                    <span className="mx-1" style={{ color: "var(--muted)" }}>
                      /
                    </span>
                    <span style={{ color: "var(--error)" }}>
                      {Math.round(calc.pnlMinus10).toLocaleString()}
                    </span>
                  </div>
                </div>
              </div>
            </div>

            {/* Featured Opinions Preview */}
            <div className="p-4 rounded-xl surface-card space-y-3">
              <div className="flex items-center justify-between">
                <h2 className="text-sm font-bold">精选大V观点速览</h2>
                <button
                  onClick={() => setTab("public")}
                  className="text-xs underline cursor-pointer"
                  style={{ color: "var(--link)" }}
                >
                  查看全部 ({ipo.opinions.length}) →
                </button>
              </div>
              {ipo.opinions.length === 0 ? (
                <div className="text-xs py-4" style={{ color: "var(--muted)" }}>
                  暂未收录大V观点。{" "}
                  <Link
                    href={`/admin?tab=opinion&ipo=${ipo.slug}`}
                    className="underline"
                    style={{ color: "var(--link)" }}
                  >
                    前往后台粘贴链接收录
                  </Link>
                </div>
              ) : (
                <div className="space-y-2.5">
                  {ipo.opinions.slice(0, 2).map((op) => {
                    const grp = STANCE_META[op.stance]?.group ?? "neutral";
                    const tone =
                      grp === "bullish"
                        ? "tone-success"
                        : grp === "neutral"
                          ? "tone-warning"
                          : "tone-error";
                    return (
                      <div
                        key={op.id}
                        className="p-3 rounded-lg border surface-subtle space-y-1.5"
                        style={{ borderColor: "var(--border)" }}
                      >
                        <div className="flex items-center justify-between gap-2 text-xs">
                          <span className="font-semibold">
                            {op.kol.name}{" "}
                            <span
                              className="font-normal"
                              style={{ color: "var(--muted)" }}
                            >
                              · {op.kol.platform}
                            </span>
                          </span>
                          <span
                            className={`px-2 py-0.5 rounded-full border font-medium ${tone}`}
                          >
                            {op.stanceLabel}
                          </span>
                        </div>
                        <div
                          className="text-xs leading-relaxed line-clamp-2"
                          style={{ color: "var(--muted)" }}
                        >
                          {op.quote || op.title}
                        </div>
                        <div className="flex items-center justify-between text-xs pt-0.5">
                          <span style={{ color: "var(--muted)" }}>
                            {op.kol.totalCalls > 0
                              ? `历史胜率 ${op.kol.winRatePct}% (${op.kol.winCalls}/${op.kol.totalCalls})`
                              : "历史胜率：待复盘统计"}
                          </span>
                          <button
                            onClick={() => setActiveOpinion(op)}
                            className="underline cursor-pointer"
                            style={{ color: "var(--link)" }}
                          >
                            查看来源原文 ↗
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

      {/* TAB 2: PUBLIC OPINIONS */}
      {tab === "public" && (
        <div className="space-y-4">
          <div className="p-4 rounded-xl surface-card grid grid-cols-1 lg:grid-cols-12 gap-4 items-center">
            <div className="lg:col-span-5 space-y-2">
              <div className="flex items-center justify-between">
                <span className="text-sm font-bold">
                  公开多方大V情绪分布（共 {ipo.publicSummary.total} 篇）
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
              className="lg:col-span-7 flex flex-wrap items-center justify-between gap-2 lg:border-l lg:pl-4"
              style={{ borderColor: "var(--border)" }}
            >
              <div className="flex flex-wrap items-center gap-2">
                <span className="text-xs" style={{ color: "var(--muted)" }}>
                  共识热词：
                </span>
                {ipo.publicSummary.hotKeywords.map((kw) => (
                  <span
                    key={kw}
                    className="text-xs px-2.5 py-1 rounded-full border surface-subtle"
                    style={{ borderColor: "var(--border)" }}
                  >
                    # {kw}
                  </span>
                ))}
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <button
                  onClick={handleCrawlOpinions}
                  disabled={crawlingOpinions}
                  className="px-3 py-1.5 rounded-lg border text-xs font-medium inline-flex items-center gap-1.5 cursor-pointer hover:opacity-85 disabled:opacity-50"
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
                    {crawlingOpinions ? "正在抓取公开观点..." : "抓取最新真实大V观点"}
                  </span>
                </button>
                <Link
                  href={`/admin?tab=opinion&ipo=${ipo.slug}`}
                  className="px-3 py-1.5 rounded-lg text-xs font-medium hover:opacity-90"
                  style={{
                    backgroundColor: "var(--primary)",
                    color: "var(--primary-fg)",
                  }}
                >
                  + 手动粘贴链接收录
                </Link>
              </div>
            </div>
          </div>

          {/* Filters */}
          <div className="p-3.5 rounded-xl surface-card flex flex-wrap items-center justify-between gap-3 text-xs">
            <div className="flex flex-wrap items-center gap-2">
              <span style={{ color: "var(--muted)" }}>按立场：</span>
              {(
                [
                  ["all", "全部观点"],
                  ["bullish", "积极申购"],
                  ["hold", "谨慎观望"],
                  ["bearish", "偏空/放弃"],
                ] as const
              ).map(([k, label]) => (
                <button
                  key={k}
                  onClick={() => setStanceFilter(k)}
                  className="px-2.5 py-1 rounded-lg border cursor-pointer"
                  style={
                    stanceFilter === k
                      ? {
                          backgroundColor: "var(--primary)",
                          color: "var(--primary-fg)",
                          borderColor: "var(--primary)",
                        }
                      : {
                          borderColor: "var(--border)",
                          backgroundColor: "var(--subtle)",
                        }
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
                className="px-2.5 py-1 rounded-lg border text-xs"
                style={{
                  borderColor: "var(--border)",
                  backgroundColor: "var(--bg)",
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
                className="px-2.5 py-1 rounded-lg border text-xs"
                style={{
                  borderColor: "var(--border)",
                  backgroundColor: "var(--bg)",
                }}
              >
                <option value="recent">按最新发布排序</option>
                <option value="winrate">按大V历史胜率优先</option>
              </select>
            </div>
          </div>

          {/* Opinion Feed */}
          <div className="space-y-3">
            {filteredOpinions.length === 0 ? (
              <div
                className="p-8 rounded-xl surface-card text-center text-xs"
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
                return (
                  <article
                    key={op.id}
                    className="p-4 rounded-xl surface-card space-y-3"
                  >
                    <div className="flex flex-wrap items-start justify-between gap-3">
                      <div className="flex items-center gap-3">
                        <div
                          className="w-10 h-10 rounded-full border surface-subtle flex items-center justify-center font-bold text-xs shrink-0"
                          style={{ borderColor: "var(--border)" }}
                        >
                          {op.kol.name.slice(0, 2)}
                        </div>
                        <div>
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="font-bold text-sm">
                              {op.kol.name}
                            </span>
                            <span className="text-xs px-2 py-0.5 rounded border tone-primary">
                              {op.kol.platform}
                            </span>
                            <span
                              className="text-xs"
                              style={{ color: "var(--muted)" }}
                            >
                              {op.kol.followersText}
                            </span>
                            <span className="text-xs px-2 py-0.5 rounded border tone-muted">
                              {op.kol.totalCalls > 0 ? (
                                <>
                                  历史胜率{" "}
                                  <strong style={{ color: "var(--success)" }}>
                                    {op.kol.winRatePct}%
                                  </strong>
                                </>
                              ) : (
                                "胜率待复盘统计"
                              )}
                            </span>
                            {op.isHit !== null && (
                              <span
                                className={`text-xs px-2 py-0.5 rounded border ${
                                  op.isHit ? "tone-success" : "tone-error"
                                }`}
                              >
                                {op.isHit ? "✓ 复盘命中" : "✕ 复盘踏空/误判"}
                              </span>
                            )}
                          </div>
                          <div
                            className="text-xs mt-0.5"
                            style={{ color: "var(--muted)" }}
                          >
                            发布于{" "}
                            {new Date(op.publishedAt).toLocaleString("zh-CN", {
                              month: "2-digit",
                              day: "2-digit",
                              hour: "2-digit",
                              minute: "2-digit",
                            })}
                          </div>
                        </div>
                      </div>
                      <span
                        className={`px-3 py-1 rounded-full border text-xs font-bold ${tone}`}
                      >
                        {op.stanceLabel}
                      </span>
                    </div>

                    <div className="space-y-2">
                      <h3 className="text-sm font-semibold">{op.title}</h3>
                      {op.summary.length > 0 && (
                        <ul className="space-y-1 text-xs leading-relaxed">
                          {op.summary.map((line, i) => (
                            <li key={i} className="flex items-start gap-2">
                              <span
                                className="mt-1.5 w-1.5 h-1.5 rounded-full shrink-0"
                                style={{ backgroundColor: "var(--primary)" }}
                              />
                              <span>{line}</span>
                            </li>
                          ))}
                        </ul>
                      )}
                      {op.quote && (
                        <div
                          className="p-3 rounded-lg border surface-subtle text-xs italic"
                          style={{
                            borderColor: "var(--border)",
                            color: "var(--muted)",
                          }}
                        >
                          {op.quote}
                        </div>
                      )}
                    </div>

                    <div
                      className="pt-2.5 border-t flex flex-wrap items-center justify-between gap-2 text-xs"
                      style={{ borderColor: "var(--border)" }}
                    >
                      <span style={{ color: "var(--muted)" }}>
                        归类依据：{op.aiExtractNote}
                      </span>
                      <button
                        onClick={() => setActiveOpinion(op)}
                        className="px-3 py-1.5 rounded-lg border font-medium cursor-pointer inline-flex items-center gap-1.5 hover:opacity-80"
                        style={{
                          borderColor: "var(--border)",
                          backgroundColor: "var(--bg)",
                        }}
                      >
                        <span>查看信息来源与原文</span>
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

      {/* TAB 3: AI INDEPENDENT QUANT ANALYSIS */}
      {tab === "ai" && (
        <div className="space-y-4">
          <div className="p-5 rounded-xl surface-card grid grid-cols-1 lg:grid-cols-12 gap-5 items-center">
            <div className="lg:col-span-4 flex items-center gap-4">
              <ScoreRing score={simulatedScore} size={96} />
              <div className="space-y-1">
                <div className="text-xs" style={{ color: "var(--muted)" }}>
                  AI 独立量化综合得分
                </div>
                <div className="text-lg font-bold">
                  {simulatedGrade.grade} 级 · {simulatedGrade.label}
                </div>
                <div
                  className={`text-xs px-2 py-0.5 rounded border inline-block font-medium tone-${simulatedGrade.tone}`}
                >
                  {ipo.aiVerdict}
                </div>
              </div>
            </div>
            <div
              className="lg:col-span-8 space-y-2.5 lg:border-l lg:pl-5"
              style={{ borderColor: "var(--border)" }}
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="text-xs font-bold inline-flex items-center gap-1.5">
                  <Sparkles className="w-3.5 h-3.5" />
                  <span>AI 独立策略建议（严格隔离大V情绪，仅锚定客观量化指标）</span>
                </div>
                <button
                  onClick={() => handleRecalculate(false)}
                  disabled={recalcLoading}
                  className="text-xs underline cursor-pointer"
                  style={{ color: "var(--link)" }}
                >
                  {recalcLoading ? "重算中..." : "用 OpenAI 重新润色研判"}
                </button>
              </div>
              <p className="text-sm leading-relaxed">{ipo.aiStrategyAdvice}</p>
              <div className="p-2.5 rounded-lg border tone-warning text-xs">
                <strong>证伪红线与动态修正条件：</strong>
                {ipo.aiInvalidationRule}
              </div>
            </div>
          </div>

          {/* Peer Valuation Table */}
          <div className="p-5 rounded-xl surface-card space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 className="text-sm font-bold">
                  同行业可比公司估值对标（核心定价依据）
                </h2>
                <p className="text-xs mt-0.5" style={{ color: "var(--muted)" }}>
                  拒绝拍脑袋给评级——所有估值结论锚定港/A已上市同赛道核心可比标的
                </p>
              </div>
              <div className="flex items-center gap-2">
                <button
                  onClick={() => handleRecalculate(true)}
                  disabled={recalcLoading}
                  className="px-2.5 py-1 rounded-lg border text-xs inline-flex items-center gap-1 cursor-pointer hover:opacity-80"
                  style={{
                    borderColor: "var(--border)",
                    backgroundColor: "var(--subtle)",
                  }}
                >
                  <RefreshCw
                    className={`w-3 h-3 ${recalcLoading ? "animate-spin" : ""}`}
                  />
                  <span>刷新同业免费行情</span>
                </button>
                <span
                  className={`text-xs px-2.5 py-1 rounded-full border font-semibold ${
                    (ipo.aiDimScores.valuation?.score ?? 60) >= 75
                      ? "tone-success"
                      : (ipo.aiDimScores.valuation?.score ?? 60) >= 58
                        ? "tone-warning"
                        : "tone-error"
                  }`}
                >
                  估值维度：{ipo.aiDimScores.valuation?.score ?? 60} / 100
                </span>
              </div>
            </div>

            {ipo.peers.length === 0 ? (
              <div className="text-xs py-4" style={{ color: "var(--muted)" }}>
                暂未录入同行业可比公司表，可在「数据与AI工作台」补充可比代码后自动拉取估值。
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-xs text-left border-collapse">
                  <thead>
                    <tr
                      className="border-b"
                      style={{
                        borderColor: "var(--border)",
                        color: "var(--muted)",
                      }}
                    >
                      <th className="py-2.5 px-3 font-medium">标的 / 可比公司</th>
                      <th className="py-2.5 px-3 font-medium">市场</th>
                      <th className="py-2.5 px-3 font-medium">参考市值</th>
                      <th className="py-2.5 px-3 font-medium">核心估值指标</th>
                      <th className="py-2.5 px-3 font-medium">成长表现</th>
                      <th className="py-2.5 px-3 font-medium">毛利率</th>
                      <th className="py-2.5 px-3 font-medium">相对同业定位</th>
                    </tr>
                  </thead>
                  <tbody>
                    {ipo.peers.map((p) => (
                      <tr
                        key={p.id}
                        className={`border-b ${
                          p.isTarget ? "tone-primary font-semibold" : ""
                        }`}
                        style={{ borderColor: "var(--border)" }}
                      >
                        <td className="py-2.5 px-3">
                          {p.name}{" "}
                          {p.ticker && (
                            <span className="font-mono opacity-75">
                              ({p.ticker})
                            </span>
                          )}
                        </td>
                        <td className="py-2.5 px-3">{p.market}</td>
                        <td className="py-2.5 px-3">{p.marketCapText}</td>
                        <td className="py-2.5 px-3">
                          {p.metricLabel} <strong>{p.metricDisplay}</strong>
                        </td>
                        <td className="py-2.5 px-3">{p.growthText}</td>
                        <td className="py-2.5 px-3">{p.grossMarginText}</td>
                        <td className="py-2.5 px-3">
                          <span
                            className={`px-2 py-0.5 rounded border ${
                              p.diffText.includes("折价")
                                ? "tone-success"
                                : p.diffText.includes("溢价") && p.isTarget
                                  ? "tone-error"
                                  : "tone-muted"
                            }`}
                          >
                            {p.diffText || (p.isAnchor ? "估值锚点" : "可比标的")}
                          </span>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>

          {/* 6 Quantitative Dimension Cards */}
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3.5">
            {DIMENSION_META.map((dim) => {
              const d = ipo.aiDimScores[dim.key] ?? {
                score: 60,
                summary: "",
                metrics: [],
              };
              const tone =
                d.score >= 78
                  ? "tone-success"
                  : d.score >= 58
                    ? "tone-warning"
                    : "tone-error";
              const barColor =
                d.score >= 78
                  ? "var(--success)"
                  : d.score >= 58
                    ? "var(--warning)"
                    : "var(--error)";
              return (
                <div
                  key={dim.key}
                  className="p-4 rounded-xl surface-card space-y-2.5"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <div className="text-sm font-bold">{dim.label}</div>
                      <div className="text-xs" style={{ color: "var(--muted)" }}>
                        当前权重 {weights[dim.key]}%
                      </div>
                    </div>
                    <span className={`px-2 py-0.5 rounded border text-xs font-bold ${tone}`}>
                      {d.score} 分
                    </span>
                  </div>
                  <div className="h-1.5 rounded-full bar-track overflow-hidden">
                    <div
                      className="h-full rounded-full"
                      style={{ width: `${d.score}%`, backgroundColor: barColor }}
                    />
                  </div>
                  <p className="text-xs font-medium leading-relaxed">
                    {d.summary}
                  </p>
                  <ul
                    className="space-y-1 pt-2 border-t text-xs"
                    style={{
                      borderColor: "var(--border)",
                      color: "var(--muted)",
                    }}
                  >
                    {d.metrics.map((m, idx) => (
                      <li key={idx}>• {m}</li>
                    ))}
                  </ul>
                </div>
              );
            })}
          </div>

          {/* Interactive Strategy Weight Simulator */}
          <div className="p-5 rounded-xl surface-card space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="text-sm font-bold inline-flex items-center gap-1.5">
                  <SlidersHorizontal className="w-4 h-4" />
                  <span>个人打新风格权重模拟器（实时重算 AI 得分）</span>
                </h2>
                <p className="text-xs mt-0.5" style={{ color: "var(--muted)" }}>
                  切换投研流派或拖动权重滑块，验证评分模型完全透明、绝非黑盒。
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-1.5 text-xs">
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
                    className="px-2.5 py-1 rounded-lg border cursor-pointer"
                    style={
                      preset === k
                        ? {
                            backgroundColor: "var(--primary)",
                            color: "var(--primary-fg)",
                            borderColor: "var(--primary)",
                          }
                        : {
                            borderColor: "var(--border)",
                            backgroundColor: "var(--subtle)",
                          }
                    }
                  >
                    {p.name}
                  </button>
                ))}
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3 text-xs">
              {DIMENSION_META.map((dim) => (
                <label
                  key={dim.key}
                  className="p-3 rounded-lg border surface-subtle space-y-1.5"
                  style={{ borderColor: "var(--border)" }}
                >
                  <div className="flex items-center justify-between">
                    <span className="font-medium">{dim.label}</span>
                    <span className="font-mono font-bold">
                      {weights[dim.key]}%{" "}
                      <span
                        className="font-normal"
                        style={{ color: "var(--muted)" }}
                      >
                        (得分 {ipo.aiDimScores[dim.key]?.score ?? 60})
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
              className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t text-xs"
              style={{ borderColor: "var(--border)" }}
            >
              <span style={{ color: "var(--muted)" }}>
                当前权重合计：<strong>{totalWeight}%</strong>（系统按比例归一化计算）
              </span>
              <span>
                默认模型得分 <strong>{ipo.aiScore} 分</strong> → 模拟得分{" "}
                <strong className="text-sm" style={{ color: "var(--primary)" }}>
                  {simulatedScore} 分（{simulatedGrade.grade}级·
                  {simulatedGrade.label}）
                </strong>
              </span>
            </div>
          </div>

          {/* Score History Snapshots */}
          {ipo.aiSnapshots.length > 0 && (
            <div className="p-4 rounded-xl surface-card space-y-2.5">
              <h2 className="text-sm font-bold">AI 评分动态追踪快照</h2>
              <div className="space-y-1.5 text-xs">
                {ipo.aiSnapshots.map((s) => (
                  <div
                    key={s.id}
                    className="flex flex-wrap items-center justify-between gap-2 p-2.5 rounded-lg border surface-subtle"
                    style={{ borderColor: "var(--border)" }}
                  >
                    <div className="flex items-center gap-2">
                      <span className="font-bold">
                        {s.score} 分 ({s.grade}级)
                      </span>
                      <span style={{ color: "var(--muted)" }}>
                        超购 {s.oversubscribed}x · {s.note}
                      </span>
                    </div>
                    <span style={{ color: "var(--muted)" }}>
                      {new Date(s.createdAt).toLocaleString("zh-CN")}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      )}

      {/* TAB 4: QUICK READ */}
      {tab === "quickread" && (
        <div className="space-y-4">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
            <div className="lg:col-span-7 p-5 rounded-xl surface-card space-y-4">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <div
                    className="text-xs font-semibold"
                    style={{ color: "var(--muted)" }}
                  >
                    一句话看懂主营业务（招股书精华摘览）
                  </div>
                  <p className="mt-1.5 text-sm leading-relaxed font-medium">
                    {ipo.oneLiner}
                  </p>
                  {ipo.businessDetail && (
                    <p
                      className="mt-1.5 text-xs leading-relaxed"
                      style={{ color: "var(--muted)" }}
                    >
                      {ipo.businessDetail}
                    </p>
                  )}
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  <button
                    onClick={handleSyncProfile}
                    disabled={syncingProfile}
                    className="px-2.5 py-1.5 rounded-lg border text-xs inline-flex items-center gap-1 cursor-pointer hover:opacity-80 disabled:opacity-50"
                    style={{
                      borderColor: "var(--border)",
                      backgroundColor: "var(--subtle)",
                    }}
                  >
                    <RefreshCw
                      className={`w-3 h-3 ${syncingProfile ? "animate-spin" : ""}`}
                    />
                    <span>{syncingProfile ? "同步中..." : "同步AAStocks财报"}</span>
                  </button>
                  {ipo.prospectusUrl && (
                    <a
                      href={ipo.prospectusUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="px-2.5 py-1.5 rounded-lg border text-xs inline-flex items-center gap-1 hover:opacity-80"
                      style={{
                        borderColor: "var(--border)",
                        backgroundColor: "var(--subtle)",
                      }}
                    >
                      <span>AAStocks 招股页</span>
                      <ExternalLink className="w-3 h-3" />
                    </a>
                  )}
                </div>
              </div>

              {ipo.revenueMix.length > 0 && (
                <div className="space-y-2">
                  <div className="text-xs font-semibold">主营业务收入结构拆分</div>
                  <div className="h-3.5 w-full rounded-full overflow-hidden flex bar-track">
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
                  <div className="flex flex-wrap items-center gap-4 text-xs pt-1">
                    {ipo.revenueMix.map((item, idx) => (
                      <div key={item.name} className="flex items-center gap-1.5">
                        <span
                          className="w-2.5 h-2.5 rounded-sm inline-block"
                          style={{
                            backgroundColor:
                              chartColors[idx % chartColors.length],
                          }}
                        />
                        <span>
                          {item.name} <strong>{item.pct}%</strong>
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {ipo.useOfProceeds.length > 0 && (
                <div
                  className="space-y-2 pt-3 border-t"
                  style={{ borderColor: "var(--border)" }}
                >
                  <div className="text-xs font-semibold">募资净额用途分布</div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs">
                    {ipo.useOfProceeds.map((u) => (
                      <div
                        key={u.label}
                        className="p-2.5 rounded-lg border surface-subtle space-y-1"
                        style={{ borderColor: "var(--border)" }}
                      >
                        <div className="flex items-center justify-between">
                          <span>{u.label}</span>
                          <strong>{u.pct}%</strong>
                        </div>
                        <div className="h-1.5 rounded-full bar-track overflow-hidden">
                          <div
                            className="h-full rounded-full"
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

            {/* Red Flag Traffic Lights */}
            <div className="lg:col-span-5 p-5 rounded-xl surface-card space-y-3">
              <div className="flex items-center justify-between">
                <h2 className="text-sm font-bold">招股书财报排雷红绿灯</h2>
                <span className="text-xs" style={{ color: "var(--muted)" }}>
                  风控关键项速查
                </span>
              </div>
              <div className="space-y-2.5">
                {ipo.redFlags.map((f, idx) => (
                  <div
                    key={idx}
                    className={`p-3 rounded-lg border tone-${f.level} space-y-1`}
                  >
                    <div className="text-xs font-bold">
                      {f.level === "error"
                        ? "🔴 高危提示"
                        : f.level === "warning"
                          ? "🟡 关注项"
                          : "🟢 健康指标"}{" "}
                      · {f.title}
                    </div>
                    <p className="text-xs opacity-90 leading-relaxed">{f.desc}</p>
                  </div>
                ))}
              </div>
            </div>
          </div>

          {/* Financials Chart & Table */}
          <div className="p-5 rounded-xl surface-card grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
            <div className="lg:col-span-7">
              <h2 className="text-sm font-bold mb-3">核心财报业绩趋势速览</h2>
              <FinancialBarChart
                financials={ipo.financials}
                unit={ipo.financialUnit}
              />
            </div>
            <div className="lg:col-span-5 space-y-3">
              <h2 className="text-sm font-bold">
                核心财务指标摘要（{ipo.financialUnit}）
              </h2>
              <div className="overflow-x-auto">
                <table className="w-full text-xs text-right border-collapse">
                  <thead>
                    <tr
                      className="border-b"
                      style={{
                        borderColor: "var(--border)",
                        color: "var(--muted)",
                      }}
                    >
                      <th className="py-2 px-2 text-left">报告期</th>
                      <th className="py-2 px-2">营收</th>
                      <th className="py-2 px-2">归母/经调净利</th>
                      <th className="py-2 px-2">营运/毛利率</th>
                      <th className="py-2 px-2">经营现金流</th>
                    </tr>
                  </thead>
                  <tbody>
                    {ipo.financials.map((f) => (
                      <tr
                        key={f.id}
                        className="border-b"
                        style={{ borderColor: "var(--border)" }}
                      >
                        <td className="py-2 px-2 text-left font-medium">
                          {f.period}
                        </td>
                        <td className="py-2 px-2 font-semibold">{f.revenue}</td>
                        <td
                          className="py-2 px-2 font-semibold"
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
                        <td className="py-2 px-2">{f.grossMargin}%</td>
                        <td
                          className="py-2 px-2"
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

          {/* Issuance Params & Cornerstones */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
            <div className="lg:col-span-6 p-5 rounded-xl surface-card space-y-3">
              <h2 className="text-sm font-bold">IPO 发行核心参数</h2>
              <div className="grid grid-cols-2 gap-2.5 text-xs">
                {[
                  [
                    "发行价格区间",
                    ipo.finalPrice
                      ? `定价 HK$ ${ipo.finalPrice}`
                      : `HK$ ${ipo.priceMin} - ${ipo.priceMax}`,
                  ],
                  [
                    "每手股数 / 入场费",
                    `${ipo.lotSize}股 / HK$ ${ipo.entryFee.toLocaleString()}`,
                  ],
                  ["全球发售募资额", `${ipo.raiseAmountHKD} 亿港元`],
                  [
                    "发行总市值区间",
                    `${ipo.marketCapMinHKD} - ${ipo.marketCapMaxHKD} 亿港元`,
                  ],
                  ["公开发售分配机制", ipo.mechanismDesc],
                  ["联席保荐人", ipo.sponsors],
                  ["基石认购总占比", `${ipo.cornerstonePct}%`],
                  ["绿鞋 / 老股发售", `${ipo.greenshoeDesc} · 老股 ${ipo.oldSharesPct}%`],
                ].map(([k, v]) => (
                  <div
                    key={k}
                    className="p-2.5 rounded-lg border surface-subtle"
                    style={{ borderColor: "var(--border)" }}
                  >
                    <div style={{ color: "var(--muted)" }}>{k}</div>
                    <div className="font-semibold mt-0.5">{v}</div>
                  </div>
                ))}
              </div>
            </div>

            <div className="lg:col-span-6 p-5 rounded-xl surface-card space-y-3">
              <div className="flex items-center justify-between">
                <h2 className="text-sm font-bold">
                  基石投资者明细（合计 {ipo.cornerstonePct}%）
                </h2>
                <span className="text-xs" style={{ color: "var(--muted)" }}>
                  禁售期内不可减持
                </span>
              </div>
              {ipo.cornerstones.length === 0 ? (
                <div className="text-xs py-4" style={{ color: "var(--muted)" }}>
                  暂无明细基石机构记录。
                </div>
              ) : (
                <table className="w-full text-xs text-left border-collapse">
                  <thead>
                    <tr
                      className="border-b"
                      style={{
                        borderColor: "var(--border)",
                        color: "var(--muted)",
                      }}
                    >
                      <th className="py-2 px-2">基石机构</th>
                      <th className="py-2 px-2">认购额</th>
                      <th className="py-2 px-2">占比</th>
                      <th className="py-2 px-2">禁售期</th>
                    </tr>
                  </thead>
                  <tbody>
                    {ipo.cornerstones.map((c) => (
                      <tr
                        key={c.id}
                        className="border-b"
                        style={{ borderColor: "var(--border)" }}
                      >
                        <td className="py-2.5 px-2 font-medium">{c.name}</td>
                        <td className="py-2.5 px-2">{c.amountHKD} 亿HKD</td>
                        <td className="py-2.5 px-2 font-semibold">
                          {c.pctOfOffer}%
                        </td>
                        <td className="py-2.5 px-2">
                          <span className="px-2 py-0.5 rounded border tone-muted">
                            {c.lockupMonths}个月
                          </span>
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
          className="fixed bottom-5 right-5 z-50 px-4 py-2.5 rounded-lg surface-card shadow-xl text-xs max-w-md border"
          style={{ borderColor: "var(--primary)" }}
        >
          {toastMsg}
        </div>
      )}
    </div>
  );
}
