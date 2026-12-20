import mongoose, { Schema } from 'mongoose';

const BudgetSchema = new Schema(
  {
    userId: { type: Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    categoryId: { type: Schema.Types.ObjectId, ref: 'Category', required: true },
    dailyLimitPaise: { type: Number, default: null, min: 0 },
    monthlyLimitPaise: { type: Number, default: null, min: 0 },
  },
  { timestamps: true }
);

BudgetSchema.index({ userId: 1, categoryId: 1 }, { unique: true });

export const BudgetModel = mongoose.models.Budget || mongoose.model('Budget', BudgetSchema);
