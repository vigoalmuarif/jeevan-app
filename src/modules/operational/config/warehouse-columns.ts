import type { ColumnDef } from "@tanstack/vue-table";
import type { WarehouseInfo } from "@/core/types/warehouse.types";
import {
  actionColumn,
  plainColumn,
  sortableColumn,
} from "@/lib/data-table-column";
import DataTableWarehouseAction from "../pages/warehouse/DataTableWarehouseAction.vue"; 
import { h } from "vue";
import ColumnStatus from "@/components/ColumnStatus.vue";
import { Badge } from "@/components/ui/badge";
import { useCan } from "@/core/composables/useCan.ts";

type warehouseActions = {
  onDelete: (warehouse: WarehouseInfo) => void;
  onEdit: (warehouse: WarehouseInfo) => void;
  onDetail: (warehouse: WarehouseInfo) => void;
};

const { can } = useCan();

export const warehouseColumns = (action: warehouseActions): ColumnDef<WarehouseInfo, any>[] => {
  return [
    sortableColumn<WarehouseInfo>("code", "Kode Gudang"),
    sortableColumn<WarehouseInfo>("name", "Nama Gudang"),

    plainColumn<WarehouseInfo>("category", "Peran Gudang", (row) => row.category_label, {
      cell: ({ row }) => {
        const cat = row.original.category;
        const label = row.original.category_label || (row.original.is_main ? "Gudang Cabang (POS)" : "Gudang Cabang");

        let badgeClass = "bg-slate-100 text-slate-700 border-slate-200 dark:bg-slate-800 dark:text-slate-300";
        if (cat === "branch_primary" || cat === "branch_warehouse_pos") {
          badgeClass = "bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-950/50 dark:text-emerald-300";
        } else if (cat === "branch_secondary") {
          badgeClass = "bg-sky-50 text-sky-700 border-sky-200 dark:bg-sky-950/50 dark:text-sky-300";
        } else if (cat === "central_multi_region") {
          badgeClass = "bg-purple-50 text-purple-700 border-purple-200 dark:bg-purple-950/50 dark:text-purple-300";
        }

        return h(
          Badge,
          { variant: "outline", class: `font-medium ${badgeClass}` },
          () => label,
        );
      },
    }),

    plainColumn<WarehouseInfo>("branch", "Cabang Pemilik", (row) => row.branch_name, {
      cell: ({ row }) => {
        const branchName = row.original.branch_name;
        const branchCode = row.original.branch_code;
        if (!branchName) {
          return h("span", { class: "text-xs text-muted-foreground italic" }, "Mandiri / Pusat");
        }
        return h("div", { class: "flex items-center gap-1.5" }, [
          h("span", { class: "font-medium text-foreground" }, branchName),
          branchCode ? h("span", { class: "text-xs text-muted-foreground" }, `(${branchCode})`) : null,
        ]);
      },
    }),

    plainColumn<WarehouseInfo>("regions", "Regional", (row) =>
      row.regions?.map((region) => region.name).join(", ") || "-",
    ),
    
    plainColumn<WarehouseInfo>("phone", "Telepon", (row) => row.phone ? row.phone : '-'),

    plainColumn<WarehouseInfo>("is_active", "Status", (row) => row.is_active, {
      cell: ({ row }) => {
        return h(
          "div",
          { class: "relative w-fit" },
          h(ColumnStatus, {
            status: row.original.is_active,
            onExpand: row.toggleExpanded,
          }),
        );
      },
    }),

    actionColumn<WarehouseInfo>(DataTableWarehouseAction, {
      onDelete: (val) => action.onDelete(val),
      onEdit: (val) => action.onEdit(val),
      onDetail: (val) => action.onDetail(val),
    }),
  ];
};
