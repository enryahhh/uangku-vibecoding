<script setup lang="ts">
import { computed, type Component } from 'vue'
import { RouterLink } from 'vue-router'
import {
  ArrowRight,
  Banknote,
  CreditCard,
  Landmark,
  PiggyBank,
  Plus,
  Smartphone,
  Wallet,
} from 'lucide-vue-next'
import { ACCOUNT_TYPE_META } from '@/modules/accounts'
import { Badge } from '@/shared/components/ui/badge'
import { Button } from '@/shared/components/ui/button'
import { Card, CardContent } from '@/shared/components/ui/card'
import { formatIDR } from '@/shared/utils/currency'
import type { DashboardAccountItem } from '../application/useDashboardSummary'

const props = defineProps<{
  accounts: readonly DashboardAccountItem[]
  hideAmounts: boolean
}>()

const ICON_MAP: Record<string, Component> = {
  Landmark,
  Smartphone,
  Banknote,
  PiggyBank,
  Wallet,
  CreditCard,
}

const hasAccounts = computed(() => props.accounts.length > 0)

function resolveAccountIcon(iconName: string): Component {
  return ICON_MAP[iconName] ?? Wallet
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
          <h2 class="text-base font-semibold text-foreground">Daftar Akun</h2>
          <p class="text-xs text-muted-foreground">
            Saldo aktual &amp; Safe-to-Spend tiap platform
          </p>
        </div>
        <RouterLink
          to="/accounts"
          class="inline-flex min-h-11 items-center gap-1 rounded-lg px-2 text-xs font-medium text-primary hover:bg-primary-soft transition-colors"
        >
          <span>Kelola</span>
          <ArrowRight class="h-3.5 w-3.5" :stroke-width="1.75" />
        </RouterLink>
      </div>

      <!-- Empty State (E1) -->
      <div
        v-if="!hasAccounts"
        class="flex flex-1 flex-col items-start justify-center gap-2.5 rounded-lg border border-dashed border-border bg-muted/40 p-4"
      >
        <p class="text-sm font-medium text-foreground">Belum ada akun terdaftar</p>
        <p class="text-xs text-muted-foreground">
          Catat akun bank, e-wallet, atau tunai agar saldo terpantau di satu tempat.
        </p>
        <Button as-child variant="outline" size="sm" class="mt-1">
          <RouterLink to="/accounts">
            <Plus class="h-4 w-4" :stroke-width="1.75" />
            <span>Tambah Akun</span>
          </RouterLink>
        </Button>
      </div>

      <!-- Mobile Horizontal Scroll Strip -> Desktop Compact List -->
      <div
        v-else
        class="flex gap-3 overflow-x-auto pb-1 snap-x snap-mandatory lg:flex-col lg:overflow-x-visible lg:pb-0"
      >
        <RouterLink
          v-for="item in accounts"
          :key="item.account.id"
          to="/accounts"
          class="flex w-56 shrink-0 snap-start flex-col justify-between gap-2.5 rounded-lg border border-border bg-muted/40 p-3.5 transition-colors hover:border-primary/40 hover:bg-muted/70 lg:w-full lg:flex-row lg:items-center"
        >
          <div class="flex min-w-0 items-center gap-2.5">
            <div
              class="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-border bg-card text-foreground"
            >
              <component
                :is="resolveAccountIcon(item.account.icon)"
                class="h-4 w-4"
                :stroke-width="1.75"
              />
            </div>
            <div class="min-w-0">
              <p class="truncate text-sm font-medium text-foreground">
                {{ item.account.name }}
              </p>
              <Badge variant="secondary" class="mt-0.5 px-1.5 py-0 text-[11px]">
                {{ ACCOUNT_TYPE_META[item.account.type].label }}
              </Badge>
            </div>
          </div>

          <div class="space-y-0.5 lg:text-right">
            <p class="text-sm font-semibold text-foreground tabular-nums">
              {{ displayAmount(item.account.balance) }}
            </p>
            <p
              :class="[
                'text-xs tabular-nums',
                item.isDeficit ? 'font-medium text-destructive' : 'text-primary',
              ]"
            >
              Aman: {{ displayAmount(item.safeToSpend) }}
            </p>
          </div>
        </RouterLink>
      </div>
    </CardContent>
  </Card>
</template>
