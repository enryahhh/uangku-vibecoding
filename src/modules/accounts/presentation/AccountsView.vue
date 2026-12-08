<script setup lang="ts">
import { computed, onMounted, ref, watch } from 'vue'
import {
  AlertTriangle,
  Archive,
  ChevronDown,
  ChevronUp,
  Loader2,
  Plus,
  ShieldCheck,
  Wallet,
} from 'lucide-vue-next'
import { isAppError } from '@/core/errors/AppError'
import { useAuthStore } from '@/modules/auth'
import { useAccountStore } from '../application/useAccountStore'
import type {
  Account,
  AccountType,
  CreateAccountInput,
  UpdateAccountInput,
} from '../domain/account.types'
import type { AdjustEarmarkInput, CreateEarmarkInput, Earmark } from '../domain/earmark.types'
import { Alert, AlertDescription, AlertTitle } from '@/shared/components/ui/alert'
import { Badge } from '@/shared/components/ui/badge'
import { Button } from '@/shared/components/ui/button'
import { Card, CardContent } from '@/shared/components/ui/card'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/shared/components/ui/dialog'
import { Skeleton } from '@/shared/components/ui/skeleton'
import { Tabs, TabsList, TabsTrigger } from '@/shared/components/ui/tabs'
import { useToast } from '@/shared/composables/useToast'
import { formatIDR } from '@/shared/utils/currency'
import AccountCard from './AccountCard.vue'
import AccountFormDialog from './AccountFormDialog.vue'
import EarmarkFormDialog, { type EarmarkDialogMode } from './EarmarkFormDialog.vue'

type FilterTab = 'all' | AccountType

const authStore = useAuthStore()
const accountStore = useAccountStore()
const toast = useToast()

const activeFilter = ref<FilterTab>('all')
const showArchived = ref(false)

// Account dialog state
const accountDialogOpen = ref(false)
const editingAccount = ref<Account | null>(null)

// Earmark dialog state
const earmarkDialogOpen = ref(false)
const earmarkDialogMode = ref<EarmarkDialogMode>('create')
const selectedAccountIdForEarmark = ref<string | null>(null)
const selectedEarmarkId = ref<string | null>(null)

// Delete earmark confirmation state
const deleteConfirmOpen = ref(false)
const deletingEarmarkTarget = ref<{ account: Account; earmark: Earmark } | null>(null)

const selectedAccountForEarmark = computed<Account | null>(() =>
  selectedAccountIdForEarmark.value
    ? accountStore.getAccountById(selectedAccountIdForEarmark.value) ?? null
    : null,
)

const selectedEarmark = computed<Earmark | null>(() =>
  selectedEarmarkId.value
    ? accountStore.earmarks.find((item) => item.id === selectedEarmarkId.value) ?? null
    : null,
)

const FILTER_TABS: ReadonlyArray<{ value: FilterTab; label: string }> = [
  { value: 'all', label: 'Semua' },
  { value: 'bank', label: 'Bank' },
  { value: 'ewallet', label: 'E-Wallet' },
  { value: 'cash', label: 'Tunai' },
  { value: 'savings', label: 'Tabungan' },
]

const filteredActiveAccounts = computed<Account[]>(() => {
  if (activeFilter.value === 'all') {
    return accountStore.activeAccounts
  }
  return accountStore.activeAccounts.filter((acc) => acc.type === activeFilter.value)
})

function countByFilter(tab: FilterTab): number {
  if (tab === 'all') return accountStore.activeAccounts.length
  return accountStore.activeAccounts.filter((acc) => acc.type === tab).length
}

const summary = computed(() => accountStore.portfolioSummary)

function showErrorToast(err: unknown, fallback: string): void {
  const message = isAppError(err) ? err.userMessage : fallback
  toast.error(message)
}

onMounted(() => {
  if (authStore.uid) {
    accountStore.subscribe(authStore.uid)
  }
})

watch(
  () => authStore.uid,
  (uid) => {
    if (uid) {
      accountStore.subscribe(uid)
    }
  },
)

function openCreateAccount(): void {
  editingAccount.value = null
  accountDialogOpen.value = true
}

function openEditAccount(account: Account): void {
  editingAccount.value = account
  accountDialogOpen.value = true
}

