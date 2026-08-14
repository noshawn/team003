import { NextRequest, NextResponse } from "next/server";
import { chatJSON, hasKey } from "@/lib/ai/openai";

const SCHEMA = {
  type: "object",
  properties: {
    company: { type: "string" },
    contact: { type: "string" },
    role: { type: "string" },
    customerType: { type: "string", enum: ["品牌方", "行銷公司", ""] },
    plan: { type: "string", enum: ["年約方案", "單次專案", ""] },
    need: { type: "string" },
    budget: { type: "string" },
    stage: { type: "string", enum: ["lead", "meeting", "proposal", "negotiation", "won", "lost"] },
    timeline: { type: "string" },
    objections: { type: "array", items: { type: "string" } },
    decisionMaker: { type: "string" },
    nextActions: { type: "array", items: { type: "string" } },
    followUpDate: { type: "string" },
  },
  required: ["company", "stage"],
} as const;

const SYSTEM = `你是 B2B 銷售會議的資訊抽取引擎。從逐字稿抽取結構化 CRM 欄位，用繁體中文回答。
規則：
- customerType：客戶是品牌／零售／產品公司→「品牌方」；是行銷/廣告/代理商→「行銷公司」；無法判斷→空字串
- plan：談年度/長期合作→「年約方案」；談單一專案/檔期→「單次專案」
- stage：初次接觸=lead；已進入需求訪談=meeting；已報價或準備提案=proposal；在談合約條件=negotiation
- decisionMaker：說明決策者是否出席（例：「未到場（總經理）」）
- budget：保留原始幣別與區間（例：「NT$1,200,000／年」）
- objections：客戶明確表達的疑慮，逐條列出
- 逐字稿中沒有的資訊留空字串，不要編造`;

export async function POST(req: NextRequest) {
  if (!hasKey()) return NextResponse.json({ demoMode: true });
  try {
    const { transcript } = await req.json();
    const extraction = await chatJSON(SYSTEM, `逐字稿：\n${transcript}`, "crm_extraction", SCHEMA);
    return NextResponse.json({ extraction });
  } catch (e) {
    console.error("extract 失敗，回退 demo 模式", e);
    return NextResponse.json({ demoMode: true });
  }
}
