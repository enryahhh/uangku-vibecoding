<script setup lang="ts">
import { computed, onMounted, ref, watch } from 'vue'
import { RouterLink, useRoute, useRouter } from 'vue-router'
import {
  ArrowLeft,
  Calendar,
  CheckCircle2,
  ExternalLink,
  Loader2,
  PauseCircle,
  Pencil,
  PiggyBank,
  PlayCircle,
  Target,
  Trash2,
  X,
} from 'lucide-vue-next'
import { isAppError } from '@/core/errors/AppError'
import { useAccountStore } from '@/modules/accounts'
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
import { Badge } from '@/shared/components/ui/badge'
import { Button } from '@/shared/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '@/shared/components/ui/card'
import { Progress } from '@/shared/components/ui/progress'
import { Skeleton } from '@/shared/components/ui/skeleton'
import { useToast } from '@/shared/composables/useToast'
import { formatIDR } from '@/shared/utils/currency'
import { useGoalSimulator } from '../application/useGoalSimulator'
import { useGoalStore } from '../application/useGoalStore'
import type { GoalStatus } from '../domain/goal.types'
import ActionSimulatorPanel from './ActionSimulatorPanel.vue'
import GoalFormDialog, {
  type EarmarkLinkOption,
  type GoalFormSubmitPayload,
} from './GoalFormDialog.vue'
import {
  FEASIBILITY_META,
  GOAL_STATUS_META,
  formatGoalDate,
  formatRemainingDaysLabel,
} from './goalStatusMeta'

const route = useRoute()
const router = useRouter()
const authStore = useAuthStore()
const accountStore = useAccountStore()
const goalStore = useGoalStore()
const toast = useToast()

const editDialogOpen = ref(false)
const deleteDialogOpen = ref(false)

const goalId = computed(() => String(route.params.id ?? ''))
const goalProgress = computed(() => goalStore.getGoalWithProgressById(goalId.value) ?? null)

const simulator = useGoalSimulator(goalProgress)

const earmarkOptions = computed<EarmarkLinkOption[]>(() =>
  accountStore.earmarks.map((earmark) => ({
    id: earmark.id,
    name: earmark.name,
    accountName: accountStore.getAccountById(earmark.accountId)?.name ?? 'Akun',
    amount: earmark.amount,
  })),
)

const linkedEarmarkDetails = computed(() => {
  const goal = goalProgress.value?.goal
  if (!goal) return []

  const earmarkById = new Map(accountStore.earmarks.map((e) => [e.id, e]))
  return goal.linkedEarmarkIds.map((id) => {
    const found = earmarkById.get(id)
    if (!found) {
      return {
        id,
        name: 'Dana Disisihkan (sudah dihapus)',
        accountName: '',
        amount: 0,
        missing: true,
      }
    }
    return {
      id: found.id,
      name: found.name,
      accountName: accountStore.getAccountById(found.accountId)?.name ?? 'Akun',
      amount: found.amount,
      missing: false,
    }
  })
})

const feasibilityMeta = computed(() =>
  goalProgress.value ? FEASIBILITY_META[goalProgress.value.simulation.feasibility] : null,
)

const statusMeta = computed(() =>
  goalProgress.value ? GOAL_STATUS_META[goalProgress.value.goal.status] : null,
)

const isAchievedAndActive = computed(
  () =>
    goalProgress.value !== null &&
    goalProgress.value.simulation.feasibility === 'achieved' &&
    goalProgress.value.goal.status !== 'completed',
)

const hasAppliedStrategy = computed(() => {
  const goal = goalProgress.value?.goal
  if (!goal) return false
  return goal.customDailyExpenseCap !== undefined || goal.customDailyIncomeTarget !== undefined
})

async function handleEditSubmit(payload: GoalFormSubmitPayload): Promise<void> {
  const target = goalProgress.value?.goal
  if (!target) return
  try {
    await goalStore.updateGoal(target.id, payload)
    editDialogOpen.value = false
    toast.success(`Goal "${payload.name}" berhasil diperbarui.`)
  } catch (err) {
    toast.error(isAppError(err) ? err.userMessage : 'Gagal memperbarui financial goal.')
  }
}

