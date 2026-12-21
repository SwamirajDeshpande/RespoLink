import axios from 'axios'
import type { GraphData, Location, LocationInput, Road, RoadInput, RouteResult } from '../types/graph'

/** In development Vite proxies /api to Django (see vite.config.ts). */
const http = axios.create({
  baseURL: import.meta.env.VITE_API_URL ?? '/api',
  timeout: 10000,
})

/** Turn any failure into a readable message (the API returns {"error": "..."}). */
export function errorMessage(error: unknown): string {
  if (axios.isAxiosError(error)) {
    const apiMessage = (error.response?.data as { error?: string } | undefined)?.error
    if (apiMessage) return apiMessage
    if (!error.response) return 'Cannot reach the backend. Is the Django server running on port 8000?'
    return `Request failed with status ${error.response.status}.`
  }
  return 'Unexpected error.'
}

export const api = {
  getGraph: async () => (await http.get<GraphData>('/graph')).data,

  resetGraph: async () => (await http.post<GraphData>('/graph/reset')).data,

  findShortestRoute: async (sourceId: string, destinationId: string) =>
    (await http.post<RouteResult>('/routes/shortest', { sourceId, destinationId })).data,

  createLocation: async (input: LocationInput) => (await http.post<Location>('/locations', input)).data,

  updateLocation: async (id: string, input: Partial<LocationInput>) =>
    (await http.put<Location>(`/locations/${encodeURIComponent(id)}`, input)).data,

  deleteLocation: async (id: string) =>
    (await http.delete<{ deleted: string; removedRoads: number }>(`/locations/${encodeURIComponent(id)}`)).data,

  createRoad: async (input: RoadInput) => (await http.post<Road>('/roads', input)).data,

  deleteRoad: async (id: number) => (await http.delete(`/roads/${id}`)).data,
}
