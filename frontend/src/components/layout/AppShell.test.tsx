import { render, screen, fireEvent } from '@testing-library/react'
import { MemoryRouter } from 'react-router'
import { AppShell } from './AppShell'

function renderAppShell(initialRoute = '/live') {
  return render(
    <MemoryRouter initialEntries={[initialRoute]}>
      <AppShell />
    </MemoryRouter>
  )
}

describe('AppShell', () => {
  it('renders the header with title', () => {
    renderAppShell()
    expect(screen.getByText('F1 Dashboard')).toBeInTheDocument()
  })

  it('renders all navigation items', () => {
    renderAppShell()
    expect(screen.getByText('Live')).toBeInTheDocument()
    expect(screen.getByText('Sessions')).toBeInTheDocument()
    expect(screen.getByText('Telemetry')).toBeInTheDocument()
    expect(screen.getByText('Strategy')).toBeInTheDocument()
    expect(screen.getByText('Settings')).toBeInTheDocument()
    expect(screen.getByText('Admin')).toBeInTheDocument()
  })

  it('has accessible navigation landmark', () => {
    renderAppShell()
    expect(screen.getByRole('navigation', { name: /main navigation/i })).toBeInTheDocument()
  })

  it('has a skip-to-content link', () => {
    renderAppShell()
    const skipLink = screen.getByText('Skip to content')
    expect(skipLink).toHaveAttribute('href', '#main-content')
  })

  it('has a main content region', () => {
    renderAppShell()
    expect(screen.getByRole('main')).toBeInTheDocument()
    expect(screen.getByRole('main')).toHaveAttribute('id', 'main-content')
  })

  it('toggles theme on button click', () => {
    renderAppShell()
    const themeBtn = screen.getByLabelText(/switch to light theme/i)
    expect(document.documentElement.getAttribute('data-theme')).toBe('dark')

    fireEvent.click(themeBtn)
    expect(document.documentElement.getAttribute('data-theme')).toBe('light')
    expect(screen.getByLabelText(/switch to dark theme/i)).toBeInTheDocument()
  })

  it('toggles sidebar on mobile menu button click', () => {
    renderAppShell()
    const menuBtn = screen.getByLabelText(/open navigation menu/i)
    fireEvent.click(menuBtn)
    expect(screen.getByLabelText(/close navigation menu/i)).toBeInTheDocument()

    const nav = screen.getByRole('navigation', { name: /main navigation/i })
    expect(nav).toHaveClass('sidebar--open')
  })

  it('closes sidebar on Escape key', () => {
    renderAppShell()
    const menuBtn = screen.getByLabelText(/open navigation menu/i)
    fireEvent.click(menuBtn)

    const appShell = screen.getByRole('navigation', { name: /main navigation/i }).closest('.app-shell')!
    fireEvent.keyDown(appShell, { key: 'Escape' })

    const nav = screen.getByRole('navigation', { name: /main navigation/i })
    expect(nav).not.toHaveClass('sidebar--open')
  })
})
