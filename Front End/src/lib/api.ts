const configuredApiUrl = import.meta.env.VITE_API_BASE_URL

export const API_BASE_URL =
  configuredApiUrl?.replace(/\/+$/, '') ?? 'http://localhost:8000/api'

export function apiUrl(path: string): string {
  return `${API_BASE_URL}/${path.replace(/^\/+/, '')}`
}
