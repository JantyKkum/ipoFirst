import {
  DimScoresRecord,
  PublicConsensusSummary,
  STRATEGY_PRESETS,
  computeWeightedAiScore,
  scoreToGrade,
} from "./types";

export interface QuantInput {
  name: string;
  sector: string;
  status: string;
  priceMin: number;
  priceMax: number;
  finalPrice?: number | null;
  raiseAmountHKD: number;
  marketCapMinHKD: number;
  marketCapMaxHKD: number;
  mechanismType: string; // "A" | "B" | "legacy"
  marginAmountHKD: number;
  oversubscribed: number;
  clawbackEstPct: number;
  oneLotWinRate: number;
  cornerstonePct: number;
  hasGreenshoe: boolean;
  oldSharesPct: number;
  sponsors: string;
  sponsorWinRate: number;
  preIpoDiscountPct?: number | null;
  preIpoLockupMonths: number;
  recentMarketWinRate: number;
  hsiTech20dPct: number;
  concurrentIpos: number;
  firstDayReturnPct?: number | null;
  financials: {
    period: string;
    revenue: number;
    netProfit: number;
    grossMargin: number;
    opCashFlow: number;
  }[];
  peers: {
    name: string;
    metricLabel: string;
    metricValue: number | null;
    metricDisplay: string;
    isTarget: boolean;
    isAnchor: boolean;
  }[];
  cornerstones: {
    name: string;
    tier: string;
    pctOfOffer: number;
  }[];
}

export interface QuantResult {
  score: number;
  grade: string;
  verdict: string;
  dimScores: DimScoresRecord;
  bullPoints: string[];
  bearPoints: string[];
  strategyAdvice: string;
  invalidationRule: string;
  valuationDiffPct: number | null;
}

function clamp(val: number, min = 15, max = 98): number {
  return Math.max(min, Math.min(max, Math.round(val)));
}

/**
 * Deterministic 6-Dimension HKEX IPO Quantitative Scoring Engine.
 * IMPORTANT: Strictly isolated from KOL / public opinions so AI ratings remain
 * mathematically independent and can detect crowd euphoria or contrarian gems.
 */
