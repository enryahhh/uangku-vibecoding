<script setup lang="ts">
import { computed, onMounted, ref, watch } from 'vue'
import {
  AlertTriangle,
  ArrowDownLeft,
  ArrowUpRight,
  Loader2,
  Plus,
  ReceiptText,
  Scale,
  Tag,
} from 'lucide-vue-next'
import { isAppError } from '@/core/errors/AppError'
import { useAccountStore, type Account } from '@/modules/accounts'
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
import { useTransactionStore } from '../application/useTransactionStore'
import {
  calculateMonthlyCashflow,
  filterTransactions,
  groupTransactionsByDate,
} from '../domain/cashflowMetrics'
import type { CreateCategoryInput } from '../domain/category.types'
import type { Transaction } from '../domain/transaction.types'
import CategoryQuickCreateDialog from './CategoryQuickCreateDialog.vue'
import TransactionFilterBar, { type TransactionTypeFilter } from './TransactionFilterBar.vue'
import TransactionList from './TransactionList.vue'

const authStore = useAuthStore()
const accountStore = useAccountStore()
const transactionStore = useTransactionStore()
const toast = useToast()

// Filter states
const selectedAccountId = ref('')
const selectedType = ref<TransactionTypeFilter>('all')
const selectedCategoryId = ref('')
const searchQuery = ref('')

// Delete confirmation dialog state
const deletingTransaction = ref<Transaction | null>(null)
const categoryCreateOpen = ref(false)

const hasActiveFilter = computed(
  () =>
    Boolean(selectedAccountId.value) ||
    selectedType.value !== 'all' ||
    Boolean(selectedCategoryId.value) ||
    Boolean(searchQuery.value.trim()),
)

const accountMap = computed<Record<string, Account>>(() => {
  const map: Record<string, Account> = {}
  for (const acc of accountStore.accounts) {
    map[acc.id] = acc
  }
  return map
})

const filteredTransactions = computed(() =>
  filterTransactions(transactionStore.transactions, {
    monthKey: transactionStore.activeMonthKey,
    accountId: selectedAccountId.value || undefined,
    type: selectedType.value,
    categoryId: selectedCategoryId.value || undefined,
    searchQuery: searchQuery.value,
  }),
)

const groupedTransactions = computed(() => groupTransactionsByDate(filteredTransactions.value))

// Summary reflects current filtered view so AC-5 subtotals always match the visible list
const displayedSummary = computed(() =>
  calculateMonthlyCashflow(filteredTransactions.value, transactionStore.activeMonthKey),
)

function resetFilters(): void {
  selectedAccountId.value = ''
  selectedType.value = 'all'
  selectedCategoryId.value = ''
  searchQuery.value = ''
}

function handleMonthChange(nextMonthKey: string): void {
  transactionStore.setActiveMonthKey(nextMonthKey)
}

function handleEditTransaction(tx: Transaction): void {
  transactionStore.openQuickAdd({ transaction: tx })
}

function requestDeleteTransaction(tx: Transaction): void {
  deletingTransaction.value = tx
}

async function confirmDeleteTransaction(): Promise<void> {
  const target = deletingTransaction.value
  if (!target) return

  try {
    await transactionStore.deleteTransaction(target.id)
    deletingTransaction.value = null
    toast.success('Transaksi dihapus dan saldo akun telah dikoreksi.')
  } catch (err) {
    toast.error(isAppError(err) ? err.userMessage : 'Gagal menghapus transaksi.')
  }
}

async function handleCreateCategory(payload: CreateCategoryInput): Promise<void> {
  try {
    const created = await transactionStore.createCategory(payload)
    categoryCreateOpen.value = false
    toast.success(`Kategori "${created.name}" berhasil ditambahkan.`)
  } catch (err) {
    toast.error(isAppError(err) ? err.userMessage : 'Gagal menambahkan kategori.')
  }
}

onMounted(() => {
  if (authStore.uid) {
    accountStore.subscribe(authStore.uid)
    transactionStore.subscribe(authStore.uid)
  }
})

watch(
  () => authStore.uid,
  (uid) => {
    if (uid) {
      accountStore.subscribe(uid)
      transactionStore.subscribe(uid)
    }
  },
)
</script>

