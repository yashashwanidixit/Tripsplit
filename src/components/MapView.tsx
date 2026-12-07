import { useEffect } from 'react'
import { MapContainer, Marker, Polyline, Popup, TileLayer, useMap } from 'react-leaflet'
import L from 'leaflet'
import 'leaflet/dist/leaflet.css'
import type { Stop } from '../types'

function pin(n: number) {
  return L.divIcon({
    className: '',
    html: `<div style="background:#0f766e;color:#fff;width:26px;height:26px;border-radius:50%;display:grid;place-items:center;font:700 12px sans-serif;border:2px solid #fff;box-shadow:0 1px 4px rgba(0,0,0,.4)">${n}</div>`,
    iconSize: [26, 26],
    iconAnchor: [13, 13],
  })
}

function Fit({ pts }: { pts: [number, number][] }) {
  const map = useMap()
  useEffect(() => {
    if (pts.length === 1) map.setView(pts[0], 8)
    else if (pts.length > 1) map.fitBounds(pts, { padding: [30, 30] })
  }, [map, pts])
  return null
}

export default function MapView({ stops }: { stops: Stop[] }) {
  const located = stops.map((s, i) => ({ s, i })).filter((x) => x.s.lat != null && x.s.lng != null)
  const pts = located.map((x) => [x.s.lat as number, x.s.lng as number] as [number, number])
  return (
    <MapContainer className="map" center={pts[0] ?? [22, 79]} zoom={5} scrollWheelZoom={false}>
      <TileLayer
        attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>'
        url="https://tile.openstreetmap.org/{z}/{x}/{y}.png"
      />
      {pts.length > 1 && <Polyline positions={pts} pathOptions={{ color: '#0f766e', weight: 4, dashArray: '6 8' }} />}
      {located.map(({ s, i }) => (
        <Marker key={s.id} position={[s.lat as number, s.lng as number]} icon={pin(i + 1)}>
          <Popup>{s.name}</Popup>
        </Marker>
      ))}
      <Fit pts={pts} />
    </MapContainer>
  )
}
