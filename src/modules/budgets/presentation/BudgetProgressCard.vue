<script setup lang="ts">
import { computed } from 'vue'
import { CalendarClock, Pencil, Trash2 } from 'lucide-vue-next'
import { resolveCategoryIcon } from '@/modules/transactions'
import { Badge } from '@/shared/components/ui/badge'
import { Button } from '@/shared/components/ui/button'
import { Card, CardContent } from '@/shared/components/ui/card'
import { Progress } from '@/shared/components/ui/progress'
import { formatIDR } from '@/shared/utils/currency'
import type { BudgetProgressItem, BudgetStatus } from '../domain/budget.types'

const props = defineProps<{
  item: BudgetProgressItem
  monthRelation: 'past' | 'current' | 'future'
  isSubmitting?: boolean
}>()

const emit = defineEmits<{
  edit: [item: BudgetProgressItem]
  delete: [item: BudgetProgressItem]
}>()

const categoryIcon = computed(() => resolveCategoryIcon(props.item.categoryIcon))

const statusMeta = computed<{
  label: string
  badgeVariant: 'primarySoft' | 'warning' | 'destructive'
  barClass: string
  percentTextClass: string
}>(() => {
  const map: Record<
    BudgetStatus,
    {
      label: string
      badgeVariant: 'primarySoft' | 'warning' | 'destructive'
      barClass: string
      percentTextClass: string
    }
  > = {
    safe: {
      label: 'Aman',
      badgeVariant: 'primarySoft',
      barClass: 'bg-primary',
      percentTextClass: 'text-primary',
    },
    warning: {
      label: 'Waspada',
      badgeVariant: 'warning',
      barClass: 'bg-warning',
      percentTextClass: 'text-warning',
    },
    overbudget: {
      label: 'Overbudget',
      badgeVariant: 'destructive',
      barClass: 'bg-destructive',
      percentTextClass: 'text-destructive',
    },
  }
  return map[props.item.status]
})

const progressBarValue = computed(() => Math.min(100, Math.max(0, props.item.usagePercent)))
const isOverbudget = computed(() => props.item.remainingAmount < 0)

const dailyAllowanceText = computed(() => {
  if (props.monthRelation === 'past') {
    return 'Periode bulan ini telah selesai'
  }
  if (props.monthRelation === 'future') {
    return `Rencana harian: ${formatIDR(props.item.dailyRemainingAllowance)}/hari`
  }
  return `Batas harian tersisa: ${formatIDR(props.item.dailyRemainingAllowance)}/hari`
})
</script>

<template>
  <Card class="transition-colors hover:border-primary/40">
    <CardContent class="space-y-3.5 p-4 sm:p-5">
      <!-- Top Row: Icon + Category Name + Status Badge + Actions -->
      <div class="flex items-start justify-between gap-2">
        <div class="flex min-w-0 items-center gap-3">
          <div
            class="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-border bg-muted text-foreground"
            :style="{
              backgroundColor: `${item.categoryColor}18`,
              borderColor: `${item.categoryColor}38`,
              color: item.categoryColor,
            }"
          >
            <component :is="categoryIcon" class="h-5 w-5" :stroke-width="1.75" />
          </div>
          <div class="min-w-0">
            <div class="flex flex-wrap items-center gap-2">
              <h3 class="truncate text-sm font-semibold text-foreground">
                {{ item.categoryName }}
              </h3>
              <Badge :variant="statusMeta.badgeVariant">
                {{ statusMeta.label }}
              </Badge>
            </div>
            <p class="mt-0.5 text-xs text-muted-foreground tabular-nums">
              Terpakai
              <span class="font-medium text-foreground">{{ formatIDR(item.spentAmount) }}</span>
              dari
              <span class="font-medium text-foreground">{{ formatIDR(item.budget.limitAmount) }}</span>
            </p>
          </div>
        </div>

        <div class="flex shrink-0 items-center gap-1">
          <Button
            type="button"
            variant="ghost"
            size="icon"
            class="h-9 w-9 text-muted-foreground hover:text-foreground"
            :aria-label="`Edit budget ${item.categoryName}`"
            :disabled="isSubmitting"
            @click="emit('edit', item)"
          >
            <Pencil class="h-4 w-4" :stroke-width="1.75" />
          </Button>
          <Button
            type="button"
            variant="ghost"
            size="icon"
            class="h-9 w-9 text-muted-foreground hover:bg-destructive-soft hover:text-destructive"
            :aria-label="`Hapus budget ${item.categoryName}`"
            :disabled="isSubmitting"
            @click="emit('delete', item)"
          >
            <Trash2 class="h-4 w-4" :stroke-width="1.75" />
          </Button>
        </div>
      </div>

      <!-- Progress Bar + Usage Percentage -->
      <div class="space-y-1.5">
        <div class="flex items-center justify-between text-xs tabular-nums">
          <span
            :class="[
              'font-medium',
              isOverbudget ? 'text-destructive' : 'text-muted-foreground',
            ]"
          >
            {{
              isOverbudget
                ? `Melebihi ${formatIDR(Math.abs(item.remainingAmount))}`
                : `Sisa ${formatIDR(item.remainingAmount)}`
            }}
          </span>
          <span :class="['font-semibold', statusMeta.percentTextClass]">
            {{ item.usagePercent }}%
          </span>
        </div>

        <Progress
          :model-value="progressBarValue"
          :max="100"
          class="h-2"
          :indicator-class="statusMeta.barClass"
        />
      </div>

      <!-- Daily Remaining Allowance Footer -->
      <div
        class="flex items-center gap-1.5 rounded-lg border border-border bg-muted/40 px-3 py-2 text-xs text-muted-foreground tabular-nums"
      >
        <CalendarClock class="h-3.5 w-3.5 shrink-0" :stroke-width="1.75" />
        <span :class="item.status === 'overbudget' ? 'font-medium text-destructive' : ''">
          {{ dailyAllowanceText }}
        </span>
      </div>
    </CardContent>
  </Card>
</template>
