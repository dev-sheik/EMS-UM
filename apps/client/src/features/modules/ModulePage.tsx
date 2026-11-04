import { Suspense } from 'react';
import { Link, useParams } from 'react-router-dom';
import { MODULE_BY_KEY } from '@ems/shared';
import { useAccess } from '../../lib/access';
import { getScreen } from './screens';

function Message({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <div className="mx-auto mt-10 max-w-lg rounded border border-line bg-surface p-6">
      <h1 className="text-lg font-semibold">{title}</h1>
      <p className="mt-2 text-muted">{children}</p>
      <Link to="/" className="mt-4 inline-block text-brand-2 underline">
        Back to home
      </Link>
    </div>
  );
}

export function NotFoundPage() {
  return <Message title="Page not found">There is nothing at this address.</Message>;
}

/** Resolves /:menu/:module against the catalog, checks access, then shows the screen. */
export default function ModulePage() {
  const { menuKey, moduleKey } = useParams();
  const { level } = useAccess();
  const mod = moduleKey ? MODULE_BY_KEY.get(moduleKey) : undefined;

  if (!mod || mod.menuKey !== menuKey) return <NotFoundPage />;
  if (level(mod.key) === 'DENY') {
    return <Message title="No access">You do not have access to {mod.name}. Ask an administrator if you need it.</Message>;
  }

  const Screen = getScreen(mod.key);
  if (!Screen) {
    return (
      <Message title={mod.name}>
        This module is planned but not built yet.
      </Message>
    );
  }
  return (
    <Suspense fallback={<p className="p-4 text-muted">Loading…</p>}>
      <Screen />
    </Suspense>
  );
}
