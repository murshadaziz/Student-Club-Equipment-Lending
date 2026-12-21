const mongoose = require('mongoose');
const { ApiError } = require('./errorHandler');

/**
 * Convert a Zod error into the A2 per-field error shape:
 * { error, code: 'validation', fields: { fieldName: message } }
 */
function zodToFields(zodError) {
  const fields = {};
  for (const issue of zodError.issues) {
    const key = issue.path.length > 0 ? String(issue.path[0]) : 'body';
    if (!fields[key]) {
      fields[key] = issue.message;
    }
  }
  return fields;
}

function validateBody(schema, summaryMessage = 'Please fix the highlighted fields.') {
  return (req, res, next) => {
    const result = schema.safeParse(req.body ?? {});
    if (!result.success) {
      const fields = zodToFields(result.error);
      const firstMsg = Object.values(fields)[0] || summaryMessage;
      return next(new ApiError(422, summaryMessage === 'FIRST' ? firstMsg : summaryMessage, 'validation', fields));
    }
    req.validated = result.data;
    return next();
  };
}

function validateObjectIdParam(paramName = 'id') {
  return (req, res, next) => {
    const raw = req.params[paramName];
    if (!raw || !mongoose.Types.ObjectId.isValid(raw) || String(new mongoose.Types.ObjectId(raw)) !== raw) {
      return next(new ApiError(400, `Invalid ${paramName}.`, 'bad_id'));
    }
    return next();
  };
}

function isValidObjectId(value) {
  return typeof value === 'string'
    && mongoose.Types.ObjectId.isValid(value)
    && String(new mongoose.Types.ObjectId(value)) === value;
}

module.exports = {
  zodToFields,
  validateBody,
  validateObjectIdParam,
  isValidObjectId,
};
