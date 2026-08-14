// Sales Next 核心資料模型
// B 組交付的 Data Schema：Transcript → Structured CRM 的欄位定義即 MeetingExtraction

export type CustomerType = "品牌方" | "行銷公司";
export type PlanType = "年約方案" | "單次專案";

export type Stage = "lead" | "meeting" | "proposal" | "negotiation" | "won" | "lost";

export const STAGE_ORDER: Stage[] = ["lead", "meeting", "proposal", "negotiation", "won"];

export const STAGE_LABEL: Record<Stage, string> = {
  lead: "接觸",
  meeting: "已約會議",
  proposal: "提案中",
  negotiation: "談判中",
  won: "成交",
  lost: "流失",
};

export interface StageEvent {
  stage: Stage;
  date: string; // ISO
}

export interface Deal {
  id: string;
  company: string;
  contact: string;
  role: string;
  customerType: CustomerType;
  plan: PlanType;
  budget: number; // NT$
  need: string;
  timeline: string;
  objections: string[];
  decisionMakerMet: boolean;
  stage: Stage;
  stageHistory: StageEvent[];
  meetingIds: string[];
  owner: string;
  createdAt: string;
  closedAt?: string;
  nextFollowUp?: string;
  showcase?: boolean; // 手工撰寫的重點案件（有完整會議紀錄）
}

export interface TranscriptSegment {
  t: number; // 秒
  speaker: string;
  text: string;
}

export interface MeetingExtraction {
  company: string;
  contact: string;
  role: string;
  customerType: CustomerType | "";
  plan: PlanType | "";
  need: string;
  budget: string;
  stage: Stage;
  timeline: string;
  objections: string[];
  decisionMaker: string; // 例：「未到場（總經理）」
  nextActions: string[];
  followUpDate: string;
}

export interface NBAAction {
  title: string;
  detail: string;
  why: string; // 資料依據，可解釋性
  dueInDays: number;
}

export interface NBAResult {
  actions: NBAAction[];
  reasoning: string[];
  aiMode: "rules" | "rules+llm";
}

export interface Meeting {
  id: string;
  dealId?: string;
  title: string;
  date: string;
  durationMin: number;
  attendees: string[];
  transcript: TranscriptSegment[];
  summary: string[];
  extraction?: MeetingExtraction;
  nba?: NBAResult;
  source: "demo" | "recorded" | "uploaded" | "pasted";
  consent?: boolean; // 錄音同意（C 組：產品內建同意機制)
}

export type ViewRole = "rep" | "manager";

export interface ChatMessage {
  role: "user" | "assistant";
  content: string;
  sources?: { meetingId: string; title: string; quote: string }[];
}
