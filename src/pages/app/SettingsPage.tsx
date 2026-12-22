import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { toast } from 'sonner'
import {
  Bell,
  CalendarClock,
  HardDrive,
  Link2,
  Moon,
  Palette,
  Shield,
  Sun,
  User,
} from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Input, Label } from '@/components/ui/input'
import { Switch } from '@/components/ui/switch'
import { useAuth } from '@/context/AuthContext'
import { useTheme } from '@/context/ThemeContext'
import { useVault } from '@/context/VaultContext'
import { settingsService } from '@/services/notification.service'
import { cn } from '@/lib/utils'

type SettingsSection =
  | 'profile'
  | 'security'
  | 'notifications'
  | 'scheduling'
  | 'storage'
  | 'services'
  | 'appearance'

const SECTIONS: Array<{ id: SettingsSection; label: string; icon: typeof User }> = [
  { id: 'profile', label: 'Profile', icon: User },
  { id: 'security', label: 'Security', icon: Shield },
  { id: 'notifications', label: 'Notifications', icon: Bell },
  { id: 'scheduling', label: 'Backup scheduling', icon: CalendarClock },
  { id: 'storage', label: 'Storage preferences', icon: HardDrive },
  { id: 'services', label: 'Connected services', icon: Link2 },
  { id: 'appearance', label: 'Theme preferences', icon: Palette },
]

