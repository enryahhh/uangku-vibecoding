export interface Earmark {
  id: string
  accountId: string
  name: string // mis. "Mahar", "Dana Darurat"
  amount: number // integer IDR >= 0
  targetAmount?: number // opsional, integer IDR > 0
  notes?: string
  createdAt: Date
  updatedAt: Date
}

export interface CreateEarmarkInput {
  accountId: string
  name: string
  amount: number
  targetAmount?: number
  notes?: string
}

export interface AdjustEarmarkInput {
  name?: string
  amount: number
  targetAmount?: number | null
  notes?: string | null
}
