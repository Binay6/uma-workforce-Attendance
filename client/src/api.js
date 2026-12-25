/**
 * FILE GUIDE: Browser-to-server boundary. These helpers attach the session token, normalize failures,
 * capture GPS, resize selfies and format IST timestamps. The server still validates location
 * and evidence; browser checks are not a security boundary.
 */

export async function api(path, options = {}, token) {
  // Use one relative API prefix so development proxy and production hosting work the same way.
  const response = await fetch('/api' + path, {
    ...options,
    signal: options.signal ?? AbortSignal.timeout(25000),
    headers: {
      ...(options.body ? { 'Content-Type': 'application/json' } : {}),
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    },
  });
  if (!response.ok) {
    let message = `Request failed (${response.status})`;
    try {
      message = (await response.json()).message || message;
    } catch {}
    const error = new Error(message);
    error.status = response.status;
    throw error;
  }
  // A successful DELETE may return no body; parsing empty JSON would throw.
  if (response.status === 204) return null;
  return response.json();
}
export const json = (method, body) => ({ method, body: JSON.stringify(body) });
/** Ask the browser for a fresh position rather than reuse an old cached location. */
export function gps() {
  return new Promise((resolve, reject) => {
    if (!navigator.geolocation) return reject(Error('GPS unavailable. Use localhost or HTTPS.'));
    navigator.geolocation.getCurrentPosition(
      (p) =>
        resolve({ lat: p.coords.latitude, lng: p.coords.longitude, accuracy: p.coords.accuracy }),
      (e) =>
        reject(
          Error(`Location: ${e.message}. Check browser permission and use localhost or HTTPS.`),
        ),
      { enableHighAccuracy: true, timeout: 20000, maximumAge: 0 },
    );
  });
}
/** Reduce image size before upload; release the browser object URL even if decoding fails. */
export async function photo(file) {
  if (!file || !file.type.startsWith('image/')) throw Error('Choose or capture an image.');
  const url = URL.createObjectURL(file);
  try {
    const img = new Image();
    img.src = url;
    await img.decode();
    // Preserve aspect ratio and cap the longest side to 640 pixels. Never enlarge small images.
    const scale = Math.min(1, 640 / Math.max(img.width, img.height)),
      canvas = document.createElement('canvas');
    canvas.width = Math.max(1, Math.round(img.width * scale));
    canvas.height = Math.max(1, Math.round(img.height * scale));
    canvas.getContext('2d').drawImage(img, 0, 0, canvas.width, canvas.height);
    return canvas.toDataURL('image/jpeg', 0.75);
  } finally {
    URL.revokeObjectURL(url);
  }
}
/** Produce the Indian business date, even if the device is using another timezone. */
export function today() {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Kolkata',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(new Date());
  const fields = Object.fromEntries(parts.map((part) => [part.type, part.value]));
  return `${fields.year}-${fields.month}-${fields.day}`;
}
export const time = (v) =>
  v
    ? new Date(v).toLocaleString('en-IN', {
        timeZone: 'Asia/Kolkata',
        dateStyle: 'medium',
        timeStyle: 'short',
      })
    : '—';
export async function fetchBlob(path, token) {
  const r = await fetch('/api' + path, {
    signal: AbortSignal.timeout(25000),
    headers: { Authorization: `Bearer ${token}` },
  });
  if (!r.ok) {
    let m = 'File unavailable';
    try {
      m = (await r.json()).message || m;
    } catch {}
    throw Error(m);
  }
  return r.blob();
}
