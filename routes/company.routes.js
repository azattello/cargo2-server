const express = require('express');
const router = express.Router();
const Company = require('../models/Company');
const User = require('../models/User');
const auth = require('../middleware/auth.middleware');
const { body, validationResult } = require('express-validator');

// Middleware для проверки роли супер-админа
const requireSuperAdmin = (req, res, next) => {
  if (req.user.role !== 'super_admin') {
    return res.status(403).json({
      message: 'Доступ запрещен. Требуется роль супер-администратора.'
    });
  }
  next();
};

// Middleware для проверки роли админа компании
const requireCompanyAdmin = (req, res, next) => {
  if (req.user.role !== 'company_admin') {
    return res.status(403).json({
      message: 'Доступ запрещен. Требуется роль администратора компании.'
    });
  }
  next();
};

// @route   POST /api/companies
// @desc    Супер-админ создает новую компанию и назначает админа
// @access  Private (Super Admin)
router.post('/', [
  auth,
  requireSuperAdmin,
  body('companyName').trim().isLength({ min: 2, max: 100 }).withMessage('Название компании должно быть от 2 до 100 символов'),
  body('adminPhone').isMobilePhone().withMessage('Неверный формат номера телефона')
], async (req, res) => {
  try {
    // Проверка валидации
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
      return res.status(400).json({
        message: 'Ошибка валидации',
        errors: errors.array()
      });
    }

    const { companyName, adminPhone } = req.body;

    // Нормализуем телефон (убираем все кроме цифр)
    const normalizedPhone = adminPhone.replace(/\D/g, '');

    // Проверяем существует ли пользователь с таким телефоном
    const adminUser = await User.findOne({ phone: normalizedPhone });
    if (!adminUser) {
      return res.status(404).json({
        message: 'Пользователь с таким номером телефона не найден'
      });
    }

    // Проверяем не является ли пользователь уже админом какой-то компании
    if (adminUser.role === 'company_admin') {
      return res.status(400).json({
        message: 'Этот пользователь уже является администратором компании'
      });
    }

    // Генерируем уникальный companyId из названия
    const companyId = companyName
      .toUpperCase()
      .replace(/[^A-Z0-9]/g, '_')
      .replace(/_+/g, '_')
      .replace(/^_|_$/g, '');

    // Проверяем уникальность companyId
    const existingCompany = await Company.findOne({ companyId });
    if (existingCompany) {
      return res.status(400).json({
        message: 'Компания с таким ID уже существует. Выберите другое название.'
      });
    }

    // Создаем компанию
    const company = new Company({
      companyId,
      companyName,
      owner: {
        userId: adminUser._id,
        phone: adminUser.phone,
        name: `${adminUser.name} ${adminUser.surname}`
      }
    });

    await company.save();

    // Обновляем роль пользователя и привязываем к компании
    adminUser.role = 'company_admin';
    adminUser.companyId = company._id;
    await adminUser.save();

    // Создаем уведомление для нового админа
    const Notification = require('../models/Notification');
    const notification = new Notification({
      userId: adminUser._id,
      type: 'company_admin',
      title: 'Вы назначены администратором компании',
      message: `Вы стали администратором компании "${companyName}". Настройте свою компанию в разделе управления.`,
      data: {
        companyId: company._id,
        companyName: companyName
      }
    });
    await notification.save();

    res.status(201).json({
      message: 'Компания создана успешно. Пользователь назначен администратором.',
      company: {
        _id: company._id,
        companyId: company.companyId,
        companyName: company.companyName,
        owner: company.owner,
        isActive: company.isActive,
        createdAt: company.createdAt
      },
      adminUser: {
        _id: adminUser._id,
        phone: adminUser.phone,
        name: adminUser.name,
        surname: adminUser.surname,
        role: adminUser.role
      }
    });

  } catch (error) {
    console.error('Ошибка создания компании:', error);
    res.status(500).json({
      message: 'Ошибка сервера при создании компании',
      error: error.message
    });
  }
});

