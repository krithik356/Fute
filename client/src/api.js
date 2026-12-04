// The only place the UI talks to the server. It echoes the CSRF cookie into a header on
// state-changing requests. Hiding a button in the UI is convenience; the server enforces access.
const readCookie = (name) =>
  document.cookie.split('; ').find((c) => c.startsWith(`${name}=`))?.split('=')[1] || '';

export async function api(path, { method = 'GET', body } = {}) {
  const headers = {};
  const isForm = body instanceof FormData; // file upload: the browser sets the multipart header itself
  if (body !== undefined && !isForm) headers['Content-Type'] = 'application/json';
  if (method !== 'GET') headers['X-CSRF-Token'] = readCookie('pcd_csrf');

  const res = await fetch(`/api${path}`, {
    method,
    headers,
    credentials: 'same-origin',
    body: body === undefined ? undefined : isForm ? body : JSON.stringify(body),
  });
  const data = await res.json().catch(() => null);
  if (!res.ok) throw Object.assign(new Error(data?.error || 'Request failed'), { status: res.status });
  return data;
}
