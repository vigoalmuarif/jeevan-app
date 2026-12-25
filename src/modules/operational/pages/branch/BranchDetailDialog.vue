<script setup lang="ts">
import { computed, ref, watch } from "vue";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
} from "@/components/ui/dialog";
import { Tabs, TabsList, TabsTrigger, TabsContent } from "@/components/ui/tabs";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import Spinner from "@/components/ui/spinner/Spinner.vue";
import { branchService } from "../../services/branch.service";
import type {
  BranchInfo,
  BranchOperational,
  BranchResources,
} from "@/core/types/branch.types";
import { useCan } from "@/core/composables/useCan";
import {
  Store,
  Warehouse,
  Users,
  MapPin,
  Phone,
  Mail,
  Receipt,
  ExternalLink,
  Building2,
  Calendar,
  Pencil,
  CheckCircle2,
} from "@lucide/vue";

const props = defineProps<{
  open: boolean;
  branch: BranchInfo | null;
}>();

const emit = defineEmits<{
  (e: "update:open", value: boolean): void;
}>();

const { can } = useCan();

const activeTab = ref<string>("operational");
const loading = ref(false);
const operationalData = ref<BranchOperational | null>(null);
const resourcesData = ref<BranchResources | null>(null);
const errorMessage = ref<string | null>(null);

const systemOutletLocation = computed(() =>
  resourcesData.value?.warehouses?.find((w) => w.is_system_outlet) ?? null,
);
const physicalWarehouses = computed(() =>
  (resourcesData.value?.warehouses ?? []).filter((w) => !w.is_system_outlet),
);

async function loadBranchDetails(slug: string) {
  loading.value = true;
  errorMessage.value = null;
  try {
    const [op, res] = await Promise.all([
      branchService.operational(slug),
      branchService.resources(slug),
    ]);
    operationalData.value = op;
    resourcesData.value = res;
  } catch (err: any) {
    console.error("Gagal memuat detail cabang:", err);
    errorMessage.value = "Gagal memuat informasi detail cabang.";
  } finally {
    loading.value = false;
  }
}

watch(
  () => props.open,
  (isOpen) => {
    if (isOpen && props.branch) {
      activeTab.value = "operational";
      loadBranchDetails(props.branch.slug);
    } else {
      operationalData.value = null;
      resourcesData.value = null;
    }
  }
);
</script>

