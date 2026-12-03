// W1_WEB_NHAN – sau Webhook "giaoan-web-gui" (POST, Respond: Immediately) → GH_GOI.
// Trang web chat gửi: {sid, text, ten?, b64?}. Chữ → máy GitHub tìm giáo án; file Word → chỉnh Word; .tex/.zip → vào luồng.
// Kết quả máy GitHub gửi về webhook ga-web-tra (node W4), trang web hỏi qua giaoan-web-tin (node W3).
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
const cache = $getWorkflowStaticData("global");
const b = $input.first().json.body || {};
const sid = String(b.sid || "");
if (!dungMa($input.first().json.headers, sid)) return [];   // sai mã: bỏ qua
if (!/^web_[a-z0-9]{6,40}$/.test(sid)) throw new Error("W1: mã phiên không hợp lệ");
const text = String(b.text || "").normalize("NFC").slice(0, 900);
const ten = String(b.ten || "").replace(/[\\/]/g, "_").normalize("NFC");
const now = Date.now();
cache.web = cache.web || {};
cache.web_file = cache.web_file || {};
for (const k of Object.keys(cache.web)) if (now - (cache.web[k].luc || 0) > 24 * 3600e3) delete cache.web[k];
for (const k of Object.keys(cache.web_file)) if (now - (cache.web_file[k].luc || 0) > 6 * 3600e3) delete cache.web_file[k];
const phien = cache.web[sid] = cache.web[sid] || { luc: now, tin: [] };
phien.luc = now;
const bao = t => phien.tin.push({ luc: now, text: t });
const b64s = o => Buffer.from(JSON.stringify(o), "utf8").toString("base64");
let gh_inputs;
// File lớn gửi thành nhiều phần (máy chủ chặn mỗi lần gửi > ~1 MB): {phan: i, so_phan: n, ma_tep} – đủ phần mới xử lý
if (b.b64 && ten && Number(b.so_phan) > 1) {
  const n = Math.min(Number(b.so_phan) | 0, 40), i = Number(b.phan) | 0, mt = String(b.ma_tep || "").replace(/[^a-z0-9]/gi, "").slice(0, 30);
  if (!mt || i < 0 || i >= n) return [];
  cache.web_phan = cache.web_phan || {};
  for (const k of Object.keys(cache.web_phan)) if (now - (cache.web_phan[k].luc || 0) > 3600e3) delete cache.web_phan[k];
  const g = cache.web_phan[sid + ":" + mt] = cache.web_phan[sid + ":" + mt] || { luc: now, n, phan: {} };
  g.luc = now; g.phan[i] = String(b.b64);
  if (Object.keys(g.phan).length < n) return [];
  b.b64 = Buffer.concat(Array.from({ length: n }, (_, k) => Buffer.from(g.phan[k] || "", "base64"))).toString("base64");
  delete cache.web_phan[sid + ":" + mt];
}
if (b.b64 && ten) {
  if (!/\.(docx|tex|zip)$/i.test(ten)) { bao("Bot chỉ nhận file Word (.docx), .tex hoặc .zip."); return []; }
  if (String(b.b64).length > 20 * 1024 * 1024) { bao("File quá lớn (tối đa khoảng 15 MB)."); return []; }
  const fid = "f_" + now.toString(36) + Math.random().toString(36).slice(2, 8);
  cache.web_file[fid] = { luc: now, ten, b64: String(b.b64) };
  const viec = /\.docx$/i.test(ten) ? "docx" : "chuyen";
  gh_inputs = { viec, du_lieu: b64s({ chat_id: sid, file_id: "web:" + fid, ten, caption: text }) };
  bao(`📥 Đã nhận file ${ten}. ⏳ Đang chuyển và soạn, khoảng 2–4 phút kết quả sẽ hiện ở đây.`);
} else if (text) {
  if (/^\/?(start|help|hướng dẫn|huong dan|hd)\s*[.!?]*$/i.test(text)) {
    bao("Nhắn tên bài + lớp (ví dụ: Bài 12 lớp 10) để lấy giáo án có sẵn của tổ; ghi chú thêm (học sinh khuyết tật, in chữ đen…) trong cùng tin nhắn.\nMuốn chỉnh giáo án của mình: bấm 📎 chọn file Word (.docx), .tex hoặc .zip, ghi lớp + bài vào ô chữ rồi gửi.\nKho chưa có bài: nhắn \"soạn mới: <tên bài>, lớp <lớp>\" – trợ lý đọc PPCT soạn giáo án mới.");
    return [];
  }
  gh_inputs = { viec: "tim", du_lieu: b64s({ chat_id: sid, text }) };
  bao("🔎 Đang tìm giáo án trong kho, khoảng 1 phút nữa có kết quả…");
} else return [];
return [{ json: { gh_inputs } }];
