<script setup lang="ts">
import { ref } from 'vue'
import { RouterLink, useRoute, useRouter } from 'vue-router'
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

const route = useRoute()
const router = useRouter()
const authStore = useAuthStore()
const toast = useToast()

const activeAction = ref<'email' | 'google' | null>(null)

const loginSchema = toTypedSchema(
  z.object({
    email: z
      .string({ required_error: 'Email wajib diisi.' })
      .trim()
      .min(1, 'Email wajib diisi.')
      .email('Format email tidak valid.'),
    password: z
      .string({ required_error: 'Password wajib diisi.' })
      .min(1, 'Password wajib diisi.'),
  }),
)

const { handleSubmit, defineField, errors } = useForm({
  validationSchema: loginSchema,
  initialValues: {
    email: '',
    password: '',
  },
})

const [email, emailAttrs] = defineField('email')
const [password, passwordAttrs] = defineField('password')

async function navigateAfterLogin(): Promise<void> {
  if (authStore.needsOnboarding) {
    await router.replace({ name: 'onboarding' })
    return
  }
  const redirectPath = typeof route.query.redirect === 'string' ? route.query.redirect : '/'
  await router.replace(redirectPath)
}

const onSubmit = handleSubmit(async (values) => {
  activeAction.value = 'email'
  try {
    await authStore.loginWithEmail({
      email: values.email,
      password: values.password,
    })
    toast.success('Selamat datang kembali!')
    await navigateAfterLogin()
  } catch {
    // Error message is already stored in authStore.error
  } finally {
    activeAction.value = null
  }
})

async function handleGoogleLogin(): Promise<void> {
  activeAction.value = 'google'
  try {
    const profile = await authStore.loginWithGoogle()
    if (!profile) {
      // Edge Case E2: Popup ditutup user — feedback tenang tanpa error merah
      toast.info('Login dengan Google dibatalkan.')
      return
    }
    toast.success('Berhasil masuk dengan Google.')
    await navigateAfterLogin()
  } catch {
    // Error message is already stored in authStore.error
  } finally {
    activeAction.value = null
  }
}
</script>

<template>
  <AuthCardLayout
    title="Masuk ke UangKu"
    subtitle="Pantau saldo aman dipakai, budget bulanan, dan target keuangan Anda."
    :config-error-message="authStore.configError?.userMessage"
  >
    <CardContent class="pt-6 space-y-5">
      <!-- Friendly Indonesian Error Alert -->
      <div
        v-if="authStore.error"
        role="alert"
        class="flex items-start gap-2.5 rounded-lg border border-destructive-soft-border bg-destructive-soft p-3.5 text-sm text-destructive"
      >
        <AlertCircle class="mt-0.5 h-4 w-4 shrink-0" :stroke-width="1.75" />
        <span>{{ authStore.error.userMessage }}</span>
      </div>

      <!-- Email / Password Form -->
      <form class="space-y-4" novalidate @submit="onSubmit">
        <div class="space-y-1.5">
          <Label for="login-email">Email</Label>
          <Input
            id="login-email"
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
          <Label for="login-password">Password</Label>
          <Input
            id="login-password"
            v-model="password"
            v-bind="passwordAttrs"
            type="password"
            autocomplete="current-password"
            placeholder="Masukkan password"
            :disabled="authStore.isLoading"
            @input="authStore.clearError()"
          />
          <p v-if="errors.password" class="text-xs text-destructive">
            {{ errors.password }}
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
          <span>{{ activeAction === 'email' && authStore.isLoading ? 'Memproses...' : 'Masuk' }}</span>
        </Button>
      </form>

      <div class="relative flex items-center py-1">
        <Separator class="flex-1" />
        <span class="px-3 text-xs font-medium text-muted-foreground">atau</span>
        <Separator class="flex-1" />
      </div>

      <!-- Google Sign-In -->
      <Button
        type="button"
        variant="outline"
        class="w-full"
        :disabled="authStore.isLoading"
        @click="handleGoogleLogin"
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
        <span>Lanjutkan dengan Google</span>
      </Button>
    </CardContent>

    <template #footer>
      Belum punya akun?
      <RouterLink
        to="/register"
        class="font-medium text-primary hover:underline underline-offset-4"
      >
        Daftar sekarang
      </RouterLink>
    </template>
  </AuthCardLayout>
</template>
