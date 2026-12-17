import { createContext, useContext, useState, type ReactNode } from 'react';

const KEY = 'ems-manual-admin-token';
interface AuthValue { token: string; signIn: (t: string) => void; signOut: () => void }
const Ctx = createContext<AuthValue | null>(null);

/** Keeps the editor token for this browser tab only (sessionStorage), never in the bundle. */
export function AdminAuthProvider({ children }: { children: ReactNode }) {
  const [token, setToken] = useState(() => sessionStorage.getItem(KEY) ?? '');
  const signIn = (t: string) => { sessionStorage.setItem(KEY, t); setToken(t); };
  const signOut = () => { sessionStorage.removeItem(KEY); setToken(''); };
  return <Ctx.Provider value={{ token, signIn, signOut }}>{children}</Ctx.Provider>;
}

export function useAdminAuth() {
  const v = useContext(Ctx);
  if (!v) throw new Error('useAdminAuth must be used inside AdminAuthProvider');
  return v;
}
