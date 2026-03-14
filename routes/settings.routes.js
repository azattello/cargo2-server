const express = require('express');
const router = express.Router();
const Settings = require('../models/Settings');
const Contacts = require('../models/Contacts');
const Banner = require('../models/Banner');
const { check, validationResult } = require('express-validator');
const multer = require('multer');
const path = require('path');
const auth = require('../middleware/auth.middleware');

// Хелпер для получения companyId из токена, с возможным указанием через query (для супер-админа)
const getCompanyIdFromRequest = (req) => {
    if (req.user?.role === 'super_admin' && req.query.companyId) {
        return req.query.companyId;
    }
    return req.user?.companyId;
};


// Конфигурация multer для загрузки документов
const contractStorage = multer.diskStorage({
    destination: function (req, file, cb) {
        const dir = 'uploads/contracts/';
        cb(null, dir); // Папка для сохранения документов
    },
    filename: function (req, file, cb) {
        // Генерация уникального имени файла
        cb(null, Date.now() + path.extname(file.originalname));
    }
});
const uploadContract = multer({ storage: contractStorage });

// Маршрут для обновления настроек с загрузкой документа
router.post('/updateSettings', auth, uploadContract.single('contract'), [
    check('videoLink').optional().isString(),
    check('chinaAddress').optional().isString(),
    check('whatsappNumber').optional().isString(),
    check('aboutUsText').optional().isString(),
    check('prohibitedItemsText').optional().isString()
], async (req, res) => {
    try {
        const errors = validationResult(req);
        if (!errors.isEmpty()) {
            return res.status(400).json({ message: 'Неверный запрос', errors });
        }

        const { videoLink, chinaAddress, warehouseAddress, whatsappNumber, aboutUsText, prohibitedItemsText } = req.body;

        const companyId = getCompanyIdFromRequest(req);
        if (!companyId) {
            return res.status(403).json({ message: 'Компания не указана' });
        }

        // Получаем текущие настройки для компании или создаем новые
        let settings = await Settings.findOne({ companyId });
        if (!settings) {
            settings = new Settings({ companyId });
        }

        // Обновляем поля настроек
        if (videoLink) settings.videoLink = videoLink;
        if (chinaAddress) settings.chinaAddress = chinaAddress;
        if (typeof warehouseAddress !== 'undefined') settings.warehouseAddress = warehouseAddress;
        if (whatsappNumber) settings.whatsappNumber = whatsappNumber;
        if (aboutUsText) settings.aboutUsText = aboutUsText;
        if (prohibitedItemsText) settings.prohibitedItemsText = prohibitedItemsText;

        // Обработка загруженного файла, если он есть
        if (req.file) {
            const contractPath = `/uploads/contracts/${req.file.filename}`; // Формируем путь к загруженному документу
            settings.contractFilePath = contractPath; // Сохраняем путь к загруженному документу
        }

        // Сохраняем изменения в базе данных
        await settings.save();
        res.status(200).json(settings); // Возвращаем обновленные настройки
    } catch (error) {
        console.error('Ошибка при обновлении настроек:', error.message);
        res.status(500).send('Ошибка сервера.');
    }
});



// Маршрут для получения настроек
router.get('/getSettings', auth, async (req, res) => {
    try {
        const companyId = getCompanyIdFromRequest(req);
        if (!companyId) {
            return res.status(403).json({ message: 'Компания не указана' });
        }

        const settings = await Settings.findOne({ companyId });
        res.status(200).json(settings || {});
    } catch (error) {
        console.error('Ошибка при получении настроек:', error.message);
        res.status(500).send('Ошибка сервера.');
    }
});


// Маршрут для получения настроек
router.get('/getPrice', auth, async (req, res) => {
    try {
        const companyId = getCompanyIdFromRequest(req);
        if (!companyId) {
            return res.status(403).json({ message: 'Компания не указана' });
        }

        const settings = await Settings.findOne({ companyId });
        res.status(200).json(settings);
    } catch (error) {
        console.error('Ошибка при получении настроек:', error.message);
        res.status(500).send('Ошибка сервера.');
    }
});

