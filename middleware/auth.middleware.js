const jwt = require('jsonwebtoken')
const config = require('config')
const User = require('../models/User')

module.exports = async (req, res, next) => {
    if(req.method === 'OPTIONS'){
        return next()
    }

    try {
        const token = req.headers.authorization.split(' ')[1]
        if (!token){
            return res.status(401).json({message: 'Auth error'})
        }
        const decoded = jwt.verify(token, config.get('secretKey'))
        req.user = decoded
        req.userId = decoded.id

        // Если дополнительные поля не указаны в токене (для обратной совместимости), читаем из БД
        if (!req.user.role || !req.user.companyId) {
            const user = await User.findById(req.userId)
            if (user) {
                req.user.role = user.role
                req.user.companyId = user.companyId
                req.user.filialId = user.filialId
            }
        }

        next()
    } catch (e){
        return res.status(401).json({message: 'Auth error'})
    }
}