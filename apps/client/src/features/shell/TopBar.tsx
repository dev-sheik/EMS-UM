import { logout } from '../auth/authApi';
import { AppearanceMenu } from './AppearanceMenu';
import { useAppDispatch, useAppSelector } from '../../store';
import { signedOut } from '../../store/authSlice';

export function TopBar() {
  const dispatch = useAppDispatch();
  const user = useAppSelector((state) => state.auth.user);

  const onSignOut = async () => {
    await logout().catch(() => undefined);
    dispatch(signedOut());
  };

  return (
    <header className="flex items-center gap-3.5 bg-brand px-4 py-2.5 text-brand-fg">
      <div
        aria-hidden="true"
        className="grid size-[34px] shrink-0 place-items-center rounded bg-[hsl(var(--ah)_92%_52%)] font-mono text-[13px] text-[hsl(var(--h)_40%_12%)]"
      >
        EMS
      </div>
      <div className="min-w-0">
        <b className="block text-base font-semibold">Examination Management System</b>
      </div>
      <div className="flex-1" />
      <div className="flex items-center gap-2.5 text-[13px]">
        <span className="hidden sm:inline">{user?.name}</span>
        <AppearanceMenu />
        <button
          type="button"
          onClick={onSignOut}
          className="rounded border border-brand-fg/45 px-2.5 py-1 hover:bg-white/10"
        >
          Sign out
        </button>
      </div>
    </header>
  );
}
