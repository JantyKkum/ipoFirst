import { NextRequest, NextResponse } from "next/server";
import { findIpoRow, refreshPeersAndRecalculate } from "@/lib/ipo-service";

export async function POST(
  request: NextRequest,
  context: { params: Promise<{ slug: string }> }
) {
  try {
    const { slug } = await context.params;
    const ipo = await findIpoRow(slug);
    if (!ipo) {
      return NextResponse.json({ error: "未找到目标新股" }, { status: 404 });
    }

    const body = (await request.json().catch(() => ({}))) as {
      useLlm?: boolean;
      refreshPeers?: boolean;
      note?: string;
    };

    const { item, refreshedPeers } = await refreshPeersAndRecalculate(ipo.id, {
      useLlm: body.useLlm !== false,
      refreshPeers: Boolean(body.refreshPeers),
      note: body.note,
    });

    return NextResponse.json({
      item,
      refreshedPeers,
      usedLlm: item?.aiModelSource === "quant+llm",
    });
  } catch (err) {
    console.error("POST /api/ipos/[slug]/recalculate error:", err);
    return NextResponse.json(
      { error: `重算失败：${err instanceof Error ? err.message : String(err)}` },
      { status: 500 }
    );
  }
}
