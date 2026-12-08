<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { useForm } from 'vee-validate'
import { toTypedSchema } from '@vee-validate/zod'
import { z } from 'zod'
import { Loader2, Trash2 } from 'lucide-vue-next'
import type { Account } from '../domain/account.types'
import type { AdjustEarmarkInput, CreateEarmarkInput, Earmark } from '../domain/earmark.types'
import { calculateSafeToSpend } from '../domain/safeToSpend'
import { Button } from '@/shared/components/ui/button'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/shared/components/ui/dialog'
import { Input } from '@/shared/components/ui/input'
import { Label } from '@/shared/components/ui/label'
import { formatIDR, formatIDRDigits, parseIDRInput } from '@/shared/utils/currency'

export type EarmarkDialogMode = 'create' | 'edit' | 'topup' | 'withdraw'

const props = defineProps<{
  open: boolean
  mode: EarmarkDialogMode
  account: Account | null
  earmark: Earmark | null
  isSubmitting?: boolean
}>()

const emit = defineEmits<{
  'update:open': [value: boolean]
  submitCreate: [payload: CreateEarmarkInput]
  submitAdjust: [earmarkId: string, payload: AdjustEarmarkInput]
  submitTopUp: [earmarkId: string, addAmount: number]
  submitWithdraw: [earmarkId: string, withdrawAmount: number]
  requestDelete: [account: Account, earmark: Earmark]
}>()

const rawAmountDisplay = ref('')
const rawTargetDisplay = ref('')

const availableSafeToSpend = computed(() => {
  if (!props.account) return 0
  return Math.max(0, calculateSafeToSpend(props.account.balance, props.account.earmarkedTotal))
})

const maxAllowedAmount = computed(() => {
  if (!props.account) return 0
  if (props.mode === 'create' || props.mode === 'topup') {
    return availableSafeToSpend.value
  }
  if (props.mode === 'withdraw') {
    return props.earmark?.amount ?? 0
  }
  // edit mode: can keep/reduce or increase up to current + available safe-to-spend
  return (props.earmark?.amount ?? 0) + availableSafeToSpend.value
})

const dialogTitle = computed(() => {
  switch (props.mode) {
    case 'create':
      return 'Sisihkan Dana Baru'
    case 'topup':
      return `Tambah Sisihan · ${props.earmark?.name ?? ''}`
    case 'withdraw':
      return `Cairkan Sisihan · ${props.earmark?.name ?? ''}`
    case 'edit':
      return `Edit Sisihan · ${props.earmark?.name ?? ''}`
  }
})

const dialogDescription = computed(() => {
  if (!props.account) return ''
  switch (props.mode) {
    case 'create':
      return `Sisihkan sebagian saldo dari ${props.account.name} agar tidak terpakai untuk belanja harian.`
    case 'topup':
      return `Tambahkan nominal ke pos sisihan dari Saldo Aman Dipakai ${props.account.name}.`
    case 'withdraw':
      return `Kembalikan sebagian atau seluruh sisihan ke Saldo Aman Dipakai ${props.account.name} (saldo bank aktual tidak berubah).`
    case 'edit':
      return `Ubah nama, nominal, atau target untuk pos dana disisihkan di ${props.account.name}.`
  }
})

const amountLabel = computed(() => {
  switch (props.mode) {
    case 'create':
      return 'Nominal Disisihkan'
    case 'topup':
      return 'Nominal Tambahan'
    case 'withdraw':
      return 'Nominal Dicairkan'
    case 'edit':
      return 'Nominal Saat Ini'
  }
})

