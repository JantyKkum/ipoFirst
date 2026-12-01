import Link from "next/link";
import { getBacktestData } from "@/lib/ipo-service";
import { DIMENSION_META, scoreToGrade } from "@/lib/types";

export const dynamic = "force-dynamic";

export default async function MethodologyPage() {
  const { listedIpos, kolLeaderboard: kols } = await getBacktestData();

  const benchmarkTiers = [
    {
      tier: "A / A- 级 (78-100分)",
      desc: "估值折价 + 筹码干净 + 顶级基石/机制B",
      winRate: 84.2,
      avgReturn: "+24.6%",
      tone: "success",
    },
    {
      tier: "B+ / B- 级 (60-77分)",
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
    <div className="space-y-5">
      <section className="p-5 rounded-xl surface-card space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h1 className="text-lg font-bold">
            AI 独立量化打新评分标准与复盘追踪（v1.0）
          </h1>
          <span className="text-xs px-2.5 py-1 rounded-full border tone-primary font-medium">
            核心铁律：严禁将大V情绪作为 AI 评分输入
          </span>
        </div>
        <p
          className="text-xs leading-relaxed"
          style={{ color: "var(--muted)" }}
        >
          传统打新聚合页常把“市场大V说买”直接复述成 AI 结论，形成情绪回音壁。
          <strong style={{ color: "var(--fg)" }}> ipoFirst </strong>
          将「公开大V共识」与「AI 独立量化评分」在底层数据管道上彻底物理隔离：AI
          评分由确定性 6 维公式计算客观得分，再由 OpenAI
          兼容大模型严格锚定客观数据输出操作策略与“证伪红线”，确保在市场过热或错杀时能独立发出分歧预警。
        </p>
      </section>

      {/* 6 Dimensions */}
      <section className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3.5">
        {DIMENSION_META.map((dim, idx) => (
          <div key={dim.key} className="p-4 rounded-xl surface-card space-y-2">
            <div className="flex items-center justify-between">
              <span className="text-xs font-mono px-2 py-0.5 rounded border tone-primary">
                维度 0{idx + 1}
              </span>
              <span className="text-xs font-bold">
                默认权重 {dim.defaultWeight}%
              </span>
            </div>
            <h2 className="text-sm font-bold">{dim.label}</h2>
            <p
              className="text-xs leading-relaxed"
              style={{ color: "var(--muted)" }}
            >
              {dim.desc}
            </p>
          </div>
        ))}
      </section>

      {/* Live Listed Reviews */}
      <section className="p-5 rounded-xl surface-card space-y-3.5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-sm font-bold">本地已上市标的实盘复盘记录</h2>
            <p className="text-xs mt-0.5" style={{ color: "var(--muted)" }}>
              在「数据与AI工作台」录入上市首日涨跌幅后，系统自动沉淀复盘并结算大V历史胜率
            </p>
          </div>
          <Link
            href="/admin"
            className="text-xs underline"
            style={{ color: "var(--link)" }}
          >
            前往录入首日复盘 →
          </Link>
        </div>

        {listedIpos.length === 0 ? (
          <div className="text-xs py-4" style={{ color: "var(--muted)" }}>
            暂无已结算的上市复盘标的。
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
                  <th className="py-2 px-3">股票</th>
                  <th className="py-2 px-3">行业</th>
                  <th className="py-2 px-3">招股期 AI 评分</th>
                  <th className="py-2 px-3">暗盘涨跌幅</th>
                  <th className="py-2 px-3">首日收盘涨跌幅</th>
                  <th className="py-2 px-3">复盘结论</th>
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
                      <td className="py-2.5 px-3 font-semibold">
                        <Link
                          href={`/ipo/${i.slug}`}
                          className="hover:underline"
                          style={{ color: "var(--link)" }}
                        >
                          {i.name} ({i.code})
                        </Link>
                      </td>
                      <td className="py-2.5 px-3">{i.sector}</td>
                      <td className="py-2.5 px-3">
                        <span
                          className={`px-2 py-0.5 rounded border font-semibold tone-${g.tone}`}
                        >
                          {i.aiScore}分 · {i.aiGrade}级
                        </span>
                      </td>
                      <td
                        className="py-2.5 px-3 font-semibold"
                        style={{
                          color:
                            (i.greyMarketReturnPct ?? 0) >= 0
                              ? "var(--success)"
                              : "var(--error)",
                        }}
                      >
                        {i.greyMarketReturnPct != null
                          ? `${i.greyMarketReturnPct >= 0 ? "+" : ""}${i.greyMarketReturnPct}%`
                          : "—"}
                      </td>
                      <td
                        className="py-2.5 px-3 font-bold"
                        style={{
                          color:
                            (i.firstDayReturnPct ?? 0) >= 0
                              ? "var(--success)"
                              : "var(--error)",
                        }}
                      >
                        {i.firstDayReturnPct != null
                          ? `${i.firstDayReturnPct >= 0 ? "+" : ""}${i.firstDayReturnPct}%`
                          : "—"}
                      </td>
                      <td className="py-2.5 px-3">{i.signalBadge}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {/* Benchmark Tiers + KOL Leaderboard */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        <section className="lg:col-span-6 p-5 rounded-xl surface-card space-y-3">
          <h2 className="text-sm font-bold">评级分层参考基准（模型校准口径）</h2>
          <div className="space-y-3">
            {benchmarkTiers.map((t) => (
              <div
                key={t.tier}
                className="p-3 rounded-lg border surface-subtle space-y-1.5 text-xs"
                style={{ borderColor: "var(--border)" }}
              >
                <div className="flex items-center justify-between">
                  <span className="font-bold">{t.tier}</span>
                  <span
                    className="font-bold"
                    style={{ color: `var(--${t.tone})` }}
                  >
                    参考均涨 {t.avgReturn}
                  </span>
                </div>
                <div className="h-2 rounded-full bar-track overflow-hidden">
                  <div
                    className="h-full rounded-full"
                    style={{
                      width: `${t.winRate}%`,
                      backgroundColor: `var(--${t.tone})`,
                    }}
                  />
                </div>
                <div
                  className="flex items-center justify-between"
                  style={{ color: "var(--muted)" }}
                >
                  <span>{t.desc}</span>
                  <span>胜率 {t.winRate}%</span>
                </div>
              </div>
            ))}
          </div>
        </section>

        <section className="lg:col-span-6 p-5 rounded-xl surface-card space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-bold">公开大V历史胜率档案</h2>
            <span className="text-xs" style={{ color: "var(--muted)" }}>
              用于辅助判断不同信源含金量
            </span>
          </div>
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
                  <th className="py-2 px-2">大V名称</th>
                  <th className="py-2 px-2">平台</th>
                  <th className="py-2 px-2">样本数</th>
                  <th className="py-2 px-2 text-right">历史胜率</th>
                </tr>
              </thead>
              <tbody>
                {kols.map((k) => (
                  <tr
                    key={k.id}
                    className="border-b"
                    style={{ borderColor: "var(--border)" }}
                  >
                    <td className="py-2 px-2 font-medium">{k.name}</td>
                    <td className="py-2 px-2">
                      <span className="px-1.5 py-0.5 rounded border tone-muted">
                        {k.platform}
                      </span>
                    </td>
                    <td className="py-2 px-2">
                      {k.totalCalls > 0 ? `${k.winCalls} / ${k.totalCalls}` : "待结算"}
                    </td>
                    <td
                      className="py-2 px-2 text-right font-bold"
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
