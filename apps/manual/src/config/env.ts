export const env = {
  apiBase: (import.meta.env.VITE_API_BASE as string | undefined) ?? '/api',
  appName: 'EMS User Manual',
} as const;
