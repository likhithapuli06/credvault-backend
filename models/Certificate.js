import mongoose from 'mongoose';

const certificateSchema = new mongoose.Schema(
  {
    certificateId: {
      type: String,
      required: true,
      unique: true,
      trim: true,
      uppercase: true,
    },
    applicationId: {
      type: String,
      required: true,
      unique: true,
      trim: true,
      uppercase: true,
    },
    issuedOn: {
      type: Date,
      default: Date.now,
    },
    status: {
      type: String,
      required: true,
      enum: ['Valid', 'Revoked'],
      default: 'Valid',
    },
    revokedAt: {
      type: Date,
      default: null,
    },
  },
  {
    versionKey: false,
  }
);

const Certificate = mongoose.model('Certificate', certificateSchema);

export default Certificate;
