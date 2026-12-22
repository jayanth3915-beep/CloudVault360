import type { VaultItem } from '@/types'
import { apiRequest, downloadAuthenticatedFile } from './api'

export interface FilePreviewResponse {
  previewable: boolean
  mimeType: string
  text?: string
  truncated?: boolean
  sizeBytes?: number
}

export const fileService = {
  async listAll(): Promise<VaultItem[]> {
    const res = await apiRequest<{ items: VaultItem[] }>('/files?all=true')
    return res.items
  },

  async createFolder(name: string, parentId: string | null): Promise<VaultItem> {
    const res = await apiRequest<{ item: VaultItem }>('/files/folder', {
      method: 'POST',
      body: JSON.stringify({ name, parentId }),
    })
    return res.item
  },

  async uploadFiles(files: File[], parentId: string | null): Promise<VaultItem[]> {
    const form = new FormData()
    if (parentId) form.append('parentId', parentId)
    for (const file of files) {
      form.append('files', file)
    }
    const res = await apiRequest<{ items: VaultItem[] }>('/files/upload', {
      method: 'POST',
      body: form,
    })
    return res.items
  },

  async updateItem(
    id: string,
    patch: Partial<Pick<VaultItem, 'name' | 'isStarred' | 'description'>>,
  ): Promise<VaultItem> {
    const res = await apiRequest<{ item: VaultItem }>(`/files/${encodeURIComponent(id)}`, {
      method: 'PATCH',
      body: JSON.stringify(patch),
    })
    return res.item
  },

  async previewFile(id: string): Promise<FilePreviewResponse> {
    return apiRequest<FilePreviewResponse>(`/files/${encodeURIComponent(id)}/preview`)
  },

  async downloadFile(id: string, fileName: string): Promise<void> {
    await downloadAuthenticatedFile(`/files/${encodeURIComponent(id)}/download`, fileName)
  },

  async moveToTrash(id: string): Promise<void> {
    await apiRequest(`/files/${encodeURIComponent(id)}`, { method: 'DELETE' })
  },

  async restoreFromTrash(id: string): Promise<VaultItem> {
    const res = await apiRequest<{ item: VaultItem }>(`/files/${encodeURIComponent(id)}/restore`, {
      method: 'POST',
    })
    return res.item
  },

  async permanentlyDelete(id: string): Promise<void> {
    await apiRequest(`/files/${encodeURIComponent(id)}?permanent=true`, { method: 'DELETE' })
  },

  async emptyTrash(): Promise<number> {
    const res = await apiRequest<{ removedCount: number }>('/files/trash/empty', { method: 'POST' })
    return res.removedCount
  },

  getBreadcrumbPath(items: VaultItem[], currentFolderId: string | null): VaultItem[] {
    const path: VaultItem[] = []
    let cursor = currentFolderId
    let guard = 0
    while (cursor && guard < 12) {
      const folder = items.find((i) => i.id === cursor && i.category === 'folder')
      if (!folder) break
      path.unshift(folder)
      cursor = folder.parentId
      guard += 1
    }
    return path
  },
}
