const CONDITIONS = ['Good', 'Fair', 'Needs repair'];
const RES_STATUSES = ['pending', 'approved', 'rejected', 'returned'];
const ITEM_STATUSES = ['Available', 'Reserved', 'In use', 'Under repair'];
const REPORT_SEVERITIES = ['minor', 'major'];
const REPORT_STATUSES = ['open', 'resolved'];

/**
 * Compute item status from its condition and its approved reservation date ranges.
 * Exact port of A2 PHP item_status():
 *  1. condition === 'Needs repair' -> 'Under repair'
 *  2. any approved range with startDate <= today <= endDate -> 'In use'
 *  3. any approved range with startDate > today -> 'Reserved'
 *  4. otherwise -> 'Available'
 */
function itemStatus(condition, approvedRanges, today) {
  if (condition === 'Needs repair') {
    return 'Under repair';
  }
  for (const r of approvedRanges) {
    if (r.startDate <= today && today <= r.endDate) {
      return 'In use';
    }
  }
  for (const r of approvedRanges) {
    if (r.startDate > today) {
      return 'Reserved';
    }
  }
  return 'Available';
}

module.exports = {
  CONDITIONS,
  RES_STATUSES,
  ITEM_STATUSES,
  REPORT_SEVERITIES,
  REPORT_STATUSES,
  itemStatus,
};
