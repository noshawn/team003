import { NextRequest, NextResponse } from "next/server";
import { chatText, hasKey } from "@/lib/ai/openai";

const SYSTEM = `你是企業的 Sales Knowledge Base 助理。只根據提供的會議紀錄脈絡回答問題，用繁體中文。
規則：
- 答案必須來自提供的脈絡；脈絡裡沒有就明說「目前的會議紀錄中沒有這項資訊」
- 引用具體數字與日期時，說明出自哪一場會議
- 回答精簡（100 字內為佳），重點用 **粗體**`;

export async function POST(req: NextRequest) {
  if (!hasKey()) return NextResponse.json({ demoMode: true });
  try {
    const { question, contexts } = await req.json();
    const answer = await chatText(SYSTEM, `會議紀錄脈絡：\n${contexts}\n\n問題：${question}`);
    return NextResponse.json({ answer });
  } catch (e) {
    console.error("chat 失敗，回退 demo 模式", e);
    return NextResponse.json({ demoMode: true });
  }
}
