<script setup lang="ts">
import type { HTMLAttributes } from 'vue'
import {
  DropdownMenuItem as RekaDropdownMenuItem,
  type DropdownMenuItemEmits,
  type DropdownMenuItemProps,
  useForwardPropsEmits,
} from 'reka-ui'
import { cn } from '@/shared/utils/cn'

const props = defineProps<DropdownMenuItemProps & { class?: HTMLAttributes['class'] }>()
const emits = defineEmits<DropdownMenuItemEmits>()
const forwarded = useForwardPropsEmits(props, emits)
</script>

<template>
  <RekaDropdownMenuItem
    v-bind="forwarded"
    :class="
      cn(
        'relative flex min-h-10 cursor-pointer select-none items-center gap-2 rounded-lg px-2.5 py-2 text-sm outline-none transition-colors focus:bg-muted data-[disabled]:pointer-events-none data-[disabled]:opacity-50',
        props.class,
      )
    "
  >
    <slot />
  </RekaDropdownMenuItem>
</template>
