const mongoose = require('mongoose');
const Schema = mongoose.Schema;

const SettingsSchema = new Schema({
    companyId: { type: mongoose.Schema.Types.ObjectId, ref: 'Company', required: true },
    videoLink: { type: String, default: '' },
    chinaAddress: { type: String, default: '' },
    warehouseAddress: { type: String, default: '' }, // Адрес склада/хранилища
    whatsappNumber: { type: String, default: '' },
    aboutUsText: { type: String, default: '' },
    prohibitedItemsText: { type: String, default: '' },
    price: { type: String, default: '' },
    currency: { type: String, default: '' },
    globalReferralBonusPercentage: { type: Number, default: 4 },
    contractFilePath: { type: String, default: '' } // Поле для хранения пути к файлу
});

// Уникальные настройки на компанию
SettingsSchema.index({ companyId: 1 }, { unique: true });


module.exports = mongoose.model('Settings', SettingsSchema);
