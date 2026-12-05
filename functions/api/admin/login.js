export async function onRequestPost(context) {
  const { request, env } = context;

  try {
    const body = await request.json();
    const inputPin = String(body.pin || '').trim();

    if (!inputPin) {
      return Response.json({ error: 'PIN wajib diisi' }, { status: 400 });
    }

    // Ambil PIN yang tersimpan di Cloudflare D1
    const row = await env.DB.prepare(
      "SELECT value FROM admin_config WHERE key = 'admin_pin'"
    ).first();

    if (!row || row.value !== inputPin) {
      return Response.json({ error: 'PIN salah' }, { status: 401 });
    }

    // Buat token sesi acak yang berlaku selama 12 jam
    const token = crypto.randomUUID();
    const expiresAt = Date.now() + 12 * 60 * 60 * 1000;

    // Hapus sesi kedaluwarsa & simpan sesi baru
    await env.DB.prepare('DELETE FROM admin_sessions WHERE expires_at < ?')
      .bind(Date.now())
      .run();

    await env.DB.prepare(
      'INSERT INTO admin_sessions (token, expires_at) VALUES (?, ?)'
    )
      .bind(token, expiresAt)
      .run();

    return Response.json({ ok: true, token, expiresAt });
  } catch (err) {
    return Response.json({ error: 'Gagal memproses login' }, { status: 500 });
  }
}
