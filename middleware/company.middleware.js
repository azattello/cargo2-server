const Company = require('../models/Company');

// Middleware для проверки доступа к компании
const checkCompanyAccess = (req, res, next) => {
  try {
    // Проверяем что пользователь аутентифицирован
    if (!req.user) {
      return res.status(401).json({
        message: 'Требуется аутентификация'
      });
    }

    // Нормализованная роль (поддержка старых значений)
    const role = req.user.role === 'admin' ? 'company_admin' : req.user.role === 'client' ? 'user' : req.user.role;

    // Супер-админ имеет доступ ко всем компаниям
    if (role === 'super_admin') {
      return next();
    }

    // Проверяем, что у пользователя назначена компания
    if (!req.user.companyId) {
      return res.status(403).json({
        message: 'У вас не назначена компания'
      });
    }

    // Проверяем запрашиваемую companyId (если в запросе есть)
    const requestedCompanyId = req.params.companyId || req.params.id || req.body.companyId;
    if (requestedCompanyId && requestedCompanyId !== req.user.companyId.toString()) {
      return res.status(403).json({
        message: 'У вас нет доступа к этой компании'
      });
    }

    // Роль админа компании может работать только со своей компанией
    if (role === 'company_admin') {
      return next();
    }

    // Роль администратора филиала может работать только со своей компанией и своим филиалом
    if (role === 'filial') {
      const requestedFilialId = req.params.filialId || req.body.filialId || req.query.filialId;
      if (requestedFilialId && req.user.filialId && requestedFilialId !== req.user.filialId.toString()) {
        return res.status(403).json({
          message: 'У вас нет доступа к этому филиалу'
        });
      }
      return next();
    }

    // Обычный пользователь может работать только в рамках своей компании
    if (role === 'user') {
      return next();
    }

    // Неизвестная роль
    return res.status(403).json({
      message: 'Недостаточно прав доступа'
    });

  } catch (error) {
    console.error('Ошибка в middleware checkCompanyAccess:', error);
    res.status(500).json({
      message: 'Ошибка сервера при проверке доступа'
    });
  }
};

// Middleware для добавления companyId к запросам
const addCompanyFilter = (req, res, next) => {
  try {
    // Супер-админ видит все
    if (req.user.role === 'super_admin') {
      return next();
    }

    // Для админов компаний и обычных пользователей добавляем фильтр по companyId
    if (req.user.companyId) {
      // Добавляем companyId в query параметры если его нет
      if (!req.query.companyId) {
        req.query.companyId = req.user.companyId;
      }

      // Добавляем companyId в body если его нет и это POST/PUT запрос
      if ((req.method === 'POST' || req.method === 'PUT') && !req.body.companyId) {
        req.body.companyId = req.user.companyId;
      }
    }

    // Для администраторов филиалов добавляем фильтр по filialId
    if (req.user.filialId) {
      if (!req.query.filialId) {
        req.query.filialId = req.user.filialId;
      }

      if ((req.method === 'POST' || req.method === 'PUT') && !req.body.filialId) {
        req.body.filialId = req.user.filialId;
      }
    }

    next();
  } catch (error) {
    console.error('Ошибка в middleware addCompanyFilter:', error);
    res.status(500).json({
      message: 'Ошибка сервера при фильтрации по компании'
    });
  }
};

// Middleware для проверки что компания активна
const checkCompanyActive = async (req, res, next) => {
  try {
    const companyId = req.params.companyId || req.params.id || req.user.companyId;

    if (companyId) {
      const company = await Company.findById(companyId);

      if (!company) {
        return res.status(404).json({
          message: 'Компания не найдена'
        });
      }

      if (!company.isActive) {
        return res.status(403).json({
          message: 'Компания неактивна'
        });
      }

      // Добавляем информацию о компании в запрос
      req.company = company;
    }

    next();
  } catch (error) {
    console.error('Ошибка в middleware checkCompanyActive:', error);
    res.status(500).json({
      message: 'Ошибка сервера при проверке статуса компании'
    });
  }
};

module.exports = {
  checkCompanyAccess,
  addCompanyFilter,
  checkCompanyActive
};