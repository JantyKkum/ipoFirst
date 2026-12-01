"use client";

import { useState } from "react";
import { PublicConsensusSummary, scoreToGrade } from "@/lib/types";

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
  const offset = c * (1 - Math.max(0, Math.min(100, score)) / 100);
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
        <circle
          cx="48"
          cy="48"
          r={r}
          fill="none"
          stroke="var(--border)"
          strokeWidth="7"
        />
        <circle
          cx="48"
          cy="48"
          r={r}
          fill="none"
          stroke={strokeVar}
          strokeWidth="7"
          strokeLinecap="round"
          strokeDasharray={c.toFixed(1)}
          strokeDashoffset={offset.toFixed(1)}
        />
      </svg>
      <div className="absolute inset-0 flex flex-col items-center justify-center leading-none">
        <span className="text-lg font-bold">{score}</span>
        <span
          className="text-xs font-semibold mt-0.5"
          style={{ color: strokeVar }}
        >
          {gradeObj.grade}级
        </span>
      </div>
    </div>
  );
}

export function SentimentBar({ pub }: { pub: PublicConsensusSummary }) {
  if (pub.total === 0) {
    return (
      <div className="text-xs py-2" style={{ color: "var(--muted)" }}>
        暂未收录公开大V观点，可在管理台粘贴原文链接一键提取入库。
      </div>
    );
  }
  return (
    <div className="space-y-1.5">
      <div className="h-2.5 w-full rounded-full overflow-hidden flex bar-track">
        <div
          style={{ width: `${pub.bullPct}%`, backgroundColor: "var(--success)" }}
          title={`积极 ${pub.bullPct}%`}
        />
        <div
          style={{
            width: `${pub.neutralPct}%`,
            backgroundColor: "var(--warning)",
          }}
          title={`观望 ${pub.neutralPct}%`}
        />
        <div
          style={{ width: `${pub.bearPct}%`, backgroundColor: "var(--error)" }}
          title={`消极 ${pub.bearPct}%`}
        />
      </div>
      <div className="flex items-center justify-between text-xs">
        <span style={{ color: "var(--success)" }} className="font-medium">
          积极 {pub.bullPct}% ({pub.bullish})
        </span>
        <span style={{ color: "var(--warning)" }}>
          观望 {pub.neutralPct}% ({pub.neutral})
        </span>
        <span style={{ color: "var(--error)" }}>
          消极 {pub.bearPct}% ({pub.bearish})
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
      <div className="p-6 text-center text-xs" style={{ color: "var(--muted)" }}>
        暂无财务周期数据，可在数据工作台通过招股书 PDF 解析补全。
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
  const height = 215;
  const padL = 46;
  const padR = 20;
  const padT = 28;
  const padB = 34;
  const plotW = width - padL - padR;
  const plotH = height - padT - padB;
  const zeroY = hasNegative ? padT + plotH * 0.56 : padT + plotH;
  const posH = zeroY - padT;
  const negH = padT + plotH - zeroY;
  const barW = Math.min(54, Math.max(28, plotW / financials.length - 24));
  const step = plotW / financials.length;

  const titleMap = {
    revenue: `营业收入（${unit}）`,
    netProfit: `经调整净利润（${unit}）`,
    grossMargin: "综合毛利率（%）",
  };

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="text-xs font-medium" style={{ color: "var(--muted)" }}>
          {titleMap[metric]}
        </div>
        <div
          className="inline-flex rounded-lg border p-0.5 surface-subtle text-xs"
          style={{ borderColor: "var(--border)" }}
        >
          {(
            [
              ["revenue", "营业收入"],
              ["netProfit", "经调整净利"],
              ["grossMargin", "毛利率"],
            ] as const
          ).map(([k, label]) => (
            <button
              key={k}
              onClick={() => setMetric(k)}
              className="px-2.5 py-1 rounded-md cursor-pointer transition"
              style={
                metric === k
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
      </div>

      <div className="w-full overflow-x-auto">
        <svg viewBox={`0 0 ${width} ${height}`} className="w-full max-w-2xl h-auto">
          <line
            x1={padL}
            y1={zeroY}
            x2={width - padR}
            y2={zeroY}
            stroke="var(--border)"
            strokeWidth="1.5"
          />
          <line
            x1={padL}
            y1={padT}
            x2={width - padR}
            y2={padT}
            stroke="var(--border)"
            strokeDasharray="3 3"
            strokeWidth="1"
            opacity="0.6"
          />
          <text
            x={padL - 8}
            y={zeroY}
            textAnchor="end"
            dominantBaseline="middle"
            fontSize="12"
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
            const labelY = isPos ? y - 7 : y + h + 15;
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
                  rx="5"
                  fill={fill}
                  opacity="0.9"
                />
                <text
                  x={cx}
                  y={labelY}
                  textAnchor="middle"
                  fontSize="12"
                  fontWeight="600"
                  fill="var(--fg)"
                >
                  {formatted}
                </text>
                <text
                  x={cx}
                  y={height - 10}
                  textAnchor="middle"
                  fontSize="12"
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