export function SettingsPage() {
  const { user, updateProfile } = useAuth()
  const { theme, setTheme } = useTheme()
  const { state, updateNotificationPrefs, updateStoragePrefs, toggleSchedule } = useVault()

  const [section, setSection] = useState<SettingsSection>('profile')
  const [fullName, setFullName] = useState(user?.fullName ?? '')
  const [workspaceName, setWorkspaceName] = useState(user?.workspaceName ?? '')
  const [role, setRole] = useState(user?.role ?? '')
  const [saving, setSaving] = useState(false)

  useEffect(() => {
    if (user) {
      setFullName(user.fullName)
      setWorkspaceName(user.workspaceName)
      setRole(user.role)
    }
  }, [user])

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault()
    setSaving(true)
    try {
      await updateProfile({ fullName, workspaceName, role })
      toast.success('Profile saved to PostgreSQL')
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Unable to save profile')
    } finally {
      setSaving(false)
    }
  }

  const handleThemeChange = async (mode: 'light' | 'dark') => {
    setTheme(mode)
    try {
      await settingsService.updateSettings({ theme: mode })
    } catch {
      // Keep local theme even if API is momentarily unavailable
    }
  }

  return (
    <div className="space-y-6">
      <div>
        <p className="font-mono text-[11px] uppercase tracking-[0.09em] text-muted-foreground">
          Workspace · Configuration
        </p>
        <h1 className="mt-1.5 font-display text-[28px] sm:text-[32px] font-semibold tracking-[-0.03em] leading-tight text-foreground">
          Settings
        </h1>
        <p className="mt-1.5 text-[14px] text-muted-foreground">
          Preferences persist directly in your PostgreSQL database.
        </p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        <nav className="lg:col-span-3 flex lg:flex-col gap-1 overflow-x-auto pb-2 lg:pb-0">
          {SECTIONS.map((item) => {
            const Icon = item.icon
            const active = section === item.id
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setSection(item.id)}
                className={cn(
                  'inline-flex items-center gap-2.5 whitespace-nowrap rounded-full px-3.5 py-2 text-[13.5px] font-medium text-left transition-colors',
                  active
                    ? 'bg-gradient-to-b from-white/90 to-[#CEDCF4]/85 text-[#1748D1] border border-white/85 shadow-[0_6px_14px_-8px_rgba(26,83,221,0.28)] dark:from-[#1A53DD]/35 dark:to-[#1748D1]/25 dark:text-[#E5EBF9]'
                    : 'text-muted-foreground hover:bg-white/50 hover:text-foreground border border-transparent',
                )}
              >
                <Icon className="h-4 w-4 shrink-0" />
                {item.label}
              </button>
            )
          })}
        </nav>

        <div className="lg:col-span-9 glass-panel rounded-3xl p-6 sm:p-8">
          {section === 'profile' && (
            <form onSubmit={handleSaveProfile} className="space-y-5 max-w-lg">
              <div>
                <h2 className="font-display text-xl font-semibold text-foreground">Profile</h2>
                <p className="text-[13px] text-muted-foreground">
                  Account identity stored in PostgreSQL.
                </p>
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="set-name">Full name</Label>
                <Input id="set-name" value={fullName} onChange={(e) => setFullName(e.target.value)} />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="set-workspace">Workspace name</Label>
                <Input id="set-workspace" value={workspaceName} onChange={(e) => setWorkspaceName(e.target.value)} />
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="space-y-1.5">
                  <Label htmlFor="set-role">Role</Label>
                  <Input id="set-role" value={role} onChange={(e) => setRole(e.target.value)} />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="set-email">Email</Label>
                  <Input id="set-email" value={user?.email ?? ''} disabled />
                </div>
              </div>
              <Button type="submit" disabled={saving}>
                {saving ? 'Saving...' : 'Save changes'}
              </Button>
            </form>
          )}

          {section === 'security' && (
            <div className="space-y-6 max-w-xl">
              <div>
                <h2 className="font-display text-xl font-semibold text-foreground">Security</h2>
                <p className="text-[13px] text-muted-foreground">
                  Passwords are hashed with bcrypt and requests are authenticated with JWT.
                </p>
              </div>
              <div className="flex items-center justify-between gap-4 border-y border-border py-4">
                <div>
                  <p className="text-[14px] font-medium text-foreground">Two-factor authentication</p>
                  <p className="text-[12.5px] text-muted-foreground">
                    Stores preference in PostgreSQL (TOTP verification flow not yet enabled).
                  </p>
                </div>
                <Switch
                  checked={Boolean(user?.twoFactorEnabled)}
                  onCheckedChange={async (checked) => {
                    await updateProfile({ twoFactorEnabled: checked })
                    toast.success(`Two-factor preference ${checked ? 'enabled' : 'disabled'}`)
                  }}
                />
              </div>
            </div>
          )}

          {section === 'notifications' && (
            <div className="space-y-5 max-w-xl">
              <div>
                <h2 className="font-display text-xl font-semibold text-foreground">Notifications</h2>
                <p className="text-[13px] text-muted-foreground">
                  Control real-time Server-Sent Events alert preferences.
                </p>
              </div>
              <div className="divide-y divide-border/80">
                {[
                  { key: 'backupCompleted' as const, label: 'Backup completed', desc: 'Alert on verified snapshot completion.' },
                  { key: 'backupFailed' as const, label: 'Backup failed', desc: 'Alert when a backup run fails.' },
                  { key: 'weeklyDigest' as const, label: 'Weekly digest', desc: 'Summary preference (SMTP required to send).' },
                  { key: 'storageThreshold' as const, label: 'Storage threshold', desc: 'Warn when quota exceeds 80%.' },
                  { key: 'securityAlerts' as const, label: 'Security alerts', desc: 'Account access events.' },
                ].map((item) => (
                  <div key={item.key} className="flex items-center justify-between gap-4 py-4">
                    <div>
                      <p className="text-[14px] font-medium text-foreground">{item.label}</p>
                      <p className="text-[12.5px] text-muted-foreground">{item.desc}</p>
                    </div>
                    <Switch
                      checked={state.notificationPrefs[item.key]}
                      onCheckedChange={(checked) => void updateNotificationPrefs({ [item.key]: checked })}
                    />
                  </div>
                ))}
              </div>
            </div>
          )}

          {section === 'scheduling' && (
            <div className="space-y-5 max-w-xl">
              <div>
                <h2 className="font-display text-xl font-semibold text-foreground">Backup scheduling</h2>
                <p className="text-[13px] text-muted-foreground">Manage persisted backup job records.</p>
              </div>
              {state.schedules.length === 0 ? (
                <p className="text-[13px] text-muted-foreground">
                  No schedules created yet. Add one from the Backups page.
                </p>
              ) : (
                <div className="divide-y divide-border/80">
                  {state.schedules.map((sch) => (
                    <div key={sch.id} className="flex items-center justify-between gap-4 py-4">
                      <div>
                        <p className="text-[14px] font-medium text-foreground">{sch.label}</p>
                        <p className="text-[12.5px] text-muted-foreground capitalize">
                          {sch.frequency} · {sch.timeOfDay} · {sch.retentionDays}d retention
                        </p>
                      </div>
                      <Switch checked={sch.enabled} onCheckedChange={() => void toggleSchedule(sch.id)} />
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {section === 'storage' && (
            <div className="space-y-5 max-w-xl">
              <div>
                <h2 className="font-display text-xl font-semibold text-foreground">Storage preferences</h2>
                <p className="text-[13px] text-muted-foreground">
                  Local Storage Adapter active today; modular interface ready for Amazon S3.
                </p>
              </div>
              <div className="divide-y divide-border/80">
                <div className="flex items-center justify-between gap-4 py-4">
                  <div>
                    <p className="text-[14px] font-medium text-foreground">Compression</p>
                    <p className="text-[12.5px] text-muted-foreground">Preference stored for future S3 archive tier.</p>
                  </div>
                  <Switch
                    checked={state.storagePrefs.compressionEnabled}
                    onCheckedChange={(checked) => void updateStoragePrefs({ compressionEnabled: checked })}
                  />
                </div>
                <div className="flex items-center justify-between gap-4 py-4">
                  <div>
                    <p className="text-[14px] font-medium text-foreground">Deduplication</p>
                    <p className="text-[12.5px] text-muted-foreground">Preference stored for future block-dedup worker.</p>
                  </div>
                  <Switch
                    checked={state.storagePrefs.deduplicationEnabled}
                    onCheckedChange={(checked) => void updateStoragePrefs({ deduplicationEnabled: checked })}
                  />
                </div>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-2">
                <div className="space-y-1.5">
                  <Label htmlFor="ret-days">Default retention (days)</Label>
                  <select
                    id="ret-days"
                    value={state.storagePrefs.retentionDays}
                    onChange={(e) => void updateStoragePrefs({ retentionDays: Number(e.target.value) })}
                    className="flex h-10 w-full rounded-lg border border-border bg-surface px-3 text-sm text-foreground focus:border-primary focus:outline-none"
                  >
                    <option value={30}>30 days</option>
                    <option value={90}>90 days</option>
                    <option value={180}>180 days</option>
                    <option value={365}>365 days</option>
                  </select>
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="trash-days">Trash purge window</Label>
                  <select
                    id="trash-days"
                    value={state.storagePrefs.autoTrashPurgeDays}
                    onChange={(e) => void updateStoragePrefs({ autoTrashPurgeDays: Number(e.target.value) })}
                    className="flex h-10 w-full rounded-lg border border-border bg-surface px-3 text-sm text-foreground focus:border-primary focus:outline-none"
                  >
                    <option value={14}>14 days</option>
                    <option value={30}>30 days</option>
                    <option value={60}>60 days</option>
                  </select>
                </div>
              </div>
            </div>
          )}

          {section === 'services' && (
            <div className="space-y-4 max-w-xl">
              <h2 className="font-display text-xl font-semibold text-foreground">Connected services</h2>
              <p className="text-[13.5px] text-muted-foreground">
                Manage connector blueprints for Google Drive, OneDrive, and GitHub.
              </p>
              <Button variant="outline" size="sm" asChild>
                <Link to="/app/services">Open Connected Services</Link>
              </Button>
            </div>
          )}

          {section === 'appearance' && (
            <div className="space-y-5 max-w-xl">
              <div>
                <h2 className="font-display text-xl font-semibold text-foreground">Theme preferences</h2>
                <p className="text-[13px] text-muted-foreground">
                  Saved in both browser storage and PostgreSQL.
                </p>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <button
                  type="button"
                  onClick={() => void handleThemeChange('light')}
                  className={cn(
                    'flex items-start gap-3 rounded-2xl border p-4 text-left transition-all',
                    theme === 'light'
                      ? 'border-[#1A53DD]/40 bg-[#CEDCF4]/60'
                      : 'border-border hover:bg-[#E5EBF9]/60',
                  )}
                >
                  <span className="inline-flex h-9 w-9 items-center justify-center rounded-xl bg-[#E5EBF9] text-[#1A53DD] border border-white">
                    <Sun className="h-4 w-4" />
                  </span>
                  <div>
                    <p className="text-[14px] font-semibold text-foreground">Light mode</p>
                    <p className="text-[12px] text-muted-foreground">Ice white & powder blue glass</p>
                  </div>
                </button>
                <button
                  type="button"
                  onClick={() => void handleThemeChange('dark')}
                  className={cn(
                    'flex items-start gap-3 rounded-2xl border p-4 text-left transition-all',
                    theme === 'dark'
                      ? 'border-[#1A53DD]/50 bg-[#1A53DD]/20'
                      : 'border-border hover:bg-[#E5EBF9]/60',
                  )}
                >
                  <span className="inline-flex h-9 w-9 items-center justify-center rounded-xl bg-[#060C2E] text-[#E5EBF9] border border-[#1A53DD]/40">
                    <Moon className="h-4 w-4" />
                  </span>
                  <div>
                    <p className="text-[14px] font-semibold text-foreground">Dark mode</p>
                    <p className="text-[12px] text-muted-foreground">Midnight navy & cobalt glass</p>
                  </div>
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  )
}