const validationSchema = computed(() =>
  toTypedSchema(
    z.object({
      name:
        props.mode === 'create' || props.mode === 'edit'
          ? z
              .string({ required_error: 'Nama dana disisihkan wajib diisi.' })
              .trim()
              .min(1, 'Nama dana disisihkan wajib diisi.')
              .max(40, 'Nama maksimal 40 karakter.')
          : z.string().optional(),
      amount: z
        .number()
        .int()
        .refine((val) => val > 0, {
          message:
            props.mode === 'edit'
              ? 'Nominal harus lebih dari Rp0. Gunakan Cairkan Semua untuk mengosongkan.'
              : 'Nominal harus lebih besar dari Rp0.',
        })
        .refine((val) => val <= maxAllowedAmount.value, {
          message:
            props.mode === 'withdraw'
              ? `Nominal pencairan melebihi saldo sisihan saat ini (${formatIDR(maxAllowedAmount.value)}).`
              : `Nominal sisihan melebihi Saldo Aman Dipakai (${formatIDR(availableSafeToSpend.value)}).`,
        }),
      targetAmount: z.number().int().min(0).optional(),
      notes: z.string().max(120, 'Catatan maksimal 120 karakter.').optional(),
    }),
  ),
)

const { handleSubmit, defineField, errors, resetForm, setFieldValue, values } = useForm({
  validationSchema,
  initialValues: {
    name: '',
    amount: 0,
    targetAmount: 0,
    notes: '',
  },
})

const [name, nameAttrs] = defineField('name')
const [notes, notesAttrs] = defineField('notes')

watch(
  () => [props.open, props.mode, props.earmark?.id] as const,
  ([isOpen]) => {
    if (!isOpen) return
    if (props.mode === 'edit' && props.earmark) {
      resetForm({
        values: {
          name: props.earmark.name,
          amount: props.earmark.amount,
          targetAmount: props.earmark.targetAmount ?? 0,
          notes: props.earmark.notes ?? '',
        },
      })
      rawAmountDisplay.value = formatIDRDigits(props.earmark.amount)
      rawTargetDisplay.value = formatIDRDigits(props.earmark.targetAmount ?? 0)
    } else {
      resetForm({
        values: {
          name: props.earmark?.name ?? '',
          amount: 0,
          targetAmount: 0,
          notes: '',
        },
      })
      rawAmountDisplay.value = ''
      rawTargetDisplay.value = ''
    }
  },
  { immediate: true },
)

function handleAmountInput(raw: string): void {
  const parsed = parseIDRInput(raw)
  setFieldValue('amount', parsed)
  rawAmountDisplay.value = formatIDRDigits(parsed)
}

function handleTargetInput(raw: string): void {
  const parsed = parseIDRInput(raw)
  setFieldValue('targetAmount', parsed)
  rawTargetDisplay.value = formatIDRDigits(parsed)
}

function setQuickAmount(amount: number): void {
  const clamped = Math.max(0, Math.min(Math.round(amount), maxAllowedAmount.value))
  setFieldValue('amount', clamped)
  rawAmountDisplay.value = formatIDRDigits(clamped)
}

const previewSafeToSpendAfter = computed(() => {
  if (!props.account) return 0
  const currentSafe = calculateSafeToSpend(props.account.balance, props.account.earmarkedTotal)
  const entered = values.amount ?? 0
  if (props.mode === 'create' || props.mode === 'topup') {
    return currentSafe - entered
  }
  if (props.mode === 'withdraw') {
    return currentSafe + entered
  }
  const delta = entered - (props.earmark?.amount ?? 0)
  return currentSafe - delta
})

const onSubmit = handleSubmit((formValues) => {
  if (!props.account) return

  if (props.mode === 'create') {
    emit('submitCreate', {
      accountId: props.account.id,
      name: (formValues.name ?? '').trim(),
      amount: formValues.amount,
      ...(formValues.targetAmount && formValues.targetAmount > 0
        ? { targetAmount: formValues.targetAmount }
        : {}),
      ...(formValues.notes?.trim() ? { notes: formValues.notes.trim() } : {}),
    })
    return
  }

  if (!props.earmark) return

  if (props.mode === 'topup') {
    emit('submitTopUp', props.earmark.id, formValues.amount)
    return
  }

  if (props.mode === 'withdraw') {
    emit('submitWithdraw', props.earmark.id, formValues.amount)
    return
  }

  emit('submitAdjust', props.earmark.id, {
    name: (formValues.name ?? props.earmark.name).trim(),
    amount: formValues.amount,
    targetAmount:
      formValues.targetAmount && formValues.targetAmount > 0 ? formValues.targetAmount : null,
    notes: formValues.notes?.trim() ? formValues.notes.trim() : null,
  })
})
</script>

