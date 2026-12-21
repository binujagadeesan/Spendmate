import mongoose, { Schema } from 'mongoose';

const CategorySchema = new Schema(
  {
    userId: { type: Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    name: { type: String, required: true, trim: true, maxlength: 60 },
    color: { type: String, default: '#059669' },
    icon: { type: String, trim: true, maxlength: 16, default: '' },
    isDefault: { type: Boolean, default: false },
  },
  { timestamps: true }
);

CategorySchema.index({ userId: 1, name: 1 }, { unique: true });

export const CategoryModel = mongoose.models.Category || mongoose.model('Category', CategorySchema);
