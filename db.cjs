'use strict';
const mysql = require('mysql2');
const required = ['DB_USER', 'DB_PASSWORD', 'DB_NAME'];
const missing = required.filter(key => !process.env[key]);
if (missing.length) throw new Error('Missing MySQL environment configuration: ' + missing.join(', '));
const port = Number(process.env.DB_PORT || 3306);
if (!Number.isInteger(port) || port < 1 || port > 65535) throw new Error('Invalid DB_PORT');
const pool = mysql.createPool({
  host: process.env.DB_HOST || 'localhost',
  port,
  user: process.env.DB_USER,
  password: process.env.DB_PASSWORD,
  database: process.env.DB_NAME,
  waitForConnections: true,
  connectionLimit: 10,
  queueLimit: 0,
  charset: 'utf8mb4',
  timezone: 'Z'
});
module.exports = pool;
