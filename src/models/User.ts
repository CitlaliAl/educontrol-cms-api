import mongoose, { Schema, Document } from 'mongoose';

export type UserRole = 'editor' | 'publisher' | 'admin';

export interface IUser extends Document {
  user_id: string;
  email: string;
  name: string;
  password_hash: string;
  role: UserRole;
  active: boolean;
  created_at: Date;
  updated_at: Date;
}

const userSchema = new Schema<IUser>(
  {
    user_id: { type: String, required: true, unique: true, index: true },
    email: { type: String, required: true, unique: true, lowercase: true, trim: true },
    name: { type: String, required: true, trim: true },
    password_hash: { type: String, required: true },
    role: { type: String, enum: ['editor', 'publisher', 'admin'], default: 'editor', required: true },
    active: { type: Boolean, default: true },
  },
  {
    timestamps: { createdAt: 'created_at', updatedAt: 'updated_at' },
    versionKey: false,
  }
);

export const UserModel = mongoose.models.User || mongoose.model<IUser>('User', userSchema);
