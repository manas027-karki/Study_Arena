import { AppError } from '../../shared/errors/app-error';
import { UserModel } from '../users/user.model';
import { hashPassword, verifyPassword } from './password';
import { signAccessToken } from './token';
import type { AuthResponse, AuthenticatedUser } from './auth.types';
import type { LoginInput, RegisterInput } from './auth.schemas';

function toAuthenticatedUser(user: {
  _id: unknown;
  email: string;
  displayName: string;
  role: 'STUDENT' | 'ADMIN';
}): AuthenticatedUser {
  return {
    id: String(user._id),
    email: user.email,
    displayName: user.displayName,
    role: user.role,
  };
}

function toAuthResponse(user: {
  _id: unknown;
  email: string;
  displayName: string;
  role: 'STUDENT' | 'ADMIN';
}): AuthResponse {
  const authUser = toAuthenticatedUser(user);

  return {
    data: {
      accessToken: signAccessToken({ sub: authUser.id, role: authUser.role }),
      user: authUser,
    },
  };
}

export async function register(input: RegisterInput): Promise<AuthResponse> {
  const email = input.email.toLowerCase();
  const existing = await UserModel.findOne({ email }).select({ _id: 1 }).lean();
  if (existing !== null) {
    throw new AppError(409, 'EMAIL_ALREADY_IN_USE', 'An account with this email already exists.');
  }

  const passwordHash = await hashPassword(input.password);
  const user = await UserModel.create({
    email,
    passwordHash,
    displayName: input.displayName.trim(),
  });

  return toAuthResponse(user);
}

export async function login(input: LoginInput): Promise<AuthResponse> {
  const email = input.email.toLowerCase();
  const user = await UserModel.findOne({ email }).select('+passwordHash');

  if (user === null) {
    throw new AppError(401, 'INVALID_CREDENTIALS', 'Invalid email or password.');
  }

  const isValid = await verifyPassword(input.password, user.passwordHash);
  if (!isValid) {
    throw new AppError(401, 'INVALID_CREDENTIALS', 'Invalid email or password.');
  }

  user.lastLoginAt = new Date();
  await user.save();

  return toAuthResponse(user);
}

export async function getCurrentUser(
  userId: string,
): Promise<{ data: { user: AuthenticatedUser } }> {
  const user = await UserModel.findById(userId).lean();
  if (user === null) {
    throw new AppError(401, 'UNAUTHORIZED', 'Authentication is required.');
  }

  return {
    data: {
      user: toAuthenticatedUser(user),
    },
  };
}
