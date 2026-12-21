const mongoose = require('mongoose');

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const STUDENT_ID_RE = /^\d{6}$/;

const userSchema = new mongoose.Schema(
  {
    name: {
      type: String,
      required: true,
      trim: true,
      minlength: 2,
      maxlength: 80,
    },
    email: {
      type: String,
      required: true,
      unique: true,
      lowercase: true,
      trim: true,
      maxlength: 120,
      match: EMAIL_RE,
    },
    studentId: {
      type: String,
      required: true,
      unique: true,
      trim: true,
      match: STUDENT_ID_RE,
    },
    passwordHash: {
      type: String,
      required: true,
      select: false,
    },
    role: {
      type: String,
      required: true,
      enum: ['member', 'manager'],
      default: 'member',
    },
  },
  {
    timestamps: true,
    strict: true,
  }
);

function publicUser(user) {
  return {
    id: String(user._id),
    name: user.name,
    email: user.email,
    studentId: user.studentId,
    role: user.role,
  };
}

const User = mongoose.model('User', userSchema);

module.exports = { User, publicUser, EMAIL_RE, STUDENT_ID_RE };
