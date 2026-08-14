"use client";

import { use } from "react";
import Link from "next/link";
import { ArrowLeft, CalendarClock, Mic, Sparkles } from "lucide-react";
import { useSales } from "@/lib/store";
import { fmtNT } from "@/lib/data/analytics";
import { Card, Chip, EmptyState, SectionTitle, StageBadge } from "@/components/ui";
import { STAGE_LABEL } from "@/lib/types";

export default function DealDetail({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params);
  const { deals, meetings, hydrated } = useSales();
  const d = deals.find((x) => x.id === id);

  if (!hydrated) return null;
  if (!d)
    return (
      <EmptyState
        title="找不到這筆案件"
        action={
          <Link href="/deals" className="rounded-full bg-primary px-4 py-2 text-sm font-bold text-white">
            回案件列表
          </Link>
        }
      />
    );

  const dealMeetings = meetings.filter((m) => d.meetingIds.includes(m.id) || m.dealId === d.id);
  const latestNba = dealMeetings.find((m) => m.nba)?.nba;

  return (
    <div className="flex flex-col gap-4">
      <div>
        <Link href="/deals" className="mb-2 flex w-fit items-center gap-1 text-xs font-semibold text-muted hover:text-primary">
          <ArrowLeft size={13} /> 案件管理
        </Link>
        <div className="flex flex-wrap items-center gap-3">
          <h1 className="text-xl font-black">{d.company}</h1>
          <StageBadge stage={d.stage} />
          <Chip tone="blue">{d.customerType}</Chip>
          <Chip tone="purple">{d.plan}</Chip>
        </div>
        <p className="mt-1 text-sm text-muted">
          {d.contact} {d.role}｜負責業務：{d.owner}
        </p>
      </div>

      <div className="grid gap-4 lg:grid-cols-3">
        <Card>
          <SectionTitle>案件資訊</SectionTitle>
          <div className="space-y-2.5 text-[13px]">
            <Row k="預算" v={fmtNT(d.budget)} />
            <Row k="需求" v={d.need} />
            <Row k="時程" v={d.timeline} />
            <Row k="決策者" v={d.decisionMakerMet ? "已參與會議" : "尚未參與會議"} />
            <Row k="異議" v={d.objections.join("、") || "—"} />
            <Row
              k="下次追蹤"
              v={d.nextFollowUp ? new Date(d.nextFollowUp).toLocaleDateString("zh-TW") : "—"}
            />
          </div>
        </Card>

        <Card>
          <SectionTitle>
            <span className="flex items-center gap-1.5">
              <CalendarClock size={15} className="text-primary" /> 階段時間軸
            </span>
          </SectionTitle>
          <ol className="relative ml-2 space-y-4 border-l-2 border-line pl-4">
            {d.stageHistory.map((e, i) => (
              <li key={i} className="relative">
                <span
                  className={`absolute -left-[23px] top-1 h-3 w-3 rounded-full border-2 border-white ${
                    e.stage === "won" ? "bg-good" : e.stage === "lost" ? "bg-bad" : "bg-primary"
                  }`}
                />
                <div className="text-[13px] font-semibold">{STAGE_LABEL[e.stage]}</div>
                <div className="num text-xs text-muted">{new Date(e.date).toLocaleDateString("zh-TW")}</div>
              </li>
            ))}
          </ol>
          {d.closedAt && (
            <div className="num mt-3 rounded-lg bg-bg px-3 py-2 text-xs text-ink-2">
              週期：
              {Math.round((+new Date(d.closedAt) - +new Date(d.createdAt)) / 86400000)} 天
            </div>
          )}
        </Card>

        <Card className={latestNba ? "border-primary/25 bg-gradient-to-b from-[#f7f9ff] to-white" : ""}>
          <SectionTitle>
            <span className="flex items-center gap-1.5">
              <Sparkles size={15} className="text-primary" /> 下一步建議
            </span>
          </SectionTitle>
          {latestNba ? (
            <ol className="space-y-2.5">
              {latestNba.actions.map((a, i) => (
                <li key={i} className="flex gap-2.5 text-[13px]">
                  <span className="num flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-primary text-[11px] font-bold text-white">
                    {i + 1}
                  </span>
                  <div>
                    <div className="font-semibold">{a.title}</div>
                    <div className="mt-0.5 text-xs text-muted">{a.why}</div>
                  </div>
                </li>
              ))}
            </ol>
          ) : (
            <p className="text-sm text-muted">此案件尚無會議紀錄。開一場會議，AI 會自動產生建議。</p>
          )}
        </Card>
      </div>

      <Card>
        <SectionTitle>相關會議（{dealMeetings.length}）</SectionTitle>
        {dealMeetings.length ? (
          <div className="grid gap-2.5 md:grid-cols-2">
            {dealMeetings.map((m) => (
              <Link
                key={m.id}
                href={`/meetings/${m.id}`}
                className="flex items-center gap-3 rounded-xl border border-line px-4 py-3 transition hover:border-primary/40 hover:bg-primary-soft/40"
              >
                <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-primary-soft text-primary">
                  <Mic size={16} />
                </span>
                <span className="min-w-0">
                  <span className="block truncate text-[13px] font-semibold">{m.title}</span>
                  <span className="text-xs text-muted">
                    {new Date(m.date).toLocaleDateString("zh-TW")}｜{m.durationMin} 分鐘
                  </span>
                </span>
              </Link>
            ))}
          </div>
        ) : (
          <p className="text-sm text-muted">尚無會議紀錄。</p>
        )}
      </Card>
    </div>
  );
}

function Row({ k, v }: { k: string; v: string }) {
  return (
    <div className="flex items-baseline gap-3">
      <span className="w-14 shrink-0 text-xs text-muted">{k}</span>
      <span className="min-w-0 font-medium">{v}</span>
    </div>
  );
}
