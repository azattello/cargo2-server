#!/usr/bin/env node

/**
 * Скрипт для миграции существующих глобальных документов Settings, Contacts, Status, Filial
 * к per-company модели: добавляет companyId к документам без него.
 * Предполагается, что есть хотя бы одна компания в базе.
 */

const mongoose = require('mongoose');
const config = require('config');
const Settings = require('../models/Settings');
const Contacts = require('../models/Contacts');
const Status = require('../models/Status');
const Filial = require('../models/Filial');
const Company = require('../models/Company');

(async () => {
  try {
    await mongoose.connect(config.get('dbUrl'), {
      useNewUrlParser: true,
      useUnifiedTopology: true
    });

    console.log('Подключено к базе данных...');

    // Найдем первую компанию (или конкретную, если нужно)
    const company = await Company.findOne();
    if (!company) {
      console.log('❌ Нет компаний в базе. Сначала создайте компанию.');
      process.exit(1);
    }

    console.log(`Используем компанию: ${company.companyName} (${company._id})`);

    // Миграция Settings
    const settingsWithoutCompany = await Settings.find({ companyId: { $exists: false } });
    for (const setting of settingsWithoutCompany) {
      setting.companyId = company._id;
      await setting.save();
      console.log(`✅ Settings ${setting._id} обновлен с companyId`);
    }

    // Миграция Contacts
    const contactsWithoutCompany = await Contacts.find({ companyId: { $exists: false } });
    for (const contact of contactsWithoutCompany) {
      contact.companyId = company._id;
      await contact.save();
      console.log(`✅ Contacts ${contact._id} обновлен с companyId`);
    }

    // Миграция Status
    const statusesWithoutCompany = await Status.find({ companyId: { $exists: false } });
    for (const status of statusesWithoutCompany) {
      status.companyId = company._id;
      await status.save();
      console.log(`✅ Status ${status._id} обновлен с companyId`);
    }

    // Миграция Filial
    const filialsWithoutCompany = await Filial.find({ companyId: { $exists: false } });
    for (const filial of filialsWithoutCompany) {
      filial.companyId = company._id;
      await filial.save();
      console.log(`✅ Filial ${filial._id} обновлен с companyId`);
    }

    console.log('Миграция завершена.');
    process.exit(0);
  } catch (error) {
    console.error('Ошибка миграции:', error);
    process.exit(1);
  }
})();