async function handleCreateAccount(payload: CreateAccountInput): Promise<void> {
  try {
    await accountStore.createAccount(payload)
    accountDialogOpen.value = false
    toast.success(`Akun "${payload.name}" berhasil ditambahkan.`)
  } catch (err) {
    showErrorToast(err, 'Gagal menambahkan akun.')
  }
}

async function handleUpdateAccount(accountId: string, payload: UpdateAccountInput): Promise<void> {
  try {
    await accountStore.updateAccount(accountId, payload)
    accountDialogOpen.value = false
    toast.success('Perubahan akun berhasil disimpan.')
  } catch (err) {
    showErrorToast(err, 'Gagal memperbarui akun.')
  }
}

async function handleArchiveAccount(account: Account): Promise<void> {
  try {
    await accountStore.archiveAccount(account.id)
    toast.success(`Akun "${account.name}" telah diarsipkan.`)
  } catch (err) {
    showErrorToast(err, 'Gagal mengarsipkan akun.')
  }
}

async function handleUnarchiveAccount(account: Account): Promise<void> {
  try {
    await accountStore.unarchiveAccount(account.id)
    toast.success(`Akun "${account.name}" telah diaktifkan kembali.`)
  } catch (err) {
    showErrorToast(err, 'Gagal mengaktifkan kembali akun.')
  }
}

function openEarmarkDialog(
  mode: EarmarkDialogMode,
  account: Account,
  earmark?: Earmark,
): void {
  earmarkDialogMode.value = mode
  selectedAccountIdForEarmark.value = account.id
  selectedEarmarkId.value = earmark?.id ?? null
  earmarkDialogOpen.value = true
}

async function handleCreateEarmark(payload: CreateEarmarkInput): Promise<void> {
  try {
    await accountStore.createEarmark(payload)
    earmarkDialogOpen.value = false
    toast.success(`Dana disisihkan "${payload.name}" sebesar ${formatIDR(payload.amount)} berhasil dibuat.`)
  } catch (err) {
    showErrorToast(err, 'Gagal membuat dana disisihkan.')
  }
}

async function handleAdjustEarmark(earmarkId: string, payload: AdjustEarmarkInput): Promise<void> {
  try {
    await accountStore.adjustEarmark(earmarkId, payload)
    earmarkDialogOpen.value = false
    toast.success('Dana disisihkan berhasil diperbarui.')
  } catch (err) {
    showErrorToast(err, 'Gagal memperbarui dana disisihkan.')
  }
}

async function handleTopUpEarmark(earmarkId: string, addAmount: number): Promise<void> {
  try {
    await accountStore.topUpEarmark(earmarkId, addAmount)
    earmarkDialogOpen.value = false
    toast.success(`Sisihan bertambah ${formatIDR(addAmount)}.`)
  } catch (err) {
    showErrorToast(err, 'Gagal menambah dana disisihkan.')
  }
}

async function handleWithdrawEarmark(earmarkId: string, withdrawAmount: number): Promise<void> {
  try {
    await accountStore.withdrawEarmark(earmarkId, withdrawAmount)
    earmarkDialogOpen.value = false
    toast.success(`${formatIDR(withdrawAmount)} dikembalikan ke Saldo Aman Dipakai.`)
  } catch (err) {
    showErrorToast(err, 'Gagal mencairkan dana disisihkan.')
  }
}

function requestDeleteEarmark(account: Account, earmark: Earmark): void {
  earmarkDialogOpen.value = false
  deletingEarmarkTarget.value = { account, earmark }
  deleteConfirmOpen.value = true
}

async function confirmDeleteEarmark(): Promise<void> {
  if (!deletingEarmarkTarget.value) return
  const { earmark } = deletingEarmarkTarget.value
  try {
    await accountStore.deleteEarmark(earmark.id)
    deleteConfirmOpen.value = false
    deletingEarmarkTarget.value = null
    toast.success(
      `Sisihan "${earmark.name}" (${formatIDR(earmark.amount)}) dicairkan ke Saldo Aman Dipakai.`,
    )
  } catch (err) {
    showErrorToast(err, 'Gagal menghapus dana disisihkan.')
  }
}
</script>

