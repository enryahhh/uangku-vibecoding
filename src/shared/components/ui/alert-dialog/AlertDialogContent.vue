<script setup lang="ts">
import type { HTMLAttributes } from 'vue'
import {
  AlertDialogContent as RekaAlertDialogContent,
  type AlertDialogContentEmits,
  type AlertDialogContentProps,
  AlertDialogOverlay,
  AlertDialogPortal,
  useForwardPropsEmits,
} from 'reka-ui'
import { cn } from '@/shared/utils/cn'

const props = defineProps<AlertDialogContentProps & { class?: HTMLAttributes['class'] }>()
const emits = defineEmits<AlertDialogContentEmits>()
const forwarded = useForwardPropsEmits(props, emits)
</script>

<template>
  <AlertDialogPortal>
    <AlertDialogOverlay
      class="fixed inset-0 z-50 bg-foreground/45 backdrop-blur-[1px]"
    />
    <RekaAlertDialogContent
      v-bind="forwarded"
      :class="
        cn(
          'fixed inset-x-0 bottom-0 z-50 flex max-h-[90dvh] w-full flex-col gap-4 overflow-y-auto rounded-t-2xl border border-border bg-card p-5 pb-[calc(1.25rem+env(safe-area-inset-bottom))] text-card-foreground shadow-lg focus-visible:outline-none sm:inset-auto sm:left-1/2 sm:top-1/2 sm:max-w-md sm:-translate-x-1/2 sm:-translate-y-1/2 sm:rounded-xl sm:p-6',
          props.class,
        )
      "
    >
      <div class="mx-auto h-1 w-10 shrink-0 rounded-full bg-border sm:hidden" aria-hidden="true" />
      <slot />
    </RekaAlertDialogContent>
  </AlertDialogPortal>
</template>
