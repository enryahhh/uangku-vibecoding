<script setup lang="ts">
import { computed } from 'vue'
import { RouterLink } from 'vue-router'
import { ChevronUp, LogOut, Plus, Wallet } from 'lucide-vue-next'
import { Avatar, AvatarFallback } from '@/shared/components/ui/avatar'
import { Button } from '@/shared/components/ui/button'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/shared/components/ui/dropdown-menu'
import { cn } from '@/shared/utils/cn'
import { APP_NAV_ITEMS } from './navItems'

interface SidebarUser {
  displayName: string
  email: string
}

const props = defineProps<{
  activeRouteName: string
  user: SidebarUser | null
  isLoggingOut?: boolean
}>()

const emit = defineEmits<{
  quickAdd: []
  logout: []
}>()

const initials = computed(() => {
  const name = props.user?.displayName?.trim() || 'UK'
  const parts = name.split(/\s+/)
  if (parts.length >= 2) {
    return `${parts[0]![0] ?? ''}${parts[1]![0] ?? ''}`.toUpperCase()
  }
  return name.slice(0, 2).toUpperCase()
})
</script>

<template>
  <aside
    class="hidden md:flex md:fixed md:inset-y-0 md:left-0 md:z-30 md:w-60 md:flex-col border-r border-border bg-card"
  >
    <!-- Brand -->
    <div class="flex h-16 items-center gap-2.5 px-5 border-b border-border">
      <div
        class="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-primary text-primary-foreground"
      >
        <Wallet class="h-5 w-5" :stroke-width="1.75" />
      </div>
      <div class="min-w-0">
        <p class="text-base font-semibold tracking-tight text-foreground leading-none">
          UangKu
        </p>
        <p class="mt-1 text-xs text-muted-foreground truncate">
          Keuangan Pribadi
        </p>
      </div>
    </div>

    <!-- Primary Quick-Add CTA -->
    <div class="px-4 pt-4 pb-2">
      <Button class="w-full justify-center" @click="emit('quickAdd')">
        <Plus class="h-4 w-4" :stroke-width="2" />
        <span>Catat Transaksi</span>
      </Button>
    </div>

    <!-- Navigation -->
    <nav class="flex-1 space-y-1 px-3 py-3 overflow-y-auto" aria-label="Navigasi Utama">
      <RouterLink
        v-for="item in APP_NAV_ITEMS"
        :key="item.name"
        :to="item.to"
        :class="
          cn(
            'flex min-h-11 items-center gap-3 rounded-lg px-3 py-2 text-sm transition-colors',
            activeRouteName === item.name
              ? 'bg-primary-soft text-primary font-medium'
              : 'text-muted-foreground hover:bg-muted hover:text-foreground',
          )
        "
      >
        <component :is="item.icon" class="h-4 w-4 shrink-0" :stroke-width="1.75" />
        <span class="truncate">{{ item.label }}</span>
      </RouterLink>
    </nav>

    <!-- Account Footer -->
    <div class="border-t border-border p-3">
      <DropdownMenu>
        <DropdownMenuTrigger as-child>
          <button
            type="button"
            class="flex min-h-11 w-full items-center gap-3 rounded-lg px-2 py-1.5 text-left transition-colors hover:bg-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring cursor-pointer"
          >
            <Avatar class="h-8 w-8">
              <AvatarFallback>{{ initials }}</AvatarFallback>
            </Avatar>
            <div class="min-w-0 flex-1">
              <p class="truncate text-sm font-medium text-foreground">
                {{ user?.displayName ?? 'Pengguna' }}
              </p>
              <p class="truncate text-xs text-muted-foreground">
                {{ user?.email ?? '' }}
              </p>
            </div>
            <ChevronUp class="h-4 w-4 shrink-0 text-muted-foreground" :stroke-width="1.75" />
          </button>
        </DropdownMenuTrigger>
        <DropdownMenuContent side="top" align="start" class="w-52">
          <DropdownMenuLabel class="font-normal">
            <p class="text-sm font-medium text-foreground truncate">
              {{ user?.displayName ?? 'Pengguna' }}
            </p>
            <p class="text-xs text-muted-foreground truncate">
              {{ user?.email ?? '' }}
            </p>
          </DropdownMenuLabel>
          <DropdownMenuSeparator />
          <DropdownMenuItem
            class="text-destructive focus:bg-destructive-soft focus:text-destructive"
            :disabled="isLoggingOut"
            @select="emit('logout')"
          >
            <LogOut class="h-4 w-4" :stroke-width="1.75" />
            <span>{{ isLoggingOut ? 'Keluar...' : 'Keluar' }}</span>
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
    </div>
  </aside>
</template>
