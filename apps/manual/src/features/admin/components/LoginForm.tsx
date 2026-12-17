import { useState, type FormEvent } from 'react';
import { Button } from '@/components/ui/Button';
import { Field, inputClass } from '@/components/ui/Field';
import { Panel, PanelHead } from '@/components/ui/Panel';
import { adminApi } from '../api';
import { useAdminAuth } from '../auth';

export function LoginForm() {
  const { signIn } = useAdminAuth();
  const [token, setToken] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setBusy(true);
    try { await adminApi.check(token); signIn(token); } catch (x) { setError((x as Error).message); } finally { setBusy(false); }
  };

  return (
    <Panel className="mx-auto mt-6 max-w-sm">
      <PanelHead title="Manual editor" />
      <form onSubmit={submit} className="grid gap-3 p-4">
        <Field label="Admin token"><input type="password" className={inputClass} value={token} onChange={(e) => setToken(e.target.value)} autoFocus required /></Field>
        {error && <p className="text-bad" role="alert">{error}</p>}
        <Button variant="primary" disabled={busy}>{busy ? 'Checking…' : 'Sign in'}</Button>
      </form>
    </Panel>
  );
}
