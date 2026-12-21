import { io, type Socket } from 'socket.io-client'
import { getSession, onSessionChange, refreshSession } from './api'

/**
 * One Socket.IO connection per tab, authenticated with the current access token.
 * It is rebuilt when the user signs in/out or the token is refreshed; hooks re-attach
 * their handlers through `onSocketReplaced`. The URL is relative, so it goes through
 * the Vite proxy on any device (laptop, phone over LAN, HTTPS).
 */
let socket: Socket | null = null
let currentToken: string | null = null
const statusListeners = new Set<(connected: boolean) => void>()
const replacedListeners = new Set<(s: Socket) => void>()

function build(token: string | null): Socket {
  const s = io({ path: '/socket.io', auth: token ? { token } : {}, transports: ['websocket', 'polling'], reconnectionDelayMax: 4000 })
  s.on('connect', () => statusListeners.forEach((fn) => fn(true)))
  s.on('disconnect', () => statusListeners.forEach((fn) => fn(false)))
  s.on('connect_error', (err) => {
    statusListeners.forEach((fn) => fn(false))
    // An expired access token: refresh; the session listener below rebuilds the socket.
    if (err.message === 'UNAUTHORIZED') void refreshSession()
  })
  return s
}

function replace(token: string | null): Socket {
  socket?.removeAllListeners()
  socket?.disconnect()
  currentToken = token
  socket = build(token)
  replacedListeners.forEach((fn) => fn(socket!))
  return socket
}

export function getSocket(): Socket {
  const token = getSession()?.accessToken ?? null
  if (!socket || token !== currentToken) return replace(token)
  return socket
}

onSessionChange((s) => {
  const token = s?.accessToken ?? null
  if (socket && token !== currentToken) replace(token)
})

export function onSocketReplaced(fn: (s: Socket) => void): () => void {
  replacedListeners.add(fn)
  return () => replacedListeners.delete(fn)
}

export function onConnectionChange(fn: (connected: boolean) => void): () => void {
  statusListeners.add(fn)
  return () => statusListeners.delete(fn)
}

export function isConnected(): boolean {
  return !!socket?.connected
}
