import * as cheerio from "cheerio";

export interface FreeHkIpoCandidate {
  code: string;
  slug: string;
  name: string;
  industry: string;
  priceMin: number;
  priceMax: number;
  issuePrice: number | null;
  lotSize: number;
  entryFee: number;
  offerStart: string;
  offerEnd: string;
  greyMarketDate?: string;
  listingDate: string;
  oversubscribed: number | null;
  oneLotWinRate?: number | null;
  firstDayReturnPct: number | null;
  status: "open" | "upcoming" | "listed";
  source: string;
}

export interface FreeStockQuote {
  ticker: string;
  name: string;
  market: string;
  price: number | null;
  marketCapHKDOrCNY: string;
  peTtm: number | null;
  pb: number | null;
  changePct: number | null;
  source: string;
}

export interface RealIpoFullProfile {
  slug: string;
  code: string;
  name: string;
  sector: string;
  offerStart: string;
  offerEnd: string;
  allotmentDate: string;
  greyMarketDate: string;
  listingDate: string;
  priceMin: number;
  priceMax: number;
  lotSize: number;
  entryFee: number;
  raiseAmountHKD: number;
  marketCapMinHKD: number;
  marketCapMaxHKD: number;
  mechanismType: "A" | "B" | "legacy";
  mechanismDesc: string;
  clawbackEstPct: number;
  clawbackDesc: string;
  sponsors: string;
  sponsorWinRate: number;
  oneLiner: string;
  businessDetail: string;
  financialUnit: string;
  financials: {
    period: string;
    revenue: number;
    netProfit: number;
    grossMargin: number;
    opCashFlow: number;
  }[];
  peers: {
    name: string;
    ticker: string;
    market: string;
    marketCapText: string;
    metricLabel: string;
    metricValue: number | null;
    metricDisplay: string;
    growthText: string;
    grossMarginText: string;
    diffText: string;
    isTarget?: boolean;
    isAnchor?: boolean;
  }[];
  prospectusUrl: string;
}

export interface CrawledKolPost {
  author: string;
  platform: string;
  followersText: string;
  title: string;
  rawContent: string;
  sourceUrl: string;
  publishedAt: string;
  clicks: number;
}

const BROWSER_HEADERS = {
  "User-Agent":
    "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36",
  Accept: "text/html,application/xhtml+xml,application/json;q=0.9,*/*;q=0.8",
  "Accept-Language": "zh-CN,zh;q=0.9,en;q=0.8",
};

function normalizeTickerToSecId(
  ticker: string
): { secid: string; market: string; currency: string } | null {
  const clean = ticker.trim().toUpperCase();
  if (clean.endsWith(".HK")) {
    const num = clean.replace(".HK", "").padStart(5, "0");
    return { secid: `116.${num}`, market: "HKEX", currency: "HKD" };
  }
  if (clean.endsWith(".SH") || clean.endsWith(".SS")) {
    const num = clean.replace(/\.(SH|SS)$/, "");
    return { secid: `1.${num}`, market: "A股沪市", currency: "CNY" };
  }
  if (clean.endsWith(".SZ")) {
    const num = clean.replace(".SZ", "");
    return { secid: `0.${num}`, market: "A股深市", currency: "CNY" };
  }
  if (/^\d{4,5}$/.test(clean)) {
    return { secid: `116.${clean.padStart(5, "0")}`, market: "HKEX", currency: "HKD" };
  }
  if (/^6\d{5}$/.test(clean)) {
    return { secid: `1.${clean}`, market: "A股沪市", currency: "CNY" };
  }
  if (/^[03]\d{5}$/.test(clean)) {
    return { secid: `0.${clean}`, market: "A股深市", currency: "CNY" };
  }
  return null;
}

