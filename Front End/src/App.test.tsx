import { render, screen } from '@testing-library/react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { MemoryRouter } from 'react-router-dom'
import { describe, expect, it } from 'vitest'
import App from './App'

describe('App', () => {
  it('renders the event booking starter page and API documentation link', () => {
    render(
      <QueryClientProvider client={new QueryClient()}>
        <MemoryRouter>
          <App />
        </MemoryRouter>
      </QueryClientProvider>,
    )

    expect(
      screen.getByRole('heading', { name: 'Your next great event starts here.' }),
    ).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'API documentation' })).toHaveAttribute(
      'href',
      'http://localhost:8000/api/docs/',
    )
  })
})
