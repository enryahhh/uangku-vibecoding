<script setup lang="ts">
import { onMounted, ref } from 'vue'
import { useRouter } from 'vue-router'
import { useForm } from 'vee-validate'
import { toTypedSchema } from '@vee-validate/zod'
import { z } from 'zod'
import {
  AlertCircle,
  Banknote,
  CheckCircle2,
  Landmark,
  Loader2,
  PiggyBank,
  Smartphone,
} from 'lucide-vue-next'
import { useAuthStore } from '../application/useAuthStore'
import { DEFAULT_CATEGORIES } from '../domain/defaultCategories'
import type { OnboardingAccountType } from '../domain/auth.types'
import { Button } from '@/shared/components/ui/button'
import { CardContent } from '@/shared/components/ui/card'
import { Input } from '@/shared/components/ui/input'
import { Label } from '@/shared/components/ui/label'
import { Separator } from '@/shared/components/ui/separator'
import { useToast } from '@/shared/composables/useToast'
import { cn } from '@/shared/utils/cn'
import { formatIDR, formatIDRDigits, parseIDRInput } from '@/shared/utils/currency'
import AuthCardLayout from './AuthCardLayout.vue'

const router = useRouter()
const authStore = useAuthStore()
const toast = useToast()

const isSeeding = ref(false)
const activeSubmit = ref<'save' | 'skip' | null>(null)
const rawBalanceDisplay = ref('')

const ACCOUNT_TYPES: ReadonlyArray<{
  value: OnboardingAccountType
  label: string
  icon: typeof Landmark
}> = [
  { value: 'bank', label: 'Bank', icon: Landmark },
  { value: 'ewallet', label: 'E-Wallet', icon: Smartphone },
  { value: 'cash', label: 'Tunai', icon: Banknote },
  { value: 'savings', label: 'Tabungan', icon: PiggyBank },
]

const QUICK_PRESETS: ReadonlyArray<{ name: string; type: OnboardingAccountType }> = [
  { name: 'Dompet Tunai', type: 'cash' },
  { name: 'Tabungan BCA', type: 'bank' },
  { name: 'GoPay', type: 'ewallet' },
  { name: 'Tabungan Utama', type: 'savings' },
]

const onboardingSchema = toTypedSchema(
  z.object({
    accountName: z
      .string({ required_error: 'Nama akun wajib diisi.' })
      .trim()
      .min(1, 'Nama akun wajib diisi.')
      .max(40, 'Nama akun maksimal 40 karakter.'),
    accountType: z.enum(['bank', 'ewallet', 'cash', 'savings']),
    balance: z.number().int().min(0, 'Saldo tidak boleh negatif.'),
  }),
)

const { handleSubmit, defineField, errors, setFieldValue, values } = useForm({
  validationSchema: onboardingSchema,
  initialValues: {
    accountName: 'Dompet Tunai',
    accountType: 'cash' as OnboardingAccountType,
    balance: 0,
  },
})

const [accountName, accountNameAttrs] = defineField('accountName')

function applyPreset(preset: { name: string; type: OnboardingAccountType }): void {
  setFieldValue('accountName', preset.name)
  setFieldValue('accountType', preset.type)
}

function handleBalanceInput(rawValue: string): void {
  const numeric = parseIDRInput(rawValue)
  setFieldValue('balance', numeric)
  rawBalanceDisplay.value = formatIDRDigits(numeric)
}

onMounted(async () => {
  // Edge Case E3: Idempotent seeding if user refreshed /onboarding mid-flow
  isSeeding.value = true
  try {
    await authStore.ensureOnboardingSeeded()
  } catch {
    // Non-fatal; will also be retried on completeOnboarding
  } finally {
    isSeeding.value = false
  }
})

const onSaveAccount = handleSubmit(async (formValues) => {
  activeSubmit.value = 'save'
  try {
    await authStore.completeOnboarding({
      name: formValues.accountName,
      type: formValues.accountType,
      balance: formValues.balance,
    })
    toast.success('Akun awal berhasil disimpan. Selamat datang di UangKu!')
    await router.replace({ name: 'dashboard' })
  } catch {
    // Error is exposed via authStore.error
  } finally {
    activeSubmit.value = null
  }
})

async function handleSkip(): Promise<void> {
  activeSubmit.value = 'skip'
  try {
    await authStore.completeOnboarding()
    toast.success('Setup selesai. Anda bisa menambah akun kapan saja di menu Akun.')
    await router.replace({ name: 'dashboard' })
  } catch {
    // Error is exposed via authStore.error
  } finally {
    activeSubmit.value = null
  }
}
</script>

