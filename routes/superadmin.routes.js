const express = require('express');
const router = express.Router();
const User = require('../models/User');
const Company = require('../models/Company');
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

// @route   GET /api/superadmin/dashboard
// @desc    Получить статистику для супер-админа
// @access  Private (Super Admin)
router.get('/dashboard', [auth, requireSuperAdmin], async (req, res) => {
  try {
    // Общая статистика
    const totalUsers = await User.countDocuments();
    const totalCompanies = await Company.countDocuments();
    const activeCompanies = await Company.countDocuments({ isActive: true });
    const companyAdmins = await User.countDocuments({ role: 'company_admin' });
    const regularUsers = await User.countDocuments({ role: 'user' });

    // Статистика по компаниям за последний месяц
    const lastMonth = new Date();
    lastMonth.setMonth(lastMonth.getMonth() - 1);

    const newCompanies = await Company.countDocuments({
      createdAt: { $gte: lastMonth }
    });

    const newUsers = await User.countDocuments({
      createdAt: { $gte: lastMonth }
    });

    // Топ компаний по количеству пользователей
    const companyStats = await User.aggregate([
      {
        $match: { role: 'user' }
      },
      {
        $group: {
          _id: '$companyId',
          userCount: { $sum: 1 }
        }
      },
      {
        $lookup: {
          from: 'companies',
          localField: '_id',
          foreignField: '_id',
          as: 'company'
        }
      },
      {
        $unwind: '$company'
      },
      {
        $project: {
          companyName: '$company.companyName',
          userCount: 1
        }
      },
      {
        $sort: { userCount: -1 }
      },
      {
        $limit: 10
      }
    ]);

    res.json({
      statistics: {
        totalUsers,
        totalCompanies,
        activeCompanies,
        companyAdmins,
        regularUsers,
        newCompanies,
        newUsers
      },
      topCompanies: companyStats
    });

  } catch (error) {
    console.error('Ошибка получения статистики:', error);
    res.status(500).json({
      message: 'Ошибка сервера при получении статистики'
    });
  }
});

// @route   GET /api/superadmin/users
// @desc    Получить список всех пользователей с фильтрами
// @access  Private (Super Admin)
router.get('/users', [auth, requireSuperAdmin], async (req, res) => {
  try {
    const {
      page = 1,
      limit = 20,
      search,
      role,
      companyId,
      isActive
    } = req.query;

    let query = {};

    // Фильтр по роли
    if (role) {
      query.role = role;
    }

    // Фильтр по компании
    if (companyId) {
      query.companyId = companyId;
    }

    // Фильтр по активности
    if (isActive !== undefined) {
      query.isActive = isActive === 'true';
    }

    // Поиск по имени, фамилии или телефону
    if (search) {
      query.$or = [
        { name: { $regex: search, $options: 'i' } },
        { surname: { $regex: search, $options: 'i' } },
        { phone: { $regex: search, $options: 'i' } }
      ];
    }

    const users = await User.find(query)
      .populate('companyId', 'companyName companyId')
      .populate('filialId', 'filialName filialText filialId')
      .sort({ createdAt: -1 })
      .limit(limit * 1)
      .skip((page - 1) * limit);

    const usersForResponse = users.map(user => {
      const userObj = user.toObject ? user.toObject() : user;
      const filial = userObj.filialId;
      const filialDisplayName = filial
        ? (typeof filial === 'object'
            ? filial.filialName || filial.filialText || filial.filialId || filial._id
            : filial)
        : null;
      return {
        ...userObj,
        filialDisplayName
      };
    });

    const total = await User.countDocuments(query);

    res.json({
      users: usersForResponse,
      pagination: {
        currentPage: parseInt(page),
        totalPages: Math.ceil(total / limit),
        totalUsers: total,
        hasNext: page * limit < total,
        hasPrev: page > 1
      }
    });

  } catch (error) {
    console.error('Ошибка получения пользователей:', error);
    res.status(500).json({
      message: 'Ошибка сервера при получении списка пользователей'
    });
  }
});

// @route   PUT /api/superadmin/users/:id/role
// @desc    Изменить роль пользователя
// @access  Private (Super Admin)
router.put('/users/:id/role', [
  auth,
  requireSuperAdmin,
  body('role').isIn(['user', 'company_admin', 'super_admin']).withMessage('Неверная роль'),
  body('companyId').optional().isMongoId().withMessage('Неверный ID компании')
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

    const { role, companyId } = req.body;
    const user = await User.findById(req.params.id);

    if (!user) {
      return res.status(404).json({
        message: 'Пользователь не найден'
      });
    }

    // Нельзя изменить роль супер-админа
    if (user.role === 'super_admin') {
      return res.status(400).json({
        message: 'Нельзя изменить роль супер-администратора'
      });
    }

    // Если назначаем company_admin, проверяем что указана компания
    if (role === 'company_admin' && !companyId) {
      return res.status(400).json({
        message: 'Для роли администратора компании необходимо указать companyId'
      });
    }

    // Если назначаем company_admin, проверяем что компания существует
    if (role === 'company_admin' && companyId) {
      const company = await Company.findById(companyId);
      if (!company) {
        return res.status(404).json({
          message: 'Компания не найдена'
        });
      }
    }

    // Обновляем роль и компанию
    user.role = role;
    if (role === 'company_admin' && companyId) {
      user.companyId = companyId;
    } else if (role === 'user') {
      // Для обычных пользователей companyId остается
    } else if (role === 'super_admin') {
      user.companyId = null;
    }

    await user.save();

    // Создаем уведомление
    const Notification = require('../models/Notification');
    const notification = new Notification({
      userId: user._id,
      type: 'role_change',
      title: 'Изменение роли',
      message: `Ваша роль была изменена на: ${role}`,
      data: { newRole: role }
    });
    await notification.save();

    res.json({
      message: 'Роль пользователя обновлена успешно',
      user: {
        _id: user._id,
        name: user.name,
        surname: user.surname,
        phone: user.phone,
        role: user.role,
        companyId: user.companyId
      }
    });

  } catch (error) {
    console.error('Ошибка изменения роли:', error);
    res.status(500).json({
      message: 'Ошибка сервера при изменении роли пользователя',
      error: error.message
    });
  }
});

