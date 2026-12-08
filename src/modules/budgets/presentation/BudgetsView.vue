<script setup lang="ts">
import { computed, onMounted, ref, watch } from 'vue'
import {
  AlertTriangle,
  ChevronLeft,
  ChevronRight,
  Copy,
  Loader2,
  PieChart,
  Plus,
} from 'lucide-vue-next'
import { isAppError } from '@/core/errors/AppError'
import { useAuthStore } from '@/modules/auth'
import { Alert, AlertDescription, AlertTitle } from '@/shared/components/ui/alert'
import {
  AlertDialog,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/shared/components/ui/alert-dialog'
import { Button } from '@/shared/components/ui/button'
import { Card, CardContent } from '@/shared/components/ui/card'
import { Skeleton } from '@/shared/components/ui/skeleton'
import { useToast } from '@/shared/composables/useToast'
import { formatIDR } from '@/shared/utils/currency'
import { toMonthKey } from '@/shared/utils/date'
import { useBudgetStore } from '../application/useBudgetStore'
import { getNextMonthKey, getPreviousMonthKey } from '../domain/budgetCalculator'
import type { BudgetProgressItem } from '../domain/budget.types'
import BudgetFormDialog from './BudgetFormDialog.vue'
import BudgetProgressCard from './BudgetProgressCard.vue'
import BudgetSummaryCard from './BudgetSummaryCard.vue'

const authStore = useAuthStore()
const budgetStore = useBudgetStore()
const toast = useToast()

// Form & Delete Dialog states
const formOpen = ref(false)
const editingItem = ref<BudgetProgressItem | null>(null)
const preselectedCategoryId = ref<string | null>(null)
const preselectedLimitAmount = ref<number | null>(null)
const deletingItem = ref<BudgetProgressItem | null>(null)

const monthFormatter = new Intl.DateTimeFormat('id-ID', {
  month: 'long',
  year: 'numeric',
})

function formatMonthKeyLabel(monthKey: string): string {
  const parts = monthKey.split('-').map((p) => Number.parseInt(p, 10))
  const year = parts[0] || new Date().getFullYear()
  const monthIndex = (parts[1] || 1) - 1
  return monthFormatter.format(new Date(year, monthIndex, 1))
}

const formattedMonthLabel = computed(() => formatMonthKeyLabel(budgetStore.activeMonthKey))
const formattedPreviousMonthLabel = computed(() =>
  formatMonthKeyLabel(budgetStore.previousMonthKey),
)

const monthRelation = computed<'past' | 'current' | 'future'>(() => {
  const currentKey = toMonthKey(new Date())
  if (budgetStore.activeMonthKey === currentKey) return 'current'
  if (budgetStore.activeMonthKey > currentKey) return 'future'
  return 'past'
})

const existingBudgetCategoryIds = computed(() =>
  budgetStore.budgets.map((item) => item.categoryId),
)

const showSummarySection = computed(
  () =>
    budgetStore.budgetOverview.items.length > 0 ||
    budgetStore.budgetOverview.unbudgetedSpent > 0,
)

function goToPreviousMonth(): void {
  budgetStore.setActiveMonthKey(getPreviousMonthKey(budgetStore.activeMonthKey))
}

function goToNextMonth(): void {
  budgetStore.setActiveMonthKey(getNextMonthKey(budgetStore.activeMonthKey))
}

function openCreateDialog(): void {
  editingItem.value = null
  preselectedCategoryId.value = null
  preselectedLimitAmount.value = null
  formOpen.value = true
}

function openQuickBudgetForCategory(categoryId: string, suggestedLimit: number): void {
  editingItem.value = null
  preselectedCategoryId.value = categoryId
  preselectedLimitAmount.value = suggestedLimit
  formOpen.value = true
}

function openEditDialog(item: BudgetProgressItem): void {
  editingItem.value = item
  preselectedCategoryId.value = null
  preselectedLimitAmount.value = null
  formOpen.value = true
}

function requestDeleteBudget(item: BudgetProgressItem): void {
  deletingItem.value = item
}

async function handleSubmitBudget(payload: {
  categoryId: string
  limitAmount: number
}): Promise<void> {
  const wasEditing = editingItem.value !== null
  try {
    await budgetStore.upsertBudget(payload)
    formOpen.value = false
    editingItem.value = null
    toast.success(
      wasEditing ? 'Batas budget berhasil diperbarui.' : 'Alokasi budget berhasil disimpan.',
    )
  } catch (err) {
    toast.error(isAppError(err) ? err.userMessage : 'Gagal menyimpan alokasi budget.')
  }
}

async function confirmDeleteBudget(): Promise<void> {
  const target = deletingItem.value
  if (!target) return

  try {
    await budgetStore.deleteBudget(target.budget.id)
    deletingItem.value = null
    toast.success(`Pos budget "${target.categoryName}" berhasil dihapus.`)
  } catch (err) {
    toast.error(isAppError(err) ? err.userMessage : 'Gagal menghapus pos budget.')
  }
}

async function handleCopyFromPreviousMonth(): Promise<void> {
  try {
    const result = await budgetStore.copyFromPreviousMonth()
    if (result.sourceTotalCount === 0) {
      toast.info('Tidak ada data budget di bulan sebelumnya untuk disalin.')
      return
    }
    if (result.copiedCount === 0) {
      toast.info(
        `Semua pos budget dari ${formattedPreviousMonthLabel.value} sudah ada di bulan ini.`,
      )
      return
    }
    if (result.skippedCount > 0) {
      toast.success(
        `Berhasil menyalin ${result.copiedCount} pos budget (${result.skippedCount} kategori sudah ada dan dipertahankan).`,
      )
      return
    }
    toast.success(
      `Berhasil menyalin ${result.copiedCount} pos budget dari ${formattedPreviousMonthLabel.value}.`,
    )
  } catch (err) {
    toast.error(
      isAppError(err) ? err.userMessage : 'Gagal menyalin budget dari bulan sebelumnya.',
    )
  }
}

onMounted(() => {
  if (authStore.uid) {
    budgetStore.subscribe(authStore.uid)
  }
})

watch(
  () => authStore.uid,
  (uid) => {
    if (uid) {
      budgetStore.subscribe(uid)
    }
  },
)
</script>

<template>
  <div class="space-y-5 md:space-y-6">
    <!-- Page Header -->
    <div class="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
      <div>
        <h1 class="text-2xl font-semibold tracking-tight text-foreground">Budget Bulanan</h1>
        <p class="mt-0.5 text-sm text-muted-foreground">
          Atur pos anggaran per kategori dan pantau realisasi serta batas harian tersisa secara real-time.
        </p>
      </div>

      <div class="flex flex-wrap items-center gap-2">
        <Button
          type="button"
          variant="outline"
          class="flex-1 sm:flex-none"
          :disabled="budgetStore.isCopying || budgetStore.isSubmitting"
          @click="handleCopyFromPreviousMonth"
        >
          <Loader2 v-if="budgetStore.isCopying" class="h-4 w-4 animate-spin" />
          <Copy v-else class="h-4 w-4" :stroke-width="1.75" />
          <span>Salin Bulan Lalu</span>
        </Button>

        <Button
          type="button"
          class="flex-1 sm:flex-none"
          :disabled="budgetStore.isSubmitting"
          @click="openCreateDialog"
        >
          <Plus class="h-4 w-4" :stroke-width="1.75" />
          <span>Atur Budget</span>
        </Button>
      </div>
    </div>

    <!-- Period Switcher Bar -->
    <div
      class="flex flex-col gap-2 rounded-xl border border-border bg-card p-3 sm:flex-row sm:items-center sm:justify-between sm:px-4"
    >
      <div
        class="flex items-center justify-between rounded-lg border border-border bg-muted/40 p-1 sm:w-64"
      >
        <button
          type="button"
          aria-label="Bulan sebelumnya"
          class="inline-flex min-h-9 min-w-9 items-center justify-center rounded-md text-muted-foreground transition-colors hover:bg-card hover:text-foreground cursor-pointer"
          @click="goToPreviousMonth"
        >
          <ChevronLeft class="h-4 w-4" :stroke-width="1.75" />
        </button>
        <span class="px-2 text-sm font-semibold capitalize text-foreground tabular-nums">
          {{ formattedMonthLabel }}
        </span>
        <button
          type="button"
          aria-label="Bulan berikutnya"
          class="inline-flex min-h-9 min-w-9 items-center justify-center rounded-md text-muted-foreground transition-colors hover:bg-card hover:text-foreground cursor-pointer"
          @click="goToNextMonth"
        >
          <ChevronRight class="h-4 w-4" :stroke-width="1.75" />
        </button>
      </div>

      <p class="text-xs text-muted-foreground">
        <template v-if="monthRelation === 'current'">
          Menampilkan bulan berjalan · Diurutkan dari persentase pemakaian tertinggi.
        </template>
        <template v-else-if="monthRelation === 'future'">
          Menyiapkan rencana anggaran bulan mendatang.
        </template>
        <template v-else>
          Menampilkan riwayat realisasi anggaran bulan lalu.
        </template>
      </p>
    </div>

    <!-- Subscription Error Banner -->
    <Alert v-if="budgetStore.error && !budgetStore.isSubscribed" variant="destructive">
      <AlertTriangle class="mt-0.5 h-4 w-4 shrink-0" :stroke-width="1.75" />
      <div class="flex flex-1 flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <AlertTitle>Gagal menyinkronkan data budget</AlertTitle>
          <AlertDescription>{{ budgetStore.error.userMessage }}</AlertDescription>
        </div>
        <Button
          type="button"
          variant="outline"
          size="sm"
          class="w-full sm:w-auto"
          @click="budgetStore.subscribe()"
        >
          Coba Lagi
        </Button>
      </div>
    </Alert>

    <!-- Loading Skeletons -->
    <div
      v-if="budgetStore.isLoading && budgetStore.budgets.length === 0"
      class="space-y-4"
      aria-busy="true"
      aria-label="Memuat data budget bulanan"
    >
      <Card>
        <CardContent class="space-y-4 p-5">
          <div class="flex items-center justify-between">
            <Skeleton class="h-6 w-48" />
            <Skeleton class="h-5 w-24 rounded-full" />
          </div>
          <Skeleton class="h-2.5 w-full rounded-full" />
          <div class="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <Skeleton v-for="idx in 3" :key="idx" class="h-20 rounded-lg" />
          </div>
        </CardContent>
      </Card>
      <div class="grid grid-cols-1 gap-4 md:grid-cols-2">
        <Card v-for="idx in 4" :key="idx">
          <CardContent class="space-y-3 p-5">
            <div class="flex items-center gap-3">
              <Skeleton class="h-10 w-10 rounded-xl" />
              <div class="space-y-2">
                <Skeleton class="h-4 w-32" />
                <Skeleton class="h-3 w-40" />
              </div>
            </div>
            <Skeleton class="h-2 w-full rounded-full" />
            <Skeleton class="h-8 w-full rounded-lg" />
          </CardContent>
        </Card>
      </div>
    </div>

    <template v-else>
      <!-- Summary + Unbudgeted Spending Banner -->
      <BudgetSummaryCard
        v-if="showSummarySection"
        :overview="budgetStore.budgetOverview"
        :month-label="formattedMonthLabel"
        @quick-budget-category="openQuickBudgetForCategory"
      />

      <!-- Empty State -->
      <Card v-if="budgetStore.budgetOverview.items.length === 0" class="border-dashed">
        <CardContent class="flex flex-col items-center justify-center px-6 py-12 text-center">
          <div
            class="flex h-12 w-12 items-center justify-center rounded-xl border border-primary-soft-border bg-primary-soft text-primary"
          >
            <PieChart class="h-6 w-6" :stroke-width="1.75" />
          </div>
          <h2 class="mt-4 text-base font-semibold text-foreground">
            Belum ada budget untuk bulan ini
          </h2>
          <p class="mt-1 max-w-md text-sm text-muted-foreground">
            Tetapkan alokasi batas pengeluaran untuk kategori penting seperti Keluarga, Makan, atau Tabungan, atau salin langsung dari bulan sebelumnya.
          </p>
          <div class="mt-5 flex w-full flex-col justify-center gap-2 sm:w-auto sm:flex-row">
            <Button type="button" @click="openCreateDialog">
              <Plus class="h-4 w-4" :stroke-width="1.75" />
              <span>Buat Budget</span>
            </Button>
            <Button
              type="button"
              variant="outline"
              :disabled="budgetStore.isCopying"
              @click="handleCopyFromPreviousMonth"
            >
              <Loader2 v-if="budgetStore.isCopying" class="h-4 w-4 animate-spin" />
              <Copy v-else class="h-4 w-4" :stroke-width="1.75" />
              <span>Salin dari Bulan Lalu</span>
            </Button>
          </div>
        </CardContent>
      </Card>

      <!-- Budget Category Cards Grid -->
      <section
        v-else
        aria-label="Daftar Pos Anggaran Kategori"
        class="grid grid-cols-1 gap-4 md:grid-cols-2"
      >
        <BudgetProgressCard
          v-for="item in budgetStore.budgetOverview.items"
          :key="item.budget.id"
          :item="item"
          :month-relation="monthRelation"
          :is-submitting="budgetStore.isSubmitting"
          @edit="openEditDialog"
          @delete="requestDeleteBudget"
        />
      </section>
    </template>

    <!-- Create / Edit Budget Dialog -->
    <BudgetFormDialog
      v-model:open="formOpen"
      :editing-item="editingItem"
      :preselected-category-id="preselectedCategoryId"
      :preselected-limit-amount="preselectedLimitAmount"
      :month-label="formattedMonthLabel"
      :expense-categories="budgetStore.expenseCategories"
      :existing-budget-category-ids="existingBudgetCategoryIds"
      :is-submitting="budgetStore.isSubmitting"
      @submit="handleSubmitBudget"
    />

    <!-- Delete Confirmation AlertDialog -->
    <AlertDialog
      :open="deletingItem !== null"
      @update:open="(val) => { if (!val) deletingItem = null }"
    >
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>Hapus Pos Budget Ini?</AlertDialogTitle>
          <AlertDialogDescription v-if="deletingItem" class="tabular-nums">
            Pos budget kategori
            <span class="font-semibold text-foreground">{{ deletingItem.categoryName }}</span>
            sebesar
            <span class="font-semibold text-foreground">
              {{ formatIDR(deletingItem.budget.limitAmount) }}
            </span>
            untuk bulan {{ formattedMonthLabel }} akan dihapus. Riwayat transaksi Anda tetap aman dan tidak terpengaruh.
          </AlertDialogDescription>
        </AlertDialogHeader>

        <AlertDialogFooter>
          <Button
            type="button"
            variant="outline"
            class="w-full sm:w-auto"
            :disabled="budgetStore.isSubmitting"
            @click="deletingItem = null"
          >
            Batal
          </Button>
          <Button
            type="button"
            variant="destructive"
            class="w-full sm:w-auto"
            :disabled="budgetStore.isSubmitting"
            @click="confirmDeleteBudget"
          >
            <Loader2 v-if="budgetStore.isSubmitting" class="h-4 w-4 animate-spin" />
            <span>Ya, Hapus Budget</span>
          </Button>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  </div>
</template>
