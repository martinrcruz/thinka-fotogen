import type { APIRoute } from 'astro';
import { query } from '../../lib/db';
import * as xlsx from 'xlsx';

export const prerender = false;

export const GET: APIRoute = async () => {
    try {
        const { rows } = await query('SELECT * FROM products ORDER BY id ASC');

        const worksheet = xlsx.utils.json_to_sheet(rows.map(row => ({
            codigo: row.codigo,
            descripcion: row.descripcion,
            precio: row.precio,
            brand: row.brand,
            modelos: row.modelos,
            grupo_foto: row.grupo_foto,
            busqueda_recomendada: row.busqueda_recomendada,
            fuente_sugerida: row.fuente_sugerida,
            google_imagenes: row.google_imagenes,
            google_imagenes_sitio: row.google_imagenes_sitio,
            image_url: row.image_url,
            image_base64: row.image_base64,
            status: row.status
        })));

        const workbook = xlsx.utils.book_new();
        xlsx.utils.book_append_sheet(workbook, worksheet, 'Products');

        const buffer = xlsx.write(workbook, { type: 'buffer', bookType: 'xlsx' });

        return new Response(buffer, {
            status: 200,
            headers: {
                'Content-Type': 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
                'Content-Disposition': 'attachment; filename="enriched_products.xlsx"'
            }
        });
    } catch (error: any) {
        console.error('Export error:', error);
        return new Response(JSON.stringify({ error: error.message }), { status: 500 });
    }
};
