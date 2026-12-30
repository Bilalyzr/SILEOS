import { activeSession } from '@/auth-portal/product'

/** The active product's access token, for code that needs it directly. */
export const getAuthToken = (): string => activeSession()?.accessToken || ''

/**
 * Get authorization headers for API requests
 */
export const getAuthHeaders = (): Record<string, string> => {
  const token = getAuthToken()
  return {
    'Authorization': `Bearer ${token}`,
    'Content-Type': 'application/json'
  }
}
