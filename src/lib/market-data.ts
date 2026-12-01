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
  listingDate: string;
  oversubscribed: number | null;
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

function normalizeTickerToSecId(ticker: string): { secid: string; market: string; currency: string } | null {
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

/**
 * Fetch real-time quote, market cap, PE(TTM), PB for HK or A-share peer companies
 * using EastMoney's free public market quote endpoint.
 */
export async function fetchFreeStockQuote(ticker: string): Promise<FreeStockQuote | null> {
  const parsed = normalizeTickerToSecId(ticker);
  if (!parsed) return null;

  const url = `https://push2.eastmoney.com/api/qt/stock/get?secid=${parsed.secid}&fields=f57,f58,f43,f116,f162,f167,f170`;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 8000);

  try {
    const res = await fetch(url, {
      headers: {
        "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36",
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
        f116?: number; // total market cap
        f162?: number; // PE(TTM) * 100
        f167?: number; // PB * 100
        f170?: number; // change % * 100
      };
    };
    const d = json.data;
    if (!d || !d.f58) return null;

    const price = typeof d.f43 === "number" && d.f43 > 0 ? d.f43 / 1000 : null;
    const peTtm = typeof d.f162 === "number" && d.f162 > 0 ? Number((d.f162 / 100).toFixed(1)) : null;
    const pb = typeof d.f167 === "number" && d.f167 > 0 ? Number((d.f167 / 100).toFixed(2)) : null;
    const changePct = typeof d.f170 === "number" ? Number((d.f170 / 100).toFixed(2)) : null;
    const mcapBillion =
      typeof d.f116 === "number" && d.f116 > 0 ? `${(d.f116 / 1e8).toFixed(1)} 亿${parsed.currency}` : "—";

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

function parseNameAndCode(cell: string): { name: string; code: string; slug: string } | null {
  const m = cell.match(/^(.*?)(\d{5})\.HK/i);
  if (!m) return null;
  const name = m[1].replace(/\s+/g, "").trim();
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
  const headers = {
    "User-Agent":
      "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36",
    Accept: "text/html,application/xhtml+xml",
    "Accept-Language": "zh-CN,zh;q=0.9",
  };

  const results: FreeHkIpoCandidate[] = [];
  const seen = new Set<string>();
  const errors: string[] = [];

  // 1. Upcoming / Open HKEX IPOs
  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 10000);
    const res = await fetch(
      "https://www.aastocks.com/sc/stocks/market/ipo/upcomingipo/company-summary",
      { headers, signal: controller.signal, cache: "no-store" }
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
          const joined = cells.join(" ");
          if (!/\d{5}\.HK/i.test(joined)) return;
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
            listingDate,
            oversubscribed: null,
            firstDayReturnPct: null,
            status: "open",
            source: "AAStocks 港股新股频道（免费公开源）",
          });
        });
      });
    }
  } catch (err) {
    errors.push(`招股列表拉取异常: ${err instanceof Error ? err.message : String(err)}`);
  }

  // 2. Recently Listed HKEX IPOs (with real oversubscribed & first-day return!)
  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 10000);
    const res = await fetch(
      "https://www.aastocks.com/sc/stocks/market/ipo/listedipo.aspx",
      { headers, signal: controller.signal, cache: "no-store" }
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
            firstDayReturnPct,
            status: "listed",
            source: "AAStocks 港股新股频道（免费公开源）",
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

/**
 * Fetch and clean a public webpage article (WeChat / Xueqiu / Futu / blogs)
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
      headers: {
        "User-Agent":
          "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36",
        Accept: "text/html,application/xhtml+xml",
        "Accept-Language": "zh-CN,zh;q=0.9,en;q=0.8",
      },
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
      $("h1").first().text().trim() ||
      $("title").text().trim() ||
      "";

    const author =
      $('meta[name="author"]').attr("content")?.trim() ||
      $("#js_name").text().trim() ||
      $(".author, .user-name").first().text().trim() ||
      "";

    const mainContainer =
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
