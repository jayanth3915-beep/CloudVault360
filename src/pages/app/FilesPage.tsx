import { useEffect, useMemo, useRef, useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { toast } from 'sonner'
import { AnimatePresence, motion } from 'framer-motion'
import {
  ArrowUpDown,
  ChevronRight,
  Download,
  Eye,
  FolderPlus,
  Grid3x3,
  History,
  List,
  Maximize2,
  MoreHorizontal,
  Pencil,
  RotateCcw,
  Search,
  Star,
  Trash2,
  Upload,
  X,
} from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Input, Label } from '@/components/ui/input'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { ConfirmDialog } from '@/components/ui/confirm-dialog'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'
import { FileBackupBadge, AutoBackupStatusBadge } from '@/components/ui/status-badge'
import { FileIcon } from '@/components/files/FileIcon'
import { useVault } from '@/context/VaultContext'
import { awsService } from '@/services/aws.service'
import { fileService } from '@/services/file.service'
import { cn, formatBytes, formatDateTime, formatRelativeTime } from '@/lib/utils'
import { EASE_CALM } from '@/lib/motion'
import type { FileCategory, VaultItem } from '@/types'

type ViewMode = 'list' | 'grid'
type SortKey = 'name' | 'modifiedAt' | 'sizeBytes'
type QuickScope = 'all' | 'folders' | 'documents' | 'media' | 'starred'

const QUICK_SCOPES: Array<{ id: QuickScope; label: string }> = [
  { id: 'all', label: 'All' },
  { id: 'folders', label: 'Folders' },
  { id: 'documents', label: 'Documents' },
  { id: 'media', label: 'Media' },
  { id: 'starred', label: 'Starred' },
]

const CATEGORY_STRIP: Record<FileCategory, string> = {
  folder: 'bg-[#CEDCF4]/80',
  pdf: 'bg-[#FCE8EC]',
  document: 'bg-[#E5EBF9]/85',
  spreadsheet: 'bg-[#E2F3EE]',
  image: 'bg-[#B9CCEF]/60',
  archive: 'bg-[#DCE6F7]',
  code: 'bg-[#CEDCF4]/65',
  audio: 'bg-[#E5EBF9]/90',
}

