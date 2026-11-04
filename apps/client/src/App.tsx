import { Route, Routes } from 'react-router-dom';
import { RequireAuth } from './features/auth/RequireAuth';
import ModulePage, { NotFoundPage } from './features/modules/ModulePage';
import { AppShell } from './features/shell/AppShell';
import DashboardPage from './pages/DashboardPage';
import LoginPage from './pages/LoginPage';

export default function App() {
  return (
    <Routes>
      <Route path="/login" element={<LoginPage />} />
      <Route element={<RequireAuth />}>
        <Route element={<AppShell />}>
          <Route index element={<DashboardPage />} />
          <Route path=":menuKey/:moduleKey" element={<ModulePage />} />
          <Route path="*" element={<NotFoundPage />} />
        </Route>
      </Route>
    </Routes>
  );
}
