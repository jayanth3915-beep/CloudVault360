import type { UserProfile } from '@/types'
import { apiRequest, clearAuthToken, getAuthToken, setAuthToken } from './api'

export interface SignInPayload {
  email: string
  password: string
}

export interface SignUpPayload {
  fullName: string
  email: string
  password: string
  workspaceName: string
}

export interface AuthResponse {
  token: string
  user: UserProfile
}

export const authService = {
  hasToken(): boolean {
    return Boolean(getAuthToken())
  },

  async fetchMe(): Promise<UserProfile> {
    const res = await apiRequest<{ user: UserProfile }>('/auth/me')
    return res.user
  },

  async signIn(payload: SignInPayload): Promise<UserProfile> {
    const res = await apiRequest<AuthResponse>('/auth/login', {
      method: 'POST',
      body: JSON.stringify(payload),
    })
    setAuthToken(res.token)
    return res.user
  },

  async signUp(payload: SignUpPayload): Promise<UserProfile> {
    const res = await apiRequest<AuthResponse>('/auth/register', {
      method: 'POST',
      body: JSON.stringify(payload),
    })
    setAuthToken(res.token)
    return res.user
  },

  async signInWithGoogleCredential(credential: string): Promise<UserProfile> {
    const res = await apiRequest<AuthResponse>('/auth/google', {
      method: 'POST',
      body: JSON.stringify({ credential }),
    })
    setAuthToken(res.token)
    return res.user
  },

  async requestPasswordReset(email: string): Promise<{ sentTo: string; message: string; emailSent: boolean }> {
    return apiRequest('/auth/forgot-password', {
      method: 'POST',
      body: JSON.stringify({ email }),
    })
  },

  async updateProfile(
    patch: Partial<Pick<UserProfile, 'fullName' | 'role' | 'workspaceName' | 'twoFactorEnabled'>>,
  ): Promise<UserProfile> {
    const res = await apiRequest<{ user: UserProfile }>('/auth/profile', {
      method: 'PATCH',
      body: JSON.stringify(patch),
    })
    return res.user
  },

  signOut(): void {
    clearAuthToken()
  },
}
