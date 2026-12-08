<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import {
  AlertTriangle,
  ArrowDownRight,
  ArrowUpRight,
  CalendarCheck2,
  CheckCircle2,
  Info,
  Loader2,
  Minus,
  Plus,
  RotateCcw,
  SlidersHorizontal,
  Sparkles,
} from 'lucide-vue-next'
import { Alert, AlertDescription, AlertTitle } from '@/shared/components/ui/alert'
import { Badge } from '@/shared/components/ui/badge'
import { Button } from '@/shared/components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/shared/components/ui/card'
import { Input } from '@/shared/components/ui/input'
import { Label } from '@/shared/components/ui/label'
import { Separator } from '@/shared/components/ui/separator'
import { Slider } from '@/shared/components/ui/slider'
import { formatIDR, formatIDRDigits, parseIDRInput } from '@/shared/utils/currency'
import type { EffectiveCashflowBaseline } from '../application/useGoalStore'
import {
  EXPENSE_CAP_SLIDER_STEP,
  EXTRA_INCOME_SLIDER_STEP,
} from '../application/useGoalSimulator'
import type { GoalSimulationResult, GoalWithProgress } from '../domain/goal.types'
import { formatGoalDate } from './goalStatusMeta'

const props = defineProps<{
  goalProgress: GoalWithProgress
  baseline: EffectiveCashflowBaseline
  simulation: GoalSimulationResult
  extraDailyIncome: number
  customDailyExpenseCap: number
  extraIncomeSliderMax: number
  expenseCapSliderMax: number
  manualMonthlyIncome: number | null
  manualMonthlyExpense: number | null
  isSubmitting?: boolean
}>()

const emit = defineEmits<{
  'update:extraDailyIncome': [value: number]
  'update:customDailyExpenseCap': [value: number]
  applyOptionA: []
  applyOptionB: []
  resetSliders: []
  applyStrategy: []
  saveManualBaseline: [payload: { monthlyIncome: number; monthlyExpense: number }]
  clearManualBaseline: []
}>()

const showManualBaselineEditor = ref(false)
const monthlyIncomeInput = ref('')
const monthlyExpenseInput = ref('')

const needsManualPrompt = computed(
  () => !props.baseline.hasSufficientHistory && props.baseline.source === 'history',
)

watch(
  () => [props.manualMonthlyIncome, props.manualMonthlyExpense, props.baseline.source] as const,
  ([inc, exp]) => {
    if (inc !== null) {
      monthlyIncomeInput.value = formatIDRDigits(inc)
    }
    if (exp !== null) {
      monthlyExpenseInput.value = formatIDRDigits(exp)
    }
  },
  { immediate: true },
)

function openManualEditor(): void {
  if (!monthlyIncomeInput.value && props.baseline.avgDailyIncome > 0) {
    monthlyIncomeInput.value = formatIDRDigits(props.baseline.avgDailyIncome * 30)
  }
  if (!monthlyExpenseInput.value && props.baseline.avgDailyExpense > 0) {
    monthlyExpenseInput.value = formatIDRDigits(props.baseline.avgDailyExpense * 30)
  }
  showManualBaselineEditor.value = true
}

function handleSaveManualBaseline(): void {
  const income = parseIDRInput(monthlyIncomeInput.value)
  const expense = parseIDRInput(monthlyExpenseInput.value)
  emit('saveManualBaseline', { monthlyIncome: income, monthlyExpense: expense })
  showManualBaselineEditor.value = false
}

function handleExtraIncomeSliderChange(values: number[] | undefined): void {
  emit('update:extraDailyIncome', values?.[0] ?? 0)
}

function handleExpenseCapSliderChange(values: number[] | undefined): void {
  emit('update:customDailyExpenseCap', values?.[0] ?? 0)
}

function nudgeExtraIncome(delta: number): void {
  emit('update:extraDailyIncome', Math.max(0, props.extraDailyIncome + delta))
}

function nudgeExpenseCap(delta: number): void {
  emit('update:customDailyExpenseCap', Math.max(0, props.customDailyExpenseCap + delta))
}

