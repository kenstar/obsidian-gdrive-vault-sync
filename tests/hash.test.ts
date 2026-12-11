import { createHash } from "node:crypto";
import { describe, expect, it } from "vitest";
import { computeMd5Hex } from "../src/utils/hash";

describe("computeMd5Hex", () => {
  it("computes standard RFC 1321 test vectors", () => {
    const enc = new TextEncoder();
    expect(computeMd5Hex(new Uint8Array(0))).toBe("d41d8cd98f00b204e9800998ecf8427e");
    expect(computeMd5Hex(enc.encode("a"))).toBe("0cc175b9c0f1b6a831c399e269772661");
    expect(computeMd5Hex(enc.encode("abc"))).toBe("900150983cd24fb0d6963f7d28e17f72");
    expect(computeMd5Hex(enc.encode("message digest"))).toBe("f96b697d7cb7938d525a2f31aaf161d0");
    expect(computeMd5Hex(enc.encode("abcdefghijklmnopqrstuvwxyz"))).toBe(
      "c3fcd3d76192e4007dfb496cca67e13b"
    );
  });

  it("computes MD5 for UTF-8 Japanese text and binary ArrayBuffer", () => {
    const enc = new TextEncoder();
    const jp = enc.encode("こんにちはObsidian");
    expect(computeMd5Hex(jp)).toMatch(/^[0-9a-f]{32}$/);
    expect(computeMd5Hex(jp.buffer)).toBe(computeMd5Hex(jp));

    const bin = new Uint8Array([0x00, 0xff, 0x10, 0x20, 0x80, 0x7f]);
    expect(computeMd5Hex(bin.buffer)).toBe("6d71c539860644754f0650a95d61f5fd");
  });

  it("matches Node crypto MD5 across block padding boundaries and 1MB payload", () => {
    const sizes = [55, 56, 63, 64, 65, 119, 120, 128, 1024 * 1024];
    for (const size of sizes) {
      const buf = new Uint8Array(size);
      for (let i = 0; i < size; i++) {
        buf[i] = (i * 31 + 7) & 0xff;
      }
      const expected = createHash("md5").update(buf).digest("hex");
      expect(computeMd5Hex(buf)).toBe(expected);
      expect(computeMd5Hex(buf.buffer)).toBe(expected);
    }

    // Also test Uint8Array with non-zero byteOffset
    const parent = new Uint8Array(200);
    for (let i = 0; i < parent.length; i++) {
      parent[i] = (i * 13) & 0xff;
    }
    const sub = parent.subarray(17, 17 + 129);
    const expectedSub = createHash("md5").update(sub).digest("hex");
    expect(computeMd5Hex(sub)).toBe(expectedSub);
  });
});
