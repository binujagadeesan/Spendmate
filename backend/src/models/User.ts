import mongoose, { Schema } from 'mongoose';

const UserSchema = new Schema(
  {
    name: { type: String, required: true, trim: true, maxlength: 100 },
    email: { type: String, required: true, unique: true, lowercase: true, trim: true, index: true },
    mobile: { type: String, trim: true, default: '', maxlength: 20, index: true },
    passwordHash: { type: String, required: true },
    currency: { type: String, default: 'INR' },
    theme: { type: String, enum: ['light', 'dark'], default: 'light' },
    hiddenDefaultCategories: { type: [String], default: [] },
    lastLoginAt: { type: Date, default: null },
    loginDates: { type: [String], default: [] },
    resetTokenHash: { type: String, default: null },
    resetTokenExpiresAt: { type: Date, default: null },
  },
  { timestamps: true }
);

export const UserModel = mongoose.models.User || mongoose.model('User', UserSchema);
