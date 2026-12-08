<script setup lang="ts">
import { computed } from 'vue'
import { RouterLink } from 'vue-router'
import { ArrowRight, PieChart, Plus } from 'lucide-vue-next'
import type {
  BudgetProgressItem,
  BudgetStatus,
  MonthlyBudgetOverview,
} from '@/modules/budgets'
import { resolveCategoryIcon } from '@/modules/transactions'
import { Badge, type BadgeVariants } from '@/shared/components/ui/badge'
import { Button } from '@/shared/components/ui/button'
import { Card, CardContent } from '@/shared/components/ui/card'
import { Progress } from '@/shared/components/ui/progress'
import { Separator } from '@/shared/components/ui/separator'
import { formatIDR } from '@/shared/utils/currency'

const props = defineProps<{
  overview: MonthlyBudgetOverview
  topItems: readonly BudgetProgressItem[]
  hideAmounts: boolean
}>()

const hasBudgets = computed(() => props.overview.items.length > 0)

const STATUS_META: Record<
  BudgetStatus,
  { label: string; variant: NonNullable<BadgeVariants['variant']>; barClass: string }
> = {
  safe: { label: 'Aman', variant: 'primarySoft', barClass: 'bg-primary' },
  warning: { label: 'Waspada', variant: 'warning', barClass: 'bg-warning' },
  overbudget: { label: 'Overbudget', variant: 'destructive', barClass: 'bg-destructive' },
}

const overallMeta = computed(() => STATUS_META[props.overview.overallStatus])

const overallPercentCapped = computed(() =>
  Math.min(100, Math.max(0, props.overview.overallUsagePercent)),
)

function capPercent(value: number): number {
  return Math.min(100, Math.max(0, value))
}

function displayAmount(amount: number): string {
  return props.hideAmounts ? 'Rp••••••' : formatIDR(amount)
}
</script>

<template>
  <Card class="h-full">
    <CardContent class="flex h-full flex-col gap-4 p-5 sm:p-6">
      <div class="flex items-center justify-between gap-2">
        <div>
          <h2 class="text-base font-semibold text-foreground">Snapshot Budget</h2>
          <p class="text-xs text-muted-foreground">
            Top 3 kategori dengan pemakaian tertinggi
          </p>
        </div>
        <RouterLink
          to="/budgets"
          class="inline-flex min-h-11 items-center gap-1 rounded-lg px-2 text-xs font-medium text-primary hover:bg-primary-soft transition-colors"
        >
          <span>Lihat Semua</span>
          <ArrowRight class="h-3.5 w-3.5" :stroke-width="1.75" />
        </RouterLink>
      </div>

      <!-- Empty State (E1) -->
      <div
        v-if="!hasBudgets"
        class="flex flex-1 flex-col items-start justify-center gap-2.5 rounded-lg border border-dashed border-border bg-muted/40 p-4"
      >
        <div
          class="flex h-9 w-9 items-center justify-center rounded-lg border border-border bg-card text-muted-foreground"
        >
          <PieChart class="h-4 w-4" :stroke-width="1.75" />
        </div>
        <p class="text-sm font-medium text-foreground">Belum ada anggaran bulan ini</p>
        <p class="text-xs text-muted-foreground">
          Tetapkan batas pengeluaran per kategori agar arus kas tetap terkendali.
        </p>
        <Button as-child variant="outline" size="sm" class="mt-1">
          <RouterLink to="/budgets">
            <Plus class="h-4 w-4" :stroke-width="1.75" />
            <span>Atur Budget</span>
          </RouterLink>
        </Button>
      </div>

      <!-- Populated Budget Snapshot -->
      <template v-else>
        <!-- Total Budget Progress -->
        <div class="space-y-2 rounded-lg border border-border bg-muted/50 p-3.5">
          <div class="flex items-center justify-between gap-2">
            <span class="text-xs font-medium text-muted-foreground">Total Realisasi</span>
            <Badge :variant="overallMeta.variant" class="tabular-nums">
              {{ overallMeta.label }} · {{ overview.overallUsagePercent }}%
            </Badge>
          </div>
          <p class="text-base font-semibold text-foreground tabular-nums">
            {{ displayAmount(overview.totalSpentBudgeted) }}
            <span class="text-xs font-normal text-muted-foreground">
              / {{ displayAmount(overview.totalAllocated) }}
            </span>
          </p>
          <Progress
            :model-value="overallPercentCapped"
            :max="100"
            class="h-2"
            :indicator-class="overallMeta.barClass"
          />
        </div>

        <Separator />

        <!-- Top 3 Categories -->
        <div class="space-y-3">
          <div
            v-for="item in topItems"
            :key="item.budget.id"
            class="space-y-1.5"
          >
            <div class="flex items-center justify-between gap-2">
              <div class="flex min-w-0 items-center gap-2">
                <div
                  class="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg border border-border bg-muted/60 text-foreground"
                >
                  <component
                    :is="resolveCategoryIcon(item.categoryIcon)"
                    class="h-3.5 w-3.5"
                    :stroke-width="1.75"
                  />
                </div>
                <span class="truncate text-sm font-medium text-foreground">
                  {{ item.categoryName }}
                </span>
              </div>
              <span
                :class="[
                  'shrink-0 text-xs font-semibold tabular-nums',
                  item.status === 'overbudget'
                    ? 'text-destructive'
                    : item.status === 'warning'
                      ? 'text-warning'
                      : 'text-primary',
                ]"
              >
                {{ item.usagePercent }}%
              </span>
            </div>

            <Progress
              :model-value="capPercent(item.usagePercent)"
              :max="100"
              class="h-1.5"
              :indicator-class="STATUS_META[item.status].barClass"
            />

            <div class="flex items-center justify-between text-xs text-muted-foreground tabular-nums">
              <span>{{ displayAmount(item.spentAmount) }}</span>
              <span>Batas {{ displayAmount(item.budget.limitAmount) }}</span>
            </div>
          </div>
        </div>
      </template>
    </CardContent>
  </Card>
</template>
