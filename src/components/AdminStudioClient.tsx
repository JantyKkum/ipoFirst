"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import {
  CheckCircle2,
  CloudDownload,
  FileUp,
  KeyRound,
  Loader2,
  MessageSquarePlus,
  RefreshCw,
  Sliders,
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
  // TAB 1: ONE-CLICK KOL OPINION PARSER & SAVE
  // =========================================================================
  const [opIpoSlug, setOpIpoSlug] = useState(
    initialIpoSlug || initialIpos[0]?.slug || ""
  );
  const [opUrl, setOpUrl] = useState("");
  const [opRawText, setOpRawText] = useState("");
  const [opParsing, setOpParsing] = useState(false);
  const [opSaving, setOpSaving] = useState(false);
  const [opCrawling, setOpCrawling] = useState(false);

  async function handleAutoCrawlOpinions() {
    if (!opIpoSlug) {
      notify("error", "请先选择要抓取大V观点的港股新股");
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
        `已自动抓取 ${data.crawledCount ?? 0} 篇公开大V与专栏观点（新增 ${data.addedCount ?? 0} 篇，去重跳过 ${data.skippedCount ?? 0} 篇），共识与分歧预警已更新！`
      );
    } catch (err) {
      notify("error", err instanceof Error ? err.message : "自动抓取失败");
    } finally {
      setOpCrawling(false);
    }
  }

  const [opAuthor, setOpAuthor] = useState("");
  const [opPlatform, setOpPlatform] = useState("雪球");
  const [opFollowers, setOpFollowers] = useState("公开博主");
  const [opTitle, setOpTitle] = useState("");
  const [opStance, setOpStance] = useState<StanceKey>("buy");
  const [opSummaryText, setOpSummaryText] = useState("");
  const [opQuote, setOpQuote] = useState("");
  const [opNote, setOpNote] = useState("");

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
        `观点提取完成（${ex.usedLlm ? "OpenAI 深度语义提取" : "离线规则初筛模式"}），请核对下方字段后点击收录！`
      );
    } catch (err) {
      notify("error", err instanceof Error ? err.message : "网络错误");
    } finally {
      setOpParsing(false);
    }
  }

  async function handleSaveOpinion() {
    if (!opIpoSlug || !opAuthor.trim() || !opTitle.trim()) {
      notify("error", "请先选择新股，并填写作者与观点标题");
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
      notify(
        "success",
        `已成功收录「${opAuthor}」的观点并自动更新公开共识与分歧预警！`
      );
    } catch (err) {
      notify("error", err instanceof Error ? err.message : "保存失败");
    } finally {
      setOpSaving(false);
    }
  }

  // =========================================================================
  // TAB 2: FREE HK IPO SYNC (EASTMONEY)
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
        notify("error", `抓取提示：${data.error}`);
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
        crawledCount?: number;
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
        }自动抓取 ${data.addedCount ?? 0} 篇公开大V观点并完成 AI 量化评分！`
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
      notify("error", "请上传招股书 PDF 文件，或粘贴至少 30 字的招股书概要正文");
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
        `招股书提取完成（提取 ${data.meta?.extractedChars ?? 0} 字符，${
          data.meta?.usedLlm ? "OpenAI 深度解析" : "离线规则初筛"
        }），核对下方信息后可一键建档。`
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
        `成功创建新股 ${data.item.name} (${data.item.code})，AI 独立评级：${data.item.aiScore}分（${data.item.aiGrade}级）！`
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
    selectedManageIpo?.cornerstonePct ?? 30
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
        `已更新 ${selectedManageIpo.name} 参数并重算 AI 评分：${data.item.aiScore}分（${data.item.aiGrade}级）`
      );
    } catch (err) {
      notify("error", err instanceof Error ? err.message : "更新失败");
    } finally {
      setManageBusy(false);
    }
  }

  async function handleSettleListing() {
    if (!selectedManageIpo || settleFirstDay.trim() === "") {
      notify("error", "请输入上市首日收盘涨跌幅（如 18.5 或 -11.4）");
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
        `已完成 ${selectedManageIpo.name} 上市复盘结算，相关大V历史胜率已自动更新！`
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
      notify("success", `已删除 ${name}`);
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
      .then((r) => r.json() as Promise<{ baseUrl?: string; model?: string; apiKeyMasked?: string; configured?: boolean }>)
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
        notify("success", "OpenAI 兼容接口配置已保存至 Cloudflare D1 数据库，立即生效！");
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
    { name: "硅基流动 SiliconFlow", url: "https://api.siliconflow.cn/v1", model: "Qwen/Qwen2.5-72B-Instruct" },
    { name: "OpenRouter", url: "https://openrouter.ai/api/v1", model: "openai/gpt-4o-mini" },
    { name: "本地 Ollama", url: "http://127.0.0.1:11434/v1", model: "qwen2.5:14b" },
  ];

  return (
    <div className="space-y-5">
      <section className="p-5 rounded-xl surface-card flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-lg font-bold">数据采集与 AI 工作台（轻量管理后台）</h1>
          <p className="text-xs mt-0.5" style={{ color: "var(--muted)" }}>
            支持大V原文链接一键提取、免费港股新股日历同步、招股书 PDF 速览建档、首日复盘结算及 OpenAI 兼容接口配置
          </p>
        </div>
        <span
          className={`text-xs px-2.5 py-1 rounded-full border font-medium ${
            llmConfigured ? "tone-success" : "tone-warning"
          }`}
        >
          {llmConfigured
            ? `OpenAI 兼容接口已启用 (${llmModel})`
            : "当前未配置 API Key（离线规则模式可正常使用）"}
        </span>
      </section>

      {/* Tabs */}
      <div className="flex flex-wrap items-center gap-2 text-xs">
        {(
          [
            ["opinion", "大V观点一键收录", MessageSquarePlus],
            ["sync", "免费港股新股同步", CloudDownload],
            ["pdf", "招股书 PDF 速览建档", FileUp],
            ["manage", "参数维护与首日复盘", Sliders],
            ["settings", "OpenAI 兼容接口配置", KeyRound],
          ] as const
        ).map(([k, label, Icon]) => (
          <button
            key={k}
            onClick={() => {
              setTab(k);
              setNotice(null);
            }}
            className="px-3.5 py-2 rounded-lg border font-medium inline-flex items-center gap-1.5 cursor-pointer transition"
            style={
              tab === k
                ? {
                    backgroundColor: "var(--primary)",
                    color: "var(--primary-fg)",
                    borderColor: "var(--primary)",
                  }
                : {
                    borderColor: "var(--border)",
                    backgroundColor: "var(--card)",
                    color: "var(--muted)",
                  }
            }
          >
            <Icon className="w-3.5 h-3.5" />
            <span>{label}</span>
          </button>
        ))}
      </div>

      {/* Feedback Banner */}
      {notice && (
        <div
          className={`p-3.5 rounded-xl border text-xs flex items-center justify-between gap-2 ${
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
            className="underline cursor-pointer shrink-0"
          >
            关闭
          </button>
        </div>
      )}

      {/* TAB 1: OPINION PARSER */}
      {tab === "opinion" && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
          <div className="lg:col-span-5 p-5 rounded-xl surface-card space-y-3.5 text-xs">
            <h2 className="text-sm font-bold">第一步：输入文章链接或粘贴大V正文</h2>
            <label className="block space-y-1">
              <span style={{ color: "var(--muted)" }}>关联港股新股</span>
              <select
                value={opIpoSlug}
                onChange={(e) => setOpIpoSlug(e.target.value)}
                className="w-full px-3 py-2 rounded-lg border text-xs"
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
              className="p-3 rounded-lg border surface-subtle space-y-2"
              style={{ borderColor: "var(--border)" }}
            >
              <div className="font-semibold">全自动抓取公开大V专栏（推荐）</div>
              <p style={{ color: "var(--muted)" }} className="leading-relaxed">
                直接从东方财富财富号大V专栏与公开财经资讯自动抓取该新股最新文章、提炼五档立场并附带真实原文链接。
              </p>
              <button
                onClick={handleAutoCrawlOpinions}
                disabled={opCrawling}
                className="w-full py-2 rounded-lg font-medium inline-flex items-center justify-center gap-1.5 cursor-pointer hover:opacity-90 disabled:opacity-50"
                style={{
                  backgroundColor: "var(--success)",
                  color: "#ffffff",
                }}
              >
                {opCrawling ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : (
                  <RefreshCw className="w-4 h-4" />
                )}
                <span>
                  {opCrawling
                    ? "正在抓取真实大V观点..."
                    : "一键抓取该股最新真实大V观点（财富号+资讯）"}
                </span>
              </button>
            </div>

            <label className="block space-y-1">
              <span style={{ color: "var(--muted)" }}>
                原文链接 URL（支持微信公众号/雪球/富途/博客，溯源跳转用）
              </span>
              <input
                type="url"
                value={opUrl}
                onChange={(e) => setOpUrl(e.target.value)}
                placeholder="https://xueqiu.com/... 或 https://mp.weixin.qq.com/s/..."
                className="w-full px-3 py-2 rounded-lg border text-xs"
                style={{
                  borderColor: "var(--border)",
                  backgroundColor: "var(--bg)",
                }}
              />
            </label>

            <label className="block space-y-1">
              <span style={{ color: "var(--muted)" }}>
                原文正文（可选：若目标网站有反爬，直接复制正文粘贴此处即可）
              </span>
              <textarea
                rows={7}
                value={opRawText}
                onChange={(e) => setOpRawText(e.target.value)}
                placeholder="粘贴大V关于该新股的分析正文，点击下方按钮自动提取 5 档标准化评级、核心论据与金句摘录..."
                className="w-full px-3 py-2 rounded-lg border text-xs leading-relaxed"
                style={{
                  borderColor: "var(--border)",
                  backgroundColor: "var(--bg)",
                }}
              />
            </label>

            <button
              onClick={handleParseOpinion}
              disabled={opParsing}
              className="w-full py-2.5 rounded-lg font-medium inline-flex items-center justify-center gap-1.5 cursor-pointer hover:opacity-90 disabled:opacity-50"
              style={{
                backgroundColor: "var(--primary)",
                color: "var(--primary-fg)",
              }}
            >
              {opParsing ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                <Sparkles className="w-4 h-4" />
              )}
              <span>{opParsing ? "正在抓取并提炼立场..." : "AI 一键抓取并提取评级"}</span>
            </button>
          </div>

          <div className="lg:col-span-7 p-5 rounded-xl surface-card space-y-3.5 text-xs">
            <h2 className="text-sm font-bold">第二步：核对标准化评级并入库</h2>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <label className="space-y-1">
                <span style={{ color: "var(--muted)" }}>大V / 机构名称 *</span>
                <input
                  value={opAuthor}
                  onChange={(e) => setOpAuthor(e.target.value)}
                  placeholder="例如：港股打新老陈"
                  className="w-full px-2.5 py-2 rounded-lg border"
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
                  className="w-full px-2.5 py-2 rounded-lg border"
                  style={{
                    borderColor: "var(--border)",
                    backgroundColor: "var(--bg)",
                  }}
                >
                  {["雪球", "微信公众号", "富途牛牛", "微博", "东财股吧", "券商研报", "公开研报/博客"].map(
                    (p) => (
                      <option key={p} value={p}>
                        {p}
                      </option>
                    )
                  )}
                </select>
              </label>
              <label className="space-y-1">
                <span style={{ color: "var(--muted)" }}>标准化立场评级 *</span>
                <select
                  value={opStance}
                  onChange={(e) => setOpStance(e.target.value as StanceKey)}
                  className="w-full px-2.5 py-2 rounded-lg border font-semibold"
                  style={{
                    borderColor: "var(--border)",
                    backgroundColor: "var(--bg)",
                  }}
                >
                  {(Object.entries(STANCE_META) as [StanceKey, { label: string }][]).map(
                    ([k, v]) => (
                      <option key={k} value={k}>
                        {v.label}
                      </option>
                    )
                  )}
                </select>
              </label>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <label className="sm:col-span-2 space-y-1">
                <span style={{ color: "var(--muted)" }}>观点标题 *</span>
                <input
                  value={opTitle}
                  onChange={(e) => setOpTitle(e.target.value)}
                  placeholder="一句话概括大V核心判断"
                  className="w-full px-2.5 py-2 rounded-lg border"
                  style={{
                    borderColor: "var(--border)",
                    backgroundColor: "var(--bg)",
                  }}
                />
              </label>
              <label className="space-y-1">
                <span style={{ color: "var(--muted)" }}>粉丝量 / 身份标签</span>
                <input
                  value={opFollowers}
                  onChange={(e) => setOpFollowers(e.target.value)}
                  className="w-full px-2.5 py-2 rounded-lg border"
                  style={{
                    borderColor: "var(--border)",
                    backgroundColor: "var(--bg)",
                  }}
                />
              </label>
            </div>

            <label className="block space-y-1">
              <span style={{ color: "var(--muted)" }}>
                核心论据摘要（每行一条，建议 2-3 条）
              </span>
              <textarea
                rows={3}
                value={opSummaryText}
                onChange={(e) => setOpSummaryText(e.target.value)}
                className="w-full px-2.5 py-2 rounded-lg border"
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
                placeholder="“保留原话，便于在弹窗中核验”"
                className="w-full px-2.5 py-2 rounded-lg border"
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
                className="w-full px-2.5 py-2 rounded-lg border"
                style={{
                  borderColor: "var(--border)",
                  backgroundColor: "var(--bg)",
                }}
              />
            </label>

            <div className="flex items-center justify-between pt-1">
              {opIpoSlug && (
                <Link
                  href={`/ipo/${opIpoSlug}?tab=public`}
                  className="underline"
                  style={{ color: "var(--link)" }}
                >
                  前往查看该股公开观点页 →
                </Link>
              )}
              <button
                onClick={handleSaveOpinion}
                disabled={opSaving}
                className="px-4 py-2 rounded-lg font-medium inline-flex items-center gap-1.5 cursor-pointer hover:opacity-90 disabled:opacity-50"
                style={{
                  backgroundColor: "var(--success)",
                  color: "#ffffff",
                }}
              >
                <CheckCircle2 className="w-4 h-4" />
                <span>{opSaving ? "入库中..." : "确认收录并刷新分歧预警"}</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* TAB 2: FREE HK IPO SYNC */}
      {tab === "sync" && (
        <div className="p-5 rounded-xl surface-card space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="text-sm font-bold">免费公开港股新股中心同步（AAStocks 阿思达克公开源）</h2>
              <p className="text-xs mt-0.5" style={{ color: "var(--muted)" }}>
                无需付费行情 API，一键拉取港交所最新招股及近期上市新股，导入时自动同步真实招股财报、港股同业估值及公开大V专栏观点
              </p>
            </div>
            <button
              onClick={handleFetchFreeIpos}
              disabled={syncLoading}
              className="px-4 py-2 rounded-lg text-xs font-medium inline-flex items-center gap-1.5 cursor-pointer hover:opacity-90 disabled:opacity-50"
              style={{
                backgroundColor: "var(--primary)",
                color: "var(--primary-fg)",
              }}
            >
              <RefreshCw className={`w-3.5 h-3.5 ${syncLoading ? "animate-spin" : ""}`} />
              <span>{syncLoading ? "正在拉取免费源..." : "拉取最新港股新股列表"}</span>
            </button>
          </div>

          {freeList.length === 0 ? (
            <div
              className="p-8 rounded-lg border surface-subtle text-center text-xs"
              style={{ borderColor: "var(--border)", color: "var(--muted)" }}
            >
              点击右上角按钮即可从免费公开源实时拉取最新港股 IPO 日历。
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-xs text-left border-collapse">
                <thead>
                  <tr
                    className="border-b"
                    style={{
                      borderColor: "var(--border)",
                      color: "var(--muted)",
                    }}
                  >
                    <th className="py-2 px-3">代码</th>
                    <th className="py-2 px-3">名称</th>
                    <th className="py-2 px-3">行业</th>
                    <th className="py-2 px-3">发行价 / 入场费</th>
                    <th className="py-2 px-3">上市日期</th>
                    <th className="py-2 px-3">超购倍数</th>
                    <th className="py-2 px-3">首日涨跌</th>
                    <th className="py-2 px-3 text-right">操作</th>
                  </tr>
                </thead>
                <tbody>
                  {freeList.map((c) => (
                    <tr
                      key={c.code}
                      className="border-b"
                      style={{ borderColor: "var(--border)" }}
                    >
                      <td className="py-2.5 px-3 font-mono">{c.code}</td>
                      <td className="py-2.5 px-3 font-semibold">{c.name}</td>
                      <td className="py-2.5 px-3">{c.industry}</td>
                      <td className="py-2.5 px-3">
                        HK$ {c.priceMin === c.priceMax ? c.priceMin : `${c.priceMin}-${c.priceMax}`} ·{" "}
                        {Math.round(c.entryFee).toLocaleString()}
                      </td>
                      <td className="py-2.5 px-3">{c.listingDate || "待定"}</td>
                      <td className="py-2.5 px-3">
                        {c.oversubscribed != null ? `${c.oversubscribed}x` : "—"}
                      </td>
                      <td
                        className="py-2.5 px-3 font-semibold"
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
                      <td className="py-2.5 px-3 text-right">
                        {c.alreadyImported ? (
                          <Link
                            href={`/ipo/${c.slug}`}
                            className="underline"
                            style={{ color: "var(--link)" }}
                          >
                            已入库 · 查看
                          </Link>
                        ) : (
                          <button
                            onClick={() => handleImportCandidate(c)}
                            disabled={importingCode === c.code}
                            className="px-2.5 py-1 rounded border tone-primary cursor-pointer hover:opacity-80 disabled:opacity-50"
                          >
                            {importingCode === c.code ? "导入中..." : "+ 一键导入"}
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
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 text-xs">
          <div className="lg:col-span-5 p-5 rounded-xl surface-card space-y-3.5">
            <h2 className="text-sm font-bold">上传招股书 PDF 或粘贴招股书概要</h2>
            <p style={{ color: "var(--muted)" }} className="leading-relaxed">
              支持直接上传从港交所披露易（HKEXnews）下载的招股书 PDF（或概要章节 PDF），系统自动抽取业务、收入结构、近3年财报、基石与财报排雷项。
            </p>
            <label
              className="block p-4 rounded-xl border-2 border-dashed text-center cursor-pointer surface-subtle"
              style={{ borderColor: "var(--border)" }}
            >
              <input
                type="file"
                accept="application/pdf"
                onChange={(e) => setPdfFile(e.target.files?.[0] || null)}
                className="hidden"
              />
              <FileUp className="w-6 h-6 mx-auto mb-1.5" style={{ color: "var(--primary)" }} />
              <div className="font-semibold">
                {pdfFile ? `已选文件：${pdfFile.name}` : "点击选择招股书 PDF 文件"}
              </div>
              <div className="mt-0.5" style={{ color: "var(--muted)" }}>
                本地解析文本，无需外部文档服务
              </div>
            </label>

            <label className="block space-y-1">
              <span style={{ color: "var(--muted)" }}>
                或直接粘贴招股书「概要 / 全球发售」正文
              </span>
              <textarea
                rows={6}
                value={pdfRawText}
                onChange={(e) => setPdfRawText(e.target.value)}
                placeholder="可直接从港交所公告复制公司业务简介、发售价格区间、基石与近三年财务数字粘贴此处..."
                className="w-full px-3 py-2 rounded-lg border"
                style={{
                  borderColor: "var(--border)",
                  backgroundColor: "var(--bg)",
                }}
              />
            </label>

            <button
              onClick={handleParseProspectus}
              disabled={pdfParsing}
              className="w-full py-2.5 rounded-lg font-medium inline-flex items-center justify-center gap-1.5 cursor-pointer hover:opacity-90 disabled:opacity-50"
              style={{
                backgroundColor: "var(--primary)",
                color: "var(--primary-fg)",
              }}
            >
              {pdfParsing ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                <Sparkles className="w-4 h-4" />
              )}
              <span>{pdfParsing ? "正在解析招股书..." : "解析招股书生成速览草稿"}</span>
            </button>
          </div>

          <div className="lg:col-span-7 p-5 rounded-xl surface-card space-y-3.5">
            <h2 className="text-sm font-bold">解析结果核对与一键建档</h2>
            {!parsedDraft ? (
              <div
                className="p-10 rounded-lg border surface-subtle text-center"
                style={{ borderColor: "var(--border)", color: "var(--muted)" }}
              >
                左侧上传 PDF 或粘贴文本解析后，将在此展示结构化新股速览草稿，确认后一键入库并自动计算 AI 6维独立评级。
              </div>
            ) : (
              <div className="space-y-3">
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <label className="space-y-1">
                    <span style={{ color: "var(--muted)" }}>股票代码</span>
                    <input
                      value={parsedDraft.code}
                      onChange={(e) =>
                        setParsedDraft({ ...parsedDraft, code: e.target.value })
                      }
                      className="w-full px-2.5 py-1.5 rounded-lg border font-mono"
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
                      className="w-full px-2.5 py-1.5 rounded-lg border"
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
                        setParsedDraft({ ...parsedDraft, sector: e.target.value })
                      }
                      className="w-full px-2.5 py-1.5 rounded-lg border"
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
                      className="w-full px-2.5 py-1.5 rounded-lg border"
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
                      className="w-full px-2.5 py-1.5 rounded-lg border"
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
                      className="w-full px-2.5 py-1.5 rounded-lg border"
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
                      className="w-full px-2.5 py-1.5 rounded-lg border"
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
                      setParsedDraft({ ...parsedDraft, oneLiner: e.target.value })
                    }
                    className="w-full px-2.5 py-1.5 rounded-lg border"
                    style={{
                      borderColor: "var(--border)",
                      backgroundColor: "var(--bg)",
                    }}
                  />
                </label>

                <div
                  className="p-3 rounded-lg border surface-subtle flex flex-wrap items-center justify-between gap-2"
                  style={{ borderColor: "var(--border)" }}
                >
                  <span>
                    已提取：<strong>{parsedDraft.financials.length}</strong> 期财报 ·{" "}
                    <strong>{parsedDraft.redFlags.length}</strong> 条排雷项 ·{" "}
                    <strong>{parsedDraft.cornerstones.length}</strong> 家基石
                  </span>
                  <button
                    onClick={handleCreateFromDraft}
                    disabled={creatingIpo}
                    className="px-4 py-2 rounded-lg font-medium cursor-pointer hover:opacity-90 disabled:opacity-50"
                    style={{ backgroundColor: "var(--success)", color: "#ffffff" }}
                  >
                    {creatingIpo ? "建档中..." : "确认新建标的并生成 AI 评级"}
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {/* TAB 4: MANAGE & SETTLE */}
      {tab === "manage" && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 text-xs">
          <div className="lg:col-span-5 p-4 rounded-xl surface-card space-y-2.5">
            <h2 className="text-sm font-bold">本地库新股列表 ({ipos.length})</h2>
            <div className="space-y-2">
              {ipos.map((item) => (
                <div
                  key={item.id}
                  onClick={() => setManageSlug(item.slug)}
                  className="p-3 rounded-lg border cursor-pointer flex items-center justify-between gap-2"
                  style={
                    selectedManageIpo?.id === item.id
                      ? {
                          borderColor: "var(--primary)",
                          backgroundColor:
                            "color-mix(in srgb, var(--primary) 10%, var(--card))",
                        }
                      : { borderColor: "var(--border)" }
                  }
                >
                  <div>
                    <div className="font-bold">
                      {item.name}{" "}
                      <span className="font-mono font-normal opacity-75">
                        {item.code}
                      </span>
                    </div>
                    <div style={{ color: "var(--muted)" }} className="mt-0.5">
                      {item.statusLabel} · AI {item.aiScore}分({item.aiGrade}) ·
                      观点 {item.publicSummary.total} 篇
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
              ))}
            </div>
          </div>

          {selectedManageIpo && (
            <div className="lg:col-span-7 space-y-4">
              <div className="p-5 rounded-xl surface-card space-y-3.5">
                <div className="flex items-center justify-between">
                  <h2 className="text-sm font-bold">
                    实时孖展与回拨参数调整 — {selectedManageIpo.name}
                  </h2>
                  <Link
                    href={`/ipo/${selectedManageIpo.slug}`}
                    className="underline"
                    style={{ color: "var(--link)" }}
                  >
                    打开决策台 →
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
                      className="w-full px-2.5 py-1.5 rounded-lg border"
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
                      className="w-full px-2.5 py-1.5 rounded-lg border"
                      style={{
                        borderColor: "var(--border)",
                        backgroundColor: "var(--bg)",
                      }}
                    />
                  </label>
                  <label className="space-y-1">
                    <span style={{ color: "var(--muted)" }}>预计回拨比例 (%)</span>
                    <input
                      type="number"
                      step="1"
                      value={editClawback}
                      onChange={(e) => setEditClawback(Number(e.target.value))}
                      className="w-full px-2.5 py-1.5 rounded-lg border"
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
                      onChange={(e) => setEditCornerstone(Number(e.target.value))}
                      className="w-full px-2.5 py-1.5 rounded-lg border"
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
                  className="px-4 py-2 rounded-lg font-medium cursor-pointer hover:opacity-90 disabled:opacity-50"
                  style={{
                    backgroundColor: "var(--primary)",
                    color: "var(--primary-fg)",
                  }}
                >
                  {manageBusy ? "保存并重算中..." : "保存参数并立即重算 AI 评分"}
                </button>
              </div>

              <div className="p-5 rounded-xl surface-card space-y-3.5">
                <h2 className="text-sm font-bold">上市首日复盘结算（自动更新大V胜率）</h2>
                <p style={{ color: "var(--muted)" }}>
                  新股挂牌收盘后录入暗盘与首日涨跌幅，系统会自动标记为「已上市复盘」，核验 AI 评分表现并结算每位发声大V的胜率。
                </p>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <label className="space-y-1">
                    <span style={{ color: "var(--muted)" }}>暗盘收盘涨跌幅 (%)</span>
                    <input
                      type="number"
                      step="0.1"
                      value={settleGrey}
                      onChange={(e) => setSettleGrey(e.target.value)}
                      placeholder="例如 14.5 或 -6.2"
                      className="w-full px-2.5 py-1.5 rounded-lg border"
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
                      placeholder="例如 22.8 或 -11.4"
                      className="w-full px-2.5 py-1.5 rounded-lg border"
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
                  className="px-4 py-2 rounded-lg font-medium cursor-pointer hover:opacity-90 disabled:opacity-50"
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
        <div className="p-5 rounded-xl surface-card max-w-2xl space-y-4 text-xs">
          <div>
            <h2 className="text-sm font-bold">OpenAI 兼容大模型接口配置</h2>
            <p className="mt-0.5" style={{ color: "var(--muted)" }}>
              用于：① 大V原文一键提炼与五档立场标准化；② 招股书 PDF 深度结构化速读；③ AI 量化策略与证伪红线润色（所有客观分数仍由 6 维公式严格计算）。
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            <span style={{ color: "var(--muted)" }}>快速填入预设：</span>
            {providerPresets.map((p) => (
              <button
                key={p.name}
                onClick={() => {
                  setLlmBaseUrl(p.url);
                  setLlmModel(p.model);
                }}
                className="px-2.5 py-1 rounded-lg border surface-subtle cursor-pointer hover:opacity-80"
                style={{ borderColor: "var(--border)" }}
              >
                {p.name}
              </button>
            ))}
          </div>

          <div className="space-y-3">
            <label className="block space-y-1">
              <span style={{ color: "var(--muted)" }}>Base URL（兼容 /chat/completions）</span>
              <input
                value={llmBaseUrl}
                onChange={(e) => setLlmBaseUrl(e.target.value)}
                placeholder="https://api.openai.com/v1"
                className="w-full px-3 py-2 rounded-lg border font-mono"
                style={{
                  borderColor: "var(--border)",
                  backgroundColor: "var(--bg)",
                }}
              />
            </label>

            <label className="block space-y-1">
              <span style={{ color: "var(--muted)" }}>API Key（仅保存在你的私有 Cloudflare D1 数据库中，不会上传第三方）</span>
              <input
                type="password"
                value={llmApiKey}
                onChange={(e) => setLlmApiKey(e.target.value)}
                placeholder="sk-..."
                className="w-full px-3 py-2 rounded-lg border font-mono"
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
                className="w-full px-3 py-2 rounded-lg border font-mono"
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
              className="px-4 py-2 rounded-lg font-medium cursor-pointer hover:opacity-90 disabled:opacity-50"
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
              className="px-4 py-2 rounded-lg border font-medium cursor-pointer hover:opacity-80 disabled:opacity-50"
              style={{
                borderColor: "var(--border)",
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