<template>
  <div class="space-y-5 md:space-y-6">
    <!-- Page Header -->
    <div class="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
      <div>
        <h1 class="text-2xl font-semibold tracking-tight text-foreground">
          Transaksi &amp; Cashflow
        </h1>
        <p class="mt-0.5 text-sm text-muted-foreground">
          Pantau arus kas lintas rekening dengan koreksi saldo otomatis dan pengaman Safe-to-Spend.
        </p>
      </div>

      <div class="flex flex-wrap items-center gap-2">
        <Button
          type="button"
          variant="outline"
          class="flex-1 sm:flex-none"
          @click="categoryCreateOpen = true"
        >
          <Tag class="h-4 w-4" :stroke-width="1.75" />
          <span>Kategori Baru</span>
        </Button>
        <Button
          type="button"
          class="flex-1 sm:flex-none"
          @click="transactionStore.openQuickAdd()"
        >
          <Plus class="h-4 w-4" :stroke-width="1.75" />
          <span>Catat Transaksi</span>
        </Button>
      </div>
    </div>

    <!-- Monthly Cashflow Summary (3 Flat Solid Cards) -->
    <section aria-label="Ringkasan Arus Kas" class="grid grid-cols-1 gap-3 sm:grid-cols-3 md:gap-4">
      <Card class="border-primary-soft-border bg-primary-soft">
        <CardContent class="p-4 sm:p-5">
          <div class="flex items-center gap-1.5 text-primary-soft-foreground">
            <ArrowDownLeft class="h-4 w-4 shrink-0" :stroke-width="1.75" />
            <p class="text-xs font-medium">
              {{ hasActiveFilter ? 'Pemasukan (Terfilter)' : 'Total Pemasukan' }}
            </p>
          </div>
          <p class="mt-2 text-xl font-semibold tracking-tight text-primary tabular-nums">
            +{{ formatIDR(displayedSummary.totalIncome) }}
          </p>
        </CardContent>
      </Card>

      <Card class="border-destructive-soft-border bg-destructive-soft">
        <CardContent class="p-4 sm:p-5">
          <div class="flex items-center gap-1.5 text-destructive">
            <ArrowUpRight class="h-4 w-4 shrink-0" :stroke-width="1.75" />
            <p class="text-xs font-medium">
              {{ hasActiveFilter ? 'Pengeluaran (Terfilter)' : 'Total Pengeluaran' }}
            </p>
          </div>
          <p class="mt-2 text-xl font-semibold tracking-tight text-destructive tabular-nums">
            -{{ formatIDR(displayedSummary.totalExpense) }}
          </p>
        </CardContent>
      </Card>

      <Card>
        <CardContent class="p-4 sm:p-5">
          <div class="flex items-center gap-1.5 text-muted-foreground">
            <Scale class="h-4 w-4 shrink-0" :stroke-width="1.75" />
            <p class="text-xs font-medium">Arus Kas Bersih</p>
          </div>
          <p
            :class="[
              'mt-2 text-xl font-semibold tracking-tight tabular-nums',
              displayedSummary.netCashflow > 0
                ? 'text-primary'
                : displayedSummary.netCashflow < 0
                  ? 'text-destructive'
                  : 'text-foreground',
            ]"
          >
            {{
              displayedSummary.netCashflow > 0
                ? `+${formatIDR(displayedSummary.netCashflow)}`
                : formatIDR(displayedSummary.netCashflow)
            }}
          </p>
        </CardContent>
      </Card>
    </section>

    <!-- Subscription Error Banner -->
    <Alert v-if="transactionStore.error && !transactionStore.isSubscribed" variant="destructive">
      <AlertTriangle class="mt-0.5 h-4 w-4 shrink-0" :stroke-width="1.75" />
      <div class="flex flex-1 flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <AlertTitle>Gagal menyinkronkan data transaksi</AlertTitle>
          <AlertDescription>{{ transactionStore.error.userMessage }}</AlertDescription>
        </div>
        <Button
          type="button"
          variant="outline"
          size="sm"
          class="w-full sm:w-auto"
          @click="transactionStore.subscribe()"
        >
          Coba Lagi
        </Button>
      </div>
    </Alert>

    <!-- Filter Bar -->
    <TransactionFilterBar
      :month-key="transactionStore.activeMonthKey"
      :accounts="accountStore.accounts"
      :categories="transactionStore.categories"
      :selected-account-id="selectedAccountId"
      :selected-type="selectedType"
      :selected-category-id="selectedCategoryId"
      :search-query="searchQuery"
      @update:month-key="handleMonthChange"
      @update:selected-account-id="selectedAccountId = $event"
      @update:selected-type="selectedType = $event"
      @update:selected-category-id="selectedCategoryId = $event"
      @update:search-query="searchQuery = $event"
      @reset-filters="resetFilters"
    />

    <!-- Loading Skeletons -->
    <div
      v-if="transactionStore.isLoading && transactionStore.transactions.length === 0"
      class="space-y-4"
      aria-busy="true"
      aria-label="Memuat riwayat transaksi"
    >
      <Card v-for="idx in 2" :key="idx">
        <div class="flex items-center justify-between border-b border-border bg-muted/50 px-5 py-3">
          <Skeleton class="h-4 w-36" />
          <Skeleton class="h-4 w-24" />
        </div>
        <div class="divide-y divide-border">
          <div v-for="row in 3" :key="row" class="flex items-center justify-between gap-3 px-5 py-3.5">
            <div class="flex items-center gap-3">
              <Skeleton class="h-10 w-10 rounded-xl" />
              <div class="space-y-2">
                <Skeleton class="h-4 w-36" />
                <Skeleton class="h-3 w-28" />
              </div>
            </div>
            <Skeleton class="h-4 w-24" />
          </div>
        </div>
      </Card>
    </div>

    <!-- Empty State: No transactions in selected month -->
    <Card
      v-else-if="transactionStore.transactions.length === 0"
      class="border-dashed"
    >
      <CardContent class="flex flex-col items-center justify-center px-6 py-12 text-center">
        <div
          class="flex h-12 w-12 items-center justify-center rounded-xl border border-primary-soft-border bg-primary-soft text-primary"
        >
          <ReceiptText class="h-6 w-6" :stroke-width="1.75" />
        </div>
        <h2 class="mt-4 text-base font-semibold text-foreground">
          Belum ada transaksi di bulan ini
        </h2>
        <p class="mt-1 max-w-sm text-sm text-muted-foreground">
          Mulai catat pemasukan, pengeluaran, atau transfer antar akun agar saldo dan cashflow Anda selalu akurat.
        </p>
        <Button type="button" class="mt-5" @click="transactionStore.openQuickAdd()">
          <Plus class="h-4 w-4" :stroke-width="1.75" />
          <span>Catat Sekarang</span>
        </Button>
      </CardContent>
    </Card>

    <!-- Filtered Empty State -->
    <Card v-else-if="groupedTransactions.length === 0" class="border-dashed">
      <CardContent class="flex flex-col items-center justify-center px-6 py-10 text-center">
        <p class="text-sm font-medium text-foreground">
          Tidak ada transaksi yang cocok dengan filter aktif.
        </p>
        <p class="mt-1 text-xs text-muted-foreground">
          Ubah pilihan filter atau reset untuk melihat seluruh transaksi bulan ini.
        </p>
        <Button type="button" variant="outline" class="mt-4" @click="resetFilters">
          Reset Filter
        </Button>
      </CardContent>
    </Card>

    <!-- Daily Grouped Transaction History -->
    <TransactionList
      v-else
      :groups="groupedTransactions"
      :account-map="accountMap"
      :category-map="transactionStore.categoryMap"
      :is-submitting="transactionStore.isSubmitting"
      @edit="handleEditTransaction"
      @delete="requestDeleteTransaction"
    />

    <!-- Delete Confirmation AlertDialog -->
    <AlertDialog
      :open="deletingTransaction !== null"
      @update:open="(val) => { if (!val) deletingTransaction = null }"
    >
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>Hapus Transaksi Ini?</AlertDialogTitle>
          <AlertDialogDescription v-if="deletingTransaction" class="tabular-nums">
            Transaksi sebesar
            <span class="font-semibold text-foreground">
              {{ formatIDR(deletingTransaction.amount) }}
            </span>
            akan dihapus permanen dan saldo akun terkait akan dikembalikan secara otomatis.
          </AlertDialogDescription>
        </AlertDialogHeader>

        <AlertDialogFooter>
          <Button
            type="button"
            variant="outline"
            class="w-full sm:w-auto"
            :disabled="transactionStore.isSubmitting"
            @click="deletingTransaction = null"
          >
            Batal
          </Button>
          <Button
            type="button"
            variant="destructive"
            class="w-full sm:w-auto"
            :disabled="transactionStore.isSubmitting"
            @click="confirmDeleteTransaction"
          >
            <Loader2 v-if="transactionStore.isSubmitting" class="h-4 w-4 animate-spin" />
            <span>Ya, Hapus Transaksi</span>
          </Button>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>

    <!-- Category Create Dialog -->
    <CategoryQuickCreateDialog
      v-model:open="categoryCreateOpen"
      default-type="expense"
      :is-submitting="transactionStore.isSubmitting"
      @submit="handleCreateCategory"
    />
  </div>
</template>
