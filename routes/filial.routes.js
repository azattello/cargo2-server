const express = require('express');
const router = express.Router();
const Filial = require('../models/Filial');
const User = require('../models/User');
const auth = require('../middleware/auth.middleware');
const { checkCompanyAccess, addCompanyFilter } = require('../middleware/company.middleware');

// Маршрут для добавления нового филиала (только для админов компаний)
router.post('/addFilial', [auth, checkCompanyAccess], async (req, res) => {
    try {
      const {
        filialText,
        filialName,
        filialAddress,
        filialPhone,
        filialEmail,
        filialId,
        userPhone
      } = req.body;

      // Проверяем обязательные поля
      if (!filialText || !filialAddress || !filialId || !userPhone) {
        return res.status(400).json({ message: 'Название филиала, адрес, ID филиала и телефон администратора обязательны' });
      }

      // Нормализуем телефон админа
      const normalizedAdminPhone = String(userPhone).replace(/\D/g, '');

      // Проверяем существование пользователя-админа филиала
      let adminUser = await User.findOne({ phone: normalizedAdminPhone });
      if (!adminUser) {
        return res.status(400).json({ message: 'Пользователь с таким номером телефона не найден. Попросите зарегистрироваться.' });
      }

      // Если пользователь привязан к другой компании — меняем на текущую (т.к. регистрация/добавление филиала привязывает к компании)
      if (adminUser.companyId && String(adminUser.companyId) !== String(req.user.companyId)) {
        adminUser.companyId = req.user.companyId;
      }

      // Если пользователь не привязан к компании — автоматически привязываем к текущей
      if (!adminUser.companyId) {
        adminUser.companyId = req.user.companyId;
      }

      // Создаем новый филиал для компании пользователя
      const newFilial = new Filial({
        filialText,
        filialName,
        filialAddress,
        filialPhone,
        filialEmail,
        companyId: req.user.companyId,
        filialId,
        userPhone: normalizedAdminPhone,
        userId: adminUser._id,
        isActive: true
      });

      await newFilial.save();

      // Обновляем пользователя-админа филиала
      adminUser.role = 'filial';
      adminUser.filialId = newFilial._id;
      await adminUser.save();

      res.status(201).json({
        message: 'Филиал успешно добавлен',
        filial: newFilial
      });
    } catch (error) {
      console.error(error);
      res.status(500).send('Ошибка сервера.');
    }
  });


// Маршрут для получения филиалов компании (для админов компании)
router.get('/', [auth, addCompanyFilter], async (req, res) => {
  try {
    // Получаем филиалы компании - используем companyId из middleware
    const query = req.user.role === 'super_admin' ? {} : { companyId: req.user.companyId };
    const filials = await Filial.find(query).sort({ createdAt: 'asc' });
    res.status(200).json(filials);
  } catch (error) {
    console.log(error);
    res.status(500).send('Ошибка сервера');
  }
});

// Маршрут для получения данных о всех филиалах и их пользователях, отсортированных по дате создания
router.get('/getFilial', [auth, addCompanyFilter], async (req, res) => {
    try {
      // Получаем данные о всех филиалах из базы данных, отсортированные по дате создания
      // Фильтруем по компании пользователя
      const query = req.user.role === 'super_admin' ? {} : { companyId: req.user.companyId };
      const filials = await Filial.find(query).sort({ createdAt: 'asc' });
  
      // Создаем массив для хранения данных о филиалах и их пользователях
      const filialData = [];
  
      // Для каждого филиала находим соответствующего пользователя и добавляем данные в массив
      for (const filial of filials) {
        const user = filial.userId ? await User.findById(filial.userId) : null;
        filialData.push({
          filial,
          user
        });
      }

      res.status(200).json(filialData);
    } catch (error) {
      console.log(error);
      res.status(500).send('Ошибка сервера');
    }
  });

