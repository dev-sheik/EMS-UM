import { useEffect, type ReactNode } from 'react';
import { refreshSession, setAuthLostHandler } from '../../lib/api';
import { useAppDispatch } from '../../store';
import { signedIn, signedOut } from '../../store/authSlice';

/** On page load, restores the session from the refresh cookie; also reacts to a lost session. */
export function AuthBootstrap({ children }: { children: ReactNode }) {
  const dispatch = useAppDispatch();

  useEffect(() => {
    setAuthLostHandler(() => dispatch(signedOut()));
    let cancelled = false;
    void refreshSession().then((session) => {
      if (cancelled) return;
      dispatch(session ? signedIn(session.user) : signedOut());
    });
    return () => {
      cancelled = true;
    };
  }, [dispatch]);

  return children;
}
