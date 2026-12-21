const express = require('express');
const { Item } = require('../models/Item');
const { Reservation } = require('../models/Reservation');
const { ApiError, asyncHandler, methodNotAllowed } = require('../middleware/errorHandler');
const { todayStr, escapeRegex } = require('../utils/dates');
const { CONDITIONS, ITEM_STATUSES, itemStatus } = require('../utils/itemStatus');

function createItemsRouter() {
  const router = express.Router();

  router.route('/')
    .get(
      asyncHandler(async (req, res) => {
        const q = typeof req.query.q === 'string' ? req.query.q.trim() : '';
        const condition = typeof req.query.condition === 'string' ? req.query.condition : '';
        const status = typeof req.query.status === 'string' ? req.query.status : '';

        const errors = {};
        if (q.length > 60) {
          errors.q = 'Search text is too long.';
        }
        if (condition !== '' && !CONDITIONS.includes(condition)) {
          errors.condition = 'Unknown condition.';
        }
        if (status !== '' && !ITEM_STATUSES.includes(status)) {
          errors.status = 'Unknown status.';
        }
        if (Object.keys(errors).length > 0) {
          throw new ApiError(422, 'Invalid filter.', 'validation', errors);
        }

        const total = await Item.countDocuments();

        const filter = {};
        if (q !== '') {
          const safe = escapeRegex(q);
          const re = new RegExp(safe, 'i');
          filter.$or = [{ name: re }, { category: re }];
        }
        if (condition !== '') {
          filter.condition = condition;
        }

        const rows = await Item.find(filter).sort({ name: 1 }).lean();

        const approved = await Reservation.find(
          { status: 'approved' },
          { item: 1, startDate: 1, endDate: 1 }
        ).lean();

        const rangesByItem = new Map();
        for (const r of approved) {
          const key = String(r.item);
          if (!rangesByItem.has(key)) {
            rangesByItem.set(key, []);
          }
          rangesByItem.get(key).push({ startDate: r.startDate, endDate: r.endDate });
        }

        const today = todayStr();
        const items = [];
        for (const row of rows) {
          const id = String(row._id);
          const computedStatus = itemStatus(row.condition, rangesByItem.get(id) || [], today);
          if (status !== '' && computedStatus !== status) {
            continue;
          }
          items.push({
            id,
            name: row.name,
            category: row.category,
            condition: row.condition,
            status: computedStatus,
          });
        }

        res.status(200).json({ items, shown: items.length, total });
      })
    )
    .all(methodNotAllowed(['GET']));

  return router;
}

module.exports = { createItemsRouter };
