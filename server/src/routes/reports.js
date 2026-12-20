const express = require('express');
const { z } = require('zod');
const { Item } = require('../models/Item');
const { Reservation } = require('../models/Reservation');
const { DamageReport } = require('../models/DamageReport');
const { ApiError, asyncHandler, methodNotAllowed } = require('../middleware/errorHandler');
const { validateObjectIdParam, isValidObjectId } = require('../middleware/validate');
const { requireRole } = require('../middleware/requireRole');
const { CONDITIONS, REPORT_SEVERITIES, REPORT_STATUSES } = require('../utils/itemStatus');

const resolveSchema = z.object({
  resolutionNote: z.string()
    .trim()
    .max(200, 'Resolution note must be 200 characters or fewer.')
    .optional(),
  conditionAfter: z.enum(CONDITIONS, {
    errorMap: () => ({ message: 'Choose a valid condition.' }),
  }).optional(),
}).strip();

function shapeReport(doc) {
  const item = doc.item && typeof doc.item === 'object' ? doc.item : null;
  const reporter = doc.reporter && typeof doc.reporter === 'object' ? doc.reporter : null;
  const resolvedBy = doc.resolvedBy && typeof doc.resolvedBy === 'object' ? doc.resolvedBy : null;

  return {
    id: String(doc._id),
    itemId: item && item._id ? String(item._id) : String(doc.item),
    itemName: item ? item.name : undefined,
    itemCondition: item ? item.condition : undefined,
    reporterId: reporter && reporter._id ? String(reporter._id) : String(doc.reporter),
    reporterName: reporter ? reporter.name : undefined,
    reporterStudentId: reporter ? reporter.studentId : undefined,
    reservationId: doc.reservation ? String(doc.reservation) : null,
    description: doc.description,
    severity: doc.severity,
    status: doc.status,
    resolvedByName: resolvedBy ? resolvedBy.name : null,
    resolvedAt: doc.resolvedAt || null,
    resolutionNote: doc.resolutionNote || null,
    createdAt: doc.createdAt || null,
  };
}

async function getReportView(id) {
  const doc = await DamageReport.findById(id)
    .populate('item', 'name category condition')
    .populate('reporter', 'name studentId')
    .populate('resolvedBy', 'name')
    .lean();
  return doc ? shapeReport(doc) : null;
}

