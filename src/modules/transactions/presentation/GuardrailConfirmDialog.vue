<script setup lang="ts">
import { computed } from 'vue'
import { Loader2, ShieldAlert } from 'lucide-vue-next'
import {
  AlertDialog,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/shared/components/ui/alert-dialog'
import { Badge } from '@/shared/components/ui/badge'
import { Button } from '@/shared/components/ui/button'
import { formatIDR } from '@/shared/utils/currency'
import type { GuardrailConfirmationContext } from '../application/useRecordTransaction'

const props = defineProps<{
  open: boolean
  confirmation: GuardrailConfirmationContext | null
  isSubmitting?: boolean
}>()

const emit = defineEmits<{
  confirm: []
  cancel: []
}>()

const projectedBalance = computed(() => {
  if (!props.confirmation) return 0
  return props.confirmation.currentBalance - props.confirmation.outflowAmount
})

const isNegativeBalanceOnly = computed(() => {
  if (!props.confirmation) return false
  return (
    props.confirmation.guardrail.isInsufficientBalance &&
    !props.confirmation.guardrail.isBreachingEarmark
  )
})

const dialogTitle = computed(() => {
  if (!props.confirmation) return 'Konfirmasi Transaksi'
  const { isBreachingEarmark, isInsufficientBalance } = props.confirmation.guardrail
  if (isBreachingEarmark && isInsufficientBalance) {
    return 'Dana Disisihkan Terpakai & Saldo Negatif'
  }
  if (isBreachingEarmark) {
    return 'Transaksi Menyentuh Dana Disisihkan'
  }
  return 'Saldo Akun Akan Menjadi Negatif'
})
</script>

<template>
  <AlertDialog :open="open" @update:open="(val) => { if (!val) emit('cancel') }">
    <AlertDialogContent>
      <AlertDialogHeader>
        <div class="flex items-start gap-3">
          <div
            :class="[
              'flex h-11 w-11 shrink-0 items-center justify-center rounded-full border',
              isNegativeBalanceOnly
                ? 'border-destructive-soft-border bg-destructive-soft text-destructive'
                : 'border-warning-soft-border bg-warning-soft text-warning',
            ]"
          >
            <ShieldAlert class="h-5 w-5" :stroke-width="1.75" />
          </div>
          <div class="space-y-1">
            <AlertDialogTitle>{{ dialogTitle }}</AlertDialogTitle>
            <AlertDialogDescription v-if="confirmation">
              <template v-if="confirmation.guardrail.isBreachingEarmark">
                Transaksi pada akun
                <span class="font-semibold text-foreground">{{ confirmation.accountName }}</span>
                akan memakai
                <span class="font-semibold text-warning tabular-nums">
                  {{ formatIDR(confirmation.guardrail.breachAmount) }}
                </span>
                dari Dana Disisihkan Anda.
              </template>
              <template v-if="confirmation.guardrail.isInsufficientBalance">
                {{ confirmation.guardrail.isBreachingEarmark ? ' Selain itu, ' : 'Transaksi pada akun ' }}
                <span
                  v-if="!confirmation.guardrail.isBreachingEarmark"
                  class="font-semibold text-foreground"
                >
                  {{ confirmation.accountName }}
                </span>
                saldo akun akan menjadi negatif
                <span class="font-semibold text-destructive tabular-nums">
                  ({{ formatIDR(projectedBalance) }})
                </span>.
              </template>
            </AlertDialogDescription>
          </div>
        </div>
      </AlertDialogHeader>

      <!-- Flat Guardrail Breakdown Box (Design System §6.4) -->
      <div
        v-if="confirmation"
        :class="[
          'space-y-2.5 rounded-xl border p-4 text-sm',
          isNegativeBalanceOnly
            ? 'border-destructive-soft-border bg-destructive-soft'
            : 'border-warning-soft-border bg-warning-soft',
        ]"
      >
        <div class="flex items-center justify-between gap-2">
          <span class="text-xs font-medium text-muted-foreground">Saldo Aman Saat Ini</span>
          <span class="font-semibold text-foreground tabular-nums">
            {{ formatIDR(confirmation.guardrail.safeToSpendBefore) }}
          </span>
        </div>

        <div class="flex items-center justify-between gap-2">
          <span class="text-xs font-medium text-muted-foreground">Nominal Keluar</span>
          <span class="font-semibold text-foreground tabular-nums">
            {{ formatIDR(confirmation.outflowAmount) }}
          </span>
        </div>

        <div
          v-if="confirmation.guardrail.isBreachingEarmark"
          class="flex items-center justify-between gap-2 border-t border-warning-soft-border pt-2"
        >
          <span class="text-xs font-semibold text-warning">Dana Sisihan Terpakai</span>
          <span class="font-semibold text-warning tabular-nums">
            {{ formatIDR(confirmation.guardrail.breachAmount) }}
          </span>
        </div>

        <div
          v-if="confirmation.guardrail.isInsufficientBalance"
          class="flex items-center justify-between gap-2 border-t border-destructive-soft-border pt-2"
        >
          <span class="text-xs font-semibold text-destructive">Proyeksi Saldo Akhir</span>
          <span class="font-semibold text-destructive tabular-nums">
            {{ formatIDR(projectedBalance) }}
          </span>
        </div>

        <!-- Affected Earmarks List -->
        <div
          v-if="confirmation.guardrail.affectedEarmarks.length > 0"
          class="border-t border-warning-soft-border pt-2.5"
        >
          <p class="mb-1.5 text-xs font-medium text-muted-foreground">
            Pos Dana Disisihkan terdampak:
          </p>
          <div class="flex flex-wrap gap-1.5">
            <Badge
              v-for="earmark in confirmation.guardrail.affectedEarmarks"
              :key="earmark.id"
              variant="earmark"
              class="tabular-nums"
            >
              <span>{{ earmark.name }}</span>
              <span>·</span>
              <span>{{ formatIDR(earmark.amount) }}</span>
            </Badge>
          </div>
        </div>
      </div>

      <!-- Protective Button Hierarchy: Batal prominent, Tetap Lanjutkan destructive -->
      <AlertDialogFooter>
        <Button
          type="button"
          variant="outline"
          class="w-full sm:w-auto"
          :disabled="isSubmitting"
          @click="emit('cancel')"
        >
          Batal
        </Button>
        <Button
          type="button"
          variant="destructive"
          class="w-full sm:w-auto"
          :disabled="isSubmitting"
          @click="emit('confirm')"
        >
          <Loader2 v-if="isSubmitting" class="h-4 w-4 animate-spin" />
          <span>Tetap Lanjutkan</span>
        </Button>
      </AlertDialogFooter>
    </AlertDialogContent>
  </AlertDialog>
</template>