<template>
  <AuthCardLayout
    title="Siapkan UangKu Anda"
    subtitle="Dua langkah singkat agar catatan keuangan Anda langsung siap dipakai."
    max-width-class="max-w-lg"
  >
    <CardContent class="pt-6 space-y-6">
      <!-- Step 1: Completed automatically (Idempotent Profile & 13 Default Categories) -->
      <div class="rounded-xl border border-primary-soft-border bg-primary-soft p-4 space-y-2.5">
        <div class="flex items-start gap-2.5">
          <CheckCircle2
            class="mt-0.5 h-5 w-5 shrink-0 text-primary"
            :stroke-width="1.75"
          />
          <div class="min-w-0 flex-1">
            <div class="flex items-center justify-between gap-2">
              <p class="text-sm font-semibold text-primary-soft-foreground">
                Langkah 1: Profil & Kategori Default
              </p>
              <span class="text-xs font-medium text-primary tabular-nums">
                {{ isSeeding ? 'Menyiapkan...' : `${DEFAULT_CATEGORIES.length} kategori` }}
              </span>
            </div>
            <p class="mt-0.5 text-xs text-primary-soft-foreground/80">
              Kategori pemasukan (Gaji, Freelance, Bonus) dan pengeluaran (Keluarga, Makan & Minum, Transportasi, Tagihan, dll.) sudah disiapkan otomatis.
            </p>
          </div>
        </div>
      </div>

      <Separator />

      <!-- Step 2: Optional Quick Initial Account Form -->
      <div class="space-y-4">
        <div class="space-y-1">
          <p class="text-xs font-medium uppercase tracking-wider text-muted-foreground">
            Langkah 2 dari 2 · Opsional
          </p>
          <h2 class="text-base font-semibold text-foreground">
            Tambahkan Akun / Dompet Pertama
          </h2>
          <p class="text-sm text-muted-foreground">
            Masukkan 1 rekening bank, e-wallet, atau dompet tunai agar Dashboard langsung menampilkan saldo Anda.
          </p>
        </div>

        <div
          v-if="authStore.error"
          role="alert"
          class="flex items-start gap-2.5 rounded-lg border border-destructive-soft-border bg-destructive-soft p-3.5 text-sm text-destructive"
        >
          <AlertCircle class="mt-0.5 h-4 w-4 shrink-0" :stroke-width="1.75" />
          <span>{{ authStore.error.userMessage }}</span>
        </div>

        <!-- Quick Presets -->
        <div class="space-y-1.5">
          <p class="text-xs font-medium text-muted-foreground">Pilih cepat:</p>
          <div class="flex flex-wrap gap-2">
            <button
              v-for="preset in QUICK_PRESETS"
              :key="preset.name"
              type="button"
              :class="
                cn(
                  'min-h-9 rounded-full border px-3 py-1 text-xs font-medium transition-colors cursor-pointer',
                  values.accountName === preset.name && values.accountType === preset.type
                    ? 'border-primary bg-primary-soft text-primary'
                    : 'border-border bg-card text-muted-foreground hover:bg-muted hover:text-foreground',
                )
              "
              @click="applyPreset(preset)"
            >
              {{ preset.name }}
            </button>
          </div>
        </div>

        <form class="space-y-4" novalidate @submit="onSaveAccount">
          <!-- Account Type Selector (2x2 Mobile-First Grid) -->
          <div class="space-y-1.5">
            <Label>Tipe Akun</Label>
            <div class="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
              <button
                v-for="item in ACCOUNT_TYPES"
                :key="item.value"
                type="button"
                :class="
                  cn(
                    'flex min-h-11 flex-col items-center justify-center gap-1.5 rounded-lg border p-2.5 text-xs font-medium transition-colors cursor-pointer',
                    values.accountType === item.value
                      ? 'border-primary bg-primary-soft text-primary'
                      : 'border-border bg-card text-muted-foreground hover:bg-muted hover:text-foreground',
                  )
                "
                @click="setFieldValue('accountType', item.value)"
              >
                <component :is="item.icon" class="h-4 w-4" :stroke-width="1.75" />
                <span>{{ item.label }}</span>
              </button>
            </div>
          </div>

          <!-- Account Name -->
          <div class="space-y-1.5">
            <Label for="onboarding-account-name">Nama Akun</Label>
            <Input
              id="onboarding-account-name"
              v-model="accountName"
              v-bind="accountNameAttrs"
              type="text"
              placeholder="Contoh: Tabungan BCA / Dompet Tunai"
              :disabled="authStore.isLoading"
            />
            <p v-if="errors.accountName" class="text-xs text-destructive">
              {{ errors.accountName }}
            </p>
          </div>

          <!-- Initial Balance (Numeric Keypad, Anti iOS Zoom, Tabular Nums) -->
          <div class="space-y-1.5">
            <Label for="onboarding-balance">Saldo Saat Ini (Opsional)</Label>
            <div class="relative">
              <span
                class="pointer-events-none absolute inset-y-0 left-3 flex items-center text-sm font-medium text-muted-foreground"
              >
                Rp
              </span>
              <Input
                id="onboarding-balance"
                :model-value="rawBalanceDisplay"
                type="text"
                inputmode="numeric"
                pattern="[0-9]*"
                placeholder="0"
                class="pl-9 tabular-nums"
                :disabled="authStore.isLoading"
                @update:model-value="handleBalanceInput"
              />
            </div>
            <p class="text-xs text-muted-foreground tabular-nums">
              Saldo tersimpan: <span class="font-medium text-foreground">{{ formatIDR(values.balance ?? 0) }}</span>
            </p>
            <p v-if="errors.balance" class="text-xs text-destructive">
              {{ errors.balance }}
            </p>
          </div>

          <!-- Action Buttons -->
          <div class="flex flex-col gap-2.5 pt-2 sm:flex-row-reverse">
            <Button
              type="submit"
              class="w-full sm:flex-1"
              :disabled="authStore.isLoading"
            >
              <Loader2
                v-if="activeSubmit === 'save' && authStore.isLoading"
                class="h-4 w-4 animate-spin"
              />
              <span>{{ activeSubmit === 'save' && authStore.isLoading ? 'Menyimpan...' : 'Simpan & Mulai' }}</span>
            </Button>

            <Button
              type="button"
              variant="outline"
              class="w-full sm:w-auto"
              :disabled="authStore.isLoading"
              @click="handleSkip"
            >
              <Loader2
                v-if="activeSubmit === 'skip' && authStore.isLoading"
                class="h-4 w-4 animate-spin"
              />
              <span>Lewati dulu</span>
            </Button>
          </div>
        </form>
      </div>
    </CardContent>
  </AuthCardLayout>
</template>
