import { getDb, getWorkerEnv } from "./db";
import { QuantInput, QuantResult } from "./ai-quant";
import { STANCE_META, StanceKey } from "./types";

export interface LlmConfig {
  baseUrl: string;
  apiKey: string;
  model: string;
  configured: boolean;
}

export async function getLlmConfig(): Promise<LlmConfig> {
  const map = new Map<string, string>();
  try {
    const db = getDb();
    const res = await db
      .prepare(
        `SELECT "key", "value" FROM "AppSetting" WHERE "key" IN ('OPENAI_BASE_URL', 'OPENAI_API_KEY', 'OPENAI_MODEL')`
      )
      .all<{ key: string; value: string }>();
    for (const r of res.results || []) {
      map.set(r.key, r.value);
    }
  } catch {
    // fallback to env vars
  }

  const wEnv = getWorkerEnv();
  const baseUrl = (
    map.get("OPENAI_BASE_URL") ||
    wEnv.OPENAI_BASE_URL ||
    process.env.OPENAI_BASE_URL ||
    "https://api.openai.com/v1"
  )
    .trim()
    .replace(/\/+$/, "");
  const apiKey = (
    map.get("OPENAI_API_KEY") ||
    wEnv.OPENAI_API_KEY ||
    process.env.OPENAI_API_KEY ||
    ""
  ).trim();
  const model = (
    map.get("OPENAI_MODEL") ||
    wEnv.OPENAI_MODEL ||
    process.env.OPENAI_MODEL ||
    "gpt-4o-mini"
  ).trim();

  return {
    baseUrl,
    apiKey,
    model,
    configured: apiKey.length > 0,
  };
}

export async function saveLlmConfig(input: {
  baseUrl?: string;
  apiKey?: string;
  model?: string;
}): Promise<LlmConfig> {
  const db = getDb();
  const now = Date.now();
  const stmts = [];
  if (input.baseUrl !== undefined) {
    stmts.push(
      db
        .prepare(
          `INSERT INTO "AppSetting" ("key", "value", "updatedAt") VALUES (?, ?, ?)
           ON CONFLICT("key") DO UPDATE SET "value" = excluded."value", "updatedAt" = excluded."updatedAt"`
        )
        .bind("OPENAI_BASE_URL", input.baseUrl.trim(), now)
    );
  }
  if (input.apiKey !== undefined && !input.apiKey.includes("••••")) {
    stmts.push(
      db
        .prepare(
          `INSERT INTO "AppSetting" ("key", "value", "updatedAt") VALUES (?, ?, ?)
           ON CONFLICT("key") DO UPDATE SET "value" = excluded."value", "updatedAt" = excluded."updatedAt"`
        )
        .bind("OPENAI_API_KEY", input.apiKey.trim(), now)
    );
  }
  if (input.model !== undefined) {
    stmts.push(
      db
        .prepare(
          `INSERT INTO "AppSetting" ("key", "value", "updatedAt") VALUES (?, ?, ?)
           ON CONFLICT("key") DO UPDATE SET "value" = excluded."value", "updatedAt" = excluded."updatedAt"`
        )
        .bind("OPENAI_MODEL", input.model.trim(), now)
    );
  }
  if (stmts.length > 0) {
    await db.batch(stmts);
  }
  return getLlmConfig();
}

function extractJsonBlock(text: string): string {
  const fenced = text.match(/```(?:json)?\s*([\s\S]*?)```/i);
  if (fenced) return fenced[1].trim();
  const start = text.indexOf("{");
  const end = text.lastIndexOf("}");
  if (start !== -1 && end !== -1 && end > start) {
    return text.slice(start, end + 1);
  }
  return text.trim();
}

