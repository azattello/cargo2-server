#!/usr/bin/env node

/**
 * Скрипт для первичного заполнения базы данных:
 * - 1 супер-админ
 * - 1 компания (Cargo Company)
 * - 1 филиал этой компании
 * - Админ компании становится админом филиала
 */

const mongoose = require('mongoose');
const config = require('config');
const User = require('../models/User');
const Company = require('../models/Company');
const Filial = require('../models/Filial');

(async () => {
  try {
    await mongoose.connect(config.get('dbUrl'), {
      useNewUrlParser: true,
      useUnifiedTopology: true
    });

    console.log('Подключено к базе данных...');

    // Проверяем и создаем супер-админа
    let superAdmin = await User.findOne({ role: 'super_admin' });
    if (!superAdmin) {
      superAdmin = new User({
        phone: 79991112233,
        name: 'Админ',
        surname: 'Супер',
        password: '123456',
        role: 'super_admin',
        isActive: true
      });
      await superAdmin.save();
      console.log('✅ Создан супер-админ: +7 (999) 111-22-33, пароль: 123456');
    } else {
      console.log('Супер-админ уже существует');
    }

    // Проверяем и создаем компанию
    let company = await Company.findOne({ companyId: 'CARGO_COMPANY' });
    if (!company) {
      company = new Company({
        companyId: 'CARGO_COMPANY',
        companyName: 'Cargo Company',
        isActive: true
      });
      await company.save();
      console.log('✅ Создана компания: Cargo Company');
    } else {
      console.log('Компания уже существует');
    }

    // Проверяем и создаем админа компании
    let companyAdmin = await User.findOne({ phone: 79992223344 });
    if (!companyAdmin) {
      companyAdmin = new User({
        phone: 79992223344,
        name: 'Админ',
        surname: 'Компании',
        password: '123456',
        role: 'company_admin',
        companyId: company._id,
        isActive: true
      });
      await companyAdmin.save();
      console.log('✅ Создан админ компании: +7 (999) 222-33-44, пароль: 123456');

      // Обновляем компанию с owner
      company.owner = {
        userId: companyAdmin._id,
        phone: companyAdmin.phone,
        name: `${companyAdmin.name} ${companyAdmin.surname}`
      };
      await company.save();
      console.log('✅ Админ компании назначен владельцем');
    } else {
      console.log('Админ компании уже существует');
    }

    // Проверяем и создаем филиал
    let filial = await Filial.findOne({ companyId: company._id, filialId: 'MAIN_FILIAL' });
    if (!filial) {
      filial = new Filial({
        filialText: 'Главный филиал',
        filialName: 'Главный филиал',
        filialAddress: 'ул. Ленина, 1',
        filialPhone: '79993334455',
        filialEmail: 'info@cargo.com',
        companyId: company._id,
        filialId: 'MAIN_FILIAL',
        userPhone: companyAdmin.phone,
        userId: companyAdmin._id,
        isActive: true
      });
      await filial.save();
      console.log('✅ Создан филиал: Главный филиал');

      // Обновляем админа на админа филиала
      companyAdmin.role = 'filial';
      companyAdmin.filialId = filial._id;
      await companyAdmin.save();
      console.log('✅ Админ филиала назначен');
    } else {
      console.log('Филиал уже существует');
    }

    console.log('\n🎉 Первичное заполнение завершено!');
    console.log('\n📋 Данные для входа:');
    console.log('Супер-админ: +79991112233 / 123456');
    console.log('Админ филиала: +79992223344 / 123456');
    console.log('\nТеперь можно регистрировать пользователей через приложение.');

    process.exit(0);
  } catch (error) {
    console.error('❌ Ошибка:', error.message);
    process.exit(1);
  }
})();