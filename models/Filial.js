const mongoose = require('mongoose');

const FilialSchema = new mongoose.Schema({
  // --- MULTI-TENANT ПОЛЕ ---
  companyId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Company',
    required: true  // Каждый филиал принадлежит компании
  },

  filialText: { type: String, required: true },
  filialName: { type: String, default: '' }, // Новое поле - отображаемое имя филиала
  userPhone: { type: Number, required: true },
  filialId: { type: String, required: true },
  filialAddress : { type: String, required: true },
  userId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true }, // Ссылка на пользователя
  createdAt: { type: Date, default: Date.now },
  userCount: { type: Number, default: 0 }, // Новое поле

  // Дополнительные поля для филиала
  filialPhone: { type: String, trim: true },
  filialEmail: { type: String, lowercase: true, trim: true },
  isActive: { type: Boolean, default: true }
});

// Индексы для производительности
FilialSchema.index({ companyId: 1 });              // Для фильтрации по компании
FilialSchema.index({ filialId: 1 });               // Для поиска по ID филиала
FilialSchema.index({ companyId: 1, filialId: 1 }); // Для уникальности в компании
FilialSchema.index({ isActive: 1 });               // Для фильтрации активных
FilialSchema.index({ createdAt: -1 });             // Для сортировки по дате

const Filial = mongoose.model('Filial', FilialSchema);

module.exports = Filial;
