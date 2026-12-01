import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import {
  createIpoInDb,
  findIpoRow,
  getAllSerializedIpos,
} from "@/lib/ipo-service";

const createIpoSchema = z.object({
  code: z.string().min(3),
  name: z.string().min(1),
  enName: z.string().optional().default(""),
  sector: z.string().min(1).default("港股新股"),
  status: z.enum(["open", "upcoming", "grey", "listed"]).default("open"),
  offerStart: z.string().optional().default(""),
  offerEnd: z.string().optional().default(""),
  allotmentDate: z.string().optional().default(""),
  greyMarketDate: z.string().optional().default(""),
  listingDate: z.string().optional().default(""),
  priceMin: z.coerce.number().positive().default(10),
  priceMax: z.coerce.number().positive().default(12),
  finalPrice: z.coerce.number().positive().nullable().optional(),
  lotSize: z.coerce.number().int().positive().default(200),
  entryFee: z.coerce.number().positive().optional(),
  raiseAmountHKD: z.coerce.number().positive().default(10),
  marketCapMinHKD: z.coerce.number().positive().optional(),
  marketCapMaxHKD: z.coerce.number().positive().optional(),
  mechanismType: z.enum(["A", "B", "legacy"]).default("A"),
  mechanismDesc: z.string().optional(),
  marginAmountHKD: z.coerce.number().min(0).default(0),
  oversubscribed: z.coerce.number().min(0).default(1),
  clawbackEstPct: z.coerce.number().min(0).max(60).default(10),
  clawbackDesc: z.string().optional(),
  oneLotWinRate: z.coerce.number().min(1).max(100).default(25),
  cornerstonePct: z.coerce.number().min(0).max(95).default(30),
  hasGreenshoe: z.boolean().default(true),
  oldSharesPct: z.coerce.number().min(0).max(100).default(0),
  sponsors: z.string().optional().default("待补充保荐人"),
  sponsorWinRate: z.coerce.number().min(0).max(100).default(65),
  preIpoDiscountPct: z.coerce.number().nullable().optional(),
  preIpoLockupMonths: z.coerce.number().int().min(0).default(6),
  prospectusUrl: z.string().optional().default(""),
  oneLiner: z.string().min(1).default("港股新股标的信息速览"),
  businessDetail: z.string().optional().default(""),
  financialUnit: z.string().optional().default("亿元人民币"),
  revenueMix: z
    .array(z.object({ name: z.string(), pct: z.coerce.number() }))
    .optional()
    .default([]),
  useOfProceeds: z
    .array(z.object({ label: z.string(), pct: z.coerce.number() }))
    .optional()
    .default([]),
  redFlags: z
    .array(
      z.object({
        level: z.enum(["error", "warning", "success"]),
        title: z.string(),
        desc: z.string(),
      })
    )
    .optional()
    .default([]),
  financials: z
    .array(
      z.object({
        period: z.string(),
        revenue: z.coerce.number(),
        netProfit: z.coerce.number(),
        grossMargin: z.coerce.number(),
        opCashFlow: z.coerce.number(),
      })
    )
    .optional()
    .default([]),
  peers: z
    .array(
      z.object({
        name: z.string(),
        ticker: z.string().optional().default(""),
        market: z.string().optional().default("HKEX"),
        marketCapText: z.string().optional().default("—"),
        metricLabel: z.string().optional().default("PE(TTM)"),
        metricValue: z.coerce.number().nullable().optional(),
        metricDisplay: z.string().optional().default("—"),
        growthText: z.string().optional().default("—"),
        grossMarginText: z.string().optional().default("—"),
        diffText: z.string().optional().default(""),
        isTarget: z.boolean().optional().default(false),
        isAnchor: z.boolean().optional().default(false),
      })
    )
    .optional()
    .default([]),
  cornerstones: z
    .array(
      z.object({
        name: z.string(),
        amountHKD: z.coerce.number(),
        pctOfOffer: z.coerce.number(),
        lockupMonths: z.coerce.number().int().default(6),
        tier: z.string().default("domestic"),
      })
    )
    .optional()
    .default([]),
  useLlm: z.boolean().optional().default(false),
});

export async function GET(request: NextRequest) {
  try {
    const { searchParams } = new URL(request.url);
    const status = searchParams.get("status");
    const q = searchParams.get("q")?.trim().toLowerCase();
    const onlyDivergence = searchParams.get("divergence") === "true";

    let items = await getAllSerializedIpos();
    if (status && status !== "all") {
      items = items.filter((i) => i.status === status);
    }
    if (onlyDivergence) {
      items = items.filter((i) => i.signalType.startsWith("divergence"));
    }
    if (q) {
      items = items.filter((i) =>
        `${i.name} ${i.code} ${i.sector} ${i.enName}`.toLowerCase().includes(q)
      );
    }

    return NextResponse.json({ items });
  } catch (err) {
    console.error("GET /api/ipos error:", err);
    return NextResponse.json({ error: "读取新股列表失败" }, { status: 500 });
  }
}

