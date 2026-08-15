"use client";

import { useMemo, useRef, useState } from "react";
import Link from "next/link";
import {
  BookOpenText,
  Boxes,
  Building2,
  ChevronRight,
  Clock,
  ExternalLink,
  HelpCircle,
  Loader2,
  MessageSquareText,
  Search,
  Send,
  ShieldAlert,
  Sparkles,
  Swords,
  Tag,
  Trophy,
  X,
} from "lucide-react";
import { useSales } from "@/lib/store";
import { aiChat } from "@/lib/ai/client";
import { Card } from "@/components/ui";
import { makeKnowledgeCards } from "@/lib/data/knowledge";
import { ConfidenceLevel, KnowledgeCard, KnowledgeCategory } from "@/lib/types";

type CategoryFilter = "all" | KnowledgeCategory;

const CATEGORIES: { id: KnowledgeCategory; label: string; icon: typeof Building2; tone: string }[] = [
  { id: "產業知識", label: "產業知識", icon: Building2, tone: "bg-primary-soft text-primary" },
  { id: "競品比較", label: "競品比較", icon: Swords, tone: "bg-[#efeafe] text-[#6d4de0]" },
  { id: "客戶異議與回應", label: "客戶異議與回應", icon: ShieldAlert, tone: "bg-bad-soft text-bad" },
  { id: "成功案例話術", label: "成功案例話術", icon: Trophy, tone: "bg-good-soft text-good" },
  { id: "產品與方案", label: "產品與方案", icon: Boxes, tone: "bg-[#eef1f8] text-[#5a6b8c]" },
  { id: "待確認", label: "待確認", icon: HelpCircle, tone: "bg-warn-soft text-warn" },
];

const CATEGORY_META = new Map(CATEGORIES.map((c) => [c.id, c]));

const CONFIDENCE_TONE: Record<ConfidenceLevel, string> = {
  高: "bg-good-soft text-good",
  中: "bg-primary-soft text-primary",
  低: "bg-warn-soft text-warn",
};

const SUGGESTIONS = [
  "報價高於預期時，有哪些回應話術？",
  "岸品家居當初是怎麼成交的？",
  "宏騰整合行銷的競品比較資訊是什麼？",
];

function timeAgo(iso: string): string {
  const days = Math.floor((Date.now() - new Date(iso).getTime()) / 86400000);
  if (days <= 0) return "今天更新";
  if (days === 1) return "昨天更新";
  if (days < 30) return `${days} 天前更新`;
  return `${Math.floor(days / 30)} 個月前更新`;
}

