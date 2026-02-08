import { Sequelize } from "sequelize";
import dotenv from 'dotenv';

dotenv.config();

// Database configuration dengan environment variables dan fallback ke development
const db = new Sequelize(
    process.env.DB_NAME || 'simaset_db',
    process.env.DB_USER || 'root',
    process.env.DB_PASSWORD || '',
    {
        host: process.env.DB_HOST || 'localhost',
        port: process.env.DB_PORT || 3306,
        dialect: 'mysql',
        logging: process.env.NODE_ENV === 'development' ? console.log : false, // Log queries hanya di development
        pool: {
            max: 5,
            min: 0,
            acquire: 30000,
            idle: 10000
        }
    }
);

export default db;