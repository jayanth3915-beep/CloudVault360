import {
  FileArchive,
  FileAudio,
  FileCode2,
  FileImage,
  FileSpreadsheet,
  FileText,
  Folder,
} from 'lucide-react'
import { cn } from '@/lib/utils'
import type { FileCategory } from '@/types'

// Cohesive Icy Blue, Powder Blue, Periwinkle & Royal Cobalt iconography
const CATEGORY_STYLE: Record<FileCategory, { bg: string; fg: string }> = {
  folder: { bg: 'bg-[#CEDCF4]/90 border border-[#1A53DD]/20', fg: 'text-[#1A53DD]' },
  pdf: { bg: 'bg-[#FCE8EC] border border-[#B43248]/20', fg: 'text-[#B43248]' },
  document: { bg: 'bg-[#E5EBF9] border border-[#1A53DD]/16', fg: 'text-[#1748D1]' },
  spreadsheet: { bg: 'bg-[#E2F3EE] border border-[#0F6B57]/18', fg: 'text-[#0F6B57]' },
  image: { bg: 'bg-[#B9CCEF]/55 border border-[#1A53DD]/18', fg: 'text-[#060C2E]' },
  archive: { bg: 'bg-[#DCE6F7] border border-[#1A53DD]/15', fg: 'text-[#465379]' },
  code: { bg: 'bg-[#E5EBF9] border border-[#1A53DD]/22', fg: 'text-[#1A53DD]' },
  audio: { bg: 'bg-[#CEDCF4]/80 border border-[#1A53DD]/18', fg: 'text-[#1748D1]' },
}

export function FileIcon({
  category,
  size = 'md',
  className,
}: {
  category: FileCategory
  size?: 'sm' | 'md' | 'lg'
  className?: string
}) {
  const style = CATEGORY_STYLE[category] ?? CATEGORY_STYLE.document
  const box = size === 'sm' ? 'h-7 w-7 rounded-lg' : size === 'lg' ? 'h-11 w-11 rounded-xl' : 'h-9 w-9 rounded-lg'
  const icon = size === 'sm' ? 'h-3.5 w-3.5' : size === 'lg' ? 'h-5 w-5' : 'h-4 w-4'

  const Icon =
    category === 'folder'
      ? Folder
      : category === 'spreadsheet'
        ? FileSpreadsheet
        : category === 'image'
          ? FileImage
          : category === 'archive'
            ? FileArchive
            : category === 'code'
              ? FileCode2
              : category === 'audio'
                ? FileAudio
                : FileText

  return (
    <span className={cn('inline-flex shrink-0 items-center justify-center', box, style.bg, style.fg, className)}>
      <Icon className={icon} strokeWidth={1.7} />
    </span>
  )
}