export default function KnowledgePage() {
  const { meetings, chatHistory, pushChat } = useSales();
  const [input, setInput] = useState("");
  const [query, setQuery] = useState("");
  const [category, setCategory] = useState<CategoryFilter>("all");
  const [selectedCard, setSelectedCard] = useState<KnowledgeCard | null>(null);
  const [busy, setBusy] = useState(false);
  const boxRef = useRef<HTMLDivElement>(null);

  const cards = useMemo(() => makeKnowledgeCards(new Date()), []);
  const meetingById = useMemo(() => new Map(meetings.map((m) => [m.id, m])), [meetings]);

  const ask = async (q: string) => {
    if (!q.trim() || busy) return;
    setInput("");
    pushChat({ role: "user", content: q });
    setBusy(true);
    setTimeout(() => boxRef.current?.scrollTo({ top: 99999, behavior: "smooth" }), 50);
    const answer = await aiChat(q, meetings);
    pushChat(answer);
    setBusy(false);
    setTimeout(() => boxRef.current?.scrollTo({ top: 99999, behavior: "smooth" }), 50);
  };

  const relatedCards = (sourceMeetingIds: string[] | undefined) => {
    if (!sourceMeetingIds?.length) return [];
    const ids = new Set(sourceMeetingIds);
    return cards.filter((c) => c.sourceMeetingIds.some((id) => ids.has(id))).slice(0, 3);
  };

  const categoryCount = (id: CategoryFilter) => (id === "all" ? cards.length : cards.filter((c) => c.category === id).length);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return cards
      .filter((c) => category === "all" || c.category === category)
      .filter((c) => {
        if (!q) return true;
        const hay = [c.title, c.summary, c.detail, ...c.tags].join(" ").toLowerCase();
        return hay.includes(q);
      })
      .sort((a, b) => +new Date(b.updatedAt) - +new Date(a.updatedAt));
  }, [cards, query, category]);

  return (
    <div className="flex flex-col gap-4">
      <div>
        <div className="mb-1 flex items-center gap-2 text-xs font-bold uppercase tracking-[0.16em] text-primary">
          <BookOpenText size={14} /> Sales Memory
        </div>
        <h1 className="text-2xl font-black tracking-tight">團隊銷售知識庫</h1>
        <p className="mt-1 text-sm text-muted">不是聊天紀錄倉庫，而是分類好、能溯源、能直接用於下一次成交的企業記憶。</p>
      </div>

      <div className="grid gap-4 xl:grid-cols-[minmax(0,1.55fr)_minmax(320px,0.72fr)]">
        <div className="min-w-0 space-y-4">
          <Card className="p-3.5">
            <label className="relative block">
              <Search size={15} className="absolute left-3 top-1/2 -translate-y-1/2 text-muted" />
              <input
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="搜尋標題、內容、標籤…"
                className="w-full rounded-xl border border-line bg-bg py-2.5 pl-9 pr-3 text-sm outline-none focus:border-primary focus:bg-white"
              />
            </label>
            <div className="mt-3 flex flex-wrap gap-1.5">
              <button
                onClick={() => setCategory("all")}
                className={`rounded-full px-3 py-1.5 text-xs font-bold transition ${category === "all" ? "bg-primary text-white" : "bg-bg text-ink-2 hover:bg-primary-soft hover:text-primary"}`}
              >
                全部 {categoryCount("all")}
              </button>
              {CATEGORIES.map(({ id, label, icon: Icon }) => (
                <button
                  key={id}
                  onClick={() => setCategory(category === id ? "all" : id)}
                  className={`flex items-center gap-1 rounded-full px-3 py-1.5 text-xs font-bold transition ${category === id ? "bg-primary text-white" : "bg-bg text-ink-2 hover:bg-primary-soft hover:text-primary"}`}
                >
                  <Icon size={12} /> {label} {categoryCount(id)}
                </button>
              ))}
            </div>
          </Card>

          <div className="grid gap-3 sm:grid-cols-2">
            {filtered.map((c) => {
              const meta = CATEGORY_META.get(c.category)!;
              const Icon = meta.icon;
              const isReview = c.category === "待確認";
              return (
                <button
                  key={c.id}
                  onClick={() => setSelectedCard(c)}
                  className={`card group flex min-h-[196px] flex-col p-4 text-left transition hover:-translate-y-0.5 hover:border-primary/35 hover:shadow-pop ${isReview ? "border-dashed border-warn/40 bg-warn-soft/30" : ""}`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <span className={`flex items-center gap-1 rounded-full px-2.5 py-1 text-[10px] font-bold ${meta.tone}`}>
                      <Icon size={11} /> {c.category}
                    </span>
                    <span className={`rounded-full px-2 py-1 text-[10px] font-bold ${CONFIDENCE_TONE[c.confidence]}`}>信心度 {c.confidence}</span>
                  </div>
                  <div className="mt-3 line-clamp-2 text-sm font-bold group-hover:text-primary">{c.title}</div>
                  <p className="mt-1.5 line-clamp-3 flex-1 text-xs leading-relaxed text-muted">{c.summary}</p>
                  <div className="mt-3 flex items-end justify-between gap-2 border-t border-line pt-2.5">
                    <div className="min-w-0 space-y-1">
                      <div className="flex items-center gap-1 text-[10px] font-semibold text-ink-2">
                        <ExternalLink size={10} /> 來自 {c.sourceMeetingIds.length} 場會議
                      </div>
                      <div className="flex items-center gap-1 text-[10px] text-muted">
                        <Clock size={10} /> {timeAgo(c.updatedAt)}
                      </div>
                    </div>
                    <ChevronRight size={14} className="shrink-0 text-muted transition group-hover:translate-x-0.5 group-hover:text-primary" />
                  </div>
                </button>
              );
            })}
            {!filtered.length && (
              <div className="card col-span-full py-16 text-center text-sm text-muted">沒有符合條件的知識卡片。試著換個關鍵字或清除分類篩選。</div>
            )}
          </div>
        </div>

        <Card className="flex min-h-[620px] flex-col overflow-hidden p-0 xl:sticky xl:top-24 xl:h-[calc(100dvh-122px)] xl:max-h-[760px]">
          <div className="border-b border-line bg-gradient-to-r from-primary-deep to-primary px-4 py-4 text-white">
            <div className="flex items-center gap-2">
              <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-white/15">
                <Sparkles size={16} />
              </span>
              <div>
                <div className="text-sm font-black">問 Sales Next</div>
                <div className="text-[10px] text-white/70">答案附知識卡與會議來源，可直接回查</div>
              </div>
            </div>
          </div>
          <div ref={boxRef} className="scroll-slim flex-1 space-y-3 overflow-y-auto bg-[#fbfcff] p-4">
            {chatHistory.length === 0 && (
              <div className="flex flex-col items-center gap-3 py-7 text-center">
                <span className="flex h-11 w-11 items-center justify-center rounded-2xl bg-primary-soft text-primary">
                  <MessageSquareText size={20} />
                </span>
                <div>
                  <div className="text-sm font-bold">從團隊記憶直接找答案</div>
                  <p className="mt-1 text-xs leading-relaxed text-muted">找不到卡片就直接問，答案會引用相關知識卡。</p>
                </div>
                <div className="flex w-full flex-col gap-2">
                  {SUGGESTIONS.map((s) => (
                    <button key={s} onClick={() => ask(s)} className="rounded-xl border border-line bg-white px-3 py-2.5 text-left text-xs font-medium text-ink-2 transition hover:border-primary/35 hover:text-primary">
                      {s}
                    </button>
                  ))}
                </div>
              </div>
            )}
            {chatHistory.map((m, i) => {
              if (m.role === "user") {
                return (
                  <div key={i} className="flex justify-end">
                    <div className="max-w-[88%] rounded-2xl rounded-br-md bg-primary px-3.5 py-2.5 text-xs leading-relaxed text-white">{m.content}</div>
                  </div>
                );
              }
              const cited = relatedCards(m.sources?.map((s) => s.meetingId));
              return (
                <div key={i} className="space-y-2">
                  <div
                    className="whitespace-pre-wrap rounded-2xl rounded-bl-md border border-line bg-white px-3.5 py-2.5 text-xs leading-relaxed"
                    dangerouslySetInnerHTML={{ __html: m.content.replace(/\*\*(.+?)\*\*/g, "<b>$1</b>") }}
                  />
                  {m.sources?.map((s, j) => (
                    <Link key={j} href={`/meetings/${s.meetingId}`} className="block truncate rounded-lg border border-line bg-white px-2.5 py-2 text-[10px] text-muted transition hover:border-primary/35 hover:text-primary">
                      📎 {s.title}｜「{s.quote.slice(0, 26)}…」
                    </Link>
                  ))}
                  {cited.length > 0 && (
                    <div className="flex flex-wrap gap-1.5">
                      {cited.map((c) => (
                        <button
                          key={c.id}
                          onClick={() => setSelectedCard(c)}
                          className="flex items-center gap-1 rounded-full border border-primary/25 bg-primary-soft px-2.5 py-1 text-[10px] font-semibold text-primary transition hover:bg-primary hover:text-white"
                        >
                          <Tag size={9} /> {c.title.length > 16 ? `${c.title.slice(0, 16)}…` : c.title}
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              );
            })}
            {busy && (
              <div className="flex items-center gap-2 text-xs text-muted">
                <Loader2 size={13} className="animate-spin" /> 正在檢索 {meetings.length} 場會議與 {cards.length} 張知識卡…
              </div>
            )}
          </div>
          <div className="border-t border-line bg-white p-3">
            <div className="flex items-end gap-2">
              <textarea
                value={input}
                onChange={(e) => setInput(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) {
                    e.preventDefault();
                    ask(input);
                  }
                }}
                placeholder="問任何客戶、案件或成交模式…"
                rows={2}
                className="min-h-10 flex-1 resize-none rounded-xl border border-line bg-bg px-3 py-2.5 text-xs outline-none focus:border-primary"
              />
              <button onClick={() => ask(input)} disabled={busy || !input.trim()} className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-primary text-white transition hover:brightness-110 disabled:opacity-40">
                <Send size={15} />
              </button>
            </div>
            <div className="mt-1.5 text-[9px] text-muted">Enter 送出 · Shift + Enter 換行 · 回答可能需要人工確認</div>
          </div>
        </Card>
      </div>

      {selectedCard && <KnowledgeCardModal card={selectedCard} meetingById={meetingById} onClose={() => setSelectedCard(null)} />}
    </div>
  );
}

function KnowledgeCardModal({
  card,
  meetingById,
  onClose,
}: {
  card: KnowledgeCard;
  meetingById: Map<string, { id: string; title: string; date: string }>;
  onClose: () => void;
}) {
  const meta = CATEGORY_META.get(card.category)!;
  const Icon = meta.icon;
  const isReview = card.category === "待確認";
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4" onClick={onClose}>
      <div className="max-h-[85vh] w-full max-w-xl overflow-y-auto rounded-2xl bg-white shadow-pop" onClick={(e) => e.stopPropagation()}>
        <div className={`flex items-start justify-between gap-3 border-b border-line px-5 py-4 ${isReview ? "bg-warn-soft/40" : "bg-[#fbfcff]"}`}>
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-1.5">
              <span className={`flex items-center gap-1 rounded-full px-2.5 py-1 text-[10px] font-bold ${meta.tone}`}>
                <Icon size={11} /> {card.category}
              </span>
              <span className={`rounded-full px-2 py-1 text-[10px] font-bold ${CONFIDENCE_TONE[card.confidence]}`}>信心度 {card.confidence}</span>
              {isReview && <span className="rounded-full bg-warn px-2 py-1 text-[10px] font-bold text-white">AI 待確認，需人工覆核</span>}
            </div>
            <h2 className="mt-2 text-base font-black leading-snug">{card.title}</h2>
          </div>
          <button onClick={onClose} className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-muted transition hover:bg-bg hover:text-ink">
            <X size={16} />
          </button>
        </div>
        <div className="space-y-4 px-5 py-4">
          <p className="whitespace-pre-wrap text-sm leading-relaxed text-ink-2">{card.detail}</p>
          <div className="flex flex-wrap gap-1.5">
            {card.tags.map((t) => (
              <span key={t} className="flex items-center gap-1 rounded-full bg-bg px-2.5 py-1 text-[10px] font-semibold text-ink-2">
                <Tag size={9} /> {t}
              </span>
            ))}
          </div>
          <div>
            <div className="mb-2 flex items-center gap-1.5 text-xs font-bold text-ink">
              <ExternalLink size={13} /> 來源會議（{card.sourceMeetingIds.length}）
            </div>
            <div className="space-y-1.5">
              {card.sourceMeetingIds.map((id) => {
                const m = meetingById.get(id);
                return (
                  <Link
                    key={id}
                    href={`/meetings/${id}`}
                    className="flex items-center justify-between gap-2 rounded-xl border border-line bg-bg px-3 py-2.5 text-xs transition hover:border-primary/35 hover:bg-primary-soft"
                  >
                    <span className="min-w-0 truncate font-medium text-ink-2">{m?.title ?? id}</span>
                    <span className="shrink-0 text-[10px] text-muted">{m ? new Date(m.date).toLocaleDateString("zh-TW") : ""}</span>
                  </Link>
                );
              })}
            </div>
          </div>
          <div className="flex items-center gap-1.5 text-[10px] text-muted">
            <Clock size={10} /> {timeAgo(card.updatedAt)}
          </div>
        </div>
      </div>
    </div>
  );
}
