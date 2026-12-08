<script setup lang="ts">
import { computed } from 'vue'
import { ArrowDownLeft, ArrowUpRight, Plus, Scale } from 'lucide-vue-next'
import type { MonthlyCashflowSummary } from '@/modules/transactions'
import { Badge } from '@/shared/components/ui/badge'
import { Button } from '@/shared/components/ui/button'
import { Card, CardContent } from '@/shared/components/ui/card'
import { Separator } from '@/shared/components/ui/separator'
import { formatIDR } from '@/shared/utils/currency'
import type { CategoryChartSlice } from '../domain/dashboard.types'
import ExpenseCategoryChart from './ExpenseCategoryChart.vue'

const props = defineProps<{
  cashflow: MonthlyCashflowSummary
  monthLabel: string
  expenseSlices: readonly CategoryChartSlice[]
  hideAmounts: boolean
}>()

const emit = defineEmits<{
  quickAdd: []
}>()

const isSurplus = computed(() => props.cashflow.netCashflow >= 0)
const isEmpty = computed(
  () => props.cashflow.totalIncome === 0 && props.cashflow.totalExpense === 0,
)

function displayAmount(amount: number, prefix = ''): string {
  if (props.hideAmounts) return 'Rp••••••'
  if (amount === 0) return 'Rp0'
  return `${prefix}${formatIDR(Math.abs(amount))}`
}
</script>

<template>
  <Card class="h-full">
    <CardContent class="flex h-full flex-col gap-4 p-5 sm:p-6">
      <div class="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2 class="text-base font-semibold text-foreground">Arus Kas Bulan Ini</h2>
          <p class="text-xs capitalize text-muted-foreground">{{ monthLabel }}</p>
        </div>
        <Badge
          v-if="!isEmpty"
          :variant="isSurplus ? 'primarySoft' : 'destructive'"
          class="tabular-nums"
        >
          {{ isSurplus ? 'Surplus' : 'Defisit' }}
        </Badge>
      </div>

      <!-- 3 Flat Solid Metric Tiles -->
      <div class="grid grid-cols-1 gap-3 sm:grid-cols-3">
        <div class="rounded-lg border border-border bg-muted/60 p-3">
          <div class="flex items-center gap-1.5 text-primary">
            <ArrowDownLeft class="h-3.5 w-3.5 shrink-0" :stroke-width="1.75" />
            <span class="text-xs font-medium text-muted-foreground">Pemasukan</span>
          </div>
          <p class="mt-1 text-base font-semibold text-primary tabular-nums">
            {{ displayAmount(cashflow.totalIncome, '+') }}
          </p>
        </div>

        <div class="rounded-lg border border-border bg-muted/60 p-3">
          <div class="flex items-center gap-1.5 text-destructive">
            <ArrowUpRight class="h-3.5 w-3.5 shrink-0" :stroke-width="1.75" />
            <span class="text-xs font-medium text-muted-foreground">Pengeluaran</span>
          </div>
          <p class="mt-1 text-base font-semibold text-destructive tabular-nums">
            {{ displayAmount(cashflow.totalExpense, '-') }}
          </p>
        </div>

        <div
          :class="[
            'rounded-lg border p-3',
            isSurplus
              ? 'border-primary-soft-border bg-primary-soft'
              : 'border-destructive-soft-border bg-destructive-soft',
          ]"
        >
          <div
            :class="[
              'flex items-center gap-1.5',
              isSurplus ? 'text-primary-soft-foreground' : 'text-destructive',
            ]"
          >
            <Scale class="h-3.5 w-3.5 shrink-0" :stroke-width="1.75" />
            <span class="text-xs font-medium">Net Cashflow</span>
          </div>
          <p
            :class="[
              'mt-1 text-base font-semibold tabular-nums',
              isSurplus ? 'text-primary' : 'text-destructive',
            ]"
          >
            {{ displayAmount(cashflow.netCashflow, cashflow.netCashflow > 0 ? '+' : cashflow.netCashflow < 0 ? '-' : '') }}
          </p>
        </div>
      </div>

      <Separator />

      <!-- Expense Composition Chart -->
      <div class="space-y-3">
        <div class="flex items-center justify-between gap-2">
          <h3 class="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
            Komposisi Pengeluaran
          </h3>
          <Button
            v-if="isEmpty"
            type="button"
            variant="ghost"
            size="sm"
            class="h-8 px-2 text-xs text-primary hover:bg-primary-soft hover:text-primary"
            @click="emit('quickAdd')"
          >
            <Plus class="h-3.5 w-3.5" :stroke-width="1.75" />
            <span>Catat Transaksi</span>
          </Button>
        </div>

        <ExpenseCategoryChart
          :slices="expenseSlices"
          :total-expense="cashflow.totalExpense"
          :hide-amounts="hideAmounts"
        />
      </div>
    </CardContent>
  </Card>
</template>
