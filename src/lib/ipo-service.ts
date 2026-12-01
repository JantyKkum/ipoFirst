import {
  genId,
  getDb,
  toBool,
  toIsoString,
  toNullableBool,
} from "./db";
import {
  evaluateDivergenceSignal,
  runIndependentQuantModel,
} from "./ai-quant";
import { enhanceAiNarrative, extractOpinionFromText } from "./llm";
import {
  crawlRealPublicOpinions,
  fetchFreeStockQuote,
  fetchRealIpoFullProfile,
  RealIpoFullProfile,
} from "./market-data";
import {
  DimScoresRecord,
  RedFlagItem,
  RevenueMixItem,
  STANCE_META,
  SerializedIpo,
  SerializedOpinion,
  StanceKey,
  TimelineItem,
  UseOfProceedsItem,
  computePublicSummary,
  safeJsonParse,
} from "./types";

interface IpoRow {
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
  hasGreenshoe: number | boolean;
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
  revenueMixJson: string;
  useOfProceedsJson: string;
  redFlagsJson: string;
  timelineJson: string;
  financialUnit: string;
  greyMarketReturnPct: number | null;
  firstDayReturnPct: number | null;
  aiScore: number;
  aiGrade: string;
  aiVerdict: string;
  aiStrategyAdvice: string;
  aiInvalidationRule: string;
  aiBullPointsJson: string;
  aiBearPointsJson: string;
  aiDimScoresJson: string;
  aiModelSource: string;
  aiUpdatedAt: string | number;
  signalType: string;
  signalBadge: string;
  signalTitle: string;
  signalDetail: string;
  createdAt: string | number;
  updatedAt: string | number;
}

interface FinancialRow {
  id: string;
  ipoId: string;
  period: string;
  sortOrder: number;
  revenue: number;
  netProfit: number;
  grossMargin: number;
  opCashFlow: number;
}

interface PeerRow {
  id: string;
  ipoId: string;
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
  isTarget: number | boolean;
  isAnchor: number | boolean;
  sortOrder: number;
}

interface CornerstoneRow {
  id: string;
  ipoId: string;
  name: string;
  amountHKD: number;
  pctOfOffer: number;
  lockupMonths: number;
  tier: string;
}

interface OpinionJoinedRow {
  id: string;
  ipoId: string;
  kolId: string;
  stance: string;
  stanceLabel: string;
  title: string;
  summaryJson: string;
  quote: string;
  sourceUrl: string;
  aiExtractNote: string;
  publishedAt: string | number;
  snapshotAt: string | number;
  isHit: number | boolean | null;
  kol_name: string;
  kol_platform: string;
  kol_followersText: string;
  kol_profileUrl: string;
  kol_winRatePct: number;
  kol_totalCalls: number;
  kol_winCalls: number;
}

interface SnapshotRow {
  id: string;
  ipoId: string;
  score: number;
  grade: string;
  oversubscribed: number;
  dimScoresJson: string;
  note: string;
  createdAt: string | number;
}

export interface KolProfileRow {
  id: string;
  name: string;
  platform: string;
  followersText: string;
  profileUrl: string;
  totalCalls: number;
  winCalls: number;
  winRatePct: number;
}

const DEFAULT_DIM_SCORES: DimScoresRecord = {
  valuation: { score: 60, summary: "待评估", metrics: [] },
  heat: { score: 60, summary: "待评估", metrics: [] },
  sponsors: { score: 60, summary: "待评估", metrics: [] },
  chips: { score: 60, summary: "待评估", metrics: [] },
  fundamentals: { score: 60, summary: "待评估", metrics: [] },
  market: { score: 60, summary: "待评估", metrics: [] },
};

