// 背景母體資料產生器：用固定 seed 的偽隨機數，確定性地生成 ~520 筆案件，
// 分佈調校成與 pitch 敘事一致（品牌方＋年約 ~21 天 / ~28%；行銷公司＋單次專案 ~92 天 / ~10%）。
// 所有儀表板數字都從這批案件「推導」出來，因此 funnel、轉換率、成交週期天生自洽。

import { CustomerType, Deal, PlanType, Stage, StageEvent } from "@/lib/types";

// mulberry32：小而穩定的 seeded PRNG
function mulberry32(seed: number) {
  let a = seed >>> 0;
  return function () {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

interface SegmentProfile {
  customerType: CustomerType;
  plan: PlanType;
  weight: number; // 出現比例
  winRate: number; // lead → won
  cycleDays: number; // 成交案件的平均週期
  cycleJitter: number;
  budgetMin: number;
  budgetMax: number;
}

// 四個客群 × 方案組合的「真實」參數（黃金客群：品牌方＋年約）
const SEGMENTS: SegmentProfile[] = [
  { customerType: "品牌方", plan: "年約方案", weight: 0.24, winRate: 0.28, cycleDays: 21, cycleJitter: 6, budgetMin: 780_000, budgetMax: 2_400_000 },
  { customerType: "品牌方", plan: "單次專案", weight: 0.3, winRate: 0.15, cycleDays: 45, cycleJitter: 12, budgetMin: 180_000, budgetMax: 850_000 },
  { customerType: "行銷公司", plan: "年約方案", weight: 0.12, winRate: 0.18, cycleDays: 60, cycleJitter: 14, budgetMin: 600_000, budgetMax: 1_500_000 },
  { customerType: "行銷公司", plan: "單次專案", weight: 0.34, winRate: 0.1, cycleDays: 92, cycleJitter: 18, budgetMin: 120_000, budgetMax: 600_000 },
];

// 各階段通過率：整體大致重現 100% → 50% → 25% → 12.5% → 6.3% 的漏斗形狀，
// 但依 segment 的 winRate 微調（黃金客群每一關都略高）。
function stagePassRates(winRate: number): number[] {
  // lead→meeting, meeting→proposal, proposal→negotiation, negotiation→won
  const base = [0.5, 0.5, 0.5, 0.5];
  const overall = base.reduce((a, b) => a * b, 1); // 0.0625
  const ratio = Math.pow(winRate / overall, 1 / 4);
  return base.map((p) => Math.min(0.92, p * ratio));
}

const COMPANY_PREFIX = ["晨光", "沐日", "青嶼", "岸品", "山澗", "拾穗", "白瀾", "森畝", "曜石", "南風", "初霽", "雲杉", "澄波", "禾冉", "旭岩", "暮雲", "原澗", "沛然", "梧陽", "澗石", "芙洛", "潮汐", "曙田", "凜冬", "映月", "松果", "海桐", "礫川", "菫青", "煦陽"];
const BRAND_SUFFIX = ["食品", "生活", "保養", "家居", "服飾", "飲品", "寵物", "母嬰", "運動", "科技", "美妝", "傢俱", "選物", "烘焙", "茶業"];
const AGENCY_SUFFIX = ["行銷", "整合行銷", "廣告", "媒體", "數位行銷", "公關", "品牌顧問"];
const CONTACT_SURNAMES = ["陳", "林", "黃", "張", "李", "王", "吳", "劉", "蔡", "楊", "許", "鄭", "謝", "郭", "洪"];
const CONTACT_GIVEN = ["怡君", "志明", "淑芬", "建宏", "雅婷", "俊傑", "美玲", "冠廷", "佩珊", "家豪", "曉彤", "承翰", "詩涵", "柏睿", "宛蓉"];
const BRAND_ROLES = ["行銷經理", "品牌經理", "行銷總監", "電商負責人", "營運經理"];
const AGENCY_ROLES = ["專案總監", "業務總監", "客戶總監", "營運長", "創辦人"];
const OWNERS = ["張予安", "劉哲瑋", "林芳瑜", "陳威廷", "黃郁婷"];
const NEEDS_BRAND = ["品牌年度內容經營", "新品上市整合行銷", "電商轉換率優化", "社群內容全年代操", "品牌影音內容製作"];
const NEEDS_AGENCY = ["專案外包協作", "影音製作支援", "大型檔期人力支援", "白牌內容製作", "投放素材量產"];
const OBJECTION_POOL = ["價格比同業高", "導入時間有疑慮", "內部還要比價", "決策者尚未參與", "既有供應商合約未到期", "對成效指標有疑慮", "預算要等下季"];

const DAY = 24 * 60 * 60 * 1000;

// 母體以「昨天」為觀測終點；所有日期往回推，確保載入當下永遠是新鮮的資料
export function generateDeals(now: Date): Deal[] {
  const rand = mulberry32(20260813);
  const deals: Deal[] = [];
  const end = new Date(now.getTime() - DAY);
  const TOTAL = 520;

  const pickSegment = (): SegmentProfile => {
    const r = rand();
    let acc = 0;
    for (const s of SEGMENTS) {
      acc += s.weight;
      if (r <= acc) return s;
    }
    return SEGMENTS[SEGMENTS.length - 1];
  };

  for (let i = 0; i < TOTAL; i++) {
    const seg = pickSegment();
    const isBrand = seg.customerType === "品牌方";
    const company =
      COMPANY_PREFIX[Math.floor(rand() * COMPANY_PREFIX.length)] +
      (isBrand
        ? BRAND_SUFFIX[Math.floor(rand() * BRAND_SUFFIX.length)]
        : AGENCY_SUFFIX[Math.floor(rand() * AGENCY_SUFFIX.length)]);
    const contact =
      CONTACT_SURNAMES[Math.floor(rand() * CONTACT_SURNAMES.length)] +
      CONTACT_GIVEN[Math.floor(rand() * CONTACT_GIVEN.length)];
    const role = isBrand
      ? BRAND_ROLES[Math.floor(rand() * BRAND_ROLES.length)]
      : AGENCY_ROLES[Math.floor(rand() * AGENCY_ROLES.length)];

    // 建立日期：過去 180 天內，越近期越多（demo 時「本月」有足夠案量）
    const ageDays = Math.floor(Math.pow(rand(), 1.35) * 180) + 1;
    const createdAt = new Date(end.getTime() - ageDays * DAY);

    const pass = stagePassRates(seg.winRate);
    const targetCycle = Math.max(7, Math.round(seg.cycleDays + (rand() * 2 - 1) * seg.cycleJitter));
    // 四段 dwell 時間比例（接觸期較短、談判期較長），總和 = targetCycle
    const w = [0.18, 0.24, 0.3, 0.28];
    const dwell = w.map((x) => Math.max(1, Math.round(x * targetCycle)));

    const history: StageEvent[] = [{ stage: "lead", date: createdAt.toISOString() }];
    let cursor = createdAt.getTime();
    let finalStage: Stage = "lead";
    let closedAt: string | undefined;
    const stages: Stage[] = ["meeting", "proposal", "negotiation", "won"];

    for (let s = 0; s < stages.length; s++) {
      const passed = rand() < pass[s];
      const dwellMs = dwell[s] * DAY;
      if (!passed) {
        // 卡在目前階段一段時間後流失；若流失時間還沒到，就是「還在 pipeline 裡」
        const lostAt = cursor + dwellMs * (1.6 + rand());
        if (lostAt < end.getTime()) {
          history.push({ stage: "lost", date: new Date(lostAt).toISOString() });
          finalStage = "lost";
          closedAt = new Date(lostAt).toISOString();
        }
        break;
      }
      cursor += dwellMs;
      if (cursor >= end.getTime()) break; // 進度還沒走到，停在上一階段
      const st = stages[s];
      history.push({ stage: st, date: new Date(cursor).toISOString() });
      finalStage = st;
      if (st === "won") closedAt = new Date(cursor).toISOString();
    }
    if (finalStage === "lead" && history.length === 1) finalStage = "lead";
    else if (finalStage !== "lost" && finalStage !== "won") finalStage = history[history.length - 1].stage;

    const budget = Math.round((seg.budgetMin + rand() * (seg.budgetMax - seg.budgetMin)) / 10_000) * 10_000;
    const objections: string[] = [];
    if (rand() < 0.55) objections.push(OBJECTION_POOL[Math.floor(rand() * OBJECTION_POOL.length)]);
    if (rand() < 0.2) objections.push(OBJECTION_POOL[Math.floor(rand() * OBJECTION_POOL.length)]);

    const open = finalStage !== "won" && finalStage !== "lost";
    deals.push({
      id: `gen-${i}`,
      company,
      contact,
      role,
      customerType: seg.customerType,
      plan: seg.plan,
      budget,
      need: isBrand
        ? NEEDS_BRAND[Math.floor(rand() * NEEDS_BRAND.length)]
        : NEEDS_AGENCY[Math.floor(rand() * NEEDS_AGENCY.length)],
      timeline: rand() < 0.5 ? "希望下季啟動" : "評估中，未定",
      objections: [...new Set(objections)],
      decisionMakerMet: rand() < (finalStage === "won" ? 0.72 : 0.38),
      stage: finalStage,
      stageHistory: history,
      meetingIds: [],
      owner: OWNERS[Math.floor(rand() * OWNERS.length)],
      createdAt: createdAt.toISOString(),
      closedAt,
      nextFollowUp: open ? new Date(end.getTime() + (1 + Math.floor(rand() * 10)) * DAY).toISOString() : undefined,
    });
  }
  return deals;
}
