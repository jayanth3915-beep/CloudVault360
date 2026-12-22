import type {
  ConnectedService,
  GoogleDriveStatus,
  NotificationPreferences,
  StoragePreferences,
  VaultNotification,
} from '@/types'
import { apiRequest } from './api'

export const notificationService = {
  async list(): Promise<VaultNotification[]> {
    const res = await apiRequest<{ notifications: VaultNotification[] }>('/notifications')
    return res.notifications
  },

  async markRead(id: string): Promise<void> {
    await apiRequest(`/notifications/${encodeURIComponent(id)}/read`, { method: 'PATCH' })
  },

  async markAllRead(): Promise<void> {
    await apiRequest('/notifications/read-all', { method: 'PATCH' })
  },

  async clearRead(): Promise<void> {
    await apiRequest('/notifications/read', { method: 'DELETE' })
  },
}

export interface ServerUserSettings extends NotificationPreferences, StoragePreferences {
  theme: 'light' | 'dark'
}

export const settingsService = {
  async getSettings(): Promise<ServerUserSettings> {
    const res = await apiRequest<{ settings: ServerUserSettings }>('/settings')
    return res.settings
  },

  async updateSettings(patch: Partial<ServerUserSettings>): Promise<ServerUserSettings> {
    const res = await apiRequest<{ settings: ServerUserSettings }>('/settings', {
      method: 'PATCH',
      body: JSON.stringify(patch),
    })
    return res.settings
  },

  async listServices(): Promise<ConnectedService[]> {
    const res = await apiRequest<{ services: ConnectedService[] }>('/services')
    return res.services
  },

  async updateService(serviceId: string, patch: { autoBackupEnabled: boolean }): Promise<ConnectedService> {
    const res = await apiRequest<{ service: ConnectedService }>(
      `/services/${encodeURIComponent(serviceId)}`,
      {
        method: 'PATCH',
        body: JSON.stringify(patch),
      },
    )
    return res.service
  },

  async getGoogleDriveStatus(): Promise<GoogleDriveStatus> {
    return apiRequest<GoogleDriveStatus>('/integrations/google-drive/status')
  },

  async getGoogleDriveAuthUrl(): Promise<string> {
    const res = await apiRequest<{ url: string }>('/integrations/google-drive/auth-url')
    return res.url
  },

  async disconnectGoogleDrive(): Promise<void> {
    await apiRequest('/integrations/google-drive/disconnect', { method: 'POST' })
  },
}
