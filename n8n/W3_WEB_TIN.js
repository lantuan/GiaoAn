// W3_WEB_TIN – sau Webhook "giaoan-web-tin" (GET, Respond: When Last Node Finishes, First Entry JSON).
// Trang web hỏi mỗi vài giây: ?sid=…&sau=n → các tin từ vị trí n (chữ, hoặc file .zip dạng base64 kèm chú thích).
// Kiểm tra mã tổ: n8n chỉ giữ mã băm SHA-256 (không giữ mã thật). Đổi mã: thay HASH_MA_TO.
const HASH_MA_TO = "DAN_HASH_MA_TO_O_DAY";
// Web app Trợ lý công việc của chủ kho (cô Lan): gửi mã app của cô (cùng ô X-Ma-To) → phiên "web_chukho…" được quyền chủ kho.
const HASH_MA_CHU = "DAN_HASH_MA_CHU_O_DAY";
function sha256(s) {
  const K = [], H = [1779033703, -1150833019, 1013904242, -1521486534, 1359893119, -1694144372, 528734635, 1541459225];
  for (let i = 0, n = 2; i < 64; n++) { let p = true; for (let d = 2; d * d <= n; d++) if (n % d === 0) { p = false; break; }
    if (p) K[i++] = (Math.pow(n, 1 / 3) % 1) * 4294967296 | 0; }
  const b = Buffer.from(String(s), "utf8"), l = b.length, m = new Uint8Array(((l + 9 + 63) >> 6) << 6);
  m.set(b); m[l] = 0x80; const dv = new DataView(m.buffer); dv.setUint32(m.length - 4, l * 8);
  const w = new Int32Array(64);
  for (let o = 0; o < m.length; o += 64) {
    for (let i = 0; i < 16; i++) w[i] = dv.getInt32(o + i * 4);
    for (let i = 16; i < 64; i++) {
      const a = w[i - 15], c = w[i - 2];
      const s0 = ((a >>> 7) | (a << 25)) ^ ((a >>> 18) | (a << 14)) ^ (a >>> 3);
      const s1 = ((c >>> 17) | (c << 15)) ^ ((c >>> 19) | (c << 13)) ^ (c >>> 10);
      w[i] = (w[i - 16] + s0 + w[i - 7] + s1) | 0;
    }
    let [A, B, C, D, E, F, G, Hh] = H;
    for (let i = 0; i < 64; i++) {
      const S1 = ((E >>> 6) | (E << 26)) ^ ((E >>> 11) | (E << 21)) ^ ((E >>> 25) | (E << 7));
      const t1 = (Hh + S1 + ((E & F) ^ (~E & G)) + K[i] + w[i]) | 0;
      const S0 = ((A >>> 2) | (A << 30)) ^ ((A >>> 13) | (A << 19)) ^ ((A >>> 22) | (A << 10));
      const t2 = (S0 + ((A & B) ^ (A & C) ^ (B & C))) | 0;
      Hh = G; G = F; F = E; E = (D + t1) | 0; D = C; C = B; B = A; A = (t1 + t2) | 0;
    }
    H[0] = (H[0] + A) | 0; H[1] = (H[1] + B) | 0; H[2] = (H[2] + C) | 0; H[3] = (H[3] + D) | 0;
    H[4] = (H[4] + E) | 0; H[5] = (H[5] + F) | 0; H[6] = (H[6] + G) | 0; H[7] = (H[7] + Hh) | 0;
  }
  return H.map(x => (x >>> 0).toString(16).padStart(8, "0")).join("");
}
const maBam = h => sha256(String((h || {})["x-ma-to"] || "").trim());
// mã tổ: mọi phiên web trừ "web_chukho…"; mã app chủ kho: chỉ phiên "web_chukho…"
const dungMa = (h, sid) => { const m = maBam(h), chu = /^web_chukho/.test(String(sid || ""));
  return chu ? (HASH_MA_CHU.length === 64 && m === HASH_MA_CHU) : m === HASH_MA_TO; };
const q = $input.first().json.query || {};
if (!dungMa($input.first().json.headers, q.sid)) return [{ json: { loi: "ma" } }];
const cache = $getWorkflowStaticData("global");
const p = (cache.web || {})[String(q.sid || "")];
const sau = Math.max(0, parseInt(q.sau || "0", 10) || 0);
const tin = p ? p.tin.slice(sau) : [];
return [{ json: { n: p ? p.tin.length : 0, tin } }];
