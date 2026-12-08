const API_BASE = import.meta.env.VITE_API_URL ?? 'http://localhost:4000/api/v1';

type ApiError = { error?: { code?: string; message?: string } };

async function request<T>(path: string, options: RequestInit = {}, token?: string): Promise<T> {
  const headers = new Headers(options.headers);
  headers.set('Content-Type', 'application/json');
  if (token) headers.set('Authorization', `Bearer ${token}`);

  const response = await fetch(`${API_BASE}${path}`, { ...options, headers });
  const data = (await response.json().catch(() => ({}))) as T & ApiError;
  if (!response.ok) {
    const message = data.error?.message ?? 'Request failed.';
    throw new Error(message);
  }
  return data;
}

export type AuthUser = {
  id: string;
  email: string;
  displayName: string;
  role: 'STUDENT' | 'ADMIN';
};
export type AuthResponse = { data: { accessToken: string; user: AuthUser } };
export type RoomResponse = {
  data: {
    room: {
      code: string;
      status: string;
      members: Array<{ userId: string; displayNameSnapshot: string; isReady: boolean }>;
      hostId: string;
      config: { subjectName: string; questionCount: number; timePerQuestionSec: number };
    };
  };
};

export const api = {
  register: (body: { email: string; password: string; displayName: string }) =>
    request<AuthResponse>('/auth/register', { method: 'POST', body: JSON.stringify(body) }),
  login: (body: { email: string; password: string }) =>
    request<AuthResponse>('/auth/login', { method: 'POST', body: JSON.stringify(body) }),
  me: (token: string) => request<{ data: { user: AuthUser } }>('/auth/me', {}, token),
  listSubjects: (token: string) =>
    request<{
      data: {
        subjects: Array<{
          _id: string;
          name: string;
          slug: string;
          topics: Array<{ _id: string; name: string; slug: string; isActive: boolean }>;
        }>;
      };
    }>('/subjects', {}, token),
  createRoom: (token: string, body: unknown) =>
    request<RoomResponse>('/rooms', { method: 'POST', body: JSON.stringify(body) }, token),
  joinRoom: (token: string, code: string) =>
    request<RoomResponse>('/rooms/join', { method: 'POST', body: JSON.stringify({ code }) }, token),
  getRoom: (token: string, code: string) =>
    request<RoomResponse>(`/rooms/${encodeURIComponent(code)}`, {}, token),
};
