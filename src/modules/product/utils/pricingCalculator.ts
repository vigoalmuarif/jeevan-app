import { generalSettingService } from "@/modules/settings/services/general-setting.service";

export type PricingCalcMethod = "markup" | "margin";
export type RoundingStep = 0 | 100 | 500 | 1000;
export type RoundingMode = "nearest" | "up" | "down";

export interface PricingCalcPrefs {
  method: PricingCalcMethod;
  percent: number;
  roundingStep: RoundingStep;
  roundingMode: RoundingMode;
}

export const ROUNDING_STEP_OPTIONS: Array<{ value: RoundingStep; label: string }> = [
  { value: 0, label: "Tanpa pembulatan" },
  { value: 100, label: "Bulatkan Rp 100" },
  { value: 500, label: "Bulatkan Rp 500" },
  { value: 1000, label: "Bulatkan Rp 1.000" },
];

const PREFS_STORAGE_KEY = "jeevan:pricing-calc-prefs:v1";

const FALLBACK_PREFS: PricingCalcPrefs = {
  method: "markup",
  percent: 25,
  roundingStep: 500,
  roundingMode: "nearest",
};

let merchantPricingDefaults: PricingCalcPrefs | null = null;
let inflightPricingDefaultsPromise: Promise<PricingCalcPrefs> | null = null;

function sanitizePrefs(input: Partial<PricingCalcPrefs>): PricingCalcPrefs {
  const method: PricingCalcMethod =
    input.method === "margin" || input.method === "markup"
      ? input.method
      : FALLBACK_PREFS.method;
  const rawPercent =
    typeof input.percent === "number" && Number.isFinite(input.percent) && input.percent >= 0
      ? input.percent
      : FALLBACK_PREFS.percent;
  const percent = method === "margin" && rawPercent >= 100 ? FALLBACK_PREFS.percent : rawPercent;
  const roundingStep: RoundingStep =
    input.roundingStep === 0 ||
    input.roundingStep === 100 ||
    input.roundingStep === 500 ||
    input.roundingStep === 1000
      ? input.roundingStep
      : FALLBACK_PREFS.roundingStep;
  const roundingMode: RoundingMode =
    input.roundingMode === "up" || input.roundingMode === "down" || input.roundingMode === "nearest"
      ? input.roundingMode
      : FALLBACK_PREFS.roundingMode;
  return { method, percent, roundingStep, roundingMode };
}

export function setMerchantPricingDefaults(prefs: Partial<PricingCalcPrefs>): void {
  const normalized = sanitizePrefs(prefs);
  merchantPricingDefaults = normalized;
  savePricingCalcPrefs(normalized);
}

export async function ensureMerchantPricingDefaultsLoaded(force = false): Promise<PricingCalcPrefs> {
  if (!force && merchantPricingDefaults) {
    return merchantPricingDefaults;
  }
  if (!force && inflightPricingDefaultsPromise) {
    return inflightPricingDefaultsPromise;
  }
  inflightPricingDefaultsPromise = generalSettingService
    .getPricingDefaults()
    .then((data) => {
      const normalized = sanitizePrefs({
        method: data.default_pricing_method,
        percent: Number(data.default_pricing_percent),
        roundingStep: data.default_price_rounding_step,
        roundingMode: data.rounding_mode,
      });
      merchantPricingDefaults = normalized;
      savePricingCalcPrefs(normalized);
      return normalized;
    })
    .catch(() => loadPricingCalcPrefs())
    .finally(() => {
      inflightPricingDefaultsPromise = null;
    });
  return inflightPricingDefaultsPromise;
}

export function loadPricingCalcPrefs(): PricingCalcPrefs {
  if (merchantPricingDefaults) {
    return { ...merchantPricingDefaults };
  }
  try {
    const raw = localStorage.getItem(PREFS_STORAGE_KEY);
    if (!raw) return { ...FALLBACK_PREFS };
    return sanitizePrefs(JSON.parse(raw) as Partial<PricingCalcPrefs>);
  } catch {
    return { ...FALLBACK_PREFS };
  }
}

export function savePricingCalcPrefs(prefs: Partial<PricingCalcPrefs>): void {
  try {
    const current = loadPricingCalcPrefs();
    const merged = sanitizePrefs({ ...current, ...prefs });
    merchantPricingDefaults = merged;
    localStorage.setItem(PREFS_STORAGE_KEY, JSON.stringify(merged));
  } catch {
    // Ignore storage quota errors
  }
}

export function calculateSellingPriceFromCost(
  cost: number,
  percent: number,
  method: PricingCalcMethod,
  roundingStep: RoundingStep = 0,
  roundingMode?: RoundingMode,
): number | null {
  if (!Number.isFinite(cost) || cost <= 0) return null;
  if (!Number.isFinite(percent) || percent < 0) return null;

  let raw: number;
  if (method === "margin") {
    if (percent >= 100) return null;
    raw = cost / (1 - percent / 100);
  } else {
    raw = cost * (1 + percent / 100);
  }

  const mode = roundingMode ?? loadPricingCalcPrefs().roundingMode;
  const roundValue = (val: number): number => {
    if (mode === "up") return Math.ceil(val);
    if (mode === "down") return Math.floor(val);
    return Math.round(val);
  };

  if (roundingStep > 0) {
    return Math.max(0, roundValue(raw / roundingStep) * roundingStep);
  }
  return Math.max(0, roundValue(raw));
}

export interface ProfitSummary {
  profit: number;
  marginPercent: number;
  markupPercent: number | null;
  isPositive: boolean;
  isNegative: boolean;
}

export function computeProfitSummary(
  cost: number | string | null | undefined,
  price: number | string | null | undefined,
): ProfitSummary | null {
  const numericPrice = Number(price || 0);
  const numericCost = Number(cost || 0);
  if (!Number.isFinite(numericPrice) || numericPrice <= 0) return null;
  const profit = numericPrice - numericCost;
  const marginPercent = (profit / numericPrice) * 100;
  const markupPercent = numericCost > 0 ? (profit / numericCost) * 100 : null;
  return {
    profit,
    marginPercent,
    markupPercent,
    isPositive: profit > 0,
    isNegative: profit < 0,
  };
}
