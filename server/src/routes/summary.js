const express = require('express');
const { Item } = require('../models/Item');
const { Reservation } = require('../models/Reservation');
const { DamageReport } = require('../models/DamageReport');
const { asyncHandler, methodNotAllowed } = require('../middleware/errorHandler');
const { requireRole } = require('../middleware/requireRole');
const { todayStr } = require('../utils/dates');
const { ITEM_STATUSES, RES_STATUSES, itemStatus } = require('../utils/itemStatus');

function createSummaryRouter(auth) {
  const router = express.Router();

  router.use(auth.requireAuth, requireRole('manager'));

  router.route('/')
    .get(
      asyncHandler(async (req, res) => {
        const [items, approvedRanges, resCountsAgg, openDamageReports, openMajorReports, topAgg, totalReports] =
          await Promise.all([
            Item.find({}, { name: 1, category: 1, condition: 1 }).lean(),
            Reservation.find({ status: 'approved' }, { item: 1, startDate: 1, endDate: 1 }).lean(),
            Reservation.aggregate([
              { $group: { _id: '$status', count: { $sum: 1 } } },
            ]),
            DamageReport.countDocuments({ status: 'open' }),
            DamageReport.countDocuments({ status: 'open', severity: 'major' }),
            Reservation.aggregate([
              { $match: { status: { $in: ['approved', 'returned'] } } },
              { $group: { _id: '$item', borrowCount: { $sum: 1 } } },
              { $sort: { borrowCount: -1, _id: 1 } },
              { $limit: 3 },
              {
                $lookup: {
                  from: 'items',
                  localField: '_id',
                  foreignField: '_id',
                  as: 'itemDoc',
                },
              },
              { $unwind: '$itemDoc' },
              {
                $project: {
                  _id: 0,
                  itemId: { $toString: '$_id' },
                  name: '$itemDoc.name',
                  category: '$itemDoc.category',
                  borrowCount: 1,
                },
              },
            ]),
            DamageReport.countDocuments(),
          ]);

        const rangesByItem = new Map();
        for (const r of approvedRanges) {
          const key = String(r.item);
          if (!rangesByItem.has(key)) rangesByItem.set(key, []);
          rangesByItem.get(key).push({ startDate: r.startDate, endDate: r.endDate });
        }

        const today = todayStr();
        const itemsByStatus = Object.fromEntries(ITEM_STATUSES.map((s) => [s, 0]));
        for (const item of items) {
          const s = itemStatus(item.condition, rangesByItem.get(String(item._id)) || [], today);
          itemsByStatus[s] = (itemsByStatus[s] || 0) + 1;
        }

        const reservationsByStatus = Object.fromEntries(RES_STATUSES.map((s) => [s, 0]));
        let totalReservations = 0;
        for (const row of resCountsAgg) {
          if (row._id in reservationsByStatus) {
            reservationsByStatus[row._id] = row.count;
          }
          totalReservations += row.count;
        }

        res.status(200).json({
          itemsByStatus,
          reservationsByStatus,
          openDamageReports,
          openMajorReports,
          topBorrowedItems: topAgg,
          totals: {
            items: items.length,
            reservations: totalReservations,
            reports: totalReports,
          },
        });
      })
    )
    .all(methodNotAllowed(['GET']));

  return router;
}

module.exports = { createSummaryRouter };
