<script setup lang="ts">
import { computed } from 'vue'
import { RouterLink } from 'vue-router'
import {
  ArrowRight,
  Calendar,
  CheckCircle2,
  Flame,
  Plus,
  SlidersHorizontal,
  Target,
} from 'lucide-vue-next'
import type { GoalFeasibilityStatus, GoalWithProgress } from '@/modules/goals'
import { Badge, type BadgeVariants } from '@/shared/components/ui/badge'
import { Button } from '@/shared/components/ui/button'
import { Card, CardContent } from '@/shared/components/ui/card'
import { Progress } from '@/shared/components/ui/progress'
import { formatIDR } from '@/shared/utils/currency'
import type { TodaySpendingGuard } from '../domain/dashboard.types'

const props = defineProps<{
  primaryGoal: GoalWithProgress | null
  todaySpendingGuard: TodaySpendingGuard | null
  hideAmounts: boolean
}>()

const shortDateFormatter = new Intl.DateTimeFormat('id-ID', {
  day: 'numeric',
  month: 'short',
  year: 'numeric',
})

const FEASIBILITY_BADGE: Record<
  GoalFeasibilityStatus,
  { label: string; variant: NonNullable<BadgeVariants['variant']>; barClass: string }
> = {
  achieved: { label: 'Tercapai', variant: 'primarySoft', barClass: 'bg-primary' },
  on_track: { label: 'On Track', variant: 'primarySoft', barClass: 'bg-primary' },
  needs_adjustment: { label: 'Perlu Penyesuaian', variant: 'warning', barClass: 'bg-warning' },
  critical: { label: 'Kritis', variant: 'destructive', barClass: 'bg-destructive' },
  overdue: { label: 'Terlewat', variant: 'destructive', barClass: 'bg-destructive' },
}

const feasibilityMeta = computed(() => {
  if (!props.primaryGoal) return FEASIBILITY_BADGE.on_track
  return FEASIBILITY_BADGE[props.primaryGoal.simulation.feasibility]
})

const progressCapped = computed(() =>
  Math.min(100, Math.max(0, props.primaryGoal?.simulation.progressPercent ?? 0)),
)

const remainingDaysText = computed(() => {
  if (!props.primaryGoal) return ''
  const days = props.primaryGoal.simulation.remainingDays
  if (days > 0) return `Sisa ${days} hari`
  if (days === 0) return 'Tenggat hari ini'
  return `Terlewat ${Math.abs(days)} hari`
})

const formattedTargetDate = computed(() => {
  if (!props.primaryGoal) return ''
  return shortDateFormatter.format(props.primaryGoal.goal.targetDate)
})

function displayAmount(amount: number): string {
  return props.hideAmounts ? 'Rp••••••' : formatIDR(amount)
}
</script>

