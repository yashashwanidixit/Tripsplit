import { lazy, Suspense, useState } from 'react'
import { ArrowDown, ArrowUp, Map as MapIcon, Pencil, Plus } from 'lucide-react'
import { useTrip } from '../tripContext'
import { moveStop, updateStop } from '../lib/db'
import { estimateTravel, fmtHours, haversineKm } from '../lib/geocode'
import { Empty, MODE_META, Spinner, useToast } from './ui'
import ExplorePanel from './ExplorePanel'
import StopForm from './StopForm'
import type { Mode, Stop } from '../types'

const MapView = lazy(() => import('./MapView'))
const MODES = Object.keys(MODE_META) as Mode[]

export default function RouteTab() {
  const { stops, trip, editable } = useTrip()
  const toast = useToast()
  const [edit, setEdit] = useState<{ stop: Stop | null; after: number } | null>(null)
  const [showMap, setShowMap] = useState(true)
  const hasCoords = stops.some((s) => s.lat != null)

  const run = async (fn: () => Promise<void>) => {
    try { await fn() } catch (e) { toast((e as Error).message) }
  }

  return (
    <div className={`route-grid ${hasCoords ? '' : 'no-map'}`}>
      {hasCoords && (
        <div className="stack route-map">
          <div className="row between">
            <h2 className="section-title">Map</h2>
            <button className="btn sm ghost" onClick={() => setShowMap(!showMap)}>{showMap ? 'Hide' : 'Show'}</button>
          </div>
          {showMap && <Suspense fallback={<Spinner />}><MapView stops={stops} /></Suspense>}
        </div>
      )}

      <div className="stack lg route-col">
      {stops.length === 0 ? (
        <div className="card"><Empty icon={MapIcon} title="No stops yet" hint="Add a start and end to build the route." /></div>
      ) : (
        <div className="card">
          {stops.map((s, i) => {
            const next = stops[i + 1]
            const est = next && s.lat != null && next.lat != null && s.lng != null && next.lng != null
              ? estimateTravel(haversineKm({ lat: s.lat, lng: s.lng }, { lat: next.lat, lng: next.lng }), s.modeToNext)
              : null
            return (
              <div key={s.id} className="stop">
                <div className="rail">
                  <div className="dot">{i + 1}</div>
                  {next && <div className="line" />}
                </div>
                <div className="grow" style={{ paddingBottom: next ? 4 : 0 }}>
                  <div className="row between">
                    <div className="grow">
                      <strong>{s.name}</strong>{' '}
                      {i === 0 && <span className="chip gray">Start</span>}
                      {i === stops.length - 1 && <span className="chip gray">End</span>}
                      {meta(s).length > 0 && <div className="muted small">{meta(s).join(' · ')}</div>}
                      {s.notes && <div className="small" style={{ marginTop: 2 }}>{s.notes}</div>}
                      <ExplorePanel stop={s} />
                    </div>
                    {editable && (
                      <div className="row" style={{ gap: 4 }}>
                        <button className="icon-btn" aria-label={`Move ${s.name} up`} disabled={i === 0} onClick={() => run(() => moveStop(trip.id, stops, i, i - 1))}><ArrowUp size={16} /></button>
                        <button className="icon-btn" aria-label={`Move ${s.name} down`} disabled={i === stops.length - 1} onClick={() => run(() => moveStop(trip.id, stops, i, i + 1))}><ArrowDown size={16} /></button>
                        <button className="icon-btn" aria-label={`Edit ${s.name}`} onClick={() => setEdit({ stop: s, after: i })}><Pencil size={15} /></button>
                      </div>
                    )}
                  </div>

                  {next && (
                    <div className="leg">
                      {(() => { const M = MODE_META[s.modeToNext].icon; return <M size={18} aria-hidden /> })()}
                      <select
                        aria-label={`Travel mode from ${s.name} to ${next.name}`}
                        value={s.modeToNext}
                        disabled={!editable}
                        onChange={(e) => run(() => updateStop(trip.id, s.id, { modeToNext: e.target.value as Mode }))}
                      >
                        {MODES.map((m) => <option key={m} value={m}>{MODE_META[m].label}</option>)}
                      </select>
                      {est && <span className="muted small">About {est.km} km · {fmtHours(est.hours)}</span>}
                    </div>
                  )}
                  {next && editable && (
                    <div style={{ paddingBottom: 14 }}>
                      <button className="btn link small" onClick={() => setEdit({ stop: null, after: i })}>
                        <Plus size={14} aria-hidden /> Insert stop after {s.name}
                      </button>
                    </div>
                  )}
                </div>
              </div>
            )
          })}
          {editable && (
            <button className="btn ghost block" style={{ marginTop: 12 }} onClick={() => setEdit({ stop: null, after: stops.length - 1 })}><Plus size={16} aria-hidden /> Add stop at the end</button>
          )}
        </div>
      )}
      <p className="muted small">Travel times are rough estimates from straight-line distance, not live routing.</p>

      </div>

      {edit && <StopForm stop={edit.stop} after={edit.after} onClose={() => setEdit(null)} />}
    </div>
  )
}

const meta = (s: Stop): string[] =>
  [
    s.arrival ? `Arrive ${fmt(s.arrival)}` : '',
    s.departure ? `Depart ${fmt(s.departure)}` : '',
    s.nights != null ? `${s.nights} night${s.nights === 1 ? '' : 's'}` : '',
  ].filter(Boolean)

const fmt = (dt: string) => {
  const d = new Date(dt)
  return isNaN(+d) ? dt : d.toLocaleString(undefined, { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })
}
