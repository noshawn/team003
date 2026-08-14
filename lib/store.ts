"use client";

// 全域狀態：zustand + localStorage 持久化。
// 初始資料 = 確定性生成的母體（520 筆）＋ 手工重點案件（7 筆）。
// 「重設示範資料」= 清空持久化層、重新生成。離線也能完整運作（Demo 保險路徑）。

import { create } from "zustand";
import { persist, createJSONStorage } from "zustand/middleware";
import { ChatMessage, Deal, Meeting, ViewRole } from "@/lib/types";
import { generateDeals } from "@/lib/data/generator";
import { makeShowcase } from "@/lib/data/showcase";
import { runNbaRules } from "@/lib/ai/nba-rules";

interface SalesState {
  hydrated: boolean;
  seededAt: string | null;
  deals: Deal[];
  meetings: Meeting[];
  view: ViewRole;
  chatHistory: ChatMessage[];
  aiLive: boolean | null; // null = 尚未檢查；true = 有 OPENAI_API_KEY
  setView: (v: ViewRole) => void;
  setAiLive: (v: boolean) => void;
  seedIfNeeded: () => void;
  resetDemo: () => void;
  addMeeting: (m: Meeting) => void;
  addDeal: (d: Deal) => void;
  updateDeal: (id: string, patch: Partial<Deal>) => void;
  pushChat: (m: ChatMessage) => void;
  clearChat: () => void;
}

function buildSeed() {
  const now = new Date();
  const gen = generateDeals(now);
  const sc = makeShowcase(now);
  // 手工案件的 NBA 用規則引擎在 seed 時計算，確保與分析數字一致
  const allDeals = [...sc.deals, ...gen];
  const meetings = sc.meetings.map((m) =>
    m.extraction ? { ...m, nba: runNbaRules(m.extraction, allDeals) } : m
  );
  return { deals: allDeals, meetings, seededAt: now.toISOString() };
}

export const useSales = create<SalesState>()(
  persist(
    (set, get) => ({
      hydrated: false,
      seededAt: null,
      deals: [],
      meetings: [],
      view: "rep",
      chatHistory: [],
      aiLive: null,
      setView: (v) => set({ view: v }),
      setAiLive: (v) => set({ aiLive: v }),
      seedIfNeeded: () => {
        const { seededAt } = get();
        // 超過 3 天的舊資料自動重新生成，讓「本月」永遠有料；
        // 使用者自己新增的會議與案件（id 為 m-<ts>/d-<ts>）要保留，只重生內建母體。
        const stale = seededAt && Date.now() - new Date(seededAt).getTime() > 3 * 24 * 3600 * 1000;
        if (!seededAt || stale) {
          const userDeals = get().deals.filter((d) => /^d-\d+$/.test(d.id));
          const userMeetings = get().meetings.filter((m) => /^m-\d+$/.test(m.id));
          const seed = buildSeed();
          set({
            ...seed,
            deals: [...userDeals, ...seed.deals],
            meetings: [...userMeetings, ...seed.meetings],
            chatHistory: [],
          });
        }
        set({ hydrated: true });
      },
      resetDemo: () => set({ ...buildSeed(), chatHistory: [], view: "rep" }),
      addMeeting: (m) => set({ meetings: [m, ...get().meetings] }),
      addDeal: (d) => set({ deals: [d, ...get().deals] }),
      updateDeal: (id, patch) =>
        set({ deals: get().deals.map((d) => (d.id === id ? { ...d, ...patch } : d)) }),
      pushChat: (m) => set({ chatHistory: [...get().chatHistory, m] }),
      clearChat: () => set({ chatHistory: [] }),
    }),
    {
      name: "sales-next-store-v1",
      storage: createJSONStorage(() => localStorage),
      partialize: (s) => ({
        seededAt: s.seededAt,
        deals: s.deals,
        meetings: s.meetings,
        view: s.view,
        chatHistory: s.chatHistory,
      }),
    }
  )
);
