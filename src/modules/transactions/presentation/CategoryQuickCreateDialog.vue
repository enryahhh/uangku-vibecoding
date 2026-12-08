<script setup lang="ts">
import { watch } from 'vue'
import { useForm } from 'vee-validate'
import { toTypedSchema } from '@vee-validate/zod'
import { z } from 'zod'
import { Check, Loader2 } from 'lucide-vue-next'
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
import { cn } from '@/shared/utils/cn'
import {
  CATEGORY_COLOR_PALETTE,
  CATEGORY_ICON_OPTIONS,
  type CategoryType,
  type CreateCategoryInput,
} from '../domain/category.types'
import { resolveCategoryIcon } from './categoryIcons'

const props = defineProps<{
  open: boolean
  defaultType: CategoryType
  isSubmitting?: boolean
}>()

const emit = defineEmits<{
  'update:open': [value: boolean]
  submit: [payload: CreateCategoryInput]
}>()

const categorySchema = toTypedSchema(
  z.object({
    name: z
      .string({ required_error: 'Nama kategori wajib diisi.' })
      .trim()
      .min(1, 'Nama kategori wajib diisi.')
      .max(30, 'Nama kategori maksimal 30 karakter.'),
    type: z.enum(['income', 'expense']),
    icon: z.string().min(1),
    color: z.string().min(1),
  }),
)

const { handleSubmit, defineField, errors, resetForm, setFieldValue, values } = useForm({
  validationSchema: categorySchema,
  initialValues: {
    name: '',
    type: props.defaultType,
    icon: 'Tag',
    color: '#157A54',
  },
})

const [name, nameAttrs] = defineField('name')

watch(
  () => [props.open, props.defaultType] as const,
  ([isOpen, nextType]) => {
    if (!isOpen) return
    resetForm({
      values: {
        name: '',
        type: nextType,
        icon: nextType === 'income' ? 'Wallet' : 'Tag',
        color: nextType === 'income' ? '#157A54' : '#C68B2C',
      },
    })
  },
  { immediate: true },
)

const onSubmit = handleSubmit((formValues) => {
  emit('submit', {
    name: formValues.name.trim(),
    type: formValues.type,
    icon: formValues.icon,
    color: formValues.color,
  })
})
</script>

<template>
  <Dialog :open="open" @update:open="emit('update:open', $event)">
    <DialogContent class="sm:max-w-md">
      <DialogHeader>
        <DialogTitle>Tambah Kategori Baru</DialogTitle>
        <DialogDescription>
          Buat kategori khusus agar pencatatan cashflow Anda lebih rapi.
        </DialogDescription>
      </DialogHeader>

      <form class="space-y-4" novalidate @submit="onSubmit">
        <!-- Tipe Kategori -->
        <div class="space-y-1.5">
          <Label>Tipe Kategori</Label>
          <div class="grid grid-cols-2 gap-2">
            <button
              type="button"
              :class="
                cn(
                  'min-h-11 rounded-lg border px-3 text-sm font-medium transition-colors cursor-pointer',
                  values.type === 'expense'
                    ? 'border-destructive-soft-border bg-destructive-soft text-destructive'
                    : 'border-border bg-card text-muted-foreground hover:bg-muted',
                )
              "
              @click="setFieldValue('type', 'expense')"
            >
              Pengeluaran
            </button>
            <button
              type="button"
              :class="
                cn(
                  'min-h-11 rounded-lg border px-3 text-sm font-medium transition-colors cursor-pointer',
                  values.type === 'income'
                    ? 'border-primary-soft-border bg-primary-soft text-primary'
                    : 'border-border bg-card text-muted-foreground hover:bg-muted',
                )
              "
              @click="setFieldValue('type', 'income')"
            >
              Pemasukan
            </button>
          </div>
        </div>

        <!-- Nama Kategori -->
        <div class="space-y-1.5">
          <Label for="category-create-name">Nama Kategori</Label>
          <Input
            id="category-create-name"
            v-model="name"
            v-bind="nameAttrs"
            type="text"
            placeholder="Contoh: Kopi, Langganan, Dividen"
            :disabled="isSubmitting"
          />
          <p v-if="errors.name" class="text-xs text-destructive">
            {{ errors.name }}
          </p>
        </div>

        <!-- Ikon -->
        <div class="space-y-1.5">
          <Label>Ikon</Label>
          <div class="flex flex-wrap gap-2">
            <button
              v-for="opt in CATEGORY_ICON_OPTIONS"
              :key="opt.value"
              type="button"
              :aria-label="opt.label"
              :class="
                cn(
                  'flex h-11 w-11 items-center justify-center rounded-lg border transition-colors cursor-pointer',
                  values.icon === opt.value
                    ? 'border-primary bg-primary-soft text-primary'
                    : 'border-border bg-card text-muted-foreground hover:bg-muted',
                )
              "
              @click="setFieldValue('icon', opt.value)"
            >
              <component
                :is="resolveCategoryIcon(opt.value)"
                class="h-4 w-4"
                :stroke-width="1.75"
              />
            </button>
          </div>
        </div>

        <!-- Warna -->
        <div class="space-y-1.5">
          <Label>Warna</Label>
          <div class="flex flex-wrap gap-2">
            <button
              v-for="swatch in CATEGORY_COLOR_PALETTE"
              :key="swatch.value"
              type="button"
              :aria-label="swatch.label"
              class="flex h-11 w-11 items-center justify-center rounded-lg border border-border transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
              :style="{ backgroundColor: swatch.value }"
              @click="setFieldValue('color', swatch.value)"
            >
              <Check
                v-if="values.color === swatch.value"
                class="h-4 w-4 text-primary-foreground"
                :stroke-width="2.25"
              />
            </button>
          </div>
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
          <Button
            type="submit"
            class="w-full sm:w-auto"
            :disabled="isSubmitting"
          >
            <Loader2 v-if="isSubmitting" class="h-4 w-4 animate-spin" />
            <span>Simpan Kategori</span>
          </Button>
        </DialogFooter>
      </form>
    </DialogContent>
  </Dialog>
</template>
