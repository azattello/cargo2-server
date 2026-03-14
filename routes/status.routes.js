const express = require('express');
const router = express.Router();
const Status = require('../models/Status');
const {check, validationResult} = require("express-validator")
const auth = require('../middleware/auth.middleware');

const getCompanyIdFromRequest = (req) => {
  if (req.user?.role === 'super_admin' && req.query.companyId) {
    return req.query.companyId;
  }
  return req.user?.companyId;
};

// Маршрут для создания нового статуса
router.post('/addStatus', auth, [check('statusText', 'Минимум 2 буквы').isLength({min: 2})], 
async (req, res) => {
  try {
    const { statusText } = req.body;
    const errors = validationResult(req)
    if(!errors.isEmpty()){
      return res.status(400).json({message: "Неверный запрос", errors})
  }

    const companyId = getCompanyIdFromRequest(req);
    if (!companyId) {
      return res.status(403).json({ message: 'Компания не указана' });
    }

    // Находим последний статус в базе данных для определения порядкового номера нового статуса
    const lastStatus = await Status.findOne({ companyId }).sort({ statusNumber: -1 });

    let newStatusNumber = 1; // Порядковый номер нового статуса по умолчанию

    // Если есть последний статус, увеличиваем его порядковый номер на 1 для нового статуса
    if (lastStatus) {
      newStatusNumber = lastStatus.statusNumber + 1;
    }

    // Создаем новый статус с полученным порядковым номером и текстом
    const newStatus = new Status({ companyId, statusNumber: newStatusNumber, statusText });
    await newStatus.save();

    res.status(201).json({ message: 'Статус успешно добавлен' });
  } catch (error) {
    console.error(error);
    res.status(500).send('Ошибка сервера.');
  }
});


// Маршрут для получения всех статусов
router.get('/getStatus', auth, async (req, res) => {
  try {
    const companyId = getCompanyIdFromRequest(req);
    if (!companyId) {
      return res.status(403).json({ message: 'Компания не указана' });
    }

    // Получаем все статусы компании из базы данных
    const statuses = await Status.find({ companyId }).sort({ createdAt: -1 });

    // Отправляем список статусов в ответ на запрос
    res.status(200).json(statuses);
  } catch (error) {
    console.error(error);
    res.status(500).send('Ошибка сервера.');
  }
});


// Маршрут для удаления статуса по идентификатору
router.delete('/deleteStatus/:id', auth, async (req, res) => {
  try {
    const { id } = req.params;
    const companyId = getCompanyIdFromRequest(req);
    if (!companyId) {
      return res.status(403).json({ message: 'Компания не указана' });
    }

    const status = await Status.findById(id);
    if (!status) {
      return res.status(404).json({ message: 'Статус не найден' });
    }

    // Проверка принадлежности статуса компании
    if (String(status.companyId) !== String(companyId)) {
      return res.status(403).json({ message: 'У вас нет доступа к этому статусу' });
    }

    await Status.findByIdAndDelete(id);
    res.status(200).json({ message: 'Статус успешно удален' });
  } catch (error) {
    console.error(error);
    res.status(500).send('Ошибка сервера.');
  }
});



module.exports = router;
