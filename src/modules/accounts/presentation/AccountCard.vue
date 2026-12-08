<script setup lang="ts">
import { computed, type Component } from 'vue'
import {
  AlertTriangle,
  Archive,
  ArchiveRestore,
  ArrowDownLeft,
  ArrowUpRight,
  Banknote,
  CreditCard,
  Landmark,
  MoreVertical,
  Pencil,
  PiggyBank,
  Plus,
  ShieldCheck,
  Smartphone,
  Trash2,
  Wallet,
} from 'lucide-vue-next'
import { ACCOUNT_TYPE_META, type Account } from '../domain/account.types'
import type { Earmark } from '../domain/earmark.types'
import { calculateAccountDeficit, calculateSafeToSpend } from '../domain/safeToSpend'
import { Alert, AlertDescription } from '@/shared/components/ui/alert'
import { Badge } from '@/shared/components/ui/badge'
import { Button } from '@/shared/components/ui/button'
import { Card, CardContent, CardHeader } from '@/shared/components/ui/card'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/shared/components/ui/dropdown-menu'
import { Progress } from '@/shared/components/ui/progress'
import { Separator } from '@/shared/components/ui/separator'
import { formatIDR } from '@/shared/utils/currency'

const props = defineProps<{
  account: Account
  earmarks: Earmark[]
  isSubmitting?: boolean
}>()

const emit = defineEmits<{
  editAccount: [account: Account]
  archiveAccount: [account: Account]
  unarchiveAccount: [account: Account]
  createEarmark: [account: Account]
  editEarmark: [account: Account, earmark: Earmark]
  topUpEarmark: [account: Account, earmark: Earmark]
  withdrawEarmark: [account: Account, earmark: Earmark]
  deleteEarmark: [account: Account, earmark: Earmark]
}>()

const ICON_MAP: Record<string, Component> = {
  Landmark,
  Smartphone,
  Banknote,
  PiggyBank,
  Wallet,
  CreditCard,
}

const accountIcon = computed<Component>(() => ICON_MAP[props.account.icon] ?? Wallet)
const typeLabel = computed(() => ACCOUNT_TYPE_META[props.account.type].label)

const safeToSpend = computed(() =>
  calculateSafeToSpend(props.account.balance, props.account.earmarkedTotal),
)
const deficit = computed(() =>
  calculateAccountDeficit(props.account.balance, props.account.earmarkedTotal),
)
const isDeficit = computed(() => deficit.value > 0)

const earmarkedPercent = computed(() => {
  if (isDeficit.value) return 100
  if (props.account.balance <= 0) return 0
  return Math.min(100, Math.max(0, Math.round((props.account.earmarkedTotal / props.account.balance) * 100)))
})

const safePercent = computed(() => {
  if (isDeficit.value || props.account.balance <= 0) return 0
  return Math.max(0, 100 - earmarkedPercent.value)
})

function earmarkProgress(earmark: Earmark): number {
  if (!earmark.targetAmount || earmark.targetAmount <= 0) return 0
  return Math.min(100, Math.round((earmark.amount / earmark.targetAmount) * 100))
}
</script>

