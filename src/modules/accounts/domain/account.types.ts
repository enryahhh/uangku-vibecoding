export type AccountType = 'bank' | 'ewallet' | 'cash' | 'savings'

export interface Account {
  id: string
  name: string
  type: AccountType
  balance: number // integer IDR (saldo aktual)
  earmarkedTotal: number // integer IDR (denormalisasi total earmark aktif di akun ini)
  color: string
  icon: string
  isArchived: boolean
  createdAt: Date
  updatedAt: Date
}

export interface CreateAccountInput {
  name: string
  type: AccountType
  balance: number
  color?: string
  icon?: string
}

export interface UpdateAccountInput {
  name?: string
  type?: AccountType
  balance?: number
  color?: string
  icon?: string
}

export interface PortfolioSummary {
  totalBalance: number
  totalEarmarked: number
  totalSafeToSpend: number // bisa negatif jika ada akun yang sedang defisit terhadap earmark
  hasDeficitAccount: boolean
}

export interface AccountTypeMeta {
  type: AccountType
  label: string
  icon: string
  color: string
}

export const ACCOUNT_TYPE_META: Record<AccountType, AccountTypeMeta> = {
  bank: {
    type: 'bank',
    label: 'Bank',
    icon: 'Landmark',
    color: '#157A54',
  },
  ewallet: {
    type: 'ewallet',
    label: 'E-Wallet',
    icon: 'Smartphone',
    color: '#2D5B75',
  },
  cash: {
    type: 'cash',
    label: 'Tunai',
    icon: 'Banknote',
    color: '#C68B2C',
  },
  savings: {
    type: 'savings',
    label: 'Tabungan',
    icon: 'PiggyBank',
    color: '#115E42',
  },
}

export const ACCOUNT_COLOR_PALETTE: ReadonlyArray<{ value: string; label: string }> = [
  { value: '#157A54', label: 'Botanical Green' },
  { value: '#2D5B75', label: 'Slate Blue' },
  { value: '#C68B2C', label: 'Warm Ochre' },
  { value: '#115E42', label: 'Deep Forest' },
  { value: '#C2594B', label: 'Muted Terracotta' },
  { value: '#526058', label: 'Sage Slate' },
]

export const ACCOUNT_ICON_OPTIONS: ReadonlyArray<{ value: string; label: string }> = [
  { value: 'Landmark', label: 'Bank' },
  { value: 'Smartphone', label: 'E-Wallet' },
  { value: 'Banknote', label: 'Tunai' },
  { value: 'PiggyBank', label: 'Tabungan' },
  { value: 'Wallet', label: 'Dompet' },
  { value: 'CreditCard', label: 'Kartu' },
]
