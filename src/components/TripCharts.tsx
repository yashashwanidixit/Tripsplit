import type { ReactNode } from 'react'
import {
  Area, AreaChart, Bar, BarChart, CartesianGrid, Cell, Legend, Line, LineChart, Pie, PieChart, ResponsiveContainer, Tooltip, XAxis, YAxis,
} from 'recharts'
import { useTrip } from '../tripContext'
import { analyse, CATEGORIES } from '../lib/analysis'
import { buildTimeline } from '../lib/timeline'
import { fmtDay } from '../lib/dates'
import { minorFactor } from '../lib/money'
import { CAT_META } from './ui'

export const MEMBER_COLORS = ['#1f5f66', '#c0782b', '#3b64a8', '#7a5aa6', '#b4546f', '#2f8f5b', '#6b7785', '#a8873b']

/**
 * A titled card around a chart. `label` is a plain-language description of the data, exposed to screen readers
 * because an SVG chart on its own tells them nothing.
 */
function ChartCard({ title, hint, label, height = 260, children }: { title: string; hint?: string; label: string; height?: number; children: ReactNode }) {
  return (
    <section className="stack">
      <div>
        <h2>{title}</h2>
        {hint && <p className="muted small">{hint}</p>}
      </div>
      <div className="card" style={{ height }} role="img" aria-label={label}>
        <ResponsiveContainer>{children as never}</ResponsiveContainer>
      </div>
    </section>
  )
}

export function CategoryChart({ a }: { a: ReturnType<typeof analyse> }) {
  const { trip, fmt } = useTrip()
  const f = minorFactor(trip.currency)
  const pie = CATEGORIES.map((c) => ({ name: CAT_META[c].label, value: a.byCategory[c] / f, color: CAT_META[c].color })).filter((x) => x.value > 0)
  const label = `Donut chart of spending by category: ${CATEGORIES.filter((c) => a.byCategory[c] > 0).map((c) => `${CAT_META[c].label} ${fmt(a.byCategory[c])}`).join(', ')}.`
  return (
    <div className="stack">
      <ChartCard title="By category" label={label} height={280}>
        <PieChart>
          <Pie data={pie} dataKey="value" nameKey="name" innerRadius={50} outerRadius={90} paddingAngle={2}>
            {pie.map((p) => <Cell key={p.name} fill={p.color} />)}
          </Pie>
          <Tooltip formatter={(v) => fmt(Math.round(Number(v) * f))} />
          <Legend />
        </PieChart>
      </ChartCard>
      <div className="card stack" style={{ gap: 8 }}>
        {CATEGORIES.filter((c) => a.byCategory[c] > 0).map((c) => (
          <div key={c} className="row between">
            <span className="row" style={{ gap: 8 }}>
              <span style={{ width: 10, height: 10, borderRadius: 3, background: CAT_META[c].color }} aria-hidden />
              {CAT_META[c].label}
            </span>
            <span className="mono">{fmt(a.byCategory[c])} <span className="muted small">({Math.round((a.byCategory[c] / a.total) * 100)}%)</span></span>
          </div>
        ))}
      </div>
    </div>
  )
}

export function DayChart({ a }: { a: ReturnType<typeof analyse> }) {
  const { trip, fmt } = useTrip()
  const f = minorFactor(trip.currency)
  const data = a.byDay.map((d) => ({ day: fmtDay(d.day), total: d.total / f }))
  const label = `Bar chart of spending per day: ${a.byDay.map((d) => `${fmtDay(d.day)} ${fmt(d.total)}`).join(', ')}.`
  return (
    <ChartCard title="Day-wise spending" hint="How much the group spent on each day." label={label}>
      <BarChart data={data}>
        <CartesianGrid strokeDasharray="3 3" vertical={false} />
        <XAxis dataKey="day" /><YAxis width={50} />
        <Tooltip formatter={(v) => fmt(Math.round(Number(v) * f))} />
        <Bar dataKey="total" name="Spent" fill="#1f5f66" radius={[4, 4, 0, 0]} />
      </BarChart>
    </ChartCard>
  )
}

