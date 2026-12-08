<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { useForm } from 'vee-validate'
import { toTypedSchema } from '@vee-validate/zod'
import { z } from 'zod'
import { Loader2, PiggyBank } from 'lucide-vue-next'
import { Button } from '@/shared/components/ui/button'
import { Checkbox } from '@/shared/components/ui/checkbox'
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
import { addDays } from '@/shared/utils/date'
import type { FinancialGoal } from '../domain/goal.types'
import { parseDateInputValue, toDateInputValue } from './goalStatusMeta'

export interface EarmarkLinkOption {
  id: string
  name: string
  accountName: string
  amount: number
}

export interface GoalFormSubmitPayload {
  name: string
  targetAmount: number
  manualSavedAmount: number
  targetDate: Date
  linkedEarmarkIds: string[]
}

const TARGET_AMOUNT_PRESETS = [5_000_000, 10_000_000, 25_000_000, 50_000_000]

const props = defineProps<{
  open: boolean
  editingGoal: FinancialGoal | null
  earmarkOptions: EarmarkLinkOption[]
  isSubmitting?: boolean
}>()

const emit = defineEmits<{
  'update:open': [value: boolean]
  submit: [payload: GoalFormSubmitPayload]
}>()

const isEditMode = computed(() => props.editingGoal !== null)
const rawTargetDisplay = ref('')
const rawManualDisplay = ref('')
const selectedEarmarkIds = ref<string[]>([])

const goalSchema = toTypedSchema(
  z.object({
    name: z
      .string({ required_error: 'Nama goal wajib diisi.' })
      .trim()
      .min(1, 'Nama goal wajib diisi.')
      .max(80, 'Nama goal maksimal 80 karakter.'),
    targetAmount: z
      .number({ required_error: 'Target nominal wajib diisi.' })
      .int()
      .min(1, 'Target nominal harus lebih besar dari Rp0.'),
    manualSavedAmount: z
      .number()
      .int()
      .min(0, 'Dana terkumpul manual tidak boleh negatif.'),
    targetDateStr: z
      .string({ required_error: 'Tanggal target wajib diisi.' })
      .refine((val) => parseDateInputValue(val) !== null, {
        message: 'Tanggal target tidak valid.',
      }),
  }),
)

const { handleSubmit, errors, resetForm, setFieldValue, values } = useForm({
  validationSchema: goalSchema,
  initialValues: {
    name: '',
    targetAmount: 0,
    manualSavedAmount: 0,
    targetDateStr: toDateInputValue(addDays(new Date(), 90)),
  },
})

const linkedEarmarksTotal = computed(() => {
  const selectedSet = new Set(selectedEarmarkIds.value)
  return props.earmarkOptions.reduce(
    (sum, option) => (selectedSet.has(option.id) ? sum + option.amount : sum),
    0,
  )
})

const totalSavedPreview = computed(
  () => linkedEarmarksTotal.value + (values.manualSavedAmount ?? 0),
)

watch(
  () => [props.open, props.editingGoal] as const,
  ([isOpen, editing]) => {
    if (!isOpen) return

    if (editing) {
      resetForm({
        values: {
          name: editing.name,
          targetAmount: editing.targetAmount,
          manualSavedAmount: editing.manualSavedAmount,
          targetDateStr: toDateInputValue(editing.targetDate),
        },
      })
      rawTargetDisplay.value = formatIDRDigits(editing.targetAmount)
      rawManualDisplay.value =
        editing.manualSavedAmount > 0 ? formatIDRDigits(editing.manualSavedAmount) : ''
      selectedEarmarkIds.value = [...editing.linkedEarmarkIds]
      return
    }

    resetForm({
      values: {
        name: '',
        targetAmount: 0,
        manualSavedAmount: 0,
        targetDateStr: toDateInputValue(addDays(new Date(), 90)),
      },
    })
    rawTargetDisplay.value = ''
    rawManualDisplay.value = ''
    selectedEarmarkIds.value = []
  },
  { immediate: true },
)

function handleTargetInput(rawValue: string): void {
  const parsed = parseIDRInput(rawValue)
  setFieldValue('targetAmount', parsed)
  rawTargetDisplay.value = formatIDRDigits(parsed)
}

function applyTargetPreset(amount: number): void {
  setFieldValue('targetAmount', amount)
  rawTargetDisplay.value = formatIDRDigits(amount)
}

