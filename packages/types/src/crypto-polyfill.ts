/**
 * Universal Isomorphic Cryptographic Utilities
 * Works seamlessly in Browser (Vite / Client), Node.js, and Edge environments.
 */

// 1. SHA-256 Implementation
function sha256Bytes(data: Uint8Array): Uint8Array {
  const K = [
    0x428a2f98, 0x71374491, 0xb5c0fbcf, 0xe9b5dba5, 0x3956c25b, 0x59f111f1, 0x923f82a4, 0xab1c5ed5,
    0xd807aa98, 0x12835b01, 0x243185be, 0x550c7dc3, 0x72be5d74, 0x80deb1fe, 0x9bdc06a7, 0xc19bf174,
    0xe49b69c1, 0xefbe4786, 0x0fc19dc6, 0x240ca1cc, 0x2de92c6f, 0x4a7484aa, 0x5cb0a9dc, 0x76f988da,
    0x983e5152, 0xa831c66d, 0xb00327c8, 0xbf597fc7, 0xc6e00bf3, 0xd5a79147, 0x06ca6351, 0x14292967,
    0x27b70a85, 0x2e1b2138, 0x4d2c6dfc, 0x53380d13, 0x650a7354, 0x766a0abb, 0x81c2c92e, 0x92722c85,
    0xa2bfe8a1, 0xa81a664b, 0xc24b8b70, 0xc76c51a3, 0xd192e819, 0xd6990624, 0xf40e3585, 0x106aa070,
    0x19a4c116, 0x1e376c08, 0x2748774c, 0x34b0bcb5, 0x391c0cb3, 0x4ed8aa4a, 0x5b9cca4f, 0x682e6ff3,
    0x748f82ee, 0x78a5636f, 0x84c87814, 0x8cc70208, 0x90befffa, 0xa4506ceb, 0xbef9a3f7, 0xc67178f2,
  ];

  let H0 = 0x6a09e667;
  let H1 = 0xbb67ae85;
  let H2 = 0x3c6ef372;
  let H3 = 0xa54ff53a;
  let H4 = 0x510e527f;
  let H5 = 0x9b05688c;
  let H6 = 0x1f83d9ab;
  let H7 = 0x5be0cd19;

  const len = data.length;
  const bitLen = len * 8;
  const withPadLen = ((len + 8) >> 6) + 1 << 6;
  const padded = new Uint8Array(withPadLen);
  padded.set(data);
  padded[len] = 0x80;

  // Set bit length as big endian 64-bit uint at the end
  const view = new DataView(padded.buffer);
  view.setUint32(withPadLen - 4, bitLen & 0xffffffff);
  view.setUint32(withPadLen - 8, Math.floor(bitLen / 0x100000000));

  const W = new Int32Array(64);

  for (let i = 0; i < withPadLen; i += 64) {
    for (let t = 0; t < 16; t++) {
      W[t] = view.getInt32(i + (t << 2));
    }
    for (let t = 16; t < 64; t++) {
      const s0 = (rightRotate(W[t - 15], 7) ^ rightRotate(W[t - 15], 18) ^ (W[t - 15] >>> 3));
      const s1 = (rightRotate(W[t - 2], 17) ^ rightRotate(W[t - 2], 19) ^ (W[t - 2] >>> 10));
      W[t] = (W[t - 16] + s0 + W[t - 7] + s1) | 0;
    }

    let a = H0;
    let b = H1;
    let c = H2;
    let d = H3;
    let e = H4;
    let f = H5;
    let g = H6;
    let h = H7;

    for (let t = 0; t < 64; t++) {
      const S1 = rightRotate(e, 6) ^ rightRotate(e, 11) ^ rightRotate(e, 25);
      const ch = (e & f) ^ (~e & g);
      const temp1 = (h + S1 + ch + K[t] + W[t]) | 0;
      const S0 = rightRotate(a, 2) ^ rightRotate(a, 13) ^ rightRotate(a, 22);
      const maj = (a & b) ^ (a & c) ^ (b & c);
      const temp2 = (S0 + maj) | 0;

      h = g;
      g = f;
      f = e;
      e = (d + temp1) | 0;
      d = c;
      c = b;
      b = a;
      a = (temp1 + temp2) | 0;
    }

    H0 = (H0 + a) | 0;
    H1 = (H1 + b) | 0;
    H2 = (H2 + c) | 0;
    H3 = (H3 + d) | 0;
    H4 = (H4 + e) | 0;
    H5 = (H5 + f) | 0;
    H6 = (H6 + g) | 0;
    H7 = (H7 + h) | 0;
  }

  const result = new Uint8Array(32);
  const resView = new DataView(result.buffer);
  resView.setInt32(0, H0);
  resView.setInt32(4, H1);
  resView.setInt32(8, H2);
  resView.setInt32(12, H3);
  resView.setInt32(16, H4);
  resView.setInt32(20, H5);
  resView.setInt32(24, H6);
  resView.setInt32(28, H7);
  return result;
}

