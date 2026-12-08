<script setup lang="ts">
import { computed, nextTick, ref, watch } from 'vue'
import { useRouter } from 'vue-router'
import { useForm } from 'vee-validate'
import { toTypedSchema } from '@vee-validate/zod'
import { z } from 'zod'
import {
  AlertCircle,
  ArrowDownLeft,
  ArrowLeftRight,
  ArrowUpRight,
  Loader2,
  Plus,
} from 'lucide-vue-next'
import { isAppError } from '@/core/errors/AppError'
import { calculateSafeToSpend, useAccountStore, type Account } from '@/modules/accounts'
import { Alert, AlertDescription, AlertTitle } from '@/shared/components/ui/alert'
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
import { Tabs, TabsList, TabsTrigger } from '@/shared/components/ui/tabs'
import { useToast } from '@/shared/composables/useToast'
import { formatIDR, formatIDRDigits, parseIDRInput } from '@/shared/utils/currency'
import { useRecordTransaction } from '../application/useRecordTransaction'
import { useTransactionStore } from '../application/useTransactionStore'
import { toDateKey } from '../domain/cashflowMetrics'
import type { CategoryType, CreateCategoryInput } from '../domain/category.types'
import type { TransactionType } from '../domain/transaction.types'
import CategoryQuickCreateDialog from './CategoryQuickCreateDialog.vue'
import GuardrailConfirmDialog from './GuardrailConfirmDialog.vue'

const router = useRouter()
const accountStore = useAccountStore()
const transactionStore = useTransactionStore()
const toast = useToast()

const {
  pendingConfirmation,
  submitTransaction,
  confirmPendingTransaction,
  cancelPendingTransaction,
} = useRecordTransaction()

const amountInputRef = ref<HTMLInputElement | null>(null)
const rawAmountDisplay = ref('')
const rawAdminFeeDisplay = ref('')
const categoryDialogOpen = ref(false)

const isEditMode = computed(() => transactionStore.editingTransaction !== null)

// Available accounts: all active accounts, plus any archived account already referenced by editingTransaction
const selectableAccounts = computed<Account[]>(() => {
  const active = accountStore.activeAccounts
  const editing = transactionStore.editingTransaction
  if (!editing) {
    return active
  }
  const extraIds = new Set<string>([editing.accountId])
  if (editing.toAccountId) {
    extraIds.add(editing.toAccountId)
  }
  const activeIds = new Set(active.map((a) => a.id))
  const archivedReferenced = accountStore.archivedAccounts.filter(
    (a) => extraIds.has(a.id) && !activeIds.has(a.id),
  )
  return [...active, ...archivedReferenced]
})

const transactionSchema = toTypedSchema(
  z
    .object({
      type: z.enum(['expense', 'income', 'transfer']),
      amount: z
        .number({ required_error: 'Nominal wajib diisi.' })
        .int()
        .positive('Nominal transaksi harus lebih besar dari Rp0.'),
      accountId: z.string().min(1, 'Akun wajib dipilih.'),
      toAccountId: z.string().optional(),
      adminFee: z.number().int().min(0, 'Biaya admin tidak boleh negatif.'),
      categoryId: z.string().optional(),
      dateStr: z.string().min(1, 'Tanggal wajib diisi.'),
      note: z.string().max(120, 'Catatan maksimal 120 karakter.'),
    })
    .superRefine((data, ctx) => {
      if (data.type === 'transfer') {
        if (!data.toAccountId) {
          ctx.addIssue({
            code: z.ZodIssueCode.custom,
            path: ['toAccountId'],
            message: 'Akun tujuan transfer wajib dipilih.',
          })
        } else if (data.toAccountId === data.accountId) {
          ctx.addIssue({
            code: z.ZodIssueCode.custom,
            path: ['toAccountId'],
            message: 'Akun asal dan akun tujuan tidak boleh sama.',
          })
        }
      } else if (!data.categoryId) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['categoryId'],
          message: 'Kategori wajib dipilih.',
        })
      }
    }),
)

const { handleSubmit, defineField, errors, resetForm, setFieldValue, values } = useForm({
  validationSchema: transactionSchema,
  initialValues: {
    type: 'expense' as TransactionType,
    amount: 0,
    accountId: '',
    toAccountId: '',
    adminFee: 0,
    categoryId: '',
    dateStr: toDateKey(new Date()),
    note: '',
  },
})

const [accountId] = defineField('accountId')
const [toAccountId] = defineField('toAccountId')
const [categoryId] = defineField('categoryId')
const [dateStr] = defineField('dateStr')
const [note] = defineField('note')

