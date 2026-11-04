import type { Request } from 'express';

export interface AuthUser {
  id: number;
  loginId: string;
}

export type AuthedRequest = Request & { user?: AuthUser };
