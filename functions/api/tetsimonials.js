export async function onRequestGet(context) {
  const { env } = context;
  const FOLDER_ID = '1CFjASSitfpCX_AIASTyTYbrnccQFy2tp';
  const API_KEY = env.GOOGLE_DRIVE_API_KEY;

  if (!API_KEY) {
    return new Response(JSON.stringify({ error: 'GOOGLE_DRIVE_API_KEY belum diatur di Cloudflare Environment Variables' }), {
      status: 500,
      headers: { 'Content-Type': 'application/json' }
    });
  }

  const query = encodeURIComponent(`'${FOLDER_ID}' in parents and mimeType contains 'image/' and trashed = false`);
  const fields = encodeURIComponent('files(id,name,createdTime)');
  const orderBy = encodeURIComponent('createdTime desc');
  const url = `https://www.googleapis.com/drive/v3/files?q=${query}&fields=${fields}&orderBy=${orderBy}&pageSize=100&key=${API_KEY}`;

  try {
    const res = await fetch(url);
    const data = await res.json();

    if (!res.ok) {
      return new Response(JSON.stringify({ error: data.error?.message || 'Gagal mengambil file Drive' }), {
        status: res.status,
        headers: { 'Content-Type': 'application/json' }
      });
    }

    const fileIds = (data.files || []).map((file) => file.id);

    return new Response(JSON.stringify({ files: fileIds }), {
      status: 200,
      headers: {
        'Content-Type': 'application/json',
        'Cache-Control': 'no-store, max-age=0'
      }
    });
  } catch (err) {
    return new Response(JSON.stringify({ error: err.message }), {
      status: 500,
      headers: { 'Content-Type': 'application/json' }
    });
  }
}
