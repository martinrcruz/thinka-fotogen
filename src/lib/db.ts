import pg from 'pg';

const { Pool } = pg;

const connectionString = import.meta.env?.DATABASE_URL || process.env.DATABASE_URL;

const pool = new Pool({
  connectionString,
});

export const query = (text: string, params?: any[]) => pool.query(text, params);

export default pool;