<template>
  <Dialog :open="open" @update:open="emit('update:open', $event)">
    <DialogContent>
      <DialogHeader>
        <DialogTitle>{{ dialogTitle }}</DialogTitle>
        <DialogDescription>{{ dialogDescription }}</DialogDescription>
      </DialogHeader>

      <!-- Context Banner -->
      <div
        v-if="account"
        class="grid grid-cols-2 gap-2.5 rounded-xl border border-border bg-muted/60 p-3 text-xs"
      >
        <div>
          <p class="text-muted-foreground">Safe-to-Spend Saat Ini</p>
          <p class="mt-0.5 text-sm font-semibold text-primary tabular-nums">
            {{ formatIDR(availableSafeToSpend) }}
          </p>
        </div>
        <div v-if="earmark">
          <p class="text-muted-foreground">Saldo Sisihan Saat Ini</p>
          <p class="mt-0.5 text-sm font-semibold text-earmark tabular-nums">
            {{ formatIDR(earmark.amount) }}
          </p>
        </div>
        <div v-else>
          <p class="text-muted-foreground">Saldo Aktual Akun</p>
          <p class="mt-0.5 text-sm font-semibold text-foreground tabular-nums">
            {{ formatIDR(account.balance) }}
          </p>
        </div>
      </div>

      <form class="space-y-4" novalidate @submit="onSubmit">
        <!-- Name (Create & Edit only) -->
        <div v-if="mode === 'create' || mode === 'edit'" class="space-y-1.5">
          <Label for="earmark-name">Nama Pos Sisihan</Label>
          <Input
            id="earmark-name"
            v-model="name"
            v-bind="nameAttrs"
            type="text"
            placeholder="Contoh: Mahar, Dana Darurat, Pajak Tahunan"
            :disabled="isSubmitting"
          />
          <p v-if="errors.name" class="text-xs text-destructive">
            {{ errors.name }}
          </p>
        </div>

        <!-- Amount Input -->
        <div class="space-y-2">
          <Label for="earmark-amount">{{ amountLabel }}</Label>
          <div class="relative">
            <span
              class="pointer-events-none absolute inset-y-0 left-3 flex items-center text-sm font-medium text-muted-foreground"
            >
              Rp
            </span>
            <Input
              id="earmark-amount"
              :model-value="rawAmountDisplay"
              type="text"
              inputmode="numeric"
              pattern="[0-9]*"
              placeholder="0"
              class="pl-9 tabular-nums"
              :disabled="isSubmitting"
              @update:model-value="handleAmountInput"
            />
          </div>

          <!-- Quick Preset Chips for Top-Up or Withdraw -->
          <div v-if="mode === 'topup' && availableSafeToSpend > 0" class="flex flex-wrap gap-1.5">
            <button
              v-for="preset in [100_000, 250_000, 500_000]"
              :key="preset"
              type="button"
              class="min-h-9 rounded-full border border-border bg-card px-3 text-xs font-medium text-muted-foreground transition-colors hover:bg-muted hover:text-foreground tabular-nums cursor-pointer disabled:opacity-40"
              :disabled="preset > availableSafeToSpend"
              @click="setQuickAmount(preset)"
            >
              +{{ formatIDR(preset) }}
            </button>
            <button
              type="button"
              class="min-h-9 rounded-full border border-primary-soft-border bg-primary-soft px-3 text-xs font-medium text-primary transition-colors cursor-pointer"
              @click="setQuickAmount(availableSafeToSpend)"
            >
              Maksimal
            </button>
          </div>

          <div v-if="mode === 'withdraw' && earmark" class="flex flex-wrap gap-1.5">
            <button
              type="button"
              class="min-h-9 rounded-full border border-border bg-card px-3 text-xs font-medium text-muted-foreground transition-colors hover:bg-muted hover:text-foreground tabular-nums cursor-pointer"
              @click="setQuickAmount(Math.round(earmark.amount * 0.25))"
            >
              25%
            </button>
            <button
              type="button"
              class="min-h-9 rounded-full border border-border bg-card px-3 text-xs font-medium text-muted-foreground transition-colors hover:bg-muted hover:text-foreground tabular-nums cursor-pointer"
              @click="setQuickAmount(Math.round(earmark.amount * 0.5))"
            >
              50%
            </button>
            <button
              type="button"
              class="min-h-9 rounded-full border border-earmark-soft-border bg-earmark-soft px-3 text-xs font-medium text-earmark transition-colors cursor-pointer"
              @click="setQuickAmount(earmark.amount)"
            >
              Cairkan Semua
            </button>
          </div>

          <p v-if="errors.amount" class="text-xs text-destructive">
            {{ errors.amount }}
          </p>
          <p v-else class="text-xs text-muted-foreground tabular-nums">
            Estimasi Safe-to-Spend setelah disimpan:
            <span
              :class="[
                'font-semibold',
                previewSafeToSpendAfter < 0 ? 'text-destructive' : 'text-primary',
              ]"
            >
              {{ formatIDR(previewSafeToSpendAfter) }}
            </span>
          </p>
        </div>

        <!-- Optional Target & Notes (Create & Edit only) -->
        <template v-if="mode === 'create' || mode === 'edit'">
          <div class="space-y-1.5">
            <Label for="earmark-target">Target Nominal (Opsional)</Label>
            <div class="relative">
              <span
                class="pointer-events-none absolute inset-y-0 left-3 flex items-center text-sm font-medium text-muted-foreground"
              >
                Rp
              </span>
              <Input
                id="earmark-target"
                :model-value="rawTargetDisplay"
                type="text"
                inputmode="numeric"
                pattern="[0-9]*"
                placeholder="Kosongkan jika tidak ada target"
                class="pl-9 tabular-nums"
                :disabled="isSubmitting"
                @update:model-value="handleTargetInput"
              />
            </div>
          </div>

          <div class="space-y-1.5">
            <Label for="earmark-notes">Catatan Singkat (Opsional)</Label>
            <Input
              id="earmark-notes"
              v-model="notes"
              v-bind="notesAttrs"
              type="text"
              placeholder="Mis. Rencana akad bulan Agustus"
              :disabled="isSubmitting"
            />
            <p v-if="errors.notes" class="text-xs text-destructive">
              {{ errors.notes }}
            </p>
          </div>
        </template>

        <DialogFooter class="sm:justify-between">
          <Button
            v-if="mode === 'edit' && account && earmark"
            type="button"
            variant="ghost"
            class="w-full text-destructive hover:bg-destructive-soft hover:text-destructive sm:w-auto"
            :disabled="isSubmitting"
            @click="emit('requestDelete', account, earmark)"
          >
            <Trash2 class="h-4 w-4" :stroke-width="1.75" />
            <span>Cairkan Semua</span>
          </Button>
          <div v-else class="hidden sm:block" />

          <div class="flex flex-col-reverse gap-2 sm:flex-row">
            <Button
              type="button"
              variant="outline"
              class="w-full sm:w-auto"
              :disabled="isSubmitting"
              @click="emit('update:open', false)"
            >
              Batal
            </Button>
            <Button
              type="submit"
              class="w-full sm:w-auto"
              :disabled="isSubmitting"
            >
              <Loader2 v-if="isSubmitting" class="h-4 w-4 animate-spin" />
              <span>
                {{
                  mode === 'create'
                    ? 'Simpan Sisihan'
                    : mode === 'topup'
                      ? 'Tambah Sisihan'
                      : mode === 'withdraw'
                        ? 'Cairkan Dana'
                        : 'Simpan Perubahan'
                }}
              </span>
            </Button>
          </div>
        </DialogFooter>
      </form>
    </DialogContent>
  </Dialog>
</template>
