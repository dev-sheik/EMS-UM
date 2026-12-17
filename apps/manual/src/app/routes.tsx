import { lazy, Suspense } from 'react';
import { Route, Routes } from 'react-router-dom';
import { Loading } from '@/components/ui/State';
import { AppShell } from './AppShell';

const HomePage = lazy(() => import('@/features/manual/pages/HomePage'));
const SectionPage = lazy(() => import('@/features/manual/pages/SectionPage'));
const ArticlePage = lazy(() => import('@/features/manual/pages/ArticlePage'));
const SearchPage = lazy(() => import('@/features/manual/pages/SearchPage'));
const DocumentsPage = lazy(() => import('@/features/documents/pages/DocumentsPage'));
const AdminPage = lazy(() => import('@/features/admin/pages/AdminPage'));

export function AppRoutes() {
  return (
    <Suspense fallback={<Loading />}>
      <Routes>
        <Route element={<AppShell />}>
          <Route index element={<HomePage />} />
          <Route path="s/:slug" element={<SectionPage />} />
          <Route path="a/:slug" element={<ArticlePage />} />
          <Route path="search" element={<SearchPage />} />
          <Route path="documents" element={<DocumentsPage />} />
          <Route path="admin" element={<AdminPage />} />
          <Route path="*" element={<div className="p-4">Page not found.</div>} />
        </Route>
      </Routes>
    </Suspense>
  );
}