function createReportsRouter(auth) {
  const router = express.Router();

  router.use(auth.requireAuth);

  router.route('/')
    .get(
      asyncHandler(async (req, res) => {
        const status = typeof req.query.status === 'string' ? req.query.status : '';
        const severity = typeof req.query.severity === 'string' ? req.query.severity : '';

        const errors = {};
        if (status !== '' && !REPORT_STATUSES.includes(status)) {
          errors.status = 'Unknown status filter.';
        }
        if (severity !== '' && !REPORT_SEVERITIES.includes(severity)) {
          errors.severity = 'Unknown severity filter.';
        }
        if (Object.keys(errors).length > 0) {
          throw new ApiError(422, 'Invalid filter.', 'validation', errors);
        }

        const filter = {};
        if (req.user.role !== 'manager') {
          filter.reporter = req.user._id;
        }
        if (status !== '') {
          filter.status = status;
        }
        if (severity !== '') {
          filter.severity = severity;
        }

        const docs = await DamageReport.find(filter)
          .populate('item', 'name category condition')
          .populate('reporter', 'name studentId')
          .populate('resolvedBy', 'name')
          .sort({ status: 1, createdAt: -1 })
          .lean();

        const reports = docs.map(shapeReport);
        res.status(200).json({ reports, count: reports.length });
      })
    )
    .post(
      asyncHandler(async (req, res) => {
        const body = req.body ?? {};
        const errors = {};

        if (!isValidObjectId(body.itemId)) {
          errors.itemId = 'Choose an item.';
        }

        const description = typeof body.description === 'string' ? body.description.trim() : '';
        if (description.length < 10 || description.length > 500) {
          errors.description = 'Describe the problem in 10 to 500 characters.';
        }

        if (!REPORT_SEVERITIES.includes(body.severity)) {
          errors.severity = 'Severity must be minor or major.';
        }

        let reservationId = null;
        if (body.reservationId !== undefined && body.reservationId !== null && body.reservationId !== '') {
          if (!isValidObjectId(body.reservationId)) {
            errors.reservationId = 'Invalid reservation.';
          } else {
            reservationId = body.reservationId;
          }
        }

        if (Object.keys(errors).length > 0) {
          throw new ApiError(422, 'Please fix the highlighted fields.', 'validation', errors);
        }

        const item = await Item.findById(body.itemId).lean();
        if (!item) {
          throw new ApiError(404, 'Item not found.', 'not_found');
        }

        if (reservationId) {
          const reservation = await Reservation.findById(reservationId).lean();
          if (!reservation) {
            throw new ApiError(404, 'Reservation not found.', 'not_found');
          }
          if (String(reservation.user) !== String(req.user._id)) {
            throw new ApiError(403, 'You can only link your own reservations.', 'forbidden');
          }
          if (String(reservation.item) !== String(item._id)) {
            throw new ApiError(422, 'Selected reservation does not match this item.', 'validation', {
              reservationId: 'Reservation does not match the selected item.',
            });
          }
          if (!['approved', 'returned'].includes(reservation.status)) {
            throw new ApiError(422, 'Only approved or returned reservations can be linked.', 'validation', {
              reservationId: 'Link an approved or returned reservation.',
            });
          }
        }

        const created = await DamageReport.create({
          item: item._id,
          reporter: req.user._id,
          reservation: reservationId,
          description,
          severity: body.severity,
          status: 'open',
        });

        // Filing a major damage report automatically flags the item as Needs repair.
        if (body.severity === 'major') {
          await Item.updateOne({ _id: item._id }, { $set: { condition: 'Needs repair' } });
        }

        const report = await getReportView(created._id);
        res.status(201).json({ report });
      })
    )
    .all(methodNotAllowed(['GET', 'POST']));

  router.route('/:id/resolve')
    .patch(
      requireRole('manager'),
      validateObjectIdParam('id'),
      asyncHandler(async (req, res) => {
        const id = req.params.id;
        const parsed = resolveSchema.safeParse(req.body ?? {});
        if (!parsed.success) {
          const fields = {};
          for (const issue of parsed.error.issues) {
            const key = issue.path[0] ? String(issue.path[0]) : 'body';
            if (!fields[key]) fields[key] = issue.message;
          }
          throw new ApiError(422, 'Please fix the highlighted fields.', 'validation', fields);
        }

        const { resolutionNote, conditionAfter } = parsed.data;

        const existing = await DamageReport.findById(id).lean();
        if (!existing) {
          throw new ApiError(404, 'Damage report not found.', 'not_found');
        }

        const updated = await DamageReport.findOneAndUpdate(
          { _id: id, status: 'open' },
          {
            $set: {
              status: 'resolved',
              resolvedBy: req.user._id,
              resolvedAt: new Date(),
              resolutionNote: resolutionNote || null,
            },
          },
          { new: true, runValidators: true }
        ).lean();

        if (!updated) {
          throw new ApiError(409, 'This report has already been resolved.', 'already_resolved');
        }

        let itemUpdated = false;
        let itemCondition = null;
        const remainingOpenMajor = await DamageReport.countDocuments({
          item: existing.item,
          severity: 'major',
          status: 'open',
        });

        // If resolving the last open major report on the item, allow restoring its condition.
        if (existing.severity === 'major' && remainingOpenMajor === 0 && conditionAfter) {
          await Item.updateOne({ _id: existing.item }, { $set: { condition: conditionAfter } });
          itemUpdated = true;
          itemCondition = conditionAfter;
        }

        const report = await getReportView(id);
        res.status(200).json({
          report,
          itemUpdated,
          itemCondition: itemCondition || report.itemCondition,
          remainingOpenMajor,
        });
      })
    )
    .all(methodNotAllowed(['PATCH']));

  return router;
}

module.exports = { createReportsRouter };
