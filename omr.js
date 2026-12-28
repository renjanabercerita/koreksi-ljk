/* Tata letak LJK dan pembaca foto. Semua ukuran lembar dalam milimeter (A5 tegak).
   Posisi bulatan tetap berapa pun jumlah soalnya; mengubah angka di sini
   membuat LJK yang sudah dicetak tidak terbaca lagi. */
const LJK = (() => {
  const W = 148.5, H = 210, R = 2.3;
  const SUDUT = [[12, 12], [136.5, 12], [136.5, 198], [12, 198]]; // kiri-atas, searah jarum jam
  const SISI = 7;
  const ARAH = [24, 12], SISI_ARAH = 4; // kotak kecil penanda sisi atas
  const BUKAN_ARAH = [[124.5, 12], [124.5, 198], [24, 198]];
  const HURUF = 'ABCDE';
  const MAKS = 50, PER_KOLOM = 17, JARAK = 6.2;

  const barisSoal = (i, opsi) => {
    const x0 = 12 + Math.floor(i / PER_KOLOM) * 42.5, y = 70 + (i % PER_KOLOM) * 7.1;
    return { x0, y, sel: Array.from({ length: opsi }, (_, k) => [x0 + 11 + k * JARAK, y]) };
  };
  const barisAbsen = d => Array.from({ length: 10 }, (_, k) => [82 + k * 5.9, 46 + d * 7]);

  const esc = s => String(s ?? '').replace(/[&<>"']/g, c => '&#' + c.charCodeAt(0) + ';');
  const potong = (s, n) => { s = String(s ?? ''); return s.length > n ? s.slice(0, n - 1) + '…' : s; };

  function svg(ujian) {
    const o = [];
    const kotak = ([x, y], s) => o.push(`<rect x="${x - s / 2}" y="${y - s / 2}" width="${s}" height="${s}" fill="#000"/>`);
    const teks = (x, y, s, uk, x2 = '') => o.push(`<text x="${x}" y="${y}" font-size="${uk}" ${x2}>${esc(s)}</text>`);
    const garis = (x1, x2, y, t = .25) => o.push(`<path d="M${x1} ${y}H${x2}" stroke="#000" stroke-width="${t}"/>`);
    const bulat = ([x, y], h) => {
      o.push(`<circle cx="${x}" cy="${y}" r="${R}" fill="none" stroke="#222" stroke-width=".32"/>`);
      o.push(`<text x="${x}" y="${y + .95}" font-size="2.7" text-anchor="middle" fill="#8a8a8a">${h}</text>`);
    };
    SUDUT.forEach(p => kotak(p, SISI));
    kotak(ARAH, SISI_ARAH);
    teks(74.25, 13, potong(ujian.nama, 34), 4.4, 'text-anchor="middle" font-weight="700"');
    teks(74.25, 18.5, potong(ujian.ket, 52), 3, 'text-anchor="middle"');
    teks(10, 28, 'Nama', 3.2); garis(22, 138.5, 28.6);
    teks(10, 37, 'Kelas', 3.2); garis(22, 70, 37.6);
    teks(76, 37, 'Tanggal', 3.2); garis(90, 138.5, 37.6);
    teks(10, 46, 'NOMOR ABSEN', 3.2, 'font-weight="700"');
    teks(10, 50.5, 'Contoh absen 7: puluhan 0, satuan 7', 2.5);
    teks(77, 47, 'Puluhan', 2.8, 'text-anchor="end"');
    teks(77, 54, 'Satuan', 2.8, 'text-anchor="end"');
    [0, 1].forEach(d => barisAbsen(d).forEach((p, k) => bulat(p, k)));
    garis(10, 138.5, 61, .35);
    for (let i = 0; i < ujian.jumlah; i++) {
      const b = barisSoal(i, ujian.opsi);
      teks(b.x0 + 6.5, b.y + 1.1, i + 1, 3.2, 'text-anchor="end" font-weight="700"');
      b.sel.forEach((p, k) => bulat(p, HURUF[k]));
    }
    teks(74.25, 196, 'Hitamkan penuh satu bulatan tiap soal dengan pensil 2B.', 2.6, 'text-anchor="middle"');
    teks(74.25, 199.6, 'Jangan melipat atau mencoret kotak hitam di sudut.', 2.6, 'text-anchor="middle"');
    return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" font-family="Arial, Helvetica, sans-serif">${o.join('')}</svg>`;
  }

  /* Homografi dari 4 pasang titik (eliminasi Gauss). */
  function homografi(dari, ke) {
    const m = [];
    for (let i = 0; i < 4; i++) {
      const [x, y] = dari[i], [u, v] = ke[i];
      m.push([x, y, 1, 0, 0, 0, -u * x, -u * y, u], [0, 0, 0, x, y, 1, -v * x, -v * y, v]);
    }
    for (let c = 0; c < 8; c++) {
      let p = c;
      for (let r = c + 1; r < 8; r++) if (Math.abs(m[r][c]) > Math.abs(m[p][c])) p = r;
      if (Math.abs(m[p][c]) < 1e-10) return null;
      [m[c], m[p]] = [m[p], m[c]];
      for (let r = 0; r < 8; r++) if (r !== c) {
        const f = m[r][c] / m[c][c];
        for (let k = c; k < 9; k++) m[r][k] -= f * m[c][k];
      }
    }
    return [...m.map((b, i) => b[8] / b[i]), 1];
  }
  const peta = (h, x, y) => {
    const w = h[6] * x + h[7] * y + 1;
    return [(h[0] * x + h[1] * y + h[2]) / w, (h[3] * x + h[4] * y + h[5]) / w];
  };

  /* Ambang lokal: tahan bayangan karena tiap titik dibandingkan dengan sekitarnya. */
  function biner(g, w, h) {
    const S = new Float64Array((w + 1) * (h + 1));
    for (let y = 0; y < h; y++) {
      let b = 0;
      for (let x = 0; x < w; x++) { b += g[y * w + x]; S[(y + 1) * (w + 1) + x + 1] = S[y * (w + 1) + x + 1] + b; }
    }
    const r = Math.round(Math.min(w, h) / 14), out = new Uint8Array(w * h);
    for (let y = 0; y < h; y++) {
      const a = Math.max(0, y - r), b = Math.min(h, y + r + 1);
      for (let x = 0; x < w; x++) {
        const c = Math.max(0, x - r), d = Math.min(w, x + r + 1);
        const rata = (S[b * (w + 1) + d] - S[a * (w + 1) + d] - S[b * (w + 1) + c] + S[a * (w + 1) + c]) / ((b - a) * (d - c));
        out[y * w + x] = g[y * w + x] < rata * .72 ? 1 : 0;
      }
    }
    return out;
  }

  /* Gumpalan hitam pejal berbentuk kira-kira persegi. */
  function cariKotak(g, bin, w, h) {
    const lihat = new Uint8Array(w * h), tumpuk = new Int32Array(w * h), hasil = [];
    const minL = w * h * .00012, maksL = w * h * .012;
    for (let s = 0; s < w * h; s++) {
      if (!bin[s] || lihat[s]) continue;
      let n = 0, atas = 0, sx = 0, sy = 0, xx = 0, yy = 0, xy = 0;
      tumpuk[atas++] = s; lihat[s] = 1;
      while (atas) {
        const p = tumpuk[--atas], x = p % w, y = (p / w) | 0;
        n++; sx += x; sy += y; xx += x * x; yy += y * y; xy += x * y;
        if (x > 0 && bin[p - 1] && !lihat[p - 1]) { lihat[p - 1] = 1; tumpuk[atas++] = p - 1; }
        if (x < w - 1 && bin[p + 1] && !lihat[p + 1]) { lihat[p + 1] = 1; tumpuk[atas++] = p + 1; }
        if (y > 0 && bin[p - w] && !lihat[p - w]) { lihat[p - w] = 1; tumpuk[atas++] = p - w; }
        if (y < h - 1 && bin[p + w] && !lihat[p + w]) { lihat[p + w] = 1; tumpuk[atas++] = p + w; }
      }
      if (n < minL || n > maksL) continue;
      const cx = sx / n, cy = sy / n, a = xx / n - cx * cx, b = yy / n - cy * cy, c = xy / n - cx * cy;
      const det = a * b - c * c;
      if (det <= 0) continue;
      const pejal = n / (12 * Math.sqrt(det)); // persegi pejal = 1, berapa pun putarannya
      const t = (a + b) / 2, q = Math.sqrt(Math.max(0, t * t - det));
      if (pejal < .85 || pejal > 1.12 || (t + q) / Math.max(1e-6, t - q) > 4.5) continue;
      // Kotak sudut dikelilingi kertas kosong yang jauh lebih terang; corak meja tidak.
      const jari = Math.sqrt(n), dalam = g[Math.round(cy) * w + Math.round(cx)];
      let kontras = 0;
      for (let i = 0; i < 16; i++) {
        const u = Math.round(cx + jari * Math.cos(i * Math.PI / 8)), v = Math.round(cy + jari * Math.sin(i * Math.PI / 8));
        if (u >= 0 && v >= 0 && u < w && v < h && !bin[v * w + u] && dalam < g[v * w + u] * .6) kontras++;
      }
      if (kontras < 13) continue;
      hasil.push({ x: cx, y: cy, n });
    }
    return hasil.sort((p, q) => q.n - p.n).slice(0, 18);
  }

  function cariLembar(bin, w, h, kotak) {
    const gelap = (H_, [x, y], s) => {
      let n = 0;
      for (let i = -2; i <= 2; i++) for (let j = -2; j <= 2; j++) {
        const [u, v] = peta(H_, x + i * s / 6, y + j * s / 6), a = Math.round(u), b = Math.round(v);
        if (a >= 0 && b >= 0 && a < w && b < h) n += bin[b * w + a];
      }
      return n / 25;
    };
    let baik = null;
    const N = kotak.length;
    for (let a = 0; a < N; a++) for (let b = a + 1; b < N; b++) for (let c = b + 1; c < N; c++) for (let d = c + 1; d < N; d++) {
      if (kotak[a].n > kotak[d].n * 4) continue;
      let q = [kotak[a], kotak[b], kotak[c], kotak[d]];
      const mx = q.reduce((s, p) => s + p.x, 0) / 4, my = q.reduce((s, p) => s + p.y, 0) / 4;
      q.sort((p, r) => Math.atan2(p.y - my, p.x - mx) - Math.atan2(r.y - my, r.x - mx));
      if (!q.every((p, i) => {
        const r = q[(i + 1) % 4], s = q[(i + 2) % 4];
        return (r.x - p.x) * (s.y - r.y) - (r.y - p.y) * (s.x - r.x) > 0;
      })) continue;
      const jarak = (i, j) => Math.hypot(q[i].x - q[j].x, q[i].y - q[j].y);
      for (let k = 0; k < 4; k++, q = [...q.slice(1), q[0]]) {
        const rasio = (jarak(0, 1) + jarak(2, 3)) / (jarak(1, 2) + jarak(3, 0));
        if (rasio < .45 || rasio > 1) continue;
        const M = homografi(SUDUT, q.map(p => [p.x, p.y]));
        if (!M) continue;
        let beda = 0;
        for (let i = 0; i < 4; i++) {
          const [x, y] = SUDUT[i], p = peta(M, x, y), r = peta(M, x + 1, y), s = peta(M, x, y + 1);
          const luas = Math.abs((r[0] - p[0]) * (s[1] - p[1]) - (r[1] - p[1]) * (s[0] - p[0])) * SISI * SISI;
          beda = Math.max(beda, Math.abs(Math.log(q[i].n / luas)));
        }
        if (beda > .6 || (baik && beda >= baik.beda)) continue;
        if (gelap(M, ARAH, SISI_ARAH) < .75 || BUKAN_ARAH.some(p => gelap(M, p, SISI_ARAH) > .4)) continue;
        baik = { beda, M };
      }
    }
    return baik && baik.M;
  }

  /* img: ImageData. Hasil: {ok, absen, jawaban[], cek[], titik[][]} ; titik relatif 0..1 */
  function baca(img, { jumlah, opsi }) {
    const w = img.width, h = img.height, d = img.data, g = new Uint8Array(w * h);
    for (let i = 0, j = 0; i < g.length; i++, j += 4) g[i] = (d[j] * 77 + d[j + 1] * 150 + d[j + 2] * 29) >> 8;
    const bin = biner(g, w, h), kotak = cariKotak(g, bin, w, h);
    const M = cariLembar(bin, w, h, kotak);
    if (!M) return { ok: false, kotak: kotak.length };

    const ambil = (x, y) => {
      let [u, v] = peta(M, x, y);
      u = Math.min(w - 1.001, Math.max(0, u)); v = Math.min(h - 1.001, Math.max(0, v));
      const a = u | 0, b = v | 0, p = b * w + a; u -= a; v -= b;
      return (g[p] * (1 - u) + g[p + 1] * u) * (1 - v) + (g[p + w] * (1 - u) + g[p + w + 1] * u) * v;
    };
    const hitam = SUDUT.reduce((s, [x, y]) => s + ambil(x, y), 0) / 4;
    const LING = Array.from({ length: 12 }, (_, i) => [Math.cos(i * Math.PI / 6), Math.sin(i * Math.PI / 6)]);

    const tajam = []; // seberapa jelas garis bulatan terlihat di tiap baris
    const bacaBaris = (sel, jarak) => {
      // Kertas agak melengkung menggeser baris: cari geseran yang paling pas dengan garis bulatan.
      let dx = 0, dy = 0, top = -1e9, cocok = 0;
      for (let i = -4; i <= 4; i++) for (let j = -4; j <= 4; j++) {
        let s = 0;
        for (const [x, y] of sel) for (const [c, n] of LING)
          s += ambil(x + i * .3 + c * (R + .75), y + j * .3 + n * (R + .75)) - ambil(x + i * .3 + c * R, y + j * .3 + n * R);
        const c0 = s / (sel.length * 12);
        s = c0 - (i * i + j * j) * .12;
        if (s > top) { top = s; cocok = c0; dx = i * .3; dy = j * .3; }
      }
      tajam.push(cocok);
      return sel.map(([x0, y0]) => {
        const x = x0 + dx, y = y0 + dy;
        // Rata-rata dua sisi berseberangan, supaya tepi bayangan yang melintas tidak dikira arsiran.
        const putih = Math.max(ambil(x - jarak / 2, y) + ambil(x + jarak / 2, y), ambil(x, y - 3.5) + ambil(x, y + 3.5)) / 2;
        let s = 0, n = 0;
        for (let i = -3; i <= 3; i++) for (let j = -3; j <= 3; j++) if (i * i + j * j <= 10) { s += ambil(x + i * .53, y + j * .53); n++; }
        const [u, v] = peta(M, x, y);
        return { isi: (putih - s / n) / Math.max(40, putih - hitam), u: +(u / w).toFixed(4), v: +(v / h).toFixed(4) };
      });
    };
    // Huruf tercetak ikut menggelapkan bulatan; kurangi sesuai kolomnya.
    const kurangi = baris => {
      for (let k = 0; k < baris[0].length; k++) {
        const a = baris.map(b => b[k].isi).sort((p, q) => p - q);
        const dasar = Math.min(.15, Math.max(0, a[Math.floor(a.length / 4)]));
        baris.forEach(b => { b[k].isi -= dasar; });
      }
    };
    const putuskan = b => {
      const u = b.map((s, k) => [s.isi, k]).sort((p, q) => q[0] - p[0]), [t1, k] = u[0], t2 = u[1][0];
      if (t1 < .15) return { k: -1, ragu: false };
      if (t1 < .3) return { k, ragu: true };
      if (t2 >= .3 && t2 > t1 * .6) return { k: -2, ragu: true };
      return { k, ragu: t2 > .22 };
    };

    const digit = [0, 1].map(n => bacaBaris(barisAbsen(n), 5.9));
    digit.forEach(b => { const m = [...b.map(s => s.isi)].sort((p, q) => p - q)[3]; b.forEach(s => { s.isi -= Math.min(.15, Math.max(0, m)); }); });
    const [p, s] = digit.map(putuskan);
    const absen = p.k >= 0 && s.k >= 0 && !p.ragu && !s.ragu && p.k * 10 + s.k > 0 ? p.k * 10 + s.k : null;

    const baris = Array.from({ length: jumlah }, (_, i) => bacaBaris(barisSoal(i, opsi).sel, JARAK));
    // Kalau di tempat bulatan tidak ada lingkaran, yang ditemukan bukan LJK: jangan memberi nilai asal.
    const lemah = tajam.filter(t => t < 12).length / tajam.length;
    if (lemah > .1) return { ok: false, kotak: kotak.length, lemah };
    kurangi(baris);
    const jawaban = [], cek = [];
    baris.forEach((b, i) => {
      const r = putuskan(b);
      jawaban.push(r.k === -2 ? '*' : r.k < 0 ? '' : HURUF[r.k]);
      if (r.ragu) cek.push(i);
    });
    const [a0, a1] = [peta(M, 0, 0), peta(M, 1, 0)];
    return { ok: true, absen, jawaban, cek, titik: baris.map(b => b.map(q => [q.u, q.v])), skala: Math.hypot(a1[0] - a0[0], a1[1] - a0[1]) / w, tajam: Math.min(...tajam), isi: baris.map(b => b.map(q => +q.isi.toFixed(2))) };
  }

  return { W, H, R, MAKS, HURUF, SUDUT, svg, baca, homografi, peta, barisSoal, barisAbsen, esc };
})();
