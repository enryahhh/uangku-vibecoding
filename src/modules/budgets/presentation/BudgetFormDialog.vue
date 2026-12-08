<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { useForm } from 'vee-validate'
import { toTypedSchema } from '@vee-validate/zod'
import { z } from 'zod'
import { Loader2 } from 'lucide-vue-next'
import type { Category } from '@/modules/transactions'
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
import type { BudgetProgressItem } from '../domain/budget.types'

const QUICK_LIMIT_PRESETS = [500_000, 1_000_000, 2_000_000, 3_000_000]

const props = defineProps<{
  open: boolean
  editingItem: BudgetProgressItem | null
  preselectedCategoryId?: string | null
  preselectedLimitAmount?: number | null
  monthLabel: string
  expenseCategories: Category[]
  existingBudgetCategoryIds: string[]
  isSubmitting?: boolean
}>()

const emit = defineEmits<{
  'update:open': [value: boolean]
  submit: [payload: { categoryId: string; limitAmount: number }]
}>()

const isEditMode = computed(() => props.editingItem !== null)
const rawLimitDisplay = ref('')

const existingSet = computed(() => new Set(props.existingBudgetCategoryIds))

// Put unbudgeted categories first in create mode so picking a new category is effortless
const orderedCategories = computed(() => {
  const unbudgeted: Category[] = []
  const budgeted: Category[] = []
  for (const cat of props.expenseCategories) {
    if (existingSet.value.has(cat.id)) {
      budgeted.push(cat)
    } else {
      unbudgeted.push(cat)
    }
  }
  return [...unbudgeted, ...budgeted]
})

const budgetSchema = toTypedSchema(
  z.object({
    categoryId: z
      .string({ required_error: 'Kategori pengeluaran wajib dipilih.' })
      .trim()
      .min(1, 'Kategori pengeluaran wajib dipilih.'),
    limitAmount: z
      .number({ required_error: 'Batas anggaran wajib diisi.' })
      .int()
      .min(1, 'Batas anggaran harus lebih besar dari Rp0.'),
  }),
)

const { handleSubmit, errors, resetForm, setFieldValue, values } = useForm({
  validationSchema: budgetSchema,
  initialValues: {
    categoryId: '',
    limitAmount: 0,
  },
})

const selectedAlreadyBudgeted = computed(
  () =>
    !isEditMode.value &&
    Boolean(values.categoryId) &&
    existingSet.value.has(values.categoryId),
)

watch(
  () =>
    [
      props.open,
      props.editingItem,
      props.preselectedCategoryId,
      props.preselectedLimitAmount,
    ] as const,
  ([isOpen, editing, preselectedCat, preselectedLimit]) => {
    if (!isOpen) return

    if (editing) {
      const limit = Math.max(1, editing.budget.limitAmount)
      resetForm({
        values: {
          categoryId: editing.budget.categoryId,
          limitAmount: limit,
        },
      })
      rawLimitDisplay.value = formatIDRDigits(limit)
      return
    }

    const defaultCategoryId =
      preselectedCat ||
      orderedCategories.value.find((cat) => !existingSet.value.has(cat.id))?.id ||
      orderedCategories.value[0]?.id ||
      ''

    const defaultLimit =
      preselectedLimit && preselectedLimit > 0 ? Math.round(preselectedLimit) : 0

    resetForm({
      values: {
        categoryId: defaultCategoryId,
        limitAmount: defaultLimit,
      },
    })
    rawLimitDisplay.value = defaultLimit > 0 ? formatIDRDigits(defaultLimit) : ''
  },
  { immediate: true },
)

function handleLimitInput(rawValue: string): void {
  const parsed = parseIDRInput(rawValue)
  setFieldValue('limitAmount', parsed)
  rawLimitDisplay.value = formatIDRDigits(parsed)
}

function applyPreset(amount: number): void {
  setFieldValue('limitAmount', amount)
  rawLimitDisplay.value = formatIDRDigits(amount)
}