async function handleStatusChange(nextStatus: GoalStatus): Promise<void> {
  const target = goalProgress.value?.goal
  if (!target) return
  try {
    await goalStore.updateGoalStatus(target.id, nextStatus)
    const labelMap: Record<GoalStatus, string> = {
      active: 'diaktifkan kembali',
      completed: 'ditandai selesai',
      paused: 'dijeda',
    }
    toast.success(`Goal "${target.name}" berhasil ${labelMap[nextStatus]}.`)
  } catch (err) {
    toast.error(isAppError(err) ? err.userMessage : 'Gagal memperbarui status goal.')
  }
}

async function handleApplyStrategy(): Promise<void> {
  const target = goalProgress.value?.goal
  if (!target) return
  try {
    const payload = simulator.buildStrategyPayload()
    await goalStore.applyDailyStrategy(target.id, payload)
    toast.success(
      `Target harian diterapkan: batas pengeluaran ${formatIDR(payload.customDailyExpenseCap)}/hari & target pemasukan ${formatIDR(payload.customDailyIncomeTarget)}/hari.`,
    )
  } catch (err) {
    toast.error(isAppError(err) ? err.userMessage : 'Gagal menerapkan target harian.')
  }
}

async function handleClearStrategy(): Promise<void> {
  const target = goalProgress.value?.goal
  if (!target) return
  try {
    await goalStore.clearDailyStrategy(target.id)
    toast.info('Target harian kustom telah dihapus dari goal ini.')
  } catch (err) {
    toast.error(isAppError(err) ? err.userMessage : 'Gagal menghapus target harian.')
  }
}

async function confirmDeleteGoal(): Promise<void> {
  const target = goalProgress.value?.goal
  if (!target) return
  try {
    await goalStore.deleteGoal(target.id)
    deleteDialogOpen.value = false
    toast.success(`Goal "${target.name}" berhasil dihapus.`)
    await router.replace({ name: 'goals' })
  } catch (err) {
    toast.error(isAppError(err) ? err.userMessage : 'Gagal menghapus goal.')
  }
}

function handleSaveManualBaseline(payload: {
  monthlyIncome: number
  monthlyExpense: number
}): void {
  goalStore.setManualBaselineEstimate(payload.monthlyIncome, payload.monthlyExpense)
  toast.success('Estimasi arus kas bulanan diterapkan ke simulator.')
}

function handleClearManualBaseline(): void {
  goalStore.clearManualBaselineEstimate()
  toast.info('Kembali menggunakan baseline transaksi 30 hari terakhir.')
}

onMounted(() => {
  if (authStore.uid) {
    goalStore.subscribe(authStore.uid)
  }
})

watch(
  () => authStore.uid,
  (uid) => {
    if (uid) {
      goalStore.subscribe(uid)
    }
  },
)
</script>

