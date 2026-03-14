#!/usr/bin/env node

/**
 * Скрипт для первоначальной инициализации:
 * 1) Создает супер-админа (если ещё нет ни одного).
 * 2) Создает пользователя-админа компании (если не существует).
 * 3) Создает компанию и назначает её админом.
 * 4) Опционально создает первый филиал и назначает его админом.
 *
 * Запуск (из корня проекта):
 *   node server/scripts/init-first-tenant.js \
 *     --superPhone=79991112233 --superName=Иван --superSurname=Иванов --superPass=123456 \
 *     --companyName="Cargo Company" --companyAdminPhone=79992223344 \
 *     --companyAdminName=Пётр --companyAdminSurname=Петров --companyAdminPass=123456 \
 *     --firstFilialName="Главный" --firstFilialAddress="ул. Ленина, 1" --firstFilialPhone=79993334455 --firstFilialEmail=info@example.com
 */

const mongoose = require('mongoose');
const config = require('config');
const User = require('../models/User');
const Company = require('../models/Company');
const Filial = require('../models/Filial');

const parseArgs = () => {
  const out = {};
  process.argv.slice(2).forEach(arg => {
    const [key, ...rest] = arg.split('=');
    if (!key.startsWith('--')) return;
    out[key.slice(2)] = rest.join('=');
  });
  return out;
};

const normalizePhone = (phone) => String(phone || '').replace(/\D/g, '');

(async () => {
  try {
    const args = parseArgs();

    const superPhone = normalizePhone(args.superPhone);
    const superName = args.superName;
    const superSurname = args.superSurname;
    const superPass = args.superPass;

    const companyName = args.companyName;
    const companyAdminPhone = normalizePhone(args.companyAdminPhone);
    const companyAdminName = args.companyAdminName;
    const companyAdminSurname = args.companyAdminSurname;
    const companyAdminPass = args.companyAdminPass;

    const firstFilialName = args.firstFilialName;
    const firstFilialAddress = args.firstFilialAddress;
    const firstFilialPhone = normalizePhone(args.firstFilialPhone);
    const firstFilialEmail = args.firstFilialEmail;

    if (!superPhone || !superName || !superSurname || !superPass) {
      throw new Error('Нужно передать --superPhone, --superName, --superSurname, --superPass');
    }

    await mongoose.connect(config.get('dbUrl'), {
      useNewUrlParser: true,
      useUnifiedTopology: true
    });

    // 1) Создаем супер-админа (если нет)
    const existingSuper = await User.findOne({ role: 'super_admin' });
    if (existingSuper) {
      console.log('Супер-админ уже есть:', existingSuper.phone);
    } else {
      const existsByPhone = await User.findOne({ phone: parseInt(superPhone, 10) });
      if (existsByPhone) {
        throw new Error('Пользователь с таким номером телефона уже существует, но не является супер-админом. Удалите/смените номер или задайте другой.');
      }

      const superAdmin = new User({
        phone: parseInt(superPhone, 10),
        name: superName.trim(),
        surname: superSurname.trim(),
        password: superPass,
        role: 'super_admin',
        isActive: true
      });
      await superAdmin.save();
      console.log('Создан супер-админ:', superAdmin.phone);
    }

    // 2/3) Создаём компанию + админа компании
    if (companyName && companyAdminPhone) {
      const companyAdminUser = await User.findOne({ phone: parseInt(companyAdminPhone, 10) });
      let adminUser = companyAdminUser;

      if (!adminUser) {
        if (!companyAdminName || !companyAdminSurname || !companyAdminPass) {
          throw new Error('Для создания admin пользователя компании нужны --companyAdminName --companyAdminSurname --companyAdminPass');
        }

        adminUser = new User({
          phone: parseInt(companyAdminPhone, 10),
          name: companyAdminName.trim(),
          surname: companyAdminSurname.trim(),
          password: companyAdminPass,
          role: 'user',
          isActive: true
        });
        await adminUser.save();
        console.log('Создан пользователь для админа компании:', adminUser.phone);
      } else {
        console.log('Пользователь для админа компании уже есть:', adminUser.phone, 'role=', adminUser.role);
      }

      if (adminUser.role === 'company_admin') {
        console.log('Пользователь уже админ компании, пропускаем создание компании.');
      } else {
        // Создаем companyId из названия
        const companyId = companyName
          .toUpperCase()
          .replace(/[^A-Z0-9]/g, '_')
          .replace(/_+/g, '_')
          .replace(/^_|_$/g, '');

        const existingCompany = await Company.findOne({ companyId });
        if (existingCompany) {
          console.log('Компания уже существует:', existingCompany.companyName);
        } else {
          const company = new Company({
            companyId,
            companyName: companyName.trim(),
            owner: {
              userId: adminUser._id,
              phone: adminUser.phone,
              name: `${adminUser.name} ${adminUser.surname}`
            }
          });
          await company.save();
          adminUser.role = 'company_admin';
          adminUser.companyId = company._id;
          await adminUser.save();
          console.log('Создана компания:', company.companyName, '(ID:', company._id, ')');
        }
      }

      // 4) Создаем первый филиал (опционально)
      if (firstFilialName && firstFilialAddress) {
        const company = await Company.findOne({ companyId: companyName
          .toUpperCase()
          .replace(/[^A-Z0-9]/g, '_')
          .replace(/_+/g, '_')
          .replace(/^_|_$/g, '')
        });

        if (!company) {
          throw new Error('Не удалось найти компанию для создания филиала. Убедитесь, что она создана.');
        }

        const filialId = firstFilialName
          .toUpperCase()
          .replace(/[^A-Z0-9]/g, '_')
          .replace(/_+/g, '_')
          .replace(/^_|_$/g, '');

        const existingFilial = await Filial.findOne({ companyId: company._id, filialId });
        if (existingFilial) {
          console.log('Филиал уже существует:', existingFilial.filialName);
        } else {
          const newFilial = new Filial({
            filialName: firstFilialName.trim(),
            filialAddress: firstFilialAddress.trim(),
            filialPhone: firstFilialPhone || '',
            filialEmail: firstFilialEmail || '',
            companyId: company._id,
            filialId,
            userPhone: adminUser.phone,
            userId: adminUser._id,
            isActive: true
          });
          await newFilial.save();

          adminUser.role = 'filial';
          adminUser.filialId = newFilial._id;
          await adminUser.save();

          console.log('Создан филиал:', newFilial.filialName);
        }
      }
    }

    console.log('Инициализация завершена.');
    process.exit(0);
  } catch (error) {
    console.error('Ошибка инициализации:', error.message || error);
    process.exit(1);
  }
})();