const filteredCategories = computed(() => {
  if (values.type === 'income') {
    return transactionStore.incomeCategories
  }
  return transactionStore.expenseCategories
})

const selectedSourceAccount = computed<Account | undefined>(() =>
  values.accountId ? accountStore.getAccountById(values.accountId) : undefined,
)

const sourceSafeToSpend = computed<number>(() => {
  const acc = selectedSourceAccount.value
  if (!acc) return 0
  return calculateSafeToSpend(acc.balance, acc.earmarkedTotal)
})

const categoryCreateDefaultType = computed<CategoryType>(() =>
  values.type === 'income' ? 'income' : 'expense',
)

const notePlaceholder = computed(() => {
  if (values.type === 'income') return 'Contoh: Gaji bulanan, Proyek freelance'
  if (values.type === 'transfer') return 'Contoh: Top up GoPay, Pindah ke tabungan'
  return 'Contoh: Makan siang, Kopi, Parkir'
})

function pickDefaultCategory(type: TransactionType): string {
  if (type === 'transfer') return ''
  const list =
    type === 'income'
      ? transactionStore.incomeCategories
      : transactionStore.expenseCategories
  return list[0]?.id ?? ''
}

function pickDefaultSecondAccount(firstAccountId: string): string {
  return selectableAccounts.value.find((acc) => acc.id !== firstAccountId)?.id ?? ''
}

function buildDateFromDateStr(str: string, existingDate?: Date): Date {
  const parts = str.split('-').map((p) => Number.parseInt(p, 10))
  const year = parts[0] || new Date().getFullYear()
  const month = (parts[1] || 1) - 1
  const day = parts[2] || 1

  const now = new Date()
  if (existingDate && toDateKey(existingDate) === str) {
    return new Date(existingDate.getTime())
  }
  if (toDateKey(now) === str) {
    return new Date(year, month, day, now.getHours(), now.getMinutes(), now.getSeconds())
  }
  return new Date(year, month, day, 12, 0, 0)
}

function initFormState(): void {
  const editing = transactionStore.editingTransaction
  if (editing) {
    resetForm({
      values: {
        type: editing.type,
        amount: editing.amount,
        accountId: editing.accountId,
        toAccountId: editing.toAccountId ?? '',
        adminFee: editing.adminFee,
        categoryId: editing.categoryId ?? '',
        dateStr: toDateKey(editing.date),
        note: editing.note,
      },
    })
    rawAmountDisplay.value = formatIDRDigits(editing.amount)
    rawAdminFeeDisplay.value = formatIDRDigits(editing.adminFee)
    return
  }

  const defaultType = transactionStore.quickAddDefaultType
  const firstAccountId = selectableAccounts.value[0]?.id ?? ''
  const secondAccountId = pickDefaultSecondAccount(firstAccountId)
  resetForm({
    values: {
      type: defaultType,
      amount: 0,
      accountId: firstAccountId,
      toAccountId: defaultType === 'transfer' ? secondAccountId : '',
      adminFee: 0,
      categoryId: pickDefaultCategory(defaultType),
      dateStr: toDateKey(new Date()),
      note: '',
    },
  })
  rawAmountDisplay.value = ''
  rawAdminFeeDisplay.value = ''
}

watch(
  () => [transactionStore.quickAddOpen, transactionStore.editingTransaction] as const,
  async ([isOpen]) => {
    if (!isOpen) {
      cancelPendingTransaction()
      return
    }
    initFormState()
    await nextTick()
    amountInputRef.value?.focus()
  },
)

// Backfill default account/category if store data finishes loading while dialog is open
watch(
  () => selectableAccounts.value,
  (accounts) => {
    if (!transactionStore.quickAddOpen || isEditMode.value) return
    if (!values.accountId && accounts[0]) {
      setFieldValue('accountId', accounts[0].id)
      if (values.type === 'transfer' && !values.toAccountId && accounts[1]) {
        setFieldValue('toAccountId', accounts[1].id)
      }
    }
  },
)

watch(
  () => filteredCategories.value,
  (cats) => {
    if (!transactionStore.quickAddOpen || values.type === 'transfer') return
    if (!values.categoryId && cats[0]) {
      setFieldValue('categoryId', cats[0].id)
    }
  },
)

