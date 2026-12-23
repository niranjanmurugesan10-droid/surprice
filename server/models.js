import mongoose from 'mongoose'
const { Schema, model } = mongoose

export const User = model('User', new Schema({
  email: { type: String, required: true, unique: true, lowercase: true, trim: true },
  password: { type: String, required: true },
  whatsapp: { type: String, trim: true },
  role: { type: String, enum: ['user', 'admin'], default: 'user' }
}, { timestamps: true }))

export const Surprise = model('Surprise', new Schema({
  user: { type: Schema.Types.ObjectId, ref: 'User', required: true },
  slug: { type: String, unique: true, sparse: true },
  config: { type: Schema.Types.Mixed, required: true },
  status: { type: String, enum: ['draft', 'pending', 'approved', 'submitted', 'revoked'], default: 'draft' }
}, { timestamps: true }))

export const PinAttempt = model('PinAttempt', new Schema({
  key: { type: String, required: true, unique: true },
  attempts: { type: Number, min: 0 },
  expiresAt: { type: Date, required: true, expires: 0 }
}))
