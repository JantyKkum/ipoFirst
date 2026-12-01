import { NextResponse } from "next/server";
import { getBacktestData } from "@/lib/ipo-service";

export async function GET() {
  try {
    const data = await getBacktestData();
    return NextResponse.json({
      listedCount: data.listedIpos.length,
      listedIpos: data.listedIpos,
      kolLeaderboard: data.kolLeaderboard,
    });
  } catch (err) {
    console.error("GET /api/backtest error:", err);
    return NextResponse.json({ error: "读取回测数据失败" }, { status: 500 });
  }
}
