import { showError } from '../utils/toast';

const resolveApiUrl = (path: string): string => {
  if (path.startsWith('http://') || path.startsWith('https://')) return path;
  if (path.startsWith('/api/v1')) return path;
  return `/api/v1${path.startsWith('/') ? path : `/${path}`}`;
};

export async function downloadWithAuth(
  apiPath: string,
  options: {
    filename?: string;
    openInNewTab?: boolean;
  } = {}
): Promise<void> {
  const token = localStorage.getItem('access_token');
  const url = resolveApiUrl(apiPath);

  try {
    const response = await fetch(url, {
      method: 'GET',
      headers: token ? { Authorization: `Bearer ${token}` } : {},
    });

    if (!response.ok) {
      let msg = `Download failed (${response.status})`;
      try {
        const json = await response.json();
        if (json?.message) msg = json.message;
      } catch { }
      showError(msg);
      return;
    }

    const blob = await response.blob();
    const objectUrl = URL.createObjectURL(blob);

    // Derive filename from Content-Disposition or fallback
    let filename = options.filename;
    if (!filename) {
      const disposition = response.headers.get('Content-Disposition') || '';
      const match = disposition.match(/filename\*?=(?:UTF-8'')?["']?([^"';]+)["']?/i);
      if (match?.[1]) {
        filename = decodeURIComponent(match[1]);
      }
    }

    if (options.openInNewTab) {
      window.open(objectUrl, '_blank', 'noopener,noreferrer');
      setTimeout(() => URL.revokeObjectURL(objectUrl), 60_000);
    } else {
      const a = document.createElement('a');
      a.href = objectUrl;
      a.download = filename || 'document';
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      setTimeout(() => URL.revokeObjectURL(objectUrl), 10_000);
    }
  } catch (err: any) {
    showError(err?.message || 'Unable to download document');
  }
}