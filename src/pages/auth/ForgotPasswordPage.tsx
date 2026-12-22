import { useState } from 'react'
import { Link } from 'react-router-dom'
import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { z } from 'zod'
import { Info, Loader2, ArrowLeft } from 'lucide-react'
import { AuthLayout } from '@/components/auth/AuthLayout'
import { Button } from '@/components/ui/button'
import { Input, Label } from '@/components/ui/input'
import { authService } from '@/services/auth.service'

const resetSchema = z.object({
  email: z.string().email('Enter a valid email address.'),
})

type ResetValues = z.infer<typeof resetSchema>

export function ForgotPasswordPage() {
  const [responseMessage, setResponseMessage] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)

  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<ResetValues>({
    resolver: zodResolver(resetSchema),
    defaultValues: { email: '' },
  })

  const onSubmit = async (values: ResetValues) => {
    setError(null)
    try {
      const result = await authService.requestPasswordReset(values.email)
      setResponseMessage(result.message)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to process request.')
    }
  }

  return (
    <AuthLayout
      title="Reset your password"
      subtitle="Submit your email address to check password reset availability."
    >
      {responseMessage ? (
        <div className="glass-panel rounded-2xl p-5 space-y-3 text-[13.5px]">
          <div className="inline-flex h-9 w-9 items-center justify-center rounded-full bg-[#CEDCF4] text-[#1A53DD]">
            <Info className="h-4 w-4" />
          </div>
          <p className="leading-relaxed text-foreground">{responseMessage}</p>
          <Button variant="outline" size="sm" onClick={() => setResponseMessage(null)}>
            Try another email
          </Button>
        </div>
      ) : (
        <form onSubmit={handleSubmit(onSubmit)} className="space-y-4">
          {error && (
            <div className="rounded-xl border border-danger/25 bg-danger-soft px-3.5 py-2.5 text-[13px] text-danger">
              {error}
            </div>
          )}
          <div className="space-y-1.5">
            <Label htmlFor="reset-email">Email address</Label>
            <Input
              id="reset-email"
              type="email"
              placeholder="you@domain.com"
              {...register('email')}
            />
            {errors.email && <p className="text-[12px] text-danger">{errors.email.message}</p>}
          </div>

          <Button type="submit" className="w-full" disabled={isSubmitting}>
            {isSubmitting ? (
              <>
                <Loader2 className="h-4 w-4 animate-spin" />
                Submitting...
              </>
            ) : (
              'Request Reset'
            )}
          </Button>
        </form>
      )}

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
