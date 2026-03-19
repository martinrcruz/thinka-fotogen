import type { APIRoute } from 'astro';
import pool from '../../lib/db';
import openai from '../../lib/openai';
import axios from 'axios';
import * as cheerio from 'cheerio';

export const prerender = false;

/**
 * Scrapes the first image URL from a Google Search results page.
 */
async function scrapeGoogleImage(searchUrl: string): Promise<string | null> {
    try {
        const { data } = await axios.get(searchUrl, {
            headers: {
                'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/91.0.4472.124 Safari/537.36'
            },
            timeout: 5000
        });

        const $ = cheerio.load(data);
        const imgTags = $('img');

        for (let i = 0; i < imgTags.length; i++) {
            const src = $(imgTags[i]).attr('src') || $(imgTags[i]).attr('data-src');
            if (src && !src.includes('googlelogo') && !src.includes('cleardot') && (src.startsWith('http') || src.startsWith('data:image'))) {
                const isSmall = src.length < 500 && src.startsWith('data');
                if (!isSmall) {
                    return src;
                }
            }
        }
        return null;
    } catch (error: any) {
        return null;
    }
}

export const POST: APIRoute = async ({ request }) => {
    try {
        const { productIds } = await request.json();

        for (const id of productIds) {
            console.log(`Processing product ID: ${id}`);
            const { rows } = await pool.query('SELECT * FROM products WHERE id = $1', [id]);
            const product = rows[0];

            if (!product) continue;

            // 1. DATA ENRICHMENT (Category, Description, Specs)
            let categoria = '';
            if (product.grupo_foto && product.grupo_foto.includes('|')) {
                categoria = product.grupo_foto.split('|')[1].trim();
            }

            const prompt = `Analyze this electrical/hardware product and provide detailed information in Spanish.
Product: "${product.descripcion}"
Brand: "${product.brand || 'Unknown'}"
Models/ Specs: "${product.modelos || 'None'}"
Current Category Group: "${product.grupo_foto || 'None'}"

You must return a valid JSON object with exactly these fields:
{
  "categoria": "A concise category name (e.g., 'Interruptores', 'Cables', 'Iluminación')",
  "descripcion_producto": "A technical description of 2-3 sentences in Spanish.",
  "technical_specs": {
    "key": "value"
  }
}
Note: Break down technical data into 'technical_specs' (e.g., material, voltage, amperage, dimensions).
If you can infer the brand from the description, use it.
Return ONLY the JSON object.`;

            let enrichedData: any = {};
            try {
                const completion = await openai.chat.completions.create({
                    model: "gpt-4o-mini",
                    messages: [{ role: "system", content: "You are a hardware and electrical supply expert." }, { role: "user", content: prompt }],
                    response_format: { type: "json_object" }
                });
                enrichedData = JSON.parse(completion.choices[0].message.content || '{}');
            } catch (aiError: any) {
                console.error(`AI enrichment error for product ${id}:`, aiError.message);
            }

            const finalCategoria = categoria || enrichedData.categoria || 'General';
            const descripcion_producto = enrichedData.descripcion_producto || '';
            const technical_specs = enrichedData.technical_specs || {};

            // 2. IMAGE ENRICHMENT
            let imageUrl: string | null = null;
            if (product.google_imagenes && product.google_imagenes.includes('google.com')) {
                imageUrl = await scrapeGoogleImage(product.google_imagenes);
            }

            if (!imageUrl) {
                const imgPrompt = `Given the product: "${product.descripcion}" (Code: ${product.codigo}, Brand: ${product.brand}), 
        return ONLY a direct public URL to a high-quality JPG/PNG image of this product. 
        Response format: Just the URL, nothing else.`;

                try {
                    const completion = await openai.chat.completions.create({
                        model: "gpt-4o-mini",
                        messages: [{ role: "user", content: imgPrompt }],
                    });
                    imageUrl = completion.choices[0].message.content?.trim() || null;
                    if (imageUrl && !imageUrl.startsWith('http')) imageUrl = null;
                } catch (imgAiError) {
                    console.error(`AI image URL error for product ${id}`);
                }
            }

            let fullBase64: string | null = null;
            let status = 'completed';

            if (imageUrl) {
                try {
                    const response = await axios.get(imageUrl, { responseType: 'arraybuffer', timeout: 8000 });
                    const base64Image = Buffer.from(response.data, 'binary').toString('base64');
                    const mimeType = response.headers['content-type'] || 'image/jpeg';
                    fullBase64 = `data:${mimeType};base64,${base64Image}`;
                } catch (downloadError: any) {
                    console.error(`Failed to download image from ${imageUrl}:`, downloadError.message);
                    status = 'error_downloading';
                }
            } else {
                status = 'error_no_url';
            }

            // 3. FINAL UPDATE
            await pool.query(
                `UPDATE products SET 
                    categoria = $1, 
                    descripcion_producto = $2, 
                    technical_specs = $3, 
                    image_url = $4, 
                    image_base64 = $5, 
                    status = $6, 
                    updated_at = NOW() 
                 WHERE id = $7`,
                [finalCategoria, descripcion_producto, JSON.stringify(technical_specs), imageUrl, fullBase64, status, id]
            );
        }

        return new Response(JSON.stringify({ message: 'Processing completed' }), { status: 200 });
    } catch (error: any) {
        console.error('Processing error:', error);
        return new Response(JSON.stringify({ error: error.message }), { status: 500 });
    }
};
