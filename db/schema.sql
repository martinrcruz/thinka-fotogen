-- PostgreSQL Schema for Products

CREATE TABLE IF NOT EXISTS products (
    id SERIAL PRIMARY KEY,
    codigo TEXT UNIQUE,
    descripcion TEXT,
    precio TEXT,
    brand TEXT,
    modelos TEXT,
    grupo_foto TEXT,
    busqueda_recomendada TEXT,
    fuente_sugerida TEXT,
    google_imagenes TEXT,
    google_imagenes_sitio TEXT,
    image_url TEXT,
    image_base64 TEXT,
    categoria TEXT,
    descripcion_producto TEXT,
    technical_specs JSONB,
    status TEXT DEFAULT 'pending',
    created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);
