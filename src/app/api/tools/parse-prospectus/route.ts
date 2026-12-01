import { NextRequest, NextResponse } from "next/server";
import { extractText, getDocumentProxy } from "unpdf";
import { extractProspectusSummary } from "@/lib/llm";

export async function POST(request: NextRequest) {
  try {
    const contentType = request.headers.get("content-type") || "";
    let extractedRawText = "";
    let totalPages = 0;

    if (contentType.includes("multipart/form-data")) {
      const formData = await request.formData();
      const file = formData.get("file");
      const pastedText = formData.get("rawText");

      if (file && file instanceof File) {
        const arrayBuf = await file.arrayBuffer();
        const uint8 = new Uint8Array(arrayBuf);
        const pdf = await getDocumentProxy(uint8);
        totalPages = pdf.numPages;
        // Extract text from PDF (for huge prospectuses, mergeText gets clean text)
        const result = await extractText(pdf, { mergePages: true });
        extractedRawText = typeof result.text === "string" ? result.text : "";
      } else if (typeof pastedText === "string" && pastedText.trim().length > 20) {
        extractedRawText = pastedText.trim();
      }
    } else {
      const body = (await request.json().catch(() => ({}))) as { rawText?: string };
      extractedRawText = (body.rawText || "").trim();
    }

    if (extractedRawText.length < 30) {
      return NextResponse.json(
        { error: "未能提取到有效文本内容（请上传含可选中文字的招股书 PDF，或直接粘贴招股书概要正文）" },
        { status: 400 }
      );
    }

    const summary = await extractProspectusSummary(extractedRawText);
    return NextResponse.json({
      summary,
      meta: {
        totalPages,
        extractedChars: extractedRawText.length,
        usedLlm: summary.usedLlm,
      },
    });
  } catch (err) {
    console.error("POST /api/tools/parse-prospectus error:", err);
    return NextResponse.json(
      { error: `招股书解析失败：${err instanceof Error ? err.message : String(err)}` },
      { status: 500 }
    );
  }
}
