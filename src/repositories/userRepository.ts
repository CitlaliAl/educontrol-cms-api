import { IUser, UserModel, UserRole } from '../models/User';

export const userRepository = {
  async countUsers(): Promise<number> {
    return UserModel.countDocuments();
  },

  async findByEmail(email: string): Promise<IUser | null> {
    return UserModel.findOne({ email: email.toLowerCase().trim() });
  },

  async findById(userId: string): Promise<IUser | null> {
    return UserModel.findOne({ user_id: userId });
  },

  async create(input: {
    user_id: string;
    email: string;
    name: string;
    password_hash: string;
    role: UserRole;
  }): Promise<IUser> {
    return UserModel.create({
      ...input,
      email: input.email.toLowerCase().trim(),
    });
  },
};
