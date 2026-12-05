export async function onRequest(context) {
  const { request, env } = context;
  const url = new URL(request.url);

  const corsHeaders = {
    'Access-Control-Allow-Origin': '*',
    'Access-Control-Allow-Methods': 'GET, POST, PATCH, DELETE, OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type',
    'Content-Type': 'application/json',
    'Cache-Control': 'no-store, no-cache, must-revalidate'
  };

  if (request.method === 'OPTIONS') {
    return new Response(null, { status: 204, headers: corsHeaders });
  }

  try {
    // 1. GET: Ambil semua produk
    if (request.method === 'GET') {
      const { results } = await env.DB.prepare(
        'SELECT * FROM products ORDER BY id ASC'
      ).all();
      return new Response(JSON.stringify(results), { status: 200, headers: corsHeaders });
    }

    // 2. POST: Tambah produk baru
    if (request.method === 'POST') {
      const b = await request.json();
      const info = await env.DB.prepare(
        `INSERT INTO products (name, category, stock, price, price_3d, price_7d, price_1m, image, description)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`
      )
        .bind(
          b.name,
          b.category || 'UMUM',
          Number(b.stock) || 0,
          Number(b.price) || 0,
          Number(b.price_3d) || 0,
          Number(b.price_7d) || 0,
          Number(b.price_1m) || 0,
          b.image || '',
          b.description || ''
        )
        .run();

      return new Response(JSON.stringify({ success: true, id: info.meta.last_row_id }), {
        status: 201,
        headers: corsHeaders
      });
    }

    // 3. PATCH: Update produk
    if (request.method === 'PATCH') {
      const id = url.searchParams.get('id');
      const b = await request.json();
      await env.DB.prepare(
        `UPDATE products SET
          name = ?, category = ?, stock = ?, price = ?,
          price_3d = ?, price_7d = ?, price_1m = ?,
          image = ?, description = ?, updated_at = CURRENT_TIMESTAMP
         WHERE id = ?`
      )
        .bind(
          b.name,
          b.category || 'UMUM',
          Number(b.stock) || 0,
          Number(b.price) || 0,
          Number(b.price_3d) || 0,
          Number(b.price_7d) || 0,
          Number(b.price_1m) || 0,
          b.image || '',
          b.description || '',
          Number(id)
        )
        .run();

      return new Response(JSON.stringify({ success: true }), { status: 200, headers: corsHeaders });
    }

    // 4. DELETE: Hapus produk
    if (request.method === 'DELETE') {
      const id = url.searchParams.get('id');
      await env.DB.prepare('DELETE FROM products WHERE id = ?').bind(Number(id)).run();
      return new Response(JSON.stringify({ success: true }), { status: 200, headers: corsHeaders });
    }

    return new Response(JSON.stringify({ error: 'Method tidak didukung' }), { status: 405, headers: corsHeaders });
  } catch (err) {
    return new Response(JSON.stringify({ error: err.message }), { status: 500, headers: corsHeaders });
  }
}
