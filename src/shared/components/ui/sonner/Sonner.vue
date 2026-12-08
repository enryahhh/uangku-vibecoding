<script setup lang="ts">
import { Toaster as SonnerToaster, type ToasterProps } from 'vue-sonner'

const props = withDefaults(defineProps<ToasterProps>(), {
  position: 'top-center',
})
</script>

<template>
  <SonnerToaster
    v-bind="props"
    :toast-options="{
      classes: {
        toast:
          'rounded-xl border border-border bg-card text-foreground shadow-lg text-sm font-medium',
        description: 'text-muted-foreground text-xs',
        actionButton: 'bg-primary text-primary-foreground',
        cancelButton: 'bg-muted text-muted-foreground',
      },
    }"
  />
</template>
