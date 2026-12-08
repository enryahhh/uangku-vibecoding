export type TransactionType = 'income' | 'expense' | 'transfer'

export const TRANSFER_ADMIN_FEE_CATEGORY_ID = 'cat_exp_biaya_admin'

export interface Transaction {
  id: string
  type: TransactionType
  amount: number // integer IDR > 0
  accountId: string // akun utama (atau akun asal jika transfer)
  toAccountId?: string // wajib jika type === 'transfer'
  adminFee: number // integer IDR >= 0 (hanya relevan untuk transfer, default 0)
  categoryId?: string // wajib untuk income & expense; opsional untuk transfer
  date: Date
  monthKey: string // "YYYY-MM" hasil dari toMonthKey(date)
  note: string
  breachedEarmark: boolean
  createdAt: Date
  updatedAt: Date
}

export interface CreateTransactionInput {
  type: TransactionType
  amount: number
  accountId: string
  toAccountId?: string
  adminFee?: number
  categoryId?: string
  date: Date
  note?: string
  breachedEarmark?: boolean
}

export interface UpdateTransactionInput {
  type: TransactionType
  amount: number
  accountId: string
  toAccountId?: string
  adminFee?: number
  categoryId?: string
  date: Date
  note?: string
  breachedEarmark?: boolean
}

export interface TransactionFilter {
  monthKey?: string
  accountId?: string
  type?: 'all' | TransactionType
  categoryId?: string
  searchQuery?: string
}

export interface MonthlyCashflowSummary {
  monthKey: string
  totalIncome: number
  totalExpense: number // termasuk adminFee dari transfer
  netCashflow: number // totalIncome - totalExpense
  expenseByCategory: Record<string, number>
}

export interface CashflowBaseline {
  sampleDays: number // jumlah hari observasi (maks 30)
  totalIncome: number
  totalExpense: number
  avgDailyIncome: number // integer dibulatkan (Math.round)
  avgDailyExpense: number // integer dibulatkan (Math.round)
  avgDailyNet: number // avgDailyIncome - avgDailyExpense
  hasSufficientHistory: boolean // true jika sampleDays >= 14
}

export interface DailyTransactionGroup {
  dateKey: string // "YYYY-MM-DD"
  date: Date
  totalIncome: number
  totalExpense: number // termasuk adminFee dari transfer
  transactions: Transaction[]
}
