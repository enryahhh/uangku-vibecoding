<script setup lang="ts">
import { CheckCircle2, Layers } from 'lucide-vue-next'
import { useAuthStore, DEFAULT_CATEGORIES } from '@/modules/auth'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/shared/components/ui/card'
import { formatIDR } from '@/shared/utils/currency'

defineProps<{
  title: string
  subtitle: string
  specId: string
}>()

const authStore = useAuthStore()
</script>

<template>
  <div class="space-y-5">
    <div class="space-y-1">
      <h1 class="text-2xl font-semibold tracking-tight text-foreground">
        {{ title }}
      </h1>
      <p class="text-sm text-muted-foreground">
        {{ subtitle }}
      </p>
    </div>

    <Card>
      <CardHeader>
        <div class="flex items-center justify-between gap-3">
          <div class="flex items-center gap-2.5">
            <span
              class="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-primary-soft text-primary border border-primary-soft-border"
            >
              <CheckCircle2 class="h-5 w-5" :stroke-width="1.75" />
            </span>
            <div>
              <CardTitle>
                Halo, {{ authStore.user?.displayName ?? 'Pengguna UangKu' }}
              </CardTitle>
              <CardDescription class="mt-0.5">
                Pondasi autentikasi & kategori default Anda sudah siap.
              </CardDescription>
            </div>
          </div>
          <span
            class="inline-flex shrink-0 items-center rounded-full border border-primary-soft-border bg-primary-soft px-2.5 py-1 text-xs font-medium text-primary-soft-foreground"
          >
            {{ specId }}
          </span>
        </div>
      </CardHeader>
      <CardContent class="space-y-4">
        <div class="grid grid-cols-1 gap-3 sm:grid-cols-3">
          <div class="rounded-lg border border-primary-soft-border bg-primary-soft p-4">
            <p class="text-xs font-medium text-primary-soft-foreground">
              Safe-to-Spend
            </p>
            <p class="mt-1 text-xl font-semibold text-primary tabular-nums">
              {{ formatIDR(0) }}
            </p>
          </div>
          <div class="rounded-lg border border-border bg-muted/60 p-4">
            <p class="text-xs font-medium text-muted-foreground">
              Kategori Default Siap
            </p>
            <p class="mt-1 text-xl font-semibold text-foreground tabular-nums">
              {{ DEFAULT_CATEGORIES.length }} pos
            </p>
          </div>
          <div class="rounded-lg border border-earmark-soft-border bg-earmark-soft p-4">
            <p class="text-xs font-medium text-earmark">
              Mata Uang Aktif
            </p>
            <p class="mt-1 text-xl font-semibold text-earmark tabular-nums">
              {{ authStore.user?.currency ?? 'IDR' }}
            </p>
          </div>
        </div>

        <div class="flex items-start gap-2.5 rounded-lg border border-border bg-muted/40 p-3.5 text-sm text-muted-foreground">
          <Layers class="mt-0.5 h-4 w-4 shrink-0 text-primary" :stroke-width="1.75" />
          <p>
            Halaman <span class="font-medium text-foreground">{{ title }}</span> merupakan placeholder pada
            <span class="font-medium text-foreground">SPEC-001</span> dan akan diisi fitur lengkap pada
            <span class="font-medium text-foreground">{{ specId }}</span>.
          </p>
        </div>
      </CardContent>
    </Card>
  </div>
</template>
