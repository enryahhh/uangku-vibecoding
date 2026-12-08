<script setup lang="ts">
import type { HTMLAttributes } from 'vue'
import {
  DropdownMenuLabel as RekaDropdownMenuLabel,
  type DropdownMenuLabelProps,
} from 'reka-ui'
import { cn } from '@/shared/utils/cn'

const props = defineProps<DropdownMenuLabelProps & { class?: HTMLAttributes['class'] }>()
</script>

<template>
  <RekaDropdownMenuLabel
    :class="cn('px-2.5 py-1.5 text-xs font-medium text-muted-foreground', props.class)"
  >
    <slot />
  </RekaDropdownMenuLabel>
</template>
