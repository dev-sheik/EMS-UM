import { loginResponseSchema, type LoginRequest, type LoginResponse } from '@ems/shared';
import { api, setAccessToken } from '../../lib/api';

export async function login(body: LoginRequest): Promise<LoginResponse> {
  const response = await api.post('/auth/login', body);
  const session = loginResponseSchema.parse(response.data);
  setAccessToken(session.accessToken);
  return session;
}

export async function logout(): Promise<void> {
  try {
    await api.post('/auth/logout');
  } finally {
    setAccessToken(null);
  }
}