// Маршрут для удаления филиала
router.delete('/deleteFilial/:id', [auth, checkCompanyAccess], async (req, res) => {
  try {
    const filialId = req.params.id;

    // Находим филиал по его идентификатору
    const filial = await Filial.findById(filialId);
    if (!filial) {
      return res.status(404).json({ message: 'Филиал не найден' });
    }

    // Проверяем что филиал принадлежит компании пользователя
    if (filial.companyId.toString() !== req.user.companyId.toString()) {
      return res.status(403).json({ message: 'У вас нет доступа к этому филиалу' });
    }

    // Удаляем филиал
    await Filial.findByIdAndDelete(filialId);

    res.status(200).json({ message: 'Филиал успешно удален' });
  } catch (error) {
    console.error(error);
    res.status(500).send('Ошибка сервера.');
  }
});

// Маршрут для обновления филиала
router.put('/updateFilial/:id', [auth, checkCompanyAccess], async (req, res) => {
  try {
    const filialId = req.params.id;
    const { filialName, filialAddress, filialPhone, filialEmail, isActive } = req.body;

    // Находим филиал по его идентификатору
    const filial = await Filial.findById(filialId);
    if (!filial) {
      return res.status(404).json({ message: 'Филиал не найден' });
    }

    // Проверяем что филиал принадлежит компании пользователя
    if (filial.companyId.toString() !== req.user.companyId.toString()) {
      return res.status(403).json({ message: 'У вас нет доступа к этому филиалу' });
    }

    // Обновляем поля филиала
    if (filialName !== undefined) filial.filialName = filialName;
    if (filialAddress !== undefined) filial.filialAddress = filialAddress;
    if (filialPhone !== undefined) filial.filialPhone = filialPhone;
    if (filialEmail !== undefined) filial.filialEmail = filialEmail;
    if (isActive !== undefined) filial.isActive = isActive;

    // Сохраняем обновленный филиал
    await filial.save();

    res.status(200).json({ message: 'Филиал успешно обновлен', filial });
  } catch (error) {
    console.error(error);
    res.status(500).json({ message: 'Ошибка сервера' });
  }
});

// Маршрут для получения данных о филиале по номеру телефона пользователя
router.get('/getFilialByUserPhone', [auth, addCompanyFilter], async (req, res) => {
  const { userPhone } = req.query;

  // Проверка наличия номера телефона
  if (!userPhone) {
    return res.status(400).json({ message: 'Номер телефона не предоставлен' });
  }

  try {
    // Нормализуем телефон
    const normalizedPhone = userPhone.replace(/\D/g, '');

    // Находим филиал по номеру телефона пользователя и компании
    const query = {
      userPhone: normalizedPhone,
      ...(req.user.role !== 'super_admin' && { companyId: req.user.companyId })
    };

    const filial = await Filial.findOne(query);

    // Проверка, найден ли филиал
    if (!filial) {
      return res.status(404).json({ message: 'Филиал не найден' });
    }

    // Отправка данных о филиале
    res.status(200).json(filial);
  } catch (error) {
    console.error('Ошибка при получении филиала по номеру телефона:', error.message);
    res.status(500).json({ message: 'Ошибка сервера' });
  }
});



// Маршрут для получения пользователей по названию филиала
router.get('/getUsersByFilial', [auth, addCompanyFilter], async (req, res) => {
  const { filialText } = req.query;

  try {
    // Поиск пользователей по названию филиала и компании
    const query = {
      selectedFilial: filialText,
      ...(req.user.role !== 'super_admin' && { companyId: req.user.companyId })
    };

    const users = await User.find(query).lean();

    // Проверка, есть ли пользователи
    if (users.length === 0) {
      return res.status(404).json({ message: 'Пользователи не найдены' });
    }

    res.status(200).json(users);
  } catch (error) {
    console.error(error);
    res.status(500).json({ message: 'Ошибка сервера' });
  }
});



module.exports = router;
