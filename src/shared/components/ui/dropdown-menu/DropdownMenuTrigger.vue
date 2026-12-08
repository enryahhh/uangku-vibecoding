<script setup lang="ts">
import {
  DropdownMenuTrigger as RekaDropdownMenuTrigger,
  type DropdownMenuTriggerProps,
} from 'reka-ui'

const props = defineProps<DropdownMenuTriggerProps>()
</script>

<template>
  <RekaDropdownMenuTrigger v-bind="props">
    <slot />
  </RekaDropdownMenuTrigger>
</template>