export async function fetchFreeStockQuote(
  ticker: string
): Promise<FreeStockQuote | null> {
  const parsed = normalizeTickerToSecId(ticker);
  if (!parsed) return null;

  const url = `https://push2.eastmoney.com/api/qt/stock/get?secid=${parsed.secid}&fields=f57,f58,f43,f116,f162,f167,f170`;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 8000);

  try {
    const res = await fetch(url, {
      headers: {
        ...BROWSER_HEADERS,
        Referer: "https://quote.eastmoney.com/",
      },
      signal: controller.signal,
      cache: "no-store",
    });
    if (!res.ok) return null;
    const json = (await res.json()) as {
      data?: {
        f57?: string;
        f58?: string;
        f43?: number;
        f116?: number;
        f162?: number;
        f167?: number;
        f170?: number;
      };
    };
    const d = json.data;
    if (!d || !d.f58) return null;

    const price = typeof d.f43 === "number" && d.f43 > 0 ? d.f43 / 1000 : null;
    const peTtm =
      typeof d.f162 === "number" && d.f162 > 0
        ? Number((d.f162 / 100).toFixed(1))
        : null;
    const pb =
      typeof d.f167 === "number" && d.f167 > 0
        ? Number((d.f167 / 100).toFixed(2))
        : null;
    const changePct =
      typeof d.f170 === "number" ? Number((d.f170 / 100).toFixed(2)) : null;
    const mcapBillion =
      typeof d.f116 === "number" && d.f116 > 0
        ? `${(d.f116 / 1e8).toFixed(1)} 亿${parsed.currency}`
        : "—";

    return {
      ticker: ticker.toUpperCase(),
      name: d.f58,
      market: parsed.market,
      price,
      marketCapHKDOrCNY: mcapBillion,
      peTtm,
      pb,
      changePct,
      source: "东方财富免费行情源",
    };
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

function parseNumeric(raw: string | undefined): number | null {
  if (!raw) return null;
  const cleaned = raw.replace(/[,%\sHK$港元]/gi, "");
  if (!cleaned || cleaned === "N/A" || cleaned === "-") return null;
  const n = Number(cleaned);
  return Number.isFinite(n) ? n : null;
}

function parsePriceRange(raw: string | undefined): { min: number; max: number } {
  if (!raw) return { min: 10, max: 10 };
  const matches = raw.replace(/,/g, "").match(/\d+(?:\.\d+)?/g);
  if (!matches || matches.length === 0) return { min: 10, max: 10 };
  const first = Number(matches[0]);
  const second = matches.length > 1 ? Number(matches[1]) : first;
  return {
    min: Number.isFinite(first) ? first : 10,
    max: Number.isFinite(second) ? second : first,
  };
}

function parseNameAndCode(
  cell: string
): { name: string; code: string; slug: string } | null {
  const m = cell.match(/^(.*?)(\d{5})\.HK/i);
  if (!m) return null;
  const name = m[1]
    .replace(/跌穿上市价|暗盘|首日/g, "")
    .replace(/\s+/g, "")
    .trim();
  const slug = m[2];
  return { name: name || `HK${slug}`, code: `${slug}.HK`, slug };
}

/**
 * Fetch live upcoming + recently listed Hong Kong IPOs from AAStocks free public IPO center.
 */
export async function fetchFreeHkIpoList(limit = 20): Promise<{
  items: FreeHkIpoCandidate[];
  source: string;
  error?: string;
}> {
  const results: FreeHkIpoCandidate[] = [];
  const seen = new Set<string>();
  const errors: string[] = [];

  // 1. Upcoming / Active HKEX IPOs
  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 10000);
    const res = await fetch(
      "https://www.aastocks.com/sc/stocks/market/ipo/upcomingipo/company-summary",
      { headers: BROWSER_HEADERS, signal: controller.signal, cache: "no-store" }
    );
    clearTimeout(timer);
    if (res.ok) {
      const $ = cheerio.load(await res.text());
      $("table").each((_, tbl) => {
        const rows = $(tbl).find("tr");
        const headerText = rows.first().text();
        if (!headerText.includes("招股价") || !headerText.includes("入场费")) return;
        rows.slice(1).each((__, tr) => {
          const cells = $(tr)
            .find("td")
            .map((___, td) => $(td).text().replace(/\s+/g, " ").trim())
            .get();
          const nameCellIdx = cells.findIndex((c) => /\d{5}\.HK/i.test(c));
          if (nameCellIdx === -1) return;
          const parsed = parseNameAndCode(cells[nameCellIdx]);
          if (!parsed || seen.has(parsed.code)) return;
          seen.add(parsed.code);

          const industry = cells[nameCellIdx + 1] || "港股新股";
          const priceRange = parsePriceRange(cells[nameCellIdx + 2]);
          const lotSize = parseNumeric(cells[nameCellIdx + 3]) ?? 200;
          const entryFee =
            parseNumeric(cells[nameCellIdx + 4]) ??
            Math.round(priceRange.max * lotSize * 1.01007);
          const offerEnd = (cells[nameCellIdx + 5] || "").replace(/\//g, "-");
          const greyMarketDate = (cells[nameCellIdx + 6] || "").replace(/\//g, "-");
          const listingDate = (cells[nameCellIdx + 7] || "").replace(/\//g, "-");

          results.push({
            code: parsed.code,
            slug: parsed.slug,
            name: parsed.name,
            industry,
            priceMin: priceRange.min,
            priceMax: priceRange.max,
            issuePrice: priceRange.min === priceRange.max ? priceRange.min : null,
            lotSize,
            entryFee,
            offerStart: "",
            offerEnd,
            greyMarketDate,
            listingDate,
            oversubscribed: null,
            oneLotWinRate: null,
            firstDayReturnPct: null,
            status: "open",
            source: "AAStocks 阿思达克港股新股中心（免费公开源）",
          });
        });
      });
    }
  } catch (err) {
    errors.push(`招股列表拉取异常: ${err instanceof Error ? err.message : String(err)}`);
  }

  // 2. Recently Listed HKEX IPOs (with real oversubscribed, win rate & first-day return)
  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 10000);
    const res = await fetch(
      "https://www.aastocks.com/sc/stocks/market/ipo/listedipo.aspx",
      { headers: BROWSER_HEADERS, signal: controller.signal, cache: "no-store" }
    );
    clearTimeout(timer);
    if (res.ok) {
      const $ = cheerio.load(await res.text());
      $("table").each((_, tbl) => {
        const rows = $(tbl).find("tr");
        const headerText = rows.first().text();
        if (!headerText.includes("超额倍数") || !headerText.includes("中签率")) return;
        rows.slice(1).each((__, tr) => {
          if (results.length >= limit) return;
          const cells = $(tr)
            .find("td")
            .map((___, td) => $(td).text().replace(/\s+/g, " ").trim())
            .get();
          const nameCellIdx = cells.findIndex((c) => /\d{5}\.HK/i.test(c));
          if (nameCellIdx === -1) return;
          const parsed = parseNameAndCode(cells[nameCellIdx]);
          if (!parsed || seen.has(parsed.code)) return;
          seen.add(parsed.code);

          const listingDate = (cells[nameCellIdx + 1] || "").replace(/\//g, "-");
          const lotSize = parseNumeric(cells[nameCellIdx + 2]) ?? 200;
          const priceRange = parsePriceRange(cells[nameCellIdx + 4]);
          const issuePrice = parseNumeric(cells[nameCellIdx + 5]);
          const oversubscribed = parseNumeric(cells[nameCellIdx + 6]);
          const oneLotWinRate = parseNumeric(cells[nameCellIdx + 8]);
          const firstDayReturnPct = parseNumeric(cells[nameCellIdx + 10]);
          const finalP = issuePrice ?? priceRange.max;
          const entryFee = Math.round(finalP * lotSize * 1.01007);

          results.push({
            code: parsed.code,
            slug: parsed.slug,
            name: parsed.name,
            industry: "近期港股上市",
            priceMin: issuePrice ?? priceRange.min,
            priceMax: issuePrice ?? priceRange.max,
            issuePrice,
            lotSize,
            entryFee,
            offerStart: "",
            offerEnd: "",
            listingDate,
            oversubscribed,
            oneLotWinRate,
            firstDayReturnPct,
            status: "listed",
            source: "AAStocks 阿思达克港股新股中心（免费公开源）",
          });
        });
      });
    }
  } catch (err) {
    errors.push(`近期上市列表异常: ${err instanceof Error ? err.message : String(err)}`);
  }

  return {
    items: results.slice(0, limit),
    source: "AAStocks 阿思达克港股新股中心（免费公开源）",
    error: results.length === 0 && errors.length > 0 ? errors.join("；") : undefined,
  };
}

async function fetchHtmlSafe(url: string, timeoutMs = 9000): Promise<string> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(url, {
      headers: BROWSER_HEADERS,
      signal: controller.signal,
      cache: "no-store",
    });
    if (!res.ok) return "";
    return await res.text();
  } catch {
    return "";
  } finally {
    clearTimeout(timer);
  }
}