export async function callOpenAiJson<T>(
  systemPrompt: string,
  userPrompt: string,
  temperature = 0.2
): Promise<{ data: T; model: string } | null> {
  const cfg = await getLlmConfig();
  if (!cfg.configured) return null;

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 30000);
  try {
    const res = await fetch(`${cfg.baseUrl}/chat/completions`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${cfg.apiKey}`,
      },
      body: JSON.stringify({
        model: cfg.model,
        temperature,
        messages: [
          { role: "system", content: systemPrompt },
          { role: "user", content: userPrompt },
        ],
      }),
      signal: controller.signal,
    });

    if (!res.ok) {
      const errText = await res.text().catch(() => "");
      throw new Error(`LLM HTTP ${res.status}: ${errText.slice(0, 200)}`);
    }

    const payload = (await res.json()) as {
      choices?: { message?: { content?: string } }[];
    };
    const content = payload.choices?.[0]?.message?.content;
    if (!content) throw new Error("Empty LLM content");
    const parsed = JSON.parse(extractJsonBlock(content)) as T;
    return { data: parsed, model: cfg.model };
  } finally {
    clearTimeout(timer);
  }
}

export async function testLlmConnection(): Promise<{
  ok: boolean;
  message: string;
  model?: string;
}> {
  const cfg = await getLlmConfig();
  if (!cfg.configured) {
    return {
      ok: false,
      message: "尚未配置 OPENAI_API_KEY。请先在下方填写并保存 OpenAI 兼容接口密钥。",
    };
  }
  try {
    const res = await callOpenAiJson<{ status: string }>(
      'You are a connectivity probe. Reply ONLY with valid JSON: {"status":"ok"}',
      "Ping",
      0
    );
    if (res?.data?.status === "ok") {
      return {
        ok: true,
        message: `连接成功！模型 ${cfg.model}（${cfg.baseUrl}）响应正常。`,
        model: cfg.model,
      };
    }
    return {
      ok: true,
      message: `接口连通（模型 ${cfg.model}），返回已解析。`,
      model: cfg.model,
    };
  } catch (err) {
    return {
      ok: false,
      message: `连接失败：${err instanceof Error ? err.message : String(err)}`,
    };
  }
}

export async function enhanceAiNarrative(
  input: QuantInput,
  quant: QuantResult
): Promise<{
  verdict: string;
  strategyAdvice: string;
  invalidationRule: string;
  bullPoints: string[];
  bearPoints: string[];
  usedLlm: boolean;
}> {
  try {
    const res = await callOpenAiJson<{
      verdict: string;
      strategyAdvice: string;
      invalidationRule: string;
      bullPoints: string[];
      bearPoints: string[];
    }>(
      `你是资深港股IPO独立量化投研分析师。请严格基于系统已计算出的客观量化得分与财务/估值/回拨数据，输出专业、精炼、可执行的中文港股打新独立研判。
严禁编造不存在的数据，严禁参考或提及任何自媒体/大V舆论观点。
只返回合法 JSON，字段为：
{
  "verdict": "10字以内的核心结论，如 谨慎小仓/现金一手 或 推荐申购（高赔率）",
  "strategyAdvice": "50-90字具体仓位与资金策略（如现金多户 vs 几倍融资甲乙组、定价上下限应对）",
  "invalidationRule": "红线证伪条件：明确什么客观数据变化会推翻当前评级（40-70字）",
  "bullPoints": ["看多数据支撑1", "看多数据支撑2"],
  "bearPoints": ["风险扣分项1", "风险扣分项2"]
}`,
      JSON.stringify(
        {
          ipo: {
            name: input.name,
            sector: input.sector,
            priceRange: `${input.priceMin}-${input.priceMax}`,
            raiseAmountHKD: input.raiseAmountHKD,
            mechanismType: input.mechanismType,
            oversubscribed: input.oversubscribed,
            clawbackEstPct: input.clawbackEstPct,
            cornerstonePct: input.cornerstonePct,
            hasGreenshoe: input.hasGreenshoe,
            oldSharesPct: input.oldSharesPct,
            sponsors: input.sponsors,
            sponsorWinRate: input.sponsorWinRate,
            valuationDiffPct: quant.valuationDiffPct,
          },
          quantScore: quant.score,
          quantGrade: quant.grade,
          dimensions: quant.dimScores,
          peers: input.peers,
          financials: input.financials,
        },
        null,
        2
      ),
      0.25
    );

    if (res?.data && res.data.strategyAdvice) {
      return {
        verdict: res.data.verdict || quant.verdict,
        strategyAdvice: res.data.strategyAdvice,
        invalidationRule: res.data.invalidationRule || quant.invalidationRule,
        bullPoints:
          Array.isArray(res.data.bullPoints) && res.data.bullPoints.length > 0
            ? res.data.bullPoints.slice(0, 4)
            : quant.bullPoints,
        bearPoints:
          Array.isArray(res.data.bearPoints) && res.data.bearPoints.length > 0
            ? res.data.bearPoints.slice(0, 4)
            : quant.bearPoints,
        usedLlm: true,
      };
    }
  } catch (err) {
    console.warn("[LLM enhanceAiNarrative fallback]", err);
  }

  return {
    verdict: quant.verdict,
    strategyAdvice: quant.strategyAdvice,
    invalidationRule: quant.invalidationRule,
    bullPoints: quant.bullPoints,
    bearPoints: quant.bearPoints,
    usedLlm: false,
  };
}

export interface ExtractedOpinion {
  author: string;
  platform: string;
  title: string;
  stance: StanceKey;
  stanceLabel: string;
  summary: string[];
  quote: string;
  aiExtractNote: string;
  usedLlm: boolean;
}

function detectPlatform(url: string): string {
  const u = url.toLowerCase();
  if (u.includes("mp.weixin.qq.com")) return "微信公众号";
  if (u.includes("xueqiu.com")) return "雪球";
  if (u.includes("futunn.com")) return "富途牛牛";
  if (u.includes("weibo.com") || u.includes("weibo.cn")) return "微博";
  if (u.includes("eastmoney.com")) return "东财股吧";
  return "公开研报/博客";
}

function heuristicExtractOpinion(
  rawText: string,
  meta: { url?: string; title?: string; author?: string; platform?: string }
): ExtractedOpinion {
  const clean = rawText.replace(/\s+/g, " ").trim();
  const strongBuyRe = /强烈推荐|闭眼冲|满融|上乙头|大肉签|全力申购|重仓打/i;
  const buyRe = /建议申购|推荐申购|现金一手|摸一手|值得参与|可以打|看多|积极认购/i;
  const avoidRe = /建议放弃|不摸|一分钱不打|坚决回避|快跑|直接pass|破发风险大|不参与|放弃申购/i;
  const cautiousRe = /偏空|谨慎偏空|风险大于收益|估值过高不建议/i;

  let stance: StanceKey = "hold";
  if (avoidRe.test(clean)) stance = "avoid";
  else if (strongBuyRe.test(clean)) stance = "strong_buy";
  else if (cautiousRe.test(clean)) stance = "cautious";
  else if (buyRe.test(clean)) stance = "buy";

  const sentences = clean
    .split(/[。！？!\n]/)
    .map((s) => s.trim())
    .filter((s) => s.length >= 10 && s.length <= 120);

  const summary =
    sentences.length >= 2
      ? sentences.slice(0, 3)
      : [clean.slice(0, 80) || "已收录公开原文观点，请点击原文链接核验细节。"];

  const quoteSentence =
    sentences.find((s) => /申购|放弃|估值|基石|回拨|乙头|现金|暗盘|破发/.test(s)) ||
    sentences[0] ||
    clean.slice(0, 90);

  const stanceLabel = STANCE_META[stance].label;
  return {
    author: meta.author || "公开大V作者",
    platform: meta.platform || detectPlatform(meta.url || ""),
    title: meta.title || clean.slice(0, 36) || "港股新股观点点评",
    stance,
    stanceLabel,
    summary,
    quote: `“${quoteSentence}”`,
    aiExtractNote: `规则引擎基于正文关键词匹配完成初筛，归类为「${stanceLabel}」（配置 OpenAI 兼容 API 后可启用深度语义提炼）。`,
    usedLlm: false,
  };
}

export async function extractOpinionFromText(
  rawText: string,
  meta: { url?: string; title?: string; author?: string; platform?: string; ipoName?: string }
): Promise<ExtractedOpinion> {
  try {
    const res = await callOpenAiJson<{
      author?: string;
      platform?: string;
      title?: string;
      stance: StanceKey;
      summary: string[];
      quote: string;
      aiExtractNote: string;
    }>(
      `你是港股打新舆情结构化抽取助手。根据提供的公开文章正文与元信息，提取作者对目标新股的明确打新立场与核心论据。
立场 stance 必须严格五选一：
- "strong_buy": 强烈推荐（满融/乙头/重仓/强烈看好）
- "buy": 建议申购（推荐申购/现金多户摸/偏积极参与）
- "hold": 谨慎观望（中性/视定价决定/可打可不打）
- "cautious": 谨慎偏空（偏向不参与但未绝对否定）
- "avoid": 建议放弃（明确不打/破发风险高/回避）

仅返回合法 JSON：
{
  "author": "作者名（如正文未提则保留原值或写 公开博主）",
  "platform": "微信公众号/雪球/富途牛牛/微博/东财股吧/券商研报 之一",
  "title": "文章标题（35字以内）",
  "stance": "strong_buy|buy|hold|cautious|avoid",
  "summary": ["核心论据1（25-45字）", "核心论据2", "核心论据3"],
  "quote": "摘录原文最具代表性的一句原话（带双引号）",
  "aiExtractNote": "一句话说明为何将该文映射为该立场，便于用户溯源核验"
}`,
      `目标新股：${meta.ipoName || "未指定"}
原始链接：${meta.url || "手工粘贴文本"}
预设标题：${meta.title || ""}
预设作者：${meta.author || ""}
正文内容（截断前5000字）：
${rawText.slice(0, 5000)}`,
      0.1
    );

    if (res?.data && res.data.stance && STANCE_META[res.data.stance]) {
      const stance = res.data.stance;
      return {
        author: res.data.author || meta.author || "公开博主",
        platform: res.data.platform || meta.platform || detectPlatform(meta.url || ""),
        title: res.data.title || meta.title || "港股打新观点分析",
        stance,
        stanceLabel: STANCE_META[stance].label,
        summary:
          Array.isArray(res.data.summary) && res.data.summary.length > 0
            ? res.data.summary.slice(0, 4)
            : ["已通过 LLM 提取核心观点。"],
        quote: res.data.quote || "",
        aiExtractNote: res.data.aiExtractNote || `LLM 语义提取归类为「${STANCE_META[stance].label}」。`,
        usedLlm: true,
      };
    }
  } catch (err) {
    console.warn("[LLM extractOpinion fallback]", err);
  }

  return heuristicExtractOpinion(rawText, meta);
}

export interface ExtractedProspectus {
  name: string;
  enName: string;
  code: string;
  sector: string;
  oneLiner: string;
  businessDetail: string;
  priceMin: number;
  priceMax: number;
  lotSize: number;
  raiseAmountHKD: number;
  cornerstonePct: number;
  sponsors: string;
  hasGreenshoe: boolean;
  oldSharesPct: number;
  revenueMix: { name: string; pct: number }[];
  useOfProceeds: { label: string; pct: number }[];
  financials: {
    period: string;
    revenue: number;
    netProfit: number;
    grossMargin: number;
    opCashFlow: number;
  }[];
  redFlags: { level: "error" | "warning" | "success"; title: string; desc: string }[];
  cornerstones: { name: string; amountHKD: number; pctOfOffer: number; lockupMonths: number; tier: string }[];
  usedLlm: boolean;
}

export async function extractProspectusSummary(pdfText: string): Promise<ExtractedProspectus> {
  const snippet = pdfText.slice(0, 14000);
  try {
    const res = await callOpenAiJson<Omit<ExtractedProspectus, "usedLlm">>(
      `你是港交所招股书速览结构化解析专家。请从招股书文本摘录中提取核心业务、发行参数、近三年财报、基石、募资用途和排雷风控项。
如某字段在摘录中未出现，请给出合理保守默认数值（如 0 或待补充），切勿返回 null 导致解析失败。
只返回合法 JSON：
{
  "name": "公司中文简称",
  "enName": "English Name",
  "code": "如 02699.HK（若未知填 00000.HK）",
  "sector": "所属细分行业",
  "oneLiner": "60-90字一句话看懂主营业务与行业地位",
  "businessDetail": "100字以内商业模式与竞争壁垒补充",
  "priceMin": 10.0,
  "priceMax": 12.0,
  "lotSize": 200,
  "raiseAmountHKD": 10.0,
  "cornerstonePct": 30.0,
  "sponsors": "保荐人名称",
  "hasGreenshoe": true,
  "oldSharesPct": 0,
  "revenueMix": [{"name": "主营业务A", "pct": 70}, {"name": "业务B", "pct": 30}],
  "useOfProceeds": [{"label": "研发投入", "pct": 45}, {"label": "产能与拓展", "pct": 45}, {"label": "营运资金", "pct": 10}],
  "financials": [
    {"period": "2023", "revenue": 5.0, "netProfit": 0.5, "grossMargin": 35.0, "opCashFlow": 0.6},
    {"period": "2024", "revenue": 7.5, "netProfit": 0.9, "grossMargin": 37.5, "opCashFlow": 1.0},
    {"period": "2025", "revenue": 10.2, "netProfit": 1.4, "grossMargin": 39.0, "opCashFlow": 1.6}
  ],
  "redFlags": [
    {"level": "warning", "title": "风险点标题", "desc": "简明风险说明"},
    {"level": "success", "title": "亮点标题", "desc": "简明亮点说明"}
  ],
  "cornerstones": [
    {"name": "基石机构A", "amountHKD": 2.0, "pctOfOffer": 20.0, "lockupMonths": 6, "tier": "industry"}
  ]
}`,
      `招股书文本内容：\n${snippet}`,
      0.1
    );

    if (res?.data && res.data.name) {
      return {
        ...res.data,
        usedLlm: true,
      };
    }
  } catch (err) {
    console.warn("[LLM extractProspectus fallback]", err);
  }

  const codeMatch = snippet.match(/\b0\d{4}\b/);
  const priceMatch = snippet.match(/(\d+(?:\.\d+)?)\s*(?:港元|HK\$)?\s*(?:至|-|~)\s*(\d+(?:\.\d+)?)\s*(?:港元|HK\$)?/);
  const lotMatch = snippet.match(/每手[^\d]{0,8}(\d{2,5})\s*股/);
  const hasOldShares = /旧股|老股|销售股份|出售股东/.test(snippet);
  const hasGreenshoe = /超额配股权|绿鞋|Over-allotment/i.test(snippet);

  return {
    name: "待命名港股新股（招股书初筛）",
    enName: "HKEX IPO Candidate",
    code: codeMatch ? `${codeMatch[0]}.HK` : "09999.HK",
    sector: "待核对行业",
    oneLiner:
      snippet.replace(/\s+/g, " ").slice(0, 120) ||
      "已完成招股书文本提取（配置 OpenAI 兼容 API Key 后可自动深度解析全量财报与基石表）。",
    businessDetail: "规则初筛模式提取结果，建议在下方表单核对发行参数与财报后一键入库。",
    priceMin: priceMatch ? Number(priceMatch[1]) : 10,
    priceMax: priceMatch ? Number(priceMatch[2]) : 12,
    lotSize: lotMatch ? Number(lotMatch[1]) : 200,
    raiseAmountHKD: 10,
    cornerstonePct: 30,
    sponsors: "待核对保荐人",
    hasGreenshoe: hasGreenshoe || true,
    oldSharesPct: hasOldShares ? 15 : 0,
    revenueMix: [{ name: "核心主营业务", pct: 100 }],
    useOfProceeds: [
      { label: "研发与产品升级", pct: 45 },
      { label: "市场扩张与供应链", pct: 45 },
      { label: "一般营运资金", pct: 10 },
    ],
    financials: [
      { period: "2023", revenue: 5.0, netProfit: 0.4, grossMargin: 35.0, opCashFlow: 0.5 },
      { period: "2024", revenue: 7.2, netProfit: 0.8, grossMargin: 37.0, opCashFlow: 0.9 },
      { period: "2025", revenue: 9.8, netProfit: 1.2, grossMargin: 38.5, opCashFlow: 1.3 },
    ],
    redFlags: [
      {
        level: hasOldShares ? "error" : "success",
        title: hasOldShares ? "正文检测到潜在老股/销售股份字样" : "未检测到明显老股发售字样",
        desc: hasOldShares
          ? "请在招股书全球发售章节核实老股套现占比。"
          : "初步文本扫描未发现老股套现提示，仍请结合完整招股书核对。",
      },
      {
        level: "warning",
        title: "当前为离线规则初筛模式",
        desc: "配置 OpenAI 兼容 API 后，系统将自动精读招股书完整财务报表、基石名单与风险红绿灯。",
      },
    ],
    cornerstones: [],
    usedLlm: false,
  };
}
