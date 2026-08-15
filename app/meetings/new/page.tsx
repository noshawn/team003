"use client";

// Wow Moment 核心頁：開完會 → 逐字稿 → AI 抽取 → 自動建 CRM → Next Best Action
// 四種輸入：示範會議（離線保險路徑）／即時錄音／上傳音檔／貼上逐字稿
// 任何 AI 呼叫失敗都自動落到內建引擎，台上零風險。

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  CheckCircle2,
  ClipboardPaste,
  FileAudio,
  Loader2,
  Mic,
  PlayCircle,
  ShieldCheck,
  Sparkles,
  Square,
} from "lucide-react";
import { useSales } from "@/lib/store";
import {
  DEMO_DEAL_BASE,
  DEMO_MEETING_EXTRACTION,
  DEMO_MEETING_LINES,
  DEMO_MEETING_META,
} from "@/lib/data/showcase";
import { aiExtract, aiNba, aiTranscribe } from "@/lib/ai/client";
import { Deal, Meeting, MeetingExtraction, NBAResult, TranscriptSegment } from "@/lib/types";
import { Card, Chip, StageBadge } from "@/components/ui";
import { dealForecast, dealProbability } from "@/lib/crm";

type Mode = "pick" | "record" | "paste" | "processing" | "done";
type Phase = "transcribing" | "extracting" | "crm" | "nba" | "done";

const FIELD_LABELS: [keyof MeetingExtraction, string][] = [
  ["company", "客戶名稱"],
  ["contact", "聯絡窗口"],
  ["role", "職稱"],
  ["customerType", "客戶類型"],
  ["plan", "銷售方案"],
  ["need", "客戶需求"],
  ["budget", "預算"],
  ["stage", "銷售階段"],
  ["timeline", "時程"],
  ["decisionMaker", "決策者"],
  ["painPoints", "痛點"],
  ["competitorMentioned", "提及競品"],
  ["decisionCriteria", "決策標準"],
  ["sentimentTone", "會議氛圍"],
  ["urgencyLevel", "急迫程度"],
  ["riskFlags", "風險警示"],
];

