import type { Component } from 'vue'
import {
  ArrowLeftRight,
  Car,
  CirclePlus,
  Film,
  Gift,
  GraduationCap,
  HeartPulse,
  Home,
  Landmark,
  Laptop,
  PiggyBank,
  Receipt,
  ShoppingBag,
  Tag,
  Users,
  Utensils,
  Wallet,
} from 'lucide-vue-next'

export const CATEGORY_ICON_MAP: Record<string, Component> = {
  Wallet,
  Laptop,
  Gift,
  CirclePlus,
  Users,
  Utensils,
  Car,
  Receipt,
  ShoppingBag,
  Film,
  PiggyBank,
  Landmark,
  Tag,
  Home,
  HeartPulse,
  GraduationCap,
  ArrowLeftRight,
}

export function resolveCategoryIcon(iconName: string | undefined): Component {
  if (!iconName) {
    return Tag
  }
  return CATEGORY_ICON_MAP[iconName] ?? Tag
}