export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    const parsed = createIpoSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: "参数校验失败", details: parsed.error.flatten() },
        { status: 400 }
      );
    }
    const d = parsed.data;
    const rawCode = d.code.trim().toUpperCase();
    const code = rawCode.endsWith(".HK") ? rawCode : `${rawCode.padStart(5, "0")}.HK`;
    const slug = code.replace(".HK", "");

    const existing = await findIpoRow(slug);
    if (existing) {
      return NextResponse.json(
        { error: `股票代码 ${code} 已存在，请勿重复创建` },
        { status: 409 }
      );
    }

    const statusLabelMap: Record<string, string> = {
      open: "招股中",
      upcoming: "待招股",
      grey: "暗盘待上市",
      listed: "已上市复盘",
    };
    const entryFee = d.entryFee ?? Number((d.priceMax * d.lotSize * 1.01007).toFixed(2));
    const marketCapMinHKD = d.marketCapMinHKD ?? Number((d.raiseAmountHKD * 6).toFixed(1));
    const marketCapMaxHKD =
      d.marketCapMaxHKD ?? Number((marketCapMinHKD * (d.priceMax / d.priceMin)).toFixed(1));

    const timeline = [
      {
        step: "开始招股",
        date: d.offerStart || "待定",
        state: (d.status === "upcoming" ? "upcoming" : "done") as "done" | "active" | "upcoming",
      },
      {
        step: "截止认购",
        date: d.offerEnd || "待定",
        state: (d.status === "open" ? "active" : d.status === "upcoming" ? "upcoming" : "done") as
          | "done"
          | "active"
          | "upcoming",
      },
      {
        step: "暗盘交易",
        date: d.greyMarketDate || "待定",
        state: (d.status === "grey" ? "active" : d.status === "listed" ? "done" : "upcoming") as
          | "done"
          | "active"
          | "upcoming",
      },
      {
        step: "港交所挂牌",
        date: d.listingDate || "待定",
        state: (d.status === "listed" ? "done" : "upcoming") as "done" | "active" | "upcoming",
      },
    ];

    const item = await createIpoInDb(
      {
        code,
        slug,
        name: d.name,
        enName: d.enName,
        sector: d.sector,
        status: d.status,
        statusLabel: statusLabelMap[d.status] ?? "招股中",
        offerStart: d.offerStart,
        offerEnd: d.offerEnd,
        allotmentDate: d.allotmentDate,
        greyMarketDate: d.greyMarketDate,
        listingDate: d.listingDate,
        priceMin: d.priceMin,
        priceMax: d.priceMax,
        finalPrice: d.finalPrice ?? null,
        lotSize: d.lotSize,
        entryFee,
        raiseAmountHKD: d.raiseAmountHKD,
        marketCapMinHKD,
        marketCapMaxHKD,
        mechanismType: d.mechanismType,
        mechanismDesc:
          d.mechanismDesc ||
          (d.mechanismType === "B"
            ? `机制B（固定公开${d.clawbackEstPct}%，无强制回拨）`
            : `机制A（预计回拨${d.clawbackEstPct}%）`),
        marginAmountHKD: d.marginAmountHKD,
        oversubscribed: d.oversubscribed,
        clawbackEstPct: d.clawbackEstPct,
        clawbackDesc: d.clawbackDesc || `${d.clawbackEstPct}%`,
        oneLotWinRate: d.oneLotWinRate,
        cornerstonePct: d.cornerstonePct,
        hasGreenshoe: d.hasGreenshoe,
        oldSharesPct: d.oldSharesPct,
        sponsors: d.sponsors,
        sponsorWinRate: d.sponsorWinRate,
        preIpoDiscountPct: d.preIpoDiscountPct ?? null,
        preIpoLockupMonths: d.preIpoLockupMonths,
        prospectusUrl: d.prospectusUrl,
        oneLiner: d.oneLiner,
        businessDetail: d.businessDetail,
        financialUnit: d.financialUnit,
        revenueMix: d.revenueMix,
        useOfProceeds: d.useOfProceeds,
        redFlags: d.redFlags,
        timeline,
        financials: d.financials,
        peers: d.peers,
        cornerstones: d.cornerstones,
      },
      { useLlm: d.useLlm, snapshotNote: "新建标的初始 AI 6维独立评估" }
    );

    return NextResponse.json({ item }, { status: 201 });
  } catch (err) {
    console.error("POST /api/ipos error:", err);
    return NextResponse.json(
      { error: `创建新股失败：${err instanceof Error ? err.message : String(err)}` },
      { status: 500 }
    );
  }
}
