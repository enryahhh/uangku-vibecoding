<script setup lang="ts">
import type { Account } from '@/modules/accounts'
import { Badge } from '@/shared/components/ui/badge'
import { Card } from '@/shared/components/ui/card'
import { formatIDR } from '@/shared/utils/currency'
import { diffCalendarDays } from '@/shared/utils/date'
import type { Category } from '../domain/category.types'
import type { DailyTransactionGroup, Transaction } from '../domain/transaction.types'
import TransactionItemRow from './TransactionItemRow.vue'

defineProps<{
  groups: DailyTransactionGroup[]
  accountMap: Record<string, Account>
  categoryMap: Record<string, Category>
  isSubmitting?: boolean
}>()

const emit = defineEmits<{
  edit: [transaction: Transaction]
  delete: [transaction: Transaction]
}>()

const dateHeaderFormatter = new Intl.DateTimeFormat('id-ID', {
  weekday: 'long',
  day: 'numeric',
  month: 'short',
  year: 'numeric',
})

function getRelativeBadge(date: Date): string | null {
  const diff = diffCalendarDays(date, new Date())
  if (diff === 0) return 'Hari ini'
  if (diff === 1) return 'Kemarin'
  return null
}

function formatGroupDate(date: Date): string {
  return dateHeaderFormatter.format(date)
}
</script>

<template>
  <div class="space-y-4">
    <Card v-for="group in groups" :key="group.dateKey" class="overflow-hidden">
      <!-- Daily Group Header with Subtotals -->
      <div
        class="flex flex-wrap items-center justify-between gap-2 border-b border-border bg-muted/50 px-4 py-2.5 sm:px-5"
      >
        <div class="flex items-center gap-2">
          <h2 class="text-xs font-semibold text-foreground tabular-nums">
            {{ formatGroupDate(group.date) }}
          </h2>
          <Badge
            v-if="getRelativeBadge(group.date)"
            variant="primarySoft"
            class="px-2 py-0 text-[11px]"
          >
            {{ getRelativeBadge(group.date) }}
          </Badge>
        </div>

        <div class="flex items-center gap-3 text-xs font-medium tabular-nums">
          <span v-if="group.totalIncome > 0" class="text-primary">
            +{{ formatIDR(group.totalIncome) }}
          </span>
          <span v-if="group.totalExpense > 0" class="text-destructive">
            -{{ formatIDR(group.totalExpense) }}
          </span>
          <span
            v-if="group.totalIncome === 0 && group.totalExpense === 0"
            class="text-muted-foreground"
          >
            Transfer
          </span>
        </div>
      </div>

      <!-- Daily Transactions -->
      <div class="divide-y divide-border">
        <TransactionItemRow
          v-for="tx in group.transactions"
          :key="tx.id"
          :transaction="tx"
          :source-account="accountMap[tx.accountId]"
          :target-account="tx.toAccountId ? accountMap[tx.toAccountId] : undefined"
          :category="tx.categoryId ? categoryMap[tx.categoryId] : undefined"
          :is-submitting="isSubmitting"
          @edit="emit('edit', $event)"
          @delete="emit('delete', $event)"
        />
      </div>
    </Card>
  </div>
</template>