<template>
  <div class="space-y-5 md:space-y-6">
    <!-- Top Back Bar -->
    <div class="flex items-center justify-between gap-2">
      <Button
        type="button"
        variant="ghost"
        size="sm"
        class="-ml-2 text-muted-foreground hover:text-foreground"
        @click="router.push({ name: 'goals' })"
      >
        <ArrowLeft class="h-4 w-4" :stroke-width="1.75" />
        <span>Kembali ke Daftar Goals</span>
      </Button>
    </div>

    <!-- Loading Skeleton -->
    <div
      v-if="goalStore.isLoading && !goalProgress"
      class="space-y-4"
      aria-busy="true"
      aria-label="Memuat detail financial goal"
    >
      <Skeleton class="h-48 w-full rounded-xl" />
      <Skeleton class="h-64 w-full rounded-xl" />
    </div>

    <!-- Not Found State -->
    <Card v-else-if="!goalProgress" class="border-dashed">
      <CardContent class="flex flex-col items-center justify-center px-6 py-12 text-center">
        <div
          class="flex h-12 w-12 items-center justify-center rounded-xl border border-border bg-muted text-muted-foreground"
        >
          <Target class="h-6 w-6" :stroke-width="1.75" />
        </div>
        <h1 class="mt-4 text-base font-semibold text-foreground">Goal tidak ditemukan</h1>
        <p class="mt-1 max-w-md text-sm text-muted-foreground">
          Financial goal yang Anda cari mungkin sudah dihapus atau tautan tidak valid.
        </p>
        <Button type="button" class="mt-5" @click="router.push({ name: 'goals' })">
          Kembali ke Goals
        </Button>
      </CardContent>
    </Card>

    <!-- Goal Detail Content -->
    <template v-else>
      <!-- Achieved Banner (Edge Case E5) -->
      <Alert v-if="isAchievedAndActive" variant="primary" class="items-center">
        <CheckCircle2 class="mt-0.5 h-5 w-5 shrink-0 text-primary" :stroke-width="1.75" />
        <div class="flex flex-1 flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <AlertTitle>Selamat! Target dana telah tercapai</AlertTitle>
            <AlertDescription>
              Dana terkumpul sudah mencapai 100% dari target {{ formatIDR(goalProgress.goal.targetAmount) }}. Anda dapat menandai goal ini sebagai selesai.
            </AlertDescription>
          </div>
          <Button
            type="button"
            class="w-full shrink-0 sm:w-auto"
            :disabled="goalStore.isSubmitting"
            @click="handleStatusChange('completed')"
          >
            <CheckCircle2 class="h-4 w-4" :stroke-width="1.75" />
            <span>Tandai Selesai</span>
          </Button>
        </div>
      </Alert>

      <!-- Goal Overview Card -->
      <Card>
        <CardContent class="space-y-5 p-5 sm:p-6">
          <div class="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
            <div class="space-y-1.5 min-w-0">
              <div class="flex flex-wrap items-center gap-2">
                <h1 class="text-2xl font-semibold tracking-tight text-foreground">
                  {{ goalProgress.goal.name }}
                </h1>
                <Badge v-if="statusMeta && goalProgress.goal.status !== 'active'" :variant="statusMeta.badgeVariant">
                  {{ statusMeta.label }}
                </Badge>
                <Badge v-if="feasibilityMeta" :variant="feasibilityMeta.badgeVariant">
                  {{ feasibilityMeta.label }}
                </Badge>
              </div>
              <div class="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-muted-foreground tabular-nums">
                <span class="inline-flex items-center gap-1.5">
                  <Calendar class="h-3.5 w-3.5" :stroke-width="1.75" />
                  <span>Target: {{ formatGoalDate(goalProgress.goal.targetDate) }}</span>
                </span>
                <span
                  :class="
                    goalProgress.simulation.remainingDays <= 0 &&
                    goalProgress.simulation.remainingTarget > 0
                      ? 'font-semibold text-destructive'
                      : ''
                  "
                >
                  {{ formatRemainingDaysLabel(goalProgress.simulation.remainingDays) }}
                </span>
              </div>
            </div>

            <div class="flex flex-wrap items-center gap-2">
              <Button
                type="button"
                variant="outline"
                size="sm"
                :disabled="goalStore.isSubmitting"
                @click="editDialogOpen = true"
              >
                <Pencil class="h-3.5 w-3.5" :stroke-width="1.75" />
                <span>Edit</span>
              </Button>
              <Button
                v-if="goalProgress.goal.status === 'active'"
                type="button"
                variant="outline"
                size="sm"
                :disabled="goalStore.isSubmitting"
                @click="handleStatusChange('paused')"
              >
                <PauseCircle class="h-3.5 w-3.5" :stroke-width="1.75" />
                <span>Jeda</span>
              </Button>
              <Button
                v-else
                type="button"
                variant="outline"
                size="sm"
                :disabled="goalStore.isSubmitting"
                @click="handleStatusChange('active')"
              >
                <PlayCircle class="h-3.5 w-3.5" :stroke-width="1.75" />
                <span>Aktifkan</span>
              </Button>
              <Button
                type="button"
                variant="outline"
                size="sm"
                class="text-destructive hover:bg-destructive-soft hover:text-destructive"
                :disabled="goalStore.isSubmitting"
                @click="deleteDialogOpen = true"
              >
                <Trash2 class="h-3.5 w-3.5" :stroke-width="1.75" />
                <span>Hapus</span>
              </Button>
            </div>
          </div>

          <!-- Main Progress Display -->
          <div class="space-y-2.5">
            <div class="flex flex-wrap items-baseline justify-between gap-2 tabular-nums">
              <div>
                <p class="text-xs font-medium text-muted-foreground">Dana Terkumpul Saat Ini</p>
                <p class="text-3xl font-semibold tracking-tight text-foreground">
                  {{ formatIDR(goalProgress.currentSavedAmount) }}
                </p>
              </div>
              <div class="text-right">
                <p class="text-xs font-medium text-muted-foreground">Target Goal</p>
                <p class="text-lg font-semibold text-foreground">
                  {{ formatIDR(goalProgress.goal.targetAmount) }}
                </p>
              </div>
            </div>

            <Progress
              :model-value="goalProgress.simulation.progressPercent"
              :max="100"
              class="h-2.5"
              :indicator-class="feasibilityMeta?.progressClass ?? 'bg-primary'"
            />

            <div class="flex flex-wrap items-center justify-between gap-2 text-xs tabular-nums">
              <span class="font-semibold text-foreground">
                {{ goalProgress.simulation.progressPercent }}% tercapai
              </span>
              <span class="text-muted-foreground">
                <template v-if="goalProgress.simulation.remainingTarget === 0">
                  Target nominal sudah terpenuhi
                </template>
                <template v-else>
                  Sisa yang perlu dikumpulkan:
                  <span class="font-semibold text-foreground">
                    {{ formatIDR(goalProgress.simulation.remainingTarget) }}
                  </span>
                </template>
              </span>
            </div>
          </div>

          <!-- Applied Daily Strategy Banner -->
          <div
            v-if="hasAppliedStrategy"
            class="flex flex-col gap-2 rounded-xl border border-primary-soft-border bg-primary-soft p-3.5 sm:flex-row sm:items-center sm:justify-between tabular-nums"
          >
            <div class="space-y-0.5">
              <p class="text-xs font-semibold text-primary">
                Target Harian Aktif (Diterapkan ke Goal)
              </p>
              <p class="text-sm text-primary-soft-foreground">
                <span v-if="goalProgress.goal.customDailyExpenseCap !== undefined">
                  Batas pengeluaran maks:
                  <span class="font-semibold">
                    {{ formatIDR(goalProgress.goal.customDailyExpenseCap) }}/hari
                  </span>
                </span>
                <span
                  v-if="
                    goalProgress.goal.customDailyExpenseCap !== undefined &&
                    goalProgress.goal.customDailyIncomeTarget !== undefined
                  "
                >
                  ·
                </span>
                <span v-if="goalProgress.goal.customDailyIncomeTarget !== undefined">
                  Target pemasukan:
                  <span class="font-semibold">
                    {{ formatIDR(goalProgress.goal.customDailyIncomeTarget) }}/hari
                  </span>
                </span>
              </p>
            </div>
            <Button
              type="button"
              variant="ghost"
              size="sm"
              class="self-start text-primary-soft-foreground hover:bg-card/60 sm:self-center"
              :disabled="goalStore.isSubmitting"
              @click="handleClearStrategy"
            >
              <X class="h-3.5 w-3.5" :stroke-width="1.75" />
              <span>Lepas Target</span>
            </Button>
          </div>
        </CardContent>
      </Card>

      <!-- Sources Breakdown: Linked Earmarks + Manual Saved -->
      <Card>
        <CardHeader class="pb-3">
          <div class="flex flex-wrap items-center justify-between gap-2">
            <CardTitle>Sumber Dana Terkumpul</CardTitle>
            <RouterLink
              to="/accounts"
              class="inline-flex min-h-9 items-center gap-1 text-xs font-medium text-primary hover:underline"
            >
              <span>Kelola Dana Disisihkan</span>
              <ExternalLink class="h-3.5 w-3.5" :stroke-width="1.75" />
            </RouterLink>
          </div>
        </CardHeader>
        <CardContent class="space-y-3">
          <div class="grid grid-cols-1 gap-3 sm:grid-cols-2 tabular-nums">
            <div class="rounded-lg border border-earmark-soft-border bg-earmark-soft p-3.5">
              <p class="text-xs font-medium text-earmark">Dana Disisihkan Terkait (Sinkron Otomatis)</p>
              <p class="mt-1 text-lg font-semibold text-earmark">
                {{ formatIDR(goalProgress.linkedEarmarksTotal) }}
              </p>
            </div>
            <div class="rounded-lg border border-border bg-muted/50 p-3.5">
              <p class="text-xs font-medium text-muted-foreground">Dana Manual di Luar Akun</p>
              <p class="mt-1 text-lg font-semibold text-foreground">
                {{ formatIDR(goalProgress.goal.manualSavedAmount) }}
              </p>
            </div>
          </div>

          <div v-if="linkedEarmarkDetails.length > 0" class="space-y-1.5 pt-1">
            <p class="text-xs font-medium text-muted-foreground">Rincian Dana Disisihkan Tertaut</p>
            <div class="divide-y divide-border rounded-lg border border-border bg-card">
              <div
                v-for="item in linkedEarmarkDetails"
                :key="item.id"
                class="flex items-center justify-between gap-3 px-3.5 py-2.5 text-sm"
              >
                <div class="flex min-w-0 items-center gap-2.5">
                  <PiggyBank
                    class="h-4 w-4 shrink-0"
                    :class="item.missing ? 'text-muted-foreground' : 'text-earmark'"
                    :stroke-width="1.75"
                  />
                  <div class="min-w-0">
                    <p
                      class="truncate font-medium"
                      :class="item.missing ? 'text-muted-foreground italic' : 'text-foreground'"
                    >
                      {{ item.name }}
                    </p>
                    <p v-if="item.accountName" class="truncate text-xs text-muted-foreground">
                      {{ item.accountName }}
                    </p>
                  </div>
                </div>
                <span
                  class="shrink-0 font-semibold tabular-nums"
                  :class="item.missing ? 'text-muted-foreground' : 'text-earmark'"
                >
                  {{ formatIDR(item.amount) }}
                </span>
              </div>
            </div>
          </div>
        </CardContent>
      </Card>

      <!-- Smart Cashflow Action Simulator Panel -->
      <ActionSimulatorPanel
        v-if="simulator.simulation.value"
        :goal-progress="goalProgress"
        :baseline="goalStore.effectiveBaseline"
        :simulation="simulator.simulation.value"
        :extra-daily-income="simulator.extraDailyIncome.value"
        :custom-daily-expense-cap="simulator.customDailyExpenseCap.value"
        :extra-income-slider-max="simulator.extraIncomeSliderMax.value"
        :expense-cap-slider-max="simulator.expenseCapSliderMax.value"
        :manual-monthly-income="goalStore.manualMonthlyIncome"
        :manual-monthly-expense="goalStore.manualMonthlyExpense"
        :is-submitting="goalStore.isSubmitting"
        @update:extra-daily-income="simulator.setExtraDailyIncome"
        @update:custom-daily-expense-cap="simulator.setCustomDailyExpenseCap"
        @apply-option-a="simulator.applyIncreaseIncomePreset"
        @apply-option-b="simulator.applyCutExpensePreset"
        @reset-sliders="simulator.resetSliders"
        @apply-strategy="handleApplyStrategy"
        @save-manual-baseline="handleSaveManualBaseline"
        @clear-manual-baseline="handleClearManualBaseline"
      />
    </template>

    <!-- Edit Goal Dialog -->
    <GoalFormDialog
      v-model:open="editDialogOpen"
      :editing-goal="goalProgress?.goal ?? null"
      :earmark-options="earmarkOptions"
      :is-submitting="goalStore.isSubmitting"
      @submit="handleEditSubmit"
    />

    <!-- Delete Confirmation AlertDialog -->
    <AlertDialog
      :open="deleteDialogOpen"
      @update:open="(val) => { deleteDialogOpen = val }"
    >
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>Hapus Financial Goal Ini?</AlertDialogTitle>
          <AlertDialogDescription v-if="goalProgress">
            Goal
            <span class="font-semibold text-foreground">{{ goalProgress.goal.name }}</span>
            akan dihapus permanen. Dana Disisihkan yang tertaut di halaman Akun tetap aman.
          </AlertDialogDescription>
        </AlertDialogHeader>

        <AlertDialogFooter>
          <Button
            type="button"
            variant="outline"
            class="w-full sm:w-auto"
            :disabled="goalStore.isSubmitting"
            @click="deleteDialogOpen = false"
          >
            Batal
          </Button>
          <Button
            type="button"
            variant="destructive"
            class="w-full sm:w-auto"
            :disabled="goalStore.isSubmitting"
            @click="confirmDeleteGoal"
          >
            <Loader2 v-if="goalStore.isSubmitting" class="h-4 w-4 animate-spin" />
            <span>Ya, Hapus Goal</span>
          </Button>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  </div>
</template>
