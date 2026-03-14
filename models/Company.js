const mongoose = require('mongoose');

const companySchema = new mongoose.Schema({
  // Основные данные (заполняются при создании)
  companyId: {
    type: String,
    required: true,
    unique: true,
    uppercase: true,
    trim: true
  },

  companyName: {
    type: String,
    required: true,
    trim: true
  },

  // Контактная информация (заполняет админ компании)
  phone: {
    type: String,
    trim: true
  },

  email: {
    type: String,
    lowercase: true,
    trim: true,
    match: [/^\w+([.-]?\w+)*@\w+([.-]?\w+)*(\.\w{2,3})+$/, 'Please enter a valid email']
  },

  website: {
    type: String,
    trim: true
  },

  address: {
    type: String,
    trim: true
  },

  // Логотип и изображения (загружает админ компании)
  logo: {
    type: String, // URL to logo image
    trim: true
  },

  backgroundImage: {
    type: String, // URL to background image
    trim: true
  },

  favicon: {
    type: String, // URL to favicon
    trim: true
  },

  // Цвета и брендинг (настраивает админ компании)
  primaryColor: {
    type: String,
    default: '#FF6B47',
    match: [/^#[0-9A-F]{6}$/i, 'Please enter a valid hex color']
  },

  secondaryColor: {
    type: String,
    match: [/^#[0-9A-F]{6}$/i, 'Please enter a valid hex color']
  },

  // Документы (загружает админ компании)
  contract: {
    type: String, // URL to contract document
    trim: true
  },

  terms: {
    type: String, // URL to terms document
    trim: true
  },

  // Реквизиты (заполняет админ компании)
  bankAccount: {
    type: String,
    trim: true
  },

  taxId: {
    type: String, // ИНН
    trim: true
  },

  // Владелец компании (админ - устанавливается при создании)
  owner: {
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: false
    },
    phone: {
      type: String,
      required: false
    },
    name: {
      type: String,
      required: false
    }
  },

  // Статус
  isActive: {
    type: Boolean,
    default: true
  },

  // Timestamps
  createdAt: {
    type: Date,
    default: Date.now
  },

  updatedAt: {
    type: Date,
    default: Date.now
  }
});

// Индексы для производительности
companySchema.index({ companyId: 1 });           // Для быстрого поиска по ID
companySchema.index({ isActive: 1 });           // Для фильтрации активных компаний
companySchema.index({ 'owner.userId': 1 });     // Для поиска компаний админа
companySchema.index({ createdAt: -1 });         // Для сортировки по дате создания

// Middleware для автоматического обновления updatedAt
companySchema.pre('save', function(next) {
  this.updatedAt = new Date();
  next();
});

// Middleware для автоматического обновления updatedAt при findOneAndUpdate
companySchema.pre('findOneAndUpdate', function(next) {
  this.set({ updatedAt: new Date() });
  next();
});

// Виртуальное поле для полного названия
companySchema.virtual('fullName').get(function() {
  return this.companyName;
});

// Метод для проверки владельца
companySchema.methods.isOwnedBy = function(userId) {
  if (!this.owner || !this.owner.userId) {
    return false;
  }
  return this.owner.userId.toString() === userId.toString();
};

// Статический метод для поиска активных компаний
companySchema.statics.findActive = function() {
  return this.find({ isActive: true });
};

module.exports = mongoose.model('Company', companySchema);