export async function onRequestPost(context) {
  const { request, env } = context;

  try {
    const body = await request.json();
    const inputPin = String(body.pin || '').trim();

    if (!inputPin) {
      return Response.json({ error: 'Password wajib diisi' }, { status: 400 });
    }

    const row = await env.DB.prepare(
      "SELECT value FROM admin_config WHERE key = 'admin_pin'"
    ).first();

    if (!row || row.value !== inputPin) {
      return Response.json({ error: 'Password salah, lu bukan Admin' }, { status: 401 });
    }

    const token = crypto.randomUUID();
    const expiresAt = Date.now() + 12 * 60 * 60 * 1000;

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

export async function onRequestDelete(context) {
  const { request, env } = context;
  try {
    const authHeader = request.headers.get('Authorization') || '';
    const token = authHeader.replace(/^Bearer\s+/i, '').trim();
    if (token) {
      await env.DB.prepare('DELETE FROM admin_sessions WHERE token = ?')
        .bind(token)
        .run();
    }
    return Response.json({ ok: true });
  } catch (err) {
    return Response.json({ ok: true });
  }
}
