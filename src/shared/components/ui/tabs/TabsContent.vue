<script setup lang="ts">
import type { HTMLAttributes } from 'vue'
import { TabsContent as RekaTabsContent, type TabsContentProps } from 'reka-ui'
import { cn } from '@/shared/utils/cn'

const props = defineProps<TabsContentProps & { class?: HTMLAttributes['class'] }>()
</script>

<template>
  <RekaTabsContent
    :value="props.value"
    :force-mount="props.forceMount"
    :as="props.as"
    :as-child="props.asChild"
    :class="cn('mt-4 focus-visible:outline-none', props.class)"
  >
    <slot />
  </RekaTabsContent>
</template>
