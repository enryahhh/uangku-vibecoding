<script setup lang="ts">
import { computed, onMounted, watch } from 'vue'
import { RouterView, useRoute, useRouter } from 'vue-router'
import { LogOut, Wallet } from 'lucide-vue-next'
import { useAccountStore } from '@/modules/accounts'
import { useAuthStore } from '@/modules/auth'
import { QuickAddTransactionDialog, useTransactionStore } from '@/modules/transactions'
import { Avatar, AvatarFallback } from '@/shared/components/ui/avatar'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/shared/components/ui/dropdown-menu'
import { useToast } from '@/shared/composables/useToast'
import DesktopSidebar from './DesktopSidebar.vue'
import MobileBottomNav from './MobileBottomNav.vue'

const route = useRoute()
const router = useRouter()
const authStore = useAuthStore()
const accountStore = useAccountStore()
const transactionStore = useTransactionStore()
const toast = useToast()

const activeRouteName = computed(() => {
  const name = String(route.name ?? 'dashboard')
  if (name === 'goal-detail') {
    return 'goals'
  }
  return name
})
const pageTitle = computed(() => route.meta.title ?? 'UangKu')

const userInitials = computed(() => {
  const name = authStore.user?.displayName?.trim() || 'UK'
  const parts = name.split(/\s+/)
  if (parts.length >= 2) {
    return `${parts[0]![0] ?? ''}${parts[1]![0] ?? ''}`.toUpperCase()
  }
  return name.slice(0, 2).toUpperCase()
})

function ensureCoreSubscriptions(uid: string | null): void {
  if (!uid) return
  accountStore.subscribe(uid)
  transactionStore.subscribe(uid)
}

onMounted(() => {
  ensureCoreSubscriptions(authStore.uid)
})

watch(
  () => authStore.uid,
  (uid) => {
    ensureCoreSubscriptions(uid)
  },
)

function handleQuickAdd(): void {
  transactionStore.openQuickAdd()
}

async function handleLogout(): Promise<void> {
  try {
    await authStore.logout()
    toast.success('Anda telah keluar dari UangKu.')
    await router.replace({ name: 'login' })
  } catch {
    toast.error(authStore.error?.userMessage ?? 'Gagal keluar dari akun.')
  }
}
</script>

<template>
  <div class="min-h-dvh bg-background text-foreground">
    <!-- Desktop Fixed Sidebar -->
    <DesktopSidebar
      :active-route-name="activeRouteName"
      :user="authStore.user"
      :is-logging-out="authStore.isLoading"
      @quick-add="handleQuickAdd"
      @logout="handleLogout"
    />

    <!-- Main Shell Column -->
    <div class="flex min-h-dvh flex-col md:pl-60">
      <!-- Mobile Minimal Top Header -->
      <header
        class="sticky top-0 z-20 flex h-14 items-center justify-between border-b border-border bg-card px-4 md:hidden"
      >
        <div class="flex items-center gap-2.5 min-w-0">
          <div
            class="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-primary text-primary-foreground"
          >
            <Wallet class="h-4 w-4" :stroke-width="1.75" />
          </div>
          <h1 class="truncate text-base font-semibold tracking-tight text-foreground">
            {{ pageTitle }}
          </h1>
        </div>

        <DropdownMenu>
          <DropdownMenuTrigger as-child>
            <button
              type="button"
              aria-label="Menu akun"
              class="flex min-h-11 min-w-11 items-center justify-center rounded-full focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring cursor-pointer"
            >
              <Avatar class="h-8 w-8">
                <AvatarFallback>{{ userInitials }}</AvatarFallback>
              </Avatar>
            </button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end" class="w-56">
            <DropdownMenuLabel class="font-normal">
              <p class="text-sm font-medium text-foreground truncate">
                {{ authStore.user?.displayName ?? 'Pengguna' }}
              </p>
              <p class="text-xs text-muted-foreground truncate">
                {{ authStore.user?.email ?? '' }}
              </p>
            </DropdownMenuLabel>
            <DropdownMenuSeparator />
            <DropdownMenuItem
              class="text-destructive focus:bg-destructive-soft focus:text-destructive"
              :disabled="authStore.isLoading"
              @select="handleLogout"
            >
              <LogOut class="h-4 w-4" :stroke-width="1.75" />
              <span>{{ authStore.isLoading ? 'Keluar...' : 'Keluar' }}</span>
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      </header>

      <!-- Main Page Content (safe bottom padding so Mobile Bottom Nav & FAB never overlap) -->
      <main class="flex-1 w-full max-w-6xl mx-auto px-4 sm:px-6 py-5 md:py-6 pb-24 md:pb-8">
        <RouterView />
      </main>
    </div>

    <!-- Mobile Fixed Bottom Navigation + FAB -->
    <MobileBottomNav :active-route-name="activeRouteName" @quick-add="handleQuickAdd" />

    <!-- Global Quick-Add Transaction Modal (accessible from any page) -->
    <QuickAddTransactionDialog />
  </div>
</template>
