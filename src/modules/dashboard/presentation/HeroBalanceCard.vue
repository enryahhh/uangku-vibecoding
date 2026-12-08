<script setup lang="ts">
import { computed } from 'vue'
import { RouterLink } from 'vue-router'
import {
  AlertTriangle,
  Eye,
  EyeOff,
  Lock,
  Plus,
  ShieldCheck,
  Wallet,
} from 'lucide-vue-next'
import type { PortfolioSummary } from '@/modules/accounts'
import { Alert, AlertDescription, AlertTitle } from '@/shared/components/ui/alert'
import { Badge } from '@/shared/components/ui/badge'
import { Button } from '@/shared/components/ui/button'
import { Card, CardContent } from '@/shared/components/ui/card'
import { formatIDR } from '@/shared/utils/currency'

const props = defineProps<{
  summary: PortfolioSummary
  accountCount: number
  hideAmounts: boolean
}>()

const emit = defineEmits<{
  togglePrivacy: []
}>()

const hasAccounts = computed(() => props.accountCount > 0)
const isNegativeSafe = computed(() => props.summary.totalSafeToSpend < 0)

function displayAmount(amount: number): string {
  return props.hideAmounts ? 'Rp••••••' : formatIDR(amount)
}
</script>

<template>
  <Card class="h-full">
    <CardContent class="flex h-full flex-col justify-between gap-5 p-5 sm:p-6">
      <!-- Empty State (E1) -->
      <div
        v-if="!hasAccounts"
        class="flex flex-1 flex-col items-start justify-center gap-3 py-2"
      >
        <div
          class="flex h-11 w-11 items-center justify-center rounded-xl border border-primary-soft-border bg-primary-soft text-primary"
        >
          <Wallet class="h-5 w-5" :stroke-width="1.75" />
        </div>
        <div class="space-y-1">
          <h2 class="text-base font-semibold text-foreground">
            Mulai pantau Saldo Aman Dipakai
          </h2>
          <p class="max-w-md text-sm text-muted-foreground">
            Tambahkan akun bank, e-wallet, atau tunai pertamamu agar UangKu bisa menghitung berapa dana yang benar-benar aman dipakai.
          </p>
        </div>
        <Button as-child size="sm" class="mt-1">
          <RouterLink to="/accounts">
            <Plus class="h-4 w-4" :stroke-width="1.75" />
            <span>Tambah Akun</span>
          </RouterLink>
        </Button>
      </div>

      <!-- Populated Hero Balance -->
      <template v-else>
        <div class="space-y-3">
          <div class="flex items-start justify-between gap-2">
            <div class="space-y-1">
              <div class="flex flex-wrap items-center gap-2">
                <span class="text-xs font-medium text-muted-foreground">
                  Saldo Aman Dipakai (Safe-to-Spend)
                </span>
                <Badge
                  v-if="summary.hasDeficitAccount"
                  variant="destructive"
                  class="gap-1"
                >
                  <AlertTriangle class="h-3 w-3" :stroke-width="1.75" />
                  <span>Defisit Sisihan</span>
                </Badge>
                <Badge v-else variant="primarySoft" class="gap-1">
                  <ShieldCheck class="h-3 w-3" :stroke-width="1.75" />
                  <span>{{ accountCount }} Akun Aktif</span>
                </Badge>
              </div>
              <p
                :class="[
                  'text-3xl sm:text-4xl font-semibold tracking-tight tabular-nums',
                  isNegativeSafe ? 'text-destructive' : 'text-primary',
                ]"
              >
                {{ displayAmount(summary.totalSafeToSpend) }}
              </p>
            </div>

            <button
              type="button"
              class="flex min-h-11 min-w-11 shrink-0 items-center justify-center rounded-lg border border-border bg-card text-muted-foreground transition-colors hover:bg-muted hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring cursor-pointer"
              :aria-label="hideAmounts ? 'Tampilkan nominal saldo' : 'Sembunyikan nominal saldo'"
              :aria-pressed="hideAmounts"
              @click="emit('togglePrivacy')"
            >
              <EyeOff v-if="hideAmounts" class="h-4 w-4" :stroke-width="1.75" />
              <Eye v-else class="h-4 w-4" :stroke-width="1.75" />
            </button>
          </div>

          <Alert v-if="summary.hasDeficitAccount" variant="destructive">
            <AlertTriangle class="mt-0.5 h-4 w-4 shrink-0" :stroke-width="1.75" />
            <div>
              <AlertTitle>Ada akun yang memakai dana disisihkan</AlertTitle>
              <AlertDescription class="mt-0.5 text-xs">
                Saldo aktual pada salah satu akun lebih kecil dari dana yang disisihkan. Periksa halaman Akun &amp; Sisihan untuk menyesuaikan.
              </AlertDescription>
            </div>
          </Alert>
        </div>

        <!-- 2 Flat Solid Sub-Metrics -->
        <div class="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <div class="rounded-lg border border-border bg-muted/60 p-3.5">
            <div class="flex items-center gap-1.5 text-muted-foreground">
              <Wallet class="h-4 w-4 shrink-0" :stroke-width="1.75" />
              <span class="text-xs font-medium">Total Saldo Semua Akun</span>
            </div>
            <p class="mt-1.5 text-xl font-semibold tracking-tight text-foreground tabular-nums">
              {{ displayAmount(summary.totalBalance) }}
            </p>
          </div>

          <div class="rounded-lg border border-earmark-soft-border bg-earmark-soft p-3.5">
            <div class="flex items-center gap-1.5 text-earmark">
              <Lock class="h-4 w-4 shrink-0" :stroke-width="1.75" />
              <span class="text-xs font-medium">Total Dana Disisihkan</span>
            </div>
            <p class="mt-1.5 text-xl font-semibold tracking-tight text-earmark tabular-nums">
              {{ displayAmount(summary.totalEarmarked) }}
            </p>
          </div>
        </div>
      </template>
    </CardContent>
  </Card>
</template>
