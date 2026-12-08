<script setup lang="ts">
import type { HTMLAttributes } from 'vue'
import {
  DialogDescription as RekaDialogDescription,
  type DialogDescriptionProps,
} from 'reka-ui'
import { cn } from '@/shared/utils/cn'

const props = defineProps<DialogDescriptionProps & { class?: HTMLAttributes['class'] }>()
</script>

<template>
  <RekaDialogDescription
    :as="props.as"
    :as-child="props.asChild"
    :class="cn('text-sm text-muted-foreground', props.class)"
  >
    <slot />
  </RekaDialogDescription>
</template>
