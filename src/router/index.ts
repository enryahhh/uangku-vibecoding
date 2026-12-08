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
        component: () => import('@/shared/components/layout/ModulePlaceholderView.vue'),
        meta: { requiresAuth: true, title: 'Transaksi' },
        props: {
          title: 'Transaksi & Cashflow',
          subtitle: 'Catat pemasukan, pengeluaran, dan transfer lintas akun secara cepat.',
          specId: 'SPEC-003',
        },
      },
      {
        path: 'accounts',
        name: 'accounts',
        component: () => import('@/shared/components/layout/ModulePlaceholderView.vue'),
        meta: { requiresAuth: true, title: 'Akun & Sisihan' },
        props: {
          title: 'Akun & Dana Disisihkan',
          subtitle: 'Kelola dompet bank, e-wallet, tunai, dan pisahkan dana sisihan Anda.',
          specId: 'SPEC-002',
        },
      },
      {
        path: 'budgets',
        name: 'budgets',
        component: () => import('@/shared/components/layout/ModulePlaceholderView.vue'),
        meta: { requiresAuth: true, title: 'Budget' },
        props: {
          title: 'Budget Bulanan',
          subtitle: 'Atur batas anggaran tiap kategori dan pantau sisa harian secara real-time.',
          specId: 'SPEC-004',
        },
      },
      {
        path: 'goals',
        name: 'goals',
        component: () => import('@/shared/components/layout/ModulePlaceholderView.vue'),
        meta: { requiresAuth: true, title: 'Goals' },
        props: {
          title: 'Smart Financial Goals',
          subtitle: 'Susun target keuangan dan simulasi strategi harian berbasis arus kas aktual.',
          specId: 'SPEC-005',
        },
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
