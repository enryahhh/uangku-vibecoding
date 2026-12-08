<script setup lang="ts">
import { DialogTrigger as RekaDialogTrigger, type DialogTriggerProps } from 'reka-ui'

const props = defineProps<DialogTriggerProps>()
</script>

<template>
  <RekaDialogTrigger v-bind="props">
    <slot />
  </RekaDialogTrigger>
</template>
