#!/usr/bin/env node

/**
 * Скрипт для миграции существующих треков к per-company модели: добавляет companyId к трекам без него.
 */

const mongoose = require('mongoose');
const config = require('config');
const Track = require('../models/Track');
const Company = require('../models/Company');

(async () => {
  try {
    await mongoose.connect(config.get('dbUrl'), {
      useNewUrlParser: true,
      useUnifiedTopology: true
    });

    console.log('Подключено к базе данных...');

    // Найдем первую компанию
    const company = await Company.findOne();
    if (!company) {
      console.log('❌ Нет компаний в базе. Сначала создайте компанию.');
      process.exit(1);
    }

    console.log(`Используем компанию: ${company.companyName} (${company._id})`);

    // Миграция треков
    const result = await Track.updateMany(
      { companyId: { $exists: false } },
      { $set: { companyId: company._id } }
    );

    console.log(`✅ Миграция треков завершена: обновлено ${result.modifiedCount} документов`);
    process.exit(0);
  } catch (error) {
    console.error('Ошибка миграции:', error);
    process.exit(1);
  }
})();