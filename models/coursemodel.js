const mongoose = require('mongoose');
const schema = new mongoose.Schema({
  owner: { type: mongoose.Schema.Types.ObjectId, ref: 'user', required: true, index: true },
  name: { type: String, required: true },
  image: String, code: String, credit: Number, Description: String,
  Type: { type: String, required: true, enum: ['Tech', 'NonTech', 'Others'] }
});
module.exports = mongoose.model('course', schema);