function assembleIpo(
  row: IpoRow,
  financials: FinancialRow[],
  peers: PeerRow[],
  cornerstones: CornerstoneRow[],
  opinions: OpinionJoinedRow[],
  snapshots: SnapshotRow[]
): SerializedIpo {
  const publicSummary = computePublicSummary(
    opinions.map((o) => ({
      stance: o.stance,
      title: o.title,
      summaryJson: o.summaryJson,
    }))
  );

  const midPrice =
    row.finalPrice != null
      ? Number(row.finalPrice)
      : Number(((Number(row.priceMin) + Number(row.priceMax)) / 2).toFixed(2));

  const serializedOpinions: SerializedOpinion[] = opinions.map((o) => ({
    id: o.id,
    stance:
      (o.stance as StanceKey) in STANCE_META
        ? (o.stance as StanceKey)
        : "hold",
    stanceLabel: o.stanceLabel,
    title: o.title,
    summary: safeJsonParse<string[]>(o.summaryJson, []),
    quote: o.quote,
    sourceUrl: o.sourceUrl,
    aiExtractNote: o.aiExtractNote,
    publishedAt: toIsoString(o.publishedAt),
    snapshotAt: toIsoString(o.snapshotAt),
    isHit: toNullableBool(o.isHit),
    kol: {
      id: o.kolId,
      name: o.kol_name,
      platform: o.kol_platform,
      followersText: o.kol_followersText,
      profileUrl: o.kol_profileUrl,
      winRatePct: Number(o.kol_winRatePct),
      totalCalls: Number(o.kol_totalCalls),
      winCalls: Number(o.kol_winCalls),
    },
  }));

  return {
    id: row.id,
    code: row.code,
    slug: row.slug,
    name: row.name,
    enName: row.enName,
    sector: row.sector,
    status: row.status,
    statusLabel: row.statusLabel,
    offerStart: row.offerStart,
    offerEnd: row.offerEnd,
    allotmentDate: row.allotmentDate,
    greyMarketDate: row.greyMarketDate,
    listingDate: row.listingDate,
    priceMin: Number(row.priceMin),
    priceMax: Number(row.priceMax),
    finalPrice: row.finalPrice != null ? Number(row.finalPrice) : null,
    midPrice,
    lotSize: Number(row.lotSize),
    entryFee: Number(row.entryFee),
    raiseAmountHKD: Number(row.raiseAmountHKD),
    marketCapMinHKD: Number(row.marketCapMinHKD),
    marketCapMaxHKD: Number(row.marketCapMaxHKD),
    mechanismType: row.mechanismType,
    mechanismDesc: row.mechanismDesc,
    marginAmountHKD: Number(row.marginAmountHKD),
    oversubscribed: Number(row.oversubscribed),
    clawbackEstPct: Number(row.clawbackEstPct),
    clawbackDesc: row.clawbackDesc,
    oneLotWinRate: Number(row.oneLotWinRate),
    cornerstonePct: Number(row.cornerstonePct),
    hasGreenshoe: toBool(row.hasGreenshoe),
    greenshoeDesc: row.greenshoeDesc,
    oldSharesPct: Number(row.oldSharesPct),
    sponsors: row.sponsors,
    sponsorWinRate: Number(row.sponsorWinRate),
    preIpoDiscountPct:
      row.preIpoDiscountPct != null ? Number(row.preIpoDiscountPct) : null,
    preIpoLockupMonths: Number(row.preIpoLockupMonths),
    recentMarketWinRate: Number(row.recentMarketWinRate),
    hsiTech20dPct: Number(row.hsiTech20dPct),
    concurrentIpos: Number(row.concurrentIpos),
    prospectusUrl: row.prospectusUrl,
    oneLiner: row.oneLiner,
    businessDetail: row.businessDetail,
    revenueMix: safeJsonParse<RevenueMixItem[]>(row.revenueMixJson, []),
    useOfProceeds: safeJsonParse<UseOfProceedsItem[]>(row.useOfProceedsJson, []),
    redFlags: safeJsonParse<RedFlagItem[]>(row.redFlagsJson, []),
    timeline: safeJsonParse<TimelineItem[]>(row.timelineJson, []),
    financialUnit: row.financialUnit,
    greyMarketReturnPct:
      row.greyMarketReturnPct != null ? Number(row.greyMarketReturnPct) : null,
    firstDayReturnPct:
      row.firstDayReturnPct != null ? Number(row.firstDayReturnPct) : null,
    aiScore: Number(row.aiScore),
    aiGrade: row.aiGrade,
    aiVerdict: row.aiVerdict,
    aiStrategyAdvice: row.aiStrategyAdvice,
    aiInvalidationRule: row.aiInvalidationRule,
    aiBullPoints: safeJsonParse<string[]>(row.aiBullPointsJson, []),
    aiBearPoints: safeJsonParse<string[]>(row.aiBearPointsJson, []),
    aiDimScores: safeJsonParse<DimScoresRecord>(
      row.aiDimScoresJson,
      DEFAULT_DIM_SCORES
    ),
    aiModelSource: row.aiModelSource,
    aiUpdatedAt: toIsoString(row.aiUpdatedAt),
    signalType: row.signalType,
    signalBadge: row.signalBadge,
    signalTitle: row.signalTitle,
    signalDetail: row.signalDetail,
    publicSummary,
    financials: financials.map((f) => ({
      id: f.id,
      period: f.period,
      revenue: Number(f.revenue),
      netProfit: Number(f.netProfit),
      grossMargin: Number(f.grossMargin),
      opCashFlow: Number(f.opCashFlow),
    })),
    peers: peers.map((p) => ({
      id: p.id,
      name: p.name,
      ticker: p.ticker,
      market: p.market,
      marketCapText: p.marketCapText,
      metricLabel: p.metricLabel,
      metricValue: p.metricValue != null ? Number(p.metricValue) : null,
      metricDisplay: p.metricDisplay,
      growthText: p.growthText,
      grossMarginText: p.grossMarginText,
      diffText: p.diffText,
      isTarget: toBool(p.isTarget),
      isAnchor: toBool(p.isAnchor),
    })),
    cornerstones: cornerstones.map((c) => ({
      id: c.id,
      name: c.name,
      amountHKD: Number(c.amountHKD),
      pctOfOffer: Number(c.pctOfOffer),
      lockupMonths: Number(c.lockupMonths),
      tier: c.tier,
    })),
    opinions: serializedOpinions,
    aiSnapshots: snapshots.slice(0, 10).map((s) => ({
      id: s.id,
      score: Number(s.score),
      grade: s.grade,
      oversubscribed: Number(s.oversubscribed),
      note: s.note,
      createdAt: toIsoString(s.createdAt),
    })),
  };
}

function groupByIpoId<T extends { ipoId: string }>(rows: T[]): Map<string, T[]> {
  const map = new Map<string, T[]>();
  for (const r of rows) {
    const arr = map.get(r.ipoId);
    if (arr) arr.push(r);
    else map.set(r.ipoId, [r]);
  }
  return map;
}

export async function getAllSerializedIpos(): Promise<SerializedIpo[]> {
  const db = getDb();
  const [iposRes, finRes, peerRes, csRes, opRes, snapRes] = await db.batch([
    db.prepare(`SELECT * FROM "Ipo" ORDER BY "createdAt" ASC`),
    db.prepare(`SELECT * FROM "IpoFinancial" ORDER BY "sortOrder" ASC`),
    db.prepare(`SELECT * FROM "IpoPeer" ORDER BY "sortOrder" ASC`),
    db.prepare(`SELECT * FROM "IpoCornerstone" ORDER BY "pctOfOffer" DESC`),
    db.prepare(
      `SELECT o.*, k."name" AS kol_name, k."platform" AS kol_platform,
              k."followersText" AS kol_followersText, k."profileUrl" AS kol_profileUrl,
              k."winRatePct" AS kol_winRatePct, k."totalCalls" AS kol_totalCalls,
              k."winCalls" AS kol_winCalls
       FROM "PublicOpinion" o
       INNER JOIN "KolProfile" k ON k."id" = o."kolId"
       ORDER BY o."publishedAt" DESC`
    ),
    db.prepare(`SELECT * FROM "AiRatingSnapshot" ORDER BY "createdAt" DESC`),
  ]);

  const ipoRows = (iposRes.results ?? []) as unknown as IpoRow[];
  const finMap = groupByIpoId((finRes.results ?? []) as unknown as FinancialRow[]);
  const peerMap = groupByIpoId((peerRes.results ?? []) as unknown as PeerRow[]);
  const csMap = groupByIpoId((csRes.results ?? []) as unknown as CornerstoneRow[]);
  const opMap = groupByIpoId((opRes.results ?? []) as unknown as OpinionJoinedRow[]);
  const snapMap = groupByIpoId((snapRes.results ?? []) as unknown as SnapshotRow[]);

  const rank: Record<string, number> = { open: 0, upcoming: 1, grey: 2, listed: 3 };
  ipoRows.sort((a, b) => (rank[a.status] ?? 9) - (rank[b.status] ?? 9));

  return ipoRows.map((row) =>
    assembleIpo(
      row,
      finMap.get(row.id) ?? [],
      peerMap.get(row.id) ?? [],
      csMap.get(row.id) ?? [],
      opMap.get(row.id) ?? [],
      snapMap.get(row.id) ?? []
    )
  );
}

export async function findIpoRow(slugOrId: string): Promise<IpoRow | null> {
  const db = getDb();
  return db
    .prepare(`SELECT * FROM "Ipo" WHERE "slug" = ? OR "id" = ? OR "code" = ? LIMIT 1`)
    .bind(slugOrId, slugOrId, slugOrId)
    .first<IpoRow>();
}

