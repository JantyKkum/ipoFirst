import { NextRequest, NextResponse } from "next/server";
import { fetchFreeHkIpoList } from "@/lib/market-data";
import {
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
      listingDate?: string;
      oversubscribed?: number | null;
      firstDayReturnPct?: number | null;
      status?: "open" | "upcoming" | "listed";
    };

    if (!body.code || !body.name) {
      return NextResponse.json({ error: "缺少股票代码或名称" }, { status: 400 });
    }

    const exists = await findIpoRow(body.slug || body.code);
    if (exists) {
      return NextResponse.json({ error: `${body.code} 已在本地库中` }, { status: 409 });
    }

    const status = body.status || "open";
    const statusLabelMap: Record<string, string> = {
      open: "招股中",
      upcoming: "待招股",
      listed: "已上市复盘",
    };
    const priceMin = Number(body.priceMin || body.issuePrice || 10);
    const priceMax = Number(body.priceMax || body.issuePrice || priceMin);
    const lotSize = Number(body.lotSize || 200);
    const entryFee = Number(body.entryFee || Math.round(priceMax * lotSize * 1.01007));

    const item = await createIpoInDb(
      {
        code: body.code,
        slug: body.slug,
        name: body.name,
        enName: "",
        sector: body.industry || "港股新股",
        status,
        statusLabel: statusLabelMap[status] || "招股中",
        offerStart: body.offerStart || "",
        offerEnd: body.offerEnd || "",
        listingDate: body.listingDate || "",
        priceMin,
        priceMax,
        finalPrice: body.issuePrice ?? null,
        lotSize,
        entryFee,
        raiseAmountHKD: 8.0,
        marketCapMinHKD: 45.0,
        marketCapMaxHKD: 55.0,
        mechanismType: "A",
        mechanismDesc: "机制A（待核对招股书回拨细则）",
        oversubscribed: body.oversubscribed ?? 5.0,
        clawbackEstPct: 10,
        clawbackDesc: "待核对",
        oneLotWinRate: 25,
        cornerstonePct: 30,
        hasGreenshoe: true,
        greenshoeDesc: "有（待核对）",
        sponsors: "待补充保荐人",
        sponsorWinRate: 65,
        firstDayReturnPct: body.firstDayReturnPct ?? null,
        oneLiner: `${body.name}（${body.code}）来自 AAStocks 免费港股新股频道同步，所属行业：${body.industry || "港股新股"}。建议在后台上传招股书 PDF 一键补全财报与基石信息。`,
        timeline: [
          { step: "开始招股", date: body.offerStart || "待定", state: "done" },
          {
            step: "截止认购",
            date: body.offerEnd || "待定",
            state: status === "open" ? "active" : "done",
          },
          {
            step: "港交所挂牌",
            date: body.listingDate || "待定",
            state: status === "listed" ? "done" : "upcoming",
          },
        ],
        redFlags: [
          {
            level: "warning",
            title: "来自公开日历自动导入",
            desc: "请在后台补充招股书财报、可比同行估值与基石比例，以获得最精准的 AI 6维独立评级。",
          },
        ],
      },
      { snapshotNote: "从免费港股新股中心一键导入并初始化评分" }
    );

    return NextResponse.json({ item }, { status: 201 });
  } catch (err) {
    console.error("POST /api/tools/sync-free-ipos error:", err);
    return NextResponse.json(
      { error: `导入失败：${err instanceof Error ? err.message : String(err)}` },
      { status: 500 }
    );
  }
}
