export type DimensionKey =
  | "valuation"
  | "heat"
  | "sponsors"
  | "chips"
  | "fundamentals"
  | "market";

export interface DimensionMeta {
  key: DimensionKey;
  label: string;
  defaultWeight: number;
  desc: string;
}

export const DIMENSION_META: DimensionMeta[] = [
  {
    key: "valuation",
    label: "估值与同行对标",
    defaultWeight: 25,
    desc: "对比港/A可比同行PE/PS中位数、发售价区间隐含溢折价与Pre-IPO折让",
  },
  {
    key: "heat",
    label: "资金热度与回拨博弈",
    defaultWeight: 20,
    desc: "实时孖展超购倍数、港交所新规机制A/B回拨比例与散户承接压力",
  },
  {
    key: "sponsors",
    label: "保荐人、基石与绿鞋",
    defaultWeight: 20,
    desc: "保荐人近2年首日胜率、基石认购占比与机构质量、绿鞋护盘配置",
  },
  {
    key: "chips",
    label: "筹码结构与流动性",
    defaultWeight: 15,
    desc: "剔除基石后实际街货规模、老股套现占比、Pre-IPO禁售期覆盖",
  },
  {
    key: "fundamentals",
    label: "基本面与财务成色",
    defaultWeight: 15,
    desc: "近3年营收CAGR、毛利率演变、经调整净利与经营性现金流匹配度",
  },
  {
    key: "market",
    label: "市场水位与情绪周期",
    defaultWeight: 5,
    desc: "近10只港股新股首日胜率、恒生科技近20日趋势与同批资金分流",
  },
];

export type WeightMap = Record<DimensionKey, number>;

export const STRATEGY_PRESETS: Record<
  "balanced" | "value" | "chips",
  { name: string; weights: WeightMap }
> = {
  balanced: {
    name: "默认均衡模型",
    weights: {
      valuation: 25,
      heat: 20,
      sponsors: 20,
      chips: 15,
      fundamentals: 15,
      market: 5,
    },
  },
  value: {
    name: "估值安全边际优先",
    weights: {
      valuation: 40,
      heat: 10,
      sponsors: 15,
      chips: 10,
      fundamentals: 20,
      market: 5,
    },
  },
  chips: {
    name: "筹码与套利博弈派",
    weights: {
      valuation: 15,
      heat: 25,
      sponsors: 25,
      chips: 25,
      fundamentals: 5,
      market: 5,
    },
  },
};

export interface DimScoreDetail {
  score: number;
  summary: string;
  metrics: string[];
}

export type DimScoresRecord = Record<DimensionKey, DimScoreDetail>;

export type StanceKey = "strong_buy" | "buy" | "hold" | "cautious" | "avoid";

export const STANCE_META: Record<
  StanceKey,
  { label: string; group: "bullish" | "neutral" | "bearish"; weight: number }
> = {
  strong_buy: { label: "强烈推荐", group: "bullish", weight: 95 },
  buy: { label: "建议申购", group: "bullish", weight: 78 },
  hold: { label: "谨慎观望", group: "neutral", weight: 52 },
  cautious: { label: "谨慎偏空", group: "bearish", weight: 32 },
  avoid: { label: "建议放弃", group: "bearish", weight: 15 },
};

export interface RevenueMixItem {
  name: string;
  pct: number;
}

export interface UseOfProceedsItem {
  label: string;
  pct: number;
}

export interface RedFlagItem {
  level: "error" | "warning" | "success";
  title: string;
  desc: string;
}

export interface TimelineItem {
  step: string;
  date: string;
  state: "done" | "active" | "upcoming";
}

export interface PublicConsensusSummary {
  total: number;
  bullish: number;
  neutral: number;
  bearish: number;
  bullPct: number;
  neutralPct: number;
  bearPct: number;
  consensusLabel: string;
  consensusTone: "success" | "warning" | "error" | "muted";
  avgScore: number;
  hotKeywords: string[];
}

export interface SerializedOpinion {
  id: string;
  stance: StanceKey;
  stanceLabel: string;
  title: string;
  summary: string[];
  quote: string;
  sourceUrl: string;
  aiExtractNote: string;
  publishedAt: string;
  snapshotAt: string;
  isHit: boolean | null;
  kol: {
    id: string;
    name: string;
    platform: string;
    followersText: string;
    profileUrl: string;
    winRatePct: number;
    totalCalls: number;
    winCalls: number;
  };
}

