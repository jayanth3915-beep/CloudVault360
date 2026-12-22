# CloudVault 360

Calm cloud backup, file version history, and verifiable data recovery SaaS web application built with React, TypeScript, Vite, Tailwind CSS, Framer Motion, Recharts, React Hook Form, Zod, and Radix UI primitives.

## Design Direction — "Calm Digital Infrastructure"

- Default **Light Mode** (`#F7F8F5` warm ivory background, `#FFFFFF` surfaces, `#202522` deep charcoal text, `#477A69` muted forest green accent, `#DCE9E1` soft sage, `#DCEAF4` muted sky blue, `#F1E8D8` subtle warm accent, `#E5E9E4` hairline borders).
- Optional muted **Dark Mode** available from the top bar and Settings.
- Typography: `Manrope` / `DM Sans` display headings with `Inter` body text.
- Custom minimal geometric vault logo (`src/components/brand/Logo.tsx`).
- Smooth, restrained Framer Motion transitions respecting `prefers-reduced-motion`.

## Routes

- `/` — Editorial marketing landing page (Hero, Reliability strip, 8-feature index, Interactive workflow, Recovery timeline showcase, Tabbed platform preview, Solutions, Pricing, FAQ, Contact form, Footer)
- `/auth/sign-in`, `/auth/sign-up`, `/auth/forgot-password`, `/auth/verify-email` — Split-layout authentication flows (local dev session; Google OAuth is explicitly marked as not configured)
- `/app` — Overview dashboard
- `/app/files` — Full File Manager (list/grid, search, sort, type filter, folder breadcrumbs, upload & drag-drop, rename, star, details/preview modal with version history, Trash confirmation)
- `/app/backups` — Backup history, progress animation, manual run, retry failed run, backup schedules
- `/app/recovery` — Timeline-based snapshot browser, simulated restore workflow, recovery history log
- `/app/trash` — Searchable trash with restore, permanent delete, and empty trash confirmation dialogs
- `/app/analytics` — Restrained Recharts visualizations (storage growth, file distribution, backup frequency, success rate, recovery activity)
- `/app/services` — Integration stubs for Google Drive, Microsoft OneDrive, and GitHub (no fake live OAuth)
- `/app/notifications` — Unread/all filtering, mark read, clear read
- `/app/settings` — Profile, security, notifications, scheduling, storage preferences, connected services summary, theme switcher, and demo data reset

## Backend Readiness

All client-side mock logic is cleanly separated under `src/services/` (`auth.service.ts`, `file.service.ts`, `backup.service.ts`, `recovery.service.ts`, `analytics.service.ts`, `notification.service.ts`) so each module can be replaced with calls to a future Node.js + Express backend (EC2, S3, DynamoDB, IAM) without hardcoding credentials in the frontend.

## Commands

```bash
npm install
npm run typecheck
npm run dev
npm run build
```
