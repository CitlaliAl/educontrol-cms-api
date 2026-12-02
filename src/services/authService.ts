import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import { env } from '../config/env';
import { userRepository } from '../repositories/userRepository';
import { generateId } from '../utils/crypto';
import { Errors } from '../utils/errors';
import { AuthPayload } from '../middlewares/auth';

export async function ensureBootstrapAdmin(): Promise<void> {
  if (!env.adminBootstrapEmail || !env.adminBootstrapPassword) {
    return;
  }

  const total = await userRepository.countUsers();
  if (total > 0) return;

  const passwordHash = await bcrypt.hash(env.adminBootstrapPassword, 10);
  await userRepository.create({
    user_id: generateId('usr'),
    email: env.adminBootstrapEmail,
    name: env.adminBootstrapName || 'Citlali · Administradora',
    password_hash: passwordHash,
    role: 'admin',
  });
}

export const authService = {
  async login(email: string, password: string) {
    await ensureBootstrapAdmin();

    const normalizedEmail = email.toLowerCase().trim();
    const user = await userRepository.findByEmail(normalizedEmail);
    if (!user || !user.active) {
      throw Errors.unauthorized('Credenciales inválidas');
    }

    const valid = await bcrypt.compare(password, user.password_hash);
    if (!valid) {
      throw Errors.unauthorized('Credenciales inválidas');
    }

    const payload: AuthPayload = {
      user_id: user.user_id,
      email: user.email,
      name: user.name,
      role: user.role,
    };

    const accessToken = jwt.sign(payload, env.jwtSecret, {
      expiresIn: env.jwtExpiresIn,
    });

    return {
      access_token: accessToken,
      token_type: 'Bearer',
      expires_in: env.jwtExpiresIn,
      user: payload,
    };
  },

  async getProfile(userId: string) {
    const user = await userRepository.findById(userId);
    if (!user) throw Errors.notFound('Usuario no encontrado');
    return {
      user_id: user.user_id,
      email: user.email,
      name: user.name,
      role: user.role,
    };
  },
};
