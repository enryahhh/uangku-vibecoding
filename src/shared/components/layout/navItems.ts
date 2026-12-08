import type { Component } from 'vue'
import {
  ArrowLeftRight,
  LayoutDashboard,
  PieChart,
  Target,
  Wallet,
} from 'lucide-vue-next'

export interface NavItem {
  name: string
  to: string
  label: string
  shortLabel: string
  icon: Component
}

export const APP_NAV_ITEMS: readonly NavItem[] = [
  {
    name: 'dashboard',
    to: '/',
    label: 'Dashboard',
    shortLabel: 'Beranda',
    icon: LayoutDashboard,
  },
  {
    name: 'transactions',
    to: '/transactions',
    label: 'Transaksi',
    shortLabel: 'Transaksi',
    icon: ArrowLeftRight,
  },
  {
    name: 'accounts',
    to: '/accounts',
    label: 'Akun & Sisihan',
    shortLabel: 'Akun',
    icon: Wallet,
  },
  {
    name: 'budgets',
    to: '/budgets',
    label: 'Budget',
    shortLabel: 'Budget',
    icon: PieChart,
  },
  {
    name: 'goals',
    to: '/goals',
    label: 'Goals',
    shortLabel: 'Goals',
    icon: Target,
  },
]
