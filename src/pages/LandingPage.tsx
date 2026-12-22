import { useState } from 'react'
import { Link } from 'react-router-dom'
import { motion } from 'framer-motion'
import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { z } from 'zod'
import * as Accordion from '@radix-ui/react-accordion'
import { toast } from 'sonner'
import {
  Activity,
  ArrowRight,
  CalendarClock,
  Check,
  ChevronDown,
  FolderKanban,
  HardDrive,
  History,
  Menu,
  Moon,
  RefreshCw,
  RotateCcw,
  ShieldCheck,
  Sun,
  X,
} from 'lucide-react'
import { Logo } from '@/components/brand/Logo'
import { Button } from '@/components/ui/button'
import { Input, Label, Textarea } from '@/components/ui/input'
import { HeroVaultIllustration } from '@/components/landing/HeroVaultIllustration'
import { InteractiveWorkflow } from '@/components/landing/InteractiveWorkflow'
import { RecoveryShowcase } from '@/components/landing/RecoveryShowcase'
import { ProductPreview } from '@/components/landing/ProductPreview'
import { useTheme } from '@/context/ThemeContext'
import { EASE_CALM, fadeUpVariant, viewportOnce } from '@/lib/motion'

const contactSchema = z.object({
  name: z.string().min(2, 'Please enter your name.'),
  email: z.string().email('Please enter a valid email address.'),
  topic: z.string().min(2, 'Please select or enter a topic.'),
  message: z.string().min(12, 'Please share a brief message (at least 12 characters).'),
})

type ContactFormValues = z.infer<typeof contactSchema>

const FEATURES = [
  {
    icon: RefreshCw,
    title: 'Automated backups',
    desc: 'Capture incremental changes silently in the background without interrupting focused work.',
    num: '01',
  },
  {
    icon: History,
    title: 'File version history',
    desc: 'Retain clean, timestamped revisions for contracts, spreadsheets, code, and research drafts.',
    num: '02',
  },
  {
    icon: RotateCcw,
    title: 'Data recovery',
    desc: 'Restore a single accidental overwrite or roll back an entire folder from any verified snapshot.',
    num: '03',
  },
  {
    icon: HardDrive,
    title: 'Storage management',
    desc: 'Understand exactly what occupies your quota with quiet, legible storage breakdowns.',
    num: '04',
  },
  {
    icon: CalendarClock,
    title: 'Backup scheduling',
    desc: 'Configure hourly, daily, or weekly cadences with explicit retention windows per folder.',
    num: '05',
  },
  {
    icon: ShieldCheck,
    title: 'Integrity verification',
    desc: 'Checksums confirm archived files stay intact and readable long after the first upload.',
    num: '06',
  },
  {
    icon: FolderKanban,
    title: 'File organization',
    desc: 'Keep work tidy with nested folders, instant search, sorting, type filtering, and previews.',
    num: '07',
  },
  {
    icon: Activity,
    title: 'Activity monitoring',
    desc: 'Review completed runs, pending changes, and failed backups in one uncluttered ledger.',
    num: '08',
  },
]

const SOLUTIONS = [
  {
    id: 'students',
    label: 'Students',
    accent: 'bg-[#B9CCEF]',
    headline: 'Keep every thesis draft, lab archive, and semester folder protected.',
    copy: 'Never lose hours of research to a laptop crash or accidental overwrite. Schedule quiet nightly backups and restore earlier drafts before deadlines.',
    points: [
      'Free 25 GB starter tier for coursework and thesis archives',
      'Clean version timeline for iterative essay and code drafts',
      'Simple search and folder structure across semesters',
    ],
  },
  {
    id: 'individuals',
    label: 'Individuals',
    accent: 'bg-[#1A53DD]',
    headline: 'A dependable home for tax records, photography, and personal documents.',
    copy: 'Replace fragile external drives and scattered downloads with one calm archive that verifies its own integrity on a predictable schedule.',
    points: [
      'Automated daily snapshots with 90-day version retention',
      'Easy trash recovery before permanent deletion',
      'Planned read-only mirror connectors for Drive and OneDrive',
    ],
  },
  {
    id: 'teams',
    label: 'Small Teams',
    accent: 'bg-[#1748D1]',
    headline: 'Shared recovery clarity without enterprise bloat or noisy dashboards.',
    copy: 'Give small studios, founders, and research labs verifiable checkpoints, clear ownership metadata, and straightforward restore drills.',
    points: [
      'Centralized activity monitoring and retry controls',
      'Non-destructive folder restores into clean paths',
      'Architecture ready for AWS S3, DynamoDB, and scoped IAM',
    ],
  },
]

