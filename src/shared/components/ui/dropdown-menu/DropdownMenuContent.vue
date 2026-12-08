<script setup lang="ts">
import type { HTMLAttributes } from 'vue'
import {
  DropdownMenuContent as RekaDropdownMenuContent,
  type DropdownMenuContentEmits,
  type DropdownMenuContentProps,
  DropdownMenuPortal,
  useForwardPropsEmits,
} from 'reka-ui'
import { cn } from '@/shared/utils/cn'

const props = withDefaults(
  defineProps<DropdownMenuContentProps & { class?: HTMLAttributes['class'] }>(),
  {
    sideOffset: 6,
  },
)
const emits = defineEmits<DropdownMenuContentEmits>()
const forwarded = useForwardPropsEmits(props, emits)
</script>

<template>
  <DropdownMenuPortal>
    <RekaDropdownMenuContent
      v-bind="forwarded"
      :class="
        cn(
          'z-50 min-w-48 overflow-hidden rounded-xl border border-border bg-popover p-1.5 text-popover-foreground shadow-lg',
          props.class,
        )
      "
    >
      <slot />
    </RekaDropdownMenuContent>
  </DropdownMenuPortal>
</template>
