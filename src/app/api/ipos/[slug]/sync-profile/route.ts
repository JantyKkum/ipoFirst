import { NextRequest, NextResponse } from "next/server";
import { syncRealProfileFromAAStocks } from "@/lib/ipo-service";

export async function POST(
  request: NextRequest,
  context: { params: Promise<{ slug: string }> }
) {
  try {
    const { slug } = await context.params;
    const body = (await request.json().catch(() => ({}))) as {
      useLlm?: boolean;
    };

    const result = await syncRealProfileFromAAStocks(slug, {
      useLlm: body.useLlm !== false,
    });
    if (!result.item) {
      return NextResponse.json({ error: "未找到该新股" }, { status: 404 });
    }

    return NextResponse.json(result);
  } catch (err) {
    console.error("POST /api/ipos/[slug]/sync-profile error:", err);
    return NextResponse.json(
      { error: `同步失败：${err instanceof Error ? err.message : String(err)}` },
      { status: 500 }
    );
  }
}
