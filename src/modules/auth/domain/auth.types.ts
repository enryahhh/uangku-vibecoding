export interface UserProfile {
  uid: string
  email: string
  displayName: string
  currency: 'IDR'
  onboardingCompleted: boolean
  createdAt: Date
}

export interface RegisterCredentials {
  displayName: string
  email: string
  password: string
}

export interface LoginCredentials {
  email: string
  password: string
}

export interface DefaultCategorySeed {
  id: string
  name: string
  type: 'income' | 'expense'
  icon: string
  color: string
  isDefault: true
}

export type OnboardingAccountType = 'bank' | 'ewallet' | 'cash' | 'savings'

export interface InitialAccountInput {
  name: string
  type: OnboardingAccountType
  balance: number
  color?: string
  icon?: string
}