// @route   PUT /api/superadmin/companies/:id/status
// @desc    Изменить статус компании (активна/неактивна)
// @access  Private (Super Admin)
router.put('/companies/:id/status', [
  auth,
  requireSuperAdmin,
  body('isActive').isBoolean().withMessage('isActive должно быть boolean')
], async (req, res) => {
  try {
    const { isActive } = req.body;
    const company = await Company.findById(req.params.id);

    if (!company) {
      return res.status(404).json({
        message: 'Компания не найдена'
      });
    }

    company.isActive = isActive;
    await company.save();

    // Создаем уведомление для админа компании
    const Notification = require('../models/Notification');
    const notification = new Notification({
      userId: company.owner.userId,
      type: 'company_status',
      title: isActive ? 'Компания активирована' : 'Компания деактивирована',
      message: `Ваша компания "${company.companyName}" была ${isActive ? 'активирована' : 'деактивирована'}.`,
      data: {
        companyId: company._id,
        isActive
      }
    });
    await notification.save();

    res.json({
      message: `Компания ${isActive ? 'активирована' : 'деактивирована'} успешно`,
      company: {
        _id: company._id,
        companyName: company.companyName,
        isActive: company.isActive
      }
    });

  } catch (error) {
    console.error('Ошибка изменения статуса компании:', error);
    res.status(500).json({
      message: 'Ошибка сервера при изменении статуса компании',
      error: error.message
    });
  }
});

// @route   DELETE /api/superadmin/companies/:id
// @desc    Удалить компанию (только если нет пользователей)
// @access  Private (Super Admin)
router.delete('/companies/:id', [auth, requireSuperAdmin], async (req, res) => {
  try {
    const company = await Company.findById(req.params.id);

    if (!company) {
      return res.status(404).json({
        message: 'Компания не найдена'
      });
    }

    // Проверяем есть ли пользователи в компании
    const userCount = await User.countDocuments({ companyId: company._id });
    if (userCount > 0) {
      return res.status(400).json({
        message: `Нельзя удалить компанию, в ней зарегистрировано ${userCount} пользователей`
      });
    }

    // Удаляем компанию
    await Company.findByIdAndDelete(req.params.id);

    res.json({
      message: 'Компания удалена успешно'
    });

  } catch (error) {
    console.error('Ошибка удаления компании:', error);
    res.status(500).json({
      message: 'Ошибка сервера при удалении компании',
      error: error.message
    });
  }
});

// @route   POST /api/superadmin/create-super-admin
// @desc    Создать первого супер-админа (только если нет ни одного)
// @access  Public (только для инициализации)
router.post('/create-super-admin', [
  body('phone').isMobilePhone().withMessage('Неверный формат телефона'),
  body('name').trim().isLength({ min: 2 }).withMessage('Имя должно быть не короче 2 символов'),
  body('surname').trim().isLength({ min: 2 }).withMessage('Фамилия должна быть не короче 2 символов'),
  body('password').isLength({ min: 6 }).withMessage('Пароль должен быть не короче 6 символов')
], async (req, res) => {
  try {
    // Проверяем есть ли уже супер-админы
    const superAdminCount = await User.countDocuments({ role: 'super_admin' });
    if (superAdminCount > 0) {
      return res.status(400).json({
        message: 'Супер-администратор уже существует'
      });
    }

    // Проверка валидации
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
      return res.status(400).json({
        message: 'Ошибка валидации',
        errors: errors.array()
      });
    }

    const { phone, name, surname, password } = req.body;

    // Нормализуем телефон
    const normalizedPhone = phone.replace(/\D/g, '');

    // Проверяем существует ли пользователь с таким телефоном
    const existingUser = await User.findOne({ phone: normalizedPhone });
    if (existingUser) {
      return res.status(400).json({
        message: 'Пользователь с таким номером телефона уже существует'
      });
    }

    // Создаем супер-админа
    const superAdmin = new User({
      phone: normalizedPhone,
      name: name.trim(),
      surname: surname.trim(),
      password,
      role: 'super_admin',
      isActive: true
    });

    await superAdmin.save();

    res.status(201).json({
      message: 'Супер-администратор создан успешно',
      user: {
        _id: superAdmin._id,
        phone: superAdmin.phone,
        name: superAdmin.name,
        surname: superAdmin.surname,
        role: superAdmin.role
      }
    });

  } catch (error) {
    console.error('Ошибка создания супер-админа:', error);
    res.status(500).json({
      message: 'Ошибка сервера при создании супер-администратора',
      error: error.message
    });
  }
});

module.exports = router;