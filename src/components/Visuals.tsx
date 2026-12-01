"use client";

import { useState } from "react";
import {
  AlertTriangle,
  CheckCircle2,
  Flame,
  Scale,
  ShieldAlert,
  Sparkles,
} from "lucide-react";
import {
  DIMENSION_META,
  DimScoresRecord,
  PublicConsensusSummary,
  cleanBadgeText,
  scoreToGrade,
} from "@/lib/types";

export { cleanBadgeText };

export function SignalIcon({
  signalType,
  className = "w-3.5 h-3.5 shrink-0",
}: {
  signalType: string;
  className?: string;
}) {
  if (signalType === "divergence_bear") {
    return <AlertTriangle className={className} />;
  }
  if (signalType === "divergence_bull") {
    return <Sparkles className={className} />;
  }
  if (signalType === "resonance_bull") {
    return <Flame className={className} />;
  }
  if (signalType === "resonance_bear") {
    return <ShieldAlert className={className} />;
  }
  if (signalType === "review_verified") {
    return <CheckCircle2 className={className} />;
  }
  return <Scale className={className} />;
}

/**
 * Precision Circular Arc Gauge for Independent AI Quant Score.
 */
export function ScoreRing({
  score,
  size = 84,
}: {
  score: number;
  size?: number;
}) {
  const gradeObj = scoreToGrade(score);
  const r = 38;
  const c = 2 * Math.PI * r;
  const clamped = Math.max(0, Math.min(100, score));
  const offset = c * (1 - clamped / 100);
  const strokeVar =
    gradeObj.tone === "success"
      ? "var(--success)"
      : gradeObj.tone === "warning"
        ? "var(--warning)"
        : gradeObj.tone === "error"
          ? "var(--error)"
          : "var(--primary)";

  return (
    <div
      className="relative inline-flex items-center justify-center shrink-0"
      style={{ width: size, height: size }}
    >
      <svg viewBox="0 0 96 96" className="w-full h-full -rotate-90">
        {/* Subtle inner compass hairline */}
        <circle
          cx="48"
          cy="48"
          r="31"
          fill="none"
          stroke="var(--border)"
          strokeWidth="0.75"
          strokeDasharray="2 3"
          opacity="0.75"
        />
        {/* Track */}
        <circle
          cx="48"
          cy="48"
          r={r}
          fill="none"
          stroke="var(--border)"
          strokeWidth="5.5"
        />
        {/* Value Arc */}
        <circle
          cx="48"
          cy="48"
          r={r}
          fill="none"
          stroke={strokeVar}
          strokeWidth="5.5"
          strokeLinecap="butt"
          strokeDasharray={c.toFixed(1)}
          strokeDashoffset={offset.toFixed(1)}
        />
      </svg>
      <div className="absolute inset-0 flex flex-col items-center justify-center leading-none">
        <span
          className="font-serif-display font-bold tracking-tight"
          style={{
            fontSize: size >= 90 ? "24px" : size >= 76 ? "20px" : "17px",
            color: "var(--fg)",
          }}
        >
          {score}
        </span>
        <span
          className="font-mono-num font-semibold mt-1"
          style={{
            fontSize: size >= 90 ? "11px" : "10px",
            color: strokeVar,
          }}
        >
          {gradeObj.grade} 级
        </span>
      </div>
    </div>
  );
}

/**
 * Signature 6-Dimension Equalizer Micro-Sparkline showing the breakdown of
 * Valuation, Heat, Sponsors, Chips, Fundamentals, and Market Regime at a glance.
 */
export function DimMiniBars({ dimScores }: { dimScores: DimScoresRecord }) {
  const shortNames: Record<string, string> = {
    valuation: "估值",
    heat: "热度",
    sponsors: "保荐",
    chips: "筹码",
    fundamentals: "财报",
    market: "大盘",
  };

  return (
    <div className="grid grid-cols-6 gap-1.5 items-end pt-1">
      {DIMENSION_META.map((dim) => {
        const s = dimScores[dim.key]?.score ?? 60;
        const barColor =
          s >= 78
            ? "var(--success)"
            : s >= 58
              ? "var(--warning)"
              : "var(--error)";
        const barHeight = Math.max(5, Math.round((s / 100) * 24));
        return (
          <div
            key={dim.key}
            className="flex flex-col items-center gap-1"
            title={`${dim.label}：${s} 分`}
          >
            <div className="h-6 w-full flex items-end justify-center">
              <div
                className="w-full max-w-[14px] rounded-[2px]"
                style={{
                  height: `${barHeight}px`,
                  backgroundColor: barColor,
                  opacity: 0.88,
                }}
              />
            </div>
            <span
              className="text-[10px] leading-none"
              style={{ color: "var(--muted)" }}
            >
              {shortNames[dim.key]}
            </span>
          </div>
        );
      })}
    </div>
  );
}

export function SentimentBar({ pub }: { pub: PublicConsensusSummary }) {
  if (pub.total === 0) {
    return (
      <div className="text-xs py-1.5" style={{ color: "var(--muted)" }}>
        暂未收录公开大V观点，可点击抓取或前往数据工作台导入。
      </div>
    );
  }
  return (
    <div className="space-y-2">
      <div className="h-2 w-full rounded-[2px] overflow-hidden flex gap-[2px] bar-track">
        {pub.bullPct > 0 && (
          <div
            style={{
              width: `${pub.bullPct}%`,
              backgroundColor: "var(--success)",
            }}
            title={`积极 ${pub.bullPct}%`}
          />
        )}
        {pub.neutralPct > 0 && (
          <div
            style={{
              width: `${pub.neutralPct}%`,
              backgroundColor: "var(--warning)",
              opacity: 0.72,
            }}
            title={`观望 ${pub.neutralPct}%`}
          />
        )}
        {pub.bearPct > 0 && (
          <div
            style={{
              width: `${pub.bearPct}%`,
              backgroundColor: "var(--error)",
            }}
            title={`消极 ${pub.bearPct}%`}
          />
        )}
      </div>
      <div className="flex items-center justify-between text-[11px] font-mono-num">
        <span className="inline-flex items-center gap-1.5 font-medium" style={{ color: "var(--success)" }}>
          <span
            className="w-1.5 h-1.5 rounded-full"
            style={{ backgroundColor: "var(--success)" }}
          />
          积极 {pub.bullPct}% ({pub.bullish})
        </span>
        <span className="inline-flex items-center gap-1.5" style={{ color: "var(--muted)" }}>
          <span
            className="w-1.5 h-1.5 rounded-full"
            style={{ backgroundColor: "var(--warning)" }}
          />
          观望 {pub.neutralPct}% ({pub.neutral})
        </span>
        <span className="inline-flex items-center gap-1.5" style={{ color: pub.bearish > 0 ? "var(--error)" : "var(--muted)" }}>
          <span
            className="w-1.5 h-1.5 rounded-full"
            style={{ backgroundColor: "var(--error)", opacity: pub.bearish > 0 ? 1 : 0.4 }}
          />
          偏空 {pub.bearPct}% ({pub.bearish})
        </span>
      </div>
    </div>
  );
}

