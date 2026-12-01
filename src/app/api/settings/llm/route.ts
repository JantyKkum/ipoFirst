import { NextRequest, NextResponse } from "next/server";
import { getLlmConfig, saveLlmConfig, testLlmConnection } from "@/lib/llm";

function maskKey(key: string): string {
  if (!key) return "";
  if (key.length <= 8) return "••••••••";
  return `${key.slice(0, 4)}••••${key.slice(-4)}`;
}

export async function GET() {
  const cfg = await getLlmConfig();
  return NextResponse.json({
    baseUrl: cfg.baseUrl,
    model: cfg.model,
    configured: cfg.configured,
    apiKeyMasked: maskKey(cfg.apiKey),
  });
}

export async function POST(request: NextRequest) {
  try {
    const body = (await request.json()) as {
      action?: "save" | "test";
      baseUrl?: string;
      apiKey?: string;
      model?: string;
    };

    if (body.action === "test") {
      if (body.baseUrl || body.apiKey || body.model) {
        await saveLlmConfig({
          baseUrl: body.baseUrl,
          apiKey: body.apiKey,
          model: body.model,
        });
      }
      const result = await testLlmConnection();
      return NextResponse.json(result);
    }

    const updated = await saveLlmConfig({
      baseUrl: body.baseUrl,
      apiKey: body.apiKey,
      model: body.model,
    });
    return NextResponse.json({
      ok: true,
      baseUrl: updated.baseUrl,
      model: updated.model,
      configured: updated.configured,
      apiKeyMasked: maskKey(updated.apiKey),
    });
  } catch (err) {
    return NextResponse.json(
      { ok: false, message: err instanceof Error ? err.message : "保存失败" },
      { status: 500 }
    );
  }
}