<template>
  <Dialog :open="open" @update:open="emit('update:open', $event)">
    <DialogContent class="sm:max-w-3xl max-h-[90vh] flex flex-col p-0 overflow-hidden border shadow-xl">
      <!-- Modal Header -->
      <DialogHeader class="p-6 pb-4 border-b bg-card shrink-0">
        <div class="flex items-start justify-between gap-4">
          <div class="flex items-start gap-3.5">
            <div
              class="flex size-11 shrink-0 items-center justify-center rounded-xl bg-primary/10 text-primary border border-primary/20 shadow-sm"
            >
              <Store class="size-6 text-primary" />
            </div>
            <div class="flex flex-col gap-1 text-left">
              <div class="flex flex-wrap items-center gap-2">
                <DialogTitle class="text-xl font-bold tracking-tight">
                  {{ branch?.name }}
                </DialogTitle>
                <span
                  class="font-mono text-xs font-semibold px-2 py-0.5 rounded bg-muted text-muted-foreground border border-border"
                >
                  {{ branch?.code }}
                </span>
                <span
                  v-if="branch?.is_main"
                  class="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-xs font-semibold bg-amber-500/10 text-amber-700 dark:text-amber-400 border border-amber-500/20"
                >
                  HQ Cabang Utama
                </span>
                <span
                  class="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full text-xs font-medium"
                  :class="
                    branch?.is_active
                      ? 'bg-emerald-500/10 text-emerald-700 dark:text-emerald-400 border border-emerald-500/20'
                      : 'bg-rose-500/10 text-rose-700 dark:text-rose-400 border border-rose-500/20'
                  "
                >
                  <span
                    class="size-1.5 rounded-full"
                    :class="branch?.is_active ? 'bg-emerald-500' : 'bg-rose-500'"
                  />
                  {{ branch?.is_active ? "Aktif" : "Nonaktif" }}
                </span>
              </div>
              <DialogDescription class="text-xs text-muted-foreground flex items-center gap-2 flex-wrap">
                <span v-if="branch?.region" class="font-medium text-foreground">
                  Wilayah: {{ branch.region.name }} ({{ branch.region.code }})
                </span>
                <span v-if="branch?.address?.regency?.nama">
                  • {{ branch.address.regency.nama }}, {{ branch.address?.province?.nama }}
                </span>
              </DialogDescription>
            </div>
          </div>
        </div>
      </DialogHeader>

      <!-- Loading State -->
      <div v-if="loading" class="flex flex-col items-center justify-center py-20 gap-3">
        <Spinner class="size-8 text-primary" />
        <p class="text-sm text-muted-foreground">Memuat informasi cabang...</p>
      </div>

      <!-- Error State -->
      <div v-else-if="errorMessage" class="p-8 text-center">
        <p class="text-sm text-destructive font-medium">{{ errorMessage }}</p>
        <Button variant="outline" size="sm" class="mt-4" @click="branch && loadBranchDetails(branch.slug)">
          Coba Lagi
        </Button>
      </div>

      <!-- Content Tabs -->
      <div v-else class="flex-1 overflow-y-auto p-6 space-y-4">
        <Tabs v-model="activeTab" class="w-full">
          <TabsList class="grid grid-cols-3 w-full max-w-md mx-auto">
            <TabsTrigger value="operational" class="gap-1.5 text-xs">
              <Building2 class="size-3.5" /> Ringkasan
            </TabsTrigger>
            <TabsTrigger value="warehouses" class="gap-1.5 text-xs">
              <Warehouse class="size-3.5" /> Lokasi Stok ({{ resourcesData?.warehouses?.length ?? 0 }})
            </TabsTrigger>
            <TabsTrigger value="users" class="gap-1.5 text-xs">
              <Users class="size-3.5" /> Staf ({{ resourcesData?.users?.length ?? 0 }})
            </TabsTrigger>
          </TabsList>

          <!-- TAB 1: RINGKASAN & OPERASIONAL -->
          <TabsContent value="operational" class="mt-5 space-y-4">
            <div class="grid grid-cols-1 md:grid-cols-2 gap-4">
              <!-- Card: Alamat Lengkap -->
              <div class="rounded-xl border bg-card p-4 space-y-3">
                <div class="flex items-center gap-2 text-xs font-semibold text-foreground tracking-wide uppercase">
                  <MapPin class="size-4 text-primary" />
                  Alamat Fisik Cabang
                </div>
                <div class="space-y-1.5 text-xs text-muted-foreground">
                  <p class="text-sm font-medium text-foreground leading-relaxed">
                    {{ operationalData?.address?.street || "Alamat belum diatur" }}
                  </p>
                  <p>
                    Kel. {{ operationalData?.address?.village || "-" }}, Kec. {{ operationalData?.address?.district || "-" }}
                  </p>
                  <p>
                    {{ operationalData?.address?.regency || "-" }}, {{ operationalData?.address?.province || "-" }}
                  </p>
                  <p v-if="operationalData?.address?.postal_code" class="font-mono text-foreground">
                    Kode Pos: {{ operationalData.address.postal_code }}
                  </p>
                </div>
              </div>

              <!-- Card: Kontak & Komunikasi -->
              <div class="rounded-xl border bg-card p-4 space-y-3">
                <div class="flex items-center gap-2 text-xs font-semibold text-foreground tracking-wide uppercase">
                  <Phone class="size-4 text-primary" />
                  Kontak Cabang
                </div>
                <div class="space-y-2 text-xs">
                  <div class="flex items-center justify-between border-b pb-2">
                    <span class="text-muted-foreground flex items-center gap-1.5">
                      <Phone class="size-3 text-muted-foreground" /> No. Telepon
                    </span>
                    <span class="font-medium text-foreground font-mono">
                      {{ operationalData?.phone || "—" }}
                    </span>
                  </div>
                  <div class="flex items-center justify-between border-b pb-2">
                    <span class="text-muted-foreground flex items-center gap-1.5">
                      <Mail class="size-3 text-muted-foreground" /> Email Cabang
                    </span>
                    <span class="font-medium text-foreground">
                      {{ operationalData?.email || "—" }}
                    </span>
                  </div>
                  <div class="flex items-center justify-between">
                    <span class="text-muted-foreground flex items-center gap-1.5">
                      <Calendar class="size-3 text-muted-foreground" /> Terdaftar
                    </span>
                    <span class="font-medium text-foreground">
                      {{
                        operationalData?.created_at
                          ? new Date(operationalData.created_at).toLocaleDateString("id-ID", {
                              day: "numeric",
                              month: "short",
                              year: "numeric",
                            })
                          : "—"
                      }}
                    </span>
                  </div>
                </div>
              </div>
            </div>

            <!-- Card: Struk & POS Note -->
            <div class="rounded-xl border bg-card p-4 space-y-3">
              <div class="flex items-center gap-2 text-xs font-semibold text-foreground tracking-wide uppercase">
                <Receipt class="size-4 text-primary" />
                Catatan Struk Transaksi Kasir
              </div>
              <div class="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
                <div class="rounded-lg bg-muted/40 p-3.5 space-y-1.5 border">
                  <span class="text-[11px] font-semibold text-muted-foreground uppercase tracking-wider">Header Struk</span>
                  <p class="text-foreground whitespace-pre-line font-mono text-xs leading-relaxed">
                    {{ operationalData?.receipt_header || "Belum ada header struk custom." }}
                  </p>
                </div>
                <div class="rounded-lg bg-muted/40 p-3.5 space-y-1.5 border">
                  <span class="text-[11px] font-semibold text-muted-foreground uppercase tracking-wider">Footer Struk</span>
                  <p class="text-foreground whitespace-pre-line font-mono text-xs leading-relaxed">
                    {{ operationalData?.receipt_footer || "Terima kasih atas kunjungan Anda!" }}
                  </p>
                </div>
              </div>
            </div>
          </TabsContent>

          <!-- TAB 2: LOKASI STOK & GUDANG -->
          <TabsContent value="warehouses" class="mt-5 space-y-4">
            <div class="flex items-center justify-between text-xs text-muted-foreground pb-1">
              <span>Stok Outlet bawaan dan gudang fisik cabang:</span>
              <RouterLink
                to="/inventory/warehouse-stocks"
                class="inline-flex items-center gap-1 text-primary hover:underline font-medium"
              >
                Lihat Semua Saldo Stok <ExternalLink class="size-3" />
              </RouterLink>
            </div>

            <!-- Stok Outlet Bawaan -->
            <div
              v-if="systemOutletLocation"
              class="rounded-xl border p-4 transition-all"
              :class="
                systemOutletLocation.is_primary
                  ? 'bg-emerald-500/5 border-emerald-500/30 shadow-xs'
                  : 'bg-card'
              "
            >
              <div class="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div class="flex items-start gap-3">
                  <div class="flex size-9 shrink-0 items-center justify-center rounded-lg bg-emerald-500/20 text-emerald-700 dark:text-emerald-300">
                    <Store class="size-5" />
                  </div>
                  <div class="space-y-1">
                    <div class="flex items-center gap-2 flex-wrap">
                      <span class="font-semibold text-sm text-foreground">{{ systemOutletLocation.name }}</span>
                      <span class="font-mono text-xs text-muted-foreground">({{ systemOutletLocation.code }})</span>
                      <span class="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-semibold bg-emerald-500/20 text-emerald-700 dark:text-emerald-400">
                        Stok Outlet {{ systemOutletLocation.is_primary ? '· Titik Potong POS' : '(Bawaan)' }}
                      </span>
                    </div>
                    <div class="flex items-center gap-2 text-xs text-muted-foreground flex-wrap">
                      <span>Lokasi stok otomatis milik cabang ini</span>
                    </div>
                  </div>
                </div>
                <RouterLink
                  :to="`/inventory/warehouse-stocks?filter[warehouse_id]=${systemOutletLocation.id}`"
                  as-child
                >
                  <Button variant="outline" size="sm" class="h-8 text-xs gap-1.5">
                    Lihat Stok <ExternalLink class="size-3" />
                  </Button>
                </RouterLink>
              </div>
            </div>

            <!-- Gudang Cabang Tambahan -->
            <div class="space-y-2.5 pt-1">
              <div class="text-xs font-medium text-foreground">
                Gudang Cabang Tambahan ({{ physicalWarehouses.length }})
              </div>

              <div
                v-if="physicalWarehouses.length === 0"
                class="rounded-xl border border-dashed p-6 text-center text-xs text-muted-foreground"
              >
                Cabang ini tidak memiliki gudang tambahan. Seluruh stok dikelola langsung melalui Stok Outlet.
              </div>

              <div
                v-for="wh in physicalWarehouses"
                :key="wh.id"
                class="rounded-xl border p-4 transition-all"
                :class="
                  wh.is_primary
                    ? 'bg-emerald-500/5 border-emerald-500/30 shadow-xs'
                    : 'bg-card hover:border-border/80'
                "
              >
                <div class="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div class="flex items-start gap-3">
                    <div
                      class="flex size-9 shrink-0 items-center justify-center rounded-lg"
                      :class="
                        wh.is_primary
                          ? 'bg-emerald-500/20 text-emerald-700 dark:text-emerald-300'
                          : 'bg-muted text-muted-foreground'
                      "
                    >
                      <Warehouse class="size-5" />
                    </div>
                    <div class="space-y-1">
                      <div class="flex items-center gap-2 flex-wrap">
                        <span class="font-semibold text-sm text-foreground">{{ wh.name }}</span>
                        <span class="font-mono text-xs text-muted-foreground">({{ wh.code }})</span>
                        <span
                          v-if="wh.is_primary"
                          class="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-semibold bg-emerald-500/20 text-emerald-700 dark:text-emerald-400"
                        >
                          ● Titik Potong POS
                        </span>
                      </div>
                      <div class="flex items-center gap-2 text-xs text-muted-foreground flex-wrap">
                        <span class="capitalize">Tipe: {{ wh.type === 'distribution_center' ? 'Pusat Distribusi' : 'Gudang Cabang' }}</span>
                        <span>•</span>
                        <span :class="wh.is_active ? 'text-emerald-600 font-medium' : 'text-muted-foreground'">
                          {{ wh.is_active ? "Gudang Aktif" : "Nonaktif" }}
                        </span>
                        <template v-if="wh.regions && wh.regions.length > 0">
                          <span>•</span>
                          <span>Regional: {{ wh.regions.map((r: any) => r.name).join(', ') }}</span>
                        </template>
                      </div>
                    </div>
                  </div>

                  <div class="flex items-center gap-2 self-end sm:self-center">
                    <RouterLink
                      :to="`/inventory/warehouse-stocks?filter[warehouse_id]=${wh.id}`"
                      as-child
                    >
                      <Button variant="outline" size="sm" class="h-8 text-xs gap-1.5">
                        Lihat Stok <ExternalLink class="size-3" />
                      </Button>
                    </RouterLink>
                  </div>
                </div>
              </div>
            </div>
          </TabsContent>

          <!-- TAB 3: STAF & TIM CABANG -->
          <TabsContent value="users" class="mt-5 space-y-3">
            <div class="text-xs text-muted-foreground pb-1">
              Karyawan, supervisor, dan staf kasir yang ditugaskan di cabang ini:
            </div>

            <div
              v-if="!resourcesData?.users || resourcesData.users.length === 0"
              class="rounded-xl border border-dashed p-8 text-center text-sm text-muted-foreground"
            >
              Belum ada staf yang ditugaskan ke cabang ini.
            </div>

            <div class="grid grid-cols-1 sm:grid-cols-2 gap-3" v-else>
              <div
                v-for="user in resourcesData?.users"
                :key="user.id"
                class="rounded-xl border bg-card p-3.5 flex items-start gap-3 hover:border-border/80 transition-all"
              >
                <div
                  class="flex size-9 shrink-0 items-center justify-center rounded-full bg-primary/10 text-primary font-semibold text-xs border border-primary/20"
                >
                  {{ user.name.slice(0, 2).toUpperCase() }}
                </div>
                <div class="space-y-1 flex-1 min-w-0">
                  <div class="flex items-center justify-between gap-1">
                    <p class="font-medium text-xs text-foreground truncate">{{ user.name }}</p>
                    <span
                      class="size-1.5 rounded-full shrink-0"
                      :class="user.is_active ? 'bg-emerald-500' : 'bg-slate-300'"
                      :title="user.is_active ? 'Aktif' : 'Nonaktif'"
                    />
                  </div>
                  <p class="text-[11px] text-muted-foreground truncate font-mono">@{{ user.username }}</p>
                  <div class="flex items-center gap-1.5 flex-wrap pt-0.5">
                    <span
                      v-for="role in user.roles"
                      :key="role"
                      class="inline-flex items-center px-1.5 py-0.2 rounded text-[10px] font-medium bg-secondary text-secondary-foreground"
                    >
                      {{ role }}
                    </span>
                    <span
                      v-if="user.roles.length === 0"
                      class="text-[10px] text-muted-foreground italic"
                    >
                      Tanpa role
                    </span>
                  </div>
                </div>
              </div>
            </div>
          </TabsContent>
        </Tabs>
      </div>

      <!-- Modal Footer (Clean, Explicit & Well-Aligned) -->
      <div
        class="border-t bg-muted/30 px-6 py-4 flex flex-col-reverse sm:flex-row sm:items-center sm:justify-between gap-3 shrink-0"
      >
        <div class="flex items-center gap-2 text-xs text-muted-foreground">
          <Store class="size-3.5 text-muted-foreground/70" />
          <span>Kode: <strong class="text-foreground font-mono">{{ branch?.code }}</strong></span>
          <span v-if="branch?.created_at" class="hidden sm:inline">•</span>
          <span v-if="branch?.created_at" class="hidden sm:inline">
            Didaftarkan {{ new Date(branch.created_at).toLocaleDateString("id-ID", { day: "numeric", month: "short", year: "numeric" }) }}
          </span>
        </div>

        <div class="flex items-center justify-end gap-2.5">
          <Button variant="outline" size="sm" @click="emit('update:open', false)">
            Tutup
          </Button>
          <RouterLink
            v-if="branch && can('core.branch.update')"
            :to="{ name: 'operational.branches.edit', params: { slug: branch.slug } }"
            as-child
          >
            <Button size="sm" class="gap-1.5 shadow-xs">
              <Pencil class="size-3.5" />
              Ubah Profil Cabang
            </Button>
          </RouterLink>
        </div>
      </div>
    </DialogContent>
  </Dialog>
</template>
