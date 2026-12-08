<script setup lang="ts">
import { AlertTriangle, Wallet } from 'lucide-vue-next'
import { Card } from '@/shared/components/ui/card'

defineProps<{
  title: string
  subtitle?: string
  configErrorMessage?: string | null
  maxWidthClass?: string
}>()
</script>

<template>
  <div class="min-h-dvh bg-background px-4 py-8 sm:py-12 flex flex-col items-center justify-center">
    <div :class="['w-full space-y-6', maxWidthClass ?? 'max-w-md']">
      <!-- Brand Header -->
      <div class="flex flex-col items-center text-center space-y-2.5">
        <div
          class="flex h-11 w-11 items-center justify-center rounded-xl bg-primary text-primary-foreground"
        >
          <Wallet class="h-6 w-6" :stroke-width="1.75" />
        </div>
        <div class="space-y-1">
          <h1 class="text-2xl font-semibold tracking-tight text-foreground">
            {{ title }}
          </h1>
          <p v-if="subtitle" class="text-sm text-muted-foreground">
            {{ subtitle }}
          </p>
        </div>
      </div>

      <!-- Edge Case E5: Diagnostic banner when Firebase env vars are missing -->
      <div
        v-if="configErrorMessage"
        role="alert"
        class="flex items-start gap-3 rounded-xl border border-warning-soft-border bg-warning-soft p-4 text-sm text-warning"
      >
        <AlertTriangle class="mt-0.5 h-4 w-4 shrink-0" :stroke-width="1.75" />
        <div class="space-y-1 min-w-0">
          <p class="font-semibold">Konfigurasi Firebase Diperlukan</p>
          <p class="text-xs leading-relaxed break-words">
            {{ configErrorMessage }}
          </p>
        </div>
      </div>

      <!-- Main Card Container -->
      <Card>
        <slot />
      </Card>

      <!-- Footer slot -->
      <div v-if="$slots.footer" class="text-center text-sm text-muted-foreground">
        <slot name="footer" />
      </div>
    </div>
  </div>
</template>