/**
 * Fetch comprehensive real IPO details from AAStocks subpages:
 * company-summary (schedule, sponsors, sponsor win rate, market cap),
 * company-info (real prospectus business description),
 * ipo-info (global shares, clawback rules),
 * profit-loss & cash-flow (real 3-year financials),
 * industry-comparison (real HKEX peer valuation table).
 */
export async function fetchRealIpoFullProfile(
  slug: string,
  fallbackName = ""
): Promise<RealIpoFullProfile | null> {
  const sym = slug.replace(".HK", "").padStart(5, "0");
  const base = "https://www.aastocks.com/sc/stocks/market/ipo/upcomingipo";

  const [sumHtml, infoHtml, ipoHtml, plHtml, cfHtml, compHtml] = await Promise.all([
    fetchHtmlSafe(`${base}/company-summary?symbol=${sym}`),
    fetchHtmlSafe(`${base}/company-info?symbol=${sym}`),
    fetchHtmlSafe(`${base}/ipo-info?symbol=${sym}`),
    fetchHtmlSafe(`${base}/profit-loss?symbol=${sym}`),
    fetchHtmlSafe(`${base}/cash-flow?symbol=${sym}`),
    fetchHtmlSafe(`${base}/industry-comparison?symbol=${sym}`),
  ]);

  if (!sumHtml && !infoHtml) return null;

  let name = fallbackName || `HK${sym}`;
  let sector = "港股新股";
  let offerStart = "";
  let offerEnd = "";
  let allotmentDate = "";
  let greyMarketDate = "";
  let listingDate = "";
  let priceMin = 10;
  let priceMax = 10;
  let lotSize = 100;
  let entryFee = 0;
  let marketCapMinHKD = 30;
  let marketCapMaxHKD = 35;
  let raiseAmountHKD = 4;
  let sponsors = "";
  let sponsorWinRate = 70;
  let mechanismType: "A" | "B" | "legacy" = "A";
  let clawbackEstPct = 10;
  let clawbackDesc = "10%（公开发售）";
  let mechanismDesc = "港股公开发售（10%初始）";

  // 1. Parse company-summary
  if (sumHtml) {
    const $ = cheerio.load(sumHtml);
    // Extract key-value pairs from tables
    const kv = new Map<string, string>();
    $("table tr").each((_, tr) => {
      const tds = $(tr).find("td, th");
      if (tds.length === 2) {
        const k = tds.eq(0).text().replace(/\s+/g, " ").trim();
        const v = tds.eq(1).text().replace(/\s+/g, " ").trim();
        if (k && v && !kv.has(k)) kv.set(k, v);
      }
      // Also capture row matching this symbol in the top upcoming list
      const rowText = $(tr).text();
      if (rowText.includes(`${sym}.HK`)) {
        const cells = tds.map((__, td) => $(td).text().replace(/\s+/g, " ").trim()).get();
        const idx = cells.findIndex((c) => c.includes(`${sym}.HK`));
        if (idx !== -1) {
          const parsed = parseNameAndCode(cells[idx]);
          if (parsed && !fallbackName) name = parsed.name;
          if (cells[idx + 1] && cells[idx + 1].length < 25) sector = cells[idx + 1];
          const pr = parsePriceRange(cells[idx + 2]);
          if (pr.min > 0) {
            priceMin = pr.min;
            priceMax = pr.max;
          }
          const ls = parseNumeric(cells[idx + 3]);
          if (ls) lotSize = ls;
          const ef = parseNumeric(cells[idx + 4]);
          if (ef) entryFee = ef;
          if (cells[idx + 6] && /\d{4}\/\d{2}\/\d{2}/.test(cells[idx + 6])) {
            greyMarketDate = cells[idx + 6].replace(/\//g, "-");
          }
        }
      }
    });

    const offerDates = kv.get("招股日期") || "";
    if (offerDates.includes("-")) {
      const [s, e] = offerDates.split("-").map((x) => x.trim().replace(/\//g, "-"));
      offerStart = s || "";
      offerEnd = e || "";
    }
    allotmentDate = (kv.get("公布售股结果日期") || "").replace(/\//g, "-");
    listingDate = (kv.get("上市日期") || listingDate).replace(/\//g, "-");
    if (kv.get("行业")) sector = kv.get("行业")!;
    if (kv.get("保荐人")) sponsors = kv.get("保荐人")!;
    const pr2 = parsePriceRange(kv.get("招股价"));
    if (kv.get("招股价") && pr2.min > 0) {
      priceMin = pr2.min;
      priceMax = pr2.max;
    }
    const ls2 = parseNumeric(kv.get("每手股数"));
    if (ls2) lotSize = ls2;
    const mcapRaw = kv.get("上市市值") || kv.get("市值") || "";
    const mcapNums = mcapRaw.replace(/,/g, "").match(/\d+(?:\.\d+)?/g);
    if (mcapNums && mcapNums.length > 0) {
      const n1 = Number(mcapNums[0]);
      const n2 = mcapNums.length > 1 ? Number(mcapNums[1]) : n1;
      if (n1 > 1e6) {
        marketCapMinHKD = Number((n1 / 1e8).toFixed(1));
        marketCapMaxHKD = Number((n2 / 1e8).toFixed(1));
      }
    }

    // Calculate real sponsor historical first-day win rate from AAStocks sponsor table
    let totalSp = 0;
    let winSp = 0;
    $("table").each((_, tbl) => {
      const hdr = $(tbl).find("tr").first().text();
      if (hdr.includes("保荐人") && (hdr.includes("首日") || hdr.includes("表现"))) {
        $(tbl)
          .find("tr")
          .slice(1)
          .each((__, tr) => {
            const cells = $(tr)
              .find("td")
              .map((___, td) => $(td).text().replace(/\s+/g, " ").trim())
              .get();
            const pctCell = cells.find((c) => /^[+-]?\d+(?:\.\d+)?%$/.test(c));
            if (pctCell) {
              totalSp++;
              if (parseFloat(pctCell) >= 0) winSp++;
            }
          });
      }
    });
    if (totalSp >= 2) {
      sponsorWinRate = Math.round((winSp / totalSp) * 100);
    }
  }

  // 2. Parse company-info for real business description
  let oneLiner = `${name}（${sym}.HK）所属 ${sector} 行业港股新股。`;
  let businessDetail = "";
  if (infoHtml) {
    const $ = cheerio.load(infoHtml);
    let longestDesc = "";
    $("table td").each((_, td) => {
      if ($(td).find("table").length > 0) return;
      const txt = $(td).text().replace(/\s+/g, " ").trim();
      if (
        txt.length > longestDesc.length &&
        txt.length >= 50 &&
        txt.length <= 2500 &&
        txt.includes("。") &&
        !txt.includes("延迟报价") &&
        !txt.includes("财经视频") &&
        !txt.includes("本地指数") &&
        !txt.includes("公司派息") &&
        !txt.includes("实时港股") &&
        !txt.includes("AASTOCKS") &&
        !txt.includes("实时期货") &&
        !txt.includes("大行报告") &&
        !txt.includes("市场动态") &&
        !txt.includes("巿场动态") &&
        !txt.includes("function") &&
        (txt.includes("我们") || txt.includes("本公司") || txt.includes("公司") || txt.includes("主营") || txt.includes("业务"))
      ) {
        longestDesc = txt;
      }
    });
    if (longestDesc) {
      const sentences = longestDesc.split("。").filter(Boolean);
      oneLiner = (sentences.slice(0, 2).join("。") + "。").slice(0, 160);
      businessDetail = longestDesc.slice(0, 480);
    }
  }

  // 3. Parse ipo-info for global shares, raise amount & clawback rules
  if (ipoHtml) {
    const $ = cheerio.load(ipoHtml);
    $("table tr").each((_, tr) => {
      const tds = $(tr).find("td, th");
      if (tds.length === 2) {
        const k = tds.eq(0).text().replace(/\s+/g, " ").trim();
        const v = tds.eq(1).text().replace(/\s+/g, " ").trim();
        if (k.includes("全球发售股数")) {
          const shares = parseNumeric(v);
          if (shares && shares > 100000) {
            const midP = (priceMin + priceMax) / 2;
            raiseAmountHKD = Number(((shares * midP) / 1e8).toFixed(2));
          }
        }
        if (k.includes("保荐人") && !sponsors && v !== "N/A") {
          sponsors = v;
        }
      }
    });
    // Check clawback table
    $("table").each((_, tbl) => {
      const txt = $(tbl).text().replace(/\s+/g, " ").trim();
      if (txt.includes("回拨占总售股比例")) {
        const nums = txt.match(/\b(10|15|20|25|30|35|40|50)\b/g);
        const maxPct = nums ? Math.max(...nums.map(Number)) : 10;
        if (txt.includes("X≥15") || maxPct >= 15) {
          mechanismType = "A";
          clawbackEstPct = maxPct;
          clawbackDesc = `上限 ${maxPct}%`;
          mechanismDesc = `机制A（公开回拨上限 ${maxPct}%）`;
        } else {
          mechanismType = "B";
          clawbackEstPct = 10;
          clawbackDesc = "固定 10%（无强制回拨）";
          mechanismDesc = "机制B（固定公开发售 10%，无回拨）";
        }
      }
    });
  }

  // 4. Parse profit-loss & cash-flow for REAL 3-year financials
  const financials: RealIpoFullProfile["financials"] = [];
  let financialUnit = "亿元人民币";
  const finByYear = new Map<
    string,
    { revenue: number; netProfit: number; opProfit: number; opCashFlow: number }
  >();

  const parseFinTable = (html: string, mode: "pl" | "cf") => {
    if (!html) return;
    const $ = cheerio.load(html);
    $("table").each((_, tbl) => {
      const rows = $(tbl).find("tr");
      const firstRowText = rows.first().text();
      if (!firstRowText.includes("年份")) return;
      const years = rows
        .first()
        .find("td, th")
        .slice(1)
        .map((__, c) => $(c).text().replace(/\s+/g, "").trim())
        .get()
        .filter((y) => /\d{4}/.test(y));
      if (years.length === 0) return;

      let unitScale = 1e5; // default 千 -> 亿 (100,000 千 = 1 亿)
      let currency = "人民币";

      rows.slice(1).each((__, tr) => {
        const cells = $(tr)
          .find("td, th")
          .map((___, c) => $(c).text().replace(/\s+/g, " ").trim())
          .get();
        const label = cells[0] || "";
        if (label === "货币" && cells[1]) currency = cells[1];
        if (label === "单位" && cells[1]) {
          if (cells[1].includes("百万")) unitScale = 100;
          else if (cells[1].includes("千")) unitScale = 100000;
          else if (cells[1].includes("亿")) unitScale = 1;
        }
        financialUnit = `亿元${currency}`;

        years.forEach((yr, idx) => {
          const val = parseNumeric(cells[idx + 1]);
          if (val == null) return;
          const period = yr.slice(0, 4);
          const entry = finByYear.get(period) || {
            revenue: 0,
            netProfit: 0,
            opProfit: 0,
            opCashFlow: 0,
          };
          const inYi = Number((val / unitScale).toFixed(2));
          if (mode === "pl") {
            if (label === "营业额" || label === "总营业额" || label === "收益") {
              entry.revenue = inYi;
            } else if (label === "经营溢利") {
              entry.opProfit = inYi;
            } else if (
              (label.includes("股东应占溢利") || label.includes("年内溢利")) &&
              !label.includes("增长") &&
              !label.includes("%")
            ) {
              entry.netProfit = inYi;
            }
          } else if (mode === "cf") {
            if (label.includes("经营活动之现金流量")) {
              entry.opCashFlow = inYi;
            }
          }
          finByYear.set(period, entry);
        });
      });
    });
  };

  parseFinTable(plHtml, "pl");
  parseFinTable(cfHtml, "cf");

  const sortedYears = Array.from(finByYear.keys()).sort();
  for (const yr of sortedYears) {
    const row = finByYear.get(yr)!;
    if (row.revenue === 0 && row.netProfit === 0) continue;
    const rawOpMargin =
      row.revenue > 0
        ? Number(((row.opProfit / row.revenue) * 100).toFixed(1))
        : 0;
    const opMargin = Math.max(-99.9, Math.min(99.9, rawOpMargin));
    financials.push({
      period: yr,
      revenue: row.revenue,
      netProfit: row.netProfit,
      grossMargin: opMargin,
      opCashFlow: row.opCashFlow,
    });
  }

  // 5. Parse industry-comparison for REAL HKEX peer valuations
  const peers: RealIpoFullProfile["peers"] = [];
  const latestAnnual = financials[financials.length - 1];
  const midMcap = (marketCapMinHKD + marketCapMaxHKD) / 2;
  const targetPe =
    latestAnnual && latestAnnual.netProfit > 0
      ? Number((midMcap / (latestAnnual.netProfit * 1.08)).toFixed(1))
      : null;
  const targetPs =
    latestAnnual && latestAnnual.revenue > 0
      ? Number((midMcap / (latestAnnual.revenue * 1.08)).toFixed(1))
      : null;

  const usePe = targetPe != null && targetPe > 0 && targetPe < 120;
  const metricLabel = usePe ? "PE(TTM)" : "PS(TTM)";

  if (compHtml) {
    const $ = cheerio.load(compHtml);
    const compRows: RealIpoFullProfile["peers"] = [];
    $("table").each((_, tbl) => {
      const hdr = $(tbl).find("tr").first().text();
      if (!hdr.includes("市盈率") || !hdr.includes("市值")) return;
      $(tbl)
        .find("tr")
        .slice(1)
        .each((__, tr) => {
          if (compRows.length >= 4) return;
          const cells = $(tr)
            .find("td")
            .map((___, c) => $(c).text().replace(/\s+/g, " ").trim())
            .get();
          const parsed = parseNameAndCode(cells[0] || "");
          if (!parsed || parsed.slug === sym) return;
          const mcapTxt = cells[4] || "—";
          const peVal = parseNumeric(cells[5]);
          const pbVal = parseNumeric(cells[6]);
          if (!peVal && !pbVal) return;
          compRows.push({
            name: parsed.name,
            ticker: parsed.code,
            market: "HKEX",
            marketCapText: mcapTxt.includes("亿") ? mcapTxt.replace("亿", " 亿HKD") : mcapTxt,
            metricLabel: peVal ? "PE(TTM)" : "PB",
            metricValue: peVal ?? pbVal,
            metricDisplay: peVal ? `${peVal}x` : `${pbVal}x`,
            growthText: cells[3] && cells[3] !== "N/A" ? `10日 ${cells[3]}` : "—",
            grossMarginText: pbVal ? `PB ${pbVal}x` : "—",
            diffText: "港股同业",
          });
        });
    });

    const validPePeers = compRows
      .filter((p) => p.metricLabel === "PE(TTM)" && p.metricValue != null && p.metricValue > 0 && p.metricValue < 150)
      .map((p) => p.metricValue as number)
      .sort((a, b) => a - b);

    const medianPe =
      validPePeers.length > 0
        ? validPePeers[Math.floor(validPePeers.length / 2)]
        : null;

    const targetMetricVal = usePe ? targetPe : targetPs;
    const diffPct =
      usePe && targetPe != null && medianPe != null && medianPe > 0
        ? ((targetPe - medianPe) / medianPe) * 100
        : null;

    peers.push({
      name: `${name} (本股)`,
      ticker: `${sym}.HK`,
      market: "HKEX · IPO",
      marketCapText: `${midMcap.toFixed(1)} 亿HKD`,
      metricLabel,
      metricValue: targetMetricVal,
      metricDisplay: targetMetricVal != null ? `${targetMetricVal}x` : "—",
      growthText:
        financials.length >= 2 && financials[0].revenue > 0
          ? `+${Math.round(
              ((financials[financials.length - 1].revenue / financials[0].revenue - 1) * 100) /
                Math.max(1, financials.length - 1)
            )}%/年`
          : "—",
      grossMarginText: latestAnnual ? `营利率 ${latestAnnual.grossMargin}%` : "—",
      diffText:
        diffPct != null
          ? `${diffPct >= 0 ? "+" : ""}${diffPct.toFixed(1)}% ${diffPct >= 0 ? "溢价" : "折价"}`
          : "招股估值",
      isTarget: true,
    });

    peers.push(...compRows);

    if (usePe && medianPe != null) {
      peers.push({
        name: `${sector} 港股可比中位数`,
        ticker: "",
        market: "HKEX 同业",
        marketCapText: "—",
        metricLabel: "PE(TTM)",
        metricValue: medianPe,
        metricDisplay: `${medianPe}x`,
        growthText: "—",
        grossMarginText: "—",
        diffText: "估值锚点",
        isAnchor: true,
      });
    }
  }

  return {
    slug: sym,
    code: `${sym}.HK`,
    name,
    sector,
    offerStart,
    offerEnd,
    allotmentDate,
    greyMarketDate,
    listingDate,
    priceMin,
    priceMax,
    lotSize,
    entryFee: entryFee || Math.round(priceMax * lotSize * 1.01007),
    raiseAmountHKD,
    marketCapMinHKD,
    marketCapMaxHKD,
    mechanismType,
    mechanismDesc,
    clawbackEstPct,
    clawbackDesc,
    sponsors: sponsors || "待核对保荐人",
    sponsorWinRate,
    oneLiner,
    businessDetail,
    financialUnit,
    financials,
    peers,
    prospectusUrl: `https://www.aastocks.com/sc/stocks/market/ipo/upcomingipo/company-summary?symbol=${sym}`,
  };
}

/**
 * Crawl REAL public KOL & finance column opinions for a specific HKEX IPO
 * from EastMoney 财富号大V专栏 (guba.eastmoney.com type=20) + EastMoney 公开资讯搜索.
 * Strictly filters by target stock name/code so cross-tagged posts are never mis-attributed.
 */
export async function crawlRealPublicOpinions(
  slug: string,
  ipoName: string,
  maxItems = 8
): Promise<CrawledKolPost[]> {
  const sym = slug.replace(".HK", "").padStart(5, "0");
  const shortNum = String(Number(sym)); // e.g. "977" for "00977"
  const baseName = ipoName.replace(/-B|-W|－Ｂ|－Ｗ|控股|科技|集团|股份/g, "").trim();
  const shortKey = baseName.slice(0, Math.min(3, baseName.length));
  const twoCharKey = baseName.slice(0, 2);

  const isRelevantTitle = (title: string): boolean => {
    if (!title || title.length < 8) return false;
    // Multi-stock news digests ("港股公告掘金 | 其他公司...") must mention target stock near the start
    const isRoundup = /^(?:港股公告掘金|公告掘金|港股异动|每日港股)/.test(title);
    const scope = isRoundup ? title.slice(0, 34) : title;
    return (
      scope.includes(baseName) ||
      (shortKey.length >= 2 && scope.includes(shortKey)) ||
      (twoCharKey.length >= 2 && scope.includes(twoCharKey)) ||
      scope.includes(sym) ||
      (!isRoundup && shortNum.length >= 3 && scope.includes(shortNum))
    );
  };

  const candidates: {
    author: string;
    platform: string;
    title: string;
    sourceUrl: string;
    publishedAt: string;
    clicks: number;
    previewText?: string;
    priority: number;
  }[] = [];
  const seenUrls = new Set<string>();

  // 1. EastMoney 财富号大V专栏 & 股吧热门讨论
  try {
    const gubaHtml = await fetchHtmlSafe(`https://guba.eastmoney.com/list,hk${sym}.html`, 10000);
    const match = gubaHtml.match(/var\s+article_list\s*=\s*(\{[\s\S]*?\});/);
    if (match) {
      const parsed = JSON.parse(match[1]) as {
        re?: Array<{
          post_id: number | string;
          user_nickname?: string;
          post_title?: string;
          post_publish_time?: string;
          post_click_count?: number;
          post_type?: number;
        }>;
      };
      const rows = parsed.re || [];
      for (const a of rows) {
        const title = (a.post_title || "").trim();
        const author = (a.user_nickname || "").trim();
        if (!title || !author) continue;
        // Skip official automated stock-news bots & irrelevant cross-tags
        if (author.endsWith("资讯") || author.includes("公告")) continue;
        if (!isRelevantTitle(title)) continue;
        const isKolColumn = a.post_type === 20;
        const clicks = Number(a.post_click_count || 0);
        if (!isKolColumn && (title.length < 14 || clicks < 15)) continue;

        const url = `https://guba.eastmoney.com/news,hk${sym},${a.post_id}.html`;
        if (seenUrls.has(url)) continue;
        seenUrls.add(url);

        const isIndependentIpoKol =
          /郭二侠|小熊猫|可转债|打个新|鱼叔|老斯基|黄晓明|吴强|打新|财评|观市|观察|简科|刀笔|价值at|显微镜|蓝鲨|贝多|财源|壹度|梧桐/.test(
            author
          );
        const isNewswire = /智通财经|格隆汇|财迅通|财联社/.test(author);
        candidates.push({
          author,
          platform: isKolColumn ? "东方财富财富号" : "东财股吧",
          title,
          sourceUrl: url,
          publishedAt: a.post_publish_time || new Date().toISOString(),
          clicks,
          priority:
            (isIndependentIpoKol ? 140 : isNewswire ? 25 : 65) +
            (isKolColumn ? 45 : 0) +
            Math.min(40, clicks / 10),
        });
      }
    }
  } catch (err) {
    console.warn("[crawlRealPublicOpinions guba err]", err);
  }

  // 2. EastMoney 公开媒体与专栏资讯搜索 API
  try {
    const param = encodeURIComponent(
      JSON.stringify({
        uid: "",
        keyword: `${baseName} 港股`,
        type: ["cmsArticleWebOld"],
        client: "web",
        clientType: "web",
        clientVersion: "curr",
        param: {
          cmsArticleWebOld: {
            searchScope: "default",
            sort: "default",
            pageIndex: 1,
            pageSize: 6,
            preTag: "",
            postTag: "",
          },
        },
      })
    );
    const searchTxt = await fetchHtmlSafe(
      `https://search-api-web.eastmoney.com/search/jsonp?cb=cb&param=${param}`,
      8000
    );
    const jsonMatch = searchTxt.match(/^cb\(([\s\S]*)\)$/);
    if (jsonMatch) {
      const parsed = JSON.parse(jsonMatch[1]) as {
        result?: {
          cmsArticleWebOld?: Array<{
            title?: string;
            content?: string;
            mediaName?: string;
            date?: string;
            url?: string;
          }>;
        };
      };
      for (const art of parsed.result?.cmsArticleWebOld || []) {
        const title = (art.title || "").replace(/<[^>]+>/g, "").trim();
        const url = (art.url || "").trim().replace(/^http:/, "https:");
        const media = (art.mediaName || "财经专栏").trim();
        if (!title || !url || !isRelevantTitle(title) || seenUrls.has(url)) continue;
        seenUrls.add(url);
        candidates.push({
          author: media,
          platform: "财经媒体专栏",
          title,
          sourceUrl: url,
          publishedAt: art.date || new Date().toISOString(),
          clicks: 200,
          previewText: (art.content || "").replace(/<[^>]+>/g, "").replace(/\s+/g, " ").trim(),
          priority: 35,
        });
      }
    }
  } catch (err) {
    console.warn("[crawlRealPublicOpinions cms err]", err);
  }

  // Sort by KOL authority / column priority, deduplicate by author (max 1 post per author for viewpoint diversity)
  candidates.sort((a, b) => b.priority - a.priority);
  const picked: typeof candidates = [];
  const seenAuthor = new Set<string>();
  for (const c of candidates) {
    if (seenAuthor.has(c.author)) continue;
    seenAuthor.add(c.author);
    picked.push(c);
    if (picked.length >= maxItems) break;
  }

  // Fetch full article text in parallel (staying well within Worker subrequest limits)
  const settled = await Promise.all(
    picked.map(async (c): Promise<CrawledKolPost | null> => {
      let body = c.previewText || "";
      if (c.sourceUrl.includes("guba.eastmoney.com/news")) {
        const html = await fetchHtmlSafe(c.sourceUrl, 7000);
        if (html) {
          const $ = cheerio.load(html);
          const extracted = $(".newstext, #zwconbody, .article-body, .xeditor_content")
            .text()
            .replace(/\s+/g, " ")
            .trim();
          if (extracted.length > body.length) body = extracted;
        }
      }
      const raw = (body || c.title).trim();
      // Preserve both opening facts and closing verdict for long KOL articles
      const cleanBody =
        raw.length > 6500
          ? `${raw.slice(0, 3200)}\n...\n${raw.slice(-3200)}`
          : raw;
      if (cleanBody.length < 15) return null;

      return {
        author: c.author,
        platform: c.platform,
        followersText:
          c.platform === "东方财富财富号"
            ? `财富号专栏 · ${c.clicks}阅读`
            : c.platform === "财经媒体专栏"
              ? "主流财经媒体"
              : `社区热帖 · ${c.clicks}阅读`,
        title: c.title,
        rawContent: cleanBody,
        sourceUrl: c.sourceUrl,
        publishedAt: c.publishedAt,
        clicks: c.clicks,
      };
    })
  );

  return settled.filter((x): x is CrawledKolPost => x !== null);
}

/**
 * Fetch and clean a public webpage article (WeChat / Xueqiu / Futu / EastMoney / blogs)
 * for one-click KOL opinion extraction.
 */
export async function fetchWebpageArticle(url: string): Promise<{
  ok: boolean;
  title: string;
  author: string;
  text: string;
  error?: string;
}> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 12000);
  try {
    const res = await fetch(url, {
      headers: BROWSER_HEADERS,
      signal: controller.signal,
      redirect: "follow",
    });

    if (!res.ok) {
      return {
        ok: false,
        title: "",
        author: "",
        text: "",
        error: `目标站点返回 HTTP ${res.status}（如遇反爬限制，可直接复制文章正文粘贴至下方文本框解析）`,
      };
    }

    const html = await res.text();
    const $ = cheerio.load(html);
    $("script, style, noscript, iframe, nav, footer, header").remove();

    const title =
      $('meta[property="og:title"]').attr("content")?.trim() ||
      $("#activity-name").text().trim() ||
      $(".article_title, .title, h1").first().text().trim() ||
      $("title").text().trim() ||
      "";

    const author =
      $('meta[name="author"]').attr("content")?.trim() ||
      $("#js_name, .author_name, .author, .user-name").first().text().trim() ||
      "";

    const mainContainer =
      $(".newstext, #zwconbody, .article-body, .xeditor_content").text().trim() ||
      $("#js_content").text().trim() ||
      $("article").text().trim() ||
      $(".article-content, .post-content, main").text().trim() ||
      $("body").text().trim();

    const cleanedText = mainContainer.replace(/\s+/g, " ").trim().slice(0, 8000);
    if (cleanedText.length < 40) {
      return {
        ok: false,
        title,
        author,
        text: cleanedText,
        error: "页面正文需要登录或由前端动态渲染（抓取字数不足），请直接复制正文粘贴解析。",
      };
    }

    return { ok: true, title, author, text: cleanedText };
  } catch (err) {
    return {
      ok: false,
      title: "",
      author: "",
      text: "",
      error: `抓取失败：${err instanceof Error ? err.message : String(err)}（可直接粘贴正文解析）`,
    };
  } finally {
    clearTimeout(timer);
  }
}