<template>
  <Card class="h-full">
    <CardContent class="flex h-full flex-col justify-between gap-4 p-5 sm:p-6">
      <!-- Empty State (E1) -->
      <div
        v-if="!primaryGoal"
        class="flex flex-1 flex-col items-start justify-center gap-3 py-2"
      >
        <div
          class="flex h-11 w-11 items-center justify-center rounded-xl border border-primary-soft-border bg-primary-soft text-primary"
        >
          <Target class="h-5 w-5" :stroke-width="1.75" />
        </div>
        <div class="space-y-1">
          <h2 class="text-base font-semibold text-foreground">
            Belum ada Financial Goal aktif
          </h2>
          <p class="text-sm text-muted-foreground">
            Tentukan target keuanganmu agar UangKu dapat memberi panduan batas belanja &amp; target menabung harian.
          </p>
        </div>
        <Button as-child variant="outline" size="sm" class="mt-1">
          <RouterLink to="/goals">
            <Plus class="h-4 w-4" :stroke-width="1.75" />
            <span>Buat Goal</span>
          </RouterLink>
        </Button>
      </div>

      <!-- Populated Primary Goal & Daily Guidance -->
      <template v-else>
        <div class="space-y-3">
          <div class="flex items-start justify-between gap-2">
            <div class="min-w-0 space-y-1">
              <p class="text-xs font-medium text-muted-foreground">
                Goal Prioritas &amp; Panduan Hari Ini
              </p>
              <RouterLink
                :to="{ name: 'goal-detail', params: { id: primaryGoal.goal.id } }"
                class="block truncate text-base font-semibold text-foreground hover:text-primary transition-colors"
              >
                {{ primaryGoal.goal.name }}
              </RouterLink>
            </div>
            <Badge :variant="feasibilityMeta.variant" class="shrink-0">
              {{ feasibilityMeta.label }}
            </Badge>
          </div>

          <!-- Progress Summary -->
          <div class="space-y-1.5">
            <div class="flex items-baseline justify-between gap-2 text-xs">
              <span class="font-semibold text-foreground tabular-nums">
                {{ displayAmount(primaryGoal.currentSavedAmount) }}
                <span class="font-normal text-muted-foreground">
                  / {{ displayAmount(primaryGoal.goal.targetAmount) }}
                </span>
              </span>
              <span class="font-semibold text-muted-foreground tabular-nums">
                {{ primaryGoal.simulation.progressPercent }}%
              </span>
            </div>
            <Progress
              :model-value="progressCapped"
              :max="100"
              class="h-2"
              :indicator-class="feasibilityMeta.barClass"
            />
            <div class="flex items-center justify-between text-xs text-muted-foreground tabular-nums">
              <span class="inline-flex items-center gap-1">
                <Calendar class="h-3.5 w-3.5" :stroke-width="1.75" />
                {{ formattedTargetDate }}
              </span>
              <span>{{ remainingDaysText }}</span>
            </div>
          </div>
        </div>

        <!-- Daily Guidance Pill (AC-3 & Edge Case E4) -->
        <div
          v-if="todaySpendingGuard"
          :class="[
            'rounded-lg border p-3.5 space-y-2',
            todaySpendingGuard.isExceeded
              ? 'border-destructive-soft-border bg-destructive-soft'
              : 'border-primary-soft-border bg-primary-soft',
          ]"
        >
          <div class="flex items-center justify-between gap-2">
            <span
              :class="[
                'inline-flex items-center gap-1.5 text-xs font-semibold',
                todaySpendingGuard.isExceeded
                  ? 'text-destructive'
                  : 'text-primary-soft-foreground',
              ]"
            >
              <Flame class="h-3.5 w-3.5 shrink-0" :stroke-width="1.75" />
              <span>Batas Pengeluaran Hari Ini</span>
            </span>
            <span
              :class="[
                'text-xs font-semibold tabular-nums',
                todaySpendingGuard.isExceeded ? 'text-destructive' : 'text-primary',
              ]"
            >
              {{ todaySpendingGuard.usagePercent }}%
            </span>
          </div>

          <p
            :class="[
              'text-xs leading-relaxed tabular-nums',
              todaySpendingGuard.isExceeded
                ? 'text-destructive'
                : 'text-primary-soft-foreground',
            ]"
          >
            Terpakai
            <span class="font-semibold">{{ displayAmount(todaySpendingGuard.spentToday) }}</span>
            /
            <span class="font-semibold">{{ displayAmount(todaySpendingGuard.dailyExpenseCap) }}</span>
            —
            <template v-if="todaySpendingGuard.isExceeded">
              Melewati batas hari ini
              <span class="font-semibold">{{ displayAmount(Math.abs(todaySpendingGuard.remainingToday)) }}</span>
            </template>
            <template v-else>
              Sisa batas hari ini
              <span class="font-semibold">{{ displayAmount(todaySpendingGuard.remainingToday) }}</span>
            </template>
          </p>

          <Progress
            :model-value="todaySpendingGuard.usagePercent"
            :max="100"
            class="h-1.5 bg-card/70"
            :indicator-class="todaySpendingGuard.isExceeded ? 'bg-destructive' : 'bg-primary'"
          />
        </div>

        <!-- Fallback Daily Guidance when no customDailyExpenseCap applied (E4) -->
        <div
          v-else-if="primaryGoal.simulation.feasibility === 'achieved'"
          class="flex items-center gap-2.5 rounded-lg border border-primary-soft-border bg-primary-soft p-3.5 text-xs text-primary-soft-foreground"
        >
          <CheckCircle2 class="h-4 w-4 shrink-0 text-primary" :stroke-width="1.75" />
          <span>Target dana goal ini sudah tercapai!</span>
        </div>

        <div
          v-else
          class="rounded-lg border border-border bg-muted/60 p-3.5 space-y-2.5"
        >
          <div class="space-y-0.5">
            <p class="text-xs font-medium text-muted-foreground">
              Target nabung hari ini
            </p>
            <p class="text-lg font-semibold text-foreground tabular-nums">
              {{ displayAmount(primaryGoal.simulation.requiredDailySaving) }}
              <span class="text-xs font-normal text-muted-foreground">/ hari</span>
            </p>
          </div>
          <Button as-child variant="outline" size="sm" class="w-full justify-between">
            <RouterLink :to="{ name: 'goal-detail', params: { id: primaryGoal.goal.id } }">
              <span class="inline-flex items-center gap-1.5">
                <SlidersHorizontal class="h-3.5 w-3.5" :stroke-width="1.75" />
                <span>Simulasikan Strategi</span>
              </span>
              <ArrowRight class="h-3.5 w-3.5" :stroke-width="1.75" />
            </RouterLink>
          </Button>
        </div>
      </template>
    </CardContent>
  </Card>
</template>
