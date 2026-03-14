const mongoose = require('mongoose');

const ContactsSchema = new mongoose.Schema({
    companyId: { type: mongoose.Schema.Types.ObjectId, ref: 'Company', required: true },
    phone: { type: String, required: false },
    whatsappPhone: { type: String, required: false },
    whatsappLink: { type: String, required: false },
    instagram: { type: String, required: false },
    telegramId: { type: String, required: false },
    telegramLink: { type: String, required: false },  
});

// Уникальные контакты на компанию
ContactsSchema.index({ companyId: 1 }, { unique: true });

const Contacts = mongoose.model('Contacts', ContactsSchema);

module.exports = Contacts;
