import { useMemo, useState } from 'react'
import { PieChart as PieIcon } from 'lucide-react'
import { useTrip } from '../tripContext'
import { analyse } from '../lib/analysis'
import { computeBalances, settle } from '../lib/settle'
import { setTripStatus } from '../lib/db'
import { Empty, useConfirm, useToast } from './ui'
import SettlementPlan from './SettlementPlan'
import PaidVsConsumed from './PaidVsConsumed'
import { BalanceTimeChart, CategoryChart, CumulativeChart, DayChart } from './TripCharts'

export default function SummaryTab() {
  const { trip, members, expenses, fmt, isAdmin } = useTrip()
  const toast = useToast()
  const confirm = useConfirm()
  const [busy, setBusy] = useState(false)
  const closed = trip.status === 'closed'

  const { a, transfers, bal } = useMemo(() => {
    const ids = members.map((m) => m.id)
    const a = analyse(ids, expenses)
    const bal = computeBalances(ids, expenses)
    return { a, bal, transfers: settle(bal) }
  }, [members, expenses])

  const toggle = async () => {
    if (!closed && !(await confirm({ title: 'Close this trip?', body: 'Expenses and the route become read-only and the final settlement is published. You can reopen the trip later.', confirmLabel: 'Close trip' }))) return
    setBusy(true)
    try { await setTripStatus(trip.id, closed ? 'open' : 'closed'); toast(closed ? 'Trip reopened' : 'Trip closed') } catch (e) { toast((e as Error).message) } finally { setBusy(false) }
  }

  if (expenses.length === 0) {
    return <div className="card"><Empty icon={PieIcon} title="Nothing to analyse yet" hint="Add some expenses and the cost breakdown shows up here." /></div>
  }

  return (
    <div className="stack lg">
      {!closed ? (
        <div className="card warn stack no-print">
          <strong>Trip in progress</strong>
          <p className="small">These figures update live. {isAdmin ? 'Close the trip to lock expenses and publish the final settlement.' : 'The trip admin closes the trip when it is over.'}</p>
          {isAdmin && <button className="btn" disabled={busy} onClick={toggle}>Close trip and settle</button>}
        </div>
      ) : (
        <div className="banner ok row between">
          <span>This trip is closed. The final settlement is below.</span>
          {isAdmin && <button className="btn sm ghost" disabled={busy} onClick={toggle}>Reopen</button>}
        </div>
      )}

      <div className="mini-stats">
        <div className="card"><p className="section-title">Total trip cost</p><div className="kpi sm mono">{fmt(a.total)}</div></div>
        <div className="card"><p className="section-title">Per person</p><div className="kpi sm mono">{fmt(Math.round(a.total / Math.max(1, members.length)))}</div></div>
        <div className="card"><p className="section-title">Expenses</p><div className="kpi sm mono">{expenses.length}</div></div>
      </div>

      <div className="two-col">
        <SettlementPlan transfers={transfers} total={a.total} />
        <PaidVsConsumed a={a} bal={bal} />
      </div>

      <div className="two-col">
        <CategoryChart a={a} />
        <DayChart a={a} />
      </div>

      <div className="two-col">
        <CumulativeChart />
        <BalanceTimeChart />
      </div>
    </div>
  )
}
