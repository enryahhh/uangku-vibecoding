<script setup lang="ts">
import { computed, onMounted, ref, watch } from 'vue'
import { useRouter } from 'vue-router'
import { AlertTriangle, Loader2, Plus, Target } from 'lucide-vue-next'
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
import { Button } from '@/shared/components/ui/button'
import { Card, CardContent } from '@/shared/components/ui/card'
import { Skeleton } from '@/shared/components/ui/skeleton'
import { Tabs, TabsList, TabsTrigger } from '@/shared/components/ui/tabs'
import { useToast } from '@/shared/composables/useToast'
import { formatIDR } from '@/shared/utils/currency'
import { useGoalStore } from '../application/useGoalStore'
import type { FinancialGoal, GoalStatus, GoalWithProgress } from '../domain/goal.types'
import GoalCard from './GoalCard.vue'
import GoalFormDialog, {
  type EarmarkLinkOption,
  type GoalFormSubmitPayload,
} from './GoalFormDialog.vue'

type GoalFilterTab = 'active' | 'completed' | 'paused' | 'all'

const router = useRouter()
const authStore = useAuthStore()
const accountStore = useAccountStore()
const goalStore = useGoalStore()
const toast = useToast()

const activeTab = ref<GoalFilterTab>('active')
const formOpen = ref(false)
const editingGoal = ref<FinancialGoal | null>(null)
const deletingItem = ref<GoalWithProgress | null>(null)

const earmarkOptions = computed<EarmarkLinkOption[]>(() =>
  accountStore.earmarks.map((earmark) => ({
    id: earmark.id,
    name: earmark.name,
    accountName: accountStore.getAccountById(earmark.accountId)?.name ?? 'Akun',
    amount: earmark.amount,
  })),
)

const filteredGoals = computed<GoalWithProgress[]>(() => {
  if (activeTab.value === 'active') {
    return goalStore.activeGoalsWithProgress
  }
  if (activeTab.value === 'completed') {
    return goalStore.completedGoalsWithProgress
  }
  if (activeTab.value === 'paused') {
    return goalStore.pausedGoalsWithProgress
  }
  return goalStore.allGoalsWithProgress
})

const totalActiveSaved = computed(() =>
  goalStore.activeGoalsWithProgress.reduce((sum, item) => sum + item.currentSavedAmount, 0),
)

const totalActiveTarget = computed(() =>
  goalStore.activeGoalsWithProgress.reduce((sum, item) => sum + item.goal.targetAmount, 0),
)

function openCreateDialog(): void {
  editingGoal.value = null
  formOpen.value = true
}

function openEditDialog(item: GoalWithProgress): void {
  editingGoal.value = item.goal
  formOpen.value = true
}

function openGoalDetail(goalId: string): void {
  router.push({ name: 'goal-detail', params: { id: goalId } })
}

async function handleSubmitGoal(payload: GoalFormSubmitPayload): Promise<void> {
  const editing = editingGoal.value
  try {
    if (editing) {
      await goalStore.updateGoal(editing.id, payload)
      formOpen.value = false
      editingGoal.value = null
      toast.success(`Goal "${payload.name}" berhasil diperbarui.`)
      return
    }

    const created = await goalStore.createGoal(payload)
    formOpen.value = false
    toast.success(`Goal "${created.name}" berhasil dibuat.`)
    await router.push({ name: 'goal-detail', params: { id: created.id } })
  } catch (err) {
    toast.error(isAppError(err) ? err.userMessage : 'Gagal menyimpan financial goal.')
  }
}

async function handleUpdateStatus(payload: {
  goalId: string
  status: GoalStatus
}): Promise<void> {
  try {
    await goalStore.updateGoalStatus(payload.goalId, payload.status)
    const labelMap: Record<GoalStatus, string> = {
      active: 'diaktifkan kembali',
      completed: 'ditandai selesai',
      paused: 'dijeda',
    }
    toast.success(`Status goal berhasil ${labelMap[payload.status]}.`)
  } catch (err) {
    toast.error(isAppError(err) ? err.userMessage : 'Gagal memperbarui status goal.')
  }
}

