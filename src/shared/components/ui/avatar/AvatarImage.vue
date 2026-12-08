<script setup lang="ts">
import type { HTMLAttributes } from 'vue'
import { AvatarImage as RekaAvatarImage, type AvatarImageProps } from 'reka-ui'
import { cn } from '@/shared/utils/cn'

const props = defineProps<AvatarImageProps & { class?: HTMLAttributes['class'] }>()
</script>

<template>
  <RekaAvatarImage :src="props.src" :class="cn('aspect-square h-full w-full object-cover', props.class)" />
</template>
