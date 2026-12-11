/**
 * Pure TypeScript RFC 1321 MD5 implementation using O(1) extra memory (no full-buffer copy).
 * Works identically across Windows, Android, and iOS without Node.js crypto.
 */

const SHIFT_AMOUNTS = [
  7, 12, 17, 22, 7, 12, 17, 22, 7, 12, 17, 22, 7, 12, 17, 22,
  5, 9, 14, 20, 5, 9, 14, 20, 5, 9, 14, 20, 5, 9, 14, 20,
  4, 11, 16, 23, 4, 11, 16, 23, 4, 11, 16, 23, 4, 11, 16, 23,
  6, 10, 15, 21, 6, 10, 15, 21, 6, 10, 15, 21, 6, 10, 15, 21,
];

const K_TABLE = new Uint32Array(64);
for (let i = 0; i < 64; i++) {
  K_TABLE[i] = Math.floor(Math.abs(Math.sin(i + 1)) * 0x100000000) >>> 0;
}

function leftRotate(value: number, bits: number): number {
  return ((value << bits) | (value >>> (32 - bits))) >>> 0;
}

function wordToHexLE(word: number): string {
  let hex = "";
  for (let i = 0; i < 4; i++) {
    const byte = (word >>> (i * 8)) & 0xff;
    hex += byte.toString(16).padStart(2, "0");
  }
  return hex;
}

function processBlock(
  view: DataView,
  offset: number,
  m: Uint32Array,
  state: [number, number, number, number]
): void {
  for (let j = 0; j < 16; j++) {
    m[j] = view.getUint32(offset + j * 4, true);
  }

  let a = state[0];
  let b = state[1];
  let c = state[2];
  let d = state[3];

  for (let i = 0; i < 64; i++) {
    let f = 0;
    let g = 0;

    if (i < 16) {
      f = (b & c) | (~b & d);
      g = i;
    } else if (i < 32) {
      f = (d & b) | (~d & c);
      g = (5 * i + 1) % 16;
    } else if (i < 48) {
      f = b ^ c ^ d;
      g = (3 * i + 5) % 16;
    } else {
      f = c ^ (b | ~d);
      g = (7 * i) % 16;
    }

    const temp = (a + f + K_TABLE[i] + m[g]) >>> 0;
    a = d;
    d = c;
    c = b;
    b = (b + leftRotate(temp, SHIFT_AMOUNTS[i])) >>> 0;
  }

  state[0] = (state[0] + a) >>> 0;
  state[1] = (state[1] + b) >>> 0;
  state[2] = (state[2] + c) >>> 0;
  state[3] = (state[3] + d) >>> 0;
}

/**
 * Computes lowercase 32-character hexadecimal MD5 digest for binary data in O(1) extra memory.
 */
export function computeMd5Hex(data: ArrayBuffer | Uint8Array): string {
  const input = data instanceof Uint8Array ? data : new Uint8Array(data);
  const byteLen = input.length;

  const state: [number, number, number, number] = [
    0x67452301,
    0xefcdab89,
    0x98badcfe,
    0x10325476,
  ];
  const m = new Uint32Array(16);

  const fullBlocksBytes = Math.floor(byteLen / 64) * 64;
  if (fullBlocksBytes > 0) {
    const inputView = new DataView(input.buffer, input.byteOffset, fullBlocksBytes);
    for (let offset = 0; offset < fullBlocksBytes; offset += 64) {
      processBlock(inputView, offset, m, state);
    }
  }

  // Only allocate 64 or 128 bytes for the final padding block(s)
  const rem = byteLen - fullBlocksBytes;
  const tailLen = rem < 56 ? 64 : 128;
  const tail = new Uint8Array(tailLen);
  if (rem > 0) {
    tail.set(input.subarray(fullBlocksBytes), 0);
  }
  tail[rem] = 0x80;

  const bitLenLow = (byteLen << 3) >>> 0;
  const bitLenHigh = Math.floor(byteLen / 0x20000000) >>> 0;
  const tailView = new DataView(tail.buffer);
  tailView.setUint32(tailLen - 8, bitLenLow, true);
  tailView.setUint32(tailLen - 4, bitLenHigh, true);

  for (let offset = 0; offset < tailLen; offset += 64) {
    processBlock(tailView, offset, m, state);
  }

  return (
    wordToHexLE(state[0]) +
    wordToHexLE(state[1]) +
    wordToHexLE(state[2]) +
    wordToHexLE(state[3])
  );
}
