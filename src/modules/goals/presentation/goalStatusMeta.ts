import type { BadgeVariants } from '@/shared/components/ui/badge'
import type { GoalFeasibilityStatus, GoalStatus } from '../domain/goal.types'

export interface FeasibilityDisplayMeta {
  label: string
  shortLabel: string
  badgeVariant: NonNullable<BadgeVariants['variant']>
  progressClass: string
  description: string
}

export const FEASIBILITY_META: Record<GoalFeasibilityStatus, FeasibilityDisplayMeta> = {
  achieved: {
    label: 'Target Tercapai',
    shortLabel: 'Tercapai',
    badgeVariant: 'primarySoft',
    progressClass: 'bg-primary',
    description: 'Dana terkumpul sudah memenuhi atau melebihi nominal target goal ini.',
  },
  on_track: {
    label: 'On Track',
    shortLabel: 'On Track',
    badgeVariant: 'primarySoft',
    progressClass: 'bg-primary',
    description: 'Kemampuan menabung harianmu saat ini sudah mencukupi untuk mencapai target tepat waktu.',
  },
  needs_adjustment: {
    label: 'Perlu Penyesuaian',
    shortLabel: 'Perlu Penyesuaian',
    badgeVariant: 'warning',
    progressClass: 'bg-warning',
    description: 'Diperlukan tambahan pemasukan atau penekanan pengeluaran harian agar tercapai tepat waktu.',
  },
  critical: {
    label: 'Perlu Strategi Kombinasi',
    shortLabel: 'Kritis',
    badgeVariant: 'destructive',
    progressClass: 'bg-destructive',
    description: 'Kebutuhan nabung harian melebihi rata-rata pemasukan harian. Wajib tambah pemasukan atau sesuaikan tenggat.',
  },
  overdue: {
    label: 'Melewati Tenggat',
    shortLabel: 'Terlewat',
    badgeVariant: 'destructive',
    progressClass: 'bg-destructive',
    description: 'Tanggal target sudah terlewat sementara target nominal belum terpenuhi.',
  },
}

export const GOAL_STATUS_META: Record<
  GoalStatus,
  { label: string; badgeVariant: NonNullable<BadgeVariants['variant']> }
> = {
  active: { label: 'Aktif', badgeVariant: 'primarySoft' },
  completed: { label: 'Selesai', badgeVariant: 'primarySoft' },
  paused: { label: 'Dijeda', badgeVariant: 'secondary' },
}

const fullDateFormatter = new Intl.DateTimeFormat('id-ID', {
  day: 'numeric',
  month: 'long',
  year: 'numeric',
})

const shortDateFormatter = new Intl.DateTimeFormat('id-ID', {
  day: 'numeric',
  month: 'short',
  year: 'numeric',
})

export function formatGoalDate(date: Date): string {
  return fullDateFormatter.format(date)
}

export function formatGoalShortDate(date: Date): string {
  return shortDateFormatter.format(date)
}

export function toDateInputValue(date: Date): string {
  const year = date.getFullYear()
  const month = String(date.getMonth() + 1).padStart(2, '0')
  const day = String(date.getDate()).padStart(2, '0')
  return `${year}-${month}-${day}`
}

export function parseDateInputValue(value: string): Date | null {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value.trim())
  if (!match) return null
  const year = Number.parseInt(match[1]!, 10)
  const month = Number.parseInt(match[2]!, 10) - 1
  const day = Number.parseInt(match[3]!, 10)
  const parsed = new Date(year, month, day)
  if (
    parsed.getFullYear() !== year ||
    parsed.getMonth() !== month ||
    parsed.getDate() !== day
  ) {
    return null
  }
  return parsed
}

export function formatRemainingDaysLabel(remainingDays: number): string {
  if (remainingDays > 0) {
    return `Sisa ${remainingDays} hari`
  }
  if (remainingDays === 0) {
    return 'Tenggat hari ini'
  }
  return `Terlewat ${Math.abs(remainingDays)} hari`
}