export function CumulativeChart() {
  const { trip, members, expenses, fmt } = useTrip()
  const f = minorFactor(trip.currency)
  const t = buildTimeline(members.map((m) => m.id), expenses)
  const data = t.days.map((d, i) => ({ day: fmtDay(d), total: t.cumulative[i] / f }))
  const label = `Line chart of total spending so far: ${t.days.map((d, i) => `${fmtDay(d)} ${fmt(t.cumulative[i])}`).join(', ')}.`
  return (
    <ChartCard title="Spending over time" hint="Total spent so far, building up day by day." label={label}>
      <AreaChart data={data}>
        <CartesianGrid strokeDasharray="3 3" vertical={false} />
        <XAxis dataKey="day" /><YAxis width={50} />
        <Tooltip formatter={(v) => fmt(Math.round(Number(v) * f))} />
        <Area type="monotone" dataKey="total" name="Total so far" stroke="#1f5f66" fill="#1f5f66" fillOpacity={0.18} strokeWidth={2} />
      </AreaChart>
    </ChartCard>
  )
}

export function BalanceTimeChart() {
  const { trip, members, expenses, fmt } = useTrip()
  const f = minorFactor(trip.currency)
  const t = buildTimeline(members.map((m) => m.id), expenses)
  const data = t.days.map((d, i) => {
    const row: Record<string, string | number> = { day: fmtDay(d) }
    members.forEach((m) => { row[m.id] = (t.balances[m.id]?.[i] ?? 0) / f })
    return row
  })
  const last = t.days.length - 1
  const label = `Line chart of each person's running balance. Final balances: ${members.map((m) => `${m.name} ${fmt(t.balances[m.id]?.[last] ?? 0)}`).join(', ')}.`
  return (
    <ChartCard title="Balance over time" hint="Above zero means the person is owed money. Below zero means they owe." label={label} height={300}>
      <LineChart data={data}>
        <CartesianGrid strokeDasharray="3 3" vertical={false} />
        <XAxis dataKey="day" /><YAxis width={56} />
        <Tooltip formatter={(v) => fmt(Math.round(Number(v) * f))} />
        <Legend />
        {members.map((m, i) => (
          <Line key={m.id} type="monotone" dataKey={m.id} name={m.name} stroke={MEMBER_COLORS[i % MEMBER_COLORS.length]} strokeWidth={2} dot={{ r: 3 }} />
        ))}
      </LineChart>
    </ChartCard>
  )
}

export function PaidConsumedChart({ a }: { a: ReturnType<typeof analyse> }) {
  const { trip, members, fmt } = useTrip()
  const f = minorFactor(trip.currency)
  const data = members.map((m) => ({ name: m.name, Paid: a.perPersonPaid[m.id] / f, Consumed: a.perPersonSpend[m.id] / f }))
  const label = `Bar chart comparing what each person paid and consumed: ${members.map((m) => `${m.name} paid ${fmt(a.perPersonPaid[m.id])} and consumed ${fmt(a.perPersonSpend[m.id])}`).join('; ')}.`
  return (
    <div className="card" style={{ height: 260 }} role="img" aria-label={label}>
      <ResponsiveContainer>
        <BarChart data={data}>
          <CartesianGrid strokeDasharray="3 3" vertical={false} />
          <XAxis dataKey="name" /><YAxis width={50} />
          <Tooltip formatter={(v) => fmt(Math.round(Number(v) * f))} />
          <Legend />
          <Bar dataKey="Paid" fill="#1f5f66" radius={[4, 4, 0, 0]} />
          <Bar dataKey="Consumed" fill="#c0782b" radius={[4, 4, 0, 0]} />
        </BarChart>
      </ResponsiveContainer>
    </div>
  )
}
