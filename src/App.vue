<script setup lang="ts">
import { RouterView } from 'vue-router'
import { Wallet } from 'lucide-vue-next'
import { useAuthStore } from '@/modules/auth'
import { Skeleton } from '@/shared/components/ui/skeleton'
import { Sonner } from '@/shared/components/ui/sonner'

const authStore = useAuthStore()
</script>

<template>
  <!-- Initial Auth Loading Splash / Skeleton (prevents redirect flicker) -->
  <div
    v-if="!authStore.isInitialized"
    class="min-h-dvh bg-background flex flex-col items-center justify-center px-4"
  >
    <div class="flex flex-col items-center gap-4 w-full max-w-xs">
      <div
        class="flex h-12 w-12 items-center justify-center rounded-xl bg-primary text-primary-foreground"
      >
        <Wallet class="h-6 w-6" :stroke-width="1.75" />
      </div>
      <div class="space-y-2 w-full">
        <Skeleton class="h-4 w-32 mx-auto" />
        <Skeleton class="h-3 w-48 mx-auto" />
      </div>
    </div>
  </div>

  <RouterView v-else />

  <Sonner />
</template>
