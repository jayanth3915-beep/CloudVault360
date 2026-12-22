import { Link } from 'react-router-dom'
import { ArrowLeft, Info } from 'lucide-react'
import { AuthLayout } from '@/components/auth/AuthLayout'
import { Button } from '@/components/ui/button'

export function VerifyEmailPage() {
  return (
    <AuthLayout
      title="Email verification"
      subtitle="Outbound SMTP email verification is not yet configured in local development."
    >
      <div className="glass-panel rounded-2xl p-5 space-y-3 text-[13.5px]">
        <div className="inline-flex h-9 w-9 items-center justify-center rounded-full bg-[#CEDCF4] text-[#1A53DD]">
          <Info className="h-4 w-4" />
        </div>
        <p className="leading-relaxed text-foreground">
          New accounts created against your PostgreSQL database are ready to sign in immediately
          until an email provider (SMTP or Amazon SES) is configured on the backend.
        </p>
        <Button asChild className="w-full">
          <Link to="/app">Open Workspace</Link>
        </Button>
      </div>

      <div className="mt-6">
        <Link
          to="/auth/sign-in"
          className="inline-flex items-center gap-1.5 text-[13.5px] font-medium text-muted-foreground hover:text-foreground transition-colors"
        >
          <ArrowLeft className="h-3.5 w-3.5" />
          Back to sign in
        </Link>
      </div>
    </AuthLayout>
  )
}
