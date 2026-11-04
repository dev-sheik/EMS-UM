import { isAxiosError } from 'axios';

interface ErrorBody {
  message?: string | string[];
  issues?: { path: string; message: string }[];
}

/** Turns a failed request into short lines a screen can show. */
export function errorLines(error: unknown): string[] {
  if (!isAxiosError<ErrorBody>(error)) return ['Something went wrong. Please try again.'];
  if (!error.response) return ['Cannot reach the server.'];
  const { status, data } = error.response;
  if (data?.issues?.length) return data.issues.map((i) => i.message);
  if (status === 403) return ['You do not have access to do this.'];
  const message = data?.message;
  if (Array.isArray(message)) return message;
  return [message ?? 'Something went wrong. Please try again.'];
}
