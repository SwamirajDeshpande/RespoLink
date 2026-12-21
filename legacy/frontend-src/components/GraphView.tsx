import type { DijkstraStep, Location, Road } from '../types/graph'
import { km, TYPE_COLOR, TYPE_LABEL } from '../utils/format'

const WIDTH = 1000
const HEIGHT = 620
const RADIUS = 22

interface Props {
  locations: Location[]
  roads: Road[]
  sourceId?: string
  destinationId?: string
  /** Road ids on the shortest route (drawn thick). */
  routeRoadIds?: Set<number>
  routeNodeIds?: Set<string>
  /** When set, the graph shows the state of Dijkstra after this step. */
  step?: DijkstraStep | null
  onNodeClick?: (id: string) => void
}

/** Map the 0-100 drawing coordinates stored in the database onto the SVG canvas. */
function position(loc: Location) {
  return { x: 50 + (loc.x ?? 50) * 9, y: 45 + (loc.y ?? 50) * 5.3 }
}

export default function GraphView({
  locations,
  roads,
  sourceId,
  destinationId,
  routeRoadIds = new Set(),
  routeNodeIds = new Set(),
  step,
  onNodeClick,
}: Props) {
  const byId = new Map(locations.map((l) => [l.id, l]))

  // Parallel roads between the same two locations are drawn side by side.
  const pairCount = new Map<string, number>()
  const pairIndex = new Map<number, number>()
  for (const r of roads) {
    const key = [r.fromLocationId, r.toLocationId].sort().join('|')
    const index = pairCount.get(key) ?? 0
    pairIndex.set(r.id, index)
    pairCount.set(key, index + 1)
  }

  const visited = new Set(step?.visited ?? [])
  const relaxedRoads = new Map((step?.relaxations ?? []).map((r) => [r.roadId, r]))
  const treeRoads = new Set(
    Object.values(step?.predecessorRoads ?? {}).filter((id): id is number => id !== null),
  )

  return (
    <svg
      viewBox={`0 0 ${WIDTH} ${HEIGHT}`}
      className="h-auto w-full select-none"
      role="img"
      aria-label="Road network graph"
    >
      <defs>
        {[
          ['arrow', '#94a3b8'],
          ['arrow-route', '#4f46e5'],
          ['arrow-step', '#d97706'],
          ['arrow-tree', '#0ea5e9'],
        ].map(([id, color]) => (
          <marker
            key={id}
            id={id}
            viewBox="0 0 10 10"
            refX="9"
            refY="5"
            markerWidth="14"
            markerHeight="14"
            markerUnits="userSpaceOnUse"
            orient="auto-start-reverse"
          >
            <path d="M0,0 L10,5 L0,10 z" fill={color} />
          </marker>
        ))}
      </defs>

      {/* ---------- Edges ---------- */}
      {roads.map((road) => {
        const from = byId.get(road.fromLocationId)
        const to = byId.get(road.toLocationId)
        if (!from || !to) return null
        const a = position(from)
        const b = position(to)
        const dx = b.x - a.x
        const dy = b.y - a.y
        const len = Math.hypot(dx, dy) || 1
        const ux = dx / len
        const uy = dy / len
        // perpendicular offset for parallel roads
        const key = [road.fromLocationId, road.toLocationId].sort().join('|')
        const count = pairCount.get(key) ?? 1
        const offset = ((pairIndex.get(road.id) ?? 0) - (count - 1) / 2) * 14
        const ox = -uy * offset
        const oy = ux * offset
        const directed = !road.isBidirectional
        const x1 = a.x + ux * RADIUS + ox
        const y1 = a.y + uy * RADIUS + oy
        const x2 = b.x - ux * (RADIUS + (directed ? 2 : 0)) + ox
        const y2 = b.y - uy * (RADIUS + (directed ? 2 : 0)) + oy

        const onRoute = !step && routeRoadIds.has(road.id)
        const relaxed = relaxedRoads.get(road.id)
        const inTree = !!step && treeRoads.has(road.id)

        let stroke = '#cbd5e1'
        let width = 2.5
        let dash: string | undefined
        let marker = 'arrow'
        if (onRoute) {
          stroke = '#4f46e5'
          width = 7
          marker = 'arrow-route'
        } else if (relaxed) {
          stroke = '#d97706'
          width = 4
          dash = relaxed.updated ? undefined : '8 6'
          marker = 'arrow-step'
        } else if (inTree) {
          stroke = '#0ea5e9'
          width = 4
          marker = 'arrow-tree'
        }

        const mx = (a.x + b.x) / 2 + ox * 1.6
        const my = (a.y + b.y) / 2 + oy * 1.6
        const label = km(road.distanceKm)
        const labelWidth = label.length * 8 + 12

        return (
          <g key={road.id}>
            <line
              x1={x1}
              y1={y1}
              x2={x2}
              y2={y2}
              stroke={stroke}
              strokeWidth={width}
              strokeDasharray={dash}
              strokeLinecap="round"
              markerEnd={directed ? `url(#${marker})` : undefined}
            >
              <title>
                {`Road #${road.id}: ${from.name} ${directed ? '→' : '↔'} ${to.name} (${label} km${directed ? ', one-way' : ''})`}
              </title>
            </line>
            <rect
              x={mx - labelWidth / 2}
              y={my - 11}
              width={labelWidth}
              height={22}
              rx={6}
              fill="white"
              stroke={onRoute ? '#4f46e5' : '#e2e8f0'}
            />
            <text
              x={mx}
              y={my + 4.5}
              textAnchor="middle"
              fontSize="13"
              fontWeight={onRoute ? 700 : 500}
              fill={onRoute ? '#3730a3' : '#475569'}
            >
              {label}
            </text>
          </g>
        )
      })}

      {/* ---------- Vertices ---------- */}
      {locations.map((loc) => {
        const { x, y } = position(loc)
        const colors = TYPE_COLOR[loc.type] ?? TYPE_COLOR.junction
        const isSource = loc.id === sourceId
        const isDestination = loc.id === destinationId
        const isCurrent = step?.current === loc.id
        const isVisited = visited.has(loc.id)
        const onRoute = !step && routeNodeIds.has(loc.id)

        let fill = colors.fill
        let stroke = colors.stroke
        let textColor = colors.text
        if (step) {
          if (isVisited) {
            fill = '#0f172a'
            stroke = '#0f172a'
            textColor = '#ffffff'
          }
          if (isCurrent) {
            fill = '#d97706'
            stroke = '#92400e'
            textColor = '#ffffff'
          }
        } else if (onRoute) {
          fill = '#4f46e5'
          stroke = '#312e81'
          textColor = '#ffffff'
        }
        const distance = step ? step.distances[loc.id] : undefined

        return (
          <g
            key={loc.id}
            onClick={() => onNodeClick?.(loc.id)}
            className={onNodeClick ? 'cursor-pointer' : undefined}
          >
            <title>{`${loc.id} · ${loc.name} (${TYPE_LABEL[loc.type]})`}</title>
            {(isSource || isDestination) && (
              <circle
                cx={x}
                cy={y}
                r={RADIUS + 7}
                fill="none"
                stroke={isSource ? '#16a34a' : '#dc2626'}
                strokeWidth={3.5}
              />
            )}
            <circle cx={x} cy={y} r={RADIUS} fill={fill} stroke={stroke} strokeWidth={2.5} />
            <text x={x} y={y + 6} textAnchor="middle" fontSize="17" fontWeight={700} fill={textColor}>
              {loc.id}
            </text>
            <text
              x={x}
              y={y + RADIUS + 20}
              textAnchor="middle"
              fontSize="13"
              fontWeight={500}
              fill="#334155"
              stroke="white"
              strokeWidth={4}
              paintOrder="stroke"
            >
              {loc.name}
            </text>
            {step && (
              <text
                x={x}
                y={y - RADIUS - 10}
                textAnchor="middle"
                fontSize="14"
                fontWeight={700}
                fill={distance === null ? '#94a3b8' : '#b45309'}
                stroke="white"
                strokeWidth={4}
                paintOrder="stroke"
              >
                {`d=${km(distance)}`}
              </text>
            )}
            {(isSource || isDestination) && !step && (
              <text
                x={x}
                y={y - RADIUS - 12}
                textAnchor="middle"
                fontSize="12"
                fontWeight={700}
                fill={isSource ? '#15803d' : '#b91c1c'}
              >
                {isSource && isDestination ? 'START = END' : isSource ? 'START' : 'END'}
              </text>
            )}
          </g>
        )
      })}
    </svg>
  )
}
