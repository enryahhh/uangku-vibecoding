<script setup lang="ts">
import type { HTMLAttributes } from 'vue'
import { AvatarRoot } from 'reka-ui'
import { cn } from '@/shared/utils/cn'

const props = defineProps<{ class?: HTMLAttributes['class'] }>()
</script>

<template>
  <AvatarRoot
    :class="
      cn(
        'relative flex h-9 w-9 shrink-0 overflow-hidden rounded-full bg-primary-soft border border-primary-soft-border',
        props.class,
      )
    "
  >
    <slot />
  </AvatarRoot>
</template>
