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
  if (u.includes("caifuhao.eastmoney.com") || u.includes("guba.eastmoney.com")) {
    return "东方财富财富号";
  }
  if (u.includes("eastmoney.com")) return "东方财富资讯";
  return "公开研报/博客";
}

function stripBoilerplate(rawText: string): string {
  return rawText
    .replace(/免责声明[\s\S]*$/i, "")
    .replace(/看到这里[，,]?点个赞[\s\S]*$/i, "")
    .replace(/您的点赞和推荐[\s\S]*$/i, "")
    .replace(/和鱼叔一起[\s\S]*$/i, "")
    .replace(/本文仅为[\s\S]{0,140}(?:破发可能|仅供参考|投资建议)[。！!]?/g, "")
    .replace(/（来源：[^）]{1,40}）\s*\[点击查看原文\]/g, "")
    .replace(/\[点击查看原文\]/g, "")
    .replace(/邀您观看[：:]?/g, "")
    .replace(/追加内容\s*本文作者可以追加内容哦/g, "")
    .replace(/\$[^$]{1,30}\$/g, " ")
    .replace(/#[^#\s]{1,30}#?/g, " ")
    .replace(/@[\u4e00-\u9fa5A-Za-z0-9_-]{1,24}/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function heuristicExtractOpinion(
  rawText: string,
  meta: { url?: string; title?: string; author?: string; platform?: string }
): ExtractedOpinion {
  const clean = stripBoilerplate(rawText);
  // Strip rating-scale legends like "（拿命干>满仓干>梭哈>偷鸡>放弃）" before keyword matching
  const withoutLegend = clean.replace(
    /[（(][^）)]{0,40}(?:>|＞)[^）)]{0,40}[）)]/g,
    ""
  );
  const titleText = (meta.title || "").trim();
  const tailText = withoutLegend.slice(Math.max(0, withoutLegend.length - 1600));
  const verdictZone = `${titleText}。${tailText}`;

  let stance: StanceKey = "hold";
  let matchedReason = "";

  // 1. Check explicit HK IPO KOL rating syntax first (e.g. 郭二侠说财 / 龙龟投资 / 每天打个新)
  const explicitRatingMatch = withoutLegend.match(
    /新股评级[是为：:\s]*([拿命干满仓干梭哈偷鸡放弃谨慎申购观望]+)/
  );
  const longguiMatch = withoutLegend.match(
    /龙龟评级[是为：:\s]*(深红|浅红|红|白|浅绿|绿)/
  );
  const starMatches = Array.from(
    withoutLegend.matchAll(/打新指数[：:\s]*([★☆]+(?:[-~至][★☆]+)?|\d(?:\.\d)?星)/g)
  );
  const lastStarRating =
    starMatches.length > 0 ? starMatches[starMatches.length - 1][1] : null;

  if (explicitRatingMatch) {
    const val = explicitRatingMatch[1];
    if (/拿命干|满仓干|梭哈/.test(val)) {
      stance = "strong_buy";
      matchedReason = `作者明确给出「${val}」高评级`;
    } else if (/放弃/.test(val)) {
      stance = "avoid";
      matchedReason = `作者明确给出「${val}」评级`;
    } else if (/偷鸡|观望|谨慎/.test(val)) {
      stance = "hold";
      matchedReason = `作者明确给出「${val}」轻仓博弈评级`;
    } else {
      stance = "buy";
      matchedReason = `作者明确给出「${val}」偏积极评级`;
    }
  } else if (longguiMatch) {
    const color = longguiMatch[1];
    if (color === "深红") {
      stance = "strong_buy";
      matchedReason = `作者给出「龙龟评级：${color}」（积极申购）`;
    } else if (color === "红" || color === "浅红") {
      stance = "buy";
      matchedReason = `作者给出「龙龟评级：${color}」（偏积极申购）`;
    } else if (color === "白") {
      stance = "hold";
      matchedReason = `作者给出「龙龟评级：${color}」（中性拼运气）`;
    } else {
      stance = "avoid";
      matchedReason = `作者给出「龙龟评级：${color}」（建议放弃）`;
    }
  } else if (lastStarRating) {
    if (lastStarRating.includes("★★★★★") || /4\.5|5星/.test(lastStarRating)) {
      stance = "strong_buy";
    } else if (
      lastStarRating.includes("★★★★") ||
      lastStarRating.includes("★★★-★★★★") ||
      /3\.5|4星/.test(lastStarRating)
    ) {
      stance = "buy";
    } else if (lastStarRating.includes("★★★") || /3星/.test(lastStarRating)) {
      stance = "hold";
    } else if (lastStarRating.includes("★★") || /2星/.test(lastStarRating)) {
      stance = "cautious";
    } else {
      stance = "avoid";
    }
    matchedReason = `作者文末给出「打新指数：${lastStarRating}」`;
  } else {
    const avoidRe =
      /建议放弃|一分钱不打|坚决回避|直接pass|破发风险大|放弃申购|放弃治疗|坚决不打|不申购|彻底放弃/i;
    const strongBuyRe =
      /强烈推荐|闭眼冲|满融|上乙头|大肉签|全力申购|重仓打|无脑冲/i;
    const explicitBuyRe =
      /值得博一下|值得博弈|准备摸一下|建议申购|推荐申购|现金一手|摸一手|值得参与|可以打|积极认购|性价比十分突出|明显的估值洼地|领跑同期新股|稀缺盈利标的|难得.{0,6}两头都占|诚意满满|积极信号|定价留出的余地/i;
    const holdRe =
      /安全垫不算厚|下限还OK|上限略贵|估值并不算特别便宜|谨慎观望|可打可不打|适合情绪博弈|全员抽奖|中性区间/i;
    const cautiousRe =
      /偏空|谨慎偏空|风险大于收益|估值过高不建议|敢冲吗|尸体还凉|有点虚|创上市新低|跌超\d+%|跌逾两成|首日大跌|机构只给了[0-3](?:\.\d+)?倍|累亏|连亏三年|赚的不是饺子钱|先分掉|单店经营效率呈下降/i;

    if (avoidRe.test(verdictZone)) {
      stance = "avoid";
      matchedReason = "正文/结论出现明确回避或放弃信号";
    } else if (strongBuyRe.test(verdictZone)) {
      stance = "strong_buy";
      matchedReason = "正文/结论出现强烈看多申购信号";
    } else if (explicitBuyRe.test(verdictZone)) {
      stance = "buy";
      matchedReason = "正文/结论偏向积极参与或估值性价比认可";
    } else if (cautiousRe.test(verdictZone)) {
      stance = "cautious";
      matchedReason = "正文/结论重点提示估值、机构冷淡或行业破发风险";
    } else if (holdRe.test(verdictZone)) {
      stance = "hold";
      matchedReason = "正文/结论认为具备博弈题材但安全垫偏薄，建议中性观望";
    } else if (/看多|亮点|增长|龙头|盈利|稀缺/.test(titleText)) {
      stance = "buy";
      matchedReason = "文章主基调偏正面分析基本面与赛道稀缺性";
    } else {
      stance = "hold";
      matchedReason = "文章以客观拆解招股书与多空权衡为主";
    }
  }

  const isNoiseSentence = (s: string) =>
    /免责声明|不构成|投资建议|点个赞|风险自担|甲乙组甲乙中签率|一、招股信息|二、公司概况|基本情况：|数据来源：招股书|最终解释权/.test(
      s
    );

  const sentences = withoutLegend
    .split(/[。！？!\n]/)
    .map((s) => s.trim())
    .filter((s) => s.length >= 16 && s.length <= 130 && !isNoiseSentence(s));

  const keywordRe =
    /评级|打新指数|值得|准备摸|放弃|安全垫|估值|市盈率|PE|PS|基石|绿鞋|回拨|机制B|孖展|超购|中签率|破发|毛利|净利|亏损|门店|订单|现金流/;

  const tailSentences = sentences.slice(Math.floor(sentences.length * 0.55));
  const bestTail = tailSentences.filter((s) => keywordRe.test(s));
  const bestAny = sentences.filter((s) => keywordRe.test(s));

  // Quote prioritizes explicit conclusion sentence from the tail
  const quoteSentence =
    bestTail.find((s) =>
      /评级|打新指数|值得|准备摸|安全垫|下限|上限|估值|敢冲吗|建议|总结|综合来看|偷鸡/.test(s)
    ) ||
    bestTail[bestTail.length - 1] ||
    bestAny[bestAny.length - 1] ||
    sentences[0] ||
    clean.slice(0, 100);

  // Build 3 diverse, non-duplicate analytical bullets
  const summarySet: string[] = [];
  const pool = [...bestAny.slice(0, 2), ...bestTail.slice(-3), ...sentences.slice(0, 3)];
  for (const s of pool) {
    if (summarySet.length >= 3) break;
    if (s.length < 18) continue;
    if (summarySet.some((ex) => ex.slice(0, 16) === s.slice(0, 16))) continue;
    summarySet.push(s);
  }
  const summary =
    summarySet.length > 0
      ? summarySet
      : [clean.slice(0, 90) || "已收录公开原文观点，请点击原文链接核验细节。"];

  const stanceLabel = STANCE_META[stance].label;
  return {
    author: meta.author || "公开大V作者",
    platform: meta.platform || detectPlatform(meta.url || ""),
    title: meta.title || clean.slice(0, 38) || "港股新股观点点评",
    stance,
    stanceLabel,
    summary,
    quote: `“${quoteSentence}”`,
    aiExtractNote: `${matchedReason}，标准化归类为「${stanceLabel}」（支持点击查看原文核验）。`,
    usedLlm: false,
  };
}

export async function extractOpinionFromText(
  rawText: string,
  meta: { url?: string; title?: string; author?: string; platform?: string; ipoName?: string }
): Promise<ExtractedOpinion> {
  const cleanedForLlm = stripBoilerplate(rawText);
  const llmExcerpt =
    cleanedForLlm.length > 5200
      ? `${cleanedForLlm.slice(0, 2500)}\n...\n${cleanedForLlm.slice(-2600)}`
      : cleanedForLlm;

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
      `你是港股打新舆情结构化抽取助手。根据提供的公开文章正文（含开头与结尾结论）与元信息，提取作者对目标新股的明确打新立场与核心论据。
注意：不要被文章括号里的评级图例（如“拿命干>满仓干>梭哈>偷鸡>放弃”）误导，应以作者针对本股给出的最终结论为准。
立场 stance 必须严格五选一：
- "strong_buy": 强烈推荐（满融/乙头/重仓/强烈看好/拿命干/满仓干/梭哈/4.5-5星）
- "buy": 建议申购（推荐申购/现金一手/值得博一下/准备摸一下/3.5-4星/偏积极参与）
- "hold": 谨慎观望（中性/偷鸡/安全垫不算厚/下限OK上限略贵/视定价决定/3星）
- "cautious": 谨慎偏空（偏向不参与/重点预警估值与破发风险/2星）
- "avoid": 建议放弃（明确不打/破发风险高/回避/放弃/1星）

仅返回合法 JSON：
{
  "author": "作者名（如正文未提则保留原值或写 公开博主）",
  "platform": "东方财富财富号/微信公众号/雪球/富途牛牛/微博/财经媒体专栏/券商研报 之一",
  "title": "文章标题（38字以内）",
  "stance": "strong_buy|buy|hold|cautious|avoid",
  "summary": ["核心论据1（25-50字）", "核心论据2", "核心论据3"],
  "quote": "摘录原文最具代表性的一句原话（带双引号）",
  "aiExtractNote": "一句话说明为何将该文映射为该立场，便于用户溯源核验"
}`,
      `目标新股：${meta.ipoName || "未指定"}
原始链接：${meta.url || "手工粘贴文本"}
预设标题：${meta.title || ""}
预设作者：${meta.author || ""}
正文内容（已保留首尾核心结论）：
${llmExcerpt}`,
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
