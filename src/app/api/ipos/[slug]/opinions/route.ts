import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import {
  addOpinionToIpo,
  deleteOpinionFromIpo,
  findIpoRow,
} from "@/lib/ipo-service";
import { StanceKey } from "@/lib/types";

const createOpinionSchema = z.object({
  author: z.string().min(1),
  platform: z.string().min(1),
  followersText: z.string().optional().default("公开博主"),
  profileUrl: z.string().optional().default(""),
  stance: z.enum(["strong_buy", "buy", "hold", "cautious", "avoid"]),
  title: z.string().min(1),
  summary: z.array(z.string()).default([]),
  quote: z.string().optional().default(""),
  sourceUrl: z.string().optional().default(""),
  aiExtractNote: z.string().optional().default(""),
});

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

    const body = await request.json();
    const parsed = createOpinionSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: "观点字段不完整", details: parsed.error.flatten() },
        { status: 400 }
      );
    }

    const d = parsed.data;
    const res = await addOpinionToIpo(ipo.id, {
      author: d.author.trim(),
      platform: d.platform.trim(),
      followersText: d.followersText,
      profileUrl: d.profileUrl,
      stance: d.stance as StanceKey,
      title: d.title.trim(),
      summary: d.summary,
      quote: d.quote.trim(),
      sourceUrl: d.sourceUrl.trim(),
      aiExtractNote: d.aiExtractNote.trim(),
    });

    return NextResponse.json(res, { status: 201 });
  } catch (err) {
    console.error("POST /api/ipos/[slug]/opinions error:", err);
    return NextResponse.json(
      { error: `保存观点失败：${err instanceof Error ? err.message : String(err)}` },
      { status: 500 }
    );
  }
}

export async function DELETE(
  request: NextRequest,
  context: { params: Promise<{ slug: string }> }
) {
  const { slug } = await context.params;
  const { searchParams } = new URL(request.url);
  const opinionId = searchParams.get("opinionId");
  if (!opinionId) {
    return NextResponse.json({ error: "缺少 opinionId 参数" }, { status: 400 });
  }

  const ipo = await findIpoRow(slug);
  if (!ipo) {
    return NextResponse.json({ error: "未找到目标新股" }, { status: 404 });
  }

  const item = await deleteOpinionFromIpo(ipo.id, opinionId);
  return NextResponse.json({ ok: true, item });
}
