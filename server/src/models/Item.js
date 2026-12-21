const mongoose = require('mongoose');
const { CONDITIONS } = require('../utils/itemStatus');

const itemSchema = new mongoose.Schema(
  {
    name: {
      type: String,
      required: true,
      trim: true,
      minlength: 2,
      maxlength: 80,
    },
    category: {
      type: String,
      required: true,
      trim: true,
      minlength: 1,
      maxlength: 60,
    },
    condition: {
      type: String,
      required: true,
      enum: CONDITIONS,
      default: 'Good',
    },
  },
  {
    timestamps: true,
    strict: true,
  }
);

const Item = mongoose.model('Item', itemSchema);

module.exports = { Item };
