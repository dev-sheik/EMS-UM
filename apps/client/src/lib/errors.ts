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

export interface SplitErrors {
  /** Messages to show beside the field they belong to, by field name. */
  fields: Record<string, string>;
  /** Messages that belong to no field; show them in the box at the top. */
  general: string[];
}

/**
 * Sorts validation issues (a field path and a message) into messages for fields the screen shows (`keys`) and general
 * ones. A nested path such as "dates.0.date" belongs to the longest key it starts with ("dates"). The first message of
 * a field wins.
 */
export function splitIssues(issues: { path: string | readonly PropertyKey[]; message: string }[], keys: Iterable<string>): SplitErrors {
  const known = [...keys];
  const out: SplitErrors = { fields: {}, general: [] };
  for (const issue of issues) {
    const parts = typeof issue.path === 'string' ? (issue.path === '' ? [] : issue.path.split('.')) : issue.path.map(String);
    let key: string | undefined;
    for (let n = parts.length; n > 0 && key === undefined; n--) {
      const candidate = parts.slice(0, n).join('.');
      if (known.includes(candidate)) key = candidate;
    }
    if (key === undefined) out.general.push(issue.message);
    else out.fields[key] ??= issue.message;
  }
  return out;
}

/** Like errorLines, but puts the messages of the fields in `keys` beside those fields (see splitIssues). */
export function splitErrors(error: unknown, keys: Iterable<string>): SplitErrors {
  if (isAxiosError<ErrorBody>(error) && error.response?.data?.issues?.length) return splitIssues(error.response.data.issues, keys);
  return { fields: {}, general: errorLines(error) };
}
