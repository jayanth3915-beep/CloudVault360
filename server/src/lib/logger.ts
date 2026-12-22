const stamp = () => new Date().toISOString()

export const logger = {
  info(message: string, meta?: unknown) {
    if (meta !== undefined) console.log(`[${stamp()}] INFO ${message}`, meta)
    else console.log(`[${stamp()}] INFO ${message}`)
  },
  warn(message: string, meta?: unknown) {
    if (meta !== undefined) console.warn(`[${stamp()}] WARN ${message}`, meta)
    else console.warn(`[${stamp()}] WARN ${message}`)
  },
  error(message: string, err?: unknown) {
    if (err instanceof Error) {
      console.error(`[${stamp()}] ERROR ${message}: ${err.message}`)
    } else if (err !== undefined) {
      console.error(`[${stamp()}] ERROR ${message}`, err)
    } else {
      console.error(`[${stamp()}] ERROR ${message}`)
    }
  },
}