function handleTabChange(nextTab: string | number): void {
  const nextType = nextTab as TransactionType
  if (nextType === values.type) return

  setFieldValue('type', nextType)
  if (nextType === 'transfer') {
    setFieldValue('categoryId', '')
    if (!values.toAccountId || values.toAccountId === values.accountId) {
      setFieldValue('toAccountId', pickDefaultSecondAccount(values.accountId))
    }
  } else {
    setFieldValue('toAccountId', '')
    setFieldValue('adminFee', 0)
    rawAdminFeeDisplay.value = ''
    const validCat = filteredCategories.value.some((c) => c.id === values.categoryId)
    if (!validCat) {
      setFieldValue('categoryId', pickDefaultCategory(nextType))
    }
  }
}

function handleAmountInput(event: Event): void {
  const target = event.target as HTMLInputElement
  const parsed = parseIDRInput(target.value)
  setFieldValue('amount', parsed)
  rawAmountDisplay.value = formatIDRDigits(parsed)
}

function handleAdminFeeInput(rawValue: string): void {
  const parsed = parseIDRInput(rawValue)
  setFieldValue('adminFee', parsed)
  rawAdminFeeDisplay.value = formatIDRDigits(parsed)
}

async function handleCreateCategory(payload: CreateCategoryInput): Promise<void> {
  try {
    const created = await transactionStore.createCategory(payload)
    categoryDialogOpen.value = false
    if (
      (values.type === 'income' && created.type === 'income') ||
      (values.type === 'expense' && created.type === 'expense')
    ) {
      setFieldValue('categoryId', created.id)
    }
    toast.success(`Kategori "${created.name}" berhasil ditambahkan.`)
  } catch (err) {
    toast.error(isAppError(err) ? err.userMessage : 'Gagal menambahkan kategori.')
  }
}

function handleDialogOpenChange(nextOpen: boolean): void {
  if (!nextOpen) {
    transactionStore.closeQuickAdd()
  }
}

function navigateToAccounts(): void {
  transactionStore.closeQuickAdd()
  void router.push({ name: 'accounts' })
}

const onSubmit = handleSubmit(async (formValues) => {
  const editing = transactionStore.editingTransaction
  const txDate = buildDateFromDateStr(formValues.dateStr, editing?.date)

  try {
    const outcome = await submitTransaction(
      {
        type: formValues.type,
        amount: formValues.amount,
        accountId: formValues.accountId,
        toAccountId: formValues.type === 'transfer' ? formValues.toAccountId : undefined,
        adminFee: formValues.type === 'transfer' ? formValues.adminFee : 0,
        categoryId: formValues.type !== 'transfer' ? formValues.categoryId : undefined,
        date: txDate,
        note: formValues.note.trim(),
      },
      editing,
    )

    if (outcome.status === 'saved') {
      const wasEdit = Boolean(editing)
      transactionStore.closeQuickAdd()
      toast.success(
        wasEdit ? 'Transaksi berhasil diperbarui.' : 'Transaksi berhasil dicatat.',
      )
    }
  } catch (err) {
    toast.error(isAppError(err) ? err.userMessage : 'Gagal menyimpan transaksi.')
  }
})

async function handleGuardrailConfirm(): Promise<void> {
  const wasEdit = Boolean(pendingConfirmation.value?.editingTransactionId)
  try {
    const saved = await confirmPendingTransaction()
    if (saved) {
      transactionStore.closeQuickAdd()
      toast.success(
        wasEdit
          ? 'Transaksi diperbarui (dengan konfirmasi guardrail).'
          : 'Transaksi dicatat (dengan konfirmasi guardrail).',
      )
    }
  } catch (err) {
    toast.error(isAppError(err) ? err.userMessage : 'Gagal menyimpan transaksi.')
  }
}
</script>