export async function getSerializedIpo(
  slugOrId: string
): Promise<SerializedIpo | null> {
  const row = await findIpoRow(slugOrId);
  if (!row) return null;

  const db = getDb();
  const [finRes, peerRes, csRes, opRes, snapRes] = await db.batch([
    db
      .prepare(`SELECT * FROM "IpoFinancial" WHERE "ipoId" = ? ORDER BY "sortOrder" ASC`)
      .bind(row.id),
    db
      .prepare(`SELECT * FROM "IpoPeer" WHERE "ipoId" = ? ORDER BY "sortOrder" ASC`)
      .bind(row.id),
    db
      .prepare(`SELECT * FROM "IpoCornerstone" WHERE "ipoId" = ? ORDER BY "pctOfOffer" DESC`)
      .bind(row.id),
    db
      .prepare(
        `SELECT o.*, k."name" AS kol_name, k."platform" AS kol_platform,
                k."followersText" AS kol_followersText, k."profileUrl" AS kol_profileUrl,
                k."winRatePct" AS kol_winRatePct, k."totalCalls" AS kol_totalCalls,
                k."winCalls" AS kol_winCalls
         FROM "PublicOpinion" o
         INNER JOIN "KolProfile" k ON k."id" = o."kolId"
         WHERE o."ipoId" = ?
         ORDER BY o."publishedAt" DESC`
      )
      .bind(row.id),
    db
      .prepare(
        `SELECT * FROM "AiRatingSnapshot" WHERE "ipoId" = ? ORDER BY "createdAt" DESC LIMIT 10`
      )
      .bind(row.id),
  ]);

  return assembleIpo(
    row,
    (finRes.results ?? []) as unknown as FinancialRow[],
    (peerRes.results ?? []) as unknown as PeerRow[],
    (csRes.results ?? []) as unknown as CornerstoneRow[],
    (opRes.results ?? []) as unknown as OpinionJoinedRow[],
    (snapRes.results ?? []) as unknown as SnapshotRow[]
  );
}

export async function getExistingIpoCodeSet(): Promise<Set<string>> {
  const db = getDb();
  const res = await db
    .prepare(`SELECT "code", "slug" FROM "Ipo"`)
    .all<{ code: string; slug: string }>();
  const set = new Set<string>();
  for (const r of res.results || []) {
    set.add(r.code);
    set.add(r.slug);
  }
  return set;
}

export interface CreateIpoInput {
  code: string;
  slug: string;
  name: string;
  enName?: string;
  sector: string;
  status: string;
  statusLabel: string;
  offerStart?: string;
  offerEnd?: string;
  allotmentDate?: string;
  greyMarketDate?: string;
  listingDate?: string;
  priceMin: number;
  priceMax: number;
  finalPrice?: number | null;
  lotSize: number;
  entryFee: number;
  raiseAmountHKD: number;
  marketCapMinHKD: number;
  marketCapMaxHKD: number;
  mechanismType: string;
  mechanismDesc: string;
  marginAmountHKD?: number;
  oversubscribed?: number;
  clawbackEstPct?: number;
  clawbackDesc?: string;
  oneLotWinRate?: number;
  cornerstonePct?: number;
  hasGreenshoe?: boolean;
  greenshoeDesc?: string;
  oldSharesPct?: number;
  sponsors?: string;
  sponsorWinRate?: number;
  preIpoDiscountPct?: number | null;
  preIpoLockupMonths?: number;
  prospectusUrl?: string;
  oneLiner: string;
  businessDetail?: string;
  financialUnit?: string;
  revenueMix?: RevenueMixItem[];
  useOfProceeds?: UseOfProceedsItem[];
  redFlags?: RedFlagItem[];
  timeline?: TimelineItem[];
  firstDayReturnPct?: number | null;
  financials?: {
    period: string;
    revenue: number;
    netProfit: number;
    grossMargin: number;
    opCashFlow: number;
  }[];
  peers?: {
    name: string;
    ticker?: string;
    market?: string;
    marketCapText?: string;
    metricLabel?: string;
    metricValue?: number | null;
    metricDisplay?: string;
    growthText?: string;
    grossMarginText?: string;
    diffText?: string;
    isTarget?: boolean;
    isAnchor?: boolean;
  }[];
  cornerstones?: {
    name: string;
    amountHKD: number;
    pctOfOffer: number;
    lockupMonths?: number;
    tier?: string;
  }[];
}

