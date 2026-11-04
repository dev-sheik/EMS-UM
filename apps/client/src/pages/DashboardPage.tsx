import { Link } from 'react-router-dom';
import { MENUS, type ModuleDef } from '@ems/shared';
import { useHealth } from '../features/health/useHealth';
import { useAccess } from '../lib/access';
import { useAppSelector } from '../store';

export default function DashboardPage() {
  const user = useAppSelector((state) => state.auth.user);
  const { level } = useAccess();
  const { data, isLoading, isError } = useHealth();

  const summary = MENUS.map((menu) => ({
    menu,
    modules: (menu.modules as readonly ModuleDef[]).filter((m) => level(m.key as never) !== 'DENY'),
  })).filter((entry) => entry.modules.length > 0);

  return (
    <div className="mx-auto max-w-5xl">
      <h1 className="text-xl font-semibold">Welcome, {user?.name}</h1>
      <p className="mt-1 text-sm text-muted">Signed in as {user?.loginId}.</p>

      <div className="mt-5 grid gap-3 md:grid-cols-2">
        <section className="rounded border border-line bg-surface p-4">
          <h2 className="text-sm font-medium text-muted">Your access</h2>
          {summary.length === 0 && (
            <p className="mt-2 text-sm">No modules are assigned to you yet. Ask an administrator.</p>
          )}
          <ul className="mt-2 space-y-1 text-sm">
            {summary.map(({ menu, modules }) => (
              <li key={menu.key}>
                <Link to={`/${menu.key}/${modules[0]?.key}`} className="text-brand-2 underline">
                  {menu.name}
                </Link>
                <span className="text-muted">
                  {' '}
                  · {modules.length} of {menu.modules.length} modules
                </span>
              </li>
            ))}
          </ul>
        </section>

        <section className="rounded border border-line bg-surface p-4">
          <h2 className="text-sm font-medium text-muted">Server status</h2>
          {isLoading && <p className="mt-1">Checking…</p>}
          {isError && <p className="mt-1 text-bad">Server unreachable</p>}
          {data && (
            <dl className="mt-2 grid grid-cols-[8rem_1fr] gap-y-1 text-sm">
              <dt className="text-muted">API</dt>
              <dd>{data.status}</dd>
              <dt className="text-muted">Database</dt>
              <dd className={data.database === 'up' ? 'text-ok' : 'text-bad'}>{data.database}</dd>
              <dt className="text-muted">Server time</dt>
              <dd>{new Date(data.time).toLocaleString()}</dd>
            </dl>
          )}
        </section>
      </div>
    </div>
  );
}
