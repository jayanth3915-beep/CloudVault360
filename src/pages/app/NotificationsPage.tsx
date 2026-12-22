import { useState } from 'react'
import { Link } from 'react-router-dom'
import { AlertTriangle, Bell, CheckCheck, CheckCircle2, Info, Trash2 } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { useVault } from '@/context/VaultContext'
import { cn, formatRelativeTime } from '@/lib/utils'

export function NotificationsPage() {
  const {
    state,
    unreadCount,
    markNotificationRead,
    markAllNotificationsRead,
    clearReadNotifications,
  } = useVault()
  const [filter, setFilter] = useState<'all' | 'unread'>('all')

  const list = state.notifications.filter((n) => (filter === 'unread' ? !n.read : true))

  return (
    <div className="space-y-6 max-w-4xl">
      <div className="flex flex-col sm:flex-row sm:items-end sm:justify-between gap-4">
        <div>
          <p className="font-mono text-[11px] uppercase tracking-[0.09em] text-muted-foreground">
            System · Activity Ledger
          </p>
          <h1 className="mt-1.5 font-display text-[28px] sm:text-[32px] font-semibold tracking-[-0.03em] leading-tight text-foreground">
            Notifications
          </h1>
          <p className="mt-1.5 text-[14px] text-muted-foreground">
            Quiet activity alerts for snapshots, integrity audits, and pending files.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Button
            variant="outline"
            size="sm"
            onClick={markAllNotificationsRead}
            disabled={unreadCount === 0}
          >
            <CheckCheck className="h-3.5 w-3.5" />
            Mark all read
          </Button>
          <Button variant="ghost" size="sm" onClick={clearReadNotifications}>
            <Trash2 className="h-3.5 w-3.5" />
            Clear read
          </Button>
        </div>
      </div>

      <div className="inline-flex items-center gap-1 rounded-lg border border-border bg-surface-muted p-1">
        <button
          type="button"
          onClick={() => setFilter('all')}
          className={cn(
            'rounded-md px-3 py-1.5 text-[13px] font-medium transition-colors',
            filter === 'all'
              ? 'bg-surface text-foreground shadow-[var(--shadow-subtle)]'
              : 'text-muted-foreground hover:text-foreground',
          )}
        >
          All ({state.notifications.length})
        </button>
        <button
          type="button"
          onClick={() => setFilter('unread')}
          className={cn(
            'rounded-md px-3 py-1.5 text-[13px] font-medium transition-colors',
            filter === 'unread'
              ? 'bg-surface text-foreground shadow-[var(--shadow-subtle)]'
              : 'text-muted-foreground hover:text-foreground',
          )}
        >
          Unread ({unreadCount})
        </button>
      </div>

      {list.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-border bg-surface p-12 text-center">
          <Bell className="mx-auto h-6 w-6 text-muted-foreground/70" />
          <p className="mt-3 font-display text-lg font-semibold text-foreground">All caught up</p>
          <p className="mt-1 text-[13.5px] text-muted-foreground">
            There are no {filter === 'unread' ? 'unread ' : ''}notifications right now.
          </p>
        </div>
      ) : (
        <div className="rounded-2xl border border-border bg-surface divide-y divide-border/80">
          {list.map((notif) => {
            const Icon =
              notif.type === 'success'
                ? CheckCircle2
                : notif.type === 'error' || notif.type === 'warning'
                  ? AlertTriangle
                  : Info
            const tone =
              notif.type === 'success'
                ? 'bg-success-soft text-success'
                : notif.type === 'error'
                  ? 'bg-danger-soft text-danger'
                  : notif.type === 'warning'
                    ? 'bg-warning-soft text-warning'
                    : 'bg-sky text-sky-foreground'

            return (
              <div
                key={notif.id}
                className={cn(
                  'flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 px-5 py-4 transition-colors',
                  !notif.read && 'bg-[#CEDCF4]/45',
                )}
              >
                <div className="flex items-start gap-3.5">
                  <span
                    className={cn(
                      'mt-0.5 inline-flex h-8.5 w-8.5 shrink-0 items-center justify-center rounded-xl',
                      tone,
                    )}
                  >
                    <Icon className="h-4 w-4" />
                  </span>
                  <div>
                    <div className="flex items-center gap-2">
                      <p className="text-[14px] font-medium text-foreground">{notif.title}</p>
                      {!notif.read && <span className="h-1.5 w-1.5 rounded-full bg-[#1A53DD]" />}
                    </div>
                    <p className="mt-0.5 text-[13px] text-muted-foreground">{notif.message}</p>
                    <p className="mt-1 text-[11.5px] text-muted-foreground/80">
                      {formatRelativeTime(notif.createdAt)}
                    </p>
                  </div>
                </div>

                <div className="flex items-center gap-2 shrink-0 sm:pl-4">
                  {notif.actionHref && (
                    <Button variant="outline" size="sm" asChild>
                      <Link to={notif.actionHref} onClick={() => markNotificationRead(notif.id)}>
                        {notif.actionLabel ?? 'View'}
                      </Link>
                    </Button>
                  )}
                  {!notif.read && (
                    <Button
                      variant="ghost"
                      size="sm"
                      onClick={() => markNotificationRead(notif.id)}
                    >
                      Mark read
                    </Button>
                  )}
                </div>
              </div>
            )
          })}
        </div>
      )}
    </div>
  )
}
