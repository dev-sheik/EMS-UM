import { Outlet } from 'react-router-dom';
import { MenuBar } from './MenuBar';
import { TopBar } from './TopBar';

export function AppShell() {
  return (
    <div className="flex min-h-screen flex-col bg-bg text-fg">
      <TopBar />
      <MenuBar />
      <main className="flex-1 p-3">
        <Outlet />
      </main>
    </div>
  );
}
