import type { ColumnDef } from "@tanstack/vue-table";
import type { BranchInfo } from "@/core/types/branch.types";
import {
  actionColumn,
  plainColumn,
  sortableColumn,
} from "@/lib/data-table-column";
import DataTableBranchAction from "../pages/branch/DataTableBranchAction.vue"; 
import { h } from "vue";
import ColumnStatus from "@/components/ColumnStatus.vue";
import { useCan } from "@/core/composables/useCan.ts";
import ColumnName from "../pages/branch/ColumnName.vue";

type branchActions = {
  onDelete: (branch: BranchInfo) => void;
  onEdit: (branch: BranchInfo) => void;
  onViewDetail?: (branch: BranchInfo) => void;
};

const { can } = useCan();

export const branchColumns = (action: branchActions): ColumnDef<BranchInfo, any>[] => {
  return [
    sortableColumn<BranchInfo>("name", "Cabang", {
      cell: ({ row }) => {
        return h(ColumnName, {
          row: {
            name: row.original.name,
            code: row.original.code,
            is_main: row.original.is_main,
          },
        });
      },
    }),

    plainColumn<BranchInfo>("main_warehouse", "Sumber Stok (POS)", (row) => row.main_warehouse?.name, {
      cell: ({ row }) => {
        const mainWh = row.original.main_warehouse;
        const physicalCount = row.original.physical_warehouses_count ?? Math.max(0, (row.original.warehouses_count ?? 1) - 1);
        const posSource = row.original.pos_stock_source ?? (mainWh?.is_system_outlet === false ? "warehouse" : "outlet");

        if (!mainWh) {
          return h("span", { class: "text-xs text-muted-foreground/60 italic" }, "Belum dikaitkan");
        }

        const title = posSource === "outlet" ? "Stok Outlet" : mainWh.name;
        const subtitle = posSource === "warehouse"
          ? `Titik potong POS: Gudang (${mainWh.code})`
          : physicalCount > 0
            ? `Otomatis · +${physicalCount} gudang cabang`
            : "Otomatis (tanpa gudang tambahan)";

        return h("div", { class: "flex flex-col gap-0.5 py-1" }, [
          h("div", { class: "flex items-center gap-1.5" }, [
            h("span", { class: "font-medium text-foreground text-sm" }, title),
            h("span", { class: "font-mono text-[11px] text-muted-foreground" }, `(${mainWh.code})`),
          ]),
          h("span", { class: "text-xs text-muted-foreground" }, subtitle),
        ]);
      },
    }),

    plainColumn<BranchInfo>("region", "Regional & Wilayah", (row) => row.region?.name, {
      cell: ({ row }) => {
        const regionName = row.original.region?.name;
        const regency = row.original.address?.regency?.nama;
        const province = row.original.address?.province?.nama;
        const location = [regency, province].filter(Boolean).join(", ");

        return h("div", { class: "flex flex-col gap-1 py-1" }, [
          regionName
            ? h(
                "span",
                {
                  class:
                    "inline-flex w-fit items-center gap-1.5 rounded-md bg-secondary/80 px-2 py-0.5 text-xs font-medium text-secondary-foreground border border-border/60",
                },
                [
                  h("span", { class: "size-1.5 rounded-full bg-primary/70" }),
                  regionName,
                ],
              )
            : h("span", { class: "text-xs text-muted-foreground/60 italic" }, "Tanpa Regional"),
          location
            ? h("span", { class: "text-xs text-muted-foreground truncate max-w-52" }, location)
            : null,
        ]);
      },
    }),

    plainColumn<BranchInfo>("contact", "Kontak", (row) => row.phone || row.email, {
      cell: ({ row }) => {
        const phone = row.original.phone;
        const email = row.original.email;

        if (!phone && !email) {
          return h("span", { class: "text-xs text-muted-foreground/60" }, "—");
        }

        return h("div", { class: "flex flex-col gap-0.5 py-1 text-xs" }, [
          phone ? h("span", { class: "font-medium text-foreground" }, phone) : null,
          email ? h("span", { class: "text-muted-foreground truncate max-w-44" }, email) : null,
        ]);
      },
    }),

    plainColumn<BranchInfo>("is_active", "Status", (row) => row.is_active, {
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

    actionColumn<BranchInfo>(DataTableBranchAction, {
      onDelete: (val) => action.onDelete(val),
      onEdit: (val) => action.onEdit(val),
      onViewDetail: (val) => action.onViewDetail?.(val),
    }),
  ];
};
