export type AppErrorCode =
  | 'AUTH_CANCELLED'
  | 'AUTH_INVALID_CREDENTIALS'
  | 'AUTH_EMAIL_IN_USE'
  | 'AUTH_WEAK_PASSWORD'
  | 'AUTH_INVALID_EMAIL'
  | 'AUTH_TOO_MANY_REQUESTS'
  | 'AUTH_POPUP_BLOCKED'
  | 'AUTH_USER_DISABLED'
  | 'AUTH_UNAUTHORIZED'
  | 'CONFIG_MISSING'
  | 'VALIDATION_ERROR'
  | 'NETWORK_ERROR'
  | 'PERMISSION_DENIED'
  | 'NOT_FOUND'
  | 'UNKNOWN_ERROR'

export class AppError extends Error {
  public readonly code: AppErrorCode
  public readonly userMessage: string
  public readonly cause?: unknown

  constructor(code: AppErrorCode, userMessage: string, cause?: unknown) {
    super(userMessage)
    this.name = 'AppError'
    this.code = code
    this.userMessage = userMessage
    this.cause = cause
    Object.setPrototypeOf(this, AppError.prototype)
  }
}

export function isAppError(error: unknown): error is AppError {
  return error instanceof AppError
}
