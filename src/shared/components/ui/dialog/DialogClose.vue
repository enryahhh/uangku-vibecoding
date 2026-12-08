<script setup lang="ts">
import { DialogClose as RekaDialogClose, type DialogCloseProps } from 'reka-ui'

const props = defineProps<DialogCloseProps>()
</script>

<template>
  <RekaDialogClose v-bind="props">
    <slot />
  </RekaDialogClose>
</template>