function handleManualSavedInput(rawValue: string): void {
  const parsed = parseIDRInput(rawValue)
  setFieldValue('manualSavedAmount', parsed)
  rawManualDisplay.value = formatIDRDigits(parsed)
}

function isEarmarkSelected(id: string): boolean {
  return selectedEarmarkIds.value.includes(id)
}

function toggleEarmark(id: string, checked: boolean | 'indeterminate'): void {
  const shouldSelect = checked === true
  if (shouldSelect) {
    if (!selectedEarmarkIds.value.includes(id)) {
      selectedEarmarkIds.value = [...selectedEarmarkIds.value, id]
    }
  } else {
    selectedEarmarkIds.value = selectedEarmarkIds.value.filter((item) => item !== id)
  }
}

const onSubmit = handleSubmit((formValues) => {
  const parsedDate = parseDateInputValue(formValues.targetDateStr)
  if (!parsedDate) return

  emit('submit', {
    name: formValues.name.trim(),
    targetAmount: formValues.targetAmount,
    manualSavedAmount: formValues.manualSavedAmount,
    targetDate: parsedDate,
    linkedEarmarkIds: [...selectedEarmarkIds.value],
  })
})
</script>

<template>
  <Dialog :open="open" @update:open="emit('update:open', $event)">
    <DialogContent class="sm:max-w-xl">
      <DialogHeader>
        <DialogTitle>
          {{ isEditMode ? 'Edit Financial Goal' : 'Buat Financial Goal Baru' }}
        </DialogTitle>
        <DialogDescription>
          {{
            isEditMode
              ? 'Perbarui target nominal, tenggat waktu, atau dana disisihkan yang ditautkan.'
              : 'Ubah target keuanganmu menjadi rencana aksi harian berdasarkan arus kas aktual.'
          }}
        </DialogDescription>
      </DialogHeader>

      <form class="space-y-4" novalidate @submit="onSubmit">
        <!-- Nama Goal -->
        <div class="space-y-1.5">
          <Label for="goal-form-name">Nama Goal</Label>
          <Input
            id="goal-form-name"
            :model-value="values.name"
            type="text"
            placeholder="Contoh: Target 10 Juta Bulan Agustus"
            :disabled="isSubmitting"
            @update:model-value="setFieldValue('name', $event)"
          />
          <p v-if="errors.name" class="text-xs text-destructive">
            {{ errors.name }}
          </p>
        </div>

        <!-- Target Nominal -->
        <div class="space-y-1.5">
          <Label for="goal-form-target">Target Nominal</Label>
          <div class="relative">
            <span
              class="pointer-events-none absolute inset-y-0 left-3 flex items-center text-sm font-medium text-muted-foreground"
            >
              Rp
            </span>
            <Input
              id="goal-form-target"
              :model-value="rawTargetDisplay"
              type="text"
              inputmode="numeric"
              pattern="[0-9]*"
              placeholder="Contoh: 10.000.000"
              class="pl-9 tabular-nums"
              :disabled="isSubmitting"
              @update:model-value="handleTargetInput"
            />
          </div>

          <div class="flex flex-wrap gap-1.5 pt-0.5">
            <button
              v-for="preset in TARGET_AMOUNT_PRESETS"
              :key="preset"
              type="button"
              :disabled="isSubmitting"
              class="rounded-full border border-border bg-muted px-2.5 py-1 text-xs font-medium text-muted-foreground transition-colors hover:border-primary/40 hover:bg-primary-soft hover:text-primary cursor-pointer tabular-nums"
              @click="applyTargetPreset(preset)"
            >
              {{ formatIDR(preset) }}
            </button>
          </div>
          <p v-if="errors.targetAmount" class="text-xs text-destructive">
            {{ errors.targetAmount }}
          </p>
        </div>

        <!-- Target Tanggal -->
        <div class="space-y-1.5">
          <Label for="goal-form-date">Tanggal Target</Label>
          <input
            id="goal-form-date"
            :value="values.targetDateStr"
            type="date"
            :disabled="isSubmitting"
            class="flex min-h-11 w-full rounded-lg border border-input bg-card px-3 py-2 text-base text-foreground tabular-nums focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:cursor-not-allowed disabled:opacity-60 sm:text-sm"
            @input="setFieldValue('targetDateStr', ($event.target as HTMLInputElement).value)"
          />
          <p v-if="errors.targetDateStr" class="text-xs text-destructive">
            {{ errors.targetDateStr }}
          </p>
        </div>

        <!-- Tautkan Dana Disisihkan (Earmarks) -->
        <div class="space-y-2">
          <div class="flex items-center justify-between gap-2">
            <Label>Tautkan Dana Disisihkan (Opsional)</Label>
            <span class="text-xs text-muted-foreground tabular-nums">
              {{ selectedEarmarkIds.length }} dipilih
            </span>
          </div>

          <div
            v-if="earmarkOptions.length > 0"
            class="max-h-44 space-y-1.5 overflow-y-auto rounded-lg border border-border bg-muted/40 p-2"
          >
            <label
              v-for="option in earmarkOptions"
              :key="option.id"
              :for="`goal-earmark-${option.id}`"
              class="flex min-h-11 items-center justify-between gap-3 rounded-lg border px-3 py-2 transition-colors cursor-pointer"
              :class="
                isEarmarkSelected(option.id)
                  ? 'border-earmark-soft-border bg-earmark-soft'
                  : 'border-transparent bg-card hover:border-border'
              "
            >
              <div class="flex min-w-0 items-center gap-2.5">
                <Checkbox
                  :id="`goal-earmark-${option.id}`"
                  :model-value="isEarmarkSelected(option.id)"
                  :disabled="isSubmitting"
                  @update:model-value="toggleEarmark(option.id, $event)"
                />
                <div class="min-w-0">
                  <p class="truncate text-sm font-medium text-foreground">
                    {{ option.name }}
                  </p>
                  <p class="truncate text-xs text-muted-foreground">
                    {{ option.accountName }}
                  </p>
                </div>
              </div>
              <span class="shrink-0 text-sm font-semibold text-earmark tabular-nums">
                {{ formatIDR(option.amount) }}
              </span>
            </label>
          </div>

          <div
            v-else
            class="flex items-start gap-2.5 rounded-lg border border-dashed border-border bg-muted/30 p-3 text-xs text-muted-foreground"
          >
            <PiggyBank class="mt-0.5 h-4 w-4 shrink-0 text-earmark" :stroke-width="1.75" />
            <span>
              Belum ada Dana Disisihkan di halaman Akun. Anda tetap bisa mencatat dana terkumpul secara manual di bawah, atau menautkan Dana Disisihkan nanti.
            </span>
          </div>
        </div>

        <!-- Dana Terkumpul Manual -->
        <div class="space-y-1.5">
          <Label for="goal-form-manual">Dana Terkumpul di Luar Akun (Opsional)</Label>
          <div class="relative">
            <span
              class="pointer-events-none absolute inset-y-0 left-3 flex items-center text-sm font-medium text-muted-foreground"
            >
              Rp
            </span>
            <Input
              id="goal-form-manual"
              :model-value="rawManualDisplay"
              type="text"
              inputmode="numeric"
              pattern="[0-9]*"
              placeholder="0"
              class="pl-9 tabular-nums"
              :disabled="isSubmitting"
              @update:model-value="handleManualSavedInput"
            />
          </div>
          <p class="text-xs text-muted-foreground">
            Tambahkan jika ada dana tunai/tabungan di luar akun yang tercatat di UangKu.
          </p>
          <p v-if="errors.manualSavedAmount" class="text-xs text-destructive">
            {{ errors.manualSavedAmount }}
          </p>
        </div>

        <!-- Live Preview Total Saved -->
        <div
          class="flex items-center justify-between gap-2 rounded-lg border border-primary-soft-border bg-primary-soft px-3.5 py-2.5 text-xs tabular-nums"
        >
          <span class="font-medium text-primary-soft-foreground">
            Estimasi Dana Terkumpul Saat Ini
          </span>
          <span class="text-sm font-semibold text-primary">
            {{ formatIDR(totalSavedPreview) }}
          </span>
        </div>

        <DialogFooter>
          <Button
            type="button"
            variant="outline"
            class="w-full sm:w-auto"
            :disabled="isSubmitting"
            @click="emit('update:open', false)"
          >
            Batal
          </Button>
          <Button type="submit" class="w-full sm:w-auto" :disabled="isSubmitting">
            <Loader2 v-if="isSubmitting" class="h-4 w-4 animate-spin" />
            <span>{{ isEditMode ? 'Simpan Perubahan' : 'Buat Goal' }}</span>
          </Button>
        </DialogFooter>
      </form>
    </DialogContent>
  </Dialog>
</template>
