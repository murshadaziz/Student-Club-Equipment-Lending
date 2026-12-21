const express = require('express');
const { z } = require('zod');
const { Item } = require('../models/Item');
const { Reservation } = require('../models/Reservation');
const { ApiError, asyncHandler, methodNotAllowed } = require('../middleware/errorHandler');
const { validateObjectIdParam, isValidObjectId } = require('../middleware/validate');
const { requireRole } = require('../middleware/requireRole');
const { todayStr, parseDate } = require('../utils/dates');
const { CONDITIONS, RES_STATUSES } = require('../utils/itemStatus');

const STATUS_ORDER = {
  pending: 0,
  approved: 1,
  returned: 2,
  rejected: 3,
};

const decisionSchema = z.object({
  decision: z.enum(['approved', 'rejected'], {
    errorMap: () => ({ message: 'Decision must be approved or rejected.' }),
  }),
}).strip();

function validateReservationInput(body = {}) {
  const errors = {};
  const clean = {};

  if (!isValidObjectId(body.itemId)) {
    errors.itemId = 'Choose an item.';
  } else {
    clean.itemId = body.itemId;
  }

  const start = parseDate(body.startDate);
  if (!start) {
    errors.startDate = 'Enter a valid start date.';
  } else if (start < todayStr()) {
    errors.startDate = 'Start date cannot be in the past.';
  } else {
    clean.startDate = start;
  }

  const end = parseDate(body.endDate);
  if (!end) {
    errors.endDate = 'Enter a valid end date.';
  } else if (start && end < start) {
    errors.endDate = 'End date must be on or after the start date.';
  } else {
    clean.endDate = end;
  }

  const purpose = typeof body.purpose === 'string' ? body.purpose.trim() : null;
  if (purpose === null || purpose.length < 5 || purpose.length > 200) {
    errors.purpose = 'Describe the purpose in 5 to 200 characters.';
  } else {
    clean.purpose = purpose;
  }

  return { clean, errors };
}

function validateReturnInput(body = {}) {
  const errors = {};
  const condition = body.condition;
  const checklist = body.checklist;

  if (typeof condition !== 'string' || !CONDITIONS.includes(condition)) {
    errors.condition = 'Choose the condition after return.';
  }

  const validChecklist = Array.isArray(checklist)
    && checklist.length === 4
    && checklist.every((v) => typeof v === 'boolean');

  if (!validChecklist) {
    errors.checklist = 'The checklist must have four yes/no answers.';
  } else if (condition === 'Good' && checklist.includes(false)) {
    errors.condition = "Checklist is incomplete, so the condition can't be 'Good'.";
  }

  return {
    clean: { condition, checklist },
    errors,
  };
}

function shapeReservation(doc, viewerId) {
  const item = doc.item && typeof doc.item === 'object' ? doc.item : null;
  const user = doc.user && typeof doc.user === 'object' ? doc.user : null;
  const userId = user && user._id ? String(user._id) : String(doc.user);

  return {
    id: String(doc._id),
    itemId: item && item._id ? String(item._id) : String(doc.item),
    itemName: item ? item.name : undefined,
    borrowerName: user ? user.name : undefined,
    studentId: user ? user.studentId : undefined,
    startDate: doc.startDate,
    endDate: doc.endDate,
    purpose: doc.purpose,
    status: doc.status,
    returnedAt: doc.returnedAt || null,
    returnChecklist: doc.returnChecklist
      ? {
          items: doc.returnChecklist.items,
          conditionAfter: doc.returnChecklist.conditionAfter,
        }
      : null,
    mine: userId === String(viewerId),
  };
}

async function getReservationView(id, viewerId) {
  const doc = await Reservation.findById(id)
    .populate('item', 'name category condition')
    .populate('user', 'name studentId')
    .lean();
  return doc ? shapeReservation(doc, viewerId) : null;
}

async function findConflict(itemId, startDate, endDate, excludeId = null, onlyApproved = false) {
  const filter = {
    item: itemId,
    status: onlyApproved ? 'approved' : { $in: ['pending', 'approved'] },
    startDate: { $lte: endDate },
    endDate: { $gte: startDate },
  };
  if (excludeId) {
    filter._id = { $ne: excludeId };
  }
  return Reservation.findOne(filter).sort({ createdAt: 1, _id: 1 }).lean();
}

