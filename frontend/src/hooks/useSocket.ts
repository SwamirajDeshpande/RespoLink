import { useEffect, useRef, useState } from 'react'
import type { Socket } from 'socket.io-client'
import { getSocket, isConnected, onConnectionChange, onSocketReplaced } from '../services/socket'

/** Subscribe to a server event for the lifetime of the component (survives socket rebuilds). */
export function useSocketEvent<T>(event: string, handler: (payload: T) => void, enabled = true): void {
  const ref = useRef(handler)
  useEffect(() => {
    ref.current = handler
  })
  useEffect(() => {
    if (!enabled) return
    const fn = (p: T) => ref.current(p)
    let s: Socket = getSocket()
    s.on(event, fn)
    const off = onSocketReplaced((next) => {
      s.off(event, fn)
      s = next
      s.on(event, fn)
    })
    return () => {
      s.off(event, fn)
      off()
    }
  }, [event, enabled])
}

/** Live connection indicator. */
export function useConnectionStatus(): boolean {
  const [connected, setConnected] = useState(() => {
    getSocket()
    return isConnected()
  })
  useEffect(() => onConnectionChange(setConnected), [])
  return connected
}

/**
 * Join a request room (authorised server-side) and re-join after reconnects.
 * `onSnapshot` receives the full request view returned by the server on every (re)join,
 * so a device that was offline recovers the latest persisted state.
 */
export function useRequestRoom<T>(requestId: number | null, guestToken: string | null, onSnapshot: (view: T) => void): void {
  const ref = useRef(onSnapshot)
  useEffect(() => {
    ref.current = onSnapshot
  })
  useEffect(() => {
    if (!requestId) return
    let s = getSocket()
    const join = () => {
      s.emit('request:subscribe', { requestId, guestToken }, (res: { ok: boolean; request?: T }) => {
        if (res?.ok && res.request) ref.current(res.request)
      })
    }
    if (s.connected) join()
    s.on('connect', join)
    const off = onSocketReplaced((next) => {
      s.off('connect', join)
      s = next
      s.on('connect', join)
    })
    return () => {
      s.off('connect', join)
      s.emit('request:unsubscribe', { requestId })
      off()
    }
  }, [requestId, guestToken])
}
