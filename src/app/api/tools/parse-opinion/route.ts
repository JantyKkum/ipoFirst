import { NextRequest, NextResponse } from "next/server";
import { fetchWebpageArticle } from "@/lib/market-data";
import { extractOpinionFromText } from "@/lib/llm";

export async function POST(request: NextRequest) {
  try {
    const body = (await request.json()) as {
      url?: string;
      rawText?: string;
      ipoName?: string;
      author?: string;
      platform?: string;
    };

    const url = (body.url || "").trim();
    let rawText = (body.rawText || "").trim();
    let scrapedTitle = "";
    let scrapedAuthor = body.author?.trim() || "";
    let scrapeWarning = "";

    if (url && rawText.length < 30) {
      const scraped = await fetchWebpageArticle(url);
      if (scraped.ok) {
        rawText = scraped.text;
        scrapedTitle = scraped.title;
        if (!scrapedAuthor && scraped.author) scrapedAuthor = scraped.author;
      } else {
        scrapeWarning = scraped.error || "抓取正文受限，请粘贴原文正文";
        if (!rawText) {
          return NextResponse.json(
            {
              error: scrapeWarning,
              needManualText: true,
              scrapedTitle: scraped.title,
              scrapedAuthor: scraped.author,
            },
            { status: 422 }
          );
        }
      }
    }

    if (rawText.length < 15) {
      return NextResponse.json(
        { error: "请提供文章链接或粘贴至少 15 字的大V原文内容" },
        { status: 400 }
      );
    }

    const extracted = await extractOpinionFromText(rawText, {
      url,
      title: scrapedTitle,
      author: scrapedAuthor,
      platform: body.platform?.trim(),
      ipoName: body.ipoName?.trim(),
    });

    return NextResponse.json({
      extracted,
      sourceUrl: url,
      scrapeWarning,
    });
  } catch (err) {
    console.error("POST /api/tools/parse-opinion error:", err);
    return NextResponse.json(
      { error: `解析失败：${err instanceof Error ? err.message : String(err)}` },
      { status: 500 }
    );
  }
}
