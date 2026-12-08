<script setup lang="ts">
import type { HTMLAttributes } from 'vue'
import { AlertDialogTitle as RekaAlertDialogTitle, type AlertDialogTitleProps } from 'reka-ui'
import { cn } from '@/shared/utils/cn'

const props = defineProps<AlertDialogTitleProps & { class?: HTMLAttributes['class'] }>()
</script>

<template>
  <RekaAlertDialogTitle
    :class="cn('text-base font-semibold leading-snug tracking-tight text-foreground', props.class)"
  >
    <slot />
  </RekaAlertDialogTitle>
</template>
