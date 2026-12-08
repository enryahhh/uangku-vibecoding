<script setup lang="ts">
import { ref } from 'vue'
import { RouterLink, useRouter } from 'vue-router'
import { useForm } from 'vee-validate'
import { toTypedSchema } from '@vee-validate/zod'
import { z } from 'zod'
import { AlertCircle, Loader2 } from 'lucide-vue-next'
import { useAuthStore } from '../application/useAuthStore'
import { Button } from '@/shared/components/ui/button'
import { CardContent } from '@/shared/components/ui/card'
import { Input } from '@/shared/components/ui/input'
import { Label } from '@/shared/components/ui/label'
import { Separator } from '@/shared/components/ui/separator'
import { useToast } from '@/shared/composables/useToast'
import AuthCardLayout from './AuthCardLayout.vue'

const router = useRouter()
const authStore = useAuthStore()
const toast = useToast()

const activeAction = ref<'email' | 'google' | null>(null)

const registerSchema = toTypedSchema(
  z
    .object({
      displayName: z
        .string({ required_error: 'Nama lengkap wajib diisi.' })
        .trim()
        .min(2, 'Nama lengkap minimal 2 karakter.'),
      email: z
        .string({ required_error: 'Email wajib diisi.' })
        .trim()
        .min(1, 'Email wajib diisi.')
        .email('Format email tidak valid.'),
      password: z
        .string({ required_error: 'Password wajib diisi.' })
        .min(6, 'Password minimal 6 karakter.'),
      confirmPassword: z
        .string({ required_error: 'Konfirmasi password wajib diisi.' })
        .min(1, 'Konfirmasi password wajib diisi.'),
    })
    .refine((data) => data.password === data.confirmPassword, {
      message: 'Konfirmasi password tidak cocok.',
      path: ['confirmPassword'],
    }),
)

const { handleSubmit, defineField, errors } = useForm({
  validationSchema: registerSchema,
  initialValues: {
    displayName: '',
    email: '',
    password: '',
    confirmPassword: '',
  },
})

const [displayName, displayNameAttrs] = defineField('displayName')
const [email, emailAttrs] = defineField('email')
const [password, passwordAttrs] = defineField('password')
const [confirmPassword, confirmPasswordAttrs] = defineField('confirmPassword')

const onSubmit = handleSubmit(async (values) => {
  activeAction.value = 'email'
  try {
    await authStore.registerWithEmail({
      displayName: values.displayName,
      email: values.email,
      password: values.password,
    })
    toast.success('Akun berhasil dibuat! Mari siapkan dompet pertamamu.')
    await router.replace({ name: 'onboarding' })
  } catch {
    // Error message is already stored in authStore.error
  } finally {
    activeAction.value = null
  }
})

async function handleGoogleSignup(): Promise<void> {
  activeAction.value = 'google'
  try {
    const profile = await authStore.loginWithGoogle()
    if (!profile) {
      toast.info('Pendaftaran dengan Google dibatalkan.')
      return
    }
    toast.success('Berhasil masuk dengan Google.')
    if (authStore.needsOnboarding) {
      await router.replace({ name: 'onboarding' })
    } else {
      await router.replace({ name: 'dashboard' })
    }
  } catch {
    // Error message is already stored in authStore.error
  } finally {
    activeAction.value = null
  }
}
</script>

