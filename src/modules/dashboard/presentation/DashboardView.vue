<script setup lang="ts">
import { onMounted, ref, watch } from 'vue'
import { Plus } from 'lucide-vue-next'
import { useAuthStore } from '@/modules/auth'
import { Button } from '@/shared/components/ui/button'
import { Card, CardContent } from '@/shared/components/ui/card'
import { Skeleton } from '@/shared/components/ui/skeleton'
import { useDashboardSummary } from '../application/useDashboardSummary'
import AccountsStripCard from './AccountsStripCard.vue'
import BudgetSnapshotCard from './BudgetSnapshotCard.vue'
import CashflowOverviewCard from './CashflowOverviewCard.vue'
import GoalDailyGuidanceCard from './GoalDailyGuidanceCard.vue'
import HeroBalanceCard from './HeroBalanceCard.vue'
import RecentTransactionsCard from './RecentTransactionsCard.vue'

const authStore = useAuthStore()
const dashboard = useDashboardSummary()

const hideBalances = ref(false)

function togglePrivacy(): void {
  hideBalances.value = !hideBalances.value
}

onMounted(() => {
  dashboard.subscribeAll()
})

watch(
  () => authStore.uid,
  (uid) => {
    if (uid) {
      dashboard.subscribeAll(uid)
    }
  },
)
</script>

<template>
  <section class="space-y-5">
    <!-- Page Header -->
    <header class="flex flex-wrap items-center justify-between gap-3">
      <div class="space-y-0.5">
        <h1 class="text-2xl font-semibold tracking-tight text-foreground">
          Halo, {{ dashboard.greetingName.value }}
        </h1>
        <p class="text-sm text-muted-foreground">
          Ringkasan keuanganmu untuk
          <span class="font-medium capitalize text-foreground">
            {{ dashboard.currentMonthLabel.value }}
          </span>
        </p>
      </div>

      <Button
        type="button"
        class="hidden md:inline-flex"
        @click="dashboard.openQuickAdd()"
      >
        <Plus class="h-4 w-4" :stroke-width="2" />
        <span>Catat Transaksi</span>
      </Button>
    </header>

    <!-- Initial Loading Skeletons -->
    <div
      v-if="dashboard.isInitialLoading.value"
      class="grid grid-cols-1 gap-4 md:gap-5 lg:grid-cols-12"
      aria-busy="true"
      aria-label="Memuat ringkasan dashboard"
    >
      <Card class="lg:col-span-7">
        <CardContent class="space-y-4 p-5 sm:p-6">
          <Skeleton class="h-4 w-44" />
          <Skeleton class="h-10 w-56" />
          <div class="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <Skeleton class="h-20 w-full rounded-lg" />
            <Skeleton class="h-20 w-full rounded-lg" />
          </div>
        </CardContent>
      </Card>

      <Card class="lg:col-span-5">
        <CardContent class="space-y-4 p-5 sm:p-6">
          <Skeleton class="h-4 w-36" />
          <Skeleton class="h-6 w-48" />
          <Skeleton class="h-2.5 w-full rounded-full" />
          <Skeleton class="h-20 w-full rounded-lg" />
        </CardContent>
      </Card>

      <Card class="lg:col-span-7">
        <CardContent class="space-y-4 p-5 sm:p-6">
          <Skeleton class="h-5 w-40" />
          <div class="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <Skeleton class="h-16 w-full rounded-lg" />
            <Skeleton class="h-16 w-full rounded-lg" />
            <Skeleton class="h-16 w-full rounded-lg" />
          </div>
          <Skeleton class="h-36 w-full rounded-lg" />
        </CardContent>
      </Card>

      <Card class="lg:col-span-5">
        <CardContent class="space-y-4 p-5 sm:p-6">
          <Skeleton class="h-5 w-36" />
          <Skeleton class="h-20 w-full rounded-lg" />
          <Skeleton class="h-12 w-full rounded-lg" />
          <Skeleton class="h-12 w-full rounded-lg" />
        </CardContent>
      </Card>
    </div>

    <!-- Responsive Bento Grid
      Mobile (1-col priority order):
        1. HeroBalanceCard
        2. GoalDailyGuidanceCard
        3. AccountsStripCard
        4. CashflowOverviewCard
        5. BudgetSnapshotCard
        6. RecentTransactionsCard
      Desktop (12-col Bento Grid):
        Row 1: HeroBalanceCard (7) + GoalDailyGuidanceCard (5)
        Row 2: CashflowOverviewCard (7) + BudgetSnapshotCard (5)
        Row 3: AccountsStripCard (5) + RecentTransactionsCard (7)
    -->
    <div v-else class="grid grid-cols-1 gap-4 md:gap-5 lg:grid-cols-12">
      <div class="order-1 lg:order-1 lg:col-span-7">
        <HeroBalanceCard
          :summary="dashboard.portfolioSummary.value"
          :account-count="dashboard.activeAccounts.value.length"
          :hide-amounts="hideBalances"
          @toggle-privacy="togglePrivacy"
        />
      </div>

      <div class="order-2 lg:order-2 lg:col-span-5">
        <GoalDailyGuidanceCard
          :primary-goal="dashboard.primaryGoal.value"
          :today-spending-guard="dashboard.todaySpendingGuard.value"
          :hide-amounts="hideBalances"
        />
      </div>

      <div class="order-3 lg:order-5 lg:col-span-5">
        <AccountsStripCard
          :accounts="dashboard.activeAccounts.value"
          :hide-amounts="hideBalances"
        />
      </div>

      <div class="order-4 lg:order-3 lg:col-span-7">
        <CashflowOverviewCard
          :cashflow="dashboard.monthlyCashflow.value"
          :month-label="dashboard.currentMonthLabel.value"
          :expense-slices="dashboard.expenseSlices.value"
          :hide-amounts="hideBalances"
          @quick-add="dashboard.openQuickAdd()"
        />
      </div>

      <div class="order-5 lg:order-4 lg:col-span-5">
        <BudgetSnapshotCard
          :overview="dashboard.budgetOverview.value"
          :top-items="dashboard.topBudgetItems.value"
          :hide-amounts="hideBalances"
        />
      </div>

      <div class="order-6 lg:order-6 lg:col-span-7">
        <RecentTransactionsCard
          :transactions="dashboard.recentTransactions.value"
          :account-map="dashboard.accountMap.value"
          :category-map="dashboard.categoryMap.value"
          :hide-amounts="hideBalances"
          @quick-add="dashboard.openQuickAdd()"
        />
      </div>
    </div>
  </section>
</template>