export interface SerializedIpo {
  id: string;
  code: string;
  slug: string;
  name: string;
  enName: string;
  sector: string;
  status: string;
  statusLabel: string;
  offerStart: string;
  offerEnd: string;
  allotmentDate: string;
  greyMarketDate: string;
  listingDate: string;
  priceMin: number;
  priceMax: number;
  finalPrice: number | null;
  midPrice: number;
  lotSize: number;
  entryFee: number;
  raiseAmountHKD: number;
  marketCapMinHKD: number;
  marketCapMaxHKD: number;
  mechanismType: string;
  mechanismDesc: string;
  marginAmountHKD: number;
  oversubscribed: number;
  clawbackEstPct: number;
  clawbackDesc: string;
  oneLotWinRate: number;
  cornerstonePct: number;
  hasGreenshoe: boolean;
  greenshoeDesc: string;
  oldSharesPct: number;
  sponsors: string;
  sponsorWinRate: number;
  preIpoDiscountPct: number | null;
  preIpoLockupMonths: number;
  recentMarketWinRate: number;
  hsiTech20dPct: number;
  concurrentIpos: number;
  prospectusUrl: string;
  oneLiner: string;
  businessDetail: string;
  revenueMix: RevenueMixItem[];
  useOfProceeds: UseOfProceedsItem[];
  redFlags: RedFlagItem[];
  timeline: TimelineItem[];
  financialUnit: string;
  greyMarketReturnPct: number | null;
  firstDayReturnPct: number | null;
  aiScore: number;
  aiGrade: string;
  aiVerdict: string;
  aiStrategyAdvice: string;
  aiInvalidationRule: string;
  aiBullPoints: string[];
  aiBearPoints: string[];
  aiDimScores: DimScoresRecord;
  aiModelSource: string;
  aiUpdatedAt: string;
  signalType: string;
  signalBadge: string;
  signalTitle: string;
  signalDetail: string;
  publicSummary: PublicConsensusSummary;
  financials: {
    id: string;
    period: string;
    revenue: number;
    netProfit: number;
    grossMargin: number;
    opCashFlow: number;
  }[];
  peers: {
    id: string;
    name: string;
    ticker: string;
    market: string;
    marketCapText: string;
    metricLabel: string;
    metricValue: number | null;
    metricDisplay: string;
    growthText: string;
    grossMarginText: string;
    diffText: string;
    isTarget: boolean;
    isAnchor: boolean;
  }[];
  cornerstones: {
    id: string;
    name: string;
    amountHKD: number;
    pctOfOffer: number;
    lockupMonths: number;
    tier: string;
  }[];
  opinions: SerializedOpinion[];
  aiSnapshots: {
    id: string;
    score: number;
    grade: string;
    oversubscribed: number;
    note: string;
    createdAt: string;
  }[];
}

export function scoreToGrade(score: number): {
  grade: string;
  label: string;
  tone: "success" | "primary" | "warning" | "error";
} {
  if (score >= 85) return { grade: "A", label: "积极申购", tone: "success" };
  if (score >= 78) return { grade: "A-", label: "推荐申购", tone: "success" };
  if (score >= 70) return { grade: "B+", label: "适度申购", tone: "primary" };
  if (score >= 60) return { grade: "B-", label: "谨慎小仓", tone: "warning" };
  if (score >= 50) return { grade: "C", label: "中性观望", tone: "warning" };
  return { grade: "D", label: "建议放弃", tone: "error" };
}

export function computeWeightedAiScore(
  dimScores: DimScoresRecord,
  weights: WeightMap = STRATEGY_PRESETS.balanced.weights
): number {
  let totalW = 0;
  let sum = 0;
  for (const dim of DIMENSION_META) {
    const w = Number(weights[dim.key] ?? 0);
    const s = Number(dimScores[dim.key]?.score ?? 50);
    totalW += w;
    sum += s * w;
  }
  return totalW > 0 ? Math.round(sum / totalW) : 50;
}

export function safeJsonParse<T>(raw: string | null | undefined, fallback: T): T {
  if (!raw) return fallback;
  try {
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

export function computePublicSummary(
  opinions: { stance: string; title: string; summaryJson?: string }[]
): PublicConsensusSummary {
  const total = opinions.length;
  if (total === 0) {
    return {
      total: 0,
      bullish: 0,
      neutral: 0,
      bearish: 0,
      bullPct: 0,
      neutralPct: 0,
      bearPct: 0,
      consensusLabel: "暂无观点",
      consensusTone: "muted",
      avgScore: 50,
      hotKeywords: ["待收录大V观点"],
    };
  }

  let bullish = 0;
  let neutral = 0;
  let bearish = 0;
  let weightSum = 0;

  for (const op of opinions) {
    const meta = STANCE_META[op.stance as StanceKey] ?? STANCE_META.hold;
    weightSum += meta.weight;
    if (meta.group === "bullish") bullish++;
    else if (meta.group === "neutral") neutral++;
    else bearish++;
  }

  const bullPct = Math.round((bullish / total) * 100);
  const neutralPct = Math.round((neutral / total) * 100);
  const bearPct = Math.max(0, 100 - bullPct - neutralPct);
  const avgScore = Math.round(weightSum / total);

  let consensusLabel = "观望分歧";
  let consensusTone: "success" | "warning" | "error" | "muted" = "warning";
  if (avgScore >= 80 && bullPct >= 70) {
    consensusLabel = "强烈建议申购";
    consensusTone = "success";
  } else if (avgScore >= 66 && bullPct >= 55) {
    consensusLabel = "建议申购";
    consensusTone = "success";
  } else if (avgScore <= 38 || bearPct >= 55) {
    consensusLabel = "偏空建议放弃";
    consensusTone = "error";
  } else if (avgScore >= 56) {
    consensusLabel = "中性略乐观";
    consensusTone = "warning";
  }

  // Extract simple topical tags from titles/summaries
  const corpus = opinions
    .map((o) => `${o.title} ${o.summaryJson ?? ""}`)
    .join(" ");
  const candidates = [
    "折价估值",
    "估值偏贵",
    "基石豪华",
    "机制B无回拨",
    "回拨抛压",
    "孖展火热",
    "老股套现",
    "无绿鞋",
    "绿鞋护盘",
    "18A创新药",
    "AI算力",
    "消费现金牛",
    "现金一手",
    "高成长",
  ];
  const matched = candidates.filter((kw) => {
    const token = kw.slice(0, 2);
    return corpus.includes(kw) || corpus.includes(token);
  });

  return {
    total,
    bullish,
    neutral,
    bearish,
    bullPct,
    neutralPct,
    bearPct,
    consensusLabel,
    consensusTone,
    avgScore,
    hotKeywords: matched.length > 0 ? matched.slice(0, 4) : ["多空博弈", "关注定价与孖展"],
  };
}

/**
 * Strip legacy emoji prefixes from persisted signal badges (safe for both Server & Client components).
 */
export function cleanBadgeText(text: string): string {
  return text
    .replace(/^[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}\uFE0F\s]+/u, "")
    .trim();
}
