import { computed, ref } from "vue";
import api from "@/core/api/axios";
import { normalizeError } from "@/lib/errors";
import type { Unit } from "@/core/types/product.types";
import type { BranchCombobox } from "@/core/types/branch.types";
import { branchService } from "@/modules/operational/services/branch.service";
import { productService } from "../services/product.service";

export type ProductFormTab =
  | "general"
  | "suppliers"
  | "variants"
  | "inventory"
  | "branches"
  | "pricing"
  | "media";

export interface PriceListItem {
  id: number;
  name: string;
  code?: string | null;
  default_markup_percent?: number | null;
  description?: string | null;
  is_default: boolean;
  is_active: boolean;
}

type LookupKey = "units" | "branches" | "priceLists";

export function useProductFormLookups() {
  const units = ref<Unit[]>([]);
  const branches = ref<BranchCombobox[]>([]);
  const priceLists = ref<PriceListItem[]>([]);
  const lookupError = ref("");

  const loaded = ref<Record<LookupKey, boolean>>({
    units: false,
    branches: false,
    priceLists: false,
  });

  const pending = ref<Record<LookupKey, boolean>>({
    units: false,
    branches: false,
    priceLists: false,
  });

  const inFlight = new Map<LookupKey, Promise<void>>();

  const loadingUnits = computed(() => pending.value.units);
  const loadingBranches = computed(() => pending.value.branches);
  const loadingPriceLists = computed(() => pending.value.priceLists);
  const loadingPricing = computed(
    () => pending.value.branches || pending.value.priceLists,
  );

  async function fetchKey(key: LookupKey, force = false): Promise<void> {
    if (!force && loaded.value[key]) return;
    if (inFlight.has(key)) return inFlight.get(key);

    pending.value[key] = true;
    const task = (async () => {
      try {
        switch (key) {
          case "units": {
            const res = await api.get<{ data: Unit[] }>("/units", {
              params: { per_page: 100, filter: { is_active: 1 } },
            });
            units.value = res.data.data;
            break;
          }
          case "branches": {
            const res = await branchService.combobox();
            branches.value = res.data;
            break;
          }
          case "priceLists": {
            priceLists.value = await productService.priceLists();
            break;
          }
        }
        loaded.value[key] = true;
      } catch (error) {
        lookupError.value ||= normalizeError(error).message;
      } finally {
        pending.value[key] = false;
        inFlight.delete(key);
      }
    })();

    inFlight.set(key, task);
    return task;
  }

  async function ensureTabLookups(
    tab: ProductFormTab | string,
    force = false,
  ): Promise<void> {
    lookupError.value = "";
    switch (tab) {
      case "variants":
        await fetchKey("units", force);
        break;
      case "branches":
        await fetchKey("branches", force);
        break;
      case "pricing":
        await Promise.all([
          fetchKey("branches", force),
          fetchKey("priceLists", force),
        ]);
        break;
      case "general":
      case "suppliers":
      case "inventory":
      case "media":
      default:
        break;
    }
  }

  function resetLookups() {
    lookupError.value = "";
    inFlight.clear();
    (Object.keys(loaded.value) as LookupKey[]).forEach((key) => {
      loaded.value[key] = false;
      pending.value[key] = false;
    });
    units.value = [];
    branches.value = [];
    priceLists.value = [];
  }

  return {
    units,
    branches,
    priceLists,
    lookupError,
    loaded,
    loadingUnits,
    loadingBranches,
    loadingPriceLists,
    loadingPricing,
    ensureTabLookups,
    resetLookups,
  };
}
