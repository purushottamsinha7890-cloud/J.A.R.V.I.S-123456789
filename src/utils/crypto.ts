export async function generateSalt(): Promise<string> {
  const arr = new Uint8Array(16);
  crypto.getRandomValues(arr);
  return Array.from(arr)
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

export async function hashPin(pin: string, salt: string): Promise<string> {
  const enc = new TextEncoder();
  const data = enc.encode(`${salt}:${pin}`);
  const digest = await crypto.subtle.digest('SHA-256', data);
  return Array.from(new Uint8Array(digest))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

export async function verifyPin(
  pin: string,
  salt: string | null,
  expectedHash: string | null
): Promise<boolean> {
  if (!salt || !expectedHash) return true;
  const computed = await hashPin(pin, salt);
  return computed === expectedHash;
}
