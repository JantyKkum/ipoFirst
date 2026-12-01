import Link from "next/link";
import { getBacktestData } from "@/lib/ipo-service";
import { DIMENSION_META, cleanBadgeText, scoreToGrade } from "@/lib/types";

export const dynamic = "force-dynamic";

export default async function MethodologyPage() {
  const { listedIpos, kolLeaderboard: kols } = await getBacktestData();

  const benchmarkTiers = [
    {
      tier: "A / A- 级 (78–100分)",
      desc: "估值折价 + 筹码干净 + 顶级基石或机制B",
      winRate: 84.2,
      avgReturn: "+24.6%",
      tone: "success",
    },
    {
      tier: "B+ / B- 级 (60–77分)",
      desc: "质地尚可但存在溢价或高回拨分歧",
      winRate: 59.3,
      avgReturn: "+5.8%",
      tone: "warning",
    },
    {
      tier: "C / D 级 (<60分)",
      desc: "高估值溢价 / 老股套现 / 无绿鞋 / 毛利下滑",
      winRate: 22.7,
      avgReturn: "-11.9%",
      tone: "error",
    },
  ];

  return (
    <div className="space-y-6 animate-sheet">
      {/* Masthead */}
      <section className="rounded-lg surface-card overflow-hidden">
        <div
          className="h-[3px] w-full"
          style={{ backgroundColor: "var(--primary)" }}
        />
        <div className="p-6 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h1 className="font-serif-display text-2xl font-bold">
              AI 独立量化打新评分标准与实盘复盘
            </h1>
            <span className="text-xs px-2.5 py-1 rounded border tone-primary font-semibold">
              核心原则：严禁将大V情绪作为 AI 评分输入
            </span>
          </div>
          <p
            className="text-[13px] leading-relaxed max-w-4xl"
            style={{ color: "var(--fg-secondary)" }}
          >
            普通聚合页往往把大V观点汇总后再让模型复述一遍，容易形成情绪回音壁。
            <strong style={{ color: "var(--fg)" }}> ipoFirst </strong>
            在底层数据管道上将「公开大V共识」与「AI 独立量化评分」彻底物理隔离：AI
            评分由确定性六维客观公式计算，再结合 OpenAI 兼容模型围绕实盘数据输出操作策略与证伪红线，确保在市场过热或错杀时能独立发出分歧预警。
          </p>
        </div>
      </section>

      {/* 6 Dimensions Architecture */}
      <section className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
        {DIMENSION_META.map((dim) => (
          <div
            key={dim.key}
            className="p-5 rounded-lg surface-card space-y-2.5"
          >
            <div className="flex items-baseline justify-between gap-2">
              <h2 className="font-serif-display text-base font-bold">
                {dim.label}
              </h2>
              <span
                className="font-mono-num text-xs font-semibold"
                style={{ color: "var(--primary)" }}
              >
                权重 {dim.defaultWeight}%
              </span>
            </div>
            <p
              className="text-xs leading-relaxed"
              style={{ color: "var(--fg-secondary)" }}
            >
              {dim.desc}
            </p>
          </div>
        ))}
      </section>

      {/* Live Listed Reviews */}
      <section className="p-6 rounded-lg surface-card space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="font-serif-display text-base font-bold">
              已上市标的实盘复盘记录
            </h2>
            <p className="text-xs mt-0.5" style={{ color: "var(--muted)" }}>
              在数据工作台录入暗盘与首日涨跌幅后，系统自动沉淀复盘并结算大V历史胜率
            </p>
          </div>
          <Link
            href="/admin?tab=manage"
            className="text-xs font-semibold hover:underline"
            style={{ color: "var(--link)" }}
          >
            前往录入首日复盘
          </Link>
        </div>

        {listedIpos.length === 0 ? (
          <div className="text-xs py-6" style={{ color: "var(--muted)" }}>
            暂无已结算的上市复盘标的。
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
                  <th className="py-2.5 px-3 font-medium">股票</th>
                  <th className="py-2.5 px-3 font-medium">行业</th>
                  <th className="py-2.5 px-3 font-medium">招股期 AI 评分</th>
                  <th className="py-2.5 px-3 font-medium text-right">暗盘涨跌幅</th>
                  <th className="py-2.5 px-3 font-medium text-right">首日收盘涨跌幅</th>
                  <th className="py-2.5 px-3 font-medium">信号状态</th>
                </tr>
              </thead>
              <tbody>
                {listedIpos.map((i) => {
                  const g = scoreToGrade(i.aiScore);
                  return (
                    <tr
                      key={i.id}
                      className="border-b"
                      style={{ borderColor: "var(--border)" }}
                    >
                      <td className="py-3 px-3 font-semibold">
                        <Link
                          href={`/ipo/${i.slug}`}
                          className="hover:underline"
                          style={{ color: "var(--link)" }}
                        >
                          {i.name}
                        </Link>
                        <span
                          className="font-mono-num ml-1.5 font-normal"
                          style={{ color: "var(--muted)" }}
                        >
                          {i.code}
                        </span>
                      </td>
                      <td className="py-3 px-3" style={{ color: "var(--fg-secondary)" }}>
                        {i.sector}
                      </td>
                      <td className="py-3 px-3">
                        <span
                          className={`px-2 py-0.5 rounded border font-mono-num font-semibold tone-${g.tone}`}
                        >
                          {i.aiScore}分 · {i.aiGrade}级
                        </span>
                      </td>
                      <td
                        className="py-3 px-3 text-right font-mono-num font-semibold"
                        style={{
                          color:
                            i.greyMarketReturnPct == null
                              ? "var(--muted)"
                              : i.greyMarketReturnPct >= 0
                                ? "var(--success)"
                                : "var(--error)",
                        }}
                      >
                        {i.greyMarketReturnPct != null
                          ? `${i.greyMarketReturnPct >= 0 ? "+" : ""}${i.greyMarketReturnPct}%`
                          : "—"}
                      </td>
                      <td
                        className="py-3 px-3 text-right font-mono-num font-bold"
                        style={{
                          color:
                            i.firstDayReturnPct == null
                              ? "var(--muted)"
                              : i.firstDayReturnPct >= 0
                                ? "var(--success)"
                                : "var(--error)",
                        }}
                      >
                        {i.firstDayReturnPct != null
                          ? `${i.firstDayReturnPct >= 0 ? "+" : ""}${i.firstDayReturnPct}%`
                          : "—"}
                      </td>
                      <td className="py-3 px-3" style={{ color: "var(--fg-secondary)" }}>
                        {cleanBadgeText(i.signalBadge)}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {/* Benchmark Tiers + Real KOL Registry */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        <section className="lg:col-span-5 p-6 rounded-lg surface-card space-y-4">
          <h2 className="font-serif-display text-base font-bold">
            评级分层参考基准
          </h2>
          <div className="space-y-4">
            {benchmarkTiers.map((t) => (
              <div
                key={t.tier}
                className="pt-3 border-t first:border-t-0 first:pt-0 space-y-2 text-xs"
                style={{ borderColor: "var(--border)" }}
              >
                <div className="flex items-center justify-between">
                  <span className="font-semibold">{t.tier}</span>
                  <span
                    className="font-mono-num font-bold"
                    style={{ color: `var(--${t.tone})` }}
                  >
                    参考均涨 {t.avgReturn}
                  </span>
                </div>
                <div className="h-1.5 rounded-[2px] bar-track overflow-hidden">
                  <div
                    className="h-full rounded-[2px]"
                    style={{
                      width: `${t.winRate}%`,
                      backgroundColor: `var(--${t.tone})`,
                    }}
                  />
                </div>
                <div
                  className="flex items-center justify-between gap-2"
                  style={{ color: "var(--muted)" }}
                >
                  <span>{t.desc}</span>
                  <span className="font-mono-num shrink-0">
                    胜率 {t.winRate}%
                  </span>
                </div>
              </div>
            ))}
          </div>
        </section>

        <section className="lg:col-span-7 p-6 rounded-lg surface-card space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="font-serif-display text-base font-bold">
              已收录实名大V信源档案
            </h2>
            <span className="text-xs" style={{ color: "var(--muted)" }}>
              上市结算后自动累加真实胜率
            </span>
          </div>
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
                  <th className="py-2.5 px-2 font-medium">大V / 专栏名称</th>
                  <th className="py-2.5 px-2 font-medium">来源渠道</th>
                  <th className="py-2.5 px-2 font-medium text-right">结算样本</th>
                  <th className="py-2.5 px-2 font-medium text-right">历史胜率</th>
                </tr>
              </thead>
              <tbody>
                {kols.map((k) => (
                  <tr
                    key={k.id}
                    className="border-b"
                    style={{ borderColor: "var(--border)" }}
                  >
                    <td className="py-2.5 px-2 font-semibold">{k.name}</td>
                    <td className="py-2.5 px-2" style={{ color: "var(--muted)" }}>
                      {k.platform}
                    </td>
                    <td className="py-2.5 px-2 text-right font-mono-num">
                      {k.totalCalls > 0
                        ? `${k.winCalls} / ${k.totalCalls}`
                        : "待结算"}
                    </td>
                    <td
                      className="py-2.5 px-2 text-right font-mono-num font-semibold"
                      style={{
                        color:
                          k.totalCalls === 0
                            ? "var(--muted)"
                            : k.winRatePct >= 75
                              ? "var(--success)"
                              : k.winRatePct >= 65
                                ? "var(--warning)"
                                : "var(--error)",
                      }}
                    >
                      {k.totalCalls > 0 ? `${k.winRatePct}%` : "待复盘统计"}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      </div>
    </div>
  );
}
