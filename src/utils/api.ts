const configuredApiBase = import.meta.env.VITE_API_BASE_URL?.trim();
const apiBase = (configuredApiBase || (import.meta.env.PROD ? 'https://craftwebstudios.onrender.com' : '')).replace(/\/+$/, '');

export async function postApi<T>(path: string, payload: unknown): Promise<T> {
  const response = await fetch(`${apiBase}${path}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });

  const contentType = response.headers.get('content-type') || '';
  const result = contentType.includes('application/json') ? await response.json() : null;
  if (!response.ok) {
    const message = result?.error || `API request failed (HTTP ${response.status}). Check the Render API service URL and deployment.`;
    throw new Error(message);
  }
  if (!result) throw new Error('The API returned an unexpected response. Check the Render API service URL and deployment.');
  return result as T;
}
