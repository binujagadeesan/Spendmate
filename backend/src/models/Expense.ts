import mongoose, { Schema } from 'mongoose';

const ExpenseSchema = new Schema(
  {
    userId: { type: Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    categoryId: { type: Schema.Types.ObjectId, ref: 'Category', required: true },
    amountPaise: { type: Number, required: true, min: 1, validate: Number.isInteger },
    date: { type: String, required: true, match: /^\d{4}-\d{2}-\d{2}$/, index: true },
    description: { type: String, trim: true, maxlength: 240, default: '' },
    paymentMethod: { type: String, enum: ['Cash', 'UPI', 'Card'], required: true },
  },
  { timestamps: true }
);

ExpenseSchema.index({ userId: 1, date: 1 });

export const ExpenseModel = mongoose.models.Expense || mongoose.model('Expense', ExpenseSchema);
