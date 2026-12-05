async function isAuthorized(request, env) {
  const authHeader = request.headers.get('Authorization') || '';
  const token = authHeader.replace(/^Bearer\s+/i, '').trim();
  if (!token) return false;

  const session = await env.DB.prepare(
    'SELECT token FROM admin_sessions WHERE token = ? AND expires_at > ?'
  )
    .bind(token, Date.now())
    .first();

  return Boolean(session);
}

// GET: Ambil seluruh daftar produk (Publik)
export async function onRequestGet(context) {
  const { env } = context;
  try {
    const { results } = await env.DB.prepare(
      'SELECT * FROM products ORDER BY id ASC'
    ).all();
    return Response.json(results || []);
  } catch (err) {
    return Response.json({ error: 'Gagal memuat produk' }, { status: 500 });
  }
}

// POST: Tambah produk baru (Khusus Admin)
export async function onRequestPost(context) {
  const { request, env } = context;
  if (!(await isAuthorized(request, env))) {
    return Response.json({ error: 'Sesi admin tidak valid atau kedaluwarsa' }, { status: 401 });
  }

  try {
    const body = await request.json();
    const name = String(body.name || '').trim();
    if (!name) {
      return Response.json({ error: 'Nama produk wajib diisi' }, { status: 400 });
    }

    const category = String(body.category || 'UMUM').trim().toUpperCase();
    const stock = Number(body.stock) || 0;
    const price = Number(body.price) || 0;
    const price3d = Number(body.price_3d) || 0;
    const price7d = Number(body.price_7d) || 0;
    const price1m = Number(body.price_1m) || 0;
    const image = String(body.image || '').trim();
    const description = String(body.description || '').trim();

    const info = await env.DB.prepare(
      `INSERT INTO products (name, category, stock, price, price_3d, price_7d, price_1m, image, description)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`
    )
      .bind(name, category, stock, price, price3d, price7d, price1m, image, description)
      .run();

    return Response.json({ ok: true, id: info.meta?.last_row_id }, { status: 201 });
  } catch (err) {
    return Response.json({ error: 'Gagal menambahkan produk' }, { status: 500 });
  }
}

// PATCH: Ubah produk berdasarkan ?id=... (Khusus Admin)
export async function onRequestPatch(context) {
  const { request, env } = context;
  if (!(await isAuthorized(request, env))) {
    return Response.json({ error: 'Sesi admin tidak valid atau kedaluwarsa' }, { status: 401 });
  }

  try {
    const url = new URL(request.url);
    const id = url.searchParams.get('id');
    if (!id) {
      return Response.json({ error: 'Parameter ID produk wajib ada' }, { status: 400 });
    }

    const body = await request.json();
    const name = String(body.name || '').trim();
    if (!name) {
      return Response.json({ error: 'Nama produk wajib diisi' }, { status: 400 });
    }

    const category = String(body.category || 'UMUM').trim().toUpperCase();
    const stock = Number(body.stock) || 0;
    const price = Number(body.price) || 0;
    const price3d = Number(body.price_3d) || 0;
    const price7d = Number(body.price_7d) || 0;
    const price1m = Number(body.price_1m) || 0;
    const image = String(body.image || '').trim();
    const description = String(body.description || '').trim();

    await env.DB.prepare(
      `UPDATE products
       SET name = ?, category = ?, stock = ?, price = ?, price_3d = ?, price_7d = ?, price_1m = ?, image = ?, description = ?
       WHERE id = ?`
    )
      .bind(name, category, stock, price, price3d, price7d, price1m, image, description, id)
      .run();

    return Response.json({ ok: true });
  } catch (err) {
    return Response.json({ error: 'Gagal memperbarui produk' }, { status: 500 });
  }
}

// DELETE: Hapus produk berdasarkan ?id=... (Khusus Admin)
export async function onRequestDelete(context) {
  const { request, env } = context;
  if (!(await isAuthorized(request, env))) {
    return Response.json({ error: 'Sesi admin tidak valid atau kedaluwarsa' }, { status: 401 });
  }

  try {
    const url = new URL(request.url);
    const id = url.searchParams.get('id');
    if (!id) {
      return Response.json({ error: 'Parameter ID produk wajib ada' }, { status: 400 });
    }

    await env.DB.prepare('DELETE FROM products WHERE id = ?')
      .bind(id)
      .run();

    return Response.json({ ok: true });
  } catch (err) {
    return Response.json({ error: 'Gagal menghapus produk' }, { status: 500 });
  }
}
