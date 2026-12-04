const configured = import.meta.env.VITE_API_BASE_URL as string | undefined

/** Base URL of the REST API, e.g. http://localhost:8000/api */
export const API_BASE_URL = (configured ?? 'http://localhost:8000/api').replace(/\/+$/, '')
export const API_DOCS_URL = `${API_BASE_URL}/docs/`
