import { neon } from '@neondatabase/serverless';

export async function onRequest(context) {
  const { request, env } = context;
  const url = new URL(request.url);
  const action = url.searchParams.get('action');

  const corsHeaders = {
    'Access-Control-Allow-Origin': '*',
    'Access-Control-Allow-Methods': 'GET, POST, PATCH, DELETE, OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type, Prefer',
    'Content-Type': 'application/json',
  };

  if (request.method === 'OPTIONS') {
    return new Response(null, { headers: corsHeaders });
  }

  // =========================================================
  // ENDPOINT TESTIMONI DARI 1 FOLDER GOOGLE DRIVE (OPSI 2)
  // =========================================================
  if (action === 'testimonials' && request.method === 'GET') {
    try {
      const apiKey = env.GOOGLE_DRIVE_API_KEY;
      const rawFolder = env.TESTIMONIAL_FOLDER_ID || '';
      const folderMatch = rawFolder.match(/\/folders\/([a-zA-Z0-9_-]+)/) || rawFolder.match(/[?&]id=([a-zA-Z0-9_-]+)/);
      const folderId = folderMatch ? folderMatch[1] : rawFolder.trim();

      if (!apiKey || !folderId) {
        return new Response(
          JSON.stringify({ error: 'GOOGLE_DRIVE_API_KEY atau TESTIMONIAL_FOLDER_ID belum diatur di Cloudflare.' }),
          { status: 500, headers: corsHeaders }
        );
      }

      const query = encodeURIComponent(`'${folderId}' in parents and mimeType contains 'image/' and trashed = false`);
      const driveApiUrl = `https://www.googleapis.com/drive/v3/files?q=${query}&fields=files(id,name,createdTime)&orderBy=createdTime%20desc&pageSize=100&key=${apiKey}`;

      const driveRes = await fetch(driveApiUrl);
      const driveData = await driveRes.json();

      if (!driveRes.ok) {
        return new Response(
          JSON.stringify({ error: driveData.error?.message || 'Gagal membaca folder Google Drive' }),
          { status: driveRes.status, headers: corsHeaders }
        );
      }

      const photos = (driveData.files || []).map((file) => ({
        id: file.id,
        url: `https://lh3.googleusercontent.com/d/${file.id}`,
      }));

      return new Response(JSON.stringify({ photos }), { status: 200, headers: corsHeaders });
    } catch (err) {
      return new Response(JSON.stringify({ error: err.message }), { status: 500, headers: corsHeaders });
    }
  }

  // =========================================================
  // DATABASE NEON (PRODUK, MEMBER & KODE STAMP)
  // =========================================================
  const sql = neon(env.DATABASE_URL);

  try {
    // --- MEMBER & STAMP ENDPOINTS ---
    if (action === 'get_member_profile') {
      const username = (url.searchParams.get('username') || '').trim();
      const rows = await sql`SELECT id, username, stamps FROM members WHERE LOWER(username) = LOWER(${username}) LIMIT 1`;
      if (!rows.length) return new Response(JSON.stringify({ deleted: true, error: 'Member tidak ditemukan' }), { status: 404, headers: corsHeaders });
      return new Response(JSON.stringify(rows[0]), { status: 200, headers: corsHeaders });
    }

    if (action === 'login_member' && request.method === 'POST') {
      const { username, password } = await request.json();
      const rows = await sql`SELECT id, username, stamps FROM members WHERE LOWER(username) = LOWER(${username.trim()}) AND password = ${password} LIMIT 1`;
      if (!rows.length) return new Response(JSON.stringify({ error: 'Username atau password salah!' }), { status: 401, headers: corsHeaders });
      return new Response(JSON.stringify(rows[0]), { status: 200, headers: corsHeaders });
    }

    if (action === 'change_password' && request.method === 'PATCH') {
      const { username, oldPassword, newPassword } = await request.json();
      const rows = await sql`SELECT id FROM members WHERE LOWER(username) = LOWER(${username}) AND password = ${oldPassword} LIMIT 1`;
      if (!rows.length) return new Response(JSON.stringify({ error: 'Password lama salah!' }), { status: 400, headers: corsHeaders });
      await sql`UPDATE members SET password = ${newPassword} WHERE id = ${rows[0].id}`;
      return new Response(JSON.stringify({ success: true }), { status: 200, headers: corsHeaders });
    }

    if (action === 'claim_stamp' && request.method === 'POST') {
      const { username, code } = await request.json();
      const members = await sql`SELECT id, stamps FROM members WHERE LOWER(username) = LOWER(${username}) LIMIT 1`;
      if (!members.length) return new Response(JSON.stringify({ error: 'Member tidak ditemukan' }), { status: 404, headers: corsHeaders });

      const codes = await sql`SELECT * FROM stamp_codes WHERE UPPER(code) = UPPER(${code}) LIMIT 1`;
      if (!codes.length) return new Response(JSON.stringify({ error: 'Kode tidak valid!' }), { status: 404, headers: corsHeaders });

      const stampCode = codes[0];
      if (stampCode.is_used) return new Response(JSON.stringify({ error: 'Kode sudah pernah digunakan!' }), { status: 400, headers: corsHeaders });

      const createdAt = new Date(stampCode.created_at).getTime();
      if (Date.now() - createdAt > 24 * 60 * 60 * 1000) {
        return new Response(JSON.stringify({ error: 'Kode sudah kedaluwarsa (lebih dari 1 hari)!' }), { status: 400, headers: corsHeaders });
      }

      const newStamps = Math.min((members[0].stamps || 0) + 1, 10);
      await sql`UPDATE members SET stamps = ${newStamps} WHERE id = ${members[0].id}`;
      await sql`UPDATE stamp_codes SET is_used = true, used_by = ${username} WHERE id = ${stampCode.id}`;

      return new Response(JSON.stringify({ stamps: newStamps }), { status: 200, headers: corsHeaders });
    }

    if (action === 'redeem_reward' && request.method === 'POST') {
      const { username } = await request.json();
      await sql`UPDATE members SET stamps = 0 WHERE LOWER(username) = LOWER(${username})`;
      return new Response(JSON.stringify({ stamps: 0 }), { status: 200, headers: corsHeaders });
    }

    if (action === 'list_members') {
      const rows = await sql`SELECT id, username, password, stamps FROM members ORDER BY id DESC`;
      return new Response(JSON.stringify(rows), { status: 200, headers: corsHeaders });
    }

    if (action === 'create_member' && request.method === 'POST') {
      const { username, password, stamps } = await request.json();
      await sql`INSERT INTO members (username, password, stamps) VALUES (${username.trim()}, ${password}, ${stamps || 0})`;
      return new Response(JSON.stringify({ success: true }), { status: 201, headers: corsHeaders });
    }

    if (action === 'update_member' && request.method === 'PATCH') {
      const { id, stamps } = await request.json();
      await sql`UPDATE members SET stamps = ${stamps} WHERE id = ${id}`;
      return new Response(JSON.stringify({ success: true }), { status: 200, headers: corsHeaders });
    }

    if (action === 'delete_member' && request.method === 'DELETE') {
      const id = url.searchParams.get('id');
      await sql`DELETE FROM members WHERE id = ${id}`;
      return new Response(JSON.stringify({ success: true }), { status: 200, headers: corsHeaders });
    }

    if (action === 'list_codes') {
      const rows = await sql`SELECT id, code, is_used, used_by, created_at FROM stamp_codes ORDER BY id DESC`;
      const mapped = rows.map(r => ({
        ...r,
        is_expired: !r.is_used && (Date.now() - new Date(r.created_at).getTime() > 24 * 60 * 60 * 1000)
      }));
      return new Response(JSON.stringify(mapped), { status: 200, headers: corsHeaders });
    }

    if (action === 'create_code' && request.method === 'POST') {
      const { code } = await request.json();
      await sql`INSERT INTO stamp_codes (code, is_used, created_at) VALUES (${code.trim().toUpperCase()}, false, NOW())`;
      return new Response(JSON.stringify({ success: true }), { status: 201, headers: corsHeaders });
    }

    if (action === 'delete_code' && request.method === 'DELETE') {
      const id = url.searchParams.get('id');
      await sql`DELETE FROM stamp_codes WHERE id = ${id}`;
      return new Response(JSON.stringify({ success: true }), { status: 200, headers: corsHeaders });
    }

    // --- PRODUCTS CRUD ---
    if (request.method === 'GET') {
      const products = await sql`SELECT * FROM products ORDER BY id ASC`;
      return new Response(JSON.stringify(products), { status: 200, headers: corsHeaders });
    }

    if (request.method === 'POST') {
      const b = await request.json();
      await sql`
        INSERT INTO products (name, category, stock, price, price_3d, price_7d, price_1m, image, description)
        VALUES (${b.name}, ${b.category}, ${b.stock}, ${b.price}, ${b.price_3d || 0}, ${b.price_7d || 0}, ${b.price_1m || 0}, ${b.image || ''}, ${b.description || ''})
      `;
      return new Response(JSON.stringify({ success: true }), { status: 201, headers: corsHeaders });
    }

    if (request.method === 'PATCH') {
      const id = url.searchParams.get('id');
      const b = await request.json();
      await sql`
        UPDATE products SET
          name = ${b.name}, category = ${b.category}, stock = ${b.stock},
          price = ${b.price}, price_3d = ${b.price_3d || 0}, price_7d = ${b.price_7d || 0},
          price_1m = ${b.price_1m || 0}, image = ${b.image || ''}, description = ${b.description || ''}
        WHERE id = ${id}
      `;
      return new Response(JSON.stringify({ success: true }), { status: 200, headers: corsHeaders });
    }

    if (request.method === 'DELETE') {
      const id = url.searchParams.get('id');
      await sql`DELETE FROM products WHERE id = ${id}`;
      return new Response(JSON.stringify({ success: true }), { status: 200, headers: corsHeaders });
    }

    return new Response(JSON.stringify({ error: 'Method tidak didukung' }), { status: 405, headers: corsHeaders });
  } catch (err) {
    return new Response(JSON.stringify({ error: err.message }), { status: 500, headers: corsHeaders });
  }
}
