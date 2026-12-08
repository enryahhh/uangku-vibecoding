<script setup lang="ts">
import type { HTMLAttributes } from 'vue'
import { AvatarFallback as RekaAvatarFallback, type AvatarFallbackProps } from 'reka-ui'
import { cn } from '@/shared/utils/cn'

const props = defineProps<AvatarFallbackProps & { class?: HTMLAttributes['class'] }>()
</script>

<template>
  <RekaAvatarFallback
    :delay-ms="props.delayMs"
    :class="
      cn(
        'flex h-full w-full items-center justify-center rounded-full bg-primary-soft text-xs font-semibold text-primary-soft-foreground',
        props.class,
      )
    "
  >
    <slot />
  </RekaAvatarFallback>
</template>
