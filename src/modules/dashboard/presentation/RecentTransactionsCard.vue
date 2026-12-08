<script setup lang="ts">
import { computed } from 'vue'
import { RouterLink } from 'vue-router'
import { ArrowLeftRight, ArrowRight, Plus, ReceiptText } from 'lucide-vue-next'
import type { Account } from '@/modules/accounts'
import {
  resolveCategoryIcon,
  type Category,
  type Transaction,
} from '@/modules/transactions'
import { Button } from '@/shared/components/ui/button'
import { Card, CardContent } from '@/shared/components/ui/card'
import { formatIDR } from '@/shared/utils/currency'

const props = defineProps<{
  transactions: readonly Transaction[]
  accountMap: Record<string, Account>
  categoryMap: Record<string, Category>
  hideAmounts: boolean
}>()

const emit = defineEmits<{
  quickAdd: []
}>()

const shortDateFormatter = new Intl.DateTimeFormat('id-ID', {
  day: 'numeric',
  month: 'short',
})

const hasTransactions = computed(() => props.transactions.length > 0)

function getTransactionTitle(tx: Transaction): string {
  if (tx.note.trim()) {
    return tx.note.trim()
  }
  if (tx.type === 'transfer') {
    const fromName = props.accountMap[tx.accountId]?.name ?? 'Akun Asal'
    const toName = tx.toAccountId ? props.accountMap[tx.toAccountId]?.name ?? 'Akun Tujuan' : 'Akun Tujuan'
    return `${fromName} → ${toName}`
  }
  if (tx.categoryId && props.categoryMap[tx.categoryId]) {
    return props.categoryMap[tx.categoryId]!.name
  }
  return tx.type === 'income' ? 'Pemasukan' : 'Pengeluaran'
}

function getTransactionSubtitle(tx: Transaction): string {
  const dateLabel = shortDateFormatter.format(tx.date)
  if (tx.type === 'transfer') {
    const fromName = props.accountMap[tx.accountId]?.name ?? 'Akun'
    const toName = tx.toAccountId ? props.accountMap[tx.toAccountId]?.name ?? 'Akun' : 'Akun'
    return `${fromName} → ${toName} · ${dateLabel}`
  }
  const categoryName = tx.categoryId ? props.categoryMap[tx.categoryId]?.name : undefined
  const accountName = props.accountMap[tx.accountId]?.name ?? 'Akun'
  const parts = [categoryName, accountName, dateLabel].filter(Boolean)
  return parts.join(' · ')
}

function getFormattedAmount(tx: Transaction): string {
  if (props.hideAmounts) {
    return 'Rp••••••'
  }
  if (tx.type === 'income') {
    return `+${formatIDR(tx.amount)}`
  }
  if (tx.type === 'expense') {
    return `-${formatIDR(tx.amount)}`
  }
  return formatIDR(tx.amount)
}

function getAmountClass(tx: Transaction): string {
  if (tx.type === 'income') return 'text-primary'
  if (tx.type === 'expense') return 'text-destructive'
  return 'text-transfer'
}
</script>

<template>
  <Card class="h-full">
    <CardContent class="flex h-full flex-col gap-4 p-5 sm:p-6">
      <div class="flex items-center justify-between gap-2">
        <div>
          <h2 class="text-base font-semibold text-foreground">Transaksi Terbaru</h2>
          <p class="text-xs text-muted-foreground">5 aktivitas keuangan terakhir</p>
        </div>
        <RouterLink
          to="/transactions"
          class="inline-flex min-h-11 items-center gap-1 rounded-lg px-2 text-xs font-medium text-primary hover:bg-primary-soft transition-colors"
        >
          <span>Lihat Semua</span>
          <ArrowRight class="h-3.5 w-3.5" :stroke-width="1.75" />
        </RouterLink>
      </div>

      <!-- Empty State (E1) -->
      <div
        v-if="!hasTransactions"
        class="flex flex-1 flex-col items-start justify-center gap-2.5 rounded-lg border border-dashed border-border bg-muted/40 p-4"
      >
        <div
          class="flex h-9 w-9 items-center justify-center rounded-lg border border-border bg-card text-muted-foreground"
        >
          <ReceiptText class="h-4 w-4" :stroke-width="1.75" />
        </div>
        <p class="text-sm font-medium text-foreground">Belum ada transaksi tercatat</p>
        <p class="text-xs text-muted-foreground">
          Catat pemasukan, pengeluaran, atau transfer pertamamu untuk mulai melihat arus kas.
        </p>
        <Button type="button" variant="outline" size="sm" class="mt-1" @click="emit('quickAdd')">
          <Plus class="h-4 w-4" :stroke-width="1.75" />
          <span>Catat Transaksi</span>
        </Button>
      </div>

      <!-- 5 Latest Transactions Stacked List -->
      <ul v-else class="divide-y divide-border">
        <li
          v-for="tx in transactions"
          :key="tx.id"
          class="flex items-center justify-between gap-3 py-3 first:pt-0 last:pb-0"
        >
          <div class="flex min-w-0 items-center gap-3">
            <div
              :class="[
                'flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border',
                tx.type === 'transfer'
                  ? 'border-transfer-soft-border bg-transfer-soft text-transfer'
                  : tx.type === 'income'
                    ? 'border-primary-soft-border bg-primary-soft text-primary'
                    : 'border-border bg-muted/60 text-foreground',
              ]"
            >
              <ArrowLeftRight
                v-if="tx.type === 'transfer'"
                class="h-4 w-4"
                :stroke-width="1.75"
              />
              <component
                v-else
                :is="resolveCategoryIcon(tx.categoryId ? categoryMap[tx.categoryId]?.icon : undefined)"
                class="h-4 w-4"
                :stroke-width="1.75"
              />
            </div>

            <div class="min-w-0">
              <p class="truncate text-sm font-medium text-foreground">
                {{ getTransactionTitle(tx) }}
              </p>
              <p class="truncate text-xs text-muted-foreground tabular-nums">
                {{ getTransactionSubtitle(tx) }}
              </p>
            </div>
          </div>

          <div class="shrink-0 text-right">
            <p :class="['text-sm font-semibold tabular-nums', getAmountClass(tx)]">
              {{ getFormattedAmount(tx) }}
            </p>
            <p
              v-if="tx.type === 'transfer' && tx.adminFee > 0 && !hideAmounts"
              class="text-[11px] text-muted-foreground tabular-nums"
            >
              Admin {{ formatIDR(tx.adminFee) }}
            </p>
          </div>
        </li>
      </ul>
    </CardContent>
  </Card>
</template>
