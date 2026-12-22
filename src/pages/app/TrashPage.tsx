import { useMemo, useState } from 'react'
import { RotateCcw, Search, Trash2 } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { ConfirmDialog } from '@/components/ui/confirm-dialog'
import { FileIcon } from '@/components/files/FileIcon'
import { useVault } from '@/context/VaultContext'
import { formatBytes, formatRelativeTime } from '@/lib/utils'
import type { VaultItem } from '@/types'

export function TrashPage() {
  const { state, restoreFromTrash, permanentlyDelete, emptyTrash } = useVault()
  const [query, setQuery] = useState('')
  const [deleteTarget, setDeleteTarget] = useState<VaultItem | null>(null)
  const [emptyOpen, setEmptyOpen] = useState(false)

  const trashedItems = useMemo(() => {
    const q = query.trim().toLowerCase()
    return state.items
      .filter((i) => i.isDeleted)
      .filter((i) => (!q ? true : i.name.toLowerCase().includes(q)))
      .sort(
        (a, b) =>
          new Date(b.deletedAt ?? b.modifiedAt).getTime() -
          new Date(a.deletedAt ?? a.modifiedAt).getTime(),
      )
  }, [state.items, query])

  const totalTrashBytes = trashedItems.reduce((sum, i) => sum + i.sizeBytes, 0)

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end sm:justify-between gap-4">
        <div>
          <p className="font-mono text-[11px] uppercase tracking-[0.09em] text-muted-foreground">
            Archive · Recoverable Items
          </p>
          <h1 className="mt-1.5 font-display text-[28px] sm:text-[32px] font-semibold tracking-[-0.03em] leading-tight text-foreground">
            Trash
          </h1>
          <p className="mt-1.5 text-[14px] text-muted-foreground tabular-nums">
            Items stay recoverable for {state.storagePrefs.autoTrashPurgeDays} days before permanent
            removal ({formatBytes(totalTrashBytes)} currently in Trash).
          </p>
        </div>

        <Button
          variant="outline"
          size="sm"
          disabled={trashedItems.length === 0}
          onClick={() => setEmptyOpen(true)}
          className="text-danger hover:text-danger"
        >
          <Trash2 className="h-3.5 w-3.5" />
          Empty Trash
        </Button>
      </div>

      <div className="relative max-w-md">
        <Search className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-muted-foreground" />
        <Input
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Search deleted items..."
          className="h-9.5 pl-8.5 text-[13px]"
        />
      </div>

      {trashedItems.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-border bg-surface p-12 text-center">
          <Trash2 className="mx-auto h-6 w-6 text-muted-foreground/70" />
          <p className="mt-3 font-display text-lg font-semibold text-foreground">Trash is empty</p>
          <p className="mt-1 text-[13.5px] text-muted-foreground">
            Deleted files and folders will appear here for safe recovery.
          </p>
        </div>
      ) : (
        <div className="rounded-2xl border border-border bg-surface divide-y divide-border/80">
          {trashedItems.map((item) => (
            <div
              key={item.id}
              className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 px-5 py-4"
            >
              <div className="flex items-center gap-3 min-w-0">
                <FileIcon category={item.category} size="md" />
                <div className="min-w-0">
                  <p className="truncate text-[14px] font-medium text-foreground">{item.name}</p>
                  <p className="text-[12px] text-muted-foreground">
                    {formatBytes(item.sizeBytes)} · Deleted{' '}
                    {formatRelativeTime(item.deletedAt ?? item.modifiedAt)}
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-2 shrink-0">
                <Button variant="outline" size="sm" onClick={() => restoreFromTrash(item.id)}>
                  <RotateCcw className="h-3.5 w-3.5" />
                  Restore
                </Button>
                <Button
                  variant="ghost"
                  size="sm"
                  className="text-danger hover:text-danger hover:bg-danger-soft"
                  onClick={() => setDeleteTarget(item)}
                >
                  Delete permanently
                </Button>
              </div>
            </div>
          ))}
        </div>
      )}

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        onOpenChange={(o) => !o && setDeleteTarget(null)}
        title="Permanently delete item?"
        description={`This removes “${deleteTarget?.name ?? ''}” from this demo workspace immediately and cannot be undone.`}
        confirmLabel="Delete permanently"
        variant="destructive"
        onConfirm={() => {
          if (deleteTarget) permanentlyDelete(deleteTarget.id)
        }}
      />

      <ConfirmDialog
        open={emptyOpen}
        onOpenChange={setEmptyOpen}
        title="Empty Trash permanently?"
        description={`All ${trashedItems.length} item${trashedItems.length === 1 ? '' : 's'} (${formatBytes(totalTrashBytes)}) will be permanently removed from this local session.`}
        confirmLabel="Empty Trash"
        variant="destructive"
        onConfirm={emptyTrash}
      />
    </div>
  )
}
