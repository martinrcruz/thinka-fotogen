const fs = require('fs');
const { parse } = require('csv-parse/sync');
const pg = require('pg');
require('dotenv').config();

const { Pool } = pg;
const pool = new Pool({
    connectionString: process.env.DATABASE_URL,
});

async function importCsv() {
    try {
        const csvFilePath = '/Users/martin/Documents/THINKA/THINKA/thinka-solutions/thinka-fotos/planilla/listado_productos_lubea - Hoja 1.csv';
        const fileContent = fs.readFileSync(csvFilePath, 'utf-8');

        console.log('Parsing CSV...');
        const records = parse(fileContent, {
            columns: true,
            skip_empty_lines: true,
            trim: true
        });

        console.log(`Inserting ${records.length} records into the database...`);

        // Clear the table first just in case
        await pool.query('TRUNCATE TABLE products RESTART IDENTITY CASCADE;');

        for (const record of records) {
            await pool.query(
                `INSERT INTO products (
          codigo, descripcion, precio, brand, modelos, grupo_foto, 
          busqueda_recomendada, fuente_sugerida, google_imagenes, google_imagenes_sitio
        ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)`,
                [
                    record.codigo,
                    record.descripcion,
                    record.precio,
                    record.brand,
                    record.modelos,
                    record.grupo_foto,
                    record.busqueda_recomendada,
                    record.fuente_sugerida,
                    record.google_imagenes,
                    record.google_imagenes_sitio
                ]
            );
        }

        console.log('Import completed successfully.');
        process.exit(0);
    } catch (error) {
        console.error('Import error:', error);
        process.exit(1);
    }
}

importCsv();
