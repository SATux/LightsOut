import { render, screen } from '@testing-library/react'
import App from './App'

describe('App', () => {
  it('renders the app shell with navigation', () => {
    render(<App />)
    expect(screen.getByRole('banner')).toBeInTheDocument()
    expect(screen.getByText('F1 Dashboard')).toBeInTheDocument()
  })

  it('displays navigation links', () => {
    render(<App />)
    const nav = screen.getByRole('navigation', { name: 'Main navigation' })
    expect(nav).toBeInTheDocument()
    // Check nav labels are present within the navigation
    const navLinks = screen.getAllByRole('link')
    const linkTexts = navLinks.map((link) => link.textContent)
    expect(linkTexts).toEqual(
      expect.arrayContaining(['🏎Live', '📅Sessions', '📊Telemetry', '🔧Strategy', '⚙️Settings', '🛠Admin'])
    )
  })

  it('has a skip-to-content link', () => {
    render(<App />)
    const skipLink = screen.getByText('Skip to content')
    expect(skipLink).toBeInTheDocument()
    expect(skipLink).toHaveAttribute('href', '#main-content')
  })

  it('has a theme toggle button', () => {
    render(<App />)
    expect(screen.getByLabelText(/switch to .* theme/i)).toBeInTheDocument()
  })

  it('redirects to /live by default', () => {
    render(<App />)
    expect(screen.getByText('Live Session')).toBeInTheDocument()
  })
})
