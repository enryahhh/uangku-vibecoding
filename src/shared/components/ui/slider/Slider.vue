<script setup lang="ts">
import type { HTMLAttributes } from 'vue'
import {
  SliderRange,
  SliderRoot,
  SliderThumb,
  SliderTrack,
  type SliderRootEmits,
  type SliderRootProps,
  useForwardPropsEmits,
} from 'reka-ui'
import { cn } from '@/shared/utils/cn'

const props = defineProps<SliderRootProps & { class?: HTMLAttributes['class'] }>()
const emits = defineEmits<SliderRootEmits>()
const forwarded = useForwardPropsEmits(props, emits)
</script>

<template>
  <SliderRoot
    v-bind="forwarded"
    :class="
      cn(
        'relative flex min-h-11 w-full touch-none select-none items-center data-[disabled]:opacity-50',
        props.class,
      )
    "
  >
    <SliderTrack class="relative h-2 w-full grow overflow-hidden rounded-full bg-border">
      <SliderRange class="absolute h-full bg-primary" />
    </SliderTrack>
    <SliderThumb
      v-for="(_, index) in props.modelValue ?? [0]"
      :key="index"
      class="block h-5 w-5 rounded-full border-2 border-primary bg-card shadow-sm transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 disabled:pointer-events-none cursor-pointer"
    />
  </SliderRoot>
</template>
