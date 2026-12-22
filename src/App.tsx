import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom'
import { MotionConfig } from 'framer-motion'
import { Loader2 } from 'lucide-react'
import { Toaster } from 'sonner'
import { AuthProvider, useAuth } from '@/context/AuthContext'
import { ThemeProvider, useTheme } from '@/context/ThemeContext'
import { VaultProvider } from '@/context/VaultContext'
import { LandingPage } from '@/pages/LandingPage'
import { SignInPage } from '@/pages/auth/SignInPage'
import { SignUpPage } from '@/pages/auth/SignUpPage'
import { ForgotPasswordPage } from '@/pages/auth/ForgotPasswordPage'
import { VerifyEmailPage } from '@/pages/auth/VerifyEmailPage'
import { AppShell } from '@/components/dashboard/AppShell'
import { OverviewPage } from '@/pages/app/OverviewPage'
import { FilesPage } from '@/pages/app/FilesPage'
import { BackupsPage } from '@/pages/app/BackupsPage'
import { RecoveryPage } from '@/pages/app/RecoveryPage'
import { TrashPage } from '@/pages/app/TrashPage'
import { AnalyticsPage } from '@/pages/app/AnalyticsPage'
import { ServicesPage } from '@/pages/app/ServicesPage'
import { NotificationsPage } from '@/pages/app/NotificationsPage'
import { SettingsPage } from '@/pages/app/SettingsPage'

function ProtectedRoute({ children }: { children: React.ReactNode }) {
  const { isAuthenticated, isLoading } = useAuth()
  if (isLoading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-background text-foreground">
        <span className="inline-flex items-center gap-2 text-sm text-muted-foreground">
          <Loader2 className="h-4 w-4 animate-spin text-[#1A53DD]" />
          Checking session...
        </span>
      </div>
    )
  }
  if (!isAuthenticated) {
    return <Navigate to="/auth/sign-in" replace />
  }
  return <>{children}</>
}

function AppToaster() {
  const { theme } = useTheme()
  return (
    <Toaster
      theme={theme}
      position="bottom-right"
      toastOptions={{
        style: {
          background: 'var(--surface)',
          color: 'var(--foreground)',
          border: '1px solid var(--border)',
          borderRadius: '14px',
          fontFamily: 'var(--font-sans)',
        },
      }}
    />
  )
}

export function App() {
  return (
    <MotionConfig reducedMotion="user">
      <ThemeProvider>
        <AuthProvider>
          <VaultProvider>
            <BrowserRouter>
              <Routes>
                <Route path="/" element={<LandingPage />} />

                {/* Authentication */}
                <Route path="/auth/sign-in" element={<SignInPage />} />
                <Route path="/auth/sign-up" element={<SignUpPage />} />
                <Route path="/auth/forgot-password" element={<ForgotPasswordPage />} />
                <Route path="/auth/verify-email" element={<VerifyEmailPage />} />

                {/* Protected Dashboard Application */}
                <Route
                  path="/app"
                  element={
                    <ProtectedRoute>
                      <AppShell />
                    </ProtectedRoute>
                  }
                >
                  <Route index element={<OverviewPage />} />
                  <Route path="files" element={<FilesPage />} />
                  <Route path="backups" element={<BackupsPage />} />
                  <Route path="recovery" element={<RecoveryPage />} />
                  <Route path="trash" element={<TrashPage />} />
                  <Route path="analytics" element={<AnalyticsPage />} />
                  <Route path="services" element={<ServicesPage />} />
                  <Route path="notifications" element={<NotificationsPage />} />
                  <Route path="settings" element={<SettingsPage />} />
                </Route>

                <Route path="*" element={<Navigate to="/" replace />} />
              </Routes>
            </BrowserRouter>
            <AppToaster />
          </VaultProvider>
        </AuthProvider>
      </ThemeProvider>
    </MotionConfig>
  )
}

export default App
