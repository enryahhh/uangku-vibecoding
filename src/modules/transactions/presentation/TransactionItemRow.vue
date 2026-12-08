<script setup lang="ts">
import { computed } from 'vue'
import {
  ArrowLeftRight,
  MoreVertical,
  Pencil,
  ShieldAlert,
  Trash2,
} from 'lucide-vue-next'
import type { Account } from '@/modules/accounts'
import { Badge } from '@/shared/components/ui/badge'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/shared/components/ui/dropdown-menu'
import { formatIDR } from '@/shared/utils/currency'
import type { Category } from '../domain/category.types'
import type { Transaction } from '../domain/transaction.types'
import { resolveCategoryIcon } from './categoryIcons'

const props = defineProps<{
  transaction: Transaction
  sourceAccount?: Account
  targetAccount?: Account
  category?: Category
  isSubmitting?: boolean
}>()

const emit = defineEmits<{
  edit: [transaction: Transaction]
  delete: [transaction: Transaction]
}>()

const isTransfer = computed(() => props.transaction.type === 'transfer')
const isIncome = computed(() => props.transaction.type === 'income')

const sourceName = computed(() => props.sourceAccount?.name ?? 'Akun terhapus')
const targetName = computed(() => props.targetAccount?.name ?? 'Akun terhapus')
const categoryName = computed(() => props.category?.name ?? 'Lainnya')

const primaryTitle = computed(() => {
  if (props.transaction.note.trim()) {
    return props.transaction.note
  }
  if (isTransfer.value) {
    return `${sourceName.value} → ${targetName.value}`
  }
  return categoryName.value
})

const secondaryMeta = computed(() => {
  if (isTransfer.value) {
    const routeText = `${sourceName.value} → ${targetName.value}`
    if (props.transaction.adminFee > 0) {
      return `${routeText} · Admin ${formatIDR(props.transaction.adminFee)}`
    }
    return routeText
  }
  return `${categoryName.value} · ${sourceName.value}`
})

const formattedAmount = computed(() => {
  const base = formatIDR(props.transaction.amount)
  if (isIncome.value) return `+${base}`
  if (isTransfer.value) return base
  return `-${base}`
})

const amountColorClass = computed(() => {
  if (isIncome.value) return 'text-primary'
  if (isTransfer.value) return 'text-transfer'
  return 'text-destructive'
})

const iconComponent = computed(() =>
  isTransfer.value ? ArrowLeftRight : resolveCategoryIcon(props.category?.icon),
)
</script>

<template>
  <div
    class="flex items-center justify-between gap-3 px-4 py-3 transition-colors hover:bg-muted/35 sm:px-5"
  >
    <!-- Left: Icon + 2-Line Stacked Metadata -->
    <div class="flex min-w-0 flex-1 items-center gap-3">
      <div
        v-if="isTransfer"
        class="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-transfer-soft-border bg-transfer-soft text-transfer"
      >
        <component :is="iconComponent" class="h-4 w-4" :stroke-width="1.75" />
      </div>
      <div
        v-else
        class="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-border bg-muted text-foreground"
        :style="
          category?.color
            ? { backgroundColor: `${category.color}18`, borderColor: `${category.color}38`, color: category.color }
            : undefined
        "
      >
        <component :is="iconComponent" class="h-4 w-4" :stroke-width="1.75" />
      </div>

      <div class="min-w-0 flex-1">
        <div class="flex items-center gap-1.5">
          <p class="truncate text-sm font-medium text-foreground">
            {{ primaryTitle }}
          </p>
          <Badge
            v-if="transaction.breachedEarmark"
            variant="warning"
            class="shrink-0 gap-1 px-1.5 py-0 text-[11px]"
          >
            <ShieldAlert class="h-3 w-3" :stroke-width="2" />
            <span class="hidden sm:inline">Sisihan Terpakai</span>
          </Badge>
        </div>
        <p class="mt-0.5 truncate text-xs text-muted-foreground">
          {{ secondaryMeta }}
        </p>
      </div>
    </div>

    <!-- Right: Tabular Amount + Action Menu -->
    <div class="flex shrink-0 items-center gap-1">
      <div class="text-right">
        <p :class="['text-sm font-semibold tabular-nums', amountColorClass]">
          {{ formattedAmount }}
        </p>
        <p
          v-if="isTransfer && transaction.adminFee > 0"
          class="text-[11px] text-muted-foreground tabular-nums"
        >
          -{{ formatIDR(transaction.adminFee) }}
        </p>
      </div>

      <DropdownMenu>
        <DropdownMenuTrigger as-child>
          <button
            type="button"
            aria-label="Aksi transaksi"
            :disabled="isSubmitting"
            class="inline-flex min-h-11 min-w-11 items-center justify-center rounded-lg text-muted-foreground transition-colors hover:bg-muted hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring cursor-pointer disabled:opacity-50"
          >
            <MoreVertical class="h-4 w-4" :stroke-width="1.75" />
          </button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end" class="w-44">
          <DropdownMenuItem @select="emit('edit', transaction)">
            <Pencil class="h-4 w-4" :stroke-width="1.75" />
            <span>Edit Transaksi</span>
          </DropdownMenuItem>
          <DropdownMenuSeparator />
          <DropdownMenuItem
            class="text-destructive focus:bg-destructive-soft focus:text-destructive"
            @select="emit('delete', transaction)"
          >
            <Trash2 class="h-4 w-4" :stroke-width="1.75" />
            <span>Hapus Transaksi</span>
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
    </div>
  </div>
</template>
