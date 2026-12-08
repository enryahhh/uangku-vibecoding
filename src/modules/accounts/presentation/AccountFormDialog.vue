<script setup lang="ts">
import { computed, ref, watch, type Component } from 'vue'
import { useForm } from 'vee-validate'
import { toTypedSchema } from '@vee-validate/zod'
import { z } from 'zod'
import {
  Banknote,
  Check,
  CreditCard,
  Landmark,
  Loader2,
  PiggyBank,
  Smartphone,
  Wallet,
} from 'lucide-vue-next'
import {
  ACCOUNT_COLOR_PALETTE,
  ACCOUNT_ICON_OPTIONS,
  ACCOUNT_TYPE_META,
  type Account,
  type AccountType,
  type CreateAccountInput,
  type UpdateAccountInput,
} from '../domain/account.types'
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
import { formatIDR, formatIDRDigits, parseIDRInput } from '@/shared/utils/currency'

const props = defineProps<{
  open: boolean
  account: Account | null
  isSubmitting?: boolean
}>()

const emit = defineEmits<{
  'update:open': [value: boolean]
  submitCreate: [payload: CreateAccountInput]
  submitUpdate: [accountId: string, payload: UpdateAccountInput]
}>()

const ICON_MAP: Record<string, Component> = {
  Landmark,
  Smartphone,
  Banknote,
  PiggyBank,
  Wallet,
  CreditCard,
}

const ACCOUNT_TYPES: ReadonlyArray<{ value: AccountType; label: string; icon: Component }> = [
  { value: 'bank', label: 'Bank', icon: Landmark },
  { value: 'ewallet', label: 'E-Wallet', icon: Smartphone },
  { value: 'cash', label: 'Tunai', icon: Banknote },
  { value: 'savings', label: 'Tabungan', icon: PiggyBank },
]

const isEditMode = computed(() => props.account !== null)
const rawBalanceDisplay = ref('')

const accountSchema = toTypedSchema(
  z.object({
    name: z
      .string({ required_error: 'Nama akun wajib diisi.' })
      .trim()
      .min(1, 'Nama akun wajib diisi.')
      .max(40, 'Nama akun maksimal 40 karakter.'),
    type: z.enum(['bank', 'ewallet', 'cash', 'savings']),
    balance: z.number().int().min(0, 'Saldo tidak boleh negatif.'),
    color: z.string().min(1),
    icon: z.string().min(1),
  }),
)

const { handleSubmit, defineField, errors, resetForm, setFieldValue, values } = useForm({
  validationSchema: accountSchema,
  initialValues: {
    name: '',
    type: 'bank' as AccountType,
    balance: 0,
    color: ACCOUNT_TYPE_META.bank.color,
    icon: ACCOUNT_TYPE_META.bank.icon,
  },
})

const [name, nameAttrs] = defineField('name')

watch(
  () => [props.open, props.account] as const,
  ([isOpen, acc]) => {
    if (!isOpen) return
    if (acc) {
      resetForm({
        values: {
          name: acc.name,
          type: acc.type,
          balance: Math.max(0, acc.balance),
          color: acc.color,
          icon: acc.icon,
        },
      })
      rawBalanceDisplay.value = formatIDRDigits(Math.max(0, acc.balance))
    } else {
      resetForm({
        values: {
          name: '',
          type: 'bank',
          balance: 0,
          color: ACCOUNT_TYPE_META.bank.color,
          icon: ACCOUNT_TYPE_META.bank.icon,
        },
      })
      rawBalanceDisplay.value = ''
    }
  },
  { immediate: true },
)

function selectType(type: AccountType): void {
  setFieldValue('type', type)
  if (!isEditMode.value) {
    setFieldValue('icon', ACCOUNT_TYPE_META[type].icon)
    setFieldValue('color', ACCOUNT_TYPE_META[type].color)
  }
}

function handleBalanceInput(rawValue: string): void {
  const parsed = parseIDRInput(rawValue)
  setFieldValue('balance', parsed)
  rawBalanceDisplay.value = formatIDRDigits(parsed)
}

