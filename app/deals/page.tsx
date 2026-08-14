"use client";

// 案件管理（CRM）：可依階段/類型/方案篩選；重點案件（有完整會議紀錄）排前面。

import { useMemo, useState } from "react";
import Link from "next/link";
import { useSales } from "@/lib/store";
import { fmtNT } from "@/lib/data/analytics";
import { Card, Chip, StageBadge } from "@/components/ui";
import { CustomerType, PlanType, Stage, STAGE_LABEL } from "@/lib/types";

const STAGE_FILTERS: (Stage | "all" | "open")[] = ["open", "all", "lead", "meeting", "proposal", "negotiation", "won", "lost"];

export default function DealsPage() {
  const { deals } = useSales();
  const [stageFilter, setStageFilter] = useState<Stage | "all" | "open">("open");
  const [typeFilter, setTypeFilter] = useState<CustomerType | "all">("all");
  const [planFilter, setPlanFilter] = useState<PlanType | "all">("all");

  const matched = useMemo(() => {
    return deals
      .filter((d) => {
        if (stageFilter === "open") return d.stage !== "won" && d.stage !== "lost";
        if (stageFilter !== "all") return d.stage === stageFilter;
        return true;
      })
      .filter((d) => typeFilter === "all" || d.customerType === typeFilter)
      .filter((d) => planFilter === "all" || d.plan === planFilter)
      .sort((a, b) => (b.showcase ? 1 : 0) - (a.showcase ? 1 : 0) || +new Date(b.createdAt) - +new Date(a.createdAt));
  }, [deals, stageFilter, typeFilter, planFilter]);

  const filtered = matched.slice(0, 60);
  const totalValue = matched.reduce((a, d) => a + d.budget, 0);

  return (
    <div className="flex flex-col gap-4">
      <div>
        <h1 className="text-xl font-black">案件管理</h1>
        <p className="mt-0.5 text-sm text-muted">
          {matched.length} 筆案件｜合計 {fmtNT(totalValue)}
          {matched.length > 60 && "（列表顯示前 60 筆）"}
        </p>
      </div>

      {/* 篩選列 */}
      <div className="flex flex-wrap items-center gap-2 text-xs">
        <div className="flex flex-wrap gap-1 rounded-full border border-line bg-surface p-1">
          {STAGE_FILTERS.map((s) => (
            <button
              key={s}
              onClick={() => setStageFilter(s)}
              className={`rounded-full px-3 py-1.5 font-medium transition ${
                stageFilter === s ? "bg-primary text-white" : "text-ink-2 hover:bg-bg"
              }`}
            >
              {s === "all" ? "全部" : s === "open" ? "進行中" : STAGE_LABEL[s]}
            </button>
          ))}
        </div>
        <select
          value={typeFilter}
          onChange={(e) => setTypeFilter(e.target.value as CustomerType | "all")}
          className="rounded-full border border-line bg-surface px-3 py-1.5 font-medium outline-none"
        >
          <option value="all">全部類型</option>
          <option value="品牌方">品牌方</option>
          <option value="行銷公司">行銷公司</option>
        </select>
        <select
          value={planFilter}
          onChange={(e) => setPlanFilter(e.target.value as PlanType | "all")}
          className="rounded-full border border-line bg-surface px-3 py-1.5 font-medium outline-none"
        >
          <option value="all">全部方案</option>
          <option value="年約方案">年約方案</option>
          <option value="單次專案">單次專案</option>
        </select>
      </div>

      <Card className="p-0">
        <div className="scroll-slim overflow-x-auto">
          <table className="w-full min-w-[760px] text-sm">
            <thead>
              <tr className="border-b border-line text-left text-xs text-muted">
                <th className="px-5 py-3 font-medium">客戶</th>
                <th className="px-3 py-3 font-medium">類型／方案</th>
                <th className="px-3 py-3 font-medium">階段</th>
                <th className="px-3 py-3 font-medium text-right">預算</th>
                <th className="px-3 py-3 font-medium">負責業務</th>
                <th className="px-5 py-3 font-medium text-right">建立日</th>
              </tr>
            </thead>
            <tbody>
              {filtered.map((d) => (
                <tr key={d.id} className="border-b border-line/60 transition last:border-0 hover:bg-primary-soft/30">
                  <td className="px-5 py-3">
                    <Link href={`/deals/${d.id}`} className="font-semibold hover:text-primary">
                      {d.company}
                      {d.showcase && <span className="ml-1.5 text-[10px] text-primary">●</span>}
                    </Link>
                    <div className="text-xs text-muted">
                      {d.contact} {d.role}
                    </div>
                  </td>
                  <td className="px-3 py-3">
                    <div className="flex gap-1.5">
                      <Chip tone="blue">{d.customerType}</Chip>
                      <Chip tone="purple">{d.plan}</Chip>
                    </div>
                  </td>
                  <td className="px-3 py-3">
                    <StageBadge stage={d.stage} />
                  </td>
                  <td className="num px-3 py-3 text-right font-semibold">{fmtNT(d.budget)}</td>
                  <td className="px-3 py-3 text-xs">{d.owner}</td>
                  <td className="num px-5 py-3 text-right text-xs text-muted">
                    {new Date(d.createdAt).toLocaleDateString("zh-TW")}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Card>
    </div>
  );
}
