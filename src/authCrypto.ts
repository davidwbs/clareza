import { CryptoDigestAlgorithm, digest, getRandomValues } from 'expo-crypto';
import { fromByteArray } from 'base64-js';

// Supabase uses these Web Crypto APIs to generate and hash its PKCE verifier.
export function installAuthCrypto() {
  if (typeof globalThis.btoa !== 'function') Object.defineProperty(globalThis, 'btoa', {
    value(input: string) {
      const bytes = Uint8Array.from(String(input), character => {
        const value = character.charCodeAt(0);
        if (value > 255) throw new DOMException('Invalid binary string', 'InvalidCharacterError');
        return value;
      });
      return fromByteArray(bytes);
    },
  });
  if (!globalThis.crypto) Object.defineProperty(globalThis, 'crypto', { value: {}, configurable: true });
  if (!globalThis.crypto.getRandomValues) Object.defineProperty(globalThis.crypto, 'getRandomValues', { value: getRandomValues });
  if (!globalThis.crypto.subtle) Object.defineProperty(globalThis.crypto, 'subtle', {
    value: {
      digest(algorithm: string, value: Parameters<typeof digest>[1]) {
        if (algorithm !== 'SHA-256') return Promise.reject(new Error('Unsupported digest'));
        return digest(CryptoDigestAlgorithm.SHA256, value);
      },
    },
  });
}