const combo = computed(() => props.simulation.strategies.simulatedCombination)

const isCurrentSliderAlreadyApplied = computed(() => {
  const goal = props.goalProgress.goal
  if (
    goal.customDailyExpenseCap === undefined ||
    goal.customDailyIncomeTarget === undefined
  ) {
    return false
  }
  return (
    goal.customDailyExpenseCap === combo.value.projectedDailyExpense &&
    goal.customDailyIncomeTarget === combo.value.projectedDailyIncome
  )
})

const deltaSummaryText = computed(() => {
  const delta = combo.value.daysDeltaFromTarget
  if (delta === null) return ''
  if (delta < 0) {
    return `lebih cepat ${Math.abs(delta)} hari dari target`
  }
  if (delta === 0) {
    return 'tepat sesuai tanggal target'
  }
  return `terlambat ${delta} hari dari target`
})
</script>

<template>
  <div class="space-y-4 md:space-y-5">
    <!-- Edge Case E3: Insufficient 30-day Cashflow History Banner / Manual Baseline Estimator -->
    <Alert
      v-if="needsManualPrompt || showManualBaselineEditor"
      variant="warning"
      class="flex-col gap-3"
    >
      <div class="flex items-start gap-2.5">
        <Info class="mt-0.5 h-4 w-4 shrink-0" :stroke-width="1.75" />
        <div class="space-y-1">
          <AlertTitle>
            {{
              needsManualPrompt
                ? 'Data cashflow 30 hari masih minim'
                : 'Ubah Estimasi Arus Kas Bulanan'
            }}
          </AlertTitle>
          <AlertDescription>
            {{
              needsManualPrompt
                ? 'Data cashflow 30 hari masih minim — masukkan estimasi pemasukan & pengeluaran bulananmu untuk simulasi akurat sejak hari pertama.'
                : 'Masukkan estimasi pemasukan dan pengeluaran bulananmu (otomatis dikonversi ke rata-rata harian / 30 hari).'
            }}
          </AlertDescription>
        </div>
      </div>

      <form
        class="grid w-full grid-cols-1 gap-3 pt-1 sm:grid-cols-2 lg:grid-cols-[1fr_1fr_auto] lg:items-end"
        @submit.prevent="handleSaveManualBaseline"
      >
        <div class="space-y-1">
          <Label for="sim-manual-income" class="text-xs text-foreground">
            Estimasi Pemasukan / Bulan
          </Label>
          <div class="relative">
            <span
              class="pointer-events-none absolute inset-y-0 left-3 flex items-center text-sm font-medium text-muted-foreground"
            >
              Rp
            </span>
            <Input
              id="sim-manual-income"
              :model-value="monthlyIncomeInput"
              type="text"
              inputmode="numeric"
              pattern="[0-9]*"
              placeholder="Contoh: 6.000.000"
              class="bg-card pl-9 tabular-nums"
              @update:model-value="monthlyIncomeInput = formatIDRDigits(parseIDRInput($event))"
            />
          </div>
        </div>

        <div class="space-y-1">
          <Label for="sim-manual-expense" class="text-xs text-foreground">
            Estimasi Pengeluaran / Bulan
          </Label>
          <div class="relative">
            <span
              class="pointer-events-none absolute inset-y-0 left-3 flex items-center text-sm font-medium text-muted-foreground"
            >
              Rp
            </span>
            <Input
              id="sim-manual-expense"
              :model-value="monthlyExpenseInput"
              type="text"
              inputmode="numeric"
              pattern="[0-9]*"
              placeholder="Contoh: 4.000.000"
              class="bg-card pl-9 tabular-nums"
              @update:model-value="monthlyExpenseInput = formatIDRDigits(parseIDRInput($event))"
            />
          </div>
        </div>

        <div class="flex flex-wrap gap-2 sm:col-span-2 lg:col-span-1">
          <Button type="submit" class="flex-1 sm:flex-none">
            Gunakan Estimasi
          </Button>
          <Button
            v-if="showManualBaselineEditor && !needsManualPrompt"
            type="button"
            variant="outline"
            @click="showManualBaselineEditor = false"
          >
            Batal
          </Button>
        </div>
      </form>
    </Alert>

    <!-- Baseline Info Bar -->
    <div
      class="flex flex-col gap-2 rounded-xl border border-border bg-card px-4 py-3 sm:flex-row sm:items-center sm:justify-between"
    >
      <div class="space-y-0.5 text-xs">
        <p class="font-medium text-foreground">
          Sumber Baseline Cashflow:
          <span class="text-primary">
            {{
              baseline.source === 'manual'
                ? 'Estimasi Bulanan Manual'
                : `Rata-rata Transaksi Aktual (${baseline.sampleDays} hari)`
            }}
          </span>
        </p>
        <p class="text-muted-foreground tabular-nums">
          Pemasukan {{ formatIDR(baseline.avgDailyIncome) }}/hari · Pengeluaran
          {{ formatIDR(baseline.avgDailyExpense) }}/hari · Net
          <span
            class="font-semibold"
            :class="baseline.avgDailyNet >= 0 ? 'text-primary' : 'text-destructive'"
          >
            {{ baseline.avgDailyNet >= 0 ? '+' : '' }}{{ formatIDR(baseline.avgDailyNet) }}/hari
          </span>
        </p>
      </div>

      <div class="flex flex-wrap items-center gap-2">
        <Button
          v-if="!showManualBaselineEditor"
          type="button"
          variant="outline"
          size="sm"
          @click="openManualEditor"
        >
          {{ baseline.source === 'manual' ? 'Ubah Estimasi' : 'Pakai Estimasi Manual' }}
        </Button>
        <Button
          v-if="baseline.source === 'manual'"
          type="button"
          variant="ghost"
          size="sm"
          @click="emit('clearManualBaseline')"
        >
          Gunakan Data 30 Hari
        </Button>
      </div>
    </div>

    <!-- Section 1: Ringkasan Kebutuhan Tabungan -->
    <Card>
      <CardHeader class="pb-3">
        <CardTitle>Ringkasan Kebutuhan Tabungan</CardTitle>
        <CardDescription>
          Perbandingan kebutuhan menabung untuk mencapai target tepat waktu melawan kemampuan menabung harianmu saat ini.
        </CardDescription>
      </CardHeader>
      <CardContent class="space-y-4">
        <!-- 3 Metrik Berdampingan: Per Hari · Per Minggu · Per Bulan -->
        <div class="grid grid-cols-1 gap-3 sm:grid-cols-3">
          <div class="rounded-lg border border-primary-soft-border bg-primary-soft p-3.5 tabular-nums">
            <p class="text-xs font-medium text-primary-soft-foreground">Target Per Hari</p>
            <p class="mt-1 text-xl font-semibold text-primary">
              {{ formatIDR(simulation.requiredDailySaving) }}
            </p>
            <p class="mt-0.5 text-xs text-primary-soft-foreground/80">
              Dibulatkan ke atas agar pasti tercapai
            </p>
          </div>

          <div class="rounded-lg border border-border bg-muted/50 p-3.5 tabular-nums">
            <p class="text-xs font-medium text-muted-foreground">Target Per Minggu</p>
            <p class="mt-1 text-xl font-semibold text-foreground">
              {{ formatIDR(simulation.requiredWeeklySaving) }}
            </p>
            <p class="mt-0.5 text-xs text-muted-foreground">Setara 7 hari menabung</p>
          </div>

          <div class="rounded-lg border border-border bg-muted/50 p-3.5 tabular-nums">
            <p class="text-xs font-medium text-muted-foreground">Target Per Bulan</p>
            <p class="mt-1 text-xl font-semibold text-foreground">
              {{ formatIDR(simulation.requiredMonthlySaving) }}
            </p>
            <p class="mt-0.5 text-xs text-muted-foreground">Setara 30 hari menabung</p>
          </div>
        </div>

        <!-- Comparison Strip: Kemampuan Nabung Saat Ini vs Gap Harian -->
        <div class="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <div class="flex items-center justify-between gap-2 rounded-lg border border-border bg-card px-3.5 py-3 tabular-nums">
            <div>
              <p class="text-xs text-muted-foreground">Kemampuan Nabung Saat Ini / Hari</p>
              <p
                class="mt-0.5 text-base font-semibold"
                :class="simulation.currentDailyNet >= 0 ? 'text-primary' : 'text-destructive'"
              >
                {{ simulation.currentDailyNet >= 0 ? '+' : '' }}{{ formatIDR(simulation.currentDailyNet) }}
              </p>
            </div>
            <Badge
              :variant="simulation.currentDailyNet >= 0 ? 'primarySoft' : 'destructive'"
            >
              {{ simulation.currentDailyNet >= 0 ? 'Surplus' : 'Defisit' }}
            </Badge>
          </div>

          <div class="flex items-center justify-between gap-2 rounded-lg border border-border bg-card px-3.5 py-3 tabular-nums">
            <div>
              <p class="text-xs text-muted-foreground">Selisih (Gap) Harian</p>
              <p
                class="mt-0.5 text-base font-semibold"
                :class="simulation.dailyGap === 0 ? 'text-primary' : 'text-warning'"
              >
                {{ formatIDR(simulation.dailyGap) }}/hari
              </p>
            </div>
            <Badge :variant="simulation.dailyGap === 0 ? 'primarySoft' : 'warning'">
              {{ simulation.dailyGap === 0 ? 'Sudah Cukup' : 'Perlu Ditutup' }}
            </Badge>
          </div>
        </div>
      </CardContent>
    </Card>

    <!-- Section 2: 2 Kartu Rekomendasi Otomatis (Opsi A & Opsi B) -->
    <div v-if="simulation.remainingTarget > 0" class="grid grid-cols-1 gap-4 md:grid-cols-2">
      <!-- Opsi A: Tambah Pemasukan -->
      <Card>
        <CardContent class="flex h-full flex-col justify-between gap-4 p-5">
          <div class="space-y-3">
            <div class="flex items-start justify-between gap-2">
              <div class="flex items-center gap-2.5">
                <div
                  class="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-primary-soft-border bg-primary-soft text-primary"
                >
                  <ArrowUpRight class="h-4 w-4" :stroke-width="1.75" />
                </div>
                <div>
                  <p class="text-xs font-medium text-muted-foreground">Opsi A</p>
                  <h3 class="text-base font-semibold text-foreground">Tambah Pemasukan</h3>
                </div>
              </div>
              <Badge variant="primarySoft">Fokus Income</Badge>
            </div>

            <div class="rounded-lg border border-border bg-muted/40 p-3.5 tabular-nums">
              <p class="text-xs text-muted-foreground">Tambahan pemasukan yang dibutuhkan</p>
              <p class="mt-1 text-xl font-semibold text-primary">
                +{{ formatIDR(simulation.strategies.increaseIncomeOnly.extraDailyIncomeNeeded) }}/hari
              </p>
              <p class="mt-1 text-xs text-muted-foreground">
                Target total pemasukan harian:
                <span class="font-semibold text-foreground">
                  {{ formatIDR(simulation.strategies.increaseIncomeOnly.newDailyIncomeTarget) }}/hari
                </span>
              </p>
            </div>

            <p class="text-xs text-muted-foreground">
              Menjaga pola pengeluaran saat ini ({{ formatIDR(baseline.avgDailyExpense) }}/hari) dan menutup seluruh selisih dari tambahan penghasilan.
            </p>
          </div>

          <Button
            type="button"
            variant="outline"
            class="w-full"
            @click="emit('applyOptionA')"
          >
            Muat ke Simulator
          </Button>
        </CardContent>
      </Card>

      <!-- Opsi B: Tekan Pengeluaran -->
      <Card>
        <CardContent class="flex h-full flex-col justify-between gap-4 p-5">
          <div class="space-y-3">
            <div class="flex items-start justify-between gap-2">
              <div class="flex items-center gap-2.5">
                <div
                  class="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border"
                  :class="
                    simulation.strategies.cutExpenseOnly.feasible
                      ? 'border-earmark-soft-border bg-earmark-soft text-earmark'
                      : 'border-warning-soft-border bg-warning-soft text-warning'
                  "
                >
                  <ArrowDownRight class="h-4 w-4" :stroke-width="1.75" />
                </div>
                <div>
                  <p class="text-xs font-medium text-muted-foreground">Opsi B</p>
                  <h3 class="text-base font-semibold text-foreground">Tekan Pengeluaran</h3>
                </div>
              </div>
              <Badge
                :variant="
                  simulation.strategies.cutExpenseOnly.feasible ? 'earmark' : 'warning'
                "
              >
                {{
                  simulation.strategies.cutExpenseOnly.feasible
                    ? 'Realistis'
                    : 'Perlu Kombinasi'
                }}
              </Badge>
            </div>

            <div
              v-if="simulation.strategies.cutExpenseOnly.feasible"
              class="rounded-lg border border-border bg-muted/40 p-3.5 tabular-nums"
            >
              <p class="text-xs text-muted-foreground">Batas pengeluaran maksimal baru</p>
              <p class="mt-1 text-xl font-semibold text-foreground">
                {{ formatIDR(simulation.strategies.cutExpenseOnly.maxDailyExpenseAllowed) }}/hari
              </p>
              <p class="mt-1 text-xs text-muted-foreground">
                Penghematan yang diperlukan:
                <span class="font-semibold text-foreground">
                  -{{ formatIDR(simulation.strategies.cutExpenseOnly.dailyCutNeeded) }}/hari
                </span>
              </p>
            </div>

            <div
              v-else
              class="rounded-lg border border-warning-soft-border bg-warning-soft p-3.5 text-xs text-warning space-y-1.5 tabular-nums"
            >
              <div class="flex items-center gap-1.5 font-semibold">
                <AlertTriangle class="h-4 w-4 shrink-0" :stroke-width="1.75" />
                <span>Menekan pengeluaran saja belum cukup</span>
              </div>
              <p class="text-foreground/85 leading-relaxed">
                Selisih harian sebesar
                <span class="font-semibold">{{ formatIDR(simulation.dailyGap) }}</span>
                melebihi rata-rata pengeluaran harianmu ({{ formatIDR(baseline.avgDailyExpense) }}). Gunakan
                <span class="font-semibold">Opsi C: Strategi Kombinasi</span> di bawah untuk menggabungkan tambahan pemasukan dan penghematan.
              </p>
            </div>

            <p v-if="simulation.strategies.cutExpenseOnly.feasible" class="text-xs text-muted-foreground">
              Menjaga pemasukan tetap di {{ formatIDR(baseline.avgDailyIncome) }}/hari dengan membatasi pengeluaran harian.
            </p>
          </div>

          <Button
            type="button"
            variant="outline"
            class="w-full"
            :disabled="!simulation.strategies.cutExpenseOnly.feasible"
            @click="emit('applyOptionB')"
          >
            {{
              simulation.strategies.cutExpenseOnly.feasible
                ? 'Muat ke Simulator'
                : 'Gunakan Opsi C di Bawah'
            }}
          </Button>
        </CardContent>
      </Card>
    </div>

    <!-- Section 3: Panel Interaktif Opsi C (What-If Simulator) -->
    <Card v-if="simulation.remainingTarget > 0">
      <CardHeader class="pb-3">
        <div class="flex flex-wrap items-start justify-between gap-2">
          <div class="space-y-1">
            <div class="flex items-center gap-2">
              <SlidersHorizontal class="h-4 w-4 text-primary" :stroke-width="1.75" />
              <CardTitle>Opsi C: Rancang Strategi Kombinasi (What-If)</CardTitle>
            </div>
            <CardDescription>
              Geser slider di bawah untuk mencari kombinasi tambahan pemasukan dan batas pengeluaran harian yang paling realistis bagimu.
            </CardDescription>
          </div>

          <Button
            type="button"
            variant="ghost"
            size="sm"
            @click="emit('resetSliders')"
          >
            <RotateCcw class="h-3.5 w-3.5" :stroke-width="1.75" />
            <span>Reset</span>
          </Button>
        </div>
      </CardHeader>

      <CardContent class="space-y-5">
        <!-- Slider 1: Tambahan Pemasukan / Hari -->
        <div class="space-y-2">
          <div class="flex flex-wrap items-center justify-between gap-2">
            <div>
              <Label class="text-sm font-medium text-foreground">
                Tambahan Pemasukan / Hari
              </Label>
              <p class="text-xs text-muted-foreground tabular-nums">
                Total pemasukan harian:
                <span class="font-medium text-foreground">
                  {{ formatIDR(combo.projectedDailyIncome) }}/hari
                </span>
              </p>
            </div>
            <div class="flex items-center gap-1.5">
              <button
                type="button"
                aria-label="Kurangi tambahan pemasukan Rp10.000"
                class="inline-flex min-h-11 min-w-11 items-center justify-center rounded-lg border border-border bg-muted text-foreground transition-colors hover:bg-border/60 cursor-pointer"
                @click="nudgeExtraIncome(-EXTRA_INCOME_SLIDER_STEP)"
              >
                <Minus class="h-4 w-4" :stroke-width="1.75" />
              </button>
              <span
                class="min-w-28 rounded-lg border border-primary-soft-border bg-primary-soft px-3 py-2 text-center text-sm font-semibold text-primary tabular-nums"
              >
                +{{ formatIDR(extraDailyIncome) }}
              </span>
              <button
                type="button"
                aria-label="Tambah pemasukan Rp10.000"
                class="inline-flex min-h-11 min-w-11 items-center justify-center rounded-lg border border-border bg-muted text-foreground transition-colors hover:bg-border/60 cursor-pointer"
                @click="nudgeExtraIncome(EXTRA_INCOME_SLIDER_STEP)"
              >
                <Plus class="h-4 w-4" :stroke-width="1.75" />
              </button>
            </div>
          </div>

          <Slider
            :model-value="[extraDailyIncome]"
            :min="0"
            :max="extraIncomeSliderMax"
            :step="EXTRA_INCOME_SLIDER_STEP"
            aria-label="Tambahan Pemasukan per Hari"
            @update:model-value="handleExtraIncomeSliderChange"
          />

          <div class="flex items-center justify-between text-xs text-muted-foreground tabular-nums">
            <span>Rp0</span>
            <span>{{ formatIDR(extraIncomeSliderMax) }}/hari</span>
          </div>
        </div>

        <Separator />

        <!-- Slider 2: Batas Pengeluaran Maksimal / Hari -->
        <div class="space-y-2">
          <div class="flex flex-wrap items-center justify-between gap-2">
            <div>
              <Label class="text-sm font-medium text-foreground">
                Batas Pengeluaran Maksimal / Hari
              </Label>
              <p class="text-xs text-muted-foreground tabular-nums">
                Baseline saat ini: {{ formatIDR(baseline.avgDailyExpense) }}/hari
              </p>
            </div>
            <div class="flex items-center gap-1.5">
              <button
                type="button"
                aria-label="Kurangi batas pengeluaran Rp5.000"
                class="inline-flex min-h-11 min-w-11 items-center justify-center rounded-lg border border-border bg-muted text-foreground transition-colors hover:bg-border/60 cursor-pointer"
                @click="nudgeExpenseCap(-EXPENSE_CAP_SLIDER_STEP)"
              >
                <Minus class="h-4 w-4" :stroke-width="1.75" />
              </button>
              <span
                class="min-w-28 rounded-lg border border-border bg-muted px-3 py-2 text-center text-sm font-semibold text-foreground tabular-nums"
              >
                {{ formatIDR(customDailyExpenseCap) }}
              </span>
              <button
                type="button"
                aria-label="Tambah batas pengeluaran Rp5.000"
                class="inline-flex min-h-11 min-w-11 items-center justify-center rounded-lg border border-border bg-muted text-foreground transition-colors hover:bg-border/60 cursor-pointer"
                @click="nudgeExpenseCap(EXPENSE_CAP_SLIDER_STEP)"
              >
                <Plus class="h-4 w-4" :stroke-width="1.75" />
              </button>
            </div>
          </div>

          <Slider
            :model-value="[customDailyExpenseCap]"
            :min="0"
            :max="expenseCapSliderMax"
            :step="EXPENSE_CAP_SLIDER_STEP"
            aria-label="Batas Pengeluaran Maksimal per Hari"
            @update:model-value="handleExpenseCapSliderChange"
          />

          <div class="flex items-center justify-between text-xs text-muted-foreground tabular-nums">
            <span>Rp0</span>
            <span>{{ formatIDR(expenseCapSliderMax) }}/hari</span>
          </div>
        </div>

        <!-- Live Result Projection Banner (Flat Semantic Background per DESIGN_SYSTEM.md 6.5) -->
        <div
          class="rounded-xl border p-4 tabular-nums transition-colors"
          :class="
            combo.isTargetMetOnTime
              ? 'border-primary-soft-border bg-primary-soft text-primary-soft-foreground'
              : 'border-warning-soft-border bg-warning-soft text-warning'
          "
        >
          <div class="flex items-start gap-3">
            <CalendarCheck2
              v-if="combo.isTargetMetOnTime"
              class="mt-0.5 h-5 w-5 shrink-0 text-primary"
              :stroke-width="1.75"
            />
            <AlertTriangle
              v-else
              class="mt-0.5 h-5 w-5 shrink-0 text-warning"
              :stroke-width="1.75"
            />
            <div class="space-y-1 text-sm leading-relaxed">
              <template v-if="combo.projectedDailyNet > 0 && combo.estimatedCompletionDate">
                <p>
                  Dengan strategi ini, tabunganmu menjadi
                  <span class="font-semibold text-foreground">
                    {{ formatIDR(combo.projectedDailyNet) }}/hari
                  </span>
                  — target tercapai pada
                  <span class="font-semibold text-foreground">
                    {{ formatGoalDate(combo.estimatedCompletionDate) }}
                  </span>
                  <span> ({{ deltaSummaryText }})</span>.
                </p>
                <p class="text-xs opacity-90">
                  Estimasi waktu: {{ combo.estimatedDaysNeeded }} hari dari hari ini · Pemasukan
                  {{ formatIDR(combo.projectedDailyIncome) }}/hari · Batas Pengeluaran
                  {{ formatIDR(combo.projectedDailyExpense) }}/hari.
                </p>
              </template>
              <template v-else>
                <p class="font-medium">
                  Tabungan bersih harian dari simulasi ini masih
                  <span class="font-semibold">{{ formatIDR(combo.projectedDailyNet) }}/hari</span>.
                </p>
                <p class="text-xs opacity-90">
                  Tambahkan pemasukan harian atau turunkan batas pengeluaran maksimal agar tabungan mulai positif dan estimasi tanggal tercapai dapat dihitung.
                </p>
              </template>
            </div>
          </div>
        </div>

        <!-- Primary Action: Terapkan sebagai Target Harian -->
        <div class="flex flex-col gap-2.5 sm:flex-row sm:items-center sm:justify-between">
          <p class="text-xs text-muted-foreground">
            Target harian yang diterapkan akan disimpan ke Goal ini dan ditampilkan sebagai panduan harian di Dashboard.
          </p>

          <Button
            type="button"
            class="w-full shrink-0 sm:w-auto"
            :disabled="isSubmitting"
            @click="emit('applyStrategy')"
          >
            <Loader2 v-if="isSubmitting" class="h-4 w-4 animate-spin" />
            <CheckCircle2 v-else-if="isCurrentSliderAlreadyApplied" class="h-4 w-4" :stroke-width="1.75" />
            <Sparkles v-else class="h-4 w-4" :stroke-width="1.75" />
            <span>
              {{
                isCurrentSliderAlreadyApplied
                  ? 'Target Harian Sudah Diterapkan'
                  : 'Terapkan sebagai Target Harian'
              }}
            </span>
          </Button>
        </div>
      </CardContent>
    </Card>
  </div>
</template>
