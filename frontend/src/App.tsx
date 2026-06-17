import { BrowserRouter, Routes, Route, Navigate } from 'react-router'
import { AppShell } from './components/layout/AppShell'
import { LivePage } from './components/pages/LivePage'
import { SessionsPage } from './components/pages/SessionsPage'
import { TelemetryPage } from './components/pages/TelemetryPage'
import { StrategyPage } from './components/pages/StrategyPage'
import { SettingsPage } from './components/pages/SettingsPage'
import { AdminPage } from './components/pages/AdminPage'

function App() {
  return (
    <BrowserRouter>
      <Routes>
        <Route element={<AppShell />}>
          <Route index element={<Navigate to="/live" replace />} />
          <Route path="live" element={<LivePage />} />
          <Route path="sessions" element={<SessionsPage />} />
          <Route path="telemetry" element={<TelemetryPage />} />
          <Route path="strategy" element={<StrategyPage />} />
          <Route path="settings" element={<SettingsPage />} />
          <Route path="admin" element={<AdminPage />} />
          <Route path="*" element={<Navigate to="/live" replace />} />
        </Route>
      </Routes>
    </BrowserRouter>
  )
}

export default App
