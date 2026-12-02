import { NextFunction, Request, Response } from 'express';
import { z } from 'zod';
import { authService } from '../services/authService';

const loginSchema = z.object({
  email: z.string().email('Correo electrónico inválido'),
  password: z.string().min(1, 'Contraseña obligatoria'),
});

export const authController = {
  async login(req: Request, res: Response, next: NextFunction) {
    try {
      const { email, password } = loginSchema.parse(req.body);
      const result = await authService.login(email, password);
      res.status(200).json(result);
    } catch (error) {
      next(error);
    }
  },

  async me(req: Request, res: Response, next: NextFunction) {
    try {
      const profile = await authService.getProfile(req.user!.user_id);
      res.status(200).json({ user: profile });
    } catch (error) {
      next(error);
    }
  },
};