<template>
  <AuthCardLayout
    title="Buat Akun UangKu"
    subtitle="Mulai kelola arus kas, dana sisihan, dan target tabungan dalam 1 menit."
    :config-error-message="authStore.configError?.userMessage"
  >
    <CardContent class="pt-6 space-y-5">
      <div
        v-if="authStore.error"
        role="alert"
        class="flex items-start gap-2.5 rounded-lg border border-destructive-soft-border bg-destructive-soft p-3.5 text-sm text-destructive"
      >
        <AlertCircle class="mt-0.5 h-4 w-4 shrink-0" :stroke-width="1.75" />
        <span>{{ authStore.error.userMessage }}</span>
      </div>

      <form class="space-y-4" novalidate @submit="onSubmit">
        <div class="space-y-1.5">
          <Label for="register-name">Nama Lengkap</Label>
          <Input
            id="register-name"
            v-model="displayName"
            v-bind="displayNameAttrs"
            type="text"
            autocomplete="name"
            placeholder="Contoh: Budi Santoso"
            :disabled="authStore.isLoading"
            @input="authStore.clearError()"
          />
          <p v-if="errors.displayName" class="text-xs text-destructive">
            {{ errors.displayName }}
          </p>
        </div>

        <div class="space-y-1.5">
          <Label for="register-email">Email</Label>
          <Input
            id="register-email"
            v-model="email"
            v-bind="emailAttrs"
            type="email"
            autocomplete="email"
            placeholder="nama@email.com"
            :disabled="authStore.isLoading"
            @input="authStore.clearError()"
          />
          <p v-if="errors.email" class="text-xs text-destructive">
            {{ errors.email }}
          </p>
        </div>

        <div class="space-y-1.5">
          <Label for="register-password">Password</Label>
          <Input
            id="register-password"
            v-model="password"
            v-bind="passwordAttrs"
            type="password"
            autocomplete="new-password"
            placeholder="Minimal 6 karakter"
            :disabled="authStore.isLoading"
            @input="authStore.clearError()"
          />
          <p v-if="errors.password" class="text-xs text-destructive">
            {{ errors.password }}
          </p>
        </div>

        <div class="space-y-1.5">
          <Label for="register-confirm-password">Konfirmasi Password</Label>
          <Input
            id="register-confirm-password"
            v-model="confirmPassword"
            v-bind="confirmPasswordAttrs"
            type="password"
            autocomplete="new-password"
            placeholder="Ulangi password"
            :disabled="authStore.isLoading"
            @input="authStore.clearError()"
          />
          <p v-if="errors.confirmPassword" class="text-xs text-destructive">
            {{ errors.confirmPassword }}
          </p>
        </div>

        <Button
          type="submit"
          class="w-full"
          :disabled="authStore.isLoading"
        >
          <Loader2
            v-if="activeAction === 'email' && authStore.isLoading"
            class="h-4 w-4 animate-spin"
          />
          <span>{{ activeAction === 'email' && authStore.isLoading ? 'Mendaftarkan...' : 'Daftar' }}</span>
        </Button>
      </form>

      <div class="relative flex items-center py-1">
        <Separator class="flex-1" />
        <span class="px-3 text-xs font-medium text-muted-foreground">atau</span>
        <Separator class="flex-1" />
      </div>

      <Button
        type="button"
        variant="outline"
        class="w-full"
        :disabled="authStore.isLoading"
        @click="handleGoogleSignup"
      >
        <Loader2
          v-if="activeAction === 'google' && authStore.isLoading"
          class="h-4 w-4 animate-spin"
        />
        <svg
          v-else
          class="h-4 w-4"
          viewBox="0 0 24 24"
          aria-hidden="true"
        >
          <path
            fill="currentColor"
            d="M21.35 11.1h-9.18v2.92h5.27c-.23 1.48-1.71 4.35-5.27 4.35-3.17 0-5.76-2.63-5.76-5.87s2.59-5.87 5.76-5.87c1.81 0 3.01.77 3.7 1.44l2.52-2.43C16.77 4.13 14.69 3.2 12.17 3.2 7.21 3.2 3.2 7.21 3.2 12.5s4.01 9.3 8.97 9.3c5.18 0 8.62-3.64 8.62-8.77 0-.59-.06-1.04-.14-1.48l.7-.45z"
          />
        </svg>
        <span>Daftar dengan Google</span>
      </Button>
    </CardContent>

    <template #footer>
      Sudah punya akun?
      <RouterLink
        to="/login"
        class="font-medium text-primary hover:underline underline-offset-4"
      >
        Masuk di sini
      </RouterLink>
    </template>
  </AuthCardLayout>
</template>
