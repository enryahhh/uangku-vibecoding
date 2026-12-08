import { createRouter, createWebHistory, type RouteRecordRaw } from 'vue-router'
import { registerAuthGuards } from './guards'

export const routes: RouteRecordRaw[] = [
  {
    path: '/login',
    name: 'login',
    component: () => import('@/modules/auth/presentation/LoginView.vue'),
    meta: { guestOnly: true, title: 'Masuk' },
  },
  {
    path: '/register',
    name: 'register',
    component: () => import('@/modules/auth/presentation/RegisterView.vue'),
    meta: { guestOnly: true, title: 'Daftar' },
  },
  {
    path: '/onboarding',
    name: 'onboarding',
    component: () => import('@/modules/auth/presentation/OnboardingView.vue'),
    meta: { requiresAuth: true, onboardingOnly: true, title: 'Mulai dengan UangKu' },
  },
  {
    path: '/',
    component: () => import('@/shared/components/layout/AppShell.vue'),
    meta: { requiresAuth: true },
    children: [
      {
        path: '',
        name: 'dashboard',
        component: () => import('@/shared/components/layout/ModulePlaceholderView.vue'),
        meta: { requiresAuth: true, title: 'Dashboard' },
        props: {
          title: 'Dashboard',
          subtitle: 'Ringkasan Safe-to-Spend, arus kas bulan ini, dan target keuangan Anda.',
          specId: 'SPEC-006',
        },
      },
      {
        path: 'transactions',
        name: 'transactions',
        component: () => import('@/modules/transactions/presentation/TransactionsView.vue'),
        meta: { requiresAuth: true, title: 'Transaksi' },
      },
      {
        path: 'accounts',
        name: 'accounts',
        component: () => import('@/modules/accounts/presentation/AccountsView.vue'),
        meta: { requiresAuth: true, title: 'Akun & Sisihan' },
      },
      {
        path: 'budgets',
        name: 'budgets',
        component: () => import('@/modules/budgets/presentation/BudgetsView.vue'),
        meta: { requiresAuth: true, title: 'Budget' },
      },
      {
        path: 'goals',
        name: 'goals',
        component: () => import('@/modules/goals/presentation/GoalsView.vue'),
        meta: { requiresAuth: true, title: 'Goals' },
      },
      {
        path: 'goals/:id',
        name: 'goal-detail',
        component: () => import('@/modules/goals/presentation/GoalDetailView.vue'),
        meta: { requiresAuth: true, title: 'Detail Goal' },
      },
    ],
  },
  {
    path: '/:pathMatch(.*)*',
    redirect: { name: 'dashboard' },
  },
]

const router = createRouter({
  history: createWebHistory(import.meta.env.BASE_URL),
  routes,
  scrollBehavior() {
    return { top: 0 }
  },
})

registerAuthGuards(router)

export default router
