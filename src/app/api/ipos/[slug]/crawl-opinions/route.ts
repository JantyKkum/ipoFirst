import { NextRequest, NextResponse } from "next/server";
import { crawlAndSaveRealOpinions } from "@/lib/ipo-service";

export async function POST(
  request: NextRequest,
  context: { params: Promise<{ slug: string }> }
) {
  try {
    const { slug } = await context.params;
    const body = (await request.json().catch(() => ({}))) as {
      maxItems?: number;
    };
    const maxItems = Math.min(10, Math.max(1, Number(body.maxItems || 8)));

    const result = await crawlAndSaveRealOpinions(slug, { maxItems });
    if (!result.item) {
      return NextResponse.json({ error: "未找到该新股" }, { status: 404 });
    }

    return NextResponse.json({
      item: result.item,
      crawledCount: result.crawledCount,
      addedCount: result.addedCount,
      skippedCount: result.skippedCount,
    });
  } catch (err) {
    console.error("POST /api/ipos/[slug]/crawl-opinions error:", err);
    return NextResponse.json(
      { error: `抓取失败：${err instanceof Error ? err.message : String(err)}` },
      { status: 500 }
    );
  }
}
