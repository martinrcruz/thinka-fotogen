const pg = require('pg');
const OpenAI = require('openai');
require('dotenv').config();

const { Pool } = pg;
const pool = new Pool({
    connectionString: process.env.DATABASE_URL,
});

const openai = new OpenAI({
    apiKey: process.env.OPENAI_API_KEY,
});

const BATCH_SIZE = 10;

async function enrichProducts() {
    try {
        console.log('Fetching products missing enrichment...');
        const { rows: products } = await pool.query(
            'SELECT id, descripcion, brand, modelos, grupo_foto FROM products WHERE categoria IS NULL OR descripcion_producto IS NULL ORDER BY id'
        );

        console.log(`Found ${products.length} products to enrich.`);

        for (let i = 0; i < products.length; i += BATCH_SIZE) {
            const batch = products.slice(i, i + BATCH_SIZE);
            console.log(`Processing batch ${i / BATCH_SIZE + 1} of ${Math.ceil(products.length / BATCH_SIZE)}`);

            await Promise.all(batch.map(async (product) => {
                console.log(`Enriching product ${product.id}: ${product.descripcion}`);

                let categoria = '';
                // Local Inference from grupo_foto
                if (product.grupo_foto && product.grupo_foto.includes('|')) {
                    categoria = product.grupo_foto.split('|')[1].trim();
                }

                // AI Inference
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

                try {
                    const completion = await openai.chat.completions.create({
                        model: "gpt-4o-mini",
                        messages: [{ role: "system", content: "You are a hardware and electrical supply expert." }, { role: "user", content: prompt }],
                        response_format: { type: "json_object" }
                    });

                    const aiData = JSON.parse(completion.choices[0].message.content || '{}');

                    const finalCategoria = categoria || aiData.categoria || 'General';
                    const descripcion_producto = aiData.descripcion_producto || '';
                    const technical_specs = JSON.stringify(aiData.technical_specs || {});

                    await pool.query(
                        'UPDATE products SET categoria = $1, descripcion_producto = $2, technical_specs = $3, updated_at = NOW() WHERE id = $4',
                        [finalCategoria, descripcion_producto, technical_specs, product.id]
                    );

                    console.log(`Successfully enriched product ${product.id}`);
                } catch (aiError) {
                    console.error(`Error enriching product ${product.id} with AI:`, aiError.message);
                }
            }));
        }

        console.log('Enrichment process completed.');
        process.exit(0);
    } catch (error) {
        console.error('Enrichment error:', error);
        process.exit(1);
    }
}

enrichProducts();
