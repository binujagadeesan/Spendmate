import mongoose, { Schema } from 'mongoose';

const GroupExpenseSchema = new Schema(
  {
    groupId: { type: Schema.Types.ObjectId, ref: 'Group', required: true, index: true },
    paidByMemberId: { type: Schema.Types.ObjectId, ref: 'GroupMember', required: true },
    createdByUserId: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    title: { type: String, required: true, trim: true, maxlength: 100 },
    description: { type: String, trim: true, maxlength: 240, default: '' },
    amountPaise: { type: Number, required: true, min: 1, validate: Number.isInteger },
    date: { type: String, required: true, match: /^\d{4}-\d{2}-\d{2}$/ },
    splitType: { type: String, enum: ['equal', 'custom'], default: 'equal' },
  },
  { timestamps: true }
);

export const GroupExpenseModel = mongoose.models.GroupExpense || mongoose.model('GroupExpense', GroupExpenseSchema);
