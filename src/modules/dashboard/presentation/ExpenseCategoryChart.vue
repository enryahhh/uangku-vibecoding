<script setup lang="ts">
import { computed, ref } from 'vue'
import { PieChart } from 'lucide-vue-next'
import { formatIDR } from '@/shared/utils/currency'
import type { CategoryChartSlice } from '../domain/dashboard.types'

const props = defineProps<{
  slices: readonly CategoryChartSlice[]
  totalExpense: number
  hideAmounts: boolean
}>()

const activeSliceId = ref<string | null>(null)

const RADIUS = 54
const STROKE_WIDTH = 18
const CIRCUMFERENCE = 2 * Math.PI * RADIUS

const hasData = computed(() => props.slices.length > 0 && props.totalExpense > 0)

interface DonutSegment {
  slice: CategoryChartSlice
  dashLength: number
  dashGap: number
  dashOffset: number
}

const segments = computed<DonutSegment[]>(() => {
  if (!hasData.value) return []

  let accumulatedLength = 0
  return props.slices.map((slice) => {
    const ratio = Math.max(0, Math.min(1, slice.amount / props.totalExpense))
    const length = ratio * CIRCUMFERENCE
    const segment: DonutSegment = {
      slice,
      dashLength: length,
      dashGap: Math.max(0, CIRCUMFERENCE - length),
      dashOffset: -accumulatedLength,
    }
    accumulatedLength += length
    return segment
  })
})

const activeSlice = computed<CategoryChartSlice | null>(() => {
  if (!activeSliceId.value) return null
  return props.slices.find((s) => s.categoryId === activeSliceId.value) ?? null
})

function displayAmount(amount: number): string {
  return props.hideAmounts ? 'Rp••••••' : formatIDR(amount)
}

function toggleSlice(categoryId: string): void {
  activeSliceId.value = activeSliceId.value === categoryId ? null : categoryId
}
</script>

<template>
  <!-- Edge Case E2: Total expense Rp0 -> clean empty message, never NaN -->
  <div
    v-if="!hasData"
    class="flex flex-col items-center justify-center gap-2 rounded-lg border border-dashed border-border bg-muted/40 px-4 py-7 text-center"
  >
    <PieChart class="h-6 w-6 text-muted-foreground" :stroke-width="1.75" />
    <p class="text-sm font-medium text-muted-foreground">
      Belum ada pengeluaran bulan ini
    </p>
  </div>

  <!-- Flat Solid SVG Donut Chart + Legend -->
  <div v-else class="flex flex-col items-center gap-5 sm:flex-row sm:items-center">
    <!-- Donut SVG -->
    <div class="relative flex h-36 w-36 shrink-0 items-center justify-center">
      <svg
        viewBox="0 0 140 140"
        class="h-full w-full -rotate-90"
        role="img"
        aria-label="Komposisi pengeluaran per kategori bulan ini"
      >
        <circle
          cx="70"
          cy="70"
          :r="RADIUS"
          fill="none"
          stroke="var(--muted)"
          :stroke-width="STROKE_WIDTH"
        />
        <circle
          v-for="seg in segments"
          :key="seg.slice.categoryId"
          cx="70"
          cy="70"
          :r="RADIUS"
          fill="none"
          :stroke="seg.slice.color"
          :stroke-width="activeSliceId === seg.slice.categoryId ? STROKE_WIDTH + 3 : STROKE_WIDTH"
          :stroke-dasharray="`${seg.dashLength} ${seg.dashGap}`"
          :stroke-dashoffset="seg.dashOffset"
          :opacity="activeSliceId && activeSliceId !== seg.slice.categoryId ? 0.35 : 1"
          class="cursor-pointer transition-all duration-150"
          @mouseenter="activeSliceId = seg.slice.categoryId"
          @mouseleave="activeSliceId = null"
          @click="toggleSlice(seg.slice.categoryId)"
        />
      </svg>

      <!-- Center Readout -->
      <div class="pointer-events-none absolute inset-0 flex flex-col items-center justify-center px-3 text-center">
        <template v-if="activeSlice">
          <span class="max-w-full truncate text-[11px] font-medium text-muted-foreground">
            {{ activeSlice.name }}
          </span>
          <span class="text-sm font-semibold text-foreground tabular-nums">
            {{ activeSlice.percent }}%
          </span>
        </template>
        <template v-else>
          <span class="text-[11px] font-medium text-muted-foreground">
            Total Keluar
          </span>
          <span class="text-xs font-semibold text-foreground tabular-nums">
            {{ displayAmount(totalExpense) }}
          </span>
        </template>
      </div>
    </div>

    <!-- Clean Vertical Legend -->
    <ul class="w-full flex-1 space-y-2">
      <li
        v-for="slice in slices"
        :key="slice.categoryId"
      >
        <button
          type="button"
          :class="[
            'flex w-full items-center justify-between gap-2 rounded-lg px-2 py-1.5 text-left transition-colors cursor-pointer',
            activeSliceId === slice.categoryId ? 'bg-muted' : 'hover:bg-muted/60',
          ]"
          @mouseenter="activeSliceId = slice.categoryId"
          @mouseleave="activeSliceId = null"
          @click="toggleSlice(slice.categoryId)"
        >
          <div class="flex min-w-0 items-center gap-2">
            <span
              class="h-2.5 w-2.5 shrink-0 rounded-full"
              :style="{ backgroundColor: slice.color }"
              aria-hidden="true"
            />
            <span class="truncate text-xs font-medium text-foreground">
              {{ slice.name }}
            </span>
          </div>
          <div class="flex shrink-0 items-center gap-2 text-xs tabular-nums">
            <span class="font-semibold text-foreground">
              {{ displayAmount(slice.amount) }}
            </span>
            <span class="w-10 text-right text-muted-foreground">
              {{ slice.percent }}%
            </span>
          </div>
        </button>
      </li>
    </ul>
  </div>
</template>
