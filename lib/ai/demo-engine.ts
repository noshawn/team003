// Demo 備援引擎：沒有 OPENAI_API_KEY（或斷網）時，讓所有 AI 功能仍可完整運作。
// 1) 任意貼上的逐字稿 → 規則式欄位抽取（正則＋關鍵字啟發）
// 2) 知識庫問答 → 關鍵字檢索過去會議＋模板化回答（附出處引文）

import { ChatMessage, Meeting, MeetingExtraction, Stage } from "@/lib/types";

export function heuristicExtract(raw: string): MeetingExtraction {
  const text = raw.replace(/\s+/g, " ");

  const company =
    text.match(/([一-龥A-Za-z0-9]{2,12}(?:股份有限公司|有限公司|公司|行銷|文創|生活|食品|家居|保養))/)?.[1] ?? "";

  const budgetMatch =
    text.match(/(?:預算|報價|金額)[^\d]{0,12}(\d+(?:\.\d+)?)\s*萬/) ?? text.match(/(\d{2,4})\s*萬/);
  const budget = budgetMatch ? `NT$${(parseFloat(budgetMatch[1]) * 10000).toLocaleString()}` : "未提及";

  const isAnnual = /年約|年度|全年|長期合作/.test(text);
  const plan = isAnnual ? "年約方案" : /專案|單次|檔期/.test(text) ? "單次專案" : "";

  const isAgency = /(行銷公司|代理商|整合行銷|廣告公司|外包|白牌)/.test(text);
  const customerType = isAgency ? "行銷公司" : company ? "品牌方" : "";

  let stage: Stage = "meeting";
  if (/簽約|合約.*(準備|最終|細節)|拍板/.test(text)) stage = "negotiation";
  else if (/提案|報價|方案書|估價/.test(text)) stage = "proposal";

  const objections: string[] = [];
  if (/太趕|來不及|導入.{0,6}(時間|時程)|時程.{0,4}疑慮/.test(text)) objections.push("導入時間有疑慮");
  if (/(價格|報價|預算).{0,8}(高|超出|貴)/.test(text)) objections.push("價格高於預期");
  if (/比價|另外.{0,4}家|其他供應商/.test(text)) objections.push("內部還要比價");
  if (/預算.{0,6}(用完|明年|下季)/.test(text)) objections.push("預算要等下期");

  const dmAbsent = /(總經理|老闆|創辦人|決策者|總監)[^。]{0,12}(不在|沒來|未出席|出差|董事會|沒參與|要.{0,3}核准|拍板)/.test(text);

  const contact = text.match(/(?:^|[\s，。])([一-龥]{2,3})(?:經理|總監|副理|專員|小姐|先生)/)?.[1] ?? "";
  const role = text.match(/(行銷經理|品牌經理|行銷總監|專案總監|業務總監|電商負責人|營運長|創辦人|總經理)/)?.[1] ?? "";

  const followUp = text.match(/(三天內|3 天內|一週後|下週[一二三四五]?|明天|兩週內)/)?.[1] ?? "一週內";

  const nextActions: string[] = [];
  if (/寄送|提供|整理.{0,6}(方案|提案|報價|合約|資料|案例|時程)/.test(text)) nextActions.push("寄送承諾的方案／資料");
  if (dmAbsent) nextActions.push("邀請決策者參與下次會議");
  if (!nextActions.length) nextActions.push("安排下一次會議");

  return {
    company: company || "（未識別，請補充）",
    contact: contact || "（未識別）",
    role: role || "",
    customerType: customerType as MeetingExtraction["customerType"],
    plan: plan as MeetingExtraction["plan"],
    need: text.match(/(?:想做|需要|需求是|在準備|想找)([^，。]{4,24})/)?.[1] ?? "（請補充）",
    budget,
    stage,
    timeline: text.match(/([一二三四五六七八九十\d]+月[^，。]{0,10}(?:開跑|上市|啟動|上線))/)?.[1] ?? "未定",
    objections,
    decisionMaker: dmAbsent ? "未到場（需邀請）" : "已到場或未提及",
    nextActions,
    followUpDate: followUp,
  };
}

