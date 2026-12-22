import type { Response } from 'express'

export type VaultEventName =
  | 'connected'
  | 'file_updated'
  | 'aws_backup_updated'
  | 'auto_backup_updated'
  | 'backup_progress'
  | 'backup_completed'
  | 'backup_failed'
  | 'recovery_completed'
  | 'notification_created'
  | 'stats_updated'

interface SseClient {
  id: string
  userId: string
  res: Response
}

class SseHub {
  private clients = new Map<string, Set<SseClient>>()

  addClient(userId: string, clientId: string, res: Response): () => void {
    let set = this.clients.get(userId)
    if (!set) {
      set = new Set()
      this.clients.set(userId, set)
    }
    const entry: SseClient = { id: clientId, userId, res }
    set.add(entry)

    // Keep-alive heartbeat every 25s so proxies/browsers never stall
    const heartbeat = setInterval(() => {
      if (!res.writableEnded) {
        res.write(': heartbeat\n\n')
      }
    }, 25000)

    return () => {
      clearInterval(heartbeat)
      const userSet = this.clients.get(userId)
      if (userSet) {
        userSet.delete(entry)
        if (userSet.size === 0) this.clients.delete(userId)
      }
    }
  }

  emit(userId: string, event: VaultEventName, payload: unknown): void {
    const userSet = this.clients.get(userId)
    if (!userSet || userSet.size === 0) return

    const serialized = `event: ${event}\ndata: ${JSON.stringify(payload)}\n\n`
    for (const client of userSet) {
      if (!client.res.writableEnded) {
        client.res.write(serialized)
      }
    }
  }
}

export const sseHub = new SseHub()
