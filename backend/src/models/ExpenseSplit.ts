import mongoose, { Schema } from 'mongoose';

const ExpenseSplitSchema = new Schema(
  {
    groupId: { type: Schema.Types.ObjectId, ref: 'Group', required: true, index: true },
    groupExpenseId: { type: Schema.Types.ObjectId, ref: 'GroupExpense', required: true, index: true },
    memberId: { type: Schema.Types.ObjectId, ref: 'GroupMember', required: true },
    sharePaise: { type: Number, required: true, min: 0, validate: Number.isInteger },
    verifiedPaidPaise: { type: Number, default: 0, min: 0, validate: Number.isInteger },
    pendingClaimPaise: { type: Number, default: 0, min: 0, validate: Number.isInteger },
    status: {
      type: String,
      enum: ['unpaid', 'pending_verification', 'partial', 'paid'],
      default: 'unpaid',
    },
  },
  { timestamps: true }
);

ExpenseSplitSchema.index({ groupExpenseId: 1, memberId: 1 }, { unique: true });

export const ExpenseSplitModel = mongoose.models.ExpenseSplit || mongoose.model('ExpenseSplit', ExpenseSplitSchema);
