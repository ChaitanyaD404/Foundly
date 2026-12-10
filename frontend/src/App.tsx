import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { AppLayout } from './components/AppLayout';
import { AuthProvider } from './context/AuthContext';
import { FoundlyProvider } from './context/FoundlyContext';
import { AuthPage } from './pages/AuthPage';
import { DashboardPage } from './pages/DashboardPage';
import { LandingPage } from './pages/LandingPage';
import { MatchCenterPage } from './pages/MatchCenterPage';
import { MyReportsPage } from './pages/MyReportsPage';
import { RecoveryCenterPage } from './pages/RecoveryCenterPage';
import { ReportPage } from './pages/ReportPage';

export function App() {
  return (
    <AuthProvider>
      <FoundlyProvider>
        <BrowserRouter>
          <Routes>
            <Route path="/" element={<LandingPage />} />
            <Route path="/auth" element={<AuthPage />} />
            <Route element={<AppLayout />}>
              <Route path="/dashboard" element={<DashboardPage />} />
              <Route path="/my-reports" element={<MyReportsPage />} />
              <Route path="/report" element={<ReportPage />} />
              <Route path="/matches" element={<MatchCenterPage />} />
              <Route path="/recovery" element={<RecoveryCenterPage />} />
            </Route>
            <Route path="*" element={<Navigate to="/" replace />} />
          </Routes>
        </BrowserRouter>
      </FoundlyProvider>
    </AuthProvider>
  );
}

export default App;
