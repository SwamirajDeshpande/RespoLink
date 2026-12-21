import type { Distance, LocationType } from '../types/graph'

/** Format a distance for display (calculations are never rounded, only the display). */
export function km(value: Distance | undefined, digits = 1): string {
  if (value === null || value === undefined) return '∞'
  const twoDecimals = value.toFixed(2) // e.g. "14.00", "5.50", "2.25"
  return twoDecimals.endsWith('0') ? value.toFixed(digits) : twoDecimals
}

export const TYPE_LABEL: Record<LocationType, string> = {
  ambulance_base: 'Ambulance base',
  junction: 'Junction',
  hospital: 'Hospital',
  incident: 'Incident',
  landmark: 'Landmark',
}

/** Node colours in the SVG graph (fill, stroke). */
export const TYPE_COLOR: Record<LocationType, { fill: string; stroke: string; text: string }> = {
  ambulance_base: { fill: '#e0f2fe', stroke: '#0284c7', text: '#075985' },
  junction: { fill: '#f1f5f9', stroke: '#64748b', text: '#334155' },
  hospital: { fill: '#ffe4e6', stroke: '#e11d48', text: '#9f1239' },
  incident: { fill: '#fef3c7', stroke: '#d97706', text: '#92400e' },
  landmark: { fill: '#d1fae5', stroke: '#059669', text: '#065f46' },
}

export const LOCATION_TYPES = Object.keys(TYPE_LABEL) as LocationType[]