export default function NewMeetingPage() {
  const router = useRouter();
  const { deals, addDeal, addMeeting, aiLive } = useSales();

  const [mode, setMode] = useState<Mode>("pick");
  const [phase, setPhase] = useState<Phase>("transcribing");
  const [lines, setLines] = useState<TranscriptSegment[]>([]);
  const [visibleFields, setVisibleFields] = useState(0);
  const [extraction, setExtraction] = useState<MeetingExtraction | null>(null);
  const [nba, setNba] = useState<NBAResult | null>(null);
  const [meetingId, setMeetingId] = useState("");
  const [dealId, setDealId] = useState("");
  const [pasteText, setPasteText] = useState("");
  const [recording, setRecording] = useState(false);
  const [recSecs, setRecSecs] = useState(0);
  const [error, setError] = useState("");
  const [usedLive, setUsedLive] = useState(false);
  const mediaRef = useRef<MediaRecorder | null>(null);
  const chunksRef = useRef<Blob[]>([]);
  const transcriptBoxRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    transcriptBoxRef.current?.scrollTo({ top: 99999, behavior: "smooth" });
  }, [lines]);

  // ===== 共用 pipeline：逐字稿 → 抽取 → CRM → NBA =====
  async function runPipeline(segments: TranscriptSegment[], opts: { title: string; source: Meeting["source"]; preferCanned?: boolean }) {
    setMode("processing");
    setPhase("transcribing");
    setLines([]);

    // 逐句浮現（demo 節奏；真轉寫結果也用同樣的呈現）
    const stepMs = Math.min(420, Math.max(120, 9000 / segments.length));
    for (let i = 0; i < segments.length; i++) {
      await new Promise((r) => setTimeout(r, stepMs));
      setLines(segments.slice(0, i + 1));
    }

    // AI 抽取
    setPhase("extracting");
    const fullText = segments.map((s) => `${s.speaker}：${s.text}`).join("\n");
    let ext: MeetingExtraction;
    let live = false;
    if (opts.preferCanned && !aiLive) {
      ext = { ...DEMO_MEETING_EXTRACTION };
    } else {
      const r = await aiExtract(fullText);
      live = r.live;
      // 示範會議如果真 AI 抽得不完整，用手工版補洞（雙保險）
      ext = opts.preferCanned
        ? { ...DEMO_MEETING_EXTRACTION, ...Object.fromEntries(Object.entries(r.extraction).filter(([, v]) => v && (!Array.isArray(v) || v.length))) as Partial<MeetingExtraction> }
        : r.extraction;
    }
    setUsedLive(live);
    setExtraction(ext);
    for (let i = 0; i <= FIELD_LABELS.length; i++) {
      await new Promise((r) => setTimeout(r, 170));
      setVisibleFields(i);
    }

    // 建立 CRM 案件
    setPhase("crm");
    await new Promise((r) => setTimeout(r, 900));
    const now = new Date();
    const mId = `m-${now.getTime()}`;
    const dId = `d-${now.getTime()}`;
    const budgetNum = parseBudget(ext.budget);
    const deal: Deal = {
      id: dId,
      company: ext.company || DEMO_DEAL_BASE.company,
      contact: ext.contact,
      role: ext.role,
      customerType: (ext.customerType || "品牌方") as Deal["customerType"],
      plan: (ext.plan || "單次專案") as Deal["plan"],
      budget: budgetNum,
      need: ext.need,
      timeline: ext.timeline,
      objections: ext.objections,
      decisionMakerMet: !ext.decisionMaker.includes("未"),
      stage: ext.stage === "lead" ? "lead" : ext.stage,
      stageHistory: [
        { stage: "lead", date: now.toISOString() },
        ...(ext.stage !== "lead" ? [{ stage: ext.stage, date: now.toISOString() }] : []),
      ],
      meetingIds: [mId],
      owner: "張予安",
      createdAt: now.toISOString(),
      nextFollowUp: new Date(now.getTime() + 3 * 86400000).toISOString(),
      dealName: `${ext.company || DEMO_DEAL_BASE.company}｜${ext.plan || "單次專案"}`,
      dealType: ext.dealType === "既有客戶增購" ? "既有客戶增購" : "新客開發",
      leadSource: ["主動開發", "客戶轉介", "官網詢問", "活動名單", "合作夥伴"].includes(ext.leadSource ?? "")
        ? (ext.leadSource as Deal["leadSource"])
        : "主動開發",
      probability: ext.probability,
      forecastCategory: ext.forecastCategory,
      expectedCloseDate: ext.expectedCloseDate,
      nextStep: ext.nextActions[0],
      lastActivityAt: now.toISOString(),
      nextActivity: "追蹤會議",
      priority: ext.priority ?? (budgetNum >= 1_000_000 ? "high" : budgetNum >= 500_000 ? "medium" : "low"),
      industry: ext.industry,
      employeeRange: ext.employeeRange,
      contactEmail: ext.contactEmail,
      contactPhone: ext.contactPhone,
      preferredChannel: ["Email", "LINE", "電話", "會議"].includes(ext.preferredChannel ?? "")
        ? (ext.preferredChannel as Deal["preferredChannel"])
        : "會議",
      products: [ext.plan || "單次專案"],
      painPoints: ext.painPoints,
      successMetrics: ext.successMetrics,
      decisionCriteria: ext.decisionCriteria,
      competitors: ext.competitors,
      procurementProcess: ext.procurementProcess,
      tags: [ext.customerType || "品牌方", ext.plan || "單次專案"],
      recordSource: "AI 會議抽取",
      companySize: ext.companySize,
      annualRevenueRange: ext.annualRevenueRange,
      currentToolsInUse: ext.currentToolsInUse,
      contactDepartment: ext.contactDepartment,
      contactRole: ext.contactRole,
      additionalStakeholders: ext.additionalStakeholders,
      proposedSolution: ext.proposedSolution,
      budgetConfirmed: ext.budgetConfirmed,
      decisionMakerName: ext.decisionMaker,
      competitorMentioned: ext.competitorMentioned,
      urgencyLevel: ext.urgencyLevel,
      sentimentTone: ext.sentimentTone,
      riskFlags: ext.riskFlags,
      keyQuotes: ext.keyQuotes,
      meetingSummary: ext.meetingSummary,
    };
    deal.probability ??= dealProbability(deal);
    deal.forecastCategory ??= dealForecast(deal);

    // NBA
    setPhase("nba");
    const nbaResult = await aiNba(ext, deals, opts.title);
    setNba(nbaResult);

    const meeting: Meeting = {
      id: mId,
      dealId: dId,
      title: opts.title,
      date: now.toISOString(),
      durationMin: opts.preferCanned ? DEMO_MEETING_META.durationMin : Math.max(1, Math.round(segments.length / 3)),
      attendees: opts.preferCanned ? DEMO_MEETING_META.attendees : ["我方業務", "客戶"],
      transcript: segments,
      summary: ext.nextActions.length ? [`需求：${ext.need}`, `預算：${ext.budget}`, `下一步：${ext.nextActions.join("；")}`] : [`需求：${ext.need}`],
      extraction: ext,
      nba: nbaResult,
      source: opts.source,
      consent: true,
    };
    addDeal(deal);
    addMeeting(meeting);
    setMeetingId(mId);
    setDealId(dId);
    setPhase("done");
    setMode("done");
  }

  function parseBudget(s: string): number {
    const m = s.replace(/,/g, "").match(/(\d+(?:\.\d+)?)/);
    if (!m) return 500_000;
    const n = parseFloat(m[1]);
    if (/萬/.test(s)) return Math.round(n * 10_000);
    return n > 10_000 ? Math.round(n) : Math.round(n * 10_000);
  }

  // ===== 各輸入模式 =====
  const startDemo = () => {
    const segs: TranscriptSegment[] = [];
    let t = 0;
    for (const [speaker, text] of DEMO_MEETING_LINES) {
      segs.push({ t, speaker, text });
      t += 8 + Math.round(text.length / 3);
    }
    runPipeline(segs, { title: DEMO_MEETING_META.title, source: "demo", preferCanned: true });
  };

  const startRecord = async () => {
    setError("");
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const rec = new MediaRecorder(stream);
      chunksRef.current = [];
      rec.ondataavailable = (e) => chunksRef.current.push(e.data);
      rec.start();
      mediaRef.current = rec;
      setRecording(true);
      setRecSecs(0);
      const timer = setInterval(() => setRecSecs((s) => s + 1), 1000);
      rec.onstop = async () => {
        clearInterval(timer);
        stream.getTracks().forEach((t) => t.stop());
        setRecording(false);
        // iOS Safari 的 MediaRecorder 產出 audio/mp4，不能寫死 webm
        const mime = rec.mimeType || "audio/mp4";
        const ext = mime.includes("mp4") ? "mp4" : mime.includes("ogg") ? "ogg" : "webm";
        const blob = new Blob(chunksRef.current, { type: mime });
        const file = new File([blob], `recording.${ext}`, { type: mime });
        await handleAudio(file);
      };
      setMode("record");
    } catch {
      setError("無法存取麥克風。可以改用「載入示範會議」或貼上逐字稿。");
    }
  };

  const stopRecord = () => mediaRef.current?.stop();

  const handleAudio = async (file: File) => {
    setMode("processing");
    setPhase("transcribing");
    setLines([]);
    const r = await aiTranscribe(file);
    if (!r) {
      setMode("pick");
      setError(
        aiLive
          ? "轉寫失敗，請再試一次，或改用示範會議／貼上逐字稿。"
          : "音檔轉寫需要 OpenAI API Key（目前為 Demo 模式）。請改用「載入示範會議」或貼上逐字稿——功能完全相同。"
      );
      return;
    }
    await runPipeline(r.segments, { title: `錄音會議｜${new Date().toLocaleDateString("zh-TW")}`, source: file.name.startsWith("recording.") ? "recorded" : "uploaded" });
  };

  const startPaste = () => {
    if (!pasteText.trim()) return;
    const segs: TranscriptSegment[] = pasteText
      .split(/\n+/)
      .filter((l) => l.trim())
      .map((l, i) => {
        const m = l.match(/^([^：:]{1,12})[：:]\s*(.+)$/);
        return m ? { t: i * 15, speaker: m[1], text: m[2] } : { t: i * 15, speaker: "對話", text: l.trim() };
      });
    runPipeline(segs, { title: `貼上逐字稿｜${new Date().toLocaleDateString("zh-TW")}`, source: "pasted" });
  };

  // ===== UI =====
  if (mode === "pick" || mode === "record" || mode === "paste") {
    return (
      <div className="mx-auto max-w-2xl">
        <h1 className="text-xl font-black">開始新會議</h1>
        <p className="mt-1 text-sm text-muted">選一種方式，開完會 AI 直接告訴你下一步。</p>

        {/* 錄音同意（個資法：告知義務內建於產品） */}
        <div className="mt-4 flex items-start gap-2.5 rounded-xl border border-line bg-primary-soft/50 px-4 py-3 text-xs leading-relaxed text-ink-2">
          <ShieldCheck size={16} className="mt-0.5 shrink-0 text-primary" />
          <span>
            <b>錄音前請完成告知：</b>「為了會後整理與服務品質，這場會議將會錄音，會議資料僅供貴我雙方專案使用。」
            繼續操作即代表已取得與會者同意。資料如何被處理，見「設定 → 資料與隱私」。
          </span>
        </div>

        {error && (
          <div className="mt-3 rounded-xl border border-bad/20 bg-bad-soft px-4 py-3 text-sm text-bad">{error}</div>
        )}

        <div className="mt-5 grid gap-3 sm:grid-cols-2">
          <button
            onClick={startDemo}
            className="card group flex flex-col items-start gap-2 p-5 text-left transition hover:border-primary/50 hover:shadow-pop"
          >
            <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-gradient-to-br from-primary to-[#4a63ef] text-white">
              <PlayCircle size={20} />
            </span>
            <span className="font-bold">載入示範會議</span>
            <span className="text-xs leading-relaxed text-muted">
              重播「ABC 品牌」年約洽談實況，完整體驗 錄音→CRM→AI 建議 流程（離線可用）
            </span>
            <span className="mt-1 rounded-full bg-primary-soft px-2.5 py-1 text-[11px] font-bold text-primary">
              建議從這裡開始
            </span>
          </button>

          {mode === "record" || recording ? (
            <div className="card flex flex-col items-center justify-center gap-3 p-5">
              <span className="pulse-dot flex h-12 w-12 items-center justify-center rounded-full bg-bad text-white">
                <Mic size={22} />
              </span>
              <span className="num text-2xl font-bold">
                {Math.floor(recSecs / 60)}:{String(recSecs % 60).padStart(2, "0")}
              </span>
              <button
                onClick={stopRecord}
                className="flex items-center gap-1.5 rounded-full bg-ink px-4 py-2 text-sm font-bold text-white"
              >
                <Square size={13} /> 結束並分析
              </button>
            </div>
          ) : (
            <button
              onClick={startRecord}
              className="card group flex flex-col items-start gap-2 p-5 text-left transition hover:border-primary/50 hover:shadow-pop"
            >
              <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-bad-soft text-bad">
                <Mic size={20} />
              </span>
              <span className="font-bold">即時錄音</span>
              <span className="text-xs leading-relaxed text-muted">
                用麥克風錄下會議，結束後自動轉寫與分析{aiLive ? "" : "（需 API Key，目前為 Demo 模式）"}
              </span>
            </button>
          )}

          <label className="card group flex cursor-pointer flex-col items-start gap-2 p-5 text-left transition hover:border-primary/50 hover:shadow-pop">
            <input
              type="file"
              accept="audio/*,video/webm"
              className="hidden"
              onChange={(e) => e.target.files?.[0] && handleAudio(e.target.files[0])}
            />
            <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-warn-soft text-warn">
              <FileAudio size={20} />
            </span>
            <span className="font-bold">上傳音檔</span>
            <span className="text-xs leading-relaxed text-muted">
              支援 mp3 / m4a / wav / webm，會後補傳也可以{aiLive ? "" : "（需 API Key）"}
            </span>
          </label>

          <div className="card flex flex-col gap-2 p-5">
            <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-good-soft text-good">
              <ClipboardPaste size={20} />
            </span>
            <span className="font-bold">貼上逐字稿</span>
            <textarea
              value={pasteText}
              onChange={(e) => setPasteText(e.target.value)}
              placeholder={"每行一句，格式：\n張經理：我們的預算大概 120 萬…"}
              className="h-20 w-full resize-none rounded-lg border border-line bg-bg p-2.5 text-xs outline-none focus:border-primary"
            />
            <button
              onClick={startPaste}
              disabled={!pasteText.trim()}
              className="rounded-full bg-primary px-4 py-1.5 text-xs font-bold text-white disabled:opacity-40"
            >
              分析逐字稿
            </button>
          </div>
        </div>
      </div>
    );
  }

  // ===== 處理中／完成 畫面 =====
  const phases: { key: Phase; label: string }[] = [
    { key: "transcribing", label: "產生逐字稿" },
    { key: "extracting", label: "AI 抽取關鍵資訊" },
    { key: "crm", label: "自動建立 CRM 案件" },
    { key: "nba", label: "產生下一步建議" },
  ];
  const phaseIdx = phases.findIndex((p) => p.key === phase);

  return (
    <div className="mx-auto max-w-4xl">
      {/* 進度列 */}
      <div className="mb-5 flex items-center gap-1.5 overflow-x-auto pb-1 text-xs font-medium">
        {phases.map((p, i) => {
          const done = phase === "done" || i < phaseIdx;
          const cur = i === phaseIdx && phase !== "done";
          return (
            <div key={p.key} className="flex shrink-0 items-center gap-1.5">
              <span
                className={`flex items-center gap-1.5 rounded-full px-3 py-1.5 ${
                  done ? "bg-good-soft text-good" : cur ? "bg-primary text-white" : "bg-[#eef1f8] text-muted"
                }`}
              >
                {done ? <CheckCircle2 size={13} /> : cur ? <Loader2 size={13} className="animate-spin" /> : null}
                {p.label}
              </span>
              {i < phases.length - 1 && <span className="h-px w-4 bg-line" />}
            </div>
          );
        })}
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        {/* 逐字稿 */}
        <Card className="flex h-[430px] flex-col">
          <div className="mb-2 flex items-center justify-between">
            <span className="text-sm font-bold">逐字稿</span>
            <Chip tone="blue">{usedLive ? "OpenAI 即時分析" : "內建示範引擎"}</Chip>
          </div>
          <div ref={transcriptBoxRef} className="scroll-slim flex-1 space-y-2.5 overflow-y-auto pr-1">
            {lines.map((s, i) => (
              <div key={i} className="typein flex gap-2 text-[13px] leading-relaxed">
                <span className="num shrink-0 pt-0.5 text-[10px] text-muted">
                  {String(Math.floor(s.t / 60)).padStart(2, "0")}:{String(s.t % 60).padStart(2, "0")}
                </span>
                <span>
                  <b className={s.speaker.includes("張") || s.speaker === "我方業務" ? "text-primary" : "text-ink"}>
                    {s.speaker}
                  </b>
                  ：{s.text}
                </span>
              </div>
            ))}
            {phase === "transcribing" && (
              <div className="flex items-center gap-2 text-xs text-muted">
                <Loader2 size={13} className="animate-spin" /> 轉寫中…
              </div>
            )}
          </div>
        </Card>

        {/* 抽取結果＋NBA */}
        <div className="flex flex-col gap-4">
          <Card>
            <div className="mb-2.5 flex items-center justify-between">
              <span className="text-sm font-bold">CRM 案件（AI 自動建檔）</span>
              {phase === "done" && extraction && <StageBadge stage={extraction.stage} />}
            </div>
            {extraction ? (
              <div className="grid grid-cols-1 gap-x-4 gap-y-2 text-[13px] sm:grid-cols-2">
                {FIELD_LABELS.slice(0, visibleFields).map(([key, label]) => {
                  const v = extraction[key];
                  const text = Array.isArray(v) ? v.join("、") : key === "stage" ? undefined : String(v || "—");
                  return (
                    <div key={key} className="typein flex items-baseline gap-2">
                      <span className="w-16 shrink-0 text-xs text-muted">{label}</span>
                      {key === "stage" ? (
                        <StageBadge stage={extraction.stage} />
                      ) : key === "customerType" && text !== "—" ? (
                        <Chip tone="blue">{text}</Chip>
                      ) : key === "plan" && text !== "—" ? (
                        <Chip tone="purple">{text}</Chip>
                      ) : (
                        <span className="font-medium">{text}</span>
                      )}
                    </div>
                  );
                })}
              </div>
            ) : (
              <div className="flex items-center gap-2 py-6 text-xs text-muted">
                <Loader2 size={13} className="animate-spin" /> 等待逐字稿完成…
              </div>
            )}
          </Card>

          <Card className="border-primary/25 bg-gradient-to-b from-[#f7f9ff] to-white">
            <div className="mb-2.5 flex items-center gap-1.5 text-sm font-bold">
              <Sparkles size={15} className="text-primary" /> Next Best Action
              {nba && <Chip tone="blue">{nba.aiMode === "rules+llm" ? "顧問規則＋LLM" : "顧問規則引擎"}</Chip>}
            </div>
            {nba ? (
              <ol className="space-y-2.5">
                {nba.actions.map((a, i) => (
                  <li key={i} className="typein flex gap-2.5" style={{ animationDelay: `${i * 0.15}s` }}>
                    <span className="num flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-primary text-[11px] font-bold text-white">
                      {i + 1}
                    </span>
                    <div className="min-w-0 text-[13px]">
                      <div className="font-semibold">
                        {a.title}
                        <span className="num ml-1.5 text-[11px] font-medium text-warn">{a.dueInDays} 天內</span>
                      </div>
                      <div className="mt-0.5 text-xs leading-relaxed text-muted">{a.why}</div>
                    </div>
                  </li>
                ))}
              </ol>
            ) : (
              <div className="flex items-center gap-2 py-4 text-xs text-muted">
                <Loader2 size={13} className="animate-spin" />
                {phaseIdx >= 3 ? "根據歷史案件計算建議…" : "等待 CRM 建檔…"}
              </div>
            )}
            {phase === "done" && (
              <div className="mt-4 flex flex-wrap gap-2">
                <Link
                  href={`/deals/${dealId}`}
                  className="rounded-full bg-primary px-4 py-2 text-xs font-bold text-white transition hover:brightness-110"
                >
                  查看 CRM 案件
                </Link>
                <Link
                  href={`/meetings/${meetingId}`}
                  className="rounded-full border border-line bg-surface px-4 py-2 text-xs font-bold text-ink-2 transition hover:border-primary/40"
                >
                  查看會議紀錄
                </Link>
                <button
                  onClick={() => router.push("/")}
                  className="rounded-full border border-line bg-surface px-4 py-2 text-xs font-bold text-ink-2 transition hover:border-primary/40"
                >
                  回總覽
                </button>
              </div>
            )}
          </Card>
        </div>
      </div>
    </div>
  );
}