export function FilesPage() {
  const { state, createFolder, uploadFiles, renameItem, toggleStar, downloadItem, moveToTrash } = useVault()
  const [searchParams, setSearchParams] = useSearchParams()
  const [livePreviewText, setLivePreviewText] = useState<string | null>(null)
  const [previewLoading, setPreviewLoading] = useState(false)

  const [currentFolderId, setCurrentFolderId] = useState<string | null>(null)
  const [viewMode, setViewMode] = useState<ViewMode>('list')
  const [query, setQuery] = useState(searchParams.get('q') ?? '')
  const [quickScope, setQuickScope] = useState<QuickScope>('all')
  const [sortBy, setSortBy] = useState<SortKey>('name')
  const [sortDir, setSortDir] = useState<'asc' | 'desc'>('asc')
  const [isDragging, setIsDragging] = useState(false)

  // Selected item drives quiet side inspector; previewTarget drives full modal
  const [selectedId, setSelectedId] = useState<string | null>(null)
  const [newFolderOpen, setNewFolderOpen] = useState(false)
  const [folderName, setFolderName] = useState('')
  const [renameTarget, setRenameTarget] = useState<VaultItem | null>(null)
  const [renameValue, setRenameValue] = useState('')
  const [deleteTarget, setDeleteTarget] = useState<VaultItem | null>(null)
  const [previewTarget, setPreviewTarget] = useState<VaultItem | null>(null)
  const [uploadOpen, setUploadOpen] = useState(false)

  const fileInputRef = useRef<HTMLInputElement | null>(null)

  const selectedItem = useMemo(
    () => state.items.find((i) => i.id === selectedId && !i.isDeleted) ?? null,
    [state.items, selectedId],
  )

  const breadcrumbs = useMemo(
    () => fileService.getBreadcrumbPath(state.items, currentFolderId),
    [state.items, currentFolderId],
  )

  const filteredItems = useMemo(() => {
    const q = query.trim().toLowerCase()
    const isScopedAcrossVault = Boolean(q) || quickScope === 'starred' || quickScope === 'media' || quickScope === 'documents'

    const base = state.items.filter((item) => {
      if (item.isDeleted) return false
      if (!isScopedAcrossVault && item.parentId !== currentFolderId) return false
      if (
        q &&
        !item.name.toLowerCase().includes(q) &&
        !(item.description ?? '').toLowerCase().includes(q)
      ) {
        return false
      }
      if (quickScope === 'folders' && item.category !== 'folder') return false
      if (quickScope === 'starred' && !item.isStarred) return false
      if (quickScope === 'media' && item.category !== 'image' && item.category !== 'audio') {
        return false
      }
      if (
        quickScope === 'documents' &&
        item.category !== 'document' &&
        item.category !== 'pdf' &&
        item.category !== 'spreadsheet'
      ) {
        return false
      }
      return true
    })

    return [...base].sort((a, b) => {
      if (sortBy === 'name' && (a.category === 'folder') !== (b.category === 'folder')) {
        return a.category === 'folder' ? -1 : 1
      }
      let cmp = 0
      if (sortBy === 'name') cmp = a.name.localeCompare(b.name)
      if (sortBy === 'sizeBytes') cmp = a.sizeBytes - b.sizeBytes
      if (sortBy === 'modifiedAt') {
        cmp = new Date(a.modifiedAt).getTime() - new Date(b.modifiedAt).getTime()
      }
      return sortDir === 'asc' ? cmp : -cmp
    })
  }, [state.items, currentFolderId, query, quickScope, sortBy, sortDir])

  const handleSearchChange = (val: string) => {
    setQuery(val)
    if (val.trim()) {
      setSearchParams({ q: val })
    } else {
      setSearchParams({})
    }
  }

  const toggleSort = (key: SortKey) => {
    if (sortBy === key) {
      setSortDir((d) => (d === 'asc' ? 'desc' : 'asc'))
    } else {
      setSortBy(key)
      setSortDir(key === 'name' ? 'asc' : 'desc')
    }
  }

  useEffect(() => {
    const target = previewTarget ?? selectedItem
    if (!target || target.category === 'folder') {
      setLivePreviewText(null)
      return
    }
    let cancelled = false
    setPreviewLoading(true)
    fileService
      .previewFile(target.id)
      .then((res) => {
        if (!cancelled) setLivePreviewText(res.previewable ? res.text ?? '' : null)
      })
      .catch(() => {
        if (!cancelled) setLivePreviewText(null)
      })
      .finally(() => {
        if (!cancelled) setPreviewLoading(false)
      })
    return () => {
      cancelled = true
    }
  }, [previewTarget, selectedItem])

  const handleCreateFolder = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!folderName.trim()) return
    try {
      await createFolder(folderName, currentFolderId)
      setFolderName('')
      setNewFolderOpen(false)
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Unable to create folder')
    }
  }

  const handleRenameSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!renameTarget || !renameValue.trim()) return
    try {
      await renameItem(renameTarget.id, renameValue)
      setRenameTarget(null)
      setRenameValue('')
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Rename failed')
    }
  }

  const handleFilesSelected = async (list: FileList | null) => {
    if (!list || list.length === 0) return
    try {
      await uploadFiles(Array.from(list), currentFolderId)
      setUploadOpen(false)
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Upload failed')
    }
  }

  const handleDrop = async (e: React.DragEvent) => {
    e.preventDefault()
    setIsDragging(false)
    if (e.dataTransfer.files && e.dataTransfer.files.length > 0) {
      try {
        await uploadFiles(Array.from(e.dataTransfer.files), currentFolderId)
      } catch (err) {
        toast.error(err instanceof Error ? err.message : 'Upload failed')
      }
    }
  }

  const handlePrimaryItemClick = (item: VaultItem) => {
    if (item.category === 'folder') {
      setCurrentFolderId(item.id)
      setQuickScope('all')
      setSelectedId(null)
      handleSearchChange('')
    } else {
      setSelectedId(item.id)
    }
  }

  return (
    <div
      className="space-y-7"
      onDragOver={(e) => {
        e.preventDefault()
        setIsDragging(true)
      }}
      onDragLeave={(e) => {
        if (e.currentTarget === e.target) setIsDragging(false)
      }}
      onDrop={handleDrop}
    >
      <input
        ref={fileInputRef}
        type="file"
        multiple
        className="hidden"
        onChange={(e) => {
          handleFilesSelected(e.target.files)
          e.target.value = ''
        }}
      />

      {/* Atmospheric Icy-Blue Frosted Glass Header + Floating Liquid Glass Toolbar */}
      <div className="relative overflow-hidden rounded-3xl border border-white/80 shadow-[var(--shadow-soft)]">
        <img
          src="/images/files-ice-surface.jpg"
          alt="Minimalist frosted icy-blue architectural glass bevel catching soft daylight"
          className="absolute inset-0 h-full w-full object-cover object-center"
        />
        <div
          aria-hidden="true"
          className="absolute inset-0 bg-gradient-to-r from-[#E5EBF9]/90 via-[#E5EBF9]/72 to-[#CEDCF4]/42 dark:from-[#060C2E]/90 dark:via-[#060C2E]/80 dark:to-[#060C2E]/62"
        />

        <div className="relative z-10 p-5 sm:p-7 space-y-6">
          <div className="flex flex-col sm:flex-row sm:items-end sm:justify-between gap-4">
            <div>
              <p className="font-mono text-[11px] uppercase tracking-[0.09em] text-muted-foreground">
                Archive Directory · {filteredItems.length} item{filteredItems.length === 1 ? '' : 's'}
              </p>
              <h1 className="mt-1.5 font-display text-[28px] sm:text-[34px] font-semibold tracking-[-0.03em] leading-tight text-foreground">
                My Files
              </h1>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <Button variant="outline" size="sm" onClick={() => setNewFolderOpen(true)}>
                <FolderPlus className="h-3.5 w-3.5" />
                New folder
              </Button>
              <Button size="sm" onClick={() => setUploadOpen(true)}>
                <Upload className="h-3.5 w-3.5" />
                Upload files
              </Button>
            </div>
          </div>

          {/* Translucent Floating Liquid Glass Toolbar */}
          <div className="glass-toolbar flex flex-col md:flex-row md:items-center md:justify-between gap-3 rounded-2xl px-3.5 py-2.5">
            <div className="flex items-center gap-1 overflow-x-auto pb-1 md:pb-0">
              {QUICK_SCOPES.map((scope) => {
                const active = quickScope === scope.id
                return (
                  <button
                    key={scope.id}
                    type="button"
                    onClick={() => setQuickScope(scope.id)}
                    className={cn(
                      'relative rounded-full px-3.5 py-1.5 text-[13px] font-medium whitespace-nowrap transition-colors',
                      active ? 'text-white' : 'text-foreground/75 hover:text-foreground',
                    )}
                  >
                    {active && (
                      <motion.span
                        layoutId="filesScopeGlassPill"
                        transition={{ duration: 0.2, ease: EASE_CALM }}
                        className="btn-liquid-primary absolute inset-0"
                      />
                    )}
                    <span className="relative z-10">{scope.label}</span>
                  </button>
                )
              })}
            </div>

            <div className="flex items-center gap-2">
              <div className="relative flex-1 md:w-56">
                <Search className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-muted-foreground" />
                <Input
                  value={query}
                  onChange={(e) => handleSearchChange(e.target.value)}
                  placeholder="Filter files..."
                  aria-label="Filter files"
                  className="h-8.5 pl-8.5 text-[13px] bg-surface/85"
                />
              </div>

              <Button
                variant="outline"
                size="sm"
                className="h-8.5 px-2.5 bg-surface/85"
                onClick={() =>
                  toggleSort(
                    sortBy === 'name' ? 'modifiedAt' : sortBy === 'modifiedAt' ? 'sizeBytes' : 'name',
                  )
                }
              >
                <ArrowUpDown className="h-3.5 w-3.5" />
                <span className="hidden sm:inline text-[12.5px]">
                  {sortBy === 'name' ? 'Name' : sortBy === 'modifiedAt' ? 'Date' : 'Size'}
                </span>
              </Button>

              <div className="inline-flex items-center rounded-lg border border-border/80 bg-surface/80 p-0.5">
                <button
                  type="button"
                  onClick={() => setViewMode('list')}
                  aria-label="List view"
                  className={cn(
                    'rounded-md p-1.5 transition-colors',
                    viewMode === 'list'
                      ? 'bg-surface-muted text-foreground'
                      : 'text-muted-foreground hover:text-foreground',
                  )}
                >
                  <List className="h-3.5 w-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => setViewMode('grid')}
                  aria-label="Grid view"
                  className={cn(
                    'rounded-md p-1.5 transition-colors',
                    viewMode === 'grid'
                      ? 'bg-surface-muted text-foreground'
                      : 'text-muted-foreground hover:text-foreground',
                  )}
                >
                  <Grid3x3 className="h-3.5 w-3.5" />
                </button>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Drag & drop overlay cue */}
      {isDragging && (
        <div className="rounded-xl border-2 border-dashed border-primary bg-sage/35 p-8 text-center">
          <Upload className="mx-auto h-5 w-5 text-primary" />
          <p className="mt-2 font-medium text-foreground">Drop files to add to local vault</p>
          <p className="text-[12.5px] text-muted-foreground">
            Metadata is recorded locally and queued for the next simulated backup.
          </p>
        </div>
      )}

      {/* Minimal path breadcrumb */}
      <nav aria-label="Folder path" className="flex flex-wrap items-center gap-1 text-[13px] px-1">
        <button
          type="button"
          onClick={() => {
            setCurrentFolderId(null)
            setQuickScope('all')
          }}
          className={cn(
            'transition-colors',
            currentFolderId === null && quickScope === 'all'
              ? 'font-medium text-foreground'
              : 'text-muted-foreground hover:text-foreground',
          )}
        >
          All Files
        </button>
        {breadcrumbs.map((crumb) => (
          <span key={crumb.id} className="inline-flex items-center gap-1">
            <ChevronRight className="h-3.5 w-3.5 text-muted-foreground/60" />
            <button
              type="button"
              onClick={() => setCurrentFolderId(crumb.id)}
              className={cn(
                'transition-colors',
                crumb.id === currentFolderId
                  ? 'font-medium text-foreground'
                  : 'text-muted-foreground hover:text-foreground',
              )}
            >
              {crumb.name}
            </button>
          </span>
        ))}
        {query.trim() && (
          <span className="ml-2 text-[12px] text-muted-foreground">
            — Searching vault for “{query.trim()}”
          </span>
        )}
      </nav>

      {/* Main Split: File Register + Optional Quiet Side Inspector */}
      <div className={cn('grid grid-cols-1 gap-8 items-start', selectedItem && 'xl:grid-cols-12')}>
        <div className={cn(selectedItem ? 'xl:col-span-8' : 'w-full')}>
          {filteredItems.length === 0 ? (
            <div className="rounded-xl border border-dashed border-border bg-surface/60 p-14 text-center">
              <p className="font-display text-lg font-semibold text-foreground">No items found</p>
              <p className="mt-1.5 text-[13.5px] text-muted-foreground">
                {query || quickScope !== 'all'
                  ? 'Try clearing your search or switching back to All files.'
                  : 'This folder is empty. Create a subfolder or upload a file to get started.'}
              </p>
              <div className="mt-5 flex justify-center gap-2">
                {(query || quickScope !== 'all') && (
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => {
                      handleSearchChange('')
                      setQuickScope('all')
                    }}
                  >
                    Clear filters
                  </Button>
                )}
                <Button size="sm" onClick={() => setUploadOpen(true)}>
                  <Upload className="h-3.5 w-3.5" />
                  Upload files
                </Button>
              </div>
            </div>
          ) : viewMode === 'list' ? (
            /* Clean Editorial Ledger Table — resting on open surface */
            <div className="overflow-x-auto border-t border-border">
              <table className="w-full min-w-[860px] text-left text-[13.5px]">
                <thead>
                  <tr className="border-b border-border text-[11.5px] font-medium uppercase tracking-[0.05em] text-muted-foreground">
                    <th className="py-3 pr-4">
                      <button
                        type="button"
                        onClick={() => toggleSort('name')}
                        className="inline-flex items-center gap-1 hover:text-foreground"
                      >
                        Filename
                        <ArrowUpDown className="h-3 w-3" />
                      </button>
                    </th>
                    <th className="py-3 px-3">Primary Storage</th>
                    <th className="py-3 px-3">S3 Status</th>
                    <th className="py-3 px-3">Google Drive</th>
                    <th className="py-3 px-3">Last Backup</th>
                    <th className="py-3 px-3">
                      <button
                        type="button"
                        onClick={() => toggleSort('sizeBytes')}
                        className="inline-flex items-center gap-1 hover:text-foreground"
                      >
                        Size
                        <ArrowUpDown className="h-3 w-3" />
                      </button>
                    </th>
                    <th className="py-3 pl-3 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border/80">
                  {filteredItems.map((item) => {
                    const isSelected = item.id === selectedId
                    const isS3 = item.storageProvider === 's3'
                    return (
                      <tr
                        key={item.id}
                        className={cn(
                          'group transition-colors',
                          isSelected
                            ? 'bg-[#CEDCF4]/60 dark:bg-[#1A53DD]/20'
                            : 'hover:bg-[#E5EBF9]/70 dark:hover:bg-surface-muted/60',
                        )}
                      >
                        <td className="py-3.5 pr-4">
                          <div className="flex items-center gap-3 min-w-0">
                            <FileIcon category={item.category} size="sm" />
                            <button
                              type="button"
                              onClick={() => handlePrimaryItemClick(item)}
                              onDoubleClick={() => {
                                if (item.category !== 'folder') setPreviewTarget(item)
                              }}
                              className="text-left min-w-0"
                            >
                              <p className="font-medium text-foreground group-hover:text-primary transition-colors truncate max-w-[240px]">
                                {item.name}
                              </p>
                              <p className="font-mono text-[11px] text-muted-foreground tabular-nums">
                                Uploaded {formatRelativeTime(item.createdAt)}
                              </p>
                            </button>
                            {item.isStarred && (
                              <Star className="h-3.5 w-3.5 fill-warning text-warning shrink-0" />
                            )}
                          </div>
                        </td>
                        <td className="py-3.5 px-3 text-muted-foreground whitespace-nowrap">
                          {item.category === 'folder' ? (
                            '—'
                          ) : (
                            <span className="text-foreground/90 font-medium">
                              {isS3 ? 'Amazon S3' : 'Local'}
                            </span>
                          )}
                        </td>
                        <td className="py-3.5 px-3">
                          {item.category === 'folder' ? (
                            <span className="text-muted-foreground">—</span>
                          ) : isS3 ? (
                            <AutoBackupStatusBadge status={item.s3BackupStatus ?? 'completed'} />
                          ) : (
                            <span className="text-[12px] text-muted-foreground">Pending</span>
                          )}
                        </td>
                        <td className="py-3.5 px-3">
                          {item.category === 'folder' ? (
                            <span className="text-muted-foreground">—</span>
                          ) : item.autoBackup ? (
                            <div className="space-y-1">
                              <FileBackupBadge autoBackupStatus={item.autoBackup.status} />
                              {item.autoBackup.status === 'failed' &&
                                item.autoBackup.errorMessage && (
                                  <p
                                    className="max-w-[160px] truncate text-[11px] text-danger"
                                    title={item.autoBackup.errorMessage}
                                  >
                                    {item.autoBackup.errorMessage}
                                  </p>
                                )}
                            </div>
                          ) : (
                            <span className="text-[12px] text-muted-foreground">Not enabled</span>
                          )}
                        </td>
                        <td className="py-3.5 px-3 text-muted-foreground whitespace-nowrap">
                          {item.category === 'folder'
                            ? '—'
                            : isS3 && item.s3BackupAt
                              ? formatRelativeTime(item.s3BackupAt)
                              : item.autoBackup?.status === 'completed' &&
                                  item.autoBackup.lastBackupAt
                                ? formatRelativeTime(item.autoBackup.lastBackupAt)
                                : 'Not backed up'}
                        </td>
                        <td className="py-3.5 px-3 text-muted-foreground tabular-nums whitespace-nowrap">
                          {item.category === 'folder' && item.sizeBytes === 0
                            ? '—'
                            : formatBytes(item.sizeBytes)}
                        </td>
                        <td className="py-3.5 pl-3 text-right">
                          <DropdownMenu>
                            <DropdownMenuTrigger asChild>
                              <Button
                                variant="ghost"
                                size="icon-sm"
                                aria-label={`Actions for ${item.name}`}
                              >
                                <MoreHorizontal className="h-4 w-4" />
                              </Button>
                            </DropdownMenuTrigger>
                            <DropdownMenuContent align="end">
                              <DropdownMenuItem
                                onSelect={() =>
                                  item.category === 'folder'
                                    ? handlePrimaryItemClick(item)
                                    : setPreviewTarget(item)
                                }
                              >
                                <Eye className="h-4 w-4 text-muted-foreground" />
                                {item.category === 'folder' ? 'Open folder' : 'Full preview'}
                              </DropdownMenuItem>
                              <DropdownMenuItem
                                onSelect={() =>
                                  void downloadItem(item.id, item.name).catch((err) =>
                                    toast.error(err instanceof Error ? err.message : 'Download failed'),
                                  )
                                }
                              >
                                <Download className="h-4 w-4 text-muted-foreground" />
                                Download
                              </DropdownMenuItem>
                              {item.storageProvider === 's3' && (
                                <DropdownMenuItem
                                  onSelect={() =>
                                    void awsService
                                      .restoreS3Version(item.id)
                                      .then(() => toast.success(`Restored latest S3 version of “${item.name}”`))
                                      .catch((err) =>
                                        toast.error(err instanceof Error ? err.message : 'Restore failed'),
                                      )
                                  }
                                >
                                  <RotateCcw className="h-4 w-4 text-muted-foreground" />
                                  Restore from S3
                                </DropdownMenuItem>
                              )}
                              <DropdownMenuItem
                                onSelect={() => {
                                  setRenameTarget(item)
                                  setRenameValue(item.name)
                                }}
                              >
                                <Pencil className="h-4 w-4 text-muted-foreground" />
                                Rename
                              </DropdownMenuItem>
                              <DropdownMenuItem onSelect={() => toggleStar(item.id)}>
                                <Star className="h-4 w-4 text-muted-foreground" />
                                {item.isStarred ? 'Remove star' : 'Star item'}
                              </DropdownMenuItem>
                              <DropdownMenuSeparator />
                              <DropdownMenuItem
                                onSelect={() => setDeleteTarget(item)}
                                className="text-danger focus:text-danger"
                              >
                                <Trash2 className="h-4 w-4" />
                                Move to Trash
                              </DropdownMenuItem>
                            </DropdownMenuContent>
                          </DropdownMenu>
                        </td>
                      </tr>
                    )
                  })}
                </tbody>
              </table>
            </div>
          ) : (
            /* Archival Index Grid View */
            <div
              className={cn(
                'grid grid-cols-1 sm:grid-cols-2 gap-4',
                selectedItem ? 'lg:grid-cols-2' : 'lg:grid-cols-3 xl:grid-cols-4',
              )}
            >
              {filteredItems.map((item) => {
                const isSelected = item.id === selectedId
                return (
                  <div
                    key={item.id}
                    className={cn(
                      'group flex flex-col overflow-hidden rounded-2xl border bg-surface transition-all duration-150',
                      isSelected
                        ? 'border-[#1A53DD]/50 ring-1 ring-[#B9CCEF] shadow-[var(--shadow-soft)]'
                        : 'border-border hover:border-border-strong',
                    )}
                  >
                    {/* Subtle tonal archival header band */}
                    <div
                      className={cn(
                        'flex items-center justify-between px-4 py-3 border-b border-border/70',
                        CATEGORY_STRIP[item.category],
                      )}
                    >
                      <button type="button" onClick={() => handlePrimaryItemClick(item)}>
                        <FileIcon category={item.category} size="sm" className="bg-surface/85" />
                      </button>
                      <div className="flex items-center gap-1">
                        {item.isStarred && (
                          <Star className="h-3.5 w-3.5 fill-warning text-warning" />
                        )}
                        <DropdownMenu>
                          <DropdownMenuTrigger asChild>
                            <Button
                              variant="ghost"
                              size="icon-sm"
                              aria-label={`Actions for ${item.name}`}
                              className="h-7 w-7"
                            >
                              <MoreHorizontal className="h-3.5 w-3.5" />
                            </Button>
                          </DropdownMenuTrigger>
                          <DropdownMenuContent align="end">
                            <DropdownMenuItem
                              onSelect={() =>
                                item.category === 'folder'
                                  ? handlePrimaryItemClick(item)
                                  : setPreviewTarget(item)
                              }
                            >
                              <Eye className="h-4 w-4 text-muted-foreground" />
                              {item.category === 'folder' ? 'Open folder' : 'Full preview'}
                            </DropdownMenuItem>
                            <DropdownMenuItem
                              onSelect={() => {
                                setRenameTarget(item)
                                setRenameValue(item.name)
                              }}
                            >
                              <Pencil className="h-4 w-4 text-muted-foreground" />
                              Rename
                            </DropdownMenuItem>
                            <DropdownMenuItem onSelect={() => toggleStar(item.id)}>
                              <Star className="h-4 w-4 text-muted-foreground" />
                              {item.isStarred ? 'Remove star' : 'Star item'}
                            </DropdownMenuItem>
                            <DropdownMenuSeparator />
                            <DropdownMenuItem
                              onSelect={() => setDeleteTarget(item)}
                              className="text-danger focus:text-danger"
                            >
                              <Trash2 className="h-4 w-4" />
                              Move to Trash
                            </DropdownMenuItem>
                          </DropdownMenuContent>
                        </DropdownMenu>
                      </div>
                    </div>

                    <button
                      type="button"
                      onClick={() => handlePrimaryItemClick(item)}
                      className="flex flex-1 flex-col justify-between p-4 text-left"
                    >
                      <div>
                        <p className="font-medium text-[14px] text-foreground truncate group-hover:text-primary transition-colors">
                          {item.name}
                        </p>
                        <p className="mt-1 text-[12px] text-muted-foreground tabular-nums">
                          {item.category === 'folder' && item.sizeBytes === 0
                            ? 'Folder'
                            : formatBytes(item.sizeBytes)}{' '}
                          · {formatRelativeTime(item.modifiedAt)}
                        </p>
                      </div>

                      <div className="mt-4 pt-3 border-t border-border/70 flex items-center justify-between">
                        <FileBackupBadge
                          status={item.backupStatus}
                          autoBackupStatus={item.autoBackup?.status}
                        />
                        {item.versions.length > 0 && (
                          <span className="font-mono text-[11px] text-muted-foreground">
                            v{item.versions.length}
                          </span>
                        )}
                      </div>
                    </button>
                  </div>
                )
              })}
            </div>
          )}
        </div>

        {/* Liquid Glass Quick-Look Side Inspector Panel */}
        <AnimatePresence>
          {selectedItem && (
            <motion.aside
              key={selectedItem.id}
              initial={{ opacity: 0, x: 10 }}
              animate={{ opacity: 1, x: 0 }}
              exit={{ opacity: 0, x: 8 }}
              transition={{ duration: 0.22, ease: EASE_CALM }}
              className="glass-panel xl:col-span-4 rounded-3xl p-5 sticky top-24 space-y-5"
            >
              <div className="flex items-start justify-between gap-3">
                <div className="flex items-start gap-3 min-w-0">
                  <FileIcon category={selectedItem.category} size="md" />
                  <div className="min-w-0">
                    <h2 className="font-display text-[15.5px] font-semibold text-foreground break-words leading-snug">
                      {selectedItem.name}
                    </h2>
                    <p className="mt-0.5 text-[12px] text-muted-foreground tabular-nums">
                      {formatBytes(selectedItem.sizeBytes)} · {selectedItem.owner}
                    </p>
                  </div>
                </div>
                <Button
                  variant="ghost"
                  size="icon-sm"
                  aria-label="Close inspector"
                  onClick={() => setSelectedId(null)}
                >
                  <X className="h-4 w-4" />
                </Button>
              </div>

              <div className="flex items-center justify-between border-y border-border py-3 text-[12px]">
                <FileBackupBadge
                  status={selectedItem.backupStatus}
                  autoBackupStatus={selectedItem.autoBackup?.status}
                />
                <span className="font-mono text-muted-foreground">
                  {selectedItem.checksum.slice(0, 10)}
                </span>
              </div>

              <div className="rounded-2xl border border-white/75 bg-white/55 px-3.5 py-3 text-[12px] space-y-1.5">
                <p className="font-mono text-[10px] uppercase tracking-[0.08em] text-muted-foreground">
                  Cloud Storage & Backup Details
                </p>
                <div className="flex items-center justify-between gap-2">
                  <span className="text-muted-foreground">Primary storage</span>
                  <span className="font-medium text-foreground">
                    {selectedItem.storageProvider === 's3' ? 'Amazon S3' : 'Local Adapter'}
                  </span>
                </div>
                {selectedItem.storageProvider === 's3' && (
                  <>
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-muted-foreground">S3 bucket</span>
                      <span className="font-mono text-[11px] text-foreground truncate max-w-[160px]">
                        {selectedItem.s3Bucket}
                      </span>
                    </div>
                    {selectedItem.s3VersionId && (
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-muted-foreground">S3 version</span>
                        <span className="font-mono text-[11px] text-foreground truncate max-w-[150px]">
                          {selectedItem.s3VersionId}
                        </span>
                      </div>
                    )}
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-muted-foreground">DynamoDB sync</span>
                      <span className={selectedItem.dynamoSynced ? 'text-success font-medium' : 'text-warning font-medium'}>
                        {selectedItem.dynamoSynced ? 'Synced' : 'Pending retry'}
                      </span>
                    </div>
                  </>
                )}
                <div className="flex items-center justify-between gap-2 border-t border-border/60 pt-1.5">
                  <span className="text-muted-foreground">Google Drive backup</span>
                  <span className="font-medium text-foreground">
                    {selectedItem.autoBackup?.status ?? 'Not backed up'}
                  </span>
                </div>
                <div className="flex items-center justify-between gap-2">
                  <span className="text-muted-foreground">Destination</span>
                  <span className="font-medium text-foreground">
                    {selectedItem.autoBackup?.backupLocation ?? 'CloudVault 360 Backups'}
                  </span>
                </div>
                <div className="flex items-center justify-between gap-2">
                  <span className="text-muted-foreground">Last backup</span>
                  <span className="text-foreground">
                    {selectedItem.storageProvider === 's3' && selectedItem.s3BackupAt
                      ? formatDateTime(selectedItem.s3BackupAt)
                      : selectedItem.autoBackup?.status === 'completed' &&
                          selectedItem.autoBackup.lastBackupAt
                        ? formatDateTime(selectedItem.autoBackup.lastBackupAt)
                        : 'Not backed up yet'}
                  </span>
                </div>
                {selectedItem.autoBackup?.cloudFileId && (
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-muted-foreground">Drive File ID</span>
                    <span className="font-mono text-[11px] text-foreground truncate max-w-[150px]">
                      {selectedItem.autoBackup.cloudFileId}
                    </span>
                  </div>
                )}
              </div>

              {selectedItem.autoBackup?.errorMessage && (
                <div className="rounded-xl border border-danger/25 bg-danger-soft px-3 py-2 text-[12px] text-danger">
                  {selectedItem.autoBackup.errorMessage}
                </div>
              )}

              {selectedItem.description && (
                <p className="text-[13px] leading-relaxed text-muted-foreground">
                  {selectedItem.description}
                </p>
              )}

              {selectedItem.previewText || livePreviewText ? (
                <div className="border-l-2 border-[#1A53DD] pl-3.5 py-1.5 bg-[#E5EBF9]/60 dark:bg-surface-subtle rounded-r-xl">
                  <p className="text-[12.5px] leading-relaxed text-foreground/85 line-clamp-5 whitespace-pre-wrap">
                    {livePreviewText ?? selectedItem.previewText}
                  </p>
                </div>
              ) : previewLoading ? (
                <p className="text-[12px] text-muted-foreground">Loading file preview...</p>
              ) : null}

              <div className="space-y-2">
                <div className="flex items-center justify-between text-[12px]">
                  <span className="font-medium text-foreground inline-flex items-center gap-1.5">
                    <History className="h-3.5 w-3.5 text-[#1A53DD]" />
                    Versions ({selectedItem.versions.length})
                  </span>
                  <Link
                    to="/app/recovery"
                    className="text-[#1A53DD] font-medium hover:underline inline-flex items-center gap-1"
                  >
                    <RotateCcw className="h-3 w-3" />
                    Recover
                  </Link>
                </div>
                {selectedItem.versions.length === 0 ? (
                  <p className="text-[12px] text-muted-foreground">No snapshots recorded yet.</p>
                ) : (
                  <div className="divide-y divide-border/80 border-y border-border/80">
                    {selectedItem.versions.slice(0, 3).map((ver) => (
                      <div key={ver.id} className="py-2.5 flex items-baseline justify-between gap-2 text-[12px]">
                        <span className="font-mono font-medium text-foreground">
                          v{ver.versionNumber}
                        </span>
                        <span className="truncate text-muted-foreground flex-1">{ver.note}</span>
                        <span className="text-[11px] text-muted-foreground shrink-0 tabular-nums">
                          {formatRelativeTime(ver.createdAt)}
                        </span>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              <div className="flex items-center gap-2 pt-1">
                {selectedItem.category !== 'folder' && (
                  <Button
                    size="sm"
                    onClick={() =>
                      void downloadItem(selectedItem.id, selectedItem.name).catch((err) =>
                        toast.error(err instanceof Error ? err.message : 'Download failed'),
                      )
                    }
                  >
                    <Download className="h-3.5 w-3.5" />
                    Download
                  </Button>
                )}
                <Button
                  size="sm"
                  variant="outline"
                  className="flex-1"
                  onClick={() => setPreviewTarget(selectedItem)}
                >
                  <Maximize2 className="h-3.5 w-3.5" />
                  Preview
                </Button>
                <Button
                  size="sm"
                  variant="ghost"
                  className="text-danger hover:bg-danger-soft hover:text-danger"
                  onClick={() => setDeleteTarget(selectedItem)}
                  aria-label="Move to Trash"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </Button>
              </div>
            </motion.aside>
          )}
        </AnimatePresence>
      </div>

      {/* New Folder Dialog */}
      <Dialog open={newFolderOpen} onOpenChange={setNewFolderOpen}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>Create new folder</DialogTitle>
            <DialogDescription>
              Organize files inside the current directory. New folders are queued for backup.
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={handleCreateFolder} className="space-y-4">
            <div className="space-y-1.5">
              <Label htmlFor="folder-name">Folder name</Label>
              <Input
                id="folder-name"
                autoFocus
                placeholder="e.g. Quarterly Reports"
                value={folderName}
                onChange={(e) => setFolderName(e.target.value)}
              />
            </div>
            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setNewFolderOpen(false)}>
                Cancel
              </Button>
              <Button type="submit" disabled={!folderName.trim()}>
                Create folder
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* Upload Dialog */}
      <Dialog open={uploadOpen} onOpenChange={setUploadOpen}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>Upload files to vault</DialogTitle>
            <DialogDescription>
              Files are saved securely on the backend and automatically queued for background
              backup to your connected Google Drive folder (“CloudVault 360 Backups”).
            </DialogDescription>
          </DialogHeader>
          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            className="flex flex-col items-center justify-center rounded-xl border-2 border-dashed border-border bg-surface-subtle px-6 py-10 text-center transition-colors hover:border-primary hover:bg-sage/25"
          >
            <Upload className="h-5 w-5 text-primary" />
            <p className="mt-3 text-[14px] font-medium text-foreground">
              Click to browse your device
            </p>
            <p className="mt-1 text-[12px] text-muted-foreground">
              You can also drag and drop files anywhere onto the My Files page.
            </p>
          </button>
          <DialogFooter>
            <Button variant="outline" onClick={() => setUploadOpen(false)}>
              Close
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Rename Dialog */}
      <Dialog open={Boolean(renameTarget)} onOpenChange={(o) => !o && setRenameTarget(null)}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>Rename item</DialogTitle>
            <DialogDescription>Update the display name for this vault item.</DialogDescription>
          </DialogHeader>
          <form onSubmit={handleRenameSubmit} className="space-y-4">
            <div className="space-y-1.5">
              <Label htmlFor="rename-input">New name</Label>
              <Input
                id="rename-input"
                autoFocus
                value={renameValue}
                onChange={(e) => setRenameValue(e.target.value)}
              />
            </div>
            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setRenameTarget(null)}>
                Cancel
              </Button>
              <Button type="submit" disabled={!renameValue.trim()}>
                Save name
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* Full File Details & Preview Dialog */}
      <Dialog open={Boolean(previewTarget)} onOpenChange={(o) => !o && setPreviewTarget(null)}>
        <DialogContent className="max-w-xl">
          {previewTarget && (
            <>
              <DialogHeader>
                <div className="flex items-center gap-3">
                  <FileIcon category={previewTarget.category} size="lg" />
                  <div className="min-w-0">
                    <DialogTitle className="truncate">{previewTarget.name}</DialogTitle>
                    <DialogDescription>
                      {formatBytes(previewTarget.sizeBytes)} · Modified{' '}
                      {formatDateTime(previewTarget.modifiedAt)}
                    </DialogDescription>
                  </div>
                </div>
              </DialogHeader>

              <div className="space-y-5">
                <div className="flex flex-wrap items-center justify-between gap-2 border-y border-border py-3 text-[12.5px]">
                  <FileBackupBadge
                    status={previewTarget.backupStatus}
                    autoBackupStatus={previewTarget.autoBackup?.status}
                  />
                  <span className="font-mono text-muted-foreground">
                    SHA-256 · {previewTarget.checksum}
                  </span>
                </div>

                <div className="grid grid-cols-2 gap-3 rounded-2xl border border-border/80 bg-surface-subtle p-4 text-[12.5px]">
                  <div>
                    <p className="text-[11px] uppercase tracking-[0.06em] text-muted-foreground">
                      Backup Provider
                    </p>
                    <p className="mt-0.5 font-medium text-foreground">Google Drive</p>
                  </div>
                  <div>
                    <p className="text-[11px] uppercase tracking-[0.06em] text-muted-foreground">
                      Backup Destination
                    </p>
                    <p className="mt-0.5 font-medium text-foreground">
                      {previewTarget.autoBackup?.backupLocation ?? 'CloudVault 360 Backups'}
                    </p>
                  </div>
                  <div>
                    <p className="text-[11px] uppercase tracking-[0.06em] text-muted-foreground">
                      Last Backup
                    </p>
                    <p className="mt-0.5 text-foreground">
                      {previewTarget.autoBackup?.status === 'completed' &&
                      previewTarget.autoBackup.lastBackupAt
                        ? formatDateTime(previewTarget.autoBackup.lastBackupAt)
                        : 'Not backed up yet'}
                    </p>
                  </div>
                  <div>
                    <p className="text-[11px] uppercase tracking-[0.06em] text-muted-foreground">
                      Verified Backup Size
                    </p>
                    <p className="mt-0.5 text-foreground tabular-nums">
                      {previewTarget.autoBackup?.status === 'completed'
                        ? formatBytes(
                            previewTarget.autoBackup.backupSizeBytes ?? previewTarget.sizeBytes,
                          )
                        : '—'}
                    </p>
                  </div>
                  {previewTarget.autoBackup?.cloudFileId && (
                    <div className="col-span-2">
                      <p className="text-[11px] uppercase tracking-[0.06em] text-muted-foreground">
                        Google Drive File ID
                      </p>
                      <p className="mt-0.5 font-mono text-[11.5px] text-foreground break-all">
                        {previewTarget.autoBackup.cloudFileId}
                      </p>
                    </div>
                  )}
                </div>

                {previewTarget.autoBackup?.errorMessage && (
                  <div className="rounded-xl border border-danger/25 bg-danger-soft px-3.5 py-2.5 text-[12.5px] text-danger">
                    {previewTarget.autoBackup.errorMessage}
                  </div>
                )}

                {previewTarget.description && (
                  <p className="text-[13.5px] leading-relaxed text-muted-foreground">
                    {previewTarget.description}
                  </p>
                )}

                {(livePreviewText || previewTarget.previewText) && (
                  <div className="border-l-2 border-[#1A53DD] bg-[#E5EBF9]/60 p-4 rounded-r-xl">
                    <p className="font-mono text-[10.5px] uppercase tracking-[0.08em] text-muted-foreground mb-2">
                      Stored File Preview
                    </p>
                    <pre className="whitespace-pre-wrap font-sans text-[13px] leading-relaxed text-foreground max-h-64 overflow-y-auto">
                      {livePreviewText ?? previewTarget.previewText}
                    </pre>
                  </div>
                )}

                <div>
                  <div className="flex items-center justify-between mb-2.5">
                    <span className="inline-flex items-center gap-1.5 text-[12.5px] font-semibold text-foreground">
                      <History className="h-3.5 w-3.5 text-primary" />
                      Version history ({previewTarget.versions.length})
                    </span>
                    <Link
                      to="/app/recovery"
                      onClick={() => setPreviewTarget(null)}
                      className="inline-flex items-center gap-1 text-[12px] font-medium text-primary hover:underline"
                    >
                      <RotateCcw className="h-3 w-3" />
                      Open Recovery Center
                    </Link>
                  </div>
                  {previewTarget.versions.length === 0 ? (
                    <p className="text-[12.5px] text-muted-foreground">
                      No verified backup versions recorded yet.
                    </p>
                  ) : (
                    <div className="divide-y divide-border/80 border-y border-border">
                      {previewTarget.versions.map((ver) => (
                        <div
                          key={ver.id}
                          className="flex items-center justify-between gap-3 py-2.5 text-[12.5px]"
                        >
                          <div className="min-w-0">
                            <p className="font-medium text-foreground">
                              v{ver.versionNumber}{' '}
                              <span className="font-normal text-muted-foreground">
                                · {ver.note}
                              </span>
                            </p>
                            <p className="text-[11.5px] text-muted-foreground">
                              {formatDateTime(ver.createdAt)} · {formatBytes(ver.sizeBytes)}
                            </p>
                          </div>
                          <span className="font-mono text-[11px] text-muted-foreground shrink-0">
                            {ver.checksum.slice(0, 8)}
                          </span>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </div>

              <DialogFooter>
                <Button variant="outline" onClick={() => setPreviewTarget(null)}>
                  Close
                </Button>
              </DialogFooter>
            </>
          )}
        </DialogContent>
      </Dialog>

      {/* Move to Trash Confirmation */}
      <ConfirmDialog
        open={Boolean(deleteTarget)}
        onOpenChange={(o) => !o && setDeleteTarget(null)}
        title="Move item to Trash?"
        description={`“${deleteTarget?.name ?? ''}” will be moved to Trash. You can restore it anytime before permanently deleting it.`}
        confirmLabel="Move to Trash"
        variant="destructive"
        onConfirm={() => {
          if (deleteTarget) {
            if (selectedId === deleteTarget.id) setSelectedId(null)
            moveToTrash(deleteTarget.id)
          }
        }}
      />
    </div>
  )
}
