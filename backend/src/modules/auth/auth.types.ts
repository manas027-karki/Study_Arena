export type AuthRole = 'STUDENT' | 'ADMIN';

export type AuthTokenPayload = Readonly<{
  sub: string;
  role: AuthRole;
}>;

export type AuthenticatedUser = Readonly<{
  id: string;
  email: string;
  displayName: string;
  role: AuthRole;
}>;

export type AuthResponse = Readonly<{
  data: Readonly<{
    accessToken: string;
    user: AuthenticatedUser;
  }>;
}>;