const PRICING = [
  {
    id: 'starter',
    name: 'Starter',
    desc: 'Essential protection for students and personal documents.',
    monthly: 0,
    annual: 0,
    cta: 'Start Free',
    featured: false,
    items: [
      '25 GB vault storage',
      'Daily automated backup schedule',
      '14-day version history',
      'Checksum verification ledger',
      'Single-file restore workflow',
    ],
  },
  {
    id: 'personal',
    name: 'Personal',
    desc: 'Expanded history and archives for independent professionals.',
    monthly: 9,
    annual: 7,
    cta: 'Get Started',
    featured: true,
    items: [
      '250 GB vault storage',
      'Hourly & daily incremental runs',
      '90-day version history',
      'Full folder & point-in-time recovery',
      'Priority support & retention rules',
    ],
  },
  {
    id: 'team',
    name: 'Team',
    desc: 'Structured backup oversight for small studios and labs.',
    monthly: 24,
    annual: 19,
    cta: 'Explore Workspace',
    featured: false,
    items: [
      '1 TB shared vault storage',
      'Custom retention up to 365 days',
      'Multi-service connector readiness',
      'Workspace audit & recovery history',
      'Dedicated onboarding check-in',
    ],
  },
]

const FAQS = [
  {
    q: 'Are backups and restores in this demo connected to live cloud storage?',
    a: 'No. This release runs as a complete frontend application using realistic mock data and local persistence so you can explore every workflow safely. The service layer is separated to connect cleanly to a future Node.js + Express backend with Amazon S3, DynamoDB, and IAM.',
  },
  {
    q: 'How does CloudVault 360 differ from standard file-sync folders?',
    a: 'Sync tools mirror mistakes instantly across devices. CloudVault 360 prioritizes immutable, timestamped backup snapshots, checksum verification, and non-destructive recovery so deleted or overwritten files stay recoverable.',
  },
  {
    q: 'Does restoring a file overwrite my current working copy?',
    a: 'No. Our recovery workflow defaults to non-destructive restoration into a clearly labeled path or lets you explicitly confirm before replacing an existing file.',
  },
  {
    q: 'Can I switch between light mode and dark mode?',
    a: 'Yes. Light mode (“Calm Digital Infrastructure”) is the default experience across both the marketing site and dashboard. You can toggle an optional muted dark theme from the header or Settings.',
  },
  {
    q: 'Is Google OAuth or OneDrive live right now?',
    a: 'Connected services are architecturally prepared with transparent status indicators and mock configuration toggles. No real OAuth tokens or external credentials are requested or stored in this environment.',
  },
]