// @route   GET /api/companies/public
// @desc    Получить список активных компаний (для регистрации)
// @access  Public
router.get('/public', async (req, res) => {
  try {
    const companies = await Company.find({ isActive: true })
      .select('companyId companyName logo primaryColor')
      .sort({ companyName: 1 });

    res.json({
      companies,
      count: companies.length
    });
  } catch (error) {
    console.error('Ошибка получения компаний:', error);
    res.status(500).json({
      message: 'Ошибка сервера при получении списка компаний'
    });
  }
});

// @route   GET /api/companies/my-company
// @desc    Получить данные компании, к которой привязан пользователь
// @access  Private (Company users)
router.get('/my-company', [auth], async (req, res) => {
  try {
    const companyId = req.user.companyId;

    if (!companyId) {
      return res.status(403).json({
        message: 'У вас нет доступа к данным компании'
      });
    }

    const company = await Company.findById(companyId);

    if (!company) {
      return res.status(404).json({
        message: 'Компания не найдена'
      });
    }

    res.json({ company });
  } catch (error) {
    console.error('Ошибка получения компании:', error);
    res.status(500).json({
      message: 'Ошибка сервера при получении данных компании'
    });
  }
});

// @route   PUT /api/companies/:id
// @desc    Админ компании обновляет данные своей компании
// @access  Private (Company Admin)
router.put('/:id', [
  auth,
  requireCompanyAdmin,
  body('phone').optional().isMobilePhone().withMessage('Неверный формат телефона'),
  body('email').optional().isEmail().withMessage('Неверный формат email'),
  body('website').optional().isURL().withMessage('Неверный формат URL'),
  body('primaryColor').optional().matches(/^#[0-9A-F]{6}$/i).withMessage('Неверный формат цвета'),
  body('secondaryColor').optional().matches(/^#[0-9A-F]{6}$/i).withMessage('Неверный формат цвета')
], async (req, res) => {
  try {
    // Проверка валидации
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
      return res.status(400).json({
        message: 'Ошибка валидации',
        errors: errors.array()
      });
    }

    const company = await Company.findById(req.params.id);

    if (!company) {
      return res.status(404).json({
        message: 'Компания не найдена'
      });
    }

    // Проверяем что пользователь является админом этой компании
    const requestingUserId = req.userId || req.user._id || req.user.id;
    if (!company.isOwnedBy(requestingUserId)) {
      return res.status(403).json({
        message: 'У вас нет прав на редактирование этой компании'
      });
    }

    // Обновляем только разрешенные поля
    const allowedFields = [
      'phone', 'email', 'website', 'address',
      'logo', 'backgroundImage', 'favicon',
      'primaryColor', 'secondaryColor',
      'contract', 'terms',
      'bankAccount', 'taxId'
    ];

    allowedFields.forEach(field => {
      if (req.body[field] !== undefined) {
        company[field] = req.body[field];
      }
    });

    await company.save();

    res.json({
      message: 'Данные компании обновлены успешно',
      company
    });

  } catch (error) {
    console.error('Ошибка обновления компании:', error);
    res.status(500).json({
      message: 'Ошибка сервера при обновлении компании',
      error: error.message
    });
  }
});

// @route   GET /api/companies
// @desc    Супер-админ получает список всех компаний
// @access  Private (Super Admin)
router.get('/', [auth, requireSuperAdmin], async (req, res) => {
  try {
    const { page = 1, limit = 10, search, isActive } = req.query;

    let query = {};

    // Фильтр по активности
    if (isActive !== undefined) {
      query.isActive = isActive === 'true';
    }

    // Поиск по названию
    if (search) {
      query.companyName = { $regex: search, $options: 'i' };
    }

    const companies = await Company.find(query)
      .populate('owner.userId', 'name surname phone')
      .sort({ createdAt: -1 })
      .limit(limit * 1)
      .skip((page - 1) * limit);

    const total = await Company.countDocuments(query);

    res.json({
      companies,
      pagination: {
        currentPage: parseInt(page),
        totalPages: Math.ceil(total / limit),
        totalCompanies: total,
        hasNext: page * limit < total,
        hasPrev: page > 1
      }
    });

  } catch (error) {
    console.error('Ошибка получения списка компаний:', error);
    res.status(500).json({
      message: 'Ошибка сервера при получении списка компаний'
    });
  }
});

module.exports = router;