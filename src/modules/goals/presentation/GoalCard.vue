<script setup lang="ts">
import { computed } from 'vue'
import {
  ArrowRight,
  Calendar,
  CheckCircle2,
  MoreHorizontal,
  PauseCircle,
  Pencil,
  PiggyBank,
  PlayCircle,
  SlidersHorizontal,
  Trash2,
} from 'lucide-vue-next'
import { Badge } from '@/shared/components/ui/badge'
import { Button } from '@/shared/components/ui/button'
import { Card, CardContent } from '@/shared/components/ui/card'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/shared/components/ui/dropdown-menu'
import { Progress } from '@/shared/components/ui/progress'
import { formatIDR } from '@/shared/utils/currency'
import type { GoalStatus, GoalWithProgress } from '../domain/goal.types'
import {
  FEASIBILITY_META,
  GOAL_STATUS_META,
  formatGoalShortDate,
  formatRemainingDaysLabel,
} from './goalStatusMeta'

const props = defineProps<{
  item: GoalWithProgress
  isSubmitting?: boolean
}>()

const emit = defineEmits<{
  open: [goalId: string]
  edit: [item: GoalWithProgress]
  updateStatus: [payload: { goalId: string; status: GoalStatus }]
  delete: [item: GoalWithProgress]
}>()

const feasibilityMeta = computed(() => FEASIBILITY_META[props.item.simulation.feasibility])

const badgeInfo = computed(() => {
  if (props.item.goal.status === 'completed') {
    return {
      label: GOAL_STATUS_META.completed.label,
      variant: GOAL_STATUS_META.completed.badgeVariant,
    }
  }
  if (props.item.goal.status === 'paused') {
    return {
      label: GOAL_STATUS_META.paused.label,
      variant: GOAL_STATUS_META.paused.badgeVariant,
    }
  }
  return {
    label: feasibilityMeta.value.label,
    variant: feasibilityMeta.value.badgeVariant,
  }
})

const progressIndicatorClass = computed(() => {
  if (props.item.goal.status === 'completed') {
    return 'bg-primary'
  }
  if (props.item.goal.status === 'paused') {
    return 'bg-muted-foreground/50'
  }
  return feasibilityMeta.value.progressClass
})

const remainingDaysLabel = computed(() =>
  formatRemainingDaysLabel(props.item.simulation.remainingDays),
)

const hasAppliedStrategy = computed(
  () =>
    props.item.goal.customDailyExpenseCap !== undefined ||
    props.item.goal.customDailyIncomeTarget !== undefined,
)
</script>