// 2. SHA-1 Implementation for RFC 6238 TOTP
function sha1Bytes(data: Uint8Array): Uint8Array {
  let H0 = 0x67452301;
  let H1 = 0xefcdab89;
  let H2 = 0x98badcfe;
  let H3 = 0x10325476;
  let H4 = 0xc3d2e1f0;

  const len = data.length;
  const bitLen = len * 8;
  const withPadLen = ((len + 8) >> 6) + 1 << 6;
  const padded = new Uint8Array(withPadLen);
  padded.set(data);
  padded[len] = 0x80;

  const view = new DataView(padded.buffer);
  view.setUint32(withPadLen - 4, bitLen & 0xffffffff);
  view.setUint32(withPadLen - 8, Math.floor(bitLen / 0x100000000));

  const W = new Int32Array(80);

  for (let i = 0; i < withPadLen; i += 64) {
    for (let t = 0; t < 16; t++) {
      W[t] = view.getInt32(i + (t << 2));
    }
    for (let t = 16; t < 80; t++) {
      W[t] = leftRotate(W[t - 3] ^ W[t - 8] ^ W[t - 14] ^ W[t - 16], 1);
    }

    let a = H0;
    let b = H1;
    let c = H2;
    let d = H3;
    let e = H4;

    for (let t = 0; t < 80; t++) {
      let f = 0;
      let k = 0;
      if (t < 20) {
        f = (b & c) | (~b & d);
        k = 0x5a827999;
      } else if (t < 40) {
        f = b ^ c ^ d;
        k = 0x6ed9eba1;
      } else if (t < 60) {
        f = (b & c) | (b & d) | (c & d);
        k = 0x8f1bbcdc;
      } else {
        f = b ^ c ^ d;
        k = 0xca62c1d6;
      }
      const temp = (leftRotate(a, 5) + f + e + k + W[t]) | 0;
      e = d;
      d = c;
      c = leftRotate(b, 30);
      b = a;
      a = temp;
    }

    H0 = (H0 + a) | 0;
    H1 = (H1 + b) | 0;
    H2 = (H2 + c) | 0;
    H3 = (H3 + d) | 0;
    H4 = (H4 + e) | 0;
  }

  const result = new Uint8Array(20);
  const resView = new DataView(result.buffer);
  resView.setInt32(0, H0);
  resView.setInt32(4, H1);
  resView.setInt32(8, H2);
  resView.setInt32(12, H3);
  resView.setInt32(16, H4);
  return result;
}

function rightRotate(value: number, amount: number): number {
  return (value >>> amount) | (value << (32 - amount));
}

function leftRotate(value: number, amount: number): number {
  return (value << amount) | (value >>> (32 - amount));
}

function strToUtf8(str: string): Uint8Array {
  if (typeof TextEncoder !== 'undefined') {
    return new TextEncoder().encode(str);
  }
  const utf8: number[] = [];
  for (let i = 0; i < str.length; i++) {
    let charcode = str.charCodeAt(i);
    if (charcode < 0x80) utf8.push(charcode);
    else if (charcode < 0x800) {
      utf8.push(0xc0 | (charcode >> 6), 0x80 | (charcode & 0x3f));
    } else if (charcode < 0xd800 || charcode >= 0xe000) {
      utf8.push(0xe0 | (charcode >> 12), 0x80 | ((charcode >> 6) & 0x3f), 0x80 | (charcode & 0x3f));
    } else {
      i++;
      charcode = 0x10000 + (((charcode & 0x3ff) << 10) | (str.charCodeAt(i) & 0x3ff));
      utf8.push(
        0xf0 | (charcode >> 18),
        0x80 | ((charcode >> 12) & 0x3f),
        0x80 | ((charcode >> 6) & 0x3f),
        0x80 | (charcode & 0x3f)
      );
    }
  }
  return new Uint8Array(utf8);
}

function bytesToHex(bytes: Uint8Array): string {
  let hex = '';
  for (let i = 0; i < bytes.length; i++) {
    hex += bytes[i].toString(16).padStart(2, '0');
  }
  return hex;
}