export async function createIpoInDb(
  d: CreateIpoInput,
  options: { useLlm?: boolean; snapshotNote?: string } = {}
): Promise<SerializedIpo> {
  const db = getDb();
  const id = genId();
  const now = Date.now();
  const hasGreenshoe = d.hasGreenshoe ?? true;

  const stmts = [
    db
      .prepare(
        `INSERT INTO "Ipo" (
          "id", "code", "slug", "name", "enName", "sector", "status", "statusLabel",
          "offerStart", "offerEnd", "allotmentDate", "greyMarketDate", "listingDate",
          "priceMin", "priceMax", "finalPrice", "lotSize", "entryFee",
          "raiseAmountHKD", "marketCapMinHKD", "marketCapMaxHKD",
          "mechanismType", "mechanismDesc", "marginAmountHKD", "oversubscribed",
          "clawbackEstPct", "clawbackDesc", "oneLotWinRate", "cornerstonePct",
          "hasGreenshoe", "greenshoeDesc", "oldSharesPct", "sponsors", "sponsorWinRate",
          "preIpoDiscountPct", "preIpoLockupMonths", "recentMarketWinRate",
          "hsiTech20dPct", "concurrentIpos", "prospectusUrl",
          "oneLiner", "businessDetail", "revenueMixJson", "useOfProceedsJson",
          "redFlagsJson", "timelineJson", "financialUnit", "firstDayReturnPct",
          "aiUpdatedAt", "createdAt", "updatedAt"
        ) VALUES (
          ?, ?, ?, ?, ?, ?, ?, ?,
          ?, ?, ?, ?, ?,
          ?, ?, ?, ?, ?,
          ?, ?, ?,
          ?, ?, ?, ?,
          ?, ?, ?, ?,
          ?, ?, ?, ?, ?,
          ?, ?, ?,
          ?, ?, ?,
          ?, ?, ?, ?,
          ?, ?, ?, ?,
          ?, ?, ?
        )`
      )
      .bind(
        id,
        d.code,
        d.slug,
        d.name,
        d.enName ?? "",
        d.sector,
        d.status,
        d.statusLabel,
        d.offerStart ?? "",
        d.offerEnd ?? "",
        d.allotmentDate ?? "",
        d.greyMarketDate ?? "",
        d.listingDate ?? "",
        d.priceMin,
        d.priceMax,
        d.finalPrice ?? null,
        d.lotSize,
        d.entryFee,
        d.raiseAmountHKD,
        d.marketCapMinHKD,
        d.marketCapMaxHKD,
        d.mechanismType,
        d.mechanismDesc,
        d.marginAmountHKD ?? 0,
        d.oversubscribed ?? 1,
        d.clawbackEstPct ?? 10,
        d.clawbackDesc ?? `${d.clawbackEstPct ?? 10}%`,
        d.oneLotWinRate ?? 25,
        d.cornerstonePct ?? 30,
        hasGreenshoe ? 1 : 0,
        d.greenshoeDesc ?? (hasGreenshoe ? "有（15%）" : "无绿鞋"),
        d.oldSharesPct ?? 0,
        d.sponsors ?? "待补充保荐人",
        d.sponsorWinRate ?? 65,
        d.preIpoDiscountPct ?? null,
        d.preIpoLockupMonths ?? 6,
        75,
        3.0,
        2,
        d.prospectusUrl ?? "",
        d.oneLiner,
        d.businessDetail ?? "",
        JSON.stringify(d.revenueMix ?? []),
        JSON.stringify(d.useOfProceeds ?? []),
        JSON.stringify(d.redFlags ?? []),
        JSON.stringify(d.timeline ?? []),
        d.financialUnit ?? "亿元人民币",
        d.firstDayReturnPct ?? null,
        now,
        now,
        now
      ),
  ];

  (d.financials ?? []).forEach((f, idx) => {
    stmts.push(
      db
        .prepare(
          `INSERT INTO "IpoFinancial" ("id", "ipoId", "period", "sortOrder", "revenue", "netProfit", "grossMargin", "opCashFlow")
           VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
        )
        .bind(genId(), id, f.period, idx, f.revenue, f.netProfit, f.grossMargin, f.opCashFlow)
    );
  });

  (d.peers ?? []).forEach((p, idx) => {
    stmts.push(
      db
        .prepare(
          `INSERT INTO "IpoPeer" ("id", "ipoId", "name", "ticker", "market", "marketCapText", "metricLabel", "metricValue", "metricDisplay", "growthText", "grossMarginText", "diffText", "isTarget", "isAnchor", "sortOrder")
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
        )
        .bind(
          genId(),
          id,
          p.name,
          p.ticker ?? "",
          p.market ?? "HKEX",
          p.marketCapText ?? "—",
          p.metricLabel ?? "PE(TTM)",
          p.metricValue ?? null,
          p.metricDisplay ?? "—",
          p.growthText ?? "—",
          p.grossMarginText ?? "—",
          p.diffText ?? "",
          p.isTarget ? 1 : 0,
          p.isAnchor ? 1 : 0,
          idx
        )
    );
  });

  (d.cornerstones ?? []).forEach((c) => {
    stmts.push(
      db
        .prepare(
          `INSERT INTO "IpoCornerstone" ("id", "ipoId", "name", "amountHKD", "pctOfOffer", "lockupMonths", "tier")
           VALUES (?, ?, ?, ?, ?, ?, ?)`
        )
        .bind(
          genId(),
          id,
          c.name,
          c.amountHKD,
          c.pctOfOffer,
          c.lockupMonths ?? 6,
          c.tier ?? "domestic"
        )
    );
  });

  await db.batch(stmts);

  const full = await recalculateAndSaveIpo(id, {
    useLlm: options.useLlm,
    snapshotNote: options.snapshotNote ?? "新建标的初始 AI 6维独立评估",
  });
  if (!full) throw new Error("创建后读取新股失败");
  return full;
}

export async function updateIpoFieldsInDb(
  ipoId: string,
  fields: Record<string, unknown>,
  options: { useLlm?: boolean; snapshotNote?: string } = {}
): Promise<SerializedIpo | null> {
  const allowed = new Set([
    "name",
    "enName",
    "sector",
    "status",
    "statusLabel",
    "offerStart",
    "offerEnd",
    "listingDate",
    "priceMin",
    "priceMax",
    "finalPrice",
    "lotSize",
    "entryFee",
    "raiseAmountHKD",
    "marketCapMinHKD",
    "marketCapMaxHKD",
    "mechanismType",
    "mechanismDesc",
    "marginAmountHKD",
    "oversubscribed",
    "clawbackEstPct",
    "clawbackDesc",
    "oneLotWinRate",
    "cornerstonePct",
    "hasGreenshoe",
    "greenshoeDesc",
    "oldSharesPct",
    "sponsors",
    "sponsorWinRate",
    "preIpoDiscountPct",
    "preIpoLockupMonths",
    "recentMarketWinRate",
    "hsiTech20dPct",
    "concurrentIpos",
    "prospectusUrl",
    "oneLiner",
    "businessDetail",
    "greyMarketReturnPct",
    "firstDayReturnPct",
  ]);

  const setClauses: string[] = [];
  const params: unknown[] = [];

  for (const [k, v] of Object.entries(fields)) {
    if (!allowed.has(k)) continue;
    setClauses.push(`"${k}" = ?`);
    params.push(typeof v === "boolean" ? (v ? 1 : 0) : v);
  }

  if (setClauses.length > 0) {
    setClauses.push(`"updatedAt" = ?`);
    params.push(Date.now());
    params.push(ipoId);
    const db = getDb();
    await db
      .prepare(`UPDATE "Ipo" SET ${setClauses.join(", ")} WHERE "id" = ?`)
      .bind(...params)
      .run();
  }

  return recalculateAndSaveIpo(ipoId, options);
}

export async function deleteIpoInDb(ipoId: string): Promise<void> {
  const db = getDb();
  await db.batch([
    db.prepare(`DELETE FROM "AiRatingSnapshot" WHERE "ipoId" = ?`).bind(ipoId),
    db.prepare(`DELETE FROM "PublicOpinion" WHERE "ipoId" = ?`).bind(ipoId),
    db.prepare(`DELETE FROM "IpoCornerstone" WHERE "ipoId" = ?`).bind(ipoId),
    db.prepare(`DELETE FROM "IpoPeer" WHERE "ipoId" = ?`).bind(ipoId),
    db.prepare(`DELETE FROM "IpoFinancial" WHERE "ipoId" = ?`).bind(ipoId),
    db.prepare(`DELETE FROM "Ipo" WHERE "id" = ?`).bind(ipoId),
  ]);
}