<template>
  <Card
    class="transition-colors hover:border-primary/40"
    :class="item.goal.status === 'paused' ? 'opacity-85' : ''"
  >
    <CardContent class="flex h-full flex-col justify-between gap-4 p-5">
      <div class="space-y-4">
        <!-- Top Row: Title + Badge + Menu -->
        <div class="flex items-start justify-between gap-2">
          <button
            type="button"
            class="min-w-0 flex-1 text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring rounded-lg cursor-pointer"
            @click="emit('open', item.goal.id)"
          >
            <div class="flex flex-wrap items-center gap-2">
              <h2 class="truncate text-base font-semibold text-foreground">
                {{ item.goal.name }}
              </h2>
              <Badge :variant="badgeInfo.variant">
                {{ badgeInfo.label }}
              </Badge>
            </div>
            <div class="mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-muted-foreground tabular-nums">
              <span class="inline-flex items-center gap-1">
                <Calendar class="h-3.5 w-3.5 shrink-0" :stroke-width="1.75" />
                <span>Target {{ formatGoalShortDate(item.goal.targetDate) }}</span>
              </span>
              <span
                v-if="item.goal.status !== 'completed'"
                :class="
                  item.simulation.remainingDays <= 0 && item.simulation.remainingTarget > 0
                    ? 'font-medium text-destructive'
                    : ''
                "
              >
                {{ remainingDaysLabel }}
              </span>
            </div>
          </button>

          <DropdownMenu>
            <DropdownMenuTrigger as-child>
              <button
                type="button"
                aria-label="Aksi goal"
                :disabled="isSubmitting"
                class="inline-flex min-h-11 min-w-11 shrink-0 items-center justify-center rounded-lg text-muted-foreground transition-colors hover:bg-muted hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring cursor-pointer"
              >
                <MoreHorizontal class="h-4 w-4" :stroke-width="1.75" />
              </button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" class="w-48">
              <DropdownMenuItem @select="emit('open', item.goal.id)">
                <SlidersHorizontal class="h-4 w-4" :stroke-width="1.75" />
                <span>Buka Simulator</span>
              </DropdownMenuItem>
              <DropdownMenuItem @select="emit('edit', item)">
                <Pencil class="h-4 w-4" :stroke-width="1.75" />
                <span>Edit Goal</span>
              </DropdownMenuItem>
              <DropdownMenuSeparator />
              <DropdownMenuItem
                v-if="item.goal.status !== 'completed'"
                @select="emit('updateStatus', { goalId: item.goal.id, status: 'completed' })"
              >
                <CheckCircle2 class="h-4 w-4 text-primary" :stroke-width="1.75" />
                <span>Tandai Selesai</span>
              </DropdownMenuItem>
              <DropdownMenuItem
                v-if="item.goal.status === 'active'"
                @select="emit('updateStatus', { goalId: item.goal.id, status: 'paused' })"
              >
                <PauseCircle class="h-4 w-4" :stroke-width="1.75" />
                <span>Jeda Goal</span>
              </DropdownMenuItem>
              <DropdownMenuItem
                v-if="item.goal.status !== 'active'"
                @select="emit('updateStatus', { goalId: item.goal.id, status: 'active' })"
              >
                <PlayCircle class="h-4 w-4 text-primary" :stroke-width="1.75" />
                <span>Aktifkan Kembali</span>
              </DropdownMenuItem>
              <DropdownMenuSeparator />
              <DropdownMenuItem
                class="text-destructive focus:bg-destructive-soft focus:text-destructive"
                @select="emit('delete', item)"
              >
                <Trash2 class="h-4 w-4" :stroke-width="1.75" />
                <span>Hapus Goal</span>
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        </div>

        <!-- Progress Section -->
        <div class="space-y-2">
          <div class="flex items-baseline justify-between gap-2 tabular-nums">
            <div class="min-w-0">
              <p class="text-xl font-semibold tracking-tight text-foreground">
                {{ formatIDR(item.currentSavedAmount) }}
              </p>
              <p class="text-xs text-muted-foreground">
                dari target {{ formatIDR(item.goal.targetAmount) }}
              </p>
            </div>
            <span class="shrink-0 text-sm font-semibold text-foreground">
              {{ item.simulation.progressPercent }}%
            </span>
          </div>

          <Progress
            :model-value="item.simulation.progressPercent"
            :max="100"
            :indicator-class="progressIndicatorClass"
          />

          <div class="flex flex-wrap items-center justify-between gap-2 text-xs tabular-nums">
            <span class="text-muted-foreground">
              <template v-if="item.simulation.remainingTarget === 0">
                Dana target sudah terpenuhi sepenuhnya
              </template>
              <template v-else>
                Kurang
                <span class="font-medium text-foreground">
                  {{ formatIDR(item.simulation.remainingTarget) }}
                </span>
              </template>
            </span>

            <span
              v-if="item.goal.status === 'active' && item.simulation.remainingTarget > 0"
              class="font-medium text-foreground"
            >
              Perlu {{ formatIDR(item.simulation.requiredDailySaving) }}/hari
            </span>
          </div>
        </div>

        <!-- Metadata Pills (Linked Earmarks & Applied Daily Target) -->
        <div
          v-if="item.goal.linkedEarmarkIds.length > 0 || hasAppliedStrategy"
          class="flex flex-wrap gap-1.5"
        >
          <span
            v-if="item.goal.linkedEarmarkIds.length > 0"
            class="inline-flex items-center gap-1 rounded-full border border-earmark-soft-border bg-earmark-soft px-2.5 py-0.5 text-xs font-medium text-earmark tabular-nums"
          >
            <PiggyBank class="h-3 w-3 shrink-0" :stroke-width="1.75" />
            <span>
              {{ item.goal.linkedEarmarkIds.length }} Dana Disisihkan ({{
                formatIDR(item.linkedEarmarksTotal)
              }})
            </span>
          </span>

          <span
            v-if="item.goal.customDailyExpenseCap !== undefined"
            class="inline-flex items-center gap-1 rounded-full border border-primary-soft-border bg-primary-soft px-2.5 py-0.5 text-xs font-medium text-primary-soft-foreground tabular-nums"
          >
            <span>Batas maks {{ formatIDR(item.goal.customDailyExpenseCap) }}/hari</span>
          </span>
        </div>
      </div>

      <!-- Card Footer CTA -->
      <div class="pt-1">
        <Button
          type="button"
          variant="outline"
          class="w-full justify-between"
          @click="emit('open', item.goal.id)"
        >
          <span>
            {{
              item.goal.status === 'completed'
                ? 'Lihat Detail Goal'
                : 'Simulasikan Rencana Aksi'
            }}
          </span>
          <ArrowRight class="h-4 w-4" :stroke-width="1.75" />
        </Button>
      </div>
    </CardContent>
  </Card>
</template>