function bytesToBase64Url(bytes: Uint8Array): string {
  let binary = '';
  for (let i = 0; i < bytes.length; i++) {
    binary += String.fromCharCode(bytes[i]);
  }
  const base64 = typeof btoa === 'function' ? btoa(binary) : Buffer.from(bytes).toString('base64');
  return base64.replace(/=/g, '').replace(/\+/g, '-').replace(/\//g, '_');
}

// ==========================================
// PUBLIC UNIVERSAL CRYPTO HELPERS
// ==========================================

export const CryptoUtils = {
  /**
   * Universal SHA-256 hash returned as a lowercase Hex string.
   */
  sha256(data: string | Uint8Array): string {
    const bytes = typeof data === 'string' ? strToUtf8(data) : data;
    return bytesToHex(sha256Bytes(bytes));
  },

  /**
   * Universal HMAC-SHA256 signature returned as Base64URL string.
   */
  hmacSha256Base64Url(key: string, data: string): string {
    const keyBytes = strToUtf8(key);
    const dataBytes = strToUtf8(data);

    let k = keyBytes;
    if (k.length > 64) {
      k = sha256Bytes(k);
    }
    const paddedKey = new Uint8Array(64);
    paddedKey.set(k);

    const ipad = new Uint8Array(64);
    const opad = new Uint8Array(64);
    for (let i = 0; i < 64; i++) {
      ipad[i] = paddedKey[i] ^ 0x36;
      opad[i] = paddedKey[i] ^ 0x5c;
    }

    const inner = new Uint8Array(64 + dataBytes.length);
    inner.set(ipad);
    inner.set(dataBytes, 64);
    const innerHash = sha256Bytes(inner);

    const outer = new Uint8Array(64 + 32);
    outer.set(opad);
    outer.set(innerHash, 64);
    const outerHash = sha256Bytes(outer);

    return bytesToBase64Url(outerHash);
  },

  /**
   * Universal HMAC-SHA1 signature returned as Uint8Array (RFC 6238 TOTP).
   */
  hmacSha1(keyBytes: Uint8Array, dataBytes: Uint8Array): Uint8Array {
    let k = keyBytes;
    if (k.length > 64) {
      k = sha1Bytes(k);
    }
    const paddedKey = new Uint8Array(64);
    paddedKey.set(k);

    const ipad = new Uint8Array(64);
    const opad = new Uint8Array(64);
    for (let i = 0; i < 64; i++) {
      ipad[i] = paddedKey[i] ^ 0x36;
      opad[i] = paddedKey[i] ^ 0x5c;
    }

    const inner = new Uint8Array(64 + dataBytes.length);
    inner.set(ipad);
    inner.set(dataBytes, 64);
    const innerHash = sha1Bytes(inner);

    const outer = new Uint8Array(64 + 20);
    outer.set(opad);
    outer.set(innerHash, 64);
    return sha1Bytes(outer);
  },

  /**
   * Secure random bytes generator across Browser and Node.js.
   */
  randomBytes(length: number): Uint8Array {
    const bytes = new Uint8Array(length);
    if (typeof globalThis !== 'undefined' && globalThis.crypto && typeof globalThis.crypto.getRandomValues === 'function') {
      globalThis.crypto.getRandomValues(bytes);
      return bytes;
    }
    throw new Error('CSPRNG_UNAVAILABLE: Secure random source (crypto.getRandomValues) is required.');
  },

  /**
   * Secure random hex string generator.
   */
  randomHex(length = 16): string {
    return bytesToHex(this.randomBytes(length));
  },

  /**
   * Secure UUID v4 generator across Browser and Node.js.
   */
  randomUUID(): string {
    if (typeof globalThis !== 'undefined' && globalThis.crypto && typeof (globalThis.crypto as any).randomUUID === 'function') {
      return (globalThis.crypto as any).randomUUID();
    }
    const bytes = this.randomBytes(16);
    bytes[6] = (bytes[6] & 0x0f) | 0x40; // Version 4
    bytes[8] = (bytes[8] & 0x3f) | 0x80; // Variant 10
    const hex = bytesToHex(bytes);
    return `${hex.substr(0, 8)}-${hex.substr(8, 4)}-${hex.substr(12, 4)}-${hex.substr(16, 4)}-${hex.substr(20, 12)}`;
  },

  /**
   * Constant-time string / byte equality check.
   */
  timingSafeEqual(a: string, b: string): boolean {
    if (a.length !== b.length) return false;
    let result = 0;
    for (let i = 0; i < a.length; i++) {
      result |= a.charCodeAt(i) ^ b.charCodeAt(i);
    }
    return result === 0;
  },
};
