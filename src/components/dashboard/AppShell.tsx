import { useState } from 'react'
import { Link, NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom'
import { AnimatePresence, motion } from 'framer-motion'
import {
  BarChart3,
  Bell,
  ChevronRight,
  FolderOpen,
  HardDrive,
  History,
  LayoutDashboard,
  Link2,
  LogOut,
  Menu,
  Moon,
  PanelLeftClose,
  PanelLeftOpen,
  RotateCcw,
  Search,
  Settings,
  Sun,
  Trash2,
  User,
  X,
} from 'lucide-react'
import { Logo } from '@/components/brand/Logo'
import { Button } from '@/components/ui/button'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'
import { useAuth } from '@/context/AuthContext'
import { useTheme } from '@/context/ThemeContext'
import { useVault } from '@/context/VaultContext'
import { cn, formatBytes, formatRelativeTime } from '@/lib/utils'
import { EASE_CALM } from '@/lib/motion'

const NAV_ITEMS = [
  { to: '/app', label: 'Overview', icon: LayoutDashboard, end: true },
  { to: '/app/files', label: 'My Files', icon: FolderOpen },
  { to: '/app/backups', label: 'Backups', icon: HardDrive },
  { to: '/app/recovery', label: 'Recovery Center', icon: RotateCcw },
  { to: '/app/trash', label: 'Trash', icon: Trash2 },
]

const SECONDARY_NAV = [
  { to: '/app/analytics', label: 'Analytics', icon: BarChart3 },
  { to: '/app/services', label: 'Connected Services', icon: Link2 },
  { to: '/app/notifications', label: 'Notifications', icon: Bell },
  { to: '/app/settings', label: 'Settings', icon: Settings },
]

const ROUTE_LABELS: Record<string, string> = {
  '/app': 'Overview',
  '/app/files': 'My Files',
  '/app/backups': 'Backups',
  '/app/recovery': 'Recovery Center',
  '/app/trash': 'Trash',
  '/app/analytics': 'Analytics',
  '/app/services': 'Connected Services',
  '/app/notifications': 'Notifications',
  '/app/settings': 'Settings',
}

export function AppShell() {
  const { user, signOut } = useAuth()
  const { theme, toggleTheme } = useTheme()
  const { state, analytics, unreadCount, markNotificationRead, isBackupRunning } = useVault()
  const location = useLocation()
  const navigate = useNavigate()

  const [collapsed, setCollapsed] = useState(false)
  const [mobileOpen, setMobileOpen] = useState(false)
  const [searchQuery, setSearchQuery] = useState('')

  const activeUser = user
  const summary = analytics?.usage ?? {
    usedBytes: 0,
    quotaBytes: activeUser?.storageQuotaBytes ?? 26843545600,
    utilizationPct: 0,
  }
  const currentLabel = ROUTE_LABELS[location.pathname] ?? 'Workspace'
  const recentNotifs = state.notifications.slice(0, 4)

  const handleGlobalSearch = (e: React.FormEvent) => {
    e.preventDefault()
    const q = searchQuery.trim()
    navigate(q ? `/app/files?q=${encodeURIComponent(q)}` : '/app/files')
  }

  const handleSignOut = () => {
    signOut()
    navigate('/')
  }

  const renderNavLinks = (isCollapsed: boolean, onSelect?: () => void) => (
    <div className="flex flex-col gap-5">
      <div className="space-y-0.5">
        {!isCollapsed && (
          <p className="px-3 pb-1.5 text-[11px] font-medium uppercase tracking-[0.07em] text-muted-foreground/80">
            Workspace
          </p>
        )}
        {NAV_ITEMS.map((item) => {
          const Icon = item.icon
          const trashCount =
            item.to === '/app/trash' ? state.items.filter((i) => i.isDeleted).length : 0
          return (
            <NavLink
              key={item.to}
              to={item.to}
              end={item.end}
              onClick={onSelect}
              title={isCollapsed ? item.label : undefined}
              className={({ isActive }) =>
                cn(
                  'group relative flex items-center gap-2.5 rounded-full px-3.5 py-2 text-[13.5px] transition-all duration-150',
                  isActive
                    ? 'bg-gradient-to-b from-white/90 to-[#CEDCF4]/85 text-[#1748D1] font-medium border border-white/85 shadow-[0_6px_16px_-8px_rgba(26,83,221,0.3)] dark:from-[#1A53DD]/40 dark:to-[#1748D1]/30 dark:text-[#E5EBF9] dark:border-white/20'
                    : 'text-muted-foreground font-normal hover:bg-white/50 hover:text-foreground border border-transparent',
                  isCollapsed && 'justify-center px-0',
                )
              }
            >
              {({ isActive }) => (
                <>
                  <Icon
                    className={cn('h-4 w-4 shrink-0', isActive && 'text-[#1A53DD] dark:text-[#E5EBF9]')}
                    strokeWidth={isActive ? 2 : 1.65}
                  />
                  {!isCollapsed && (
                    <>
                      <span className="truncate flex-1">{item.label}</span>
                      {trashCount > 0 && (
                        <span className="font-mono text-[10.5px] text-muted-foreground tabular-nums">
                          {trashCount}
                        </span>
                      )}
                    </>
                  )}
                </>
              )}
            </NavLink>
          )
        })}
      </div>

      <div className="space-y-0.5">
        {!isCollapsed && (
          <p className="px-3 pb-1.5 text-[11px] font-medium uppercase tracking-[0.07em] text-muted-foreground/80">
            Insights & System
          </p>
        )}
        {SECONDARY_NAV.map((item) => {
          const Icon = item.icon
          const badge = item.to === '/app/notifications' ? unreadCount : 0
          return (
            <NavLink
              key={item.to}
              to={item.to}
              onClick={onSelect}
              title={isCollapsed ? item.label : undefined}
              className={({ isActive }) =>
                cn(
                  'group relative flex items-center gap-2.5 rounded-full px-3.5 py-2 text-[13.5px] transition-all duration-150',
                  isActive
                    ? 'bg-gradient-to-b from-white/90 to-[#CEDCF4]/85 text-[#1748D1] font-medium border border-white/85 shadow-[0_6px_16px_-8px_rgba(26,83,221,0.3)] dark:from-[#1A53DD]/40 dark:to-[#1748D1]/30 dark:text-[#E5EBF9] dark:border-white/20'
                    : 'text-muted-foreground font-normal hover:bg-white/50 hover:text-foreground border border-transparent',
                  isCollapsed && 'justify-center px-0',
                )
              }
            >
              {({ isActive }) => (
                <>
                  <Icon
                    className={cn('h-4 w-4 shrink-0', isActive && 'text-[#1A53DD] dark:text-[#E5EBF9]')}
                    strokeWidth={isActive ? 2 : 1.65}
                  />
                  {!isCollapsed && (
                    <>
                      <span className="truncate flex-1">{item.label}</span>
                      {badge > 0 && (
                        <span className="btn-liquid-primary font-mono text-[10px] font-semibold px-1.5 py-0.5 leading-none tabular-nums">
                          {badge}
                        </span>
                      )}
                    </>
                  )}
                </>
              )}
            </NavLink>
          )
        })}
      </div>
    </div>
  )

  return (
    <div className="relative min-h-screen flex bg-background text-foreground">
      {/* Atmospheric icy-blue liquid-glass silk wave backdrop */}
      <div aria-hidden="true" className="pointer-events-none fixed inset-0 z-0 overflow-hidden">
        <img
          src="/images/dashboard-ice-waves.jpg"
          alt=""
          className="h-full w-full object-cover object-center opacity-70 dark:opacity-[0.14]"
        />
        <div className="absolute inset-0 bg-gradient-to-br from-[#E5EBF9]/58 via-[#E5EBF9]/72 to-[#CEDCF4]/58 dark:from-[#060C2E]/88 dark:via-[#060C2E]/92 dark:to-[#060C2E]/96" />
      </div>

      {/* Desktop Translucent Liquid Glass Sidebar */}
      <motion.aside
        animate={{ width: collapsed ? 72 : 244 }}
        transition={{ duration: 0.24, ease: EASE_CALM }}
        className="glass-sidebar hidden lg:flex shrink-0 flex-col sticky top-0 z-20 h-screen"
      >
        <div className={cn('flex h-16 items-center border-b border-border/80 px-4', collapsed ? 'justify-center' : 'justify-between')}>
          <Link to="/" className="focus-visible:outline-primary rounded-md">
            <Logo showWordmark={!collapsed} size="sm" />
          </Link>
          {!collapsed && (
            <Button
              variant="ghost"
              size="icon-sm"
              onClick={() => setCollapsed(true)}
              aria-label="Collapse sidebar"
            >
              <PanelLeftClose className="h-4 w-4" />
            </Button>
          )}
        </div>

        <div className="flex-1 overflow-y-auto px-3 py-5">
          {renderNavLinks(collapsed)}
        </div>

        {/* Footer storage summary & expand button */}
        <div className="border-t border-border/80 p-3">
          {collapsed ? (
            <div className="flex justify-center">
              <Button
                variant="ghost"
                size="icon-sm"
                onClick={() => setCollapsed(false)}
                aria-label="Expand sidebar"
              >
                <PanelLeftOpen className="h-4 w-4" />
              </Button>
            </div>
          ) : (
            <div className="px-2 py-1.5">
              <div className="flex items-baseline justify-between text-[12px]">
                <span className="text-muted-foreground">Vault storage</span>
                <span className="font-mono text-[11px] text-foreground tabular-nums">
                  {summary.utilizationPct}%
                </span>
              </div>
              <div className="mt-2 h-[4px] w-full rounded-full bg-[#B9CCEF]/55 overflow-hidden">
                <div
                  className="h-full rounded-full bg-gradient-to-r from-[#1A53DD] to-[#1748D1] transition-all duration-300"
                  style={{ width: `${Math.max(5, summary.utilizationPct)}%` }}
                />
              </div>
              <p className="mt-2 text-[11.5px] text-muted-foreground tabular-nums">
                {formatBytes(summary.usedBytes)} of {formatBytes(summary.quotaBytes, 0)}
              </p>
              {isBackupRunning && (
                <p className="mt-2 flex items-center gap-1.5 text-[11px] font-medium text-primary">
                  <History className="h-3 w-3 animate-spin" />
                  Backup running
                </p>
              )}
            </div>
          )}
        </div>
      </motion.aside>

      {/* Mobile Navigation Drawer */}
      <AnimatePresence>
        {mobileOpen && (
          <>
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.18 }}
              className="fixed inset-0 z-50 bg-[#1B211E]/35 backdrop-blur-[2px] lg:hidden"
              onClick={() => setMobileOpen(false)}
            />
            <motion.aside
              initial={{ x: -280 }}
              animate={{ x: 0 }}
              exit={{ x: -280 }}
              transition={{ duration: 0.25, ease: EASE_CALM }}
              className="glass-modal fixed inset-y-0 left-0 z-50 w-[268px] flex flex-col lg:hidden"
            >
              <div className="flex h-16 items-center justify-between border-b border-border px-4">
                <Link to="/" onClick={() => setMobileOpen(false)}>
                  <Logo size="sm" />
                </Link>
                <Button
                  variant="ghost"
                  size="icon-sm"
                  onClick={() => setMobileOpen(false)}
                  aria-label="Close navigation menu"
                >
                  <X className="h-4.5 w-4.5" />
                </Button>
              </div>
              <div className="flex-1 overflow-y-auto px-3 py-5">
                {renderNavLinks(false, () => setMobileOpen(false))}
              </div>
              <div className="border-t border-border p-4 text-[12px] text-muted-foreground">
                <p className="font-medium text-foreground">
                  {formatBytes(summary.usedBytes)} / {formatBytes(summary.quotaBytes, 0)}
                </p>
                <div className="mt-2 h-1.5 w-full rounded-full bg-surface-muted overflow-hidden">
                  <div
                    className="h-full rounded-full bg-primary"
                    style={{ width: `${Math.max(4, summary.utilizationPct)}%` }}
                  />
                </div>
              </div>
            </motion.aside>
          </>
        )}
      </AnimatePresence>

      {/* Main Column */}
      <div className="relative z-10 flex min-w-0 flex-1 flex-col">
        {/* Floating Liquid Glass Top Toolbar */}
        <header className="glass-toolbar sticky top-0 z-30 flex h-16 items-center justify-between gap-4 border-x-0 border-t-0 px-4 sm:px-6 lg:px-8">
          <div className="flex items-center gap-3 min-w-0">
            <Button
              variant="ghost"
              size="icon-sm"
              className="lg:hidden"
              onClick={() => setMobileOpen(true)}
              aria-label="Open navigation menu"
            >
              <Menu className="h-4.5 w-4.5" />
            </Button>

            {/* Breadcrumb */}
            <nav aria-label="Breadcrumb" className="flex items-center gap-1.5 text-[13.5px] min-w-0">
              <Link
                to="/app"
                className="hidden sm:inline text-muted-foreground hover:text-foreground transition-colors truncate"
              >
                {activeUser?.workspaceName ?? 'Workspace'}
              </Link>
              <ChevronRight className="hidden sm:inline h-3.5 w-3.5 text-muted-foreground/60 shrink-0" />
              <span className="font-medium text-foreground truncate">{currentLabel}</span>
            </nav>
          </div>

          <div className="flex items-center gap-2 sm:gap-2.5">
            {/* Search bar */}
            <form onSubmit={handleGlobalSearch} className="hidden md:flex relative w-56 lg:w-64">
              <Search className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-muted-foreground" />
              <input
                type="search"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search files..."
                aria-label="Search workspace files"
                className="h-9 w-full rounded-lg border border-border bg-surface pl-8.5 pr-3 text-[13px] text-foreground placeholder:text-muted-foreground/80 focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/15 transition-colors"
              />
            </form>

            {/* Theme switcher */}
            <Button
              variant="ghost"
              size="icon-sm"
              onClick={toggleTheme}
              aria-label={`Switch to ${theme === 'light' ? 'dark' : 'light'} theme`}
            >
              {theme === 'light' ? <Moon className="h-4 w-4" /> : <Sun className="h-4 w-4" />}
            </Button>

            {/* Notifications popover */}
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button
                  variant="ghost"
                  size="icon-sm"
                  className="relative"
                  aria-label="Notifications"
                >
                  <Bell className="h-4 w-4" />
                  {unreadCount > 0 && (
                    <span className="absolute right-1.5 top-1.5 h-2 w-2 rounded-full bg-[#1A53DD] ring-2 ring-white/80" />
                  )}
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end" className="w-80 p-0">
                <div className="flex items-center justify-between px-3.5 py-2.5 border-b border-border">
                  <span className="text-[13px] font-semibold text-foreground">Notifications</span>
                  <Link
                    to="/app/notifications"
                    className="text-[12px] font-medium text-primary hover:underline"
                  >
                    View all
                  </Link>
                </div>
                <div className="divide-y divide-border/70 max-h-72 overflow-y-auto">
                  {recentNotifs.length === 0 ? (
                    <p className="p-4 text-[13px] text-muted-foreground text-center">
                      You are all caught up.
                    </p>
                  ) : (
                    recentNotifs.map((n) => (
                      <button
                        key={n.id}
                        type="button"
                        onClick={() => {
                          markNotificationRead(n.id)
                          if (n.actionHref) navigate(n.actionHref)
                        }}
                        className="flex w-full items-start gap-2.5 px-3.5 py-3 text-left transition-colors hover:bg-surface-muted"
                      >
                        <span
                          className={cn(
                            'mt-1.5 h-1.5 w-1.5 rounded-full shrink-0',
                            n.read ? 'bg-border-strong' : 'bg-primary',
                          )}
                        />
                        <div className="min-w-0 flex-1">
                          <p className="text-[12.5px] font-medium text-foreground truncate">
                            {n.title}
                          </p>
                          <p className="mt-0.5 text-[11.5px] text-muted-foreground line-clamp-2">
                            {n.message}
                          </p>
                          <p className="mt-1 text-[10.5px] text-muted-foreground/80">
                            {formatRelativeTime(n.createdAt)}
                          </p>
                        </div>
                      </button>
                    ))
                  )}
                </div>
              </DropdownMenuContent>
            </DropdownMenu>

            {/* Profile menu */}
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <button
                  type="button"
                  aria-label="Open profile menu"
                  className="btn-liquid-secondary inline-flex h-8.5 w-8.5 items-center justify-center rounded-full text-[12px] font-semibold text-[#1748D1]"
                >
                  {activeUser?.avatarInitials ?? 'CV'}
                </button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end" className="w-56">
                <DropdownMenuLabel className="font-normal">
                  <p className="text-[13px] font-semibold text-foreground">{activeUser?.fullName ?? 'Account'}</p>
                  <p className="text-[11.5px] text-muted-foreground truncate">{activeUser?.email ?? ''}</p>
                </DropdownMenuLabel>
                <DropdownMenuSeparator />
                <DropdownMenuItem onSelect={() => navigate('/app/settings')}>
                  <User className="h-4 w-4 text-muted-foreground" />
                  Profile & Settings
                </DropdownMenuItem>
                <DropdownMenuItem onSelect={() => navigate('/app/backups')}>
                  <HardDrive className="h-4 w-4 text-muted-foreground" />
                  Backup Activity
                </DropdownMenuItem>
                <DropdownMenuSeparator />
                <DropdownMenuItem onSelect={handleSignOut} className="text-danger focus:text-danger">
                  <LogOut className="h-4 w-4" />
                  Sign out
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
          </div>
        </header>

        {/* Page Outlet with gentle transition */}
        <main className="flex-1 px-4 py-6 sm:px-6 lg:px-8 lg:py-8 max-w-[1360px] w-full mx-auto">
          <motion.div
            key={location.pathname}
            initial={{ opacity: 0, y: 6 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.24, ease: EASE_CALM }}
          >
            <Outlet />
          </motion.div>
        </main>
      </div>
    </div>
  )
}
