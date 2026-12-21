import L from 'leaflet'
import { useEffect, useMemo, type ReactNode } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { MapContainer, Marker, Polyline, TileLayer, useMap, useMapEvents } from 'react-leaflet'
import { MapPin, Navigation } from 'lucide-react'
import { useApp } from '../../context/AppContext'
import { iconFor } from '../ui'
import type { LatLng } from '../../types'

/**
 * Map rendering uses OpenStreetMap-based raster tiles (CARTO Voyager style) with the
 * required "© OpenStreetMap contributors" attribution. The routes drawn on it come from
 * our own Dijkstra engine over OSM road geometry — not from a third-party routing API.
 */
// The tile source comes from the server config (CARTO with its key, or plain OSM tiles).
// This fallback is only used until the config has loaded.
const FALLBACK_TILES = {
  url: 'https://tile.openstreetmap.org/{z}/{x}/{y}.png',
  attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors (ODbL)',
  maxZoom: 19,
}

export const CATEGORY_COLORS: Record<string, string> = {
  MEDICAL: '#dc2626', AMBULANCE: '#e11d48', FIRE: '#ea580c', POLICE: '#2563eb', ROADSIDE: '#ca8a04', HOSPITAL: '#059669', BLOOD_BANK: '#be123c',
}

const iconCache = new Map<string, L.DivIcon>()

/** Coloured circular (or square) pin with a lucide icon inside. */
export function pinIcon(category: string, opts: { size?: number; square?: boolean; pulse?: boolean; muted?: boolean } = {}): L.DivIcon {
  const size = opts.size ?? 30
  const key = `${category}:${size}:${opts.square}:${opts.pulse}:${opts.muted}`
  const cached = iconCache.get(key)
  if (cached) return cached
  const Icon = iconFor(category)
  const color = opts.muted ? '#94a3b8' : CATEGORY_COLORS[category] ?? '#334155'
  const html = renderToStaticMarkup(
    <div style={{ position: 'relative', width: size, height: size }}>
      {opts.pulse && <span className="rl-pulse" style={{ background: color, opacity: 0.35 }} />}
      <div className={`rl-pin ${opts.square ? 'rl-pin-square' : ''}`} style={{ width: size, height: size, background: color, position: 'relative' }}>
        <Icon size={Math.round(size * 0.55)} strokeWidth={2.4} />
      </div>
    </div>,
  )
  const icon = L.divIcon({ html, className: 'rl-marker', iconSize: [size, size], iconAnchor: [size / 2, size / 2], popupAnchor: [0, -size / 2] })
  iconCache.set(key, icon)
  return icon
}

export const incidentIcon = L.divIcon({
  html: renderToStaticMarkup(
    <div style={{ position: 'relative', width: 34, height: 34 }}>
      <span className="rl-pulse" style={{ background: '#dc2626', opacity: 0.35 }} />
      <div className="rl-pin" style={{ width: 34, height: 34, background: '#0f172a', position: 'relative' }}>
        <MapPin size={18} strokeWidth={2.6} color="#f87171" />
      </div>
    </div>,
  ),
  className: 'rl-marker',
  iconSize: [34, 34],
  iconAnchor: [17, 17],
})

export const userIcon = L.divIcon({
  html: renderToStaticMarkup(
    <div className="rl-pin" style={{ width: 22, height: 22, background: '#2563eb' }}>
      <Navigation size={11} strokeWidth={3} />
    </div>,
  ),
  className: 'rl-marker',
  iconSize: [22, 22],
  iconAnchor: [11, 11],
})

export function MapView({
  center, zoom = 14, children, className = 'h-full w-full', bounds,
}: { center?: LatLng; zoom?: number; children?: ReactNode; className?: string; bounds?: { south: number; west: number; north: number; east: number } }) {
  const tiles = useApp().config?.mapTiles ?? FALLBACK_TILES
  const initialCenter = center ?? (bounds ? { lat: (bounds.south + bounds.north) / 2, lng: (bounds.west + bounds.east) / 2 } : { lat: 18.5204, lng: 73.8567 })
  return (
    <MapContainer center={[initialCenter.lat, initialCenter.lng]} zoom={zoom} className={className} zoomControl={false} scrollWheelZoom>
      <TileLayer key={tiles.url} url={tiles.url} attribution={tiles.attribution} maxZoom={tiles.maxZoom} />
      <ZoomControl />
      {children}
    </MapContainer>
  )
}

function ZoomControl() {
  const map = useMap()
  useEffect(() => {
    const z = L.control.zoom({ position: 'bottomright' }).addTo(map)
    return () => {
      z.remove()
    }
  }, [map])
  return null
}

/** Fit the view to a set of points whenever their identity changes. */
export function FitBounds({ points, padding = 48, maxZoom = 16, deps = '' }: { points: [number, number][]; padding?: number; maxZoom?: number; deps?: string }) {
  const map = useMap()
  const key = deps || points.map((p) => p.join(',')).join('|')
  useEffect(() => {
    if (!points.length) return
    if (points.length === 1) map.setView(points[0], Math.max(map.getZoom(), 15), { animate: true })
    else map.fitBounds(L.latLngBounds(points), { padding: [padding, padding], maxZoom, animate: true })
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key, map])
  return null
}

/** Highlighted route: white casing + coloured line. */
export function RouteLine({ geometry, color = '#2563eb', weight = 6, dashed = false, opacity = 0.95 }: { geometry: [number, number][]; color?: string; weight?: number; dashed?: boolean; opacity?: number }) {
  if (geometry.length < 2) return null
  return (
    <>
      <Polyline positions={geometry} pathOptions={{ color: '#ffffff', weight: weight + 4, opacity: dashed ? 0.6 : 0.9, lineCap: 'round', lineJoin: 'round' }} />
      <Polyline positions={geometry} pathOptions={{ color, weight, opacity, dashArray: dashed ? '8 10' : undefined, lineCap: 'round', lineJoin: 'round' }} />
    </>
  )
}

/** Click to place / drag to adjust the incident location. */
export function LocationPicker({ value, onChange }: { value: LatLng | null; onChange: (p: LatLng) => void }) {
  useMapEvents({ click: (e) => onChange({ lat: e.latlng.lat, lng: e.latlng.lng }) })
  const handlers = useMemo(
    () => ({
      dragend: (e: L.LeafletEvent) => {
        const ll = (e.target as L.Marker).getLatLng()
        onChange({ lat: ll.lat, lng: ll.lng })
      },
    }),
    [onChange],
  )
  if (!value) return null
  return <Marker position={[value.lat, value.lng]} icon={incidentIcon} draggable eventHandlers={handlers} zIndexOffset={1000} />
}

/** Dim the area outside the loaded road network so users see where routing works. */
export function NetworkBoundary({ bounds }: { bounds: { south: number; west: number; north: number; east: number } }) {
  const { south, west, north, east } = bounds
  const outer = useMemo<[number, number][]>(() => [[-89, -179], [-89, 179], [89, 179], [89, -179]], [])
  const inner = useMemo<[number, number][]>(() => [[south, west], [south, east], [north, east], [north, west]], [south, west, north, east])
  return <PolygonMask outer={outer} inner={inner} />
}

function PolygonMask({ outer, inner }: { outer: [number, number][]; inner: [number, number][] }) {
  const map = useMap()
  useEffect(() => {
    const poly = L.polygon([outer, inner], { color: '#475569', weight: 1, dashArray: '4 6', fillColor: '#0f172a', fillOpacity: 0.08, interactive: false }).addTo(map)
    return () => {
      poly.remove()
    }
  }, [map, outer, inner])
  return null
}
