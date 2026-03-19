import type { APIRoute } from 'astro';
import pool from '../../lib/db';
import openai from '../../lib/openai';
import axios from 'axios';
import * as cheerio from 'cheerio';

export const prerender = false;

/**
 * Scrapes the first image URL from a Google Search results page (Image tab).
 * Uses a mobile/basic User-Agent to get simpler HTML.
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
            const { rows } = await pool.query('SELECT * FROM products WHERE id = $1', [id]);
            const product = rows[0];

            if (!product) continue;

            let imageUrl: string | null = null;

            // 1. OPTIMIZATION: Try Scraping first if search URL is provided (google_imagenes)
            if (product.google_imagenes && product.google_imagenes.includes('google.com')) {
                imageUrl = await scrapeGoogleImage(product.google_imagenes);
            }

            // 2. FALLBACK: Use OpenAI if scraping failed or no URL was available
            if (!imageUrl) {
                console.log(`Scraping failed or missing for product ${id}. Falling back to AI...`);
                const prompt = `Given the product: "${product.descripcion}" (Code: ${product.codigo}, Brand: ${product.brand}), 
        return ONLY a direct public URL to a high-quality JPG/PNG image of this product. 
        Response format: Just the URL, nothing else.`;

                const completion = await openai.chat.completions.create({
                    model: "gpt-4o-mini",
                    messages: [{ role: "user", content: prompt }],
                });

                imageUrl = completion.choices[0].message.content?.trim() || null;
                if (imageUrl && !imageUrl.startsWith('http')) {
                    imageUrl = null;
                }
            }

            if (imageUrl) {
                try {
                    // 3. Download image & Convert to Base64
                    const response = await axios.get(imageUrl, { responseType: 'arraybuffer', timeout: 10000 });
                    const base64Image = Buffer.from(response.data, 'binary').toString('base64');
                    const mimeType = response.headers['content-type'] || 'image/jpeg';
                    const fullBase64 = `data:${mimeType};base64,${base64Image}`;

                    // Update DB with success
                    await pool.query(
                        'UPDATE products SET image_url = $1, image_base64 = $2, status = $3, updated_at = NOW() WHERE id = $4',
                        [imageUrl, fullBase64, 'completed', id]
                    );
                } catch (downloadError: any) {
                    console.error(`Failed to download image from ${imageUrl}:`, downloadError.message);
                    await pool.query(
                        'UPDATE products SET image_url = $1, status = $2, updated_at = NOW() WHERE id = $3',
                        [imageUrl, 'error_downloading', id]
                    );
                }
            } else {
                // No URL found by any method
                await pool.query(
                    'UPDATE products SET status = $1, updated_at = NOW() WHERE id = $2',
                    ['error_no_url', id]
                );
            }
        }

        return new Response(JSON.stringify({ message: 'Processing completed' }), { status: 200 });
    } catch (error: any) {
        console.error('Processing error:', error);
        return new Response(JSON.stringify({ error: error.message }), { status: 500 });
    }
};
