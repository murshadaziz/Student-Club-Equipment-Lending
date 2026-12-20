const mongoose = require('mongoose');
const { REPORT_SEVERITIES, REPORT_STATUSES } = require('../utils/itemStatus');

const damageReportSchema = new mongoose.Schema(
  {
    item: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Item',
      required: true,
    },
    reporter: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
    },
    reservation: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Reservation',
      default: null,
    },
    description: {
      type: String,
      required: true,
      trim: true,
      minlength: 10,
      maxlength: 500,
    },
    severity: {
      type: String,
      required: true,
      enum: REPORT_SEVERITIES,
    },
    status: {
      type: String,
      required: true,
      enum: REPORT_STATUSES,
      default: 'open',
    },
    resolvedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      default: null,
    },
    resolvedAt: {
      type: Date,
      default: null,
    },
    resolutionNote: {
      type: String,
      trim: true,
      maxlength: 200,
      default: null,
    },
  },
  {
    timestamps: true,
    strict: true,
    collection: 'damageReports',
  }
);

damageReportSchema.index({ item: 1, status: 1, severity: 1 });
damageReportSchema.index({ reporter: 1 });

const DamageReport = mongoose.model('DamageReport', damageReportSchema);

module.exports = { DamageReport };