const onSubmit = handleSubmit((formValues) => {
  emit('submit', {
    categoryId: formValues.categoryId.trim(),
    limitAmount: formValues.limitAmount,
  })
})
</script>

<template>
  <Dialog :open="open" @update:open="emit('update:open', $event)">
    <DialogContent>
      <DialogHeader>
        <DialogTitle>
          {{ isEditMode ? 'Edit Batas Budget' : 'Atur Budget Kategori' }}
        </DialogTitle>
        <DialogDescription>
          {{
            isEditMode
              ? `Sesuaikan alokasi anggaran kategori ${editingItem?.categoryName} untuk bulan ${monthLabel}.`
              : `Tetapkan batas anggaran pengeluaran per kategori untuk bulan ${monthLabel}.`
          }}
        </DialogDescription>
      </DialogHeader>

      <form class="space-y-4" novalidate @submit="onSubmit">
        <!-- Kategori Pengeluaran -->
        <div class="space-y-1.5">
          <Label for="budget-form-category">Kategori Pengeluaran</Label>
          <select
            id="budget-form-category"
            :value="values.categoryId"
            :disabled="isEditMode || isSubmitting || orderedCategories.length === 0"
            class="flex min-h-11 w-full rounded-lg border border-input bg-card px-3 py-2 text-base text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:cursor-not-allowed disabled:opacity-60 sm:text-sm"
            @change="setFieldValue('categoryId', ($event.target as HTMLSelectElement).value)"
          >
            <option value="" disabled>Pilih kategori pengeluaran</option>
            <option
              v-for="category in orderedCategories"
              :key="category.id"
              :value="category.id"
            >
              {{
                !isEditMode && existingSet.has(category.id)
                  ? `${category.name} (Sudah diatur)`
                  : category.name
              }}
            </option>
          </select>
          <p v-if="selectedAlreadyBudgeted" class="text-xs text-warning">
            Kategori ini sudah memiliki budget di bulan {{ monthLabel }}. Menyimpan akan memperbarui batas anggaran yang ada.
          </p>
          <p v-if="errors.categoryId" class="text-xs text-destructive">
            {{ errors.categoryId }}
          </p>
        </div>

        <!-- Batas Anggaran Bulanan -->
        <div class="space-y-1.5">
          <Label for="budget-form-limit">Batas Anggaran Bulanan</Label>
          <div class="relative">
            <span
              class="pointer-events-none absolute inset-y-0 left-3 flex items-center text-sm font-medium text-muted-foreground"
            >
              Rp
            </span>
            <Input
              id="budget-form-limit"
              :model-value="rawLimitDisplay"
              type="text"
              inputmode="numeric"
              pattern="[0-9]*"
              placeholder="Contoh: 2.000.000"
              class="pl-9 tabular-nums"
              :disabled="isSubmitting"
              @update:model-value="handleLimitInput"
            />
          </div>

          <!-- Quick Presets -->
          <div class="flex flex-wrap gap-1.5 pt-1">
            <button
              v-for="preset in QUICK_LIMIT_PRESETS"
              :key="preset"
              type="button"
              :disabled="isSubmitting"
              class="rounded-full border border-border bg-muted px-2.5 py-1 text-xs font-medium text-muted-foreground transition-colors hover:border-primary/40 hover:bg-primary-soft hover:text-primary cursor-pointer tabular-nums"
              @click="applyPreset(preset)"
            >
              {{ formatIDR(preset) }}
            </button>
          </div>

          <p class="text-xs text-muted-foreground tabular-nums">
            Limit tersimpan:
            <span class="font-medium text-foreground">{{ formatIDR(values.limitAmount ?? 0) }}</span>
          </p>
          <p v-if="errors.limitAmount" class="text-xs text-destructive">
            {{ errors.limitAmount }}
          </p>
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
            <span>{{ isEditMode ? 'Simpan Perubahan' : 'Simpan Budget' }}</span>
          </Button>
        </DialogFooter>
      </form>
    </DialogContent>
  </Dialog>
</template>
