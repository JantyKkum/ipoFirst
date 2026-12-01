import { NextRequest, NextResponse } from "next/server";
import {
  fetchFreeHkIpoList,
  fetchRealIpoFullProfile,
} from "@/lib/market-data";
import {
  buildRealDataRedFlags,
  crawlAndSaveRealOpinions,
  createIpoInDb,
  findIpoRow,
  getExistingIpoCodeSet,
} from "@/lib/ipo-service";

export async function GET() {
  try {
    const [feed, existingSet] = await Promise.all([
      fetchFreeHkIpoList(20),
      getExistingIpoCodeSet(),
    ]);

    const items = feed.items.map((item) => ({
      ...item,
      alreadyImported: existingSet.has(item.code) || existingSet.has(item.slug),
    }));

    return NextResponse.json({
      items,
      source: feed.source,
      error: feed.error,
    });
  } catch (err) {
    return NextResponse.json(
      { items: [], error: err instanceof Error ? err.message : "同步失败" },
      { status: 500 }
    );
  }
}

export async function POST(request: NextRequest) {
  try {
    const body = (await request.json()) as {
      code: string;
      slug: string;
      name: string;
      industry?: string;
      priceMin?: number;
      priceMax?: number;
      issuePrice?: number | null;
      lotSize?: number;
      entryFee?: number;
      offerStart?: string;
      offerEnd?: string;
      greyMarketDate?: string;
      listingDate?: string;
      marginAmountHKD?: number | null;
      oversubscribed?: number | null;
      oneLotWinRate?: number | null;
      cornerstonePct?: number | null;
      hasGreenshoe?: boolean;
      greenshoeDesc?: string;
      mechanismType?: "A" | "B" | "legacy";
      mechanismDesc?: string;
      clawbackEstPct?: number | null;
      clawbackDesc?: string;
      greyMarketReturnPct?: number | null;
      firstDayReturnPct?: number | null;
      status?: "open" | "upcoming" | "listed";
      crawlOpinions?: boolean;
    };

    if (!body.code || !body.name) {
      return NextResponse.json({ error: "缺少股票代码或名称" }, { status: 400 });
    }

    const slug = (body.slug || body.code.replace(".HK", "")).padStart(5, "0");
    const exists = await findIpoRow(slug);
    if (exists) {
      return NextResponse.json({ error: `${body.code} 已在数据库中` }, { status: 409 });
    }

    // Pull full real prospectus overview, 3-year financials, sponsors & HKEX peer table from AAStocks
    const profile = await fetchRealIpoFullProfile(slug, body.name);

    const status = body.status || "open";
    const statusLabelMap: Record<string, string> = {
      open: "招股中",
      upcoming: "待招股",
      listed: "已上市复盘",
    };

    const priceMin = Number(
      profile?.priceMin || body.priceMin || body.issuePrice || 10
    );
    const priceMax = Number(
      profile?.priceMax || body.priceMax || body.issuePrice || priceMin
    );
    const lotSize = Number(profile?.lotSize || body.lotSize || 100);
    const entryFee = Number(
      body.entryFee ||
        profile?.entryFee ||
        Math.round(priceMax * lotSize * 1.01007)
    );

    const mechanismType = body.mechanismType || profile?.mechanismType || "A";
    const clawbackEstPct =
      body.clawbackEstPct ?? profile?.clawbackEstPct ?? 10;
    const mechanismDesc =
      body.mechanismDesc ||
      profile?.mechanismDesc ||
      (mechanismType === "B"
        ? `机制B（固定公开发售 ${clawbackEstPct}%，无回拨）`
        : `机制A（公开回拨上限 ${clawbackEstPct}%）`);
    const clawbackDesc =
      body.clawbackDesc ||
      profile?.clawbackDesc ||
      (mechanismType === "B" ? `固定 ${clawbackEstPct}%（无强制回拨）` : `${clawbackEstPct}%`);

    const hasGreenshoe = body.hasGreenshoe ?? true;
    const greenshoeDesc =
      body.greenshoeDesc ||
      (hasGreenshoe ? "有（15%超额配股权）" : "无绿鞋");
    const cornerstonePct = body.cornerstonePct ?? 0;

    const offerStart = profile?.offerStart || body.offerStart || "";
    const offerEnd = profile?.offerEnd || body.offerEnd || "";
    const allotmentDate = profile?.allotmentDate || "";
    const greyMarketDate = profile?.greyMarketDate || body.greyMarketDate || "";
    const listingDate = profile?.listingDate || body.listingDate || "";

    const redFlags = profile
      ? buildRealDataRedFlags(profile, { hasGreenshoe, cornerstonePct })
      : [
          {
            level: "warning" as const,
            title: "来自 AAStocks 公开日历同步",
            desc: "可点击「同步AAStocks财报」或上传招股书 PDF 补全财报与基石细节。",
          },
        ];

    const created = await createIpoInDb(
      {
        code: `${slug}.HK`,
        slug,
        name: body.name,
        enName: "",
        sector: profile?.sector || body.industry || "港股新股",
        status,
        statusLabel: statusLabelMap[status] || "招股中",
        offerStart,
        offerEnd,
        allotmentDate,
        greyMarketDate,
        listingDate,
        priceMin,
        priceMax,
        finalPrice: body.issuePrice ?? (priceMin === priceMax ? priceMin : null),
        lotSize,
        entryFee,
        raiseAmountHKD: profile?.raiseAmountHKD || 4.0,
        marketCapMinHKD: profile?.marketCapMinHKD || 30.0,
        marketCapMaxHKD: profile?.marketCapMaxHKD || 35.0,
        mechanismType,
        mechanismDesc,
        marginAmountHKD: body.marginAmountHKD ?? 0,
        oversubscribed: body.oversubscribed ?? 1,
        clawbackEstPct,
        clawbackDesc,
        oneLotWinRate: body.oneLotWinRate ?? 15,
        cornerstonePct,
        hasGreenshoe,
        greenshoeDesc,
        oldSharesPct: 0,
        sponsors: profile?.sponsors || "待核对保荐人",
        sponsorWinRate: profile?.sponsorWinRate || 70,
        prospectusUrl:
          profile?.prospectusUrl ||
          `https://www.aastocks.com/sc/stocks/market/ipo/upcomingipo/company-summary?symbol=${slug}`,
        oneLiner:
          profile?.oneLiner ||
          `${body.name}（${slug}.HK）所属 ${body.industry || "港股新股"} 赛道，数据同步自 AAStocks 港股新股中心。`,
        businessDetail: profile?.businessDetail || "",
        financialUnit: profile?.financialUnit || "亿元人民币",
        firstDayReturnPct: body.firstDayReturnPct ?? null,
        financials: profile?.financials || [],
        peers: profile?.peers || [],
        timeline: [
          { step: "开始招股", date: offerStart || "已启动", state: "done" },
          {
            step: "截止认购",
            date: offerEnd || "待定",
            state: status === "open" ? "active" : "done",
          },
          {
            step: "公布中签",
            date: allotmentDate || "待定",
            state: status === "listed" ? "done" : "upcoming",
          },
          {
            step: "暗盘交易",
            date: greyMarketDate || "待定",
            state: status === "listed" ? "done" : "upcoming",
          },
          {
            step: "港交所挂牌",
            date: listingDate || "待定",
            state: status === "listed" ? "done" : "upcoming",
          },
        ],
        redFlags,
      },
      {
        snapshotNote: profile
          ? "同步 AAStocks 真实招股书财报、港股同业估值并初始化 AI 评分"
          : "从免费港股新股中心导入并初始化评分",
      }
    );

    // Immediately crawl real public KOL opinions from EastMoney 财富号 & 财经媒体专栏
    let finalItem = created;
    let crawledCount = 0;
    let addedCount = 0;
    if (body.crawlOpinions !== false) {
      try {
        const crawlRes = await crawlAndSaveRealOpinions(created.id, {
          maxItems: 8,
        });
        if (crawlRes.item) finalItem = crawlRes.item;
        crawledCount = crawlRes.crawledCount;
        addedCount = crawlRes.addedCount;
      } catch (crawlErr) {
        console.warn("[sync-free-ipos crawl opinions warn]", crawlErr);
      }
    }

    return NextResponse.json(
      {
        item: finalItem,
        profileSynced: Boolean(profile),
        crawledCount,
        addedCount,
      },
      { status: 201 }
    );
  } catch (err) {
    console.error("POST /api/tools/sync-free-ipos error:", err);
    return NextResponse.json(
      { error: `导入失败：${err instanceof Error ? err.message : String(err)}` },
      { status: 500 }
    );
  }
}