async function confirmDeleteGoal(): Promise<void> {
  const target = deletingItem.value
  if (!target) return
  try {
    await goalStore.deleteGoal(target.goal.id)
    deletingItem.value = null
    toast.success(`Goal "${target.goal.name}" berhasil dihapus.`)
  } catch (err) {
    toast.error(isAppError(err) ? err.userMessage : 'Gagal menghapus financial goal.')
  }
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
    <!-- Page Header -->
    <div class="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
      <div>
        <h1 class="text-2xl font-semibold tracking-tight text-foreground">
          Smart Financial Goals
        </h1>
        <p class="mt-0.5 text-sm text-muted-foreground">
          Ubah target keuanganmu menjadi rencana aksi harian yang terukur berbasis arus kas aktual.
        </p>
      </div>

      <Button
        type="button"
        class="w-full sm:w-auto"
        :disabled="goalStore.isSubmitting"
        @click="openCreateDialog"
      >
        <Plus class="h-4 w-4" :stroke-width="1.75" />
        <span>Buat Goal</span>
      </Button>
    </div>

    <!-- Subscription Error Banner -->
    <Alert v-if="goalStore.error && !goalStore.isSubscribed" variant="destructive">
      <AlertTriangle class="mt-0.5 h-4 w-4 shrink-0" :stroke-width="1.75" />
      <div class="flex flex-1 flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <AlertTitle>Gagal menyinkronkan data goals</AlertTitle>
          <AlertDescription>{{ goalStore.error.userMessage }}</AlertDescription>
        </div>
        <Button
          type="button"
          variant="outline"
          size="sm"
          class="w-full sm:w-auto"
          @click="goalStore.subscribe()"
        >
          Coba Lagi
        </Button>
      </div>
    </Alert>

    <!-- Loading Skeletons -->
    <div
      v-if="goalStore.isLoading && goalStore.goals.length === 0"
      class="space-y-4"
      aria-busy="true"
      aria-label="Memuat daftar financial goals"
    >
      <div class="grid grid-cols-1 gap-3 sm:grid-cols-3">
        <Skeleton v-for="idx in 3" :key="idx" class="h-24 rounded-xl" />
      </div>
      <div class="grid grid-cols-1 gap-4 md:grid-cols-2">
        <Card v-for="idx in 2" :key="idx">
          <CardContent class="space-y-4 p-5">
            <Skeleton class="h-5 w-44" />
            <Skeleton class="h-7 w-36" />
            <Skeleton class="h-2 w-full rounded-full" />
            <Skeleton class="h-10 w-full rounded-lg" />
          </CardContent>
        </Card>
      </div>
    </div>

    <template v-else>
      <!-- Summary Strip for Active Goals -->
      <div
        v-if="goalStore.goals.length > 0"
        class="grid grid-cols-1 gap-3 sm:grid-cols-3"
      >
        <Card>
          <CardContent class="p-4 tabular-nums">
            <p class="text-xs font-medium text-muted-foreground">Total Kebutuhan Harian (Aktif)</p>
            <p class="mt-1 text-xl font-semibold text-primary">
              {{ formatIDR(goalStore.totalActiveRequiredDailySaving) }}/hari
            </p>
            <p class="mt-0.5 text-xs text-muted-foreground">
              Gabungan {{ goalStore.activeGoalsWithProgress.length }} goal aktif
            </p>
          </CardContent>
        </Card>

        <Card>
          <CardContent class="p-4 tabular-nums">
            <p class="text-xs font-medium text-muted-foreground">Total Dana Terkumpul (Aktif)</p>
            <p class="mt-1 text-xl font-semibold text-foreground">
              {{ formatIDR(totalActiveSaved) }}
            </p>
            <p class="mt-0.5 text-xs text-muted-foreground">
              dari total target {{ formatIDR(totalActiveTarget) }}
            </p>
          </CardContent>
        </Card>

        <Card>
          <CardContent class="p-4 tabular-nums">
            <p class="text-xs font-medium text-muted-foreground">Kemampuan Nabung / Hari</p>
            <p
              class="mt-1 text-xl font-semibold"
              :class="
                goalStore.effectiveBaseline.avgDailyNet >= 0 ? 'text-primary' : 'text-destructive'
              "
            >
              {{ goalStore.effectiveBaseline.avgDailyNet >= 0 ? '+' : ''
              }}{{ formatIDR(goalStore.effectiveBaseline.avgDailyNet) }}/hari
            </p>
            <p class="mt-0.5 text-xs text-muted-foreground">
              {{
                goalStore.effectiveBaseline.source === 'manual'
                  ? 'Estimasi manual aktif'
                  : goalStore.effectiveBaseline.hasSufficientHistory
                    ? `Rata-rata ${goalStore.effectiveBaseline.sampleDays} hari terakhir`
                    : 'Histori < 14 hari (bisa diatur di Simulator)'
              }}
            </p>
          </CardContent>
        </Card>
      </div>

      <!-- Filter Tabs -->
      <Tabs
        v-if="goalStore.goals.length > 0"
        :model-value="activeTab"
        @update:model-value="activeTab = $event as GoalFilterTab"
      >
        <TabsList class="grid w-full grid-cols-4 sm:inline-flex sm:w-auto">
          <TabsTrigger value="active" class="tabular-nums">
            Aktif ({{ goalStore.activeGoalsWithProgress.length }})
          </TabsTrigger>
          <TabsTrigger value="completed" class="tabular-nums">
            Selesai ({{ goalStore.completedGoalsWithProgress.length }})
          </TabsTrigger>
          <TabsTrigger value="paused" class="tabular-nums">
            Dijeda ({{ goalStore.pausedGoalsWithProgress.length }})
          </TabsTrigger>
          <TabsTrigger value="all" class="tabular-nums">
            Semua ({{ goalStore.allGoalsWithProgress.length }})
          </TabsTrigger>
        </TabsList>
      </Tabs>

      <!-- Global Empty State (no goals at all) -->
      <Card v-if="goalStore.goals.length === 0" class="border-dashed">
        <CardContent class="flex flex-col items-center justify-center px-6 py-12 text-center">
          <div
            class="flex h-12 w-12 items-center justify-center rounded-xl border border-primary-soft-border bg-primary-soft text-primary"
          >
            <Target class="h-6 w-6" :stroke-width="1.75" />
          </div>
          <h2 class="mt-4 text-base font-semibold text-foreground">
            Belum ada Financial Goal
          </h2>
          <p class="mt-1 max-w-md text-sm text-muted-foreground">
            Buat target keuangan pertamamu — misalnya Dana Menikah, Dana Darurat, atau Target 10 Juta — lalu simulasikan strategi harian berbasis cashflow aktualmu.
          </p>
          <Button type="button" class="mt-5" @click="openCreateDialog">
            <Plus class="h-4 w-4" :stroke-width="1.75" />
            <span>Buat Goal Pertama</span>
          </Button>
        </CardContent>
      </Card>

      <!-- Filtered Tab Empty State -->
      <Card v-else-if="filteredGoals.length === 0" class="border-dashed">
        <CardContent class="flex flex-col items-center justify-center px-6 py-10 text-center">
          <p class="text-sm font-medium text-foreground">
            Tidak ada goal pada kategori ini.
          </p>
          <p class="mt-1 text-xs text-muted-foreground">
            Pilih tab lain atau buat target keuangan baru untuk mulai merancang rencana aksimu.
          </p>
        </CardContent>
      </Card>

      <!-- Goals Grid -->
      <section
        v-else
        aria-label="Daftar Financial Goals"
        class="grid grid-cols-1 gap-4 md:grid-cols-2"
      >
        <GoalCard
          v-for="item in filteredGoals"
          :key="item.goal.id"
          :item="item"
          :is-submitting="goalStore.isSubmitting"
          @open="openGoalDetail"
          @edit="openEditDialog"
          @update-status="handleUpdateStatus"
          @delete="deletingItem = $event"
        />
      </section>
    </template>

    <!-- Create / Edit Goal Form Dialog -->
    <GoalFormDialog
      v-model:open="formOpen"
      :editing-goal="editingGoal"
      :earmark-options="earmarkOptions"
      :is-submitting="goalStore.isSubmitting"
      @submit="handleSubmitGoal"
    />

    <!-- Delete Confirmation AlertDialog -->
    <AlertDialog
      :open="deletingItem !== null"
      @update:open="(val) => { if (!val) deletingItem = null }"
    >
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>Hapus Financial Goal Ini?</AlertDialogTitle>
          <AlertDialogDescription v-if="deletingItem">
            Goal
            <span class="font-semibold text-foreground">{{ deletingItem.goal.name }}</span>
            akan dihapus permanen. Dana Disisihkan yang tertaut di halaman Akun tetap aman dan tidak akan terhapus.
          </AlertDialogDescription>
        </AlertDialogHeader>

        <AlertDialogFooter>
          <Button
            type="button"
            variant="outline"
            class="w-full sm:w-auto"
            :disabled="goalStore.isSubmitting"
            @click="deletingItem = null"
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
