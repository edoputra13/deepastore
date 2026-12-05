async function verifyAdmin(request, env) {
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

export async function onRequestGet(context) {
  const { env } = context;
  try {
    const row = await env.DB.prepare(
      "SELECT value FROM admin_config WHERE key = 'admin_status'"
    ).first();

    const status = row && row.value === 'ON' ? 'ON' : 'OFF';
    return Response.json(
      { status },
      { headers: { 'Cache-Control': 'no-store' } }
    );
  } catch (err) {
    return Response.json({ status: 'OFF' }, { status: 200 });
  }
}

export async function onRequestPost(context) {
  const { request, env } = context;

  const isAuth = await verifyAdmin(request, env);
  if (!isAuth) {
    return Response.json({ error: 'Unauthorized' }, { status: 401 });
  }

  try {
    const body = await request.json();
    const nextStatus = String(body.status || 'OFF').toUpperCase() === 'ON' ? 'ON' : 'OFF';

    await env.DB.prepare(
      "INSERT INTO admin_config (key, value) VALUES ('admin_status', ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value"
    )
      .bind(nextStatus)
      .run();

    return Response.json({ ok: true, status: nextStatus });
  } catch (err) {
    return Response.json({ error: 'Gagal memperbarui status' }, { status: 500 });
  }
}