export function runIndependentQuantModel(input: QuantInput): QuantResult {
  const bullPoints: string[] = [];
  const bearPoints: string[] = [];

  // ---------------------------------------------------------------------------
  // 1. Valuation vs Peers (Weight 25%)
  // ---------------------------------------------------------------------------
  const targetPeer = input.peers.find((p) => p.isTarget && p.metricValue != null);
  const anchorPeer = input.peers.find((p) => p.isAnchor && p.metricValue != null);
  const compPeers = input.peers.filter((p) => !p.isTarget && !p.isAnchor && p.metricValue != null);

  let anchorVal: number | null = anchorPeer?.metricValue ?? null;
  if (anchorVal == null && compPeers.length > 0) {
    const sorted = compPeers.map((p) => p.metricValue as number).sort((a, b) => a - b);
    anchorVal = sorted[Math.floor(sorted.length / 2)];
  }

  let valuationDiffPct: number | null = null;
  let valScore = 65;
  const valMetrics: string[] = [];

  if (targetPeer?.metricValue != null && anchorVal != null && anchorVal > 0) {
    valuationDiffPct = ((targetPeer.metricValue - anchorVal) / anchorVal) * 100;
    // -30% discount => ~90, 0% => ~70, +45% premium => ~40
    valScore = clamp(70 - valuationDiffPct * 0.65);
    valMetrics.push(`本股发行 ${targetPeer.metricLabel}：${targetPeer.metricDisplay}`);
    valMetrics.push(`可比行业中位锚点：${anchorVal.toFixed(1)}x`);
    valMetrics.push(
      `相对行业折溢价：${valuationDiffPct >= 0 ? "+" : ""}${valuationDiffPct.toFixed(1)}%（${
        valuationDiffPct <= -15 ? "显著折价" : valuationDiffPct >= 20 ? "明显溢价" : "估值居中"
      }）`
    );
  } else {
    valMetrics.push(`发行市值区间：${input.marketCapMinHKD} - ${input.marketCapMaxHKD} 亿港元`);
    valMetrics.push("待补充完整可比公司倍数，当前按中性基准计分");
  }

  if (input.preIpoDiscountPct != null) {
    valMetrics.push(
      `较末轮Pre-IPO折让：${input.preIpoDiscountPct > 0 ? "+" : ""}${input.preIpoDiscountPct.toFixed(1)}%`
    );
    if (input.preIpoDiscountPct < -15) valScore = clamp(valScore + 5);
    if (input.preIpoDiscountPct > 30) valScore = clamp(valScore - 6);
  }

  const valSummary =
    valuationDiffPct != null
      ? valuationDiffPct <= -15
        ? `发行估值较可比同行中位数折价 ${valuationDiffPct.toFixed(1)}%，安全边际突出`
        : valuationDiffPct >= 20
          ? `发行估值较可比同行中位数溢价 +${valuationDiffPct.toFixed(1)}%，透支未来成长`
          : `发行估值与同业中位数基本持平（${valuationDiffPct >= 0 ? "+" : ""}${valuationDiffPct.toFixed(1)}%）`
      : "缺乏完整同业对标数据，估值暂按中性评估";

  if (valuationDiffPct != null && valuationDiffPct <= -15) {
    bullPoints.push(
      `对比港/A同赛道可比中位数，发行估值折价 ${Math.abs(valuationDiffPct).toFixed(1)}%，具备清晰估值安全垫。`
    );
  } else if (valuationDiffPct != null && valuationDiffPct >= 20) {
    bearPoints.push(
      `发行估值较可比同业中位数溢价 +${valuationDiffPct.toFixed(1)}%，二级市场接盘性价比偏低。`
    );
  }

  // ---------------------------------------------------------------------------
  // 2. Capital Heat & HKEX 2025 Mechanism A/B Clawback (Weight 20%)
  // ---------------------------------------------------------------------------
  let heatScore = 65;
  const retailSupplyHKD = (input.raiseAmountHKD * input.clawbackEstPct) / 100;
  if (input.mechanismType === "B") {
    // Mechanism B: fixed 10%-60% public allocation, no forced clawback
    if (input.clawbackEstPct <= 12 && input.oversubscribed >= 5) {
      heatScore = clamp(80 + Math.min(10, Math.log10(input.oversubscribed + 1) * 5));
      bullPoints.push(
        `采用港交所新规机制B（固定公开 ${input.clawbackEstPct}% 无强制回拨），散户盘仅约 ${retailSupplyHKD.toFixed(2)} 亿港元，彻底规避高回拨踩踏。`
      );
    } else if (input.oversubscribed < 2) {
      heatScore = 52;
    } else {
      heatScore = 72;
    }
  } else {
    // Mechanism A (max 35% clawback) or Legacy (max 50%)
    if (input.oversubscribed >= 15 && input.oversubscribed <= 55 && input.clawbackEstPct <= 30) {
      // Goldilocks zone: warm demand without heavy retail overhang
      heatScore = 84;
    } else if (input.oversubscribed > 100 && input.clawbackEstPct >= 35) {
      // Overheated + max clawback => heavier retail dumping risk if raise is large
      heatScore = retailSupplyHKD > 8 ? 60 : 72;
      if (retailSupplyHKD > 8) {
        bearPoints.push(
          `公开发售超购达 ${input.oversubscribed} 倍并触发 ${input.clawbackEstPct}% 上限回拨，散户最终获配规模约 ${retailSupplyHKD.toFixed(1)} 亿港元，暗盘获利盘抛压显著。`
        );
      }
    } else if (input.oversubscribed < 3) {
      heatScore = 46;
      bearPoints.push(`实时孖展超购仅 ${input.oversubscribed} 倍，公开市场资金关注度偏弱。`);
    } else {
      heatScore = 66;
    }
  }

  const heatMetrics = [
    `实时孖展总额：${input.marginAmountHKD.toFixed(1)} 亿港元`,
    `公开发售超购倍数：${input.oversubscribed}x`,
    `发行与回拨机制：机制${input.mechanismType} · 预计公开 ${input.clawbackEstPct}%`,
    `预计一手中签率：~${input.oneLotWinRate}%（散户货值约 ${retailSupplyHKD.toFixed(2)} 亿）`,
  ];
  const heatSummary =
    input.mechanismType === "B" && input.clawbackEstPct <= 12
      ? `孖展 ${input.oversubscribed}x 且机制B锁定 ${input.clawbackEstPct}% 无回拨，杜绝散户踩踏`
      : input.oversubscribed > 100 && input.clawbackEstPct >= 35
        ? `孖展 ${input.oversubscribed}x 情绪极热，但已触发 ${input.clawbackEstPct}% 上限回拨导致散户盘偏重`
        : input.oversubscribed >= 15
          ? `超购 ${input.oversubscribed}x 处于黄金温和区间，筹码分配均衡`
          : `超购 ${input.oversubscribed}x 热度温和偏冷，需留意国际配售覆盖倍数`;

  // ---------------------------------------------------------------------------
  // 3. Sponsors, Cornerstones & Greenshoe (Weight 20%)
  // ---------------------------------------------------------------------------
  const topGlobalCornerstones = input.cornerstones.filter((c) => c.tier === "top_global");
  let sponsorScore = 50;
  // Sponsor historical win rate contribution
  sponsorScore += (input.sponsorWinRate - 60) * 0.45;
  // Cornerstone ratio contribution
  if (input.cornerstonePct >= 50) sponsorScore += 20;
  else if (input.cornerstonePct >= 38) sponsorScore += 14;
  else if (input.cornerstonePct >= 25) sponsorScore += 6;
  else sponsorScore -= 8;
  // Top global funds bonus
  if (topGlobalCornerstones.length >= 2) sponsorScore += 8;
  else if (topGlobalCornerstones.length === 1) sponsorScore += 4;
  // Greenshoe
  if (input.hasGreenshoe) sponsorScore += 8;
  else sponsorScore -= 14;

  sponsorScore = clamp(sponsorScore);

  if (input.cornerstonePct >= 40 && input.hasGreenshoe) {
    bullPoints.push(
      `基石投资者认购占比高达 ${input.cornerstonePct}%${
        topGlobalCornerstones.length > 0 ? "（含顶级国际长线机构锁仓6个月）" : ""
      }，并配备 15% 绿鞋稳价机制。`
    );
  }
  if (!input.hasGreenshoe) {
    bearPoints.push("未设置超额配股权（无绿鞋机制），上市初期若遇抛压缺乏承销商护盘买力。");
  }
  if (input.cornerstonePct < 30) {
    bearPoints.push(`基石认购占比仅 ${input.cornerstonePct}%，机构锁仓支撑力度相对偏弱。`);
  }

  const sponsorMetrics = [
    `保荐人：${input.sponsors || "待披露"}`,
    `保荐人近2年首日胜率：${input.sponsorWinRate}%`,
    `基石认购占比：${input.cornerstonePct}%（${input.cornerstones.length} 家机构）`,
    `绿鞋护盘机制：${input.hasGreenshoe ? "有（15%超额配股权）" : "无绿鞋（风险项）"}`,
  ];
  const sponsorSummary = !input.hasGreenshoe
    ? `保荐人胜率 ${input.sponsorWinRate}% 且无绿鞋护盘，基石占比 ${input.cornerstonePct}%`
    : input.cornerstonePct >= 45
      ? `强保荐组合（胜率 ${input.sponsorWinRate}%）+ ${input.cornerstonePct}% 高占比基石锁仓 + 绿鞋`
      : `保荐人胜率 ${input.sponsorWinRate}% 且有绿鞋，基石占比 ${input.cornerstonePct}%`;

  // ---------------------------------------------------------------------------
  // 4. Chip Structure & Float Liquidity (Weight 15%)
  // ---------------------------------------------------------------------------
  const floatHKD = Math.max(0.5, input.raiseAmountHKD * (1 - input.cornerstonePct / 100));
  let chipsScore = 76;
  if (floatHKD <= 4) chipsScore += 12;
  else if (floatHKD <= 10) chipsScore += 4;
  else if (floatHKD >= 20) chipsScore -= 14;
  else chipsScore -= 5;

  if (input.oldSharesPct > 0) {
    chipsScore -= Math.min(38, input.oldSharesPct * 1.25);
    bearPoints.push(
      `存在 ${input.oldSharesPct}% 老股发售套现，原有股东借 IPO 直接减持离场，筹码结构受损。`
    );
  }
  if (input.preIpoLockupMonths >= 12) chipsScore += 4;
  chipsScore = clamp(chipsScore);

  const chipsMetrics = [
    `剔除基石后实际街货：约 ${floatHKD.toFixed(1)} 亿港元`,
    `老股套现占比：${input.oldSharesPct}%${input.oldSharesPct > 0 ? "（重大扣分）" : "（全额新股）"}`,
    `前期股东禁售期：${input.preIpoLockupMonths} 个月`,
    `总募资规模：${input.raiseAmountHKD.toFixed(1)} 亿港元`,
  ];
  const chipsSummary =
    input.oldSharesPct > 0
      ? `存在 ${input.oldSharesPct}% 老股直接套现，且街货约 ${floatHKD.toFixed(1)} 亿港元`
      : floatHKD <= 5
        ? `剔除基石后流通街货仅 ${floatHKD.toFixed(1)} 亿港元，盘小筹码极度干净`
        : floatHKD >= 20
          ? `剔除基石后街货高达 ${floatHKD.toFixed(1)} 亿港元，盘子偏大承接考验强`
          : `流通街货适中（${floatHKD.toFixed(1)} 亿港元），无老股套现`;

  // ---------------------------------------------------------------------------
  // 5. Fundamentals & Financial Quality (Weight 15%)
  // ---------------------------------------------------------------------------
  const annualFins = input.financials.filter((f) => /^\d{4}$/.test(f.period));
  const latestFin = input.financials[input.financials.length - 1];
  let revCagr = 0;
  let marginDelta = 0;
  if (annualFins.length >= 2) {
    const first = annualFins[0];
    const last = annualFins[annualFins.length - 1];
    const years = Math.max(1, annualFins.length - 1);
    if (first.revenue > 0 && last.revenue > 0) {
      revCagr = (Math.pow(last.revenue / first.revenue, 1 / years) - 1) * 100;
    }
    marginDelta = last.grossMargin - first.grossMargin;
  }

  let fundScore = 62;
  if (revCagr >= 80) fundScore += 22;
  else if (revCagr >= 35) fundScore += 16;
  else if (revCagr >= 15) fundScore += 8;
  else if (revCagr < 8) fundScore -= 8;

  if (latestFin) {
    if (latestFin.netProfit > 0) fundScore += 10;
    else fundScore -= 4;
    if (latestFin.opCashFlow > 0) fundScore += 6;
    if (marginDelta >= 3) fundScore += 5;
    else if (marginDelta <= -4) {
      fundScore -= 12;
      bearPoints.push(`综合毛利率持续承压（较基期变化 ${marginDelta.toFixed(1)} 个百分点），盈利质量下滑。`);
    }
  }
  fundScore = clamp(fundScore);

  if (revCagr >= 35 && marginDelta >= 0) {
    bullPoints.push(
      `近三年营收复合增速（CAGR）达 +${revCagr.toFixed(1)}%，最新毛利率 ${latestFin?.grossMargin ?? 0}%，基本面成长动能扎实。`
    );
  }

  const fundMetrics = [
    `近3年营收 CAGR：${revCagr >= 0 ? "+" : ""}${revCagr.toFixed(1)}%`,
    `最新综合毛利率：${latestFin ? `${latestFin.grossMargin}%` : "待披露"}`,
    `最新经调整净利：${latestFin ? `${latestFin.netProfit >= 0 ? "+" : ""}${latestFin.netProfit}` : "—"}`,
    `最新经营现金流：${latestFin ? `${latestFin.opCashFlow >= 0 ? "+" : ""}${latestFin.opCashFlow}` : "—"}`,
  ];
  const fundSummary = latestFin
    ? latestFin.netProfit > 0 && revCagr >= 25
      ? `营收复合增速 +${revCagr.toFixed(0)}% 且实现稳定盈利，经营现金流健康`
      : revCagr >= 60
        ? `高景气赛道收入高速扩张（CAGR +${revCagr.toFixed(0)}%），毛利率 ${latestFin.grossMargin}%`
        : marginDelta <= -4
          ? `营收增速放缓（+${revCagr.toFixed(1)}%）且毛利率持续滑坡，基本面偏弱`
          : `核心业务稳步推进，最新毛利率 ${latestFin.grossMargin}%`
    : "暂缺完整财务周期数据";

  // ---------------------------------------------------------------------------
  // 6. Market Regime & IPO Sentiment Cycle (Weight 5%)
  // ---------------------------------------------------------------------------
  let marketScore = 50 + (input.recentMarketWinRate - 50) * 0.8 + input.hsiTech20dPct * 1.5;
  if (input.concurrentIpos >= 4) marketScore -= 6;
  marketScore = clamp(marketScore);

  const marketMetrics = [
    `近10只新股首日胜率：${input.recentMarketWinRate}%`,
    `恒生科技近20日趋势：${input.hsiTech20dPct >= 0 ? "+" : ""}${input.hsiTech20dPct.toFixed(1)}%`,
    `同批招股资金分流：${input.concurrentIpos} 只同步招股`,
  ];
  const marketSummary =
    input.recentMarketWinRate >= 70
      ? `近10只新股首日胜率 ${input.recentMarketWinRate}%，打新赚钱效应窗口良好`
      : `近期港股新股首日胜率 ${input.recentMarketWinRate}%，市场情绪分化需精选个股`;

  const dimScores: DimScoresRecord = {
    valuation: { score: valScore, summary: valSummary, metrics: valMetrics },
    heat: { score: heatScore, summary: heatSummary, metrics: heatMetrics },
    sponsors: { score: sponsorScore, summary: sponsorSummary, metrics: sponsorMetrics },
    chips: { score: chipsScore, summary: chipsSummary, metrics: chipsMetrics },
    fundamentals: { score: fundScore, summary: fundSummary, metrics: fundMetrics },
    market: { score: marketScore, summary: marketSummary, metrics: marketMetrics },
  };

  const score = computeWeightedAiScore(dimScores, STRATEGY_PRESETS.balanced.weights);
  const gradeObj = scoreToGrade(score);

  let verdict = gradeObj.label;
  let strategyAdvice = "";
  let invalidationRule = "";

  if (score >= 85) {
    verdict = "积极申购（核心重仓候选）";
    strategyAdvice =
      "估值折价、筹码结构与基本面无明显短板，建议采用现金多户 + 中等杠杆融资（5-10倍甲组）积极申购。";
    invalidationRule =
      "红线证伪条件：若截止前一日孖展突然突破 150 倍导致资金成本飙升且上限定价，建议降低高息融资倍数。";
  } else if (score >= 78) {
    verdict = "推荐申购（高赔率筹码）";
    strategyAdvice =
      "多维度量化优势明显，建议积极采用多户现金 + 适度融资（甲组中段）参与，博弈估值修复或筹码溢价。";
    invalidationRule =
      "红线证伪条件：若国际配售传出认购不足额（<1倍）或基石发生临时削减，则核心逻辑失效建议撤单。";
  } else if (score >= 70) {
    verdict = "适度申购（控制融资成本）";
    strategyAdvice =
      "整体质地尚可但存在个别扣分项，建议以低成本免息现金户为主，慎用高利率孖展避免利息吞噬利润。";
    invalidationRule =
      "红线证伪条件：若最终上限定价且同步触发高比例回拨，安全边际收窄建议降至一手现金参与。";
  } else if (score >= 60) {
    verdict = "谨慎小仓 / 仅现金一手";
    strategyAdvice =
      "估值安全垫偏薄或回拨筹码承压，切忌 10-20 倍高息融资重仓；仅可在下限定价预期下现金摸 1 手博情绪。";
    invalidationRule =
      "红线证伪条件：若最终下限定价且国配超购 >10 倍，赔率明显改善可上调半档评估。";
  } else {
    verdict =
      input.firstDayReturnPct != null
        ? `建议放弃（复盘首日 ${input.firstDayReturnPct >= 0 ? "+" : ""}${input.firstDayReturnPct}%）`
        : "建议放弃（破发风险高）";
    strategyAdvice =
      "估值、筹码或护盘机制存在明显硬伤（如老股套现/无绿鞋/高溢价），风险收益比极差，建议严格回避。";
    invalidationRule =
      input.firstDayReturnPct != null
        ? `【复盘验证】该股上市首日表现 ${input.firstDayReturnPct >= 0 ? "+" : ""}${input.firstDayReturnPct}%，与量化排雷结论一致。`
        : "红线证伪条件：除非大幅下调发行价区间并取消老股发售，否则不具备参与价值。";
  }

  if (bullPoints.length === 0) {
    bullPoints.push(`${input.sector}赛道具备一定关注度，且保荐及发行流程按计划推进。`);
  }
  if (bearPoints.length === 0) {
    bearPoints.push("需关注截止招股前最后一日孖展增速变化及最终定价区间落点。");
  }

  return {
    score,
    grade: gradeObj.grade,
    verdict,
    dimScores,
    bullPoints,
    bearPoints,
    strategyAdvice,
    invalidationRule,
    valuationDiffPct,
  };
}

