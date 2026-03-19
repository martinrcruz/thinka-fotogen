import type { APIRoute } from 'astro';
import { query } from '../../lib/db';
import { parse } from 'csv-parse/sync';
import * as xlsx from 'xlsx';

export const prerender = false;

export const POST: APIRoute = async ({ request }) => {
    try {
        const formData = await request.formData();
        const file = formData.get('file') as File;

        if (!file) {
            return new Response(JSON.stringify({ error: 'No file uploaded' }), { status: 400 });
        }

        const buffer = Buffer.from(await file.arrayBuffer());
        let data: any[] = [];

        if (file.name.endsWith('.csv')) {
            data = parse(buffer, {
                columns: true,
                skip_empty_lines: true,
            });
        } else if (file.name.endsWith('.xlsx')) {
            const workbook = xlsx.read(buffer);
            const sheetName = workbook.SheetNames[0];
            data = xlsx.utils.sheet_to_json(workbook.Sheets[sheetName]);
        } else {
            return new Response(JSON.stringify({ error: 'Invalid file format. Only .csv and .xlsx are supported.' }), { status: 400 });
        }

        // Map CSV/XLSX columns to DB columns
        // Headers: codigo,descripcion,precio,brand,modelos,grupo_foto,busqueda_recomendada,fuente_sugerida,google_imagenes,google_imagenes_sitio
        for (const row of data) {
            await query(
                `INSERT INTO products (
          codigo, descripcion, precio, brand, modelos, grupo_foto, 
          busqueda_recomendada, fuente_sugerida, google_imagenes, google_imagenes_sitio
        ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)
        ON CONFLICT (codigo) DO UPDATE SET
          descripcion = EXCLUDED.descripcion,
          precio = EXCLUDED.precio,
          brand = EXCLUDED.brand,
          modelos = EXCLUDED.modelos,
          grupo_foto = EXCLUDED.grupo_foto,
          busqueda_recomendada = EXCLUDED.busqueda_recomendada,
          fuente_sugerida = EXCLUDED.fuente_sugerida,
          google_imagenes = EXCLUDED.google_imagenes,
          google_imagenes_sitio = EXCLUDED.google_imagenes_sitio,
          updated_at = NOW()`,
                [
                    row.codigo || null,
                    row.descripcion || null,
                    row.precio || null,
                    row.brand || null,
                    row.modelos || null,
                    row.grupo_foto || null,
                    row.busqueda_recomendada || null,
                    row.fuente_sugerida || null,
                    row.google_imagenes || null,
                    row.google_imagenes_sitio || null
                ]
            );
        }

        return new Response(JSON.stringify({ message: `Successfully imported ${data.length} products.` }), { status: 200 });
    } catch (error: any) {
        console.error('Upload error:', error);
        return new Response(JSON.stringify({ error: error.message }), { status: 500 });
    }
};
