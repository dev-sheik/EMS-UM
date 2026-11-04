import { useState, type FormEvent } from 'react';
import { Navigate } from 'react-router-dom';
import { useMutation } from '@tanstack/react-query';
import { isAxiosError } from 'axios';
import { login } from '../features/auth/authApi';
import { useAppDispatch, useAppSelector } from '../store';
import { signedIn } from '../store/authSlice';

function errorMessage(error: unknown): string {
  if (isAxiosError(error)) {
    if (error.response?.status === 401) return 'Invalid login ID or password.';
    if (error.response?.status === 429) return 'Too many failed attempts. Try again later.';
    if (!error.response) return 'Cannot reach the server.';
  }
  return 'Sign-in failed. Please try again.';
}

export default function LoginPage() {
  const dispatch = useAppDispatch();
  const status = useAppSelector((state) => state.auth.status);
  const [loginId, setLoginId] = useState('');
  const [password, setPassword] = useState('');

  const mutation = useMutation({
    mutationFn: login,
    onSuccess: (session) => dispatch(signedIn(session.user)),
  });

  if (status === 'authenticated') return <Navigate to="/" replace />;

  const onSubmit = (event: FormEvent) => {
    event.preventDefault();
    mutation.mutate({ loginId, password });
  };

  return (
    <main className="grid min-h-screen place-items-center bg-bg px-4">
      <form
        onSubmit={onSubmit}
        className="w-full max-w-sm rounded border border-line bg-surface p-6 shadow-sm"
      >
        <h1 className="text-xl font-semibold">Examination Management System</h1>
        <p className="mt-1 text-sm text-muted">Sign in to continue</p>

        <label className="mt-6 block text-sm font-medium" htmlFor="loginId">
          Login ID
        </label>
        <input
          id="loginId"
          autoComplete="username"
          autoFocus
          value={loginId}
          onChange={(e) => setLoginId(e.target.value)}
          className="mt-1 w-full rounded border border-line bg-surface px-3 py-2 text-sm"
        />

        <label className="mt-4 block text-sm font-medium" htmlFor="password">
          Password
        </label>
        <input
          id="password"
          type="password"
          autoComplete="current-password"
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          className="mt-1 w-full rounded border border-line bg-surface px-3 py-2 text-sm"
        />

        {mutation.isError && (
          <p role="alert" className="mt-4 text-sm text-bad">
            {errorMessage(mutation.error)}
          </p>
        )}

        <button
          type="submit"
          disabled={mutation.isPending || !loginId || !password}
          className="mt-6 w-full rounded bg-brand px-3 py-2 text-sm font-medium text-brand-fg hover:bg-brand-2 disabled:opacity-50"
        >
          {mutation.isPending ? 'Signing in…' : 'Sign in'}
        </button>
      </form>
    </main>
  );
}