export function FinancialBarChart({
  financials,
  unit,
}: {
  financials: {
    period: string;
    revenue: number;
    netProfit: number;
    grossMargin: number;
    opCashFlow: number;
  }[];
  unit: string;
}) {
  const [metric, setMetric] = useState<"revenue" | "netProfit" | "grossMargin">(
    "revenue"
  );

  if (financials.length === 0) {
    return (
      <div className="p-8 text-center text-xs" style={{ color: "var(--muted)" }}>
        暂无财务周期数据，可点击「同步AAStocks财报」或上传招股书 PDF 补全。
      </div>
    );
  }

  const vals = financials.map((d) =>
    metric === "revenue"
      ? d.revenue
      : metric === "netProfit"
        ? d.netProfit
        : d.grossMargin
  );
  const maxAbs = Math.max(...vals.map((v) => Math.abs(v)), 1);
  const hasNegative = vals.some((v) => v < 0);

  const width = 560;
  const height = 225;
  const padL = 44;
  const padR = 20;
  const padT = 30;
  const padB = 34;
  const plotW = width - padL - padR;
  const plotH = height - padT - padB;
  const zeroY = hasNegative ? padT + plotH * 0.56 : padT + plotH;
  const posH = zeroY - padT;
  const negH = padT + plotH - zeroY;
  const barW = Math.min(48, Math.max(26, plotW / financials.length - 32));
  const step = plotW / financials.length;

  const titleMap = {
    revenue: `营业收入（${unit}）`,
    netProfit: `归母 / 经调整净利润（${unit}）`,
    grossMargin: "营运 / 综合利润率（%）",
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="text-xs font-medium" style={{ color: "var(--muted)" }}>
          {titleMap[metric]}
        </div>
        <div
          className="inline-flex rounded border p-0.5 surface-subtle text-xs"
          style={{ borderColor: "var(--border)" }}
        >
          {(
            [
              ["revenue", "营业收入"],
              ["netProfit", "净利润"],
              ["grossMargin", "利润率"],
            ] as const
          ).map(([k, label]) => (
            <button
              key={k}
              onClick={() => setMetric(k)}
              className="px-2.5 py-1 rounded-[3px] cursor-pointer transition-colors"
              style={
                metric === k
                  ? {
                      backgroundColor: "var(--primary)",
                      color: "var(--primary-fg)",
                      fontWeight: 600,
                    }
                  : { color: "var(--muted)" }
              }
            >
              {label}
            </button>
          ))}
        </div>
      </div>

      <div className="w-full overflow-x-auto">
        <svg viewBox={`0 0 ${width} ${height}`} className="w-full max-w-2xl h-auto">
          {/* Grid hairlines */}
          <line
            x1={padL}
            y1={padT}
            x2={width - padR}
            y2={padT}
            stroke="var(--border)"
            strokeDasharray="2 4"
            strokeWidth="1"
          />
          <line
            x1={padL}
            y1={(padT + zeroY) / 2}
            x2={width - padR}
            y2={(padT + zeroY) / 2}
            stroke="var(--border)"
            strokeDasharray="2 4"
            strokeWidth="1"
            opacity="0.65"
          />
          {/* Zero Axis */}
          <line
            x1={padL}
            y1={zeroY}
            x2={width - padR}
            y2={zeroY}
            stroke="var(--border-strong)"
            strokeWidth="1.25"
          />
          <text
            x={padL - 10}
            y={zeroY}
            textAnchor="end"
            dominantBaseline="middle"
            fontSize="11"
            fontFamily="var(--font-mono)"
            fill="var(--muted)"
          >
            0
          </text>
          {financials.map((d, idx) => {
            const val = vals[idx];
            const cx = padL + step * idx + step / 2;
            const x = cx - barW / 2;
            const isPos = val >= 0;
            const h = isPos
              ? Math.max(4, (val / (maxAbs * 1.15)) * posH)
              : Math.max(4, (Math.abs(val) / (maxAbs * 1.15)) * negH);
            const y = isPos ? zeroY - h : zeroY;
            const fill = isPos
              ? metric === "grossMargin"
                ? "var(--chart-2)"
                : "var(--chart-1)"
              : "var(--error)";
            const labelY = isPos ? y - 8 : y + h + 15;
            const formatted =
              metric === "grossMargin"
                ? `${val}%`
                : `${val > 0 && metric === "netProfit" ? "+" : ""}${val}`;

            return (
              <g key={d.period}>
                <rect
                  x={x}
                  y={y}
                  width={barW}
                  height={h}
                  rx="2"
                  fill={fill}
                  opacity="0.92"
                />
                <text
                  x={cx}
                  y={labelY}
                  textAnchor="middle"
                  fontSize="12"
                  fontWeight="600"
                  fontFamily="var(--font-mono)"
                  fill="var(--fg)"
                >
                  {formatted}
                </text>
                <text
                  x={cx}
                  y={height - 10}
                  textAnchor="middle"
                  fontSize="12"
                  fontFamily="var(--font-mono)"
                  fill="var(--muted)"
                >
                  {d.period}
                </text>
              </g>
            );
          })}
        </svg>
      </div>
    </div>
  );
}
