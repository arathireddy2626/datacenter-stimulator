import mysql from 'mysql2/promise';

let pool;

export function getPool() {
  if (!process.env.MYSQL_DATABASE || !process.env.MYSQL_USER) {
    throw new Error('Set MYSQL_DATABASE and MYSQL_USER before using the application API.');
  }
  if (!pool) {
    const host = process.env.MYSQL_HOST || '127.0.0.1';
    const allowPublicKeyRetrieval = process.env.MYSQL_ALLOW_PUBLIC_KEY_RETRIEVAL === 'true';
    if (allowPublicKeyRetrieval && !['127.0.0.1', 'localhost', '::1'].includes(host)) {
      throw new Error('MYSQL_ALLOW_PUBLIC_KEY_RETRIEVAL is only supported for a local MySQL host.');
    }
    pool = mysql.createPool({
      host,
      port: Number(process.env.MYSQL_PORT || 3306),
      user: process.env.MYSQL_USER,
      password: process.env.MYSQL_PASSWORD || '',
      database: process.env.MYSQL_DATABASE,
      allowPublicKeyRetrieval,
      waitForConnections: true,
      connectionLimit: 10,
      charset: 'utf8mb4',
      timezone: 'Z',
      decimalNumbers: true,
    });
    pool.on('connection', (connection) => {
      connection.query("SET time_zone = '+00:00'", (error) => {
        if (error) console.error('Could not set the MySQL session timezone to UTC:', error.message);
      });
    });
  }
  return pool;
}

export async function closePool() {
  if (pool) {
    await pool.end();
    pool = null;
  }
}