<template>
  <Dialog :open="transactionStore.quickAddOpen" @update:open="handleDialogOpenChange">
    <DialogContent class="sm:max-w-lg">
      <DialogHeader>
        <DialogTitle>
          {{ isEditMode ? 'Edit Transaksi' : 'Catat Transaksi' }}
        </DialogTitle>
        <DialogDescription>
          {{
            isEditMode
              ? 'Perubahan nominal, tipe, atau akun akan mengoreksi saldo secara otomatis.'
              : 'Catat pemasukan, pengeluaran, atau transfer antar akun dalam hitungan detik.'
          }}
        </DialogDescription>
      </DialogHeader>

      <!-- Guard when user has no active accounts yet -->
      <Alert v-if="selectableAccounts.length === 0" variant="warning">
        <AlertCircle class="mt-0.5 h-4 w-4 shrink-0" :stroke-width="1.75" />
        <div class="flex-1 space-y-2">
          <AlertTitle>Belum ada akun aktif</AlertTitle>
          <AlertDescription>
            Tambahkan minimal satu rekening bank, e-wallet, atau dompet tunai sebelum mencatat transaksi.
          </AlertDescription>
          <Button type="button" size="sm" @click="navigateToAccounts">
            Buat Akun Sekarang
          </Button>
        </div>
      </Alert>

      <form v-else class="space-y-4" novalidate @submit="onSubmit">
        <!-- 3-Tab Transaction Type Switcher -->
        <Tabs :model-value="values.type" @update:model-value="handleTabChange">
          <TabsList class="grid w-full grid-cols-3">
            <TabsTrigger value="expense" class="gap-1.5">
              <ArrowUpRight class="h-4 w-4 text-destructive" :stroke-width="1.75" />
              <span>Pengeluaran</span>
            </TabsTrigger>
            <TabsTrigger value="income" class="gap-1.5">
              <ArrowDownLeft class="h-4 w-4 text-primary" :stroke-width="1.75" />
              <span>Pemasukan</span>
            </TabsTrigger>
            <TabsTrigger value="transfer" class="gap-1.5">
              <ArrowLeftRight class="h-4 w-4 text-transfer" :stroke-width="1.75" />
              <span>Transfer</span>
            </TabsTrigger>
          </TabsList>
        </Tabs>

        <!-- Large Prominent IDR Nominal Input (Auto-Focused) -->
        <div class="space-y-1.5">
          <Label for="quick-add-amount">Nominal</Label>
          <div class="relative">
            <span
              class="pointer-events-none absolute inset-y-0 left-3.5 flex items-center text-lg font-semibold text-muted-foreground"
            >
              Rp
            </span>
            <input
              id="quick-add-amount"
              ref="amountInputRef"
              :value="rawAmountDisplay"
              type="text"
              inputmode="numeric"
              pattern="[0-9]*"
              placeholder="0"
              autocomplete="off"
              :disabled="transactionStore.isSubmitting"
              class="flex min-h-14 w-full rounded-xl border border-input bg-muted/40 py-2.5 pl-11 pr-4 text-2xl font-semibold tracking-tight text-foreground tabular-nums transition-colors placeholder:text-muted-foreground/60 focus-visible:border-primary focus-visible:bg-card focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:cursor-not-allowed disabled:opacity-50"
              @input="handleAmountInput"
            />
          </div>
          <p v-if="errors.amount" class="text-xs text-destructive">
            {{ errors.amount }}
          </p>
        </div>

        <!-- Source Account + Safe-to-Spend Helper -->
        <div class="space-y-1.5">
          <Label for="quick-add-account">
            {{ values.type === 'transfer' ? 'Akun Asal' : 'Akun / Platform' }}
          </Label>
          <select
            id="quick-add-account"
            v-model="accountId"
            :disabled="transactionStore.isSubmitting"
            class="flex min-h-11 w-full rounded-lg border border-input bg-card px-3 py-2 text-base sm:text-sm text-foreground transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:cursor-not-allowed disabled:opacity-50"
          >
            <option value="" disabled>Pilih akun</option>
            <option v-for="acc in selectableAccounts" :key="acc.id" :value="acc.id">
              {{ acc.name }} ({{ formatIDR(acc.balance) }})
            </option>
          </select>
          <p
            v-if="selectedSourceAccount"
            class="text-xs text-muted-foreground tabular-nums"
          >
            Saldo aman dipakai:
            <span
              :class="[
                'font-semibold',
                sourceSafeToSpend < 0 ? 'text-destructive' : 'text-primary',
              ]"
            >
              {{ formatIDR(sourceSafeToSpend) }}
            </span>
            <span v-if="selectedSourceAccount.earmarkedTotal > 0" class="text-muted-foreground">
              · Disisihkan {{ formatIDR(selectedSourceAccount.earmarkedTotal) }}
            </span>
          </p>
          <p v-if="errors.accountId" class="text-xs text-destructive">
            {{ errors.accountId }}
          </p>
        </div>

        <!-- Transfer-only: Destination Account + Optional Admin Fee -->
        <template v-if="values.type === 'transfer'">
          <div class="space-y-1.5">
            <Label for="quick-add-to-account">Akun Tujuan</Label>
            <select
              id="quick-add-to-account"
              v-model="toAccountId"
              :disabled="transactionStore.isSubmitting"
              class="flex min-h-11 w-full rounded-lg border border-input bg-card px-3 py-2 text-base sm:text-sm text-foreground transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:cursor-not-allowed disabled:opacity-50"
            >
              <option value="" disabled>Pilih akun tujuan</option>
              <option v-for="acc in selectableAccounts" :key="acc.id" :value="acc.id">
                {{ acc.name }} ({{ formatIDR(acc.balance) }})
              </option>
            </select>
            <p v-if="errors.toAccountId" class="text-xs text-destructive">
              {{ errors.toAccountId }}
            </p>
          </div>

          <div class="space-y-1.5">
            <Label for="quick-add-admin-fee">Biaya Admin (Opsional)</Label>
            <div class="relative">
              <span
                class="pointer-events-none absolute inset-y-0 left-3 flex items-center text-sm font-medium text-muted-foreground"
              >
                Rp
              </span>
              <Input
                id="quick-add-admin-fee"
                :model-value="rawAdminFeeDisplay"
                type="text"
                inputmode="numeric"
                pattern="[0-9]*"
                placeholder="0"
                class="pl-9 tabular-nums"
                :disabled="transactionStore.isSubmitting"
                @update:model-value="handleAdminFeeInput"
              />
            </div>
            <p class="text-xs text-muted-foreground">
              Nominal transfer tidak dihitung sebagai pengeluaran; biaya admin dicatat sebagai pengeluaran Biaya Admin.
            </p>
            <p v-if="errors.adminFee" class="text-xs text-destructive">
              {{ errors.adminFee }}
            </p>
          </div>
        </template>

        <!-- Income / Expense: Category Selector + Quick Add Category -->
        <div v-else class="space-y-1.5">
          <div class="flex items-center justify-between gap-2">
            <Label for="quick-add-category">Kategori</Label>
            <button
              type="button"
              class="inline-flex items-center gap-1 rounded-md px-2 py-1 text-xs font-medium text-primary transition-colors hover:bg-primary-soft cursor-pointer"
              @click="categoryDialogOpen = true"
            >
              <Plus class="h-3.5 w-3.5" :stroke-width="2" />
              <span>Kategori Baru</span>
            </button>
          </div>
          <select
            id="quick-add-category"
            v-model="categoryId"
            :disabled="transactionStore.isSubmitting"
            class="flex min-h-11 w-full rounded-lg border border-input bg-card px-3 py-2 text-base sm:text-sm text-foreground transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:cursor-not-allowed disabled:opacity-50"
          >
            <option value="" disabled>Pilih kategori</option>
            <option v-for="cat in filteredCategories" :key="cat.id" :value="cat.id">
              {{ cat.name }}
            </option>
          </select>
          <p v-if="errors.categoryId" class="text-xs text-destructive">
            {{ errors.categoryId }}
          </p>
        </div>

        <!-- Date & Note -->
        <div class="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <div class="space-y-1.5">
            <Label for="quick-add-date">Tanggal</Label>
            <Input
              id="quick-add-date"
              v-model="dateStr"
              type="date"
              class="tabular-nums"
              :disabled="transactionStore.isSubmitting"
            />
            <p v-if="errors.dateStr" class="text-xs text-destructive">
              {{ errors.dateStr }}
            </p>
          </div>

          <div class="space-y-1.5">
            <Label for="quick-add-note">Catatan (Opsional)</Label>
            <Input
              id="quick-add-note"
              v-model="note"
              type="text"
              :placeholder="notePlaceholder"
              :disabled="transactionStore.isSubmitting"
            />
            <p v-if="errors.note" class="text-xs text-destructive">
              {{ errors.note }}
            </p>
          </div>
        </div>

        <DialogFooter>
          <Button
            type="button"
            variant="outline"
            class="w-full sm:w-auto"
            :disabled="transactionStore.isSubmitting"
            @click="transactionStore.closeQuickAdd()"
          >
            Batal
          </Button>
          <Button
            type="submit"
            class="w-full sm:w-auto"
            :disabled="transactionStore.isSubmitting"
          >
            <Loader2 v-if="transactionStore.isSubmitting" class="h-4 w-4 animate-spin" />
            <span>{{ isEditMode ? 'Simpan Perubahan' : 'Simpan Transaksi' }}</span>
          </Button>
        </DialogFooter>
      </form>
    </DialogContent>
  </Dialog>

  <!-- Safe-to-Spend & Negative Balance Guardrail AlertDialog -->
  <GuardrailConfirmDialog
    :open="pendingConfirmation !== null"
    :confirmation="pendingConfirmation"
    :is-submitting="transactionStore.isSubmitting"
    @confirm="handleGuardrailConfirm"
    @cancel="cancelPendingTransaction"
  />

  <!-- Inline Category Quick Create Dialog -->
  <CategoryQuickCreateDialog
    v-model:open="categoryDialogOpen"
    :default-type="categoryCreateDefaultType"
    :is-submitting="transactionStore.isSubmitting"
    @submit="handleCreateCategory"
  />
</template>
