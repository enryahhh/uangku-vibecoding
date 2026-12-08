<script setup lang="ts">
import { computed } from 'vue'
import { AlertCircle, PiggyBank, Plus, TrendingDown, Wallet } from 'lucide-vue-next'
import { resolveCategoryIcon } from '@/modules/transactions'
import { Alert, AlertDescription, AlertTitle } from '@/shared/components/ui/alert'
import { Badge } from '@/shared/components/ui/badge'
import { Button } from '@/shared/components/ui/button'
import { Card, CardContent } from '@/shared/components/ui/card'
import { Progress } from '@/shared/components/ui/progress'
import { formatIDR } from '@/shared/utils/currency'
import type { BudgetStatus, MonthlyBudgetOverview } from '../domain/budget.types'

const props = defineProps<{
  overview: MonthlyBudgetOverview
  monthLabel: string
}>()

const emit = defineEmits<{
  quickBudgetCategory: [categoryId: string, suggestedLimit: number]
}>()

const hasBudgets = computed(() => props.overview.items.length > 0)
const isOverallOverbudget = computed(() => props.overview.totalRemaining < 0)

const statusBadgeConfig = computed<{
  label: string
  variant: 'primarySoft' | 'warning' | 'destructive'
}>(() => {
  const map: Record<
    BudgetStatus,
    { label: string; variant: 'primarySoft' | 'warning' | 'destructive' }
  > = {
    safe: { label: 'Aman', variant: 'primarySoft' },
    warning: { label: 'Waspada', variant: 'warning' },
    overbudget: { label: 'Overbudget', variant: 'destructive' },
  }
  return map[props.overview.overallStatus]
})

const progressIndicatorClass = computed(() => {
  if (props.overview.overallStatus === 'overbudget') return 'bg-destructive'
  if (props.overview.overallStatus === 'warning') return 'bg-warning'
  return 'bg-primary'
})

const progressPercentCapped = computed(() =>
  Math.min(100, Math.max(0, props.overview.overallUsagePercent)),
)
</script>

<template>
  <div class="space-y-3">
    <!-- Main Budget Summary Card -->
    <Card v-if="hasBudgets">
      <CardContent class="space-y-4 p-4 sm:p-5">
        <div class="flex flex-wrap items-center justify-between gap-2">
          <div>
            <p class="text-xs font-medium text-muted-foreground">
              Ringkasan Anggaran · <span class="capitalize">{{ monthLabel }}</span>
            </p>
            <div class="mt-1 flex items-center gap-2">
              <p class="text-xl font-semibold tracking-tight text-foreground tabular-nums">
                {{ formatIDR(overview.totalSpentBudgeted) }}
                <span class="text-sm font-normal text-muted-foreground">
                  / {{ formatIDR(overview.totalAllocated) }}
                </span>
              </p>
              <Badge :variant="statusBadgeConfig.variant" class="tabular-nums">
                {{ statusBadgeConfig.label }} · {{ overview.overallUsagePercent }}%
              </Badge>
            </div>
          </div>

          <p class="text-xs text-muted-foreground tabular-nums">
            {{ overview.items.length }} pos kategori dianggarkan
          </p>
        </div>

        <!-- Overall Progress Bar -->
        <Progress
          :model-value="progressPercentCapped"
          :max="100"
          class="h-2.5"
          :indicator-class="progressIndicatorClass"
        />

        <!-- 3 Flat Solid Metric Tiles -->
        <div class="grid grid-cols-1 gap-3 sm:grid-cols-3">
          <div class="rounded-lg border border-border bg-muted/60 p-3.5">
            <div class="flex items-center gap-1.5 text-muted-foreground">
              <PiggyBank class="h-4 w-4 shrink-0" :stroke-width="1.75" />
              <span class="text-xs font-medium">Total Dialokasikan</span>
            </div>
            <p class="mt-1.5 text-lg font-semibold tracking-tight text-foreground tabular-nums">
              {{ formatIDR(overview.totalAllocated) }}
            </p>
          </div>

          <div class="rounded-lg border border-border bg-card p-3.5">
            <div class="flex items-center gap-1.5 text-muted-foreground">
              <TrendingDown class="h-4 w-4 shrink-0" :stroke-width="1.75" />
              <span class="text-xs font-medium">Realisasi (Di-budget)</span>
            </div>
            <p
              :class="[
                'mt-1.5 text-lg font-semibold tracking-tight tabular-nums',
                overview.overallStatus === 'overbudget'
                  ? 'text-destructive'
                  : overview.overallStatus === 'warning'
                    ? 'text-warning'
                    : 'text-foreground',
              ]"
            >
              {{ formatIDR(overview.totalSpentBudgeted) }}
            </p>
          </div>

          <div
            :class="[
              'rounded-lg border p-3.5',
              isOverallOverbudget
                ? 'border-destructive-soft-border bg-destructive-soft'
                : 'border-primary-soft-border bg-primary-soft',
            ]"
          >
            <div
              :class="[
                'flex items-center gap-1.5',
                isOverallOverbudget ? 'text-destructive' : 'text-primary-soft-foreground',
              ]"
            >
              <Wallet class="h-4 w-4 shrink-0" :stroke-width="1.75" />
              <span class="text-xs font-medium">
                {{ isOverallOverbudget ? 'Melebihi Anggaran' : 'Total Sisa Budget' }}
              </span>
            </div>
            <p
              :class="[
                'mt-1.5 text-lg font-semibold tracking-tight tabular-nums',
                isOverallOverbudget ? 'text-destructive' : 'text-primary',
              ]"
            >
              {{ formatIDR(Math.abs(overview.totalRemaining)) }}
            </p>
          </div>
        </div>
      </CardContent>
    </Card>

    <!-- Unbudgeted Spending Alert Banner (E3 & AC-4) -->
    <Alert v-if="overview.unbudgetedSpent > 0" variant="warning">
      <AlertCircle class="mt-0.5 h-4 w-4 shrink-0" :stroke-width="1.75" />
      <div class="flex-1 space-y-2.5">
        <div>
          <AlertTitle class="tabular-nums">
            Ada pengeluaran {{ formatIDR(overview.unbudgetedSpent) }} di luar pos budget
          </AlertTitle>
          <AlertDescription class="mt-0.5 text-xs text-warning/90">
            Pengeluaran pada kategori berikut belum memiliki batas anggaran di bulan ini. Tambahkan pos budget agar realisasi terpantau penuh.
          </AlertDescription>
        </div>

        <div class="flex flex-wrap gap-2">
          <div
            v-for="item in overview.unbudgetedCategories"
            :key="item.categoryId"
            class="inline-flex items-center gap-2 rounded-lg border border-warning-soft-border bg-card px-2.5 py-1.5 text-xs"
          >
            <component
              :is="resolveCategoryIcon(item.categoryIcon)"
              class="h-3.5 w-3.5 shrink-0 text-warning"
              :stroke-width="1.75"
            />
            <span class="font-medium text-foreground">{{ item.categoryName }}</span>
            <span class="font-semibold text-warning tabular-nums">
              {{ formatIDR(item.spentAmount) }}
            </span>
            <Button
              type="button"
              variant="ghost"
              size="sm"
              class="h-6 px-1.5 text-xs text-primary hover:bg-primary-soft hover:text-primary"
              @click="emit('quickBudgetCategory', item.categoryId, item.spentAmount)"
            >
              <Plus class="h-3 w-3" :stroke-width="2" />
              <span>Atur Budget</span>
            </Button>
          </div>
        </div>
      </div>
    </Alert>
  </div>
</template>
