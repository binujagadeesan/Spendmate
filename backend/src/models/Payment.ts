import mongoose, { Schema } from 'mongoose';

const PaymentSchema = new Schema(
  {
    groupId: { type: Schema.Types.ObjectId, ref: 'Group', required: true, index: true },
    groupExpenseId: { type: Schema.Types.ObjectId, ref: 'GroupExpense', required: true, index: true },
    splitId: { type: Schema.Types.ObjectId, ref: 'ExpenseSplit', required: true, index: true },
    fromMemberId: { type: Schema.Types.ObjectId, ref: 'GroupMember', required: true },
    toMemberId: { type: Schema.Types.ObjectId, ref: 'GroupMember', required: true },
    amountPaise: { type: Number, required: true, min: 1, validate: Number.isInteger },
    method: { type: String, enum: ['Cash', 'UPI', 'Card', 'Bank Transfer'], required: true },
    referenceId: { type: String, trim: true, maxlength: 80, default: '' },
    note: { type: String, trim: true, maxlength: 200, default: '' },
    status: {
      type: String,
      enum: ['pending_verification', 'verified', 'rejected'],
      default: 'pending_verification',
    },
    idempotencyKey: { type: String, required: true, unique: true, index: true },
    recordedByUserId: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    verifiedByUserId: { type: Schema.Types.ObjectId, ref: 'User', default: null },
    verifiedAt: { type: Date, default: null },
  },
  { timestamps: true }
);

export const PaymentModel = mongoose.models.Payment || mongoose.model('Payment', PaymentSchema);
