<script setup lang="ts">
import type { HTMLAttributes } from 'vue'
import { TabsList as RekaTabsList, type TabsListProps } from 'reka-ui'
import { cn } from '@/shared/utils/cn'

const props = defineProps<TabsListProps & { class?: HTMLAttributes['class'] }>()
</script>

<template>
  <RekaTabsList
    :loop="props.loop"
    :as="props.as"
    :as-child="props.asChild"
    :class="
      cn(
        'inline-flex max-w-full items-center gap-1 overflow-x-auto rounded-xl border border-border bg-muted p-1 text-muted-foreground',
        props.class,
      )
    "
  >
    <slot />
  </RekaTabsList>
</template>