function parsePublishedTimestamp(raw?: number | string | Date): number {
  if (typeof raw === "number" && Number.isFinite(raw)) return raw;
  if (raw instanceof Date && !Number.isNaN(raw.getTime())) return raw.getTime();
  if (typeof raw === "string" && raw.trim()) {
    // Handle EastMoney "2026-11-30 18:13:44" as Asia/Shanghai (+08:00)
    const normalized = raw.includes("T")
      ? raw
      : `${raw.trim().replace(" ", "T")}+08:00`;
    const ts = Date.parse(normalized);
    if (Number.isFinite(ts)) return ts;
  }
  return Date.now();
}

export async function addOpinionToIpo(
  ipoId: string,
  input: {
    author: string;
    platform: string;
    followersText: string;
    profileUrl: string;
    stance: StanceKey;
    title: string;
    summary: string[];
    quote: string;
    sourceUrl: string;
    aiExtractNote: string;
    publishedAt?: number | string | Date;
    skipDuplicateUrl?: boolean;
    skipRecalc?: boolean;
  }
): Promise<{ opinionId: string; skipped?: boolean; item: SerializedIpo | null }> {
  const db = getDb();
  const now = Date.now();
  const publishedMs = parsePublishedTimestamp(input.publishedAt);
  const stanceLabel = STANCE_META[input.stance].label;

  if (input.skipDuplicateUrl && input.sourceUrl) {
    const existingOp = await db
      .prepare(
        `SELECT "id" FROM "PublicOpinion" WHERE "ipoId" = ? AND "sourceUrl" = ? LIMIT 1`
      )
      .bind(ipoId, input.sourceUrl)
      .first<{ id: string }>();
    if (existingOp) {
      return { opinionId: existingOp.id, skipped: true, item: null };
    }
  }

  const kol = await db
    .prepare(`SELECT "id" FROM "KolProfile" WHERE "name" = ? AND "platform" = ? LIMIT 1`)
    .bind(input.author, input.platform)
    .first<{ id: string }>();

  let kolId: string;
  if (kol) {
    kolId = kol.id;
    await db
      .prepare(
        `UPDATE "KolProfile" SET "followersText" = ?, "profileUrl" = ?, "updatedAt" = ? WHERE "id" = ?`
      )
      .bind(input.followersText || "公开博主", input.profileUrl || "", now, kolId)
      .run();
  } else {
    kolId = genId();
    // Strictly start at 0/0 (no fabricated win rate); real hit rate accrues via listing settlement
    await db
      .prepare(
        `INSERT INTO "KolProfile" ("id", "name", "platform", "followersText", "profileUrl", "totalCalls", "winCalls", "winRatePct", "createdAt", "updatedAt")
         VALUES (?, ?, ?, ?, ?, 0, 0, 0, ?, ?)`
      )
      .bind(
        kolId,
        input.author,
        input.platform,
        input.followersText || "公开博主",
        input.profileUrl || "",
        now,
        now
      )
      .run();
  }

  const opinionId = genId();
  await db
    .prepare(
      `INSERT INTO "PublicOpinion" ("id", "ipoId", "kolId", "stance", "stanceLabel", "title", "summaryJson", "quote", "sourceUrl", "aiExtractNote", "publishedAt", "snapshotAt", "createdAt")
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    )
    .bind(
      opinionId,
      ipoId,
      kolId,
      input.stance,
      stanceLabel,
      input.title,
      JSON.stringify(input.summary),
      input.quote,
      input.sourceUrl,
      input.aiExtractNote || `已归类为「${stanceLabel}」，可点击原文链接溯源。`,
      publishedMs,
      now,
      now
    )
    .run();

  if (input.skipRecalc) {
    return { opinionId, item: null };
  }

  const item = await recalculateAndSaveIpo(ipoId);
  return { opinionId, item };
}

/**
 * Crawl REAL public KOL & finance-column opinions from EastMoney 财富号 & 公开财经专栏,
 * deduplicate by sourceUrl, classify into 5 standardized stances, persist to D1,
 * and refresh divergence signals (AI quant score remains strictly isolated from KOL sentiment).
 */
export async function crawlAndSaveRealOpinions(
  slugOrId: string,
  options: { maxItems?: number } = {}
): Promise<{
  item: SerializedIpo | null;
  crawledCount: number;
  addedCount: number;
  skippedCount: number;
}> {
  const row = await findIpoRow(slugOrId);
  if (!row) {
    return { item: null, crawledCount: 0, addedCount: 0, skippedCount: 0 };
  }

  const posts = await crawlRealPublicOpinions(
    row.slug,
    row.name,
    options.maxItems ?? 8
  );

  let addedCount = 0;
  let skippedCount = 0;

  for (const post of posts) {
    const extracted = await extractOpinionFromText(post.rawContent, {
      url: post.sourceUrl,
      title: post.title,
      author: post.author,
      platform: post.platform,
      ipoName: row.name,
    });

    const res = await addOpinionToIpo(row.id, {
      author: post.author,
      platform: post.platform,
      followersText: post.followersText,
      profileUrl: post.sourceUrl,
      stance: extracted.stance,
      title: post.title,
      summary: extracted.summary,
      quote: extracted.quote,
      sourceUrl: post.sourceUrl,
      aiExtractNote: extracted.aiExtractNote,
      publishedAt: post.publishedAt,
      skipDuplicateUrl: true,
      skipRecalc: true,
    });

    if (res.skipped) skippedCount++;
    else addedCount++;
  }

  const item = await recalculateAndSaveIpo(row.id);
  return {
    item,
    crawledCount: posts.length,
    addedCount,
    skippedCount,
  };
}

export function buildRealDataRedFlags(
  profile: RealIpoFullProfile,
  opts?: { hasGreenshoe?: boolean; cornerstonePct?: number }
): RedFlagItem[] {
  const flags: RedFlagItem[] = [];
  const fins = profile.financials;
  if (fins.length >= 2) {
    const first = fins[0];
    const last = fins[fins.length - 1];
    const yrs = Math.max(1, fins.length - 1);
    const cagr =
      first.revenue > 0 && last.revenue > 0
        ? (Math.pow(last.revenue / first.revenue, 1 / yrs) - 1) * 100
        : 0;

    if (last.netProfit > 0) {
      flags.push({
        level: "success",
        title: `近${fins.length}年持续盈利（${last.period} 净利 ${last.netProfit} ${profile.financialUnit}）`,
        desc: `营收由 ${first.period} 年的 ${first.revenue} 增至 ${last.period} 年的 ${last.revenue} ${profile.financialUnit}（年均复合 ${cagr >= 0 ? "+" : ""}${cagr.toFixed(1)}%）。`,
      });
    } else {
      flags.push({
        level: "error",
        title: `报告期尚未盈利（${last.period} 股东应占溢利 ${last.netProfit} ${profile.financialUnit}）`,
        desc: `最新年度营收 ${last.revenue} ${profile.financialUnit}，尚未跨越盈亏平衡点，上市初期对市场风险偏好与估值情绪敏感。`,
      });
    }

    if (last.opCashFlow > 0) {
      flags.push({
        level: "success",
        title: `经营性现金流为正（${last.period} 净流入 +${last.opCashFlow} ${profile.financialUnit}）`,
        desc: "主营业务造血能力真实，经营现金流与利润质量具备支撑。",
      });
    } else if (last.opCashFlow < 0) {
      flags.push({
        level: "warning",
        title: `经营性现金流净流出（${last.period} 为 ${last.opCashFlow} ${profile.financialUnit}）`,
        desc: "研发或营运资金消耗偏高，需结合募资净额与在手现金评估持续造血能力。",
      });
    }
  } else {
    flags.push({
      level: "warning",
      title: "招股期公开财报周期数据待补充",
      desc: "AAStocks 财报页暂未覆盖完整三年周期，可前往「数据与AI工作台」上传招股书 PDF 补全。",
    });
  }

  if (opts?.hasGreenshoe === false) {
    flags.push({
      level: "warning",
      title: "无绿鞋稳价机制（无超额配股权）",
      desc: "上市后前 30 天缺乏稳价人二级市场护盘买单，若破发下行波动可能放大。",
    });
  }

  if (opts?.cornerstonePct !== undefined && opts.cornerstonePct === 0) {
    flags.push({
      level: "warning",
      title: "未引入基石投资者（基石占比 0%）",
      desc: "国际配售全部为无禁售期机构筹码，筹码轻便但缺乏长线基石锁定底仓。",
    });
  } else if (opts?.cornerstonePct !== undefined && opts.cornerstonePct >= 30) {
    flags.push({
      level: "success",
      title: `引入基石投资者（占比 ${opts.cornerstonePct}%）`,
      desc: "基石机构具备 6 个月禁售期，有助于降低上市初期流通抛压。",
    });
  }

  const targetPeer = profile.peers.find((p) => p.isTarget);
  if (targetPeer?.diffText && targetPeer.diffText.includes("溢价")) {
    flags.push({
      level: "warning",
      title: `相对港股同业中位数存在估值溢价（${targetPeer.diffText}）`,
      desc: `按招股价中位数测算 ${targetPeer.metricLabel} 为 ${targetPeer.metricDisplay}，建议结合成长增速与最终定价位置评估安全边际。`,
    });
  } else if (targetPeer?.diffText && targetPeer.diffText.includes("折价")) {
    flags.push({
      level: "success",
      title: `相对港股同业中位数具备估值折价（${targetPeer.diffText}）`,
      desc: `按招股价中位数测算 ${targetPeer.metricLabel} 为 ${targetPeer.metricDisplay}，具备一定二级市场估值安全垫。`,
    });
  }

  return flags.slice(0, 4);
}

/**
 * Pull real prospectus overview, 3-year financials, sponsor track record,
 * and live HKEX industry peer valuations from AAStocks and update D1.
 */
export async function syncRealProfileFromAAStocks(
  slugOrId: string,
  options: { useLlm?: boolean } = {}
): Promise<{ item: SerializedIpo | null; synced: boolean; profileFound: boolean }> {
  const row = await findIpoRow(slugOrId);
  if (!row) return { item: null, synced: false, profileFound: false };

  const profile = await fetchRealIpoFullProfile(row.slug, row.name);
  if (!profile) {
    return { item: await getSerializedIpo(row.id), synced: false, profileFound: false };
  }

  const db = getDb();
  const now = Date.now();
  const isListed = row.status === "listed";

  const timeline: TimelineItem[] = [
    { step: "开始招股", date: profile.offerStart || row.offerStart || "已启动", state: "done" },
    {
      step: "截止认购",
      date: profile.offerEnd || row.offerEnd || "待定",
      state: isListed ? "done" : "active",
    },
    {
      step: "公布中签",
      date: profile.allotmentDate || row.allotmentDate || "待定",
      state: isListed ? "done" : "upcoming",
    },
    {
      step: "暗盘交易",
      date: profile.greyMarketDate || row.greyMarketDate || "待定",
      state: isListed ? "done" : "upcoming",
    },
    {
      step: "港交所挂牌",
      date: profile.listingDate || row.listingDate || "待定",
      state: isListed ? "done" : "upcoming",
    },
  ];

  const redFlags = buildRealDataRedFlags(profile, {
    hasGreenshoe: toBool(row.hasGreenshoe),
    cornerstonePct: Number(row.cornerstonePct),
  });

  const stmts = [
    db
      .prepare(
        `UPDATE "Ipo" SET
          "sector" = ?, "offerStart" = ?, "offerEnd" = ?, "allotmentDate" = ?,
          "greyMarketDate" = ?, "listingDate" = ?, "priceMin" = ?, "priceMax" = ?,
          "lotSize" = ?, "entryFee" = ?, "raiseAmountHKD" = ?,
          "marketCapMinHKD" = ?, "marketCapMaxHKD" = ?,
          "sponsors" = ?, "sponsorWinRate" = ?, "prospectusUrl" = ?,
          "oneLiner" = ?, "businessDetail" = ?, "financialUnit" = ?,
          "timelineJson" = ?, "redFlagsJson" = ?, "updatedAt" = ?
         WHERE "id" = ?`
      )
      .bind(
        profile.sector || row.sector,
        profile.offerStart || row.offerStart,
        profile.offerEnd || row.offerEnd,
        profile.allotmentDate || row.allotmentDate,
        profile.greyMarketDate || row.greyMarketDate,
        profile.listingDate || row.listingDate,
        profile.priceMin || row.priceMin,
        profile.priceMax || row.priceMax,
        profile.lotSize || row.lotSize,
        profile.entryFee || row.entryFee,
        profile.raiseAmountHKD || row.raiseAmountHKD,
        profile.marketCapMinHKD || row.marketCapMinHKD,
        profile.marketCapMaxHKD || row.marketCapMaxHKD,
        profile.sponsors && profile.sponsors !== "待核对保荐人"
          ? profile.sponsors
          : row.sponsors,
        profile.sponsorWinRate || row.sponsorWinRate,
        profile.prospectusUrl || row.prospectusUrl,
        profile.oneLiner || row.oneLiner,
        profile.businessDetail || row.businessDetail,
        profile.financialUnit || row.financialUnit,
        JSON.stringify(timeline),
        JSON.stringify(redFlags),
        now,
        row.id
      ),
  ];

  if (profile.financials.length > 0) {
    stmts.push(
      db.prepare(`DELETE FROM "IpoFinancial" WHERE "ipoId" = ?`).bind(row.id)
    );
    profile.financials.forEach((f, idx) => {
      stmts.push(
        db
          .prepare(
            `INSERT INTO "IpoFinancial" ("id", "ipoId", "period", "sortOrder", "revenue", "netProfit", "grossMargin", "opCashFlow")
             VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
          )
          .bind(
            genId(),
            row.id,
            f.period,
            idx,
            f.revenue,
            f.netProfit,
            f.grossMargin,
            f.opCashFlow
          )
      );
    });
  }

  if (profile.peers.length > 0) {
    stmts.push(
      db.prepare(`DELETE FROM "IpoPeer" WHERE "ipoId" = ?`).bind(row.id)
    );
    profile.peers.forEach((p, idx) => {
      stmts.push(
        db
          .prepare(
            `INSERT INTO "IpoPeer" ("id", "ipoId", "name", "ticker", "market", "marketCapText", "metricLabel", "metricValue", "metricDisplay", "growthText", "grossMarginText", "diffText", "isTarget", "isAnchor", "sortOrder")
             VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
          )
          .bind(
            genId(),
            row.id,
            p.name,
            p.ticker ?? "",
            p.market ?? "HKEX",
            p.marketCapText ?? "—",
            p.metricLabel ?? "PE(TTM)",
            p.metricValue ?? null,
            p.metricDisplay ?? "—",
            p.growthText ?? "—",
            p.grossMarginText ?? "—",
            p.diffText ?? "",
            p.isTarget ? 1 : 0,
            p.isAnchor ? 1 : 0,
            idx
          )
      );
    });
  }

  await db.batch(stmts);
  const item = await recalculateAndSaveIpo(row.id, {
    useLlm: options.useLlm,
    snapshotNote: "同步 AAStocks 真实招股书财报与港股同业估值并重算 AI",
  });
  return { item, synced: true, profileFound: true };
}

export async function deleteOpinionFromIpo(
  ipoId: string,
  opinionId: string
): Promise<SerializedIpo | null> {
  const db = getDb();
  await db
    .prepare(`DELETE FROM "PublicOpinion" WHERE "id" = ? AND "ipoId" = ?`)
    .bind(opinionId, ipoId)
    .run();
  return recalculateAndSaveIpo(ipoId);
}

export async function refreshPeersAndRecalculate(
  ipoId: string,
  options: { useLlm?: boolean; refreshPeers?: boolean; note?: string } = {}
): Promise<{ item: SerializedIpo | null; refreshedPeers: string[] }> {
  const db = getDb();
  const refreshedPeers: string[] = [];

  if (options.refreshPeers) {
    const peerRes = await db
      .prepare(`SELECT * FROM "IpoPeer" WHERE "ipoId" = ?`)
      .bind(ipoId)
      .all<PeerRow>();
    const peers = peerRes.results || [];

    for (const peer of peers) {
      if (toBool(peer.isTarget) || toBool(peer.isAnchor) || !peer.ticker) continue;
      const quote = await fetchFreeStockQuote(peer.ticker);
      if (!quote) continue;
      const shouldUpdatePe =
        peer.metricLabel.toUpperCase().includes("PE") && quote.peTtm != null;
      if (shouldUpdatePe) {
        await db
          .prepare(
            `UPDATE "IpoPeer" SET "marketCapText" = ?, "metricValue" = ?, "metricDisplay" = ? WHERE "id" = ?`
          )
          .bind(quote.marketCapHKDOrCNY, quote.peTtm, `${quote.peTtm}x`, peer.id)
          .run();
      } else {
        await db
          .prepare(`UPDATE "IpoPeer" SET "marketCapText" = ? WHERE "id" = ?`)
          .bind(quote.marketCapHKDOrCNY, peer.id)
          .run();
      }
      refreshedPeers.push(`${peer.name}(${peer.ticker})`);
    }

    const freshPeers = (
      await db
        .prepare(`SELECT * FROM "IpoPeer" WHERE "ipoId" = ?`)
        .bind(ipoId)
        .all<PeerRow>()
    ).results || [];
    const anchor = freshPeers.find((p) => toBool(p.isAnchor));
    const comps = freshPeers.filter(
      (p) =>
        !toBool(p.isTarget) &&
        !toBool(p.isAnchor) &&
        p.metricValue != null &&
        Number(p.metricValue) > 0
    );
    if (anchor && comps.length > 0 && anchor.metricLabel.toUpperCase().includes("PE")) {
      const avg =
        comps.reduce((acc, p) => acc + Number(p.metricValue ?? 0), 0) / comps.length;
      await db
        .prepare(
          `UPDATE "IpoPeer" SET "metricValue" = ?, "metricDisplay" = ? WHERE "id" = ?`
        )
        .bind(Number(avg.toFixed(1)), `${avg.toFixed(1)}x`, anchor.id)
        .run();
    }
  }

  const item = await recalculateAndSaveIpo(ipoId, {
    useLlm: options.useLlm !== false,
    snapshotNote:
      options.note ||
      (refreshedPeers.length > 0
        ? `刷新 ${refreshedPeers.length} 家同业实时行情并重算 AI 评分`
        : "手动触发 AI 独立量化重算"),
  });

  return { item, refreshedPeers };
}

export async function recalculateAndSaveIpo(
  ipoId: string,
  options: { useLlm?: boolean; snapshotNote?: string } = {}
): Promise<SerializedIpo | null> {
  const current = await getSerializedIpo(ipoId);
  if (!current) return null;

  const quantInput = {
    name: current.name,
    sector: current.sector,
    status: current.status,
    priceMin: current.priceMin,
    priceMax: current.priceMax,
    finalPrice: current.finalPrice,
    raiseAmountHKD: current.raiseAmountHKD,
    marketCapMinHKD: current.marketCapMinHKD,
    marketCapMaxHKD: current.marketCapMaxHKD,
    mechanismType: current.mechanismType,
    marginAmountHKD: current.marginAmountHKD,
    oversubscribed: current.oversubscribed,
    clawbackEstPct: current.clawbackEstPct,
    oneLotWinRate: current.oneLotWinRate,
    cornerstonePct: current.cornerstonePct,
    hasGreenshoe: current.hasGreenshoe,
    oldSharesPct: current.oldSharesPct,
    sponsors: current.sponsors,
    sponsorWinRate: current.sponsorWinRate,
    preIpoDiscountPct: current.preIpoDiscountPct,
    preIpoLockupMonths: current.preIpoLockupMonths,
    recentMarketWinRate: current.recentMarketWinRate,
    hsiTech20dPct: current.hsiTech20dPct,
    concurrentIpos: current.concurrentIpos,
    firstDayReturnPct: current.firstDayReturnPct,
    financials: current.financials,
    peers: current.peers,
    cornerstones: current.cornerstones,
  };

  const quant = runIndependentQuantModel(quantInput);
  const narrative = options.useLlm
    ? await enhanceAiNarrative(quantInput, quant)
    : {
        verdict: quant.verdict,
        strategyAdvice: quant.strategyAdvice,
        invalidationRule: quant.invalidationRule,
        bullPoints: quant.bullPoints,
        bearPoints: quant.bearPoints,
        usedLlm: false,
      };

  const signal = evaluateDivergenceSignal(
    {
      name: current.name,
      status: current.status,
      oversubscribed: current.oversubscribed,
      clawbackEstPct: current.clawbackEstPct,
      cornerstonePct: current.cornerstonePct,
      oldSharesPct: current.oldSharesPct,
      firstDayReturnPct: current.firstDayReturnPct,
    },
    current.publicSummary,
    quant
  );

  const db = getDb();
  const now = Date.now();
  const stmts = [
    db
      .prepare(
        `UPDATE "Ipo" SET
          "aiScore" = ?, "aiGrade" = ?, "aiVerdict" = ?,
          "aiStrategyAdvice" = ?, "aiInvalidationRule" = ?,
          "aiBullPointsJson" = ?, "aiBearPointsJson" = ?,
          "aiDimScoresJson" = ?, "aiModelSource" = ?, "aiUpdatedAt" = ?,
          "signalType" = ?, "signalBadge" = ?, "signalTitle" = ?, "signalDetail" = ?,
          "updatedAt" = ?
         WHERE "id" = ?`
      )
      .bind(
        quant.score,
        quant.grade,
        narrative.verdict,
        narrative.strategyAdvice,
        narrative.invalidationRule,
        JSON.stringify(narrative.bullPoints),
        JSON.stringify(narrative.bearPoints),
        JSON.stringify(quant.dimScores),
        narrative.usedLlm ? "quant+llm" : "quant_rules",
        now,
        signal.signalType,
        signal.signalBadge,
        signal.signalTitle,
        signal.signalDetail,
        now,
        current.id
      ),
  ];

  if (options.snapshotNote) {
    stmts.push(
      db
        .prepare(
          `INSERT INTO "AiRatingSnapshot" ("id", "ipoId", "score", "grade", "oversubscribed", "dimScoresJson", "note", "createdAt")
           VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
        )
        .bind(
          genId(),
          current.id,
          quant.score,
          quant.grade,
          current.oversubscribed,
          JSON.stringify(quant.dimScores),
          options.snapshotNote,
          now
        )
    );
  }

  await db.batch(stmts);
  return getSerializedIpo(current.id);
}

export async function settleListedPerformance(
  ipoId: string,
  greyMarketReturnPct: number | null,
  firstDayReturnPct: number
): Promise<SerializedIpo | null> {
  const current = await getSerializedIpo(ipoId);
  if (!current) return null;

  const db = getDb();
  const now = Date.now();
  const stmts = [
    db
      .prepare(
        `UPDATE "Ipo" SET "status" = 'listed', "statusLabel" = '已上市复盘',
          "greyMarketReturnPct" = ?, "firstDayReturnPct" = ?, "updatedAt" = ?
         WHERE "id" = ?`
      )
      .bind(greyMarketReturnPct, firstDayReturnPct, now, current.id),
  ];

  for (const op of current.opinions) {
    const group = STANCE_META[op.stance]?.group ?? "neutral";
    if (group === "neutral" || op.isHit !== null) continue;
    const isHit =
      (group === "bullish" && firstDayReturnPct > 0) ||
      (group === "bearish" && firstDayReturnPct <= 0);
    const newTotal = op.kol.totalCalls + 1;
    const newWins = op.kol.winCalls + (isHit ? 1 : 0);
    const newRate = Math.round((newWins / newTotal) * 100);

    stmts.push(
      db
        .prepare(`UPDATE "PublicOpinion" SET "isHit" = ? WHERE "id" = ?`)
        .bind(isHit ? 1 : 0, op.id),
      db
        .prepare(
          `UPDATE "KolProfile" SET "totalCalls" = ?, "winCalls" = ?, "winRatePct" = ?, "updatedAt" = ? WHERE "id" = ?`
        )
        .bind(newTotal, newWins, newRate, now, op.kol.id)
    );
  }

  await db.batch(stmts);
  return recalculateAndSaveIpo(current.id, {
    snapshotNote: `上市首日复盘结算（首日 ${firstDayReturnPct >= 0 ? "+" : ""}${firstDayReturnPct}%）`,
  });
}

export async function getBacktestData(): Promise<{
  listedIpos: {
    id: string;
    slug: string;
    code: string;
    name: string;
    sector: string;
    aiScore: number;
    aiGrade: string;
    greyMarketReturnPct: number | null;
    firstDayReturnPct: number | null;
    signalBadge: string;
  }[];
  kolLeaderboard: KolProfileRow[];
}> {
  const db = getDb();
  const [listedRes, kolRes] = await db.batch([
    db.prepare(
      `SELECT "id", "slug", "code", "name", "sector", "aiScore", "aiGrade",
              "greyMarketReturnPct", "firstDayReturnPct", "signalBadge"
       FROM "Ipo"
       WHERE "status" = 'listed'
       ORDER BY "listingDate" DESC`
    ),
    db.prepare(
      `SELECT "id", "name", "platform", "followersText", "profileUrl",
              "totalCalls", "winCalls", "winRatePct"
       FROM "KolProfile"
       ORDER BY "winRatePct" DESC, "totalCalls" DESC
       LIMIT 15`
    ),
  ]);

  return {
    listedIpos: ((listedRes.results ?? []) as Record<string, unknown>[]).map((i) => ({
      id: String(i.id),
      slug: String(i.slug),
      code: String(i.code),
      name: String(i.name),
      sector: String(i.sector),
      aiScore: Number(i.aiScore),
      aiGrade: String(i.aiGrade),
      greyMarketReturnPct:
        i.greyMarketReturnPct != null ? Number(i.greyMarketReturnPct) : null,
      firstDayReturnPct:
        i.firstDayReturnPct != null ? Number(i.firstDayReturnPct) : null,
      signalBadge: String(i.signalBadge || ""),
    })),
    kolLeaderboard: ((kolRes.results ?? []) as Record<string, unknown>[]).map((k) => ({
      id: String(k.id),
      name: String(k.name),
      platform: String(k.platform),
      followersText: String(k.followersText),
      profileUrl: String(k.profileUrl || ""),
      totalCalls: Number(k.totalCalls),
      winCalls: Number(k.winCalls),
      winRatePct: Number(k.winRatePct),
    })),
  };
}
