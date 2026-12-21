import mongoose, { Schema } from 'mongoose';

const GroupSchema = new Schema(
  {
    name: { type: String, required: true, trim: true, maxlength: 80 },
    description: { type: String, trim: true, maxlength: 200, default: '' },
    category: { type: String, trim: true, maxlength: 40, default: 'General' },
    color: { type: String, trim: true, maxlength: 16, default: '' },
    createdBy: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    inviteCode: { type: String, required: true, unique: true, uppercase: true },
  },
  { timestamps: true }
);

export const GroupModel = mongoose.models.Group || mongoose.model('Group', GroupSchema);