/**
 * Compare Public KOL Consensus against Independent AI Quant Score
 * to automatically emit Divergence / Resonance Alerts.
 */
export function evaluateDivergenceSignal(
  ipo: {
    name: string;
    status: string;
    oversubscribed: number;
    clawbackEstPct: number;
    cornerstonePct: number;
    oldSharesPct: number;
    firstDayReturnPct?: number | null;
  },
  pub: PublicConsensusSummary,
  ai: QuantResult
): {
  signalType: string;
  signalBadge: string;
  signalTitle: string;
  signalDetail: string;
} {
  // Listed review verification
  if (ipo.status === "listed" && ipo.firstDayReturnPct != null) {
    const aiAvoidedCrash = ai.score < 60 && ipo.firstDayReturnPct < 0;
    const aiPickedWinner = ai.score >= 78 && ipo.firstDayReturnPct > 0;
    if (aiAvoidedCrash) {
      return {
        signalType: "review_verified",
        signalBadge: `✅ AI提前排雷验证（首日 ${ipo.firstDayReturnPct}%）`,
        signalTitle: `复盘验证：AI 量化给 ${ai.score} 分（${ai.grade}级放弃）成功规避破发`,
        signalDetail: `上市首日收报 ${ipo.firstDayReturnPct}%。招股期公开舆论为“${pub.consensusLabel}”，AI 独立量化模型提前识别估值与筹码硬伤，验证客观数据排雷价值。`,
      };
    }
    if (aiPickedWinner) {
      return {
        signalType: "review_verified",
        signalBadge: `✅ AI看多验证（首日 +${ipo.firstDayReturnPct}%）`,
        signalTitle: `复盘验证：AI 独立评级 ${ai.score} 分（${ai.grade}级）首日录得正收益`,
        signalDetail: `上市首日收报 +${ipo.firstDayReturnPct}%，印证估值安全边际与筹码结构优势。`,
      };
    }
  }

  // No opinions yet
  if (pub.total === 0) {
    return {
      signalType: "neutral",
      signalBadge: `🤖 AI 独立评分 ${ai.score}分（${ai.grade}级）`,
      signalTitle: "待收录更多公开大V观点，当前以 AI 客观量化数据为主",
      signalDetail: ai.strategyAdvice,
    };
  }

  const gap = pub.avgScore - ai.score;

  // Euphoria Divergence: KOLs bullish, AI cautious/bearish
  if (pub.bullPct >= 65 && ai.score <= 67 && gap >= 8) {
    return {
      signalType: "divergence_bear",
      signalBadge: "⚠️ AI与大V显著分歧",
      signalTitle: "公开舆论高度乐观，AI 量化模型独立发出估值或回拨过热预警",
      signalDetail: `${pub.bullPct}% 公开大V偏积极（${pub.consensusLabel}），但 AI 独立量化仅给 ${ai.score} 分（${ai.grade}级）。${
        ai.valuationDiffPct != null && ai.valuationDiffPct > 15
          ? `主因发行估值较同行溢价 +${ai.valuationDiffPct.toFixed(1)}%，`
          : ""
      }结合当前 ${ipo.oversubscribed}x 超购与 ${ipo.clawbackEstPct}% 回拨压力，建议控制仓位、严防情绪高位接盘。`,
    };
  }

  // Contrarian Gem Divergence: KOLs cold/split, AI strong buy
  if (pub.bullPct <= 45 && ai.score >= 78 && gap <= -10) {
    return {
      signalType: "divergence_bull",
      signalBadge: "💡 AI挖掘冷门逆向机会",
      signalTitle: "公开市场偏冷观望，AI 量化模型识别出高赔率筹码与折价机会",
      signalDetail: `公开大V中仅 ${pub.bullPct}% 积极（${pub.consensusLabel}），但 AI 独立量化给出 ${ai.score} 分（${ai.grade}级）：${
        ai.valuationDiffPct != null && ai.valuationDiffPct < -10
          ? `对比同行折价 ${ai.valuationDiffPct.toFixed(1)}%、`
          : ""
      }基石锁定 ${ipo.cornerstonePct}% 且公开盘仅 ${ipo.clawbackEstPct}%，具备冷门出肉赔率。`,
    };
  }

  // Dual Bullish Resonance
  if (pub.bullPct >= 65 && ai.score >= 78) {
    return {
      signalType: "resonance_bull",
      signalBadge: "🔥 共识与AI双强共振",
      signalTitle: `公开大V看多（${pub.bullPct}%积极）与 AI 量化高分（${ai.score}分·${ai.grade}级）高度一致`,
      signalDetail: `多方市场共识与客观数据模型同时给出高分认可，估值折价、基石护盘与资金热度均衡匹配，胜率与赔率兼具。`,
    };
  }

  // Dual Bearish Resonance
  if (pub.bearPct >= 50 && ai.score < 60) {
    return {
      signalType: "resonance_bear",
      signalBadge: "🛑 双重看空预警",
      signalTitle: `公开舆论偏空与 AI 量化低分（${ai.score}分·${ai.grade}级）一致提示规避`,
      signalDetail: "基本面、筹码结构与市场情绪均不支持申购，建议严格回避保留本金。",
    };
  }

  return {
    signalType: "neutral",
    signalBadge: `⚖️ 观点温和分化（AI ${ai.score}分 vs 舆论 ${pub.bullPct}%积极）`,
    signalTitle: "市场共识与 AI 模型均偏中性，建议聚焦最终定价与孖展边际变化",
    signalDetail: ai.strategyAdvice,
  };
}
