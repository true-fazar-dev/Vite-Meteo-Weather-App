import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { vi, describe, it, expect, beforeEach } from 'vitest'
import '@testing-library/jest-dom/vitest'
import App from './App'

const mockWeather = {
  data: {
    city: { name: 'London' },
    list: [
      {
        dt_txt: '2026-11-26 12:00:00',
        main: { temp: 12, temp_min: 11, temp_max:12, feels_like:11 },
        weather: [{ main: 'Clouds', description: 'scattered clouds' }],
      },
    ],
  },
}

describe('Main App testing', () => {
  beforeEach(() => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue({
        ok: true,
        json: async () => mockWeather,
      })
    )
  })
  afterEach(()=>{
    vi.unstubAllGlobals()
  })

  it('should render first location city', async () => {
    
    render(<App />)

    const input = await screen.findByText('Search')
    expect(input).toBeInTheDocument()
    
 
  })
  it('testing input city into a form', async () => {
    const user = userEvent.setup()
    render(<App/>)

    const input = await screen.findByLabelText(/search/i)

    await user.type(input, 'jakarta')

    expect(input).toHaveValue('jakarta')
  
  })
})