// Маршрут для обновления настроек
router.post('/updatePrice', auth, [
    check('price').optional().isString(),
    check('currency').optional().isString()
], async (req, res) => {
    try {
        const errors = validationResult(req);
        if (!errors.isEmpty()) {
            return res.status(400).json({ message: 'Неверный запрос', errors });
        }

        const { price,currency } = req.body;
        const companyId = getCompanyIdFromRequest(req);
        if (!companyId) {
            return res.status(403).json({ message: 'Компания не указана' });
        }

        let settings = await Settings.findOne({ companyId });
        if (!settings) {
            settings = new Settings({ companyId });
        }

        if (price) settings.price = price;
        if (currency) settings.currency = currency;
        
        await settings.save();
        res.status(200).json(settings);
    } catch (error) {
        console.error('Ошибка при обновлении настроек:', error.message);
        res.status(500).send('Ошибка сервера.');
    }
});


// На сервере (например, в Express.js)
router.put('/globalBonus', auth, async (req, res) => {
    const { globalReferralBonusPercentage } = req.body;
    try {
        const companyId = getCompanyIdFromRequest(req);
        if (!companyId) {
            return res.status(403).json({ message: 'Компания не указана' });
        }

        let settings = await Settings.findOne({ companyId });
        if (!settings) {
            settings = new Settings({ companyId });
        }

        settings.globalReferralBonusPercentage = globalReferralBonusPercentage;
        await settings.save();
        res.json({ message: 'Общий процент бонуса обновлен' });
    } catch (error) {
        res.status(500).json({ message: 'Ошибка при обновлении настроек' });
    }
});


// Получение глобального процента
router.get('/getGlobalBonus', auth, async (req, res) => {
    try {
        const companyId = getCompanyIdFromRequest(req);
        if (!companyId) {
            return res.status(403).json({ message: 'Компания не указана' });
        }

        const settings = await Settings.findOne({ companyId });
        res.status(200).json({ globalReferralBonusPercentage: settings?.globalReferralBonusPercentage ?? 0 });
    } catch (error) {
        res.status(500).json({ message: 'Ошибка при получении настроек' });
    }
});




// Контакты
router.post('/updateContacts', auth, async (req, res) => {
    try {
        const {phone, whatsappPhone, whatsappLink, instagram, telegramId, telegramLink} = req.body;
        const companyId = getCompanyIdFromRequest(req);
        if (!companyId) {
            return res.status(403).json({ message: 'Компания не указана' });
        }

        // Получаем текущие настройки или создаем новые
        let contacts = await Contacts.findOne({ companyId });
        if (!contacts) {
            contacts = new Contacts({ companyId });
        }

        // Обновляем поля настроек
        if (phone) contacts.phone = phone;
        if (whatsappPhone) contacts.whatsappPhone = whatsappPhone;
        if (whatsappLink) contacts.whatsappLink = whatsappLink;
        if (instagram) contacts.instagram = instagram;
        if (telegramId) contacts.telegramId = telegramId;
        if (telegramLink) contacts.telegramLink = telegramLink;


        // Сохраняем изменения в базе данных
        await contacts.save();
        res.status(200).json(contacts); // Возвращаем обновленные настройки

    } catch (error) {
        console.error('Ошибка при обновлении настроек:', error.message);
        res.status(500).send('Ошибка сервера.');
    }
});



// Маршрут для получения настроек
router.get('/getContacts', auth, async (req, res) => {
    try {
        const companyId = getCompanyIdFromRequest(req);
        if (!companyId) {
            return res.status(403).json({ message: 'Компания не указана' });
        }

        const contacts = await Contacts.findOne({ companyId });
        res.status(200).json(contacts || {});
    } catch (error) {
        console.error('Ошибка при получении настроек:', error.message);
        res.status(500).send('Ошибка сервера.');
    }
});

// Баннер
router.post('/updateBanner', async (req, res) => {
    try {
        const { title, description, imageUrl } = req.body;

        let banner = await Banner.findOne();
        if (!banner) {
            banner = new Banner();
        }

        if (title) banner.title = title;
        if (description) banner.description = description;
        if (imageUrl) banner.imageUrl = imageUrl;

        await banner.save();
        res.status(200).json(banner);
    } catch (error) {
        console.error('Ошибка при обновлении баннера:', error.message);
        res.status(500).send('Ошибка сервера.');
    }
});

router.get('/getBanner', async (req, res) => {
    try {
        const banner = await Banner.findOne();
        res.status(200).json(banner);
    } catch (error) {
        console.error('Ошибка при получении баннера:', error.message);
        res.status(500).send('Ошибка сервера.');
    }
});




module.exports = router;