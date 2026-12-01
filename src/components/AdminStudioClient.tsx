"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import {
  CheckCircle2,
  FileUp,
  Loader2,
  RefreshCw,
  Sparkles,
  Trash2,
} from "lucide-react";
import { STANCE_META, SerializedIpo, StanceKey } from "@/lib/types";
import type { FreeHkIpoCandidate } from "@/lib/market-data";
import type { ExtractedProspectus } from "@/lib/llm";

type AdminTab = "opinion" | "sync" | "pdf" | "manage" | "settings";

export function AdminStudioClient({
  initialIpos,
  initialTab = "opinion",
  initialIpoSlug,
}: {
  initialIpos: SerializedIpo[];
  initialTab?: AdminTab;
  initialIpoSlug?: string;
}) {
  const [ipos, setIpos] = useState<SerializedIpo[]>(initialIpos);
  const [tab, setTab] = useState<AdminTab>(initialTab);
  const [notice, setNotice] = useState<{
    type: "success" | "error" | "info";
    text: string;
  } | null>(null);

  function notify(type: "success" | "error" | "info", text: string) {
    setNotice({ type, text });
  }

  async function reloadIpos() {
    const res = await fetch("/api/ipos");
    const data = (await res.json()) as { items?: SerializedIpo[] };
    if (data.items) setIpos(data.items);
  }

  // =========================================================================
  // TAB 1: REAL KOL OPINION CRAWL & MANUAL EXTRACTOR
  // =========================================================================
  const [opIpoSlug, setOpIpoSlug] = useState(
    initialIpoSlug || initialIpos[0]?.slug || ""
  );
  const [opUrl, setOpUrl] = useState("");
  const [opRawText, setOpRawText] = useState("");
  const [opParsing, setOpParsing] = useState(false);
  const [opSaving, setOpSaving] = useState(false);
  const [opCrawling, setOpCrawling] = useState(false);

  const [opAuthor, setOpAuthor] = useState("");
  const [opPlatform, setOpPlatform] = useState("东方财富财富号");
  const [opFollowers, setOpFollowers] = useState("实名专栏作者");
  const [opTitle, setOpTitle] = useState("");
  const [opStance, setOpStance] = useState<StanceKey>("buy");
  const [opSummaryText, setOpSummaryText] = useState("");
  const [opQuote, setOpQuote] = useState("");
  const [opNote, setOpNote] = useState("");

  async function handleAutoCrawlOpinions() {
    if (!opIpoSlug) {
      notify("error", "请先选择要抓取大V观点的港股新股。");
      return;
    }
    setOpCrawling(true);
    setNotice(null);
    try {
      const res = await fetch(`/api/ipos/${opIpoSlug}/crawl-opinions`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ maxItems: 8 }),
      });
      const data = (await res.json()) as {
        error?: string;
        crawledCount?: number;
        addedCount?: number;
        skippedCount?: number;
      };
      if (!res.ok) throw new Error(data.error || "自动抓取失败");
      await reloadIpos();
      notify(
        "success",
        `已自动抓取 ${data.crawledCount ?? 0} 篇公开大V观点（新增 ${data.addedCount ?? 0} 篇，去重跳过 ${data.skippedCount ?? 0} 篇）。`
      );
    } catch (err) {
      notify("error", err instanceof Error ? err.message : "自动抓取失败");
    } finally {
      setOpCrawling(false);
    }
  }

  async function handleParseOpinion() {
    setOpParsing(true);
    setNotice(null);
    try {
      const targetIpo = ipos.find((i) => i.slug === opIpoSlug);
      const res = await fetch("/api/tools/parse-opinion", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          url: opUrl,
          rawText: opRawText,
          ipoName: targetIpo?.name || "",
          author: opAuthor,
          platform: opPlatform,
        }),
      });
      const data = (await res.json()) as {
        error?: string;
        scrapedTitle?: string;
        scrapedAuthor?: string;
        extracted?: {
          author?: string;
          platform?: string;
          title?: string;
          stance?: StanceKey;
          summary?: string[];
          quote?: string;
          aiExtractNote?: string;
          usedLlm?: boolean;
        };
      };
      if (!res.ok) {
        notify("error", data.error || "解析失败");
        if (data.scrapedTitle && !opTitle) setOpTitle(data.scrapedTitle);
        if (data.scrapedAuthor && !opAuthor) setOpAuthor(data.scrapedAuthor);
        return;
      }
      const ex = data.extracted ?? {};
      setOpAuthor(ex.author || opAuthor);
      setOpPlatform(ex.platform || opPlatform);
      setOpTitle(ex.title || "");
      setOpStance(ex.stance || "hold");
      setOpSummaryText((ex.summary || []).join("\n"));
      setOpQuote(ex.quote || "");
      setOpNote(ex.aiExtractNote || "");
      notify(
        "success",
        `观点提取完成（${ex.usedLlm ? "OpenAI 深度语义提取" : "规则初筛模式"}），核对右侧字段后点击保存入库。`
      );
    } catch (err) {
      notify("error", err instanceof Error ? err.message : "网络错误");
    } finally {
      setOpParsing(false);
    }
  }

  async function handleSaveOpinion() {
    if (!opIpoSlug || !opAuthor.trim() || !opTitle.trim()) {
      notify("error", "请先选择新股，并填写作者与观点标题。");
      return;
    }
    setOpSaving(true);
    try {
      const res = await fetch(`/api/ipos/${opIpoSlug}/opinions`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          author: opAuthor.trim(),
          platform: opPlatform.trim(),
          followersText: opFollowers.trim(),
          stance: opStance,
          title: opTitle.trim(),
          summary: opSummaryText
            .split("\n")
            .map((s) => s.trim())
            .filter(Boolean),
          quote: opQuote.trim(),
          sourceUrl: opUrl.trim(),
          aiExtractNote: opNote.trim(),
        }),
      });
      const data = (await res.json()) as { error?: string };
      if (!res.ok) throw new Error(data.error || "保存失败");
      await reloadIpos();
      setOpUrl("");
      setOpRawText("");
      setOpTitle("");
      setOpSummaryText("");
      setOpQuote("");
      setOpNote("");
      notify("success", `已收录「${opAuthor}」的观点并刷新公开共识与分歧预警。`);
    } catch (err) {
      notify("error", err instanceof Error ? err.message : "保存失败");
    } finally {
      setOpSaving(false);
    }
  }

  // =========================================================================
  // TAB 2: FREE HK IPO SYNC (AASTOCKS)
  // =========================================================================
  const [freeList, setFreeList] = useState<
    (FreeHkIpoCandidate & { alreadyImported: boolean })[]
  >([]);
  const [syncLoading, setSyncLoading] = useState(false);
  const [importingCode, setImportingCode] = useState<string | null>(null);

  async function handleFetchFreeIpos() {
    setSyncLoading(true);
    setNotice(null);
    try {
      const res = await fetch("/api/tools/sync-free-ipos");
      const data = (await res.json()) as {
        items?: (FreeHkIpoCandidate & { alreadyImported: boolean })[];
        source?: string;
        error?: string;
      };
      setFreeList(data.items || []);
      if (data.error) {
        notify("error", `抓取异常：${data.error}`);
      } else {
        notify(
          "success",
          `已从「${data.source}」拉取最新 ${data.items?.length ?? 0} 只港股新股。`
        );
      }
    } catch (err) {
      notify("error", err instanceof Error ? err.message : "同步失败");
    } finally {
      setSyncLoading(false);
    }
  }

  async function handleImportCandidate(
    c: FreeHkIpoCandidate & { alreadyImported: boolean }
  ) {
    setImportingCode(c.code);
    try {
      const res = await fetch("/api/tools/sync-free-ipos", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(c),
      });
      const data = (await res.json()) as {
        error?: string;
        profileSynced?: boolean;
        addedCount?: number;
      };
      if (!res.ok) throw new Error(data.error || "导入失败");
      await reloadIpos();
      setFreeList((prev) =>
        prev.map((x) =>
          x.code === c.code ? { ...x, alreadyImported: true } : x
        )
      );
      notify(
        "success",
        `已导入 ${c.name} (${c.code})：${
          data.profileSynced ? "已同步真实财报与港股同业估值，" : ""
        }抓取 ${data.addedCount ?? 0} 篇大V观点并生成 AI 评分。`
      );
    } catch (err) {
      notify("error", err instanceof Error ? err.message : "导入失败");
    } finally {
      setImportingCode(null);
    }
  }

  // =========================================================================
  // TAB 3: PROSPECTUS PDF / TEXT EXTRACTION & CREATE IPO
  // =========================================================================
  const [pdfFile, setPdfFile] = useState<File | null>(null);
  const [pdfRawText, setPdfRawText] = useState("");
  const [pdfParsing, setPdfParsing] = useState(false);
  const [parsedDraft, setParsedDraft] = useState<ExtractedProspectus | null>(
    null
  );
  const [creatingIpo, setCreatingIpo] = useState(false);

  async function handleParseProspectus() {
    if (!pdfFile && pdfRawText.trim().length < 30) {
      notify("error", "请上传招股书 PDF 文件，或粘贴至少 30 字的招股书正文。");
      return;
    }
    setPdfParsing(true);
    setNotice(null);
    try {
      const fd = new FormData();
      if (pdfFile) fd.append("file", pdfFile);
      if (pdfRawText.trim()) fd.append("rawText", pdfRawText.trim());
      const res = await fetch("/api/tools/parse-prospectus", {
        method: "POST",
        body: fd,
      });
      const data = (await res.json()) as {
        error?: string;
        summary?: ExtractedProspectus;
        meta?: { extractedChars?: number; usedLlm?: boolean };
      };
      if (!res.ok) throw new Error(data.error || "解析失败");
      if (data.summary) setParsedDraft(data.summary);
      notify(
        "success",
        `招股书提取完成（${data.meta?.extractedChars ?? 0} 字符，${
          data.meta?.usedLlm ? "OpenAI 深度解析" : "离线规则初筛"
        }），核对右侧草稿后可建档入库。`
      );
    } catch (err) {
      notify("error", err instanceof Error ? err.message : "解析失败");
    } finally {
      setPdfParsing(false);
    }
  }

  async function handleCreateFromDraft() {
    if (!parsedDraft) return;
    setCreatingIpo(true);
    try {
      const res = await fetch("/api/ipos", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          ...parsedDraft,
          useLlm: true,
        }),
      });
      const data = (await res.json()) as {
        error?: string;
        item?: SerializedIpo;
      };
      if (!res.ok || !data.item) throw new Error(data.error || "新建失败");
      await reloadIpos();
      notify(
        "success",
        `已创建 ${data.item.name} (${data.item.code})，AI 独立评级 ${data.item.aiScore} 分（${data.item.aiGrade} 级）。`
      );
      setParsedDraft(null);
      setPdfFile(null);
      setPdfRawText("");
    } catch (err) {
      notify("error", err instanceof Error ? err.message : "建档失败");
    } finally {
      setCreatingIpo(false);
    }
  }

  // =========================================================================
  // TAB 4: MANAGE EXISTING IPOS & SETTLE PERFORMANCE
  // =========================================================================
  const [manageSlug, setManageSlug] = useState(initialIpos[0]?.slug || "");
  const selectedManageIpo = ipos.find((i) => i.slug === manageSlug) || ipos[0];
  const [editMargin, setEditMargin] = useState(
    selectedManageIpo?.marginAmountHKD ?? 0
  );
  const [editOversub, setEditOversub] = useState(
    selectedManageIpo?.oversubscribed ?? 1
  );
  const [editClawback, setEditClawback] = useState(
    selectedManageIpo?.clawbackEstPct ?? 10
  );
  const [editCornerstone, setEditCornerstone] = useState(
    selectedManageIpo?.cornerstonePct ?? 0
  );
  const [settleGrey, setSettleGrey] = useState("");
  const [settleFirstDay, setSettleFirstDay] = useState("");
  const [manageBusy, setManageBusy] = useState(false);

  useEffect(() => {
    if (selectedManageIpo) {
      setEditMargin(selectedManageIpo.marginAmountHKD);
      setEditOversub(selectedManageIpo.oversubscribed);
      setEditClawback(selectedManageIpo.clawbackEstPct);
      setEditCornerstone(selectedManageIpo.cornerstonePct);
      setSettleGrey(
        selectedManageIpo.greyMarketReturnPct != null
          ? String(selectedManageIpo.greyMarketReturnPct)
          : ""
      );
      setSettleFirstDay(
        selectedManageIpo.firstDayReturnPct != null
          ? String(selectedManageIpo.firstDayReturnPct)
          : ""
      );
    }
  }, [selectedManageIpo?.id]);

  async function handleUpdateMetrics() {
    if (!selectedManageIpo) return;
    setManageBusy(true);
    try {
      const res = await fetch(`/api/ipos/${selectedManageIpo.slug}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          marginAmountHKD: editMargin,
          oversubscribed: editOversub,
          clawbackEstPct: editClawback,
          clawbackDesc: `${editClawback}%`,
          cornerstonePct: editCornerstone,
          useLlm: true,
          snapshotNote: `更新孖展 ${editOversub}x / 回拨 ${editClawback}% / 基石 ${editCornerstone}%`,
        }),
      });
      const data = (await res.json()) as {
        error?: string;
        item?: SerializedIpo;
      };
      if (!res.ok || !data.item) throw new Error(data.error || "更新失败");
      await reloadIpos();
      notify(
        "success",
        `已保存 ${selectedManageIpo.name} 参数并重算 AI 评分：${data.item.aiScore} 分（${data.item.aiGrade} 级）。`
      );
    } catch (err) {
      notify("error", err instanceof Error ? err.message : "更新失败");
    } finally {
      setManageBusy(false);
    }
  }

  async function handleSettleListing() {
    if (!selectedManageIpo || settleFirstDay.trim() === "") {
      notify("error", "请输入上市首日收盘涨跌幅（如 18.5 或 -11.4）。");
      return;
    }
    setManageBusy(true);
    try {
      const res = await fetch(`/api/ipos/${selectedManageIpo.slug}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "settle",
          greyMarketReturnPct: settleGrey,
          firstDayReturnPct: Number(settleFirstDay),
        }),
      });
      const data = (await res.json()) as { error?: string };
      if (!res.ok) throw new Error(data.error || "结算失败");
      await reloadIpos();
      notify(
        "success",
        `已完成 ${selectedManageIpo.name} 首日复盘结算，关联大V真实胜率已自动更新。`
      );
    } catch (err) {
      notify("error", err instanceof Error ? err.message : "结算失败");
    } finally {
      setManageBusy(false);
    }
  }

  async function handleDeleteIpo(slug: string, name: string) {
    if (!window.confirm(`确认删除「${name}」及其关联的所有观点与财报数据？`)) {
      return;
    }
    const res = await fetch(`/api/ipos/${slug}`, { method: "DELETE" });
    if (res.ok) {
      await reloadIpos();
      notify("success", `已删除 ${name}。`);
    }
  }

  // =========================================================================
  // TAB 5: OPENAI-COMPATIBLE LLM SETTINGS
  // =========================================================================
  const [llmBaseUrl, setLlmBaseUrl] = useState("https://api.openai.com/v1");
  const [llmApiKey, setLlmApiKey] = useState("");
  const [llmModel, setLlmModel] = useState("gpt-4o-mini");
  const [llmConfigured, setLlmConfigured] = useState(false);
  const [llmBusy, setLlmBusy] = useState(false);

  useEffect(() => {
    fetch("/api/settings/llm")
      .then(
        (r) =>
          r.json() as Promise<{
            baseUrl?: string;
            model?: string;
            apiKeyMasked?: string;
            configured?: boolean;
          }>
      )
      .then((d) => {
        if (d.baseUrl) setLlmBaseUrl(d.baseUrl);
        if (d.model) setLlmModel(d.model);
        if (d.apiKeyMasked) setLlmApiKey(d.apiKeyMasked);
        setLlmConfigured(Boolean(d.configured));
      })
      .catch(() => {});
  }, []);

  async function handleSaveOrTestLlm(action: "save" | "test") {
    setLlmBusy(true);
    setNotice(null);
    try {
      const res = await fetch("/api/settings/llm", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action,
          baseUrl: llmBaseUrl,
          apiKey: llmApiKey,
          model: llmModel,
        }),
      });
      const data = (await res.json()) as {
        ok?: boolean;
        message?: string;
        configured?: boolean;
        apiKeyMasked?: string;
      };
      if (action === "save") {
        setLlmConfigured(Boolean(data.configured));
        if (data.apiKeyMasked) setLlmApiKey(data.apiKeyMasked);
        notify("success", "OpenAI 兼容接口配置已保存至数据库。");
      } else {
        notify(data.ok ? "success" : "error", data.message || "测试完成");
      }
    } catch (err) {
      notify("error", err instanceof Error ? err.message : "操作失败");
    } finally {
      setLlmBusy(false);
    }
  }

  const providerPresets = [
    { name: "OpenAI", url: "https://api.openai.com/v1", model: "gpt-4o-mini" },
    { name: "DeepSeek", url: "https://api.deepseek.com/v1", model: "deepseek-chat" },
    {
      name: "硅基流动 SiliconFlow",
      url: "https://api.siliconflow.cn/v1",
      model: "Qwen/Qwen2.5-72B-Instruct",
    },
    {
      name: "OpenRouter",
      url: "https://openrouter.ai/api/v1",
      model: "openai/gpt-4o-mini",
    },
    {
      name: "本地 Ollama",
      url: "http://127.0.0.1:11434/v1",
      model: "qwen2.5:14b",
    },
  ];

  return (
    <div className="space-y-6 animate-sheet">
      {/* Masthead */}
      <section className="rounded-lg surface-card overflow-hidden">
        <div
          className="h-[3px] w-full"
          style={{ backgroundColor: "var(--primary)" }}
        />
        <div className="p-6 flex flex-wrap items-center justify-between gap-4">
          <div className="space-y-1">
            <h1 className="font-serif-display text-2xl font-bold">
              数据采集与 AI 工作台
            </h1>
            <p className="text-xs" style={{ color: "var(--muted)" }}>
              管理大V实名观点自动抓取、港股新股日历同步、招股书解析建档、首日复盘结算与大模型接口
            </p>
          </div>
          <span
            className={`text-xs px-2.5 py-1 rounded border font-semibold ${
              llmConfigured ? "tone-success" : "tone-muted"
            }`}
          >
            {llmConfigured
              ? `OpenAI 兼容接口已启用 (${llmModel})`
              : "未配置 API Key（规则引擎可正常使用）"}
          </span>
        </div>
      </section>

      {/* Architectural Underline Tabs */}
      <div
        className="border-b flex items-center gap-2 sm:gap-5 overflow-x-auto"
        style={{ borderColor: "var(--border)" }}
      >
        {(
          [
            ["opinion", "大V观点抓取与收录"],
            ["sync", "港股新股日历同步"],
            ["pdf", "招股书 PDF 建档"],
            ["manage", "参数维护与首日复盘"],
            ["settings", "OpenAI 接口配置"],
          ] as const
        ).map(([k, label]) => {
          const active = tab === k;
          return (
            <button
              key={k}
              onClick={() => {
                setTab(k);
                setNotice(null);
              }}
              className="relative pb-3 pt-1 px-1 text-[13px] whitespace-nowrap cursor-pointer transition-colors"
              style={{
                color: active ? "var(--fg)" : "var(--muted)",
                fontWeight: active ? 600 : 500,
              }}
            >
              <span>{label}</span>
              {active && (
                <span
                  className="absolute bottom-0 left-0 right-0 h-[2px]"
                  style={{ backgroundColor: "var(--primary)" }}
                />
              )}
            </button>
          );
        })}
      </div>

      {/* Feedback Banner */}
      {notice && (
        <div
          className={`p-3.5 rounded border text-xs flex items-center justify-between gap-3 ${
            notice.type === "success"
              ? "tone-success"
              : notice.type === "error"
                ? "tone-error"
                : "tone-primary"
          }`}
        >
          <span>{notice.text}</span>
          <button
            onClick={() => setNotice(null)}
            className="font-medium underline cursor-pointer shrink-0"
          >
            关闭
          </button>
        </div>
      )}

      {/* TAB 1: OPINION CRAWL & MANUAL PARSER */}
      {tab === "opinion" && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
          <div className="lg:col-span-5 p-6 rounded-lg surface-card space-y-4 text-xs">
            <h2 className="font-serif-display text-base font-bold">
              抓取公开大V或粘贴原文链接
            </h2>

            <label className="block space-y-1.5">
              <span style={{ color: "var(--muted)" }}>关联港股新股</span>
              <select
                value={opIpoSlug}
                onChange={(e) => setOpIpoSlug(e.target.value)}
                className="w-full px-3 py-2 rounded border text-xs"
                style={{
                  borderColor: "var(--border)",
                  backgroundColor: "var(--bg)",
                }}
              >
                {ipos.map((i) => (
                  <option key={i.slug} value={i.slug}>
                    {i.name} ({i.code})
                  </option>
                ))}
              </select>
            </label>

            <div
              className="p-4 rounded border space-y-2.5"
              style={{
                borderColor: "color-mix(in srgb, var(--primary) 30%, var(--border))",
                backgroundColor: "color-mix(in srgb, var(--primary) 4%, var(--subtle))",
              }}
            >
              <div className="font-semibold">全自动抓取东方财富财富号大V专栏</div>
              <p style={{ color: "var(--fg-secondary)" }} className="leading-relaxed">
                自动搜索该新股实名大V打新分析文章、拉取全文结论、完成五档标准化评级并保留原文出处链接。
              </p>
              <button
                onClick={handleAutoCrawlOpinions}
                disabled={opCrawling}
                className="w-full py-2 rounded font-semibold inline-flex items-center justify-center gap-1.5 cursor-pointer hover:opacity-90 disabled:opacity-50"
                style={{
                  backgroundColor: "var(--primary)",
                  color: "var(--primary-fg)",
                }}
              >
                {opCrawling ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <RefreshCw className="w-3.5 h-3.5" />
                )}
                <span>
                  {opCrawling ? "正在抓取真实大V观点..." : "一键抓取最新真实大V观点"}
                </span>
              </button>
            </div>

            <div
              className="pt-3 border-t space-y-3"
              style={{ borderColor: "var(--border)" }}
            >
              <div className="font-semibold">或手动录入单篇链接 / 正文</div>
              <label className="block space-y-1">
                <span style={{ color: "var(--muted)" }}>
                  原文链接 URL（微信公众号 / 雪球 / 财富号 / 博客）
                </span>
                <input
                  type="url"
                  value={opUrl}
                  onChange={(e) => setOpUrl(e.target.value)}
                  placeholder="https://caifuhao.eastmoney.com/news/..."
                  className="w-full px-3 py-2 rounded border text-xs font-mono-num"
                  style={{
                    borderColor: "var(--border)",
                    backgroundColor: "var(--bg)",
                  }}
                />
              </label>

              <label className="block space-y-1">
                <span style={{ color: "var(--muted)" }}>
                  原文正文（如遇站点反爬可直接粘贴正文）
                </span>
                <textarea
                  rows={5}
                  value={opRawText}
                  onChange={(e) => setOpRawText(e.target.value)}
                  placeholder="粘贴大V关于该新股的分析正文，自动提取五档评级与核心论据..."
                  className="w-full px-3 py-2 rounded border text-xs leading-relaxed"
                  style={{
                    borderColor: "var(--border)",
                    backgroundColor: "var(--bg)",
                  }}
                />
              </label>

              <button
                onClick={handleParseOpinion}
                disabled={opParsing}
                className="w-full py-2 rounded border font-semibold inline-flex items-center justify-center gap-1.5 cursor-pointer hover:opacity-85 disabled:opacity-50"
                style={{
                  borderColor: "var(--border-strong)",
                  backgroundColor: "var(--subtle)",
                  color: "var(--fg)",
                }}
              >
                {opParsing ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <Sparkles className="w-3.5 h-3.5" />
                )}
                <span>{opParsing ? "解析中..." : "提取评级与核心论据"}</span>
              </button>
            </div>
          </div>

          <div className="lg:col-span-7 p-6 rounded-lg surface-card space-y-4 text-xs">
            <h2 className="font-serif-display text-base font-bold">
              核对标准化评级并入库
            </h2>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <label className="space-y-1">
                <span style={{ color: "var(--muted)" }}>大V / 专栏名称 *</span>
                <input
                  value={opAuthor}
                  onChange={(e) => setOpAuthor(e.target.value)}
                  placeholder="例如：郭二侠说财"
                  className="w-full px-2.5 py-2 rounded border"
                  style={{
                    borderColor: "var(--border)",
                    backgroundColor: "var(--bg)",
                  }}
                />
              </label>
              <label className="space-y-1">
                <span style={{ color: "var(--muted)" }}>来源渠道</span>
                <select
                  value={opPlatform}
                  onChange={(e) => setOpPlatform(e.target.value)}
                  className="w-full px-2.5 py-2 rounded border"
                  style={{
                    borderColor: "var(--border)",
                    backgroundColor: "var(--bg)",
                  }}
                >
                  {[
                    "东方财富财富号",
                    "雪球",
                    "微信公众号",
                    "富途牛牛",
                    "财经媒体专栏",
                    "券商研报",
                  ].map((p) => (
                    <option key={p} value={p}>
                      {p}
                    </option>
                  ))}
                </select>
              </label>
              <label className="space-y-1">
                <span style={{ color: "var(--muted)" }}>标准化立场评级 *</span>
                <select
                  value={opStance}
                  onChange={(e) => setOpStance(e.target.value as StanceKey)}
                  className="w-full px-2.5 py-2 rounded border font-semibold"
                  style={{
                    borderColor: "var(--border)",
                    backgroundColor: "var(--bg)",
                  }}
                >
                  {(
                    Object.entries(STANCE_META) as [
                      StanceKey,
                      { label: string },
                    ][]
                  ).map(([k, v]) => (
                    <option key={k} value={k}>
                      {v.label}
                    </option>
                  ))}
                </select>
              </label>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <label className="sm:col-span-2 space-y-1">
                <span style={{ color: "var(--muted)" }}>观点标题 *</span>
                <input
                  value={opTitle}
                  onChange={(e) => setOpTitle(e.target.value)}
                  placeholder="文章标题或核心判断"
                  className="w-full px-2.5 py-2 rounded border"
                  style={{
                    borderColor: "var(--border)",
                    backgroundColor: "var(--bg)",
                  }}
                />
              </label>
              <label className="space-y-1">
                <span style={{ color: "var(--muted)" }}>认证标签</span>
                <input
                  value={opFollowers}
                  onChange={(e) => setOpFollowers(e.target.value)}
                  className="w-full px-2.5 py-2 rounded border"
                  style={{
                    borderColor: "var(--border)",
                    backgroundColor: "var(--bg)",
                  }}
                />
              </label>
            </div>

            <label className="block space-y-1">
              <span style={{ color: "var(--muted)" }}>
                核心论据摘要（每行一条，建议 2–3 条）
              </span>
              <textarea
                rows={4}
                value={opSummaryText}
                onChange={(e) => setOpSummaryText(e.target.value)}
                className="w-full px-2.5 py-2 rounded border leading-relaxed"
                style={{
                  borderColor: "var(--border)",
                  backgroundColor: "var(--bg)",
                }}
              />
            </label>

            <label className="block space-y-1">
              <span style={{ color: "var(--muted)" }}>原文关键金句摘录</span>
              <input
                value={opQuote}
                onChange={(e) => setOpQuote(e.target.value)}
                placeholder="保留作者原话，便于在溯源弹窗中核验"
                className="w-full px-2.5 py-2 rounded border"
                style={{
                  borderColor: "var(--border)",
                  backgroundColor: "var(--bg)",
                }}
              />
            </label>

            <label className="block space-y-1">
              <span style={{ color: "var(--muted)" }}>评级映射溯源依据</span>
              <input
                value={opNote}
                onChange={(e) => setOpNote(e.target.value)}
                className="w-full px-2.5 py-2 rounded border"
                style={{
                  borderColor: "var(--border)",
                  backgroundColor: "var(--bg)",
                }}
              />
            </label>

            <div className="flex items-center justify-between pt-2">
              {opIpoSlug && (
                <Link
                  href={`/ipo/${opIpoSlug}?tab=public`}
                  className="font-medium hover:underline"
                  style={{ color: "var(--link)" }}
                >
                  查看该股公开观点页
                </Link>
              )}
              <button
                onClick={handleSaveOpinion}
                disabled={opSaving}
                className="px-4 py-2 rounded font-semibold inline-flex items-center gap-1.5 cursor-pointer hover:opacity-90 disabled:opacity-50"
                style={{
                  backgroundColor: "var(--success)",
                  color: "#ffffff",
                }}
              >
                <CheckCircle2 className="w-3.5 h-3.5" />
                <span>{opSaving ? "保存中..." : "保存观点并更新共识"}</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* TAB 2: FREE HK IPO SYNC */}
      {tab === "sync" && (
        <div className="p-6 rounded-lg surface-card space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="font-serif-display text-base font-bold">
                AAStocks 港股新股日历实时同步
              </h2>
              <p className="text-xs mt-0.5" style={{ color: "var(--muted)" }}>
                导入新股时自动拉取招股书近 3 年财报、港股可比同行估值及东方财富财富号大V观点
              </p>
            </div>
            <button
              onClick={handleFetchFreeIpos}
              disabled={syncLoading}
              className="px-4 py-2 rounded text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer hover:opacity-90 disabled:opacity-50"
              style={{
                backgroundColor: "var(--primary)",
                color: "var(--primary-fg)",
              }}
            >
              <RefreshCw
                className={`w-3.5 h-3.5 ${syncLoading ? "animate-spin" : ""}`}
              />
              <span>{syncLoading ? "拉取中..." : "拉取最新港股新股列表"}</span>
            </button>
          </div>

          {freeList.length === 0 ? (
            <div
              className="p-10 rounded border surface-subtle text-center text-xs"
              style={{ borderColor: "var(--border)", color: "var(--muted)" }}
            >
              点击右上角「拉取最新港股新股列表」，实时获取港交所当前招股与近期上市标的。
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-xs text-left border-collapse">
                <thead>
                  <tr
                    className="border-b"
                    style={{
                      borderColor: "var(--border-strong)",
                      color: "var(--muted)",
                    }}
                  >
                    <th className="py-2.5 px-3 font-medium">代码</th>
                    <th className="py-2.5 px-3 font-medium">名称</th>
                    <th className="py-2.5 px-3 font-medium">行业</th>
                    <th className="py-2.5 px-3 font-medium text-right">
                      发行价 / 入场费
                    </th>
                    <th className="py-2.5 px-3 font-medium text-right">上市日期</th>
                    <th className="py-2.5 px-3 font-medium text-right">超购倍数</th>
                    <th className="py-2.5 px-3 font-medium text-right">首日涨跌</th>
                    <th className="py-2.5 px-3 font-medium text-right">操作</th>
                  </tr>
                </thead>
                <tbody>
                  {freeList.map((c) => (
                    <tr
                      key={c.code}
                      className="border-b"
                      style={{ borderColor: "var(--border)" }}
                    >
                      <td className="py-3 px-3 font-mono-num">{c.code}</td>
                      <td className="py-3 px-3 font-semibold">{c.name}</td>
                      <td className="py-3 px-3" style={{ color: "var(--muted)" }}>
                        {c.industry}
                      </td>
                      <td className="py-3 px-3 text-right font-mono-num">
                        HK${" "}
                        {c.priceMin === c.priceMax
                          ? c.priceMin
                          : `${c.priceMin}–${c.priceMax}`}{" "}
                        / {Math.round(c.entryFee).toLocaleString()}
                      </td>
                      <td className="py-3 px-3 text-right font-mono-num">
                        {c.listingDate || "待定"}
                      </td>
                      <td className="py-3 px-3 text-right font-mono-num">
                        {c.oversubscribed != null ? `${c.oversubscribed}x` : "—"}
                      </td>
                      <td
                        className="py-3 px-3 text-right font-mono-num font-semibold"
                        style={{
                          color:
                            c.firstDayReturnPct == null
                              ? "var(--muted)"
                              : c.firstDayReturnPct >= 0
                                ? "var(--success)"
                                : "var(--error)",
                        }}
                      >
                        {c.firstDayReturnPct != null
                          ? `${c.firstDayReturnPct >= 0 ? "+" : ""}${c.firstDayReturnPct}%`
                          : "待上市"}
                      </td>
                      <td className="py-3 px-3 text-right">
                        {c.alreadyImported ? (
                          <Link
                            href={`/ipo/${c.slug}`}
                            className="font-medium hover:underline"
                            style={{ color: "var(--link)" }}
                          >
                            已入库 · 打开
                          </Link>
                        ) : (
                          <button
                            onClick={() => handleImportCandidate(c)}
                            disabled={importingCode === c.code}
                            className="px-2.5 py-1 rounded border tone-primary font-semibold cursor-pointer hover:opacity-80 disabled:opacity-50"
                          >
                            {importingCode === c.code ? "同步中..." : "导入新股"}
                          </button>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {/* TAB 3: PROSPECTUS PDF PARSER */}
      {tab === "pdf" && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 text-xs">
          <div className="lg:col-span-5 p-6 rounded-lg surface-card space-y-4">
            <h2 className="font-serif-display text-base font-bold">
              上传招股书 PDF 或粘贴招股书概要
            </h2>
            <p style={{ color: "var(--muted)" }} className="leading-relaxed">
              支持港交所披露易招股书 PDF 文件，自动抽取业务、收入结构、近三年财报、基石与风险排雷项。
            </p>
            <label
              className="block p-5 rounded border border-dashed text-center cursor-pointer surface-subtle"
              style={{ borderColor: "var(--border-strong)" }}
            >
              <input
                type="file"
                accept="application/pdf"
                onChange={(e) => setPdfFile(e.target.files?.[0] || null)}
                className="hidden"
              />
              <FileUp
                className="w-5 h-5 mx-auto mb-2"
                style={{ color: "var(--primary)" }}
              />
              <div className="font-semibold">
                {pdfFile ? `已选文件：${pdfFile.name}` : "选择招股书 PDF 文件"}
              </div>
              <div className="mt-0.5" style={{ color: "var(--muted)" }}>
                本地解析文本，无需外部文档服务
              </div>
            </label>

            <label className="block space-y-1">
              <span style={{ color: "var(--muted)" }}>
                或直接粘贴招股书概要正文
              </span>
              <textarea
                rows={6}
                value={pdfRawText}
                onChange={(e) => setPdfRawText(e.target.value)}
                placeholder="粘贴公司业务简介、发售价格区间、基石与近三年财务数字..."
                className="w-full px-3 py-2 rounded border"
                style={{
                  borderColor: "var(--border)",
                  backgroundColor: "var(--bg)",
                }}
              />
            </label>

            <button
              onClick={handleParseProspectus}
              disabled={pdfParsing}
              className="w-full py-2.5 rounded font-semibold inline-flex items-center justify-center gap-1.5 cursor-pointer hover:opacity-90 disabled:opacity-50"
              style={{
                backgroundColor: "var(--primary)",
                color: "var(--primary-fg)",
              }}
            >
              {pdfParsing ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <Sparkles className="w-3.5 h-3.5" />
              )}
              <span>{pdfParsing ? "正在解析..." : "解析招股书草稿"}</span>
            </button>
          </div>

          <div className="lg:col-span-7 p-6 rounded-lg surface-card space-y-4">
            <h2 className="font-serif-display text-base font-bold">
              解析结果核对与建档
            </h2>
            {!parsedDraft ? (
              <div
                className="p-12 rounded border surface-subtle text-center"
                style={{ borderColor: "var(--border)", color: "var(--muted)" }}
              >
                左侧上传 PDF 或粘贴文本解析后，将在此展示结构化草稿，核对后可一键建档。
              </div>
            ) : (
              <div className="space-y-3.5">
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <label className="space-y-1">
                    <span style={{ color: "var(--muted)" }}>股票代码</span>
                    <input
                      value={parsedDraft.code}
                      onChange={(e) =>
                        setParsedDraft({ ...parsedDraft, code: e.target.value })
                      }
                      className="w-full px-2.5 py-1.5 rounded border font-mono-num"
                      style={{
                        borderColor: "var(--border)",
                        backgroundColor: "var(--bg)",
                      }}
                    />
                  </label>
                  <label className="space-y-1">
                    <span style={{ color: "var(--muted)" }}>公司简称</span>
                    <input
                      value={parsedDraft.name}
                      onChange={(e) =>
                        setParsedDraft({ ...parsedDraft, name: e.target.value })
                      }
                      className="w-full px-2.5 py-1.5 rounded border"
                      style={{
                        borderColor: "var(--border)",
                        backgroundColor: "var(--bg)",
                      }}
                    />
                  </label>
                  <label className="space-y-1">
                    <span style={{ color: "var(--muted)" }}>行业赛道</span>
                    <input
                      value={parsedDraft.sector}
                      onChange={(e) =>
                        setParsedDraft({
                          ...parsedDraft,
                          sector: e.target.value,
                        })
                      }
                      className="w-full px-2.5 py-1.5 rounded border"
                      style={{
                        borderColor: "var(--border)",
                        backgroundColor: "var(--bg)",
                      }}
                    />
                  </label>
                </div>

                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                  <label className="space-y-1">
                    <span style={{ color: "var(--muted)" }}>招股价下限</span>
                    <input
                      type="number"
                      step="0.1"
                      value={parsedDraft.priceMin}
                      onChange={(e) =>
                        setParsedDraft({
                          ...parsedDraft,
                          priceMin: Number(e.target.value),
                        })
                      }
                      className="w-full px-2.5 py-1.5 rounded border font-mono-num"
                      style={{
                        borderColor: "var(--border)",
                        backgroundColor: "var(--bg)",
                      }}
                    />
                  </label>
                  <label className="space-y-1">
                    <span style={{ color: "var(--muted)" }}>招股价上限</span>
                    <input
                      type="number"
                      step="0.1"
                      value={parsedDraft.priceMax}
                      onChange={(e) =>
                        setParsedDraft({
                          ...parsedDraft,
                          priceMax: Number(e.target.value),
                        })
                      }
                      className="w-full px-2.5 py-1.5 rounded border font-mono-num"
                      style={{
                        borderColor: "var(--border)",
                        backgroundColor: "var(--bg)",
                      }}
                    />
                  </label>
                  <label className="space-y-1">
                    <span style={{ color: "var(--muted)" }}>每手股数</span>
                    <input
                      type="number"
                      value={parsedDraft.lotSize}
                      onChange={(e) =>
                        setParsedDraft({
                          ...parsedDraft,
                          lotSize: Number(e.target.value),
                        })
                      }
                      className="w-full px-2.5 py-1.5 rounded border font-mono-num"
                      style={{
                        borderColor: "var(--border)",
                        backgroundColor: "var(--bg)",
                      }}
                    />
                  </label>
                  <label className="space-y-1">
                    <span style={{ color: "var(--muted)" }}>基石占比 (%)</span>
                    <input
                      type="number"
                      value={parsedDraft.cornerstonePct}
                      onChange={(e) =>
                        setParsedDraft({
                          ...parsedDraft,
                          cornerstonePct: Number(e.target.value),
                        })
                      }
                      className="w-full px-2.5 py-1.5 rounded border font-mono-num"
                      style={{
                        borderColor: "var(--border)",
                        backgroundColor: "var(--bg)",
                      }}
                    />
                  </label>
                </div>

                <label className="block space-y-1">
                  <span style={{ color: "var(--muted)" }}>一句话业务速览</span>
                  <textarea
                    rows={3}
                    value={parsedDraft.oneLiner}
                    onChange={(e) =>
                      setParsedDraft({
                        ...parsedDraft,
                        oneLiner: e.target.value,
                      })
                    }
                    className="w-full px-2.5 py-1.5 rounded border"
                    style={{
                      borderColor: "var(--border)",
                      backgroundColor: "var(--bg)",
                    }}
                  />
                </label>

                <div
                  className="pt-3 border-t flex flex-wrap items-center justify-between gap-2"
                  style={{ borderColor: "var(--border)" }}
                >
                  <span style={{ color: "var(--muted)" }}>
                    已提取{" "}
                    <strong className="font-mono-num" style={{ color: "var(--fg)" }}>
                      {parsedDraft.financials.length}
                    </strong>{" "}
                    期财报 /{" "}
                    <strong className="font-mono-num" style={{ color: "var(--fg)" }}>
                      {parsedDraft.redFlags.length}
                    </strong>{" "}
                    条排雷 /{" "}
                    <strong className="font-mono-num" style={{ color: "var(--fg)" }}>
                      {parsedDraft.cornerstones.length}
                    </strong>{" "}
                    家基石
                  </span>
                  <button
                    onClick={handleCreateFromDraft}
                    disabled={creatingIpo}
                    className="px-4 py-2 rounded font-semibold cursor-pointer hover:opacity-90 disabled:opacity-50"
                    style={{
                      backgroundColor: "var(--success)",
                      color: "#ffffff",
                    }}
                  >
                    {creatingIpo ? "建档中..." : "新建标的并生成 AI 评级"}
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {/* TAB 4: MANAGE & SETTLE */}
      {tab === "manage" && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 text-xs">
          <div className="lg:col-span-5 p-5 rounded-lg surface-card space-y-3">
            <h2 className="font-serif-display text-base font-bold">
              库内新股列表 ({ipos.length})
            </h2>
            <div className="divide-y" style={{ borderColor: "var(--border)" }}>
              {ipos.map((item) => {
                const selected = selectedManageIpo?.id === item.id;
                return (
                  <div
                    key={item.id}
                    onClick={() => setManageSlug(item.slug)}
                    className="py-3 px-3 cursor-pointer flex items-center justify-between gap-2 transition-colors"
                    style={
                      selected
                        ? {
                            backgroundColor:
                              "color-mix(in srgb, var(--primary) 8%, transparent)",
                            borderLeft: "3px solid var(--primary)",
                          }
                        : undefined
                    }
                  >
                    <div>
                      <div className="font-semibold">
                        {item.name}
                        <span
                          className="font-mono-num font-normal ml-1.5"
                          style={{ color: "var(--muted)" }}
                        >
                          {item.code}
                        </span>
                      </div>
                      <div
                        className="mt-0.5 font-mono-num text-[11px]"
                        style={{ color: "var(--muted)" }}
                      >
                        {item.statusLabel} · AI {item.aiScore}分({item.aiGrade}) ·{" "}
                        {item.publicSummary.total} 篇观点
                      </div>
                    </div>
                    <button
                      onClick={(e) => {
                        e.stopPropagation();
                        handleDeleteIpo(item.slug, item.name);
                      }}
                      title="删除该新股"
                      className="p-1.5 rounded hover:opacity-80 cursor-pointer"
                      style={{ color: "var(--error)" }}
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                );
              })}
            </div>
          </div>

          {selectedManageIpo && (
            <div className="lg:col-span-7 space-y-5">
              <div className="p-6 rounded-lg surface-card space-y-4">
                <div className="flex items-center justify-between">
                  <h2 className="font-serif-display text-base font-bold">
                    孖展与回拨参数维护 — {selectedManageIpo.name}
                  </h2>
                  <Link
                    href={`/ipo/${selectedManageIpo.slug}`}
                    className="font-medium hover:underline"
                    style={{ color: "var(--link)" }}
                  >
                    打开决策台
                  </Link>
                </div>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                  <label className="space-y-1">
                    <span style={{ color: "var(--muted)" }}>孖展总额(亿HKD)</span>
                    <input
                      type="number"
                      step="0.1"
                      value={editMargin}
                      onChange={(e) => setEditMargin(Number(e.target.value))}
                      className="w-full px-2.5 py-1.5 rounded border font-mono-num"
                      style={{
                        borderColor: "var(--border)",
                        backgroundColor: "var(--bg)",
                      }}
                    />
                  </label>
                  <label className="space-y-1">
                    <span style={{ color: "var(--muted)" }}>超购倍数 (x)</span>
                    <input
                      type="number"
                      step="0.5"
                      value={editOversub}
                      onChange={(e) => setEditOversub(Number(e.target.value))}
                      className="w-full px-2.5 py-1.5 rounded border font-mono-num"
                      style={{
                        borderColor: "var(--border)",
                        backgroundColor: "var(--bg)",
                      }}
                    />
                  </label>
                  <label className="space-y-1">
                    <span style={{ color: "var(--muted)" }}>预计回拨 (%)</span>
                    <input
                      type="number"
                      step="1"
                      value={editClawback}
                      onChange={(e) => setEditClawback(Number(e.target.value))}
                      className="w-full px-2.5 py-1.5 rounded border font-mono-num"
                      style={{
                        borderColor: "var(--border)",
                        backgroundColor: "var(--bg)",
                      }}
                    />
                  </label>
                  <label className="space-y-1">
                    <span style={{ color: "var(--muted)" }}>基石占比 (%)</span>
                    <input
                      type="number"
                      step="0.5"
                      value={editCornerstone}
                      onChange={(e) =>
                        setEditCornerstone(Number(e.target.value))
                      }
                      className="w-full px-2.5 py-1.5 rounded border font-mono-num"
                      style={{
                        borderColor: "var(--border)",
                        backgroundColor: "var(--bg)",
                      }}
                    />
                  </label>
                </div>
                <button
                  onClick={handleUpdateMetrics}
                  disabled={manageBusy}
                  className="px-4 py-2 rounded font-semibold cursor-pointer hover:opacity-90 disabled:opacity-50"
                  style={{
                    backgroundColor: "var(--primary)",
                    color: "var(--primary-fg)",
                  }}
                >
                  {manageBusy ? "保存重算中..." : "保存参数并重算 AI 评分"}
                </button>
              </div>

              <div className="p-6 rounded-lg surface-card space-y-4">
                <h2 className="font-serif-display text-base font-bold">
                  上市首日复盘结算
                </h2>
                <p style={{ color: "var(--muted)" }} className="leading-relaxed">
                  挂牌收盘后录入暗盘与首日涨跌幅，自动标记为已上市复盘并结算关联大V真实胜率。
                </p>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <label className="space-y-1">
                    <span style={{ color: "var(--muted)" }}>暗盘涨跌幅 (%)</span>
                    <input
                      type="number"
                      step="0.1"
                      value={settleGrey}
                      onChange={(e) => setSettleGrey(e.target.value)}
                      placeholder="例如 14.5 或 -6.2"
                      className="w-full px-2.5 py-1.5 rounded border font-mono-num"
                      style={{
                        borderColor: "var(--border)",
                        backgroundColor: "var(--bg)",
                      }}
                    />
                  </label>
                  <label className="space-y-1">
                    <span style={{ color: "var(--muted)" }}>首日收盘涨跌幅 (%) *</span>
                    <input
                      type="number"
                      step="0.1"
                      value={settleFirstDay}
                      onChange={(e) => setSettleFirstDay(e.target.value)}
                      placeholder="例如 22.8 或 -23.1"
                      className="w-full px-2.5 py-1.5 rounded border font-mono-num"
                      style={{
                        borderColor: "var(--border)",
                        backgroundColor: "var(--bg)",
                      }}
                    />
                  </label>
                </div>
                <button
                  onClick={handleSettleListing}
                  disabled={manageBusy}
                  className="px-4 py-2 rounded font-semibold cursor-pointer hover:opacity-90 disabled:opacity-50"
                  style={{ backgroundColor: "var(--warning)", color: "#ffffff" }}
                >
                  结算首日涨跌并更新复盘库
                </button>
              </div>
            </div>
          )}
        </div>
      )}

      {/* TAB 5: OPENAI-COMPATIBLE SETTINGS */}
      {tab === "settings" && (
        <div className="p-6 rounded-lg surface-card max-w-2xl space-y-5 text-xs">
          <div className="space-y-1">
            <h2 className="font-serif-display text-base font-bold">
              OpenAI 兼容大模型接口配置
            </h2>
            <p style={{ color: "var(--muted)" }} className="leading-relaxed">
              用于大V长文深度立场提炼、招股书 PDF 速读解析以及 AI 独立策略润色（客观得分仍严格由六维公式计算）。
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            <span style={{ color: "var(--muted)" }}>常用服务商预设：</span>
            {providerPresets.map((p) => (
              <button
                key={p.name}
                onClick={() => {
                  setLlmBaseUrl(p.url);
                  setLlmModel(p.model);
                }}
                className="px-2.5 py-1 rounded border surface-subtle cursor-pointer hover:opacity-80"
                style={{ borderColor: "var(--border)" }}
              >
                {p.name}
              </button>
            ))}
          </div>

          <div className="space-y-3.5">
            <label className="block space-y-1">
              <span style={{ color: "var(--muted)" }}>
                Base URL（兼容 /chat/completions）
              </span>
              <input
                value={llmBaseUrl}
                onChange={(e) => setLlmBaseUrl(e.target.value)}
                placeholder="https://api.openai.com/v1"
                className="w-full px-3 py-2 rounded border font-mono-num"
                style={{
                  borderColor: "var(--border)",
                  backgroundColor: "var(--bg)",
                }}
              />
            </label>

            <label className="block space-y-1">
              <span style={{ color: "var(--muted)" }}>
                API Key（仅保存在你的私有数据库中，不上传第三方）
              </span>
              <input
                type="password"
                value={llmApiKey}
                onChange={(e) => setLlmApiKey(e.target.value)}
                placeholder="sk-..."
                className="w-full px-3 py-2 rounded border font-mono-num"
                style={{
                  borderColor: "var(--border)",
                  backgroundColor: "var(--bg)",
                }}
              />
            </label>

            <label className="block space-y-1">
              <span style={{ color: "var(--muted)" }}>模型名称 (Model)</span>
              <input
                value={llmModel}
                onChange={(e) => setLlmModel(e.target.value)}
                placeholder="gpt-4o-mini / deepseek-chat / Qwen/Qwen2.5-72B-Instruct"
                className="w-full px-3 py-2 rounded border font-mono-num"
                style={{
                  borderColor: "var(--border)",
                  backgroundColor: "var(--bg)",
                }}
              />
            </label>
          </div>

          <div className="flex flex-wrap items-center gap-2.5 pt-1">
            <button
              onClick={() => handleSaveOrTestLlm("save")}
              disabled={llmBusy}
              className="px-4 py-2 rounded font-semibold cursor-pointer hover:opacity-90 disabled:opacity-50"
              style={{
                backgroundColor: "var(--primary)",
                color: "var(--primary-fg)",
              }}
            >
              保存配置
            </button>
            <button
              onClick={() => handleSaveOrTestLlm("test")}
              disabled={llmBusy}
              className="px-4 py-2 rounded border font-semibold cursor-pointer hover:opacity-80 disabled:opacity-50"
              style={{
                borderColor: "var(--border-strong)",
                backgroundColor: "var(--subtle)",
              }}
            >
              {llmBusy ? "测试中..." : "保存并测试连通性"}
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
