const mongoose = require('mongoose');

const postSchema = new mongoose.Schema(
  {
    title: {
      type: String,
      required: [true, 'O título é obrigatório'],
      trim: true,
      maxlength: 200,
    },
    content: {
      type: String,
      required: [true, 'O conteúdo é obrigatório'],
    },
    author: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
    },
  },
  { timestamps: true }
);

// Ordenação mais comum: posts mais recentes primeiro
postSchema.index({ createdAt: -1 });

module.exports = mongoose.model('Post', postSchema);