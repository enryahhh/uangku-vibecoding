<script setup lang="ts">
import { RouterLink } from 'vue-router'
import { Plus } from 'lucide-vue-next'
import { cn } from '@/shared/utils/cn'
import { APP_NAV_ITEMS } from './navItems'

defineProps<{
  activeRouteName: string
}>()

const emit = defineEmits<{
  quickAdd: []
}>()
</script>

<template>
  <!-- Mobile Quick-Add FAB (solid flat botanical green, thumb-zone right) -->
  <button
    type="button"
    aria-label="Catat Transaksi"
    class="md:hidden fixed right-4 bottom-20 z-30 flex h-12 w-12 items-center justify-center rounded-full bg-primary text-primary-foreground border border-primary-hover transition-colors active:bg-primary-hover focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 cursor-pointer"
    @click="emit('quickAdd')"
  >
    <Plus class="h-5 w-5" :stroke-width="2" />
  </button>

  <!-- Fixed Bottom Navigation Bar (5 compact tabs, >= 44px touch targets, safe-area aware) -->
  <nav
    aria-label="Navigasi Mobile"
    class="md:hidden fixed inset-x-0 bottom-0 z-30 border-t border-border bg-card pb-[env(safe-area-inset-bottom)]"
  >
    <div class="grid grid-cols-5">
      <RouterLink
        v-for="item in APP_NAV_ITEMS"
        :key="item.name"
        :to="item.to"
        :class="
          cn(
            'flex min-h-14 flex-col items-center justify-center gap-1 px-1 py-1.5 text-[11px] font-medium transition-colors',
            activeRouteName === item.name
              ? 'text-primary'
              : 'text-muted-foreground hover:text-foreground',
          )
        "
      >
        <span
          :class="
            cn(
              'flex h-7 w-11 items-center justify-center rounded-full transition-colors',
              activeRouteName === item.name ? 'bg-primary-soft' : 'bg-transparent',
            )
          "
        >
          <component :is="item.icon" class="h-4 w-4" :stroke-width="1.75" />
        </span>
        <span class="truncate max-w-full leading-none">{{ item.shortLabel }}</span>
      </RouterLink>
    </div>
  </nav>
</template>
