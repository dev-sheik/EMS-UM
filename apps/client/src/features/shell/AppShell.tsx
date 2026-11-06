import { Outlet } from 'react-router-dom';
import { MenuBar } from './MenuBar';
import { TopBar } from './TopBar';

export function AppShell() {
  return (
    <div className="flex h-screen flex-col bg-bg text-fg">
      <TopBar />
      <MenuBar />
      <main className="relative min-h-0 flex-1 overflow-y-auto p-3">
        <Outlet />
      </main>
    </div>
  );
}