export function LandingPage() {
  const { theme, toggleTheme } = useTheme()
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false)
  const [solutionId, setSolutionId] = useState(SOLUTIONS[1].id)
  const [billing, setBilling] = useState<'monthly' | 'annual'>('annual')
  const [submitted, setSubmitted] = useState(false)

  const activeSolution = SOLUTIONS.find((s) => s.id === solutionId) ?? SOLUTIONS[0]

  const {
    register,
    handleSubmit,
    reset,
    formState: { errors, isSubmitting },
  } = useForm<ContactFormValues>({
    resolver: zodResolver(contactSchema),
    defaultValues: { name: '', email: '', topic: 'General question', message: '' },
  })

  const onContactSubmit = async () => {
    await new Promise((r) => setTimeout(r, 450))
    setSubmitted(true)
    reset()
    toast.success('Message received (demo mode)', {
      description: 'Thanks for reaching out — our form validation and submission flow succeeded.',
    })
  }

  return (
    <div className="min-h-screen bg-background text-foreground">
      {/* Floating Warm-White Apple Liquid Glass Navigation */}
      <header className="fixed top-3 inset-x-0 z-40 px-4 sm:px-6 pointer-events-none">
        <div className="glass-navbar pointer-events-auto mx-auto flex h-14 max-w-6xl items-center justify-between rounded-2xl px-4 sm:px-5">
          <Link to="/" className="focus-visible:outline-primary rounded-md">
            <Logo size="sm" />
          </Link>

          <nav className="hidden lg:flex items-center gap-7 text-[13.5px] font-medium text-muted-foreground">
            <a href="#product" className="hover:text-foreground transition-colors">
              Product
            </a>
            <a href="#features" className="hover:text-foreground transition-colors">
              Features
            </a>
            <a href="#solutions" className="hover:text-foreground transition-colors">
              Solutions
            </a>
            <a href="#pricing" className="hover:text-foreground transition-colors">
              Pricing
            </a>
            <a href="#about" className="hover:text-foreground transition-colors">
              About
            </a>
          </nav>

          <div className="hidden lg:flex items-center gap-2">
            <Button
              variant="ghost"
              size="icon-sm"
              onClick={toggleTheme}
              aria-label={`Switch to ${theme === 'light' ? 'dark' : 'light'} mode`}
            >
              {theme === 'light' ? <Moon className="h-4 w-4" /> : <Sun className="h-4 w-4" />}
            </Button>
            <Button variant="ghost" size="sm" asChild>
              <Link to="/auth/sign-in">Sign In</Link>
            </Button>
            <Button size="sm" asChild>
              <Link to="/auth/sign-up">Get Started</Link>
            </Button>
          </div>

          <div className="flex lg:hidden items-center gap-1">
            <Button
              variant="ghost"
              size="icon-sm"
              onClick={toggleTheme}
              aria-label="Toggle color theme"
            >
              {theme === 'light' ? <Moon className="h-4 w-4" /> : <Sun className="h-4 w-4" />}
            </Button>
            <Button
              variant="ghost"
              size="icon-sm"
              onClick={() => setMobileMenuOpen((v) => !v)}
              aria-label="Toggle navigation menu"
            >
              {mobileMenuOpen ? <X className="h-4.5 w-4.5" /> : <Menu className="h-4.5 w-4.5" />}
            </Button>
          </div>
        </div>

        {mobileMenuOpen && (
          <div className="glass-modal pointer-events-auto lg:hidden mx-auto mt-2 max-w-6xl rounded-2xl px-6 py-4 space-y-3">
            <div className="flex flex-col space-y-2.5 text-[14px] font-medium">
              {[
                { href: '#product', label: 'Product' },
                { href: '#features', label: 'Features' },
                { href: '#solutions', label: 'Solutions' },
                { href: '#pricing', label: 'Pricing' },
                { href: '#about', label: 'About' },
              ].map((link) => (
                <a
                  key={link.href}
                  href={link.href}
                  onClick={() => setMobileMenuOpen(false)}
                  className="py-1 text-muted-foreground hover:text-foreground"
                >
                  {link.label}
                </a>
              ))}
            </div>
            <div className="pt-3 border-t border-border/80 flex items-center gap-2.5">
              <Button variant="outline" size="sm" className="flex-1" asChild>
                <Link to="/auth/sign-in">Sign In</Link>
              </Button>
              <Button size="sm" variant="dark" className="flex-1" asChild>
                <Link to="/auth/sign-up">Get Started</Link>
              </Button>
            </div>
          </div>
        )}
      </header>

      <main>
        {/* 1. Art-Directed Icy Blue Liquid Glass Hero */}
        <section className="relative overflow-hidden bg-[#E5EBF9] dark:bg-background">
          <img
            src="/images/hero-ice-glass.jpg"
            alt="Sculpted icy-blue crystalline frosted glass arches receding into soft ice-white mist"
            className="absolute inset-0 h-full w-full object-cover object-right"
          />
          <div
            aria-hidden="true"
            className="absolute inset-0 bg-gradient-to-r from-[#E5EBF9]/95 via-[#E5EBF9]/74 to-[#CEDCF4]/15 dark:from-[#060C2E]/95 dark:via-[#060C2E]/82 dark:to-[#060C2E]/42"
          />
          <div
            aria-hidden="true"
            className="absolute inset-x-0 bottom-0 h-28 bg-gradient-to-t from-[#CEDCF4]/65 to-transparent dark:from-[#060C2E]"
          />

          <div className="relative z-10 mx-auto max-w-6xl px-6 pt-32 pb-24 sm:pt-36 sm:pb-32">
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-14 lg:gap-12 items-center">
              <motion.div
                initial={{ opacity: 0, y: 12 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.45, ease: EASE_CALM }}
                className="lg:col-span-6"
              >
                <div className="glass-floating inline-flex items-center gap-2.5 rounded-full px-3.5 py-1.5 text-[11px] font-mono uppercase tracking-[0.09em] text-[#060C2E] dark:text-[#E5EBF9]">
                  <span className="h-2 w-2 rounded-full bg-[#1A53DD]" />
                  Backup · Versioning · Recovery
                </div>

                <h1 className="mt-7 font-editorial text-[48px] sm:text-[62px] lg:text-[68px] font-normal leading-[1.03] tracking-[-0.02em] text-[#060C2E] dark:text-[#E5EBF9]">
                  Your files deserve a{' '}
                  <span className="italic text-[#1A53DD]">safer</span> place.
                </h1>

                <p className="mt-6 max-w-md text-[16.5px] sm:text-[17.5px] leading-[1.64] text-[#465379] dark:text-[#B9CCEF]">
                  Back up what matters. Restore what you need. Keep your digital world protected
                  with effortless file recovery.
                </p>

                <div className="mt-9 flex flex-wrap items-center gap-3">
                  <Button size="lg" asChild>
                    <Link to="/auth/sign-up">
                      Get Started Free
                      <ArrowRight className="h-4 w-4" />
                    </Link>
                  </Button>
                  <Button size="lg" variant="outline" asChild>
                    <Link to="/app">Explore the Platform</Link>
                  </Button>
                </div>

                <p className="mt-10 pt-6 border-t border-border max-w-md text-[12.5px] leading-relaxed text-muted-foreground">
                  Crystalline digital infrastructure — quiet automated snapshots, verifiable
                  checksums, and non-destructive restoration without dashboard noise.
                </p>
              </motion.div>

              <div className="lg:col-span-6 lg:pl-4">
                <HeroVaultIllustration />
              </div>
            </div>
          </div>
        </section>

        {/* 2. Quiet Reliability Ledger — Powder Blue Band */}
        <section id="about" className="border-t border-border bg-[#CEDCF4]/55 dark:bg-background-secondary">
          <div className="mx-auto max-w-6xl px-6 py-16 sm:py-20">
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 items-start">
              <div className="lg:col-span-5">
                <p className="font-display text-[22px] sm:text-[25px] font-medium leading-[1.32] tracking-[-0.02em] text-foreground">
                  Built on predictable retention, transparent checksums, and calm software craft.
                </p>
              </div>
              <div className="lg:col-span-7 grid grid-cols-1 sm:grid-cols-3 gap-8 lg:pl-10 lg:border-l lg:border-border">
                {[
                  { stat: 'AES-256', label: 'Planned encryption standard for stored snapshots' },
                  { stat: '90 days', label: 'Default rolling file version history window' },
                  { stat: 'Zero-guess', label: 'Explicit confirmation before any purge action' },
                ].map((item) => (
                  <div key={item.stat}>
                    <p className="font-display text-[26px] font-semibold tracking-[-0.025em] text-foreground tabular-nums">
                      {item.stat}
                    </p>
                    <p className="mt-1.5 text-[13px] leading-relaxed text-muted-foreground">
                      {item.label}
                    </p>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </section>

        {/* 3. Features Index — Clean 2-column editorial directory (no repetitive tinted icon squares) */}
        <motion.section
          id="features"
          variants={fadeUpVariant}
          initial="hidden"
          whileInView="visible"
          viewport={viewportOnce}
          className="py-24 sm:py-28 border-t border-border bg-background"
        >
          <div className="mx-auto max-w-6xl px-6">
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-12 lg:gap-16 items-start">
              <div className="lg:col-span-4 lg:sticky lg:top-24">
                <h2 className="font-editorial text-4xl sm:text-[42px] font-normal leading-[1.08] tracking-[-0.015em] text-foreground">
                  Eight essentials, kept deliberately clear.
                </h2>
                <p className="mt-4 text-[15px] leading-[1.65] text-muted-foreground">
                  Every capability works together in one calm register instead of burying daily
                  backup decisions behind complex menus.
                </p>
                <Link
                  to="/app"
                  className="mt-6 inline-flex items-center gap-1.5 text-[13.5px] font-medium text-[#1A53DD] hover:underline"
                >
                  Inspect inside the workspace
                  <ArrowRight className="h-3.5 w-3.5" />
                </Link>
              </div>

              <div className="lg:col-span-8 grid grid-cols-1 sm:grid-cols-2 gap-x-10 border-t border-border">
                {FEATURES.map((feat) => {
                  const Icon = feat.icon
                  return (
                    <div
                      key={feat.title}
                      className="group border-b border-border py-7 flex flex-col justify-between transition-colors"
                    >
                      <div>
                        <div className="flex items-center justify-between text-muted-foreground">
                          <Icon
                            className="h-[18px] w-[18px] text-[#1A53DD] transition-transform duration-200 group-hover:translate-x-0.5"
                            strokeWidth={1.65}
                          />
                          <span className="font-mono text-[11px] tabular-nums text-[#1A53DD]/70">
                            {feat.num}
                          </span>
                        </div>
                        <h3 className="mt-5 font-display text-[17.5px] font-semibold tracking-[-0.018em] text-foreground">
                          {feat.title}
                        </h3>
                        <p className="mt-2 text-[14px] leading-[1.6] text-muted-foreground">
                          {feat.desc}
                        </p>
                      </div>
                    </div>
                  )
                })}
              </div>
            </div>
          </div>
        </motion.section>

        {/* 4. Interactive Backup Workflow */}
        <InteractiveWorkflow />

        {/* 5. File Recovery Showcase */}
        <RecoveryShowcase />

        {/* 6. Product Dashboard Preview */}
        <ProductPreview />

        {/* 7. Solutions — Clean split with subtle accent bar instead of heavy solid color box */}
        <motion.section
          id="solutions"
          variants={fadeUpVariant}
          initial="hidden"
          whileInView="visible"
          viewport={viewportOnce}
          className="py-24 sm:py-28 border-t border-border bg-background"
        >
          <div className="mx-auto max-w-6xl px-6">
            <div className="flex flex-col md:flex-row md:items-end md:justify-between gap-6 border-b border-border pb-6">
              <div>
                <h2 className="font-display text-3xl sm:text-[38px] font-semibold leading-[1.1] tracking-[-0.03em] text-foreground">
                  Tailored for how you store work.
                </h2>
              </div>

              <div className="flex items-center gap-6">
                {SOLUTIONS.map((sol) => {
                  const active = sol.id === solutionId
                  return (
                    <button
                      key={sol.id}
                      type="button"
                      onClick={() => setSolutionId(sol.id)}
                      className={`relative pb-1 text-[14px] font-medium transition-colors whitespace-nowrap ${
                        active ? 'text-foreground' : 'text-muted-foreground hover:text-foreground'
                      }`}
                    >
                      {sol.label}
                      {active && (
                        <motion.span
                          layoutId="solutionTabUnderline"
                          transition={{ duration: 0.2, ease: EASE_CALM }}
                          className="absolute bottom-[-25px] left-0 right-0 h-[2px] bg-foreground hidden md:block"
                        />
                      )}
                    </button>
                  )
                })}
              </div>
            </div>

            <motion.div
              key={activeSolution.id}
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.24, ease: EASE_CALM }}
              className="mt-10 grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-14 items-start"
            >
              <div className="lg:col-span-7 flex gap-5">
                <span className={`w-[3px] shrink-0 rounded-full ${activeSolution.accent}`} />
                <div>
                  <h3 className="font-display text-2xl sm:text-[30px] font-semibold leading-[1.18] tracking-[-0.024em] text-foreground">
                    {activeSolution.headline}
                  </h3>
                  <p className="mt-4 max-w-xl text-[15.5px] leading-[1.65] text-muted-foreground">
                    {activeSolution.copy}
                  </p>
                  <div className="mt-8">
                    <Button variant="dark" asChild>
                      <Link to="/auth/sign-up">
                        Try CloudVault 360
                        <ArrowRight className="h-4 w-4" />
                      </Link>
                    </Button>
                  </div>
                </div>
              </div>

              <div className="lg:col-span-5 divide-y divide-border border-y border-border">
                {activeSolution.points.map((pt, idx) => (
                  <div key={pt} className="flex items-start gap-4 py-4 text-[14px] text-foreground/90">
                    <span className="font-mono text-[11px] text-muted-foreground mt-0.5 tabular-nums">
                      0{idx + 1}
                    </span>
                    <span>{pt}</span>
                  </div>
                ))}
              </div>
            </motion.div>
          </div>
        </motion.section>

        {/* 8. Pricing — Architectural hairline ledger instead of 3 generic SaaS cards */}
        <motion.section
          id="pricing"
          variants={fadeUpVariant}
          initial="hidden"
          whileInView="visible"
          viewport={viewportOnce}
          className="py-24 sm:py-28 border-t border-border bg-surface"
        >
          <div className="mx-auto max-w-6xl px-6">
            <div className="flex flex-col sm:flex-row sm:items-end sm:justify-between gap-6">
              <div>
                <h2 className="font-display text-3xl sm:text-[38px] font-semibold leading-[1.1] tracking-[-0.03em] text-foreground">
                  Plans that scale quietly.
                </h2>
                <p className="mt-2.5 text-[15px] text-muted-foreground">
                  Predictable storage quotas with transparent version retention.
                </p>
              </div>

              <div className="inline-flex items-center gap-5 border-b border-border pb-2 self-start text-[13.5px]">
                <button
                  type="button"
                  onClick={() => setBilling('monthly')}
                  className={`font-medium transition-colors ${
                    billing === 'monthly'
                      ? 'text-foreground'
                      : 'text-muted-foreground hover:text-foreground'
                  }`}
                >
                  Monthly
                </button>
                <button
                  type="button"
                  onClick={() => setBilling('annual')}
                  className={`font-medium transition-colors ${
                    billing === 'annual'
                      ? 'text-foreground'
                      : 'text-muted-foreground hover:text-foreground'
                  }`}
                >
                  Annual <span className="text-primary ml-1 font-normal">save 20%</span>
                </button>
              </div>
            </div>

            <div className="mt-14 grid grid-cols-1 lg:grid-cols-3 border-y border-border divide-y lg:divide-y-0 lg:divide-x divide-border">
              {PRICING.map((plan) => {
                const price = billing === 'annual' ? plan.annual : plan.monthly
                return (
                  <div
                    key={plan.id}
                    className={`flex flex-col p-8 sm:p-9 ${
                      plan.featured
                        ? 'bg-[#CEDCF4]/55 dark:bg-[#1A53DD]/18'
                        : 'bg-white/70 dark:bg-transparent'
                    }`}
                  >
                    <div className="flex items-baseline justify-between gap-2">
                      <h3 className="font-display text-[21px] font-semibold text-foreground">
                        {plan.name}
                      </h3>
                      {plan.featured && (
                        <span className="rounded-full bg-[#1A53DD]/12 border border-[#1A53DD]/25 px-2.5 py-0.5 font-mono text-[10px] uppercase tracking-[0.09em] text-[#1748D1] dark:text-[#E5EBF9] font-medium">
                          Recommended
                        </span>
                      )}
                    </div>
                    <p className="mt-2 text-[13.5px] leading-relaxed text-muted-foreground">
                      {plan.desc}
                    </p>

                    <div className="mt-7 pb-7 border-b border-border flex items-baseline gap-1.5">
                      <span className="font-display text-[42px] font-semibold tracking-[-0.035em] text-foreground tabular-nums leading-none">
                        ${price}
                      </span>
                      <span className="text-[13px] text-muted-foreground">
                        / mo{billing === 'annual' && price > 0 ? ', billed annually' : ''}
                      </span>
                    </div>

                    <ul className="mt-7 space-y-3 flex-1">
                      {plan.items.map((item) => (
                        <li
                          key={item}
                          className="flex items-start gap-2.5 text-[13.5px] text-foreground/85"
                        >
                          <Check className="h-4 w-4 mt-0.5 shrink-0 text-[#1A53DD]" />
                          <span>{item}</span>
                        </li>
                      ))}
                    </ul>

                    <Button
                      variant={plan.featured ? 'default' : 'outline'}
                      className="mt-9 w-full"
                      asChild
                    >
                      <Link to={plan.id === 'team' ? '/app' : '/auth/sign-up'}>{plan.cta}</Link>
                    </Button>
                  </div>
                )
              })}
            </div>
          </div>
        </motion.section>

        {/* 9. FAQ */}
        <section id="faq" className="py-24 sm:py-28 border-t border-border bg-background">
          <div className="mx-auto max-w-6xl px-6">
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-12 items-start">
              <div className="lg:col-span-4">
                <h2 className="font-display text-3xl font-semibold tracking-[-0.028em] text-foreground">
                  Common questions.
                </h2>
                <p className="mt-3 text-[14.5px] leading-relaxed text-muted-foreground">
                  Straightforward notes on how CloudVault 360 works today and how it prepares for
                  production cloud storage.
                </p>
              </div>

              <div className="lg:col-span-8">
                <Accordion.Root
                  type="single"
                  collapsible
                  className="divide-y divide-border border-y border-border"
                >
                  {FAQS.map((faq, idx) => (
                    <Accordion.Item key={idx} value={`faq-${idx}`}>
                      <Accordion.Header>
                        <Accordion.Trigger className="group flex w-full items-center justify-between gap-4 py-5 text-left text-[15.5px] font-medium text-foreground transition-colors hover:text-primary">
                          <span>{faq.q}</span>
                          <ChevronDown className="h-4 w-4 shrink-0 text-muted-foreground transition-transform duration-200 group-data-[state=open]:rotate-180" />
                        </Accordion.Trigger>
                      </Accordion.Header>
                      <Accordion.Content className="overflow-hidden pb-5 pr-8 text-[14.5px] leading-[1.65] text-muted-foreground">
                        {faq.a}
                      </Accordion.Content>
                    </Accordion.Item>
                  ))}
                </Accordion.Root>
              </div>
            </div>
          </div>
        </section>

        {/* 10. Contact / Support — Open ruled layout */}
        <section id="contact" className="py-24 sm:py-28 border-t border-border bg-surface">
          <div className="mx-auto max-w-6xl px-6">
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-12 lg:gap-16 items-start">
              <div className="lg:col-span-5">
                <h2 className="font-display text-3xl font-semibold leading-[1.12] tracking-[-0.028em] text-foreground">
                  Questions about retention or setup?
                </h2>
                <p className="mt-4 text-[15px] leading-[1.65] text-muted-foreground">
                  Reach out for workspace planning, recovery walkthroughs, or feedback on the
                  upcoming AWS S3 + DynamoDB backend architecture.
                </p>
                <div className="mt-8 pt-6 border-t border-border space-y-2 text-[13.5px] text-muted-foreground">
                  <p>
                    <span className="font-medium text-foreground">Support desk:</span>{' '}
                    support@cloudvault360.example
                  </p>
                  <p>
                    <span className="font-medium text-foreground">Response window:</span> Within 1
                    business day
                  </p>
                </div>
              </div>

              <div className="lg:col-span-7 lg:pl-12 lg:border-l lg:border-border">
                {submitted ? (
                  <div className="py-8 space-y-3">
                    <span className="inline-flex h-10 w-10 items-center justify-center rounded-full bg-success-soft text-success">
                      <Check className="h-5 w-5" />
                    </span>
                    <h3 className="font-display text-xl font-semibold text-foreground">
                      Thanks for reaching out
                    </h3>
                    <p className="text-[14px] text-muted-foreground max-w-sm">
                      Your message was validated and submitted in demo mode. No external email was
                      transmitted.
                    </p>
                    <Button variant="outline" size="sm" onClick={() => setSubmitted(false)}>
                      Send another note
                    </Button>
                  </div>
                ) : (
                  <form onSubmit={handleSubmit(onContactSubmit)} className="space-y-4">
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                      <div className="space-y-1.5">
                        <Label htmlFor="contact-name">Full name</Label>
                        <Input id="contact-name" placeholder="Maya Ramanathan" {...register('name')} />
                        {errors.name && (
                          <p className="text-[12px] text-danger">{errors.name.message}</p>
                        )}
                      </div>
                      <div className="space-y-1.5">
                        <Label htmlFor="contact-email">Email</Label>
                        <Input
                          id="contact-email"
                          type="email"
                          placeholder="maya@northstarstudio.co"
                          {...register('email')}
                        />
                        {errors.email && (
                          <p className="text-[12px] text-danger">{errors.email.message}</p>
                        )}
                      </div>
                    </div>

                    <div className="space-y-1.5">
                      <Label htmlFor="contact-topic">Topic</Label>
                      <select
                        id="contact-topic"
                        {...register('topic')}
                        className="flex h-10 w-full rounded-lg border border-border bg-background px-3.5 text-sm text-foreground focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/15"
                      >
                        <option value="General question">General question</option>
                        <option value="Backup scheduling">Backup scheduling</option>
                        <option value="Team plan inquiry">Team plan inquiry</option>
                        <option value="Security & architecture">Security & architecture</option>
                      </select>
                    </div>

                    <div className="space-y-1.5">
                      <Label htmlFor="contact-message">Message</Label>
                      <Textarea
                        id="contact-message"
                        placeholder="Tell us what you are looking to protect or recover..."
                        className="bg-background"
                        {...register('message')}
                      />
                      {errors.message && (
                        <p className="text-[12px] text-danger">{errors.message.message}</p>
                      )}
                    </div>

                    <div className="flex flex-wrap items-center justify-between gap-3 pt-2">
                      <span className="text-[12px] text-muted-foreground">
                        Demo contact form — validated locally.
                      </span>
                      <Button type="submit" disabled={isSubmitting}>
                        {isSubmitting ? 'Sending...' : 'Send message'}
                      </Button>
                    </div>
                  </form>
                )}
              </div>
            </div>
          </div>
        </section>
      </main>

      {/* 11. Minimal Midnight Navy Footer — grounding the icy-blue identity */}
      <footer className="bg-[#060C2E] text-[#E5EBF9]">
        <div className="mx-auto max-w-6xl px-6 py-16">
          <div className="grid grid-cols-1 md:grid-cols-12 gap-10 pb-12 border-b border-[#B9CCEF]/18">
            <div className="md:col-span-5">
              <Logo inverted />
              <p className="mt-4 max-w-sm text-[13.5px] leading-relaxed text-[#B9CCEF]/85">
                Cloud backup, version history, and verifiable data recovery built with Apple
                Liquid Glass clarity.
              </p>
            </div>
            <div className="md:col-span-2 space-y-2.5 text-[13px]">
              <p className="font-medium text-white mb-3">Platform</p>
              <a href="#product" className="block text-[#B9CCEF]/80 hover:text-white transition-colors">
                Overview
              </a>
              <a href="#features" className="block text-[#B9CCEF]/80 hover:text-white transition-colors">
                Features
              </a>
              <a href="#pricing" className="block text-[#B9CCEF]/80 hover:text-white transition-colors">
                Pricing
              </a>
              <Link to="/app" className="block text-[#B9CCEF]/80 hover:text-white transition-colors">
                Live Workspace
              </Link>
            </div>
            <div className="md:col-span-2 space-y-2.5 text-[13px]">
              <p className="font-medium text-white mb-3">Account</p>
              <Link to="/auth/sign-in" className="block text-[#B9CCEF]/80 hover:text-white transition-colors">
                Sign In
              </Link>
              <Link to="/auth/sign-up" className="block text-[#B9CCEF]/80 hover:text-white transition-colors">
                Create Account
              </Link>
              <Link to="/auth/forgot-password" className="block text-[#B9CCEF]/80 hover:text-white transition-colors">
                Reset Password
              </Link>
            </div>
            <div className="md:col-span-3 space-y-2.5 text-[13px]">
              <p className="font-medium text-white mb-3">Architecture Note</p>
              <p className="text-[#B9CCEF]/80 leading-relaxed">
                Frontend demo with mock services structured for future Node.js, S3, DynamoDB, and
                IAM integration.
              </p>
            </div>
          </div>

          <div className="pt-7 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 text-[12px] text-[#B9CCEF]/65">
            <p>© {new Date().getFullYear()} CloudVault 360. Icy Blue Liquid Glass Edition.</p>
            <p>Simulated data environment · No live credentials required</p>
          </div>
        </div>
      </footer>
    </div>
  )
}
