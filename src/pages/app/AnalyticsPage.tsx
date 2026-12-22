import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Line,
  LineChart,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts'
import { useVault } from '@/context/VaultContext'
import { formatBytes } from '@/lib/utils'

export function AnalyticsPage() {
  const { state, analytics } = useVault()

  const summary = analytics?.usage ?? {
    usedBytes: 0,
    quotaBytes: 26843545600,
    utilizationPct: 0,
  }
  const timeline = analytics?.timeline ?? []
  const distribution = analytics?.distribution ?? []
  const recoveryActivity = analytics?.recoveryActivity ?? []
  const successRate = analytics?.health.score ?? 100

  return (
    <div className="space-y-8">
      <div>
        <p className="font-mono text-[11px] uppercase tracking-[0.09em] text-muted-foreground">
          Insights · PostgreSQL Aggregates
        </p>
        <h1 className="mt-1.5 font-display text-[28px] sm:text-[32px] font-semibold tracking-[-0.03em] leading-tight text-foreground">
          Analytics
        </h1>
        <p className="mt-1.5 text-[14px] text-muted-foreground">
          Live operational visibility computed from your PostgreSQL records.
        </p>
      </div>

      <div className="grid grid-cols-2 lg:grid-cols-4 border-y border-border">
        <div className="py-5 pr-6 border-b lg:border-b-0 border-r border-border">
          <p className="text-[12.5px] text-muted-foreground">Storage utilization</p>
          <p className="mt-1.5 font-display text-[28px] font-semibold tracking-[-0.025em] text-foreground tabular-nums">
            {summary.utilizationPct}%
          </p>
          <p className="text-[12px] text-muted-foreground tabular-nums">
            {formatBytes(summary.usedBytes)} used
          </p>
        </div>
        <div className="py-5 pl-6 lg:px-7 border-b lg:border-b-0 lg:border-r border-border">
          <p className="text-[12.5px] text-muted-foreground">Backup success rate</p>
          <p className="mt-1.5 font-display text-[28px] font-semibold tracking-[-0.025em] text-foreground tabular-nums">
            {successRate}%
          </p>
          <p className="text-[12px] text-muted-foreground">Completed vs. failed runs</p>
        </div>
        <div className="py-5 pr-6 lg:px-7 border-r border-border">
          <p className="text-[12.5px] text-muted-foreground">Verified snapshots</p>
          <p className="mt-1.5 font-display text-[28px] font-semibold tracking-[-0.025em] text-foreground tabular-nums">
            {state.snapshots.length}
          </p>
          <p className="text-[12px] text-muted-foreground">Real backup checkpoints</p>
        </div>
        <div className="py-5 pl-6 lg:pl-7">
          <p className="text-[12.5px] text-muted-foreground">Restores recorded</p>
          <p className="mt-1.5 font-display text-[28px] font-semibold tracking-[-0.025em] text-foreground tabular-nums">
            {state.recoveryHistory.length}
          </p>
          <p className="text-[12px] text-muted-foreground">Persisted audit entries</p>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-8 glass-panel rounded-3xl p-6">
          <h2 className="font-display text-[17px] font-semibold text-foreground">Storage growth</h2>
          <p className="text-[12.5px] text-muted-foreground">
            Workspace vs. verified backed-up volume (MB)
          </p>
          <div className="mt-5 h-64 w-full">
            {timeline.length === 0 ? (
              <div className="flex h-full items-center justify-center text-[13px] text-muted-foreground">
                No backup data yet. Run a backup to generate timeline metrics.
              </div>
            ) : (
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart data={timeline} margin={{ top: 8, right: 10, left: -16, bottom: 0 }}>
                  <defs>
                    <linearGradient id="anaGrad" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="0%" stopColor="#1A53DD" stopOpacity={0.28} />
                      <stop offset="100%" stopColor="#CEDCF4" stopOpacity={0.04} />
                    </linearGradient>
                  </defs>
                  <CartesianGrid strokeDasharray="3 3" stroke="var(--border)" vertical={false} />
                  <XAxis dataKey="date" tick={{ fill: 'var(--muted-foreground)', fontSize: 12 }} axisLine={false} tickLine={false} />
                  <YAxis tick={{ fill: 'var(--muted-foreground)', fontSize: 12 }} axisLine={false} tickLine={false} />
                  <Tooltip contentStyle={{ backgroundColor: 'var(--surface)', border: '1px solid var(--border-strong)', borderRadius: 12, fontSize: 12 }} />
                  <Area type="monotone" dataKey="storageMb" name="Total MB" stroke="#B9CCEF" strokeWidth={1.75} fill="transparent" />
                  <Area type="monotone" dataKey="backedUpMb" name="Backed up MB" stroke="#1A53DD" strokeWidth={2.2} fill="url(#anaGrad)" />
                </AreaChart>
              </ResponsiveContainer>
            )}
          </div>
        </div>

        <div className="lg:col-span-4 glass-panel rounded-3xl p-6 flex flex-col">
          <h2 className="font-display text-[17px] font-semibold text-foreground">
            File type distribution
          </h2>
          <p className="text-[12.5px] text-muted-foreground">Share of active files (MB)</p>
          <div className="mt-4 h-48 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <PieChart>
                <Pie data={distribution} dataKey="valueMb" nameKey="name" innerRadius={52} outerRadius={78} paddingAngle={2}>
                  {distribution.map((entry) => (
                    <Cell key={entry.name} fill={entry.color} />
                  ))}
                </Pie>
                <Tooltip formatter={(v: number) => [`${v} MB`, 'Volume']} contentStyle={{ backgroundColor: 'var(--surface)', border: '1px solid var(--border)', borderRadius: 10, fontSize: 12 }} />
              </PieChart>
            </ResponsiveContainer>
          </div>
          <div className="mt-auto grid grid-cols-2 gap-2 pt-3 border-t border-border/80 text-[12px]">
            {distribution.map((d) => (
              <div key={d.name} className="flex items-center gap-2">
                <span className="h-2.5 w-2.5 rounded-sm shrink-0" style={{ background: d.color }} />
                <span className="text-muted-foreground truncate">
                  {d.name} ({d.count})
                </span>
              </div>
            ))}
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <div className="glass-panel rounded-3xl p-6">
          <h2 className="font-display text-[16px] font-semibold text-foreground">Backup frequency</h2>
          <p className="text-[12px] text-muted-foreground">Runs per date</p>
          <div className="mt-4 h-48 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={timeline} margin={{ top: 4, right: 4, left: -24, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="var(--border)" vertical={false} />
                <XAxis dataKey="date" tick={{ fill: 'var(--muted-foreground)', fontSize: 11 }} axisLine={false} tickLine={false} />
                <YAxis tick={{ fill: 'var(--muted-foreground)', fontSize: 11 }} axisLine={false} tickLine={false} />
                <Tooltip contentStyle={{ backgroundColor: 'var(--surface)', border: '1px solid var(--border)', borderRadius: 10, fontSize: 12 }} />
                <Bar dataKey="backups" name="Runs" fill="#1A53DD" radius={[6, 6, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="glass-panel rounded-3xl p-6">
          <h2 className="font-display text-[16px] font-semibold text-foreground">Success rate trend</h2>
          <p className="text-[12px] text-muted-foreground">Checksum pass percentage (%)</p>
          <div className="mt-4 h-48 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={timeline} margin={{ top: 4, right: 6, left: -20, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="var(--border)" vertical={false} />
                <XAxis dataKey="date" tick={{ fill: 'var(--muted-foreground)', fontSize: 11 }} axisLine={false} tickLine={false} />
                <YAxis domain={[0, 100]} tick={{ fill: 'var(--muted-foreground)', fontSize: 11 }} axisLine={false} tickLine={false} />
                <Tooltip contentStyle={{ backgroundColor: 'var(--surface)', border: '1px solid var(--border)', borderRadius: 10, fontSize: 12 }} />
                <Line type="monotone" dataKey="successRate" name="Success %" stroke="#1748D1" strokeWidth={2.2} dot={{ r: 3.5, fill: '#E5EBF9', stroke: '#1748D1', strokeWidth: 1.8 }} />
              </LineChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="glass-panel rounded-3xl p-6">
          <h2 className="font-display text-[16px] font-semibold text-foreground">Recovery activity</h2>
          <p className="text-[12px] text-muted-foreground">Restores & snapshot rollbacks</p>
          <div className="mt-4 h-48 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={recoveryActivity} margin={{ top: 4, right: 4, left: -24, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="var(--border)" vertical={false} />
                <XAxis dataKey="month" tick={{ fill: 'var(--muted-foreground)', fontSize: 11 }} axisLine={false} tickLine={false} />
                <YAxis tick={{ fill: 'var(--muted-foreground)', fontSize: 11 }} axisLine={false} tickLine={false} />
                <Tooltip contentStyle={{ backgroundColor: 'var(--surface)', border: '1px solid var(--border)', borderRadius: 10, fontSize: 12 }} />
                <Bar dataKey="restoredFiles" name="Files restored" fill="#1A53DD" radius={[6, 6, 0, 0]} />
                <Bar dataKey="rollbacks" name="Rollbacks" fill="#B9CCEF" radius={[6, 6, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>
      </div>
    </div>
  )
}
