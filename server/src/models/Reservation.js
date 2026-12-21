const mongoose = require('mongoose');
const { DATE_RE } = require('../utils/dates');
const { CONDITIONS, RES_STATUSES } = require('../utils/itemStatus');

const returnChecklistSchema = new mongoose.Schema(
  {
    items: {
      type: [Boolean],
      required: true,
      validate: {
        validator: (arr) => Array.isArray(arr) && arr.length === 4 && arr.every((v) => typeof v === 'boolean'),
        message: 'Checklist must contain exactly four yes/no answers.',
      },
    },
    conditionAfter: {
      type: String,
      required: true,
      enum: CONDITIONS,
    },
  },
  { _id: false, strict: true }
);

const reservationSchema = new mongoose.Schema(
  {
    item: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Item',
      required: true,
    },
    user: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
    },
    startDate: {
      type: String,
      required: true,
      match: DATE_RE,
    },
    endDate: {
      type: String,
      required: true,
      match: DATE_RE,
      validate: {
        validator(value) {
          if (!this.startDate || typeof value !== 'string') return true;
          return value >= this.startDate;
        },
        message: 'End date must be on or after the start date.',
      },
    },
    purpose: {
      type: String,
      required: true,
      trim: true,
      minlength: 5,
      maxlength: 200,
    },
    status: {
      type: String,
      required: true,
      enum: RES_STATUSES,
      default: 'pending',
    },
    returnedAt: {
      type: Date,
      default: null,
    },
    returnChecklist: {
      type: returnChecklistSchema,
      default: undefined,
    },
  },
  {
    timestamps: true,
    strict: true,
  }
);

reservationSchema.index({ item: 1, status: 1 });
reservationSchema.index({ user: 1 });

const Reservation = mongoose.model('Reservation', reservationSchema);

module.exports = { Reservation };
