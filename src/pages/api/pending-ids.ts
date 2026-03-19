import type { APIRoute } from 'astro';
import pool from '../../lib/db';

export const prerender = false;

export const GET: APIRoute = async () => {
    try {
        const { rows } = await pool.query(
            "SELECT id FROM products WHERE status = 'pending' OR status LIKE 'error%'"
        );
        const ids = rows.map(r => r.id);
        return new Response(JSON.stringify({ ids }), { status: 200 });
    } catch (error: any) {
        return new Response(JSON.stringify({ error: error.message }), { status: 500 });
    }
};