<template>
  <Card
    :class="[
      'flex flex-col transition-colors',
      account.isArchived ? 'opacity-80 bg-muted/40' : 'bg-card',
      isDeficit ? 'border-destructive-soft-border' : 'border-border',
    ]"
  >
    <CardHeader class="pb-3">
      <div class="flex items-start justify-between gap-3">
        <div class="flex items-start gap-3 min-w-0">
          <div
            class="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-border bg-muted text-foreground"
            :style="{ color: account.color }"
          >
            <component :is="accountIcon" class="h-5 w-5" :stroke-width="1.75" />
          </div>
          <div class="min-w-0">
            <div class="flex flex-wrap items-center gap-1.5">
              <h3 class="truncate text-base font-semibold text-foreground">
                {{ account.name }}
              </h3>
              <Badge variant="secondary">{{ typeLabel }}</Badge>
              <Badge v-if="account.isArchived" variant="outline">Diarsipkan</Badge>
            </div>
            <p class="mt-0.5 text-xs text-muted-foreground">
              Saldo Aktual
            </p>
            <p class="text-xl font-semibold tracking-tight text-foreground tabular-nums">
              {{ formatIDR(account.balance) }}
            </p>
          </div>
        </div>

        <DropdownMenu>
          <DropdownMenuTrigger as-child>
            <Button
              type="button"
              variant="ghost"
              size="icon"
              aria-label="Opsi akun"
              :disabled="isSubmitting"
            >
              <MoreVertical class="h-4 w-4 text-muted-foreground" :stroke-width="1.75" />
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end">
            <DropdownMenuItem @select="emit('editAccount', account)">
              <Pencil class="h-4 w-4" :stroke-width="1.75" />
              <span>Edit Akun</span>
            </DropdownMenuItem>
            <DropdownMenuSeparator />
            <DropdownMenuItem
              v-if="!account.isArchived"
              class="text-destructive focus:bg-destructive-soft focus:text-destructive"
              @select="emit('archiveAccount', account)"
            >
              <Archive class="h-4 w-4" :stroke-width="1.75" />
              <span>Arsipkan Akun</span>
            </DropdownMenuItem>
            <DropdownMenuItem
              v-else
              class="text-primary focus:bg-primary-soft focus:text-primary"
              @select="emit('unarchiveAccount', account)"
            >
              <ArchiveRestore class="h-4 w-4" :stroke-width="1.75" />
              <span>Aktifkan Kembali</span>
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      </div>
    </CardHeader>

    <CardContent class="flex flex-1 flex-col gap-4 pt-0">
      <!-- Deficit Badge & Alert (Edge Case E2) -->
      <div v-if="isDeficit" class="space-y-2">
        <Badge variant="destructive" class="tabular-nums">
          <AlertTriangle class="h-3.5 w-3.5" :stroke-width="1.75" />
          <span>Dana Sisihan Terpakai {{ formatIDR(deficit) }}</span>
        </Badge>
        <Alert variant="destructive">
          <AlertTriangle class="mt-0.5 h-4 w-4 shrink-0" :stroke-width="1.75" />
          <AlertDescription class="tabular-nums">
            {{ formatIDR(deficit) }} dari dana disisihkan sedang terpakai. Tambahkan saldo atau cairkan sebagian dana sisihan untuk menormalkan akun ini.
          </AlertDescription>
        </Alert>
      </div>

      <!-- Segmented Balance Breakdown (Flat 2-Segment Bar) -->
      <div class="space-y-2.5">
        <div class="grid grid-cols-2 gap-2.5">
          <div
            :class="[
              'rounded-lg border px-3 py-2',
              isDeficit
                ? 'border-destructive-soft-border bg-destructive-soft'
                : 'border-primary-soft-border bg-primary-soft',
            ]"
          >
            <p
              :class="[
                'text-xs font-medium',
                isDeficit ? 'text-destructive' : 'text-primary-soft-foreground',
              ]"
            >
              Safe-to-Spend
            </p>
            <p
              :class="[
                'mt-0.5 text-sm font-semibold tabular-nums',
                isDeficit ? 'text-destructive' : 'text-primary',
              ]"
            >
              {{ formatIDR(safeToSpend) }}
            </p>
          </div>

          <div class="rounded-lg border border-earmark-soft-border bg-earmark-soft px-3 py-2">
            <p class="text-xs font-medium text-earmark">
              Dana Disisihkan
            </p>
            <p class="mt-0.5 text-sm font-semibold text-earmark tabular-nums">
              {{ formatIDR(account.earmarkedTotal) }}
            </p>
          </div>
        </div>

        <!-- 2-Segment Flat Bar: Slate Blue (Earmarked) + Forest Green (Safe-to-Spend) -->
        <div class="space-y-1">
          <div
            class="flex h-2 w-full overflow-hidden rounded-full bg-muted"
            role="img"
            :aria-label="`Proporsi saldo: ${earmarkedPercent}% disisihkan, ${safePercent}% aman dipakai`"
          >
            <template v-if="isDeficit">
              <div class="h-full w-full bg-destructive" />
            </template>
            <template v-else-if="account.balance > 0">
              <div
                v-if="earmarkedPercent > 0"
                class="h-full bg-earmark transition-all duration-200"
                :style="{ width: `${earmarkedPercent}%` }"
              />
              <div
                v-if="safePercent > 0"
                class="h-full bg-primary transition-all duration-200"
                :style="{ width: `${safePercent}%` }"
              />
            </template>
          </div>
          <div class="flex items-center justify-between text-xs text-muted-foreground tabular-nums">
            <span class="inline-flex items-center gap-1.5">
              <span class="h-2 w-2 rounded-full bg-earmark" />
              Disisihkan {{ earmarkedPercent }}%
            </span>
            <span class="inline-flex items-center gap-1.5">
              <span class="h-2 w-2 rounded-full bg-primary" />
              Aman {{ safePercent }}%
            </span>
          </div>
        </div>
      </div>

      <Separator />

      <!-- Earmarks Sub-list -->
      <div class="flex flex-1 flex-col gap-2.5">
        <div class="flex items-center justify-between gap-2">
          <div class="flex items-center gap-1.5">
            <ShieldCheck class="h-4 w-4 text-earmark" :stroke-width="1.75" />
            <span class="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
              Pos Dana Disisihkan
            </span>
            <Badge v-if="earmarks.length > 0" variant="earmark" class="tabular-nums">
              {{ earmarks.length }}
            </Badge>
          </div>

          <Button
            v-if="!account.isArchived"
            type="button"
            variant="outline"
            size="sm"
            class="min-h-11 px-3 text-xs"
            :disabled="isSubmitting || safeToSpend <= 0"
            @click="emit('createEarmark', account)"
          >
            <Plus class="h-3.5 w-3.5" :stroke-width="1.75" />
            <span>Sisihkan</span>
          </Button>
        </div>

        <div
          v-if="earmarks.length === 0"
          class="rounded-lg border border-dashed border-border bg-muted/40 px-3.5 py-3 text-xs text-muted-foreground"
        >
          Belum ada pos dana disisihkan. Sisihkan sebagian saldo untuk keperluan khusus seperti Mahar atau Dana Darurat.
        </div>

        <ul v-else class="space-y-2">
          <li
            v-for="earmark in earmarks"
            :key="earmark.id"
            class="rounded-lg border border-border bg-background/60 p-3 space-y-2"
          >
            <div class="flex items-start justify-between gap-2">
              <div class="min-w-0">
                <p class="truncate text-sm font-medium text-foreground">
                  {{ earmark.name }}
                </p>
                <p v-if="earmark.notes" class="truncate text-xs text-muted-foreground">
                  {{ earmark.notes }}
                </p>
              </div>
              <div class="text-right shrink-0">
                <p class="text-sm font-semibold text-earmark tabular-nums">
                  {{ formatIDR(earmark.amount) }}
                </p>
                <p
                  v-if="earmark.targetAmount"
                  class="text-xs text-muted-foreground tabular-nums"
                >
                  Target {{ formatIDR(earmark.targetAmount) }}
                </p>
              </div>
            </div>

            <div v-if="earmark.targetAmount" class="space-y-1">
              <Progress
                :model-value="earmarkProgress(earmark)"
                indicator-class="bg-earmark"
              />
              <p class="text-right text-xs text-muted-foreground tabular-nums">
                {{ earmarkProgress(earmark) }}% tercapai
              </p>
            </div>

            <!-- Quick Actions (Touch-Friendly min-h-11) -->
            <div v-if="!account.isArchived" class="flex flex-wrap items-center gap-1.5 pt-0.5">
              <Button
                type="button"
                variant="secondary"
                size="sm"
                class="min-h-11 flex-1 px-2.5 text-xs"
                :disabled="isSubmitting || safeToSpend <= 0"
                @click="emit('topUpEarmark', account, earmark)"
              >
                <ArrowUpRight class="h-3.5 w-3.5 text-primary" :stroke-width="1.75" />
                <span>Tambah</span>
              </Button>
              <Button
                type="button"
                variant="outline"
                size="sm"
                class="min-h-11 flex-1 px-2.5 text-xs"
                :disabled="isSubmitting"
                @click="emit('withdrawEarmark', account, earmark)"
              >
                <ArrowDownLeft class="h-3.5 w-3.5 text-earmark" :stroke-width="1.75" />
                <span>Cairkan</span>
              </Button>

              <DropdownMenu>
                <DropdownMenuTrigger as-child>
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon"
                    :aria-label="`Opsi ${earmark.name}`"
                    :disabled="isSubmitting"
                  >
                    <MoreVertical class="h-4 w-4 text-muted-foreground" :stroke-width="1.75" />
                  </Button>
                </DropdownMenuTrigger>
                <DropdownMenuContent align="end">
                  <DropdownMenuItem @select="emit('editEarmark', account, earmark)">
                    <Pencil class="h-4 w-4" :stroke-width="1.75" />
                    <span>Edit Sisihan</span>
                  </DropdownMenuItem>
                  <DropdownMenuSeparator />
                  <DropdownMenuItem
                    class="text-destructive focus:bg-destructive-soft focus:text-destructive"
                    @select="emit('deleteEarmark', account, earmark)"
                  >
                    <Trash2 class="h-4 w-4" :stroke-width="1.75" />
                    <span>Cairkan Semua &amp; Hapus</span>
                  </DropdownMenuItem>
                </DropdownMenuContent>
              </DropdownMenu>
            </div>
          </li>
        </ul>
      </div>
    </CardContent>
  </Card>
</template>
