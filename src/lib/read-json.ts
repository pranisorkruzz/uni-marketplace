export async function readJson<T>(response: Response): Promise<T | null> {
  try {
    return (await response.json()) as T;
  } catch {
    return null;
  }
}

export async function readJsonOrThrow<T>(response: Response, fallbackError: string): Promise<T> {
  const text = await response.text();
  let data: (T & { error?: string }) | null = null;
  if (text) {
    try { data = JSON.parse(text) as T & { error?: string }; } catch { throw new Error(fallbackError); }
  }
  if (!response.ok) throw new Error(data?.error ?? fallbackError);
  if (!data) throw new Error(fallbackError);
  return data;
}
