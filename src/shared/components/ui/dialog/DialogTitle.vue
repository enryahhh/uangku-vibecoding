<script setup lang="ts">
import type { HTMLAttributes } from 'vue'
import { DialogTitle as RekaDialogTitle, type DialogTitleProps } from 'reka-ui'
import { cn } from '@/shared/utils/cn'

const props = defineProps<DialogTitleProps & { class?: HTMLAttributes['class'] }>()
</script>

<template>
  <RekaDialogTitle
    :as="props.as"
    :as-child="props.asChild"
    :class="cn('text-base font-semibold leading-snug tracking-tight text-foreground', props.class)"
  >
    <slot />
  </RekaDialogTitle>
</template>
