import { useCallback, useEffect, useRef, useState } from 'react'
import type { LatLng } from '../types'

export type GeoState =
  | { status: 'idle' }
  | { status: 'locating' }
  | { status: 'ok'; position: LatLng; accuracy: number }
  | { status: 'error'; message: string }

export function geolocationProblem(): string | null {
  if (typeof navigator === 'undefined' || !('geolocation' in navigator)) return 'This browser does not support location access.'
  if (!window.isSecureContext) {
    return 'Your browser only shares GPS on secure (HTTPS) pages. Open the HTTPS address, or choose the location on the map instead.'
  }
  return null
}

function describe(err: GeolocationPositionError): string {
  if (err.code === err.PERMISSION_DENIED) return 'Location permission was denied. Allow it in browser settings, or choose the location on the map.'
  if (err.code === err.TIMEOUT) return 'Getting your location took too long. Try again or choose on the map.'
  return 'Your location is unavailable right now. Choose it on the map instead.'
}

/** One-shot location request (only runs when the user presses the button: explicit consent). */
export function useCurrentPosition() {
  const [state, setState] = useState<GeoState>({ status: 'idle' })
  const locate = useCallback((): Promise<LatLng | null> => {
    const problem = geolocationProblem()
    if (problem) {
      setState({ status: 'error', message: problem })
      return Promise.resolve(null)
    }
    setState({ status: 'locating' })
    return new Promise((resolve) => {
      navigator.geolocation.getCurrentPosition(
        (pos) => {
          const position = { lat: pos.coords.latitude, lng: pos.coords.longitude }
          setState({ status: 'ok', position, accuracy: pos.coords.accuracy })
          resolve(position)
        },
        (err) => {
          setState({ status: 'error', message: describe(err) })
          resolve(null)
        },
        { enableHighAccuracy: true, timeout: 15000, maximumAge: 10000 },
      )
    })
  }, [])
  return { state, locate }
}

/** Continuous GPS watch for provider location sharing (started/stopped explicitly by the driver). */
export function useWatchPosition(enabled: boolean, onFix: (fix: { lat: number; lng: number; heading: number | null; speed: number | null; accuracy: number }) => void) {
  const [error, setError] = useState<string | null>(null)
  const ref = useRef(onFix)
  useEffect(() => {
    ref.current = onFix
  })
  useEffect(() => {
    if (!enabled) return
    const problem = geolocationProblem()
    if (problem) {
      setError(problem)
      return
    }
    setError(null)
    const id = navigator.geolocation.watchPosition(
      (p) => ref.current({ lat: p.coords.latitude, lng: p.coords.longitude, heading: p.coords.heading, speed: p.coords.speed, accuracy: p.coords.accuracy }),
      (e) => setError(describe(e)),
      { enableHighAccuracy: true, maximumAge: 2000, timeout: 20000 },
    )
    return () => navigator.geolocation.clearWatch(id)
  }, [enabled])
  return error
}
