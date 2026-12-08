<script setup lang="ts">
import type { HTMLAttributes } from 'vue'
import {
  AlertDialogDescription as RekaAlertDialogDescription,
  type AlertDialogDescriptionProps,
} from 'reka-ui'
import { cn } from '@/shared/utils/cn'

const props = defineProps<AlertDialogDescriptionProps & { class?: HTMLAttributes['class'] }>()
</script>

<template>
  <RekaAlertDialogDescription :class="cn('text-sm text-muted-foreground', props.class)">
    <slot />
  </RekaAlertDialogDescription>
</template>
