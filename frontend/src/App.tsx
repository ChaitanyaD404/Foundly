import { lazy, Suspense } from 'react';
import { MotionConfig } from 'framer-motion';
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { AppLayout } from './components/AppLayout';
import { AuthProvider } from './context/AuthContext';
import { FoundlyProvider } from './context/FoundlyContext';
import { LandingPage } from './pages/LandingPage';

const AssistantPage = lazy(() => import('./pages/AssistantPage').then(({ AssistantPage }) => ({ default: AssistantPage })));
const AuthPage = lazy(() => import('./pages/AuthPage').then(({ AuthPage }) => ({ default: AuthPage })));
const DashboardPage = lazy(() => import('./pages/DashboardPage').then(({ DashboardPage }) => ({ default: DashboardPage })));
const MatchCenterPage = lazy(() => import('./pages/MatchCenterPage').then(({ MatchCenterPage }) => ({ default: MatchCenterPage })));
const MyReportsPage = lazy(() => import('./pages/MyReportsPage').then(({ MyReportsPage }) => ({ default: MyReportsPage })));
const RecoveryCenterPage = lazy(() => import('./pages/RecoveryCenterPage').then(({ RecoveryCenterPage }) => ({ default: RecoveryCenterPage })));
const ReportPage = lazy(() => import('./pages/ReportPage').then(({ ReportPage }) => ({ default: ReportPage })));

export function App() {
  return (
    <AuthProvider>
      <FoundlyProvider>
        <MotionConfig reducedMotion="user">
          <BrowserRouter>
            <Suspense fallback={<p role="status" className="p-8">Loading Foundly…</p>}>
              <Routes>
                <Route path="/" element={<LandingPage />} />
                <Route path="/assistant" element={<AssistantPage />} />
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
            </Suspense>
          </BrowserRouter>
        </MotionConfig>
      </FoundlyProvider>
    </AuthProvider>
  );
}

export default App;
