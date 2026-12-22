import { createContext, useContext, useEffect, useState, type ReactNode } from 'react'
import { authService, type SignInPayload, type SignUpPayload } from '@/services/auth.service'
import type { UserProfile } from '@/types'

interface AuthContextValue {
  user: UserProfile | null
  isAuthenticated: boolean
  isLoading: boolean
  signIn: (payload: SignInPayload) => Promise<UserProfile>
  signUp: (payload: SignUpPayload) => Promise<UserProfile>
  signInWithGoogleCredential: (credential: string) => Promise<UserProfile>
  updateProfile: (
    patch: Partial<Pick<UserProfile, 'fullName' | 'role' | 'workspaceName' | 'twoFactorEnabled'>>,
  ) => Promise<UserProfile>
  signOut: () => void
}

const AuthContext = createContext<AuthContextValue | null>(null)

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<UserProfile | null>(null)
  const [isLoading, setIsLoading] = useState<boolean>(() => authService.hasToken())

  useEffect(() => {
    if (!authService.hasToken()) {
      setIsLoading(false)
      return
    }
    let cancelled = false
    authService
      .fetchMe()
      .then((profile) => {
        if (!cancelled) setUser(profile)
      })
      .catch(() => {
        authService.signOut()
        if (!cancelled) setUser(null)
      })
      .finally(() => {
        if (!cancelled) setIsLoading(false)
      })
    return () => {
      cancelled = true
    }
  }, [])

  const signIn = async (payload: SignInPayload) => {
    const profile = await authService.signIn(payload)
    setUser(profile)
    return profile
  }

  const signUp = async (payload: SignUpPayload) => {
    const profile = await authService.signUp(payload)
    setUser(profile)
    return profile
  }

  const signInWithGoogleCredential = async (credential: string) => {
    const profile = await authService.signInWithGoogleCredential(credential)
    setUser(profile)
    return profile
  }

  const updateProfile = async (
    patch: Partial<Pick<UserProfile, 'fullName' | 'role' | 'workspaceName' | 'twoFactorEnabled'>>,
  ) => {
    const updated = await authService.updateProfile(patch)
    setUser(updated)
    return updated
  }

  const signOut = () => {
    authService.signOut()
    setUser(null)
  }

  return (
    <AuthContext.Provider
      value={{
        user,
        isAuthenticated: Boolean(user),
        isLoading,
        signIn,
        signUp,
        signInWithGoogleCredential,
        updateProfile,
        signOut,
      }}
    >
      {children}
    </AuthContext.Provider>
  )
}

export function useAuth() {
  const ctx = useContext(AuthContext)
  if (!ctx) throw new Error('useAuth must be used inside AuthProvider')
  return ctx
}
