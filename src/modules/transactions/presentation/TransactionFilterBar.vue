<script setup lang="ts">
import { computed, ref } from 'vue'
import {
  ChevronLeft,
  ChevronRight,
  RotateCcw,
  Search,
  SlidersHorizontal,
} from 'lucide-vue-next'
import type { Account } from '@/modules/accounts'
import { Badge } from '@/shared/components/ui/badge'
import { Button } from '@/shared/components/ui/button'
import { Input } from '@/shared/components/ui/input'
import type { Category } from '../domain/category.types'
import type { TransactionType } from '../domain/transaction.types'

export type TransactionTypeFilter = 'all' | TransactionType

const props = defineProps<{
  monthKey: string
  accounts: Account[]
  categories: Category[]
  selectedAccountId: string
  selectedType: TransactionTypeFilter
  selectedCategoryId: string
  searchQuery: string
}>()

const emit = defineEmits<{
  'update:monthKey': [value: string]
  'update:selectedAccountId': [value: string]
  'update:selectedType': [value: TransactionTypeFilter]
  'update:selectedCategoryId': [value: string]
  'update:searchQuery': [value: string]
  resetFilters: []
}>()

const mobileFiltersOpen = ref(false)

const monthFormatter = new Intl.DateTimeFormat('id-ID', {
  month: 'long',
  year: 'numeric',
})

const formattedMonthLabel = computed(() => {
  const parts = props.monthKey.split('-').map((p) => Number.parseInt(p, 10))
  const year = parts[0] || new Date().getFullYear()
  const monthIndex = (parts[1] || 1) - 1
  return monthFormatter.format(new Date(year, monthIndex, 1))
})

const activeFilterCount = computed(() => {
  let count = 0
  if (props.selectedAccountId) count++
  if (props.selectedType !== 'all') count++
  if (props.selectedCategoryId) count++
  if (props.searchQuery.trim()) count++
  return count
})

const visibleCategories = computed(() => {
  if (props.selectedType === 'income') {
    return props.categories.filter((c) => c.type === 'income')
  }
  if (props.selectedType === 'expense') {
    return props.categories.filter((c) => c.type === 'expense')
  }
  return props.categories
})

function shiftMonth(delta: number): void {
  const parts = props.monthKey.split('-').map((p) => Number.parseInt(p, 10))
  const year = parts[0] || new Date().getFullYear()
  const monthIndex = (parts[1] || 1) - 1
  const next = new Date(year, monthIndex + delta, 1)
  const nextKey = `${next.getFullYear()}-${String(next.getMonth() + 1).padStart(2, '0')}`
  emit('update:monthKey', nextKey)
}

function handleTypeChange(event: Event): void {
  const nextType = (event.target as HTMLSelectElement).value as TransactionTypeFilter
  emit('update:selectedType', nextType)
  if (nextType === 'transfer' && props.selectedCategoryId) {
    emit('update:selectedCategoryId', '')
  }
}
</script>

<template>
  <div class="space-y-3 rounded-xl border border-border bg-card p-3.5 sm:p-4">
    <!-- Top Row: Month Selector + Search + Mobile Filter Toggle -->
    <div class="flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
      <!-- Month Switcher -->
      <div class="flex items-center justify-between rounded-lg border border-border bg-muted/40 p-1 md:w-60 shrink-0">
        <button
          type="button"
          aria-label="Bulan sebelumnya"
          class="inline-flex min-h-9 min-w-9 items-center justify-center rounded-md text-muted-foreground transition-colors hover:bg-card hover:text-foreground cursor-pointer"
          @click="shiftMonth(-1)"
        >
          <ChevronLeft class="h-4 w-4" :stroke-width="1.75" />
        </button>
        <span class="px-2 text-sm font-semibold capitalize text-foreground tabular-nums">
          {{ formattedMonthLabel }}
        </span>
        <button
          type="button"
          aria-label="Bulan berikutnya"
          class="inline-flex min-h-9 min-w-9 items-center justify-center rounded-md text-muted-foreground transition-colors hover:bg-card hover:text-foreground cursor-pointer"
          @click="shiftMonth(1)"
        >
          <ChevronRight class="h-4 w-4" :stroke-width="1.75" />
        </button>
      </div>

      <!-- Search + Mobile Filter Toggle -->
      <div class="flex flex-1 items-center gap-2">
        <div class="relative flex-1">
          <Search
            class="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground"
            :stroke-width="1.75"
          />
          <Input
            :model-value="searchQuery"
            type="search"
            placeholder="Cari catatan transaksi..."
            aria-label="Cari catatan transaksi"
            class="pl-9"
            @update:model-value="emit('update:searchQuery', $event)"
          />
        </div>

        <Button
          type="button"
          variant="outline"
          class="shrink-0 md:hidden"
          :aria-expanded="mobileFiltersOpen"
          @click="mobileFiltersOpen = !mobileFiltersOpen"
        >
          <SlidersHorizontal class="h-4 w-4" :stroke-width="1.75" />
          <span class="sr-only sm:not-sr-only">Filter</span>
          <Badge v-if="activeFilterCount > 0" variant="primarySoft" class="px-1.5 py-0 tabular-nums">
            {{ activeFilterCount }}
          </Badge>
        </Button>
      </div>
    </div>

    <!-- Filter Selectors (Collapsible on Mobile, Always Visible on Desktop) -->
    <div
      :class="[
        'grid-cols-1 gap-2.5 sm:grid-cols-3 lg:grid-cols-4',
        mobileFiltersOpen ? 'grid pt-1 border-t border-border' : 'hidden md:grid',
      ]"
    >
      <!-- Type Filter -->
      <select
        :value="selectedType"
        aria-label="Filter tipe transaksi"
        class="flex min-h-11 w-full rounded-lg border border-input bg-card px-3 py-2 text-base sm:text-sm text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
        @change="handleTypeChange"
      >
        <option value="all">Semua Tipe</option>
        <option value="expense">Pengeluaran</option>
        <option value="income">Pemasukan</option>
        <option value="transfer">Transfer</option>
      </select>

      <!-- Account Filter -->
      <select
        :value="selectedAccountId"
        aria-label="Filter akun"
        class="flex min-h-11 w-full rounded-lg border border-input bg-card px-3 py-2 text-base sm:text-sm text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
        @change="emit('update:selectedAccountId', ($event.target as HTMLSelectElement).value)"
      >
        <option value="">Semua Akun</option>
        <option v-for="acc in accounts" :key="acc.id" :value="acc.id">
          {{ acc.name }}
        </option>
      </select>

      <!-- Category Filter -->
      <select
        :value="selectedCategoryId"
        aria-label="Filter kategori"
        :disabled="selectedType === 'transfer'"
        class="flex min-h-11 w-full rounded-lg border border-input bg-card px-3 py-2 text-base sm:text-sm text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:cursor-not-allowed disabled:opacity-50"
        @change="emit('update:selectedCategoryId', ($event.target as HTMLSelectElement).value)"
      >
        <option value="">Semua Kategori</option>
        <option v-for="cat in visibleCategories" :key="cat.id" :value="cat.id">
          {{ cat.name }}
        </option>
      </select>

      <!-- Reset Button -->
      <Button
        v-if="activeFilterCount > 0"
        type="button"
        variant="ghost"
        class="w-full justify-center text-muted-foreground hover:text-foreground sm:col-span-3 lg:col-span-1"
        @click="emit('resetFilters')"
      >
        <RotateCcw class="h-4 w-4" :stroke-width="1.75" />
        <span>Reset Filter</span>
      </Button>
    </div>
  </div>
</template>