const onSubmit = handleSubmit((formValues) => {
  if (props.account) {
    emit('submitUpdate', props.account.id, {
      name: formValues.name.trim(),
      type: formValues.type,
      balance: formValues.balance,
      color: formValues.color,
      icon: formValues.icon,
    })
  } else {
    emit('submitCreate', {
      name: formValues.name.trim(),
      type: formValues.type,
      balance: formValues.balance,
      color: formValues.color,
      icon: formValues.icon,
    })
  }
})
</script>

<template>
  <Dialog :open="open" @update:open="emit('update:open', $event)">
    <DialogContent>
      <DialogHeader>
        <DialogTitle>
          {{ isEditMode ? 'Edit Akun' : 'Tambah Akun Baru' }}
        </DialogTitle>
        <DialogDescription>
          {{
            isEditMode
              ? 'Perbarui detail akun, warna, ikon, atau sesuaikan saldo aktual Anda.'
              : 'Catat rekening bank, e-wallet, dompet tunai, atau tabungan Anda.'
          }}
        </DialogDescription>
      </DialogHeader>

      <form class="space-y-4" novalidate @submit="onSubmit">
        <!-- Tipe Akun -->
        <div class="space-y-1.5">
          <Label>Tipe Akun</Label>
          <div class="grid grid-cols-2 gap-2 sm:grid-cols-4">
            <button
              v-for="item in ACCOUNT_TYPES"
              :key="item.value"
              type="button"
              :class="
                cn(
                  'flex min-h-11 flex-col items-center justify-center gap-1 rounded-lg border px-2.5 py-2 text-xs font-medium transition-colors cursor-pointer',
                  values.type === item.value
                    ? 'border-primary bg-primary-soft text-primary'
                    : 'border-border bg-card text-muted-foreground hover:bg-muted hover:text-foreground',
                )
              "
              @click="selectType(item.value)"
            >
              <component :is="item.icon" class="h-4 w-4" :stroke-width="1.75" />
              <span>{{ item.label }}</span>
            </button>
          </div>
        </div>

        <!-- Nama Akun -->
        <div class="space-y-1.5">
          <Label for="account-form-name">Nama Akun</Label>
          <Input
            id="account-form-name"
            v-model="name"
            v-bind="nameAttrs"
            type="text"
            placeholder="Contoh: Tabungan BCA, GoPay, Dompet Tunai"
            :disabled="isSubmitting"
          />
          <p v-if="errors.name" class="text-xs text-destructive">
            {{ errors.name }}
          </p>
        </div>

        <!-- Saldo -->
        <div class="space-y-1.5">
          <Label for="account-form-balance">
            {{ isEditMode ? 'Penyesuaian Saldo Aktual' : 'Saldo Awal' }}
          </Label>
          <div class="relative">
            <span
              class="pointer-events-none absolute inset-y-0 left-3 flex items-center text-sm font-medium text-muted-foreground"
            >
              Rp
            </span>
            <Input
              id="account-form-balance"
              :model-value="rawBalanceDisplay"
              type="text"
              inputmode="numeric"
              pattern="[0-9]*"
              placeholder="0"
              class="pl-9 tabular-nums"
              :disabled="isSubmitting"
              @update:model-value="handleBalanceInput"
            />
          </div>
          <p class="text-xs text-muted-foreground tabular-nums">
            Saldo tersimpan:
            <span class="font-medium text-foreground">{{ formatIDR(values.balance ?? 0) }}</span>
          </p>
          <p v-if="errors.balance" class="text-xs text-destructive">
            {{ errors.balance }}
          </p>
        </div>

        <!-- Ikon & Warna -->
        <div class="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div class="space-y-1.5">
            <Label>Ikon</Label>
            <div class="flex flex-wrap gap-2">
              <button
                v-for="opt in ACCOUNT_ICON_OPTIONS"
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
                <component :is="ICON_MAP[opt.value]" class="h-4 w-4" :stroke-width="1.75" />
              </button>
            </div>
          </div>

          <div class="space-y-1.5">
            <Label>Aksen Warna</Label>
            <div class="flex flex-wrap gap-2">
              <button
                v-for="swatch in ACCOUNT_COLOR_PALETTE"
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
            <span>{{ isEditMode ? 'Simpan Perubahan' : 'Simpan Akun' }}</span>
          </Button>
        </DialogFooter>
      </form>
    </DialogContent>
  </Dialog>
</template>
