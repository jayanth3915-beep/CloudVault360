import { useEffect, useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { useAuth } from '@/context/AuthContext'

interface GoogleSignInButtonProps {
  text?: 'continue_with' | 'signin_with' | 'signup_with'
}

export function GoogleSignInButton({ text = 'continue_with' }: GoogleSignInButtonProps) {
  const navigate = useNavigate()
  const { signInWithGoogleCredential } = useAuth()
  const containerRef = useRef<HTMLDivElement | null>(null)
  const [notice, setNotice] = useState<string | null>(null)
  const [gisReady, setGisReady] = useState(false)

  const clientId = (import.meta.env.VITE_GOOGLE_CLIENT_ID ?? '').trim()
  const hasValidFormat = clientId.endsWith('.apps.googleusercontent.com')

  useEffect(() => {
    if (!hasValidFormat) return

    let cancelled = false
    let pollId: number | undefined

    const mountButton = () => {
      const idApi = window.google?.accounts?.id
      if (!idApi || !containerRef.current || cancelled) return false

      idApi.initialize({
        client_id: clientId,
        callback: async (response) => {
          if (!response.credential) {
            toast.error('Google sign-in did not return a credential.')
            return
          }
          try {
            const profile = await signInWithGoogleCredential(response.credential)
            toast.success(`Signed in as ${profile.fullName}`, {
              description: 'Local session created (verify JWT on backend in production).',
            })
            navigate('/app')
          } catch (err) {
            toast.error(err instanceof Error ? err.message : 'Google sign-in failed.')
          }
        },
        cancel_on_tap_outside: true,
      })

      containerRef.current.innerHTML = ''
      idApi.renderButton(containerRef.current, {
        type: 'standard',
        theme: 'outline',
        size: 'large',
        text,
        shape: 'pill',
        logo_alignment: 'left',
        width: Math.min(340, containerRef.current.offsetWidth || 320),
      })
      setGisReady(true)
      return true
    }

    if (!mountButton()) {
      let attempts = 0
      pollId = window.setInterval(() => {
        attempts += 1
        if (mountButton() || attempts > 30) {
          if (pollId) window.clearInterval(pollId)
          if (attempts > 30 && !cancelled) {
            setNotice('Unable to load Google Identity Services script. Check your network or ad blocker.')
          }
        }
      }, 200)
    }

    return () => {
      cancelled = true
      if (pollId) window.clearInterval(pollId)
    }
  }, [clientId, hasValidFormat, navigate, signInWithGoogleCredential, text])

  if (hasValidFormat) {
    return (
      <div className="space-y-2">
        <div
          ref={containerRef}
          className="flex min-h-[44px] w-full items-center justify-center"
        />
        {!gisReady && !notice && (
          <p className="text-center text-[11.5px] text-muted-foreground">
            Loading Google Sign-In...
          </p>
        )}
        {notice && (
          <p className="rounded-xl border border-[#1A53DD]/20 bg-[#CEDCF4]/55 px-3 py-2 text-[12px] leading-snug text-[#060C2E]">
            {notice}
          </p>
        )}
      </div>
    )
  }

  return (
    <div>
      <Button
        type="button"
        variant="outline"
        className="w-full"
        onClick={() => {
          const message = clientId
            ? 'VITE_GOOGLE_CLIENT_ID does not look like a Google OAuth Client ID (it should end with .apps.googleusercontent.com).'
            : 'Add VITE_GOOGLE_CLIENT_ID=your-id.apps.googleusercontent.com to .env.local and restart npm run dev.'
          setNotice(message)
          toast.info('Google OAuth setup needed', { description: message })
        }}
      >
        <svg viewBox="0 0 24 24" className="h-4 w-4" aria-hidden="true">
          <path
            fill="#4285F4"
            d="M21.35 11.1H12v2.9h5.35c-.23 1.5-1.74 4.4-5.35 4.4a6.15 6.15 0 1 1 0-12.3c1.76 0 2.94.75 3.61 1.4l2.46-2.38C16.5 3.65 14.45 2.75 12 2.75a9.25 9.25 0 1 0 0 18.5c5.34 0 8.88-3.75 8.88-9.03 0-.6-.06-1.06-.15-1.12Z"
          />
        </svg>
        Continue with Google
      </Button>
      {notice && (
        <p className="mt-2.5 rounded-xl border border-[#1A53DD]/20 bg-[#CEDCF4]/55 px-3 py-2 text-[12px] leading-snug text-[#060C2E]">
          {notice}
        </p>
      )}
    </div>
  )
}