async function ensureItemAndDates(clean, excludeId = null) {
  const item = await Item.findById(clean.itemId).lean();
  if (!item) {
    throw new ApiError(422, 'That item does not exist.', 'validation', {
      itemId: 'Choose an item from the list.',
    });
  }
  if (item.condition === 'Needs repair') {
    throw new ApiError(422, 'That item needs repair and cannot be reserved.', 'validation', {
      itemId: 'This item needs repair.',
    });
  }
  const clash = await findConflict(clean.itemId, clean.startDate, clean.endDate, excludeId);
  if (clash) {
    throw new ApiError(
      409,
      `Not available: ${item.name} is already booked ${clash.startDate} to ${clash.endDate}. Pick other dates.`,
      'conflict'
    );
  }
  return item;
}

function isEarlierDoc(other, current) {
  const ot = other.createdAt ? new Date(other.createdAt).getTime() : 0;
  const ct = current.createdAt ? new Date(current.createdAt).getTime() : 0;
  if (ot !== ct) return ot < ct;
  return String(other._id) < String(current._id);
}

function createReservationsRouter(auth) {
  const router = express.Router();

  router.use(auth.requireAuth);

  router.route('/')
    .get(
      asyncHandler(async (req, res) => {
        const statusFilter = typeof req.query.status === 'string' ? req.query.status : '';
        if (statusFilter !== '' && !RES_STATUSES.includes(statusFilter)) {
          throw new ApiError(422, 'Unknown status filter.', 'validation', {
            status: 'Unknown status.',
          });
        }

        const filter = {};
        if (req.user.role !== 'manager') {
          filter.user = req.user._id;
        }
        if (statusFilter !== '') {
          filter.status = statusFilter;
        }

        const docs = await Reservation.find(filter)
          .populate('item', 'name category condition')
          .populate('user', 'name studentId')
          .lean();

        docs.sort((a, b) => {
          const sa = STATUS_ORDER[a.status] ?? 99;
          const sb = STATUS_ORDER[b.status] ?? 99;
          if (sa !== sb) return sa - sb;
          if (a.startDate !== b.startDate) return a.startDate.localeCompare(b.startDate);
          return String(a._id).localeCompare(String(b._id));
        });

        const reservations = docs.map((d) => shapeReservation(d, req.user._id));
        res.status(200).json({ reservations, count: reservations.length });
      })
    )
    .post(
      asyncHandler(async (req, res) => {
        const { clean, errors } = validateReservationInput(req.body);
        if (Object.keys(errors).length > 0) {
          throw new ApiError(422, 'Please fix the highlighted fields.', 'validation', errors);
        }

        const item = await ensureItemAndDates(clean, null);

        // Insert-then-recheck pattern for standalone MongoDB race safety (documented in DESIGN.md).
        const created = await Reservation.create({
          item: clean.itemId,
          user: req.user._id,
          startDate: clean.startDate,
          endDate: clean.endDate,
          purpose: clean.purpose,
          status: 'pending',
        });

        const clash = await findConflict(clean.itemId, clean.startDate, clean.endDate, created._id);
        if (clash && isEarlierDoc(clash, created)) {
          await Reservation.deleteOne({ _id: created._id });
          throw new ApiError(
            409,
            `Not available: ${item.name} is already booked ${clash.startDate} to ${clash.endDate}. Pick other dates.`,
            'conflict'
          );
        }

        const view = await getReservationView(created._id, req.user._id);
        res.status(201).json({ reservation: view });
      })
    )
    .all(methodNotAllowed(['GET', 'POST']));

  router.route('/:id')
    .put(
      validateObjectIdParam('id'),
      asyncHandler(async (req, res) => {
        const id = req.params.id;
        const existing = await Reservation.findById(id).lean();
        if (!existing) {
          throw new ApiError(404, 'Reservation not found.', 'not_found');
        }
        if (String(existing.user) !== String(req.user._id)) {
          throw new ApiError(403, 'You can only change your own reservations.', 'forbidden');
        }
        if (existing.status !== 'pending') {
          throw new ApiError(409, 'Only pending reservations can be edited.', 'not_editable');
        }

        const { clean, errors } = validateReservationInput(req.body);
        if (Object.keys(errors).length > 0) {
          throw new ApiError(422, 'Please fix the highlighted fields.', 'validation', errors);
        }

        const item = await ensureItemAndDates(clean, id);

        const updated = await Reservation.findOneAndUpdate(
          { _id: id, user: req.user._id, status: 'pending' },
          {
            $set: {
              item: clean.itemId,
              startDate: clean.startDate,
              endDate: clean.endDate,
              purpose: clean.purpose,
            },
          },
          { new: true, runValidators: true }
        ).lean();

        if (!updated) {
          throw new ApiError(409, 'Only pending reservations can be edited.', 'not_editable');
        }

        const clash = await findConflict(clean.itemId, clean.startDate, clean.endDate, id);
        if (clash) {
          await Reservation.updateOne(
            { _id: id, status: 'pending' },
            {
              $set: {
                item: existing.item,
                startDate: existing.startDate,
                endDate: existing.endDate,
                purpose: existing.purpose,
              },
            }
          );
          throw new ApiError(
            409,
            `Not available: ${item.name} is already booked ${clash.startDate} to ${clash.endDate}. Pick other dates.`,
            'conflict'
          );
        }

        const view = await getReservationView(id, req.user._id);
        res.status(200).json({ reservation: view });
      })
    )
    .delete(
      validateObjectIdParam('id'),
      asyncHandler(async (req, res) => {
        const id = req.params.id;
        const existing = await Reservation.findById(id).lean();
        if (!existing) {
          throw new ApiError(404, 'Reservation not found.', 'not_found');
        }
        if (String(existing.user) !== String(req.user._id)) {
          throw new ApiError(403, 'You can only change your own reservations.', 'forbidden');
        }

        const deleted = await Reservation.findOneAndDelete({
          _id: id,
          user: req.user._id,
          status: 'pending',
        }).lean();

        if (!deleted) {
          throw new ApiError(409, 'Only pending reservations can be cancelled.', 'not_cancellable');
        }

        res.status(200).json({ deleted: true, id });
      })
    )
    .all(methodNotAllowed(['PUT', 'DELETE']));

  router.route('/:id/decision')
    .post(
      requireRole('manager'),
      validateObjectIdParam('id'),
      asyncHandler(async (req, res) => {
        const id = req.params.id;
        const parsed = decisionSchema.safeParse(req.body ?? {});
        if (!parsed.success) {
          throw new ApiError(422, 'Invalid request.', 'validation', {
            decision: 'Decision must be approved or rejected.',
          });
        }
        const { decision } = parsed.data;

        const existing = await Reservation.findById(id).lean();
        if (!existing) {
          throw new ApiError(404, 'Reservation not found.', 'not_found');
        }
        if (existing.status !== 'pending') {
          throw new ApiError(409, 'Only pending reservations can be decided.', 'not_pending');
        }

        if (decision === 'approved') {
          const item = await Item.findById(existing.item).lean();
          if (!item || item.condition === 'Needs repair') {
            throw new ApiError(409, "Can't approve: this item needs repair.", 'conflict');
          }
          const clash = await findConflict(existing.item, existing.startDate, existing.endDate, id, true);
          if (clash) {
            throw new ApiError(409, "Can't approve: another approved booking overlaps these dates.", 'conflict');
          }
        }

        const updated = await Reservation.findOneAndUpdate(
          { _id: id, status: 'pending' },
          { $set: { status: decision } },
          { new: true }
        ).lean();

        if (!updated) {
          throw new ApiError(409, 'Only pending reservations can be decided.', 'not_pending');
        }

        if (decision === 'approved') {
          const clash = await findConflict(existing.item, existing.startDate, existing.endDate, id, true);
          if (clash && isEarlierDoc(clash, updated)) {
            await Reservation.updateOne({ _id: id }, { $set: { status: 'pending' } });
            throw new ApiError(409, "Can't approve: another approved booking overlaps these dates.", 'conflict');
          }
        }

        const view = await getReservationView(id, req.user._id);
        res.status(200).json({ reservation: view });
      })
    )
    .all(methodNotAllowed(['POST']));

  router.route('/:id/return')
    .post(
      requireRole('manager'),
      validateObjectIdParam('id'),
      asyncHandler(async (req, res) => {
        const id = req.params.id;
        const { clean, errors } = validateReturnInput(req.body);
        if (Object.keys(errors).length > 0) {
          const firstMsg = Object.values(errors)[0];
          throw new ApiError(422, firstMsg, 'validation', errors);
        }

        const existing = await Reservation.findById(id).lean();
        if (!existing) {
          throw new ApiError(404, 'Reservation not found.', 'not_found');
        }

        const updated = await Reservation.findOneAndUpdate(
          { _id: id, status: 'approved' },
          {
            $set: {
              status: 'returned',
              returnedAt: new Date(),
              returnChecklist: {
                items: clean.checklist,
                conditionAfter: clean.condition,
              },
            },
          },
          { new: true, runValidators: true }
        ).lean();

        if (!updated) {
          throw new ApiError(409, 'Only approved bookings can be returned.', 'not_approved');
        }

        await Item.updateOne({ _id: existing.item }, { $set: { condition: clean.condition } });

        const view = await getReservationView(id, req.user._id);
        res.status(200).json({ reservation: view });
      })
    )
    .all(methodNotAllowed(['POST']));

  return router;
}

module.exports = { createReservationsRouter };