// ===== 知識庫問答（離線檢索版） =====

function tokenize(q: string): string[] {
  const stop = new Set(["上次", "什麼", "多少", "他們", "我們", "公司", "會議", "請問", "的", "是", "嗎", "了", "在", "跟", "有"]);
  const tokens: string[] = [];
  const ascii = q.match(/[A-Za-z0-9]{2,}/g) ?? [];
  tokens.push(...ascii.map((t) => t.toLowerCase()));
  const zh = q.replace(/[A-Za-z0-9\s，。？！?!]/g, "");
  for (let i = 0; i < zh.length - 1; i++) {
    const bi = zh.slice(i, i + 2);
    if (!stop.has(bi)) tokens.push(bi);
  }
  return tokens;
}

export function retrieveMeetings(question: string, meetings: Meeting[], topK = 3): { meeting: Meeting; score: number; quote: string }[] {
  const tokens = tokenize(question);
  const scored = meetings
    .map((m) => {
      const hay = [m.title, m.summary.join(" "), m.transcript.map((s) => s.text).join(" "), JSON.stringify(m.extraction ?? {})].join(" ").toLowerCase();
      let score = 0;
      for (const t of tokens) if (hay.includes(t)) score += t.length >= 3 ? 3 : 1;
      // 找最相關的一句引文
      let quote = m.summary[0] ?? "";
      let best = 0;
      for (const segText of m.transcript) {
        let s = 0;
        for (const t of tokens) if (segText.text.toLowerCase().includes(t)) s += 1;
        if (s > best) {
          best = s;
          quote = segText.text;
        }
      }
      return { meeting: m, score, quote };
    })
    .filter((x) => x.score > 0)
    .sort((a, b) => b.score - a.score);
  return scored.slice(0, topK);
}

export function demoAnswer(question: string, meetings: Meeting[]): ChatMessage {
  const hits = retrieveMeetings(question, meetings);
  if (!hits.length) {
    return {
      role: "assistant",
      content: "在目前的會議紀錄裡找不到相關內容。可以試著問特定客戶（例如「沐日食品的預算是多少？」），或先新增一場會議。",
    };
  }
  const top = hits[0];
  const ex = top.meeting.extraction;
  const parts: string[] = [];

  if (/預算|多少錢|金額|報價/.test(question) && ex) {
    parts.push(`根據「${top.meeting.title}」的紀錄，${ex.company}的預算是 **${ex.budget}**。`);
  } else if (/objection|異議|疑慮|擔心|在意/.test(question) && ex) {
    parts.push(`${ex.company}目前的主要疑慮：${ex.objections.length ? ex.objections.map((o) => `**${o}**`).join("、") : "紀錄中沒有明確異議"}。`);
  } else if (/下一步|接下來|怎麼追|follow/.test(question) && ex) {
    parts.push(`${ex.company}的下一步行動：${ex.nextActions.map((a) => `**${a}**`).join("、")}（follow-up：${ex.followUpDate}）。`);
  } else if (/決策|老闆|總經理|拍板/.test(question) && ex) {
    parts.push(`${ex.company}的決策者狀態：**${ex.decisionMaker}**。`);
  } else if (ex) {
    parts.push(
      `找到最相關的是「${top.meeting.title}」：${ex.company}／${ex.contact}（${ex.role}），需求為${ex.need}，目前階段「${stageZh(ex.stage)}」，預算 ${ex.budget}。`
    );
  } else {
    parts.push(`找到最相關的是「${top.meeting.title}」。`);
  }

  return {
    role: "assistant",
    content: parts.join("\n\n"),
    sources: hits.map((h) => ({ meetingId: h.meeting.id, title: h.meeting.title, quote: h.quote })),
  };
}

function stageZh(s: string) {
  return ({ lead: "接觸", meeting: "已約會議", proposal: "提案中", negotiation: "談判中", won: "成交", lost: "流失" } as Record<string, string>)[s] ?? s;
}
