"use client";

// Sales Knowledge Base：對過去所有會議做問答。
// 有 key → GPT（附檢索脈絡）；無 key → 內建檢索引擎。兩者都附出處引文。

import { useRef, useState } from "react";
import Link from "next/link";
import { BookOpenText, Loader2, Send } from "lucide-react";
import { useSales } from "@/lib/store";
import { aiChat } from "@/lib/ai/client";
import { Card } from "@/components/ui";

const SUGGESTIONS = [
  "沐日食品的預算是多少？",
  "宏騰行銷主要的疑慮是什麼？",
  "哪些案子的決策者還沒出現？",
  "ABC 品牌下一步該做什麼？",
];

export default function KnowledgePage() {
  const { meetings, chatHistory, pushChat } = useSales();
  const [input, setInput] = useState("");
  const [busy, setBusy] = useState(false);
  const boxRef = useRef<HTMLDivElement>(null);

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

  return (
    <div className="mx-auto flex h-[calc(100dvh-170px)] max-w-3xl flex-col gap-3">
      <div>
        <h1 className="text-xl font-black">知識庫</h1>
        <p className="mt-0.5 text-sm text-muted">
          {meetings.length} 場會議已累積成你的 Sales Knowledge Base，直接問。
        </p>
      </div>

      <Card className="flex min-h-0 flex-1 flex-col p-0">
        <div ref={boxRef} className="scroll-slim flex-1 space-y-4 overflow-y-auto p-5">
          {chatHistory.length === 0 && (
            <div className="flex flex-col items-center gap-3 py-10 text-center">
              <span className="flex h-12 w-12 items-center justify-center rounded-2xl bg-primary-soft text-primary">
                <BookOpenText size={22} />
              </span>
              <p className="text-sm text-muted">
                「上次跟 XX 公司開會，他們預算多少？」<br />
                這類問題，AI 直接從會議紀錄裡回答。
              </p>
              <div className="flex flex-wrap justify-center gap-2">
                {SUGGESTIONS.map((s) => (
                  <button
                    key={s}
                    onClick={() => ask(s)}
                    className="rounded-full border border-line bg-surface px-3.5 py-1.5 text-xs font-medium text-ink-2 transition hover:border-primary/40 hover:text-primary"
                  >
                    {s}
                  </button>
                ))}
              </div>
            </div>
          )}
          {chatHistory.map((m, i) =>
            m.role === "user" ? (
              <div key={i} className="flex justify-end">
                <div className="max-w-[80%] rounded-2xl rounded-br-md bg-primary px-4 py-2.5 text-sm text-white">
                  {m.content}
                </div>
              </div>
            ) : (
              <div key={i} className="flex flex-col gap-2">
                <div
                  className="max-w-[88%] whitespace-pre-wrap rounded-2xl rounded-bl-md border border-line bg-bg px-4 py-2.5 text-sm leading-relaxed"
                  dangerouslySetInnerHTML={{
                    __html: m.content.replace(/\*\*(.+?)\*\*/g, "<b>$1</b>"),
                  }}
                />
                {m.sources && m.sources.length > 0 && (
                  <div className="flex flex-col gap-1.5 pl-1">
                    {m.sources.map((s, j) => (
                      <Link
                        key={j}
                        href={`/meetings/${s.meetingId}`}
                        className="w-fit max-w-full truncate rounded-lg border border-line bg-surface px-3 py-1.5 text-xs text-muted transition hover:border-primary/40 hover:text-primary"
                      >
                        📎 {s.title}｜「{s.quote.slice(0, 32)}…」
                      </Link>
                    ))}
                  </div>
                )}
              </div>
            )
          )}
          {busy && (
            <div className="flex items-center gap-2 text-xs text-muted">
              <Loader2 size={13} className="animate-spin" /> 檢索會議紀錄中…
            </div>
          )}
        </div>
        <div className="flex items-center gap-2 border-t border-line p-3">
          <input
            value={input}
            onChange={(e) => setInput(e.target.value)}
            onKeyDown={(e) => e.key === "Enter" && !e.nativeEvent.isComposing && ask(input)}
            placeholder="問任何客戶、案件、會議的問題…"
            className="flex-1 rounded-full border border-line bg-bg px-4 py-2.5 text-sm outline-none focus:border-primary"
          />
          <button
            onClick={() => ask(input)}
            disabled={busy || !input.trim()}
            className="flex h-10 w-10 items-center justify-center rounded-full bg-primary text-white transition hover:brightness-110 disabled:opacity-40"
          >
            <Send size={16} />
          </button>
        </div>
      </Card>
    </div>
  );
}
