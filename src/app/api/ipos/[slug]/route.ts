import { NextRequest, NextResponse } from "next/server";
import {
  deleteIpoInDb,
  findIpoRow,
  getSerializedIpo,
  settleListedPerformance,
  updateIpoFieldsInDb,
} from "@/lib/ipo-service";

export async function GET(
  _req: NextRequest,
  context: { params: Promise<{ slug: string }> }
) {
  const { slug } = await context.params;
  const item = await getSerializedIpo(slug);
  if (!item) {
    return NextResponse.json({ error: "未找到对应新股" }, { status: 404 });
  }
  return NextResponse.json({ item });
}

export async function PATCH(
  request: NextRequest,
  context: { params: Promise<{ slug: string }> }
) {
  try {
    const { slug } = await context.params;
    const existing = await findIpoRow(slug);
    if (!existing) {
      return NextResponse.json({ error: "未找到对应新股" }, { status: 404 });
    }

    const body = (await request.json()) as Record<string, unknown>;

    if (body.action === "settle") {
      const firstDay = Number(body.firstDayReturnPct);
      const grey =
        body.greyMarketReturnPct !== undefined && body.greyMarketReturnPct !== ""
          ? Number(body.greyMarketReturnPct)
          : null;
      if (!Number.isFinite(firstDay)) {
        return NextResponse.json({ error: "请提供有效的首日涨跌幅数字" }, { status: 400 });
      }
      const settled = await settleListedPerformance(existing.id, grey, firstDay);
      return NextResponse.json({ item: settled });
    }

    const statusLabelMap: Record<string, string> = {
      open: "招股中",
      upcoming: "待招股",
      grey: "暗盘待上市",
      listed: "已上市复盘",
    };

    const updateData: Record<string, unknown> = {};
    const numericFields = [
      "priceMin",
      "priceMax",
      "finalPrice",
      "lotSize",
      "entryFee",
      "raiseAmountHKD",
      "marketCapMinHKD",
      "marketCapMaxHKD",
      "marginAmountHKD",
      "oversubscribed",
      "clawbackEstPct",
      "oneLotWinRate",
      "cornerstonePct",
      "oldSharesPct",
      "sponsorWinRate",
      "preIpoDiscountPct",
      "preIpoLockupMonths",
      "recentMarketWinRate",
      "hsiTech20dPct",
      "concurrentIpos",
      "greyMarketReturnPct",
      "firstDayReturnPct",
    ];
    for (const f of numericFields) {
      if (body[f] !== undefined) {
        updateData[f] = body[f] === null || body[f] === "" ? null : Number(body[f]);
      }
    }
    const stringFields = [
      "name",
      "enName",
      "sector",
      "status",
      "offerStart",
      "offerEnd",
      "listingDate",
      "mechanismType",
      "mechanismDesc",
      "clawbackDesc",
      "greenshoeDesc",
      "sponsors",
      "prospectusUrl",
      "oneLiner",
      "businessDetail",
    ];
    for (const f of stringFields) {
      if (typeof body[f] === "string") {
        updateData[f] = body[f];
      }
    }
    if (typeof body.hasGreenshoe === "boolean") {
      updateData.hasGreenshoe = body.hasGreenshoe;
      updateData.greenshoeDesc = body.hasGreenshoe ? "有（15%）" : "无绿鞋";
    }
    if (typeof body.status === "string" && statusLabelMap[body.status]) {
      updateData.statusLabel = statusLabelMap[body.status];
    }

    const updated = await updateIpoFieldsInDb(existing.id, updateData, {
      useLlm: body.useLlm === true,
      snapshotNote:
        typeof body.snapshotNote === "string" && body.snapshotNote
          ? body.snapshotNote
          : "更新发行/孖展参数后自动重算 AI 评分",
    });

    return NextResponse.json({ item: updated });
  } catch (err) {
    console.error("PATCH /api/ipos/[slug] error:", err);
    return NextResponse.json(
      { error: `更新失败：${err instanceof Error ? err.message : String(err)}` },
      { status: 500 }
    );
  }
}

export async function DELETE(
  _req: NextRequest,
  context: { params: Promise<{ slug: string }> }
) {
  const { slug } = await context.params;
  const existing = await findIpoRow(slug);
  if (!existing) {
    return NextResponse.json({ error: "未找到对应新股" }, { status: 404 });
  }
  await deleteIpoInDb(existing.id);
  return NextResponse.json({ ok: true });
}