<template>
  <div class="space-y-5 md:space-y-6">
    <!-- Page Header -->
    <div class="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
      <div>
        <h1 class="text-2xl font-semibold tracking-tight text-foreground">
          Akun &amp; Dana Disisihkan
        </h1>
        <p class="mt-0.5 text-sm text-muted-foreground">
          Pantau saldo di semua rekening dan pisahkan dana khusus agar Safe-to-Spend selalu jelas.
        </p>
      </div>

      <Button type="button" class="w-full sm:w-auto" @click="openCreateAccount">
        <Plus class="h-4 w-4" :stroke-width="1.75" />
        <span>Tambah Akun</span>
      </Button>
    </div>

    <!-- Summary Banner (3 Flat Metrics; Safe-to-Spend Most Prominent) -->
    <section aria-label="Ringkasan Saldo" class="grid grid-cols-1 gap-3 md:grid-cols-12 md:gap-4">
      <!-- Primary Metric: Total Safe-to-Spend -->
      <Card
        :class="[
          'md:col-span-6',
          summary.totalSafeToSpend < 0
            ? 'border-destructive-soft-border bg-destructive-soft'
            : 'border-primary-soft-border bg-primary-soft',
        ]"
      >
        <CardContent class="p-5">
          <div class="flex items-center justify-between gap-2">
            <p
              :class="[
                'text-xs font-semibold uppercase tracking-wide',
                summary.totalSafeToSpend < 0
                  ? 'text-destructive'
                  : 'text-primary-soft-foreground',
              ]"
            >
              Total Saldo Aman Dipakai (Safe-to-Spend)
            </p>
            <Badge v-if="summary.hasDeficitAccount" variant="destructive">
              Ada Akun Defisit
            </Badge>
          </div>
          <p
            :class="[
              'mt-2 text-3xl font-semibold tracking-tight tabular-nums',
              summary.totalSafeToSpend < 0 ? 'text-destructive' : 'text-primary',
            ]"
          >
            {{ formatIDR(summary.totalSafeToSpend) }}
          </p>
          <p
            :class="[
              'mt-1 text-xs',
              summary.totalSafeToSpend < 0
                ? 'text-destructive/90'
                : 'text-primary-soft-foreground/80',
            ]"
          >
            Sisa saldo aktif setelah dikurangi seluruh dana yang sedang disisihkan.
          </p>
        </CardContent>
      </Card>

      <!-- Secondary Metric 1: Total Balance -->
      <Card class="md:col-span-3">
        <CardContent class="p-5">
          <p class="text-xs font-medium text-muted-foreground">
            Total Saldo Semua Akun
          </p>
          <p class="mt-2 text-xl font-semibold tracking-tight text-foreground tabular-nums">
            {{ formatIDR(summary.totalBalance) }}
          </p>
          <p class="mt-1 text-xs text-muted-foreground tabular-nums">
            {{ accountStore.activeAccounts.length }} akun aktif
          </p>
        </CardContent>
      </Card>

      <!-- Secondary Metric 2: Total Earmarked -->
      <Card class="border-earmark-soft-border bg-earmark-soft md:col-span-3">
        <CardContent class="p-5">
          <div class="flex items-center gap-1.5 text-earmark">
            <ShieldCheck class="h-4 w-4 shrink-0" :stroke-width="1.75" />
            <p class="text-xs font-medium">
              Total Dana Disisihkan
            </p>
          </div>
          <p class="mt-2 text-xl font-semibold tracking-tight text-earmark tabular-nums">
            {{ formatIDR(summary.totalEarmarked) }}
          </p>
          <p class="mt-1 text-xs text-earmark/80 tabular-nums">
            {{ accountStore.earmarks.length }} pos sisihan aktif
          </p>
        </CardContent>
      </Card>
    </section>

    <!-- Deficit Banner if any active account breached its earmarks -->
    <Alert v-if="summary.hasDeficitAccount" variant="warning">
      <AlertTriangle class="mt-0.5 h-4 w-4 shrink-0" :stroke-width="1.75" />
      <div class="space-y-0.5">
        <AlertTitle>Ada dana disisihkan yang sedang terpakai</AlertTitle>
        <AlertDescription>
          Salah satu akun memiliki saldo lebih kecil daripada total dana disisihkannya. Periksa kartu akun bertanda merah di bawah ini.
        </AlertDescription>
      </div>
    </Alert>

    <!-- Subscription Error Banner -->
    <Alert v-if="accountStore.error && !accountStore.isSubscribed" variant="destructive">
      <AlertTriangle class="mt-0.5 h-4 w-4 shrink-0" :stroke-width="1.75" />
      <div class="flex flex-1 flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <AlertTitle>Gagal menyinkronkan data akun</AlertTitle>
          <AlertDescription>{{ accountStore.error.userMessage }}</AlertDescription>
        </div>
        <Button
          type="button"
          variant="outline"
          size="sm"
          class="w-full sm:w-auto"
          @click="accountStore.subscribe()"
        >
          Coba Lagi
        </Button>
      </div>
    </Alert>

    <!-- Filter Tabs -->
    <div class="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
      <Tabs v-model="activeFilter" class="w-full sm:w-auto">
        <TabsList class="w-full sm:w-auto">
          <TabsTrigger
            v-for="tab in FILTER_TABS"
            :key="tab.value"
            :value="tab.value"
            class="gap-1.5"
          >
            <span>{{ tab.label }}</span>
            <span class="text-xs opacity-70 tabular-nums">{{ countByFilter(tab.value) }}</span>
          </TabsTrigger>
        </TabsList>
      </Tabs>
    </div>

    <!-- Loading Skeletons (3 Cards) -->
    <div
      v-if="accountStore.isLoading && accountStore.accounts.length === 0"
      class="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3"
      aria-busy="true"
      aria-label="Memuat daftar akun"
    >
      <Card v-for="idx in 3" :key="idx">
        <CardContent class="p-5 space-y-4">
          <div class="flex items-center gap-3">
            <Skeleton class="h-11 w-11 rounded-xl" />
            <div class="flex-1 space-y-2">
              <Skeleton class="h-4 w-32" />
              <Skeleton class="h-6 w-28" />
            </div>
          </div>
          <div class="grid grid-cols-2 gap-2.5">
            <Skeleton class="h-14 w-full rounded-lg" />
            <Skeleton class="h-14 w-full rounded-lg" />
          </div>
          <Skeleton class="h-2 w-full rounded-full" />
          <Skeleton class="h-16 w-full rounded-lg" />
        </CardContent>
      </Card>
    </div>

    <!-- Global Empty State (No accounts at all) -->
    <Card
      v-else-if="accountStore.activeAccounts.length === 0 && accountStore.archivedAccounts.length === 0"
      class="border-dashed"
    >
      <CardContent class="flex flex-col items-center justify-center px-6 py-12 text-center">
        <div
          class="flex h-12 w-12 items-center justify-center rounded-xl border border-primary-soft-border bg-primary-soft text-primary"
        >
          <Wallet class="h-6 w-6" :stroke-width="1.75" />
        </div>
        <h2 class="mt-4 text-base font-semibold text-foreground">
          Belum ada akun tercatat
        </h2>
        <p class="mt-1 max-w-sm text-sm text-muted-foreground">
          Tambahkan rekening bank atau e-wallet pertamamu agar kamu bisa memisahkan dana disisihkan dan melihat Safe-to-Spend.
        </p>
        <Button type="button" class="mt-5" @click="openCreateAccount">
          <Plus class="h-4 w-4" :stroke-width="1.75" />
          <span>Tambah Akun</span>
        </Button>
      </CardContent>
    </Card>

    <!-- Filtered Empty State -->
    <Card v-else-if="filteredActiveAccounts.length === 0" class="border-dashed">
      <CardContent class="flex flex-col items-center justify-center px-6 py-10 text-center">
        <p class="text-sm font-medium text-foreground">
          Tidak ada akun aktif pada kategori ini.
        </p>
        <p class="mt-1 text-xs text-muted-foreground">
          Pilih tab lain atau tambahkan akun baru sesuai kebutuhanmu.
        </p>
        <Button type="button" variant="outline" class="mt-4" @click="openCreateAccount">
          <Plus class="h-4 w-4" :stroke-width="1.75" />
          <span>Tambah Akun</span>
        </Button>
      </CardContent>
    </Card>

    <!-- Active Accounts Grid -->
    <div v-else class="grid grid-cols-1 gap-4 md:grid-cols-2 md:gap-5">
      <AccountCard
        v-for="account in filteredActiveAccounts"
        :key="account.id"
        :account="account"
        :earmarks="accountStore.getEarmarksByAccountId(account.id)"
        :is-submitting="accountStore.isSubmitting"
        @edit-account="openEditAccount"
        @archive-account="handleArchiveAccount"
        @unarchive-account="handleUnarchiveAccount"
        @create-earmark="(acc) => openEarmarkDialog('create', acc)"
        @edit-earmark="(acc, em) => openEarmarkDialog('edit', acc, em)"
        @top-up-earmark="(acc, em) => openEarmarkDialog('topup', acc, em)"
        @withdraw-earmark="(acc, em) => openEarmarkDialog('withdraw', acc, em)"
        @delete-earmark="requestDeleteEarmark"
      />
    </div>

    <!-- Archived Accounts Collapsible Section -->
    <section v-if="accountStore.archivedAccounts.length > 0" class="pt-2">
      <Button
        type="button"
        variant="ghost"
        class="w-full justify-between border border-border bg-card px-4 text-muted-foreground hover:text-foreground"
        @click="showArchived = !showArchived"
      >
        <span class="inline-flex items-center gap-2 text-sm font-medium">
          <Archive class="h-4 w-4" :stroke-width="1.75" />
          <span>Akun Diarsipkan</span>
          <Badge variant="secondary" class="tabular-nums">
            {{ accountStore.archivedAccounts.length }}
          </Badge>
        </span>
        <ChevronUp v-if="showArchived" class="h-4 w-4" :stroke-width="1.75" />
        <ChevronDown v-else class="h-4 w-4" :stroke-width="1.75" />
      </Button>

      <div v-if="showArchived" class="mt-3 grid grid-cols-1 gap-4 md:grid-cols-2 md:gap-5">
        <AccountCard
          v-for="account in accountStore.archivedAccounts"
          :key="account.id"
          :account="account"
          :earmarks="accountStore.getEarmarksByAccountId(account.id)"
          :is-submitting="accountStore.isSubmitting"
          @edit-account="openEditAccount"
          @archive-account="handleArchiveAccount"
          @unarchive-account="handleUnarchiveAccount"
          @create-earmark="(acc) => openEarmarkDialog('create', acc)"
          @edit-earmark="(acc, em) => openEarmarkDialog('edit', acc, em)"
          @top-up-earmark="(acc, em) => openEarmarkDialog('topup', acc, em)"
          @withdraw-earmark="(acc, em) => openEarmarkDialog('withdraw', acc, em)"
          @delete-earmark="requestDeleteEarmark"
        />
      </div>
    </section>

    <!-- Account Create / Edit Dialog -->
    <AccountFormDialog
      v-model:open="accountDialogOpen"
      :account="editingAccount"
      :is-submitting="accountStore.isSubmitting"
      @submit-create="handleCreateAccount"
      @submit-update="handleUpdateAccount"
    />

    <!-- Earmark Create / Edit / Top-Up / Withdraw Dialog -->
    <EarmarkFormDialog
      v-model:open="earmarkDialogOpen"
      :mode="earmarkDialogMode"
      :account="selectedAccountForEarmark"
      :earmark="selectedEarmark"
      :is-submitting="accountStore.isSubmitting"
      @submit-create="handleCreateEarmark"
      @submit-adjust="handleAdjustEarmark"
      @submit-top-up="handleTopUpEarmark"
      @submit-withdraw="handleWithdrawEarmark"
      @request-delete="requestDeleteEarmark"
    />

    <!-- Delete / Full Withdraw Confirmation Dialog -->
    <Dialog v-model:open="deleteConfirmOpen">
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Cairkan Semua &amp; Hapus Sisihan?</DialogTitle>
          <DialogDescription v-if="deletingEarmarkTarget" class="tabular-nums">
            Pos <span class="font-semibold text-foreground">{{ deletingEarmarkTarget.earmark.name }}</span>
            sebesar
            <span class="font-semibold text-earmark">{{ formatIDR(deletingEarmarkTarget.earmark.amount) }}</span>
            akan dihapus dan dikembalikan sepenuhnya ke Saldo Aman Dipakai akun
            <span class="font-semibold text-foreground">{{ deletingEarmarkTarget.account.name }}</span>.
            Saldo bank aktual Anda tetap utuh.
          </DialogDescription>
        </DialogHeader>

        <DialogFooter>
          <Button
            type="button"
            variant="outline"
            class="w-full sm:w-auto"
            :disabled="accountStore.isSubmitting"
            @click="deleteConfirmOpen = false"
          >
            Batal
          </Button>
          <Button
            type="button"
            variant="destructive"
            class="w-full sm:w-auto"
            :disabled="accountStore.isSubmitting"
            @click="confirmDeleteEarmark"
          >
            <Loader2 v-if="accountStore.isSubmitting" class="h-4 w-4 animate-spin" />
            <span>Ya, Cairkan &amp; Hapus</span>
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  </div>
</template>
