'use strict';
const $ = (s, a = document) => a.querySelector(s);
const esc = LJK.esc, app = $('#app');
const idBaru = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 7);

/* ---------- Penyimpanan di perangkat ---------- */
const db = new Promise((ok, no) => {
  const r = indexedDB.open('koreksi-ljk', 1);
  r.onupgradeneeded = () => {
    r.result.createObjectStore('ujian', { keyPath: 'id' });
    r.result.createObjectStore('hasil', { keyPath: 'id' }).createIndex('ujian', 'ujian');
  };
  r.onsuccess = () => ok(r.result); r.onerror = () => no(r.error);
});
const minta = r => new Promise((ok, no) => { r.onsuccess = () => ok(r.result); r.onerror = () => no(r.error); });
const baca = async (t, f) => minta(f((await db).transaction(t).objectStore(t)));
async function tulis(f) {
  const tx = (await db).transaction(['ujian', 'hasil'], 'readwrite');
  f(tx.objectStore('ujian'), tx.objectStore('hasil'));
  return new Promise((ok, no) => { tx.oncomplete = ok; tx.onerror = tx.onabort = () => no(tx.error || new Error('Penyimpanan gagal')); });
}
const hasilUjian = async id => (await baca('hasil', s => s.index('ujian').getAll(id))).sort((a, b) => a.absen - b.absen);

/* ---------- Bantuan ---------- */
let jam;
function pesan(t) { const p = $('#pesan'); p.textContent = t; p.classList.add('tampil'); clearTimeout(jam); jam = setTimeout(() => p.classList.remove('tampil'), 3500); }
function unduh(blob, nama) {
  const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = nama; a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 30000);
}
const namaBerkas = s => s.replace(/[\\/:*?"<>|]+/g, '-').trim();
/* Nilai selalu dihitung ulang dari kunci, jadi kunci boleh diperbaiki setelah memindai. */
function hitung(u, jawaban) {
  let benar = 0, salah = 0, kosong = 0, berkunci = 0;
  for (let i = 0; i < u.jumlah; i++) {
    if (!u.kunci[i]) continue;
    berkunci++;
    if (!jawaban[i]) kosong++; else if (jawaban[i] === u.kunci[i]) benar++; else salah++;
  }
  return { benar, salah, kosong, berkunci, nilai: berkunci ? Math.round(benar / berkunci * 1000) / 10 : 0 };
}
const angka = n => String(n).replace('.', ',');
const tanpaKunci = u => Array.from({ length: u.jumlah }, (_, i) => i + 1).filter(i => !u.kunci[i - 1]);
const kepala = (judul, ket, balik) => `<header>${balik ? `<a class="kembali" href="${balik}" aria-label="Kembali">←</a>` : ''}<div><h1>${esc(judul)}</h1>${ket ? `<div class="redup">${esc(ket)}</div>` : ''}</div></header>`;
function barisSoal(i, opsi, pilih, kunci, ket = '') {
  return `<div class="soal" data-i="${i}" role="group" aria-label="Soal ${i + 1}"><span class="no">${i + 1}</span>${[...LJK.HURUF.slice(0, opsi)].map(h =>
    `<button type="button" data-h="${h}" aria-pressed="${pilih === h}"${kunci === h ? ` class="kunci" aria-label="${h}, kunci jawaban"` : ''}>${h}</button>`).join('')}<span class="ket">${ket}</span></div>`;
}

/* ---------- Halaman ---------- */
async function beranda() {
  const uj = await baca('ujian', s => s.getAll());
  const semua = await Promise.all(uj.sort((a, b) => b.dibuat - a.dibuat).map(async u => [u, await baca('hasil', s => s.index('ujian').count(u.id))]));
  app.innerHTML = kepala('Koreksi LJK', 'Data hanya tersimpan di perangkat ini') +
    (semua.length ? `<ul class="daftar">${semua.map(([u, n]) => `<li><a href="#/u/${u.id}/${tanpaKunci(u).length ? 'kunci' : 'pindai'}"><span><b>${esc(u.nama)}</b><span class="redup">${esc(u.ket)}${u.ket ? ' · ' : ''}${u.jumlah} soal</span></span><span class="redup angka">${n} lembar</span></a></li>`).join('')}</ul>`
      : `<div class="kosong"><p>Belum ada ujian.</p><p class="redup">Buat ujian, isi kunci jawabannya, cetak LJK, lalu foto lembar siswa.</p></div>`) +
    `<div class="deret"><a class="tombol utama" href="#/baru">Buat ujian</a></div>
    <details><summary>Cadangan data</summary><p class="redup">Kalau HP hilang atau data browser dihapus, nilai ikut hilang. Unduh cadangan setelah selesai memeriksa. Foto lembar tidak ikut dicadangkan.</p>
    <div class="deret"><button id="cadang"${semua.length ? '' : ' disabled'}>Unduh cadangan</button><label class="tombol">Pulihkan dari cadangan<input type="file" id="pulih" accept=".json,application/json" hidden></label></div></details>`;
  $('#cadang').onclick = async () => {
    const hasil = (await baca('hasil', s => s.getAll())).map(({ foto, titik, ...h }) => h);
    unduh(new Blob([JSON.stringify({ aplikasi: 'koreksi-ljk', versi: 1, ujian: uj, hasil })], { type: 'application/json' }), `cadangan-koreksi-ljk-${new Date().toLocaleDateString('sv')}.json`);
  };
  $('#pulih').onchange = async e => {
    try {
      const d = JSON.parse(await e.target.files[0].text());
      const sah = d.aplikasi === 'koreksi-ljk' && Array.isArray(d.ujian) && Array.isArray(d.hasil)
        && d.ujian.every(u => /^[a-z0-9]+$/.test(u.id) && typeof u.nama === 'string' && Array.isArray(u.kunci) && u.jumlah > 0 && u.jumlah <= LJK.MAKS && (u.opsi === 4 || u.opsi === 5))
        && d.hasil.every(h => /^[a-z0-9]+$/.test(h.id) && Array.isArray(h.jawaban) && Number.isInteger(h.absen));
      if (!sah) throw 0;
      // Yang sudah ada di perangkat ini tidak ditimpa.
      const ada = new Set(uj.map(u => u.id)), adaH = new Set(await baca('hasil', s => s.getAllKeys()));
      const u2 = d.ujian.filter(u => !ada.has(u.id)), h2 = d.hasil.filter(h => !adaH.has(h.id));
      await tulis((U, H) => { u2.forEach(u => U.put(u)); h2.forEach(h => H.put(h)); });
      await beranda(); pesan(`Dipulihkan: ${u2.length} ujian dan ${h2.length} lembar. Data yang sudah ada tidak diubah.`);
    } catch { pesan('File ini bukan cadangan Koreksi LJK yang utuh.'); }
  };
}

function formUjian(u) {
  app.innerHTML = kepala(u ? 'Ubah ujian' : 'Buat ujian', '', u ? `#/u/${u.id}/ljk` : '#/') + `<form>
    <label class="isian">Nama ujian<input name="nama" required maxlength="60" placeholder="Penilaian Harian 1" value="${esc(u?.nama)}"></label>
    <label class="isian">Mata pelajaran dan kelas<input name="ket" maxlength="60" placeholder="Sejarah · XI-E" value="${esc(u?.ket)}"></label>
    <div class="dua"><label class="isian">Jumlah soal<input name="jumlah" type="number" inputmode="numeric" min="1" max="${LJK.MAKS}" required value="${u?.jumlah ?? 40}"></label>
    <label class="isian">Pilihan<select name="opsi"><option value="5">A sampai E</option><option value="4"${u?.opsi === 4 ? ' selected' : ''}>A sampai D</option></select></label></div>
    ${u ? '<p class="redup">Kalau jumlah soal atau pilihan diubah, cetak ulang LJK.</p>' : ''}
    <div class="deret"><button class="utama">${u ? 'Simpan perubahan' : 'Lanjut isi kunci'}</button></div></form>`;
  $('form').onsubmit = async e => {
    e.preventDefault();
    const f = new FormData(e.target), jumlah = +f.get('jumlah'), opsi = +f.get('opsi');
    const b = { id: idBaru(), dibuat: Date.now(), ...u, nama: f.get('nama').trim() || 'Ujian', ket: f.get('ket').trim(), jumlah, opsi };
    b.kunci = Array.from({ length: jumlah }, (_, i) => { const k = u?.kunci[i]; return k && LJK.HURUF.indexOf(k) < opsi ? k : ''; });
    await tulis(U => U.put(b));
    location.replace(`#/u/${b.id}/${u ? 'ljk' : 'kunci'}`);
  };
}

const TAB = { kunci: 'Kunci', ljk: 'LJK', pindai: 'Pindai', hasil: 'Hasil' };
const bingkai = (u, tab, isi) => kepala(u.nama, u.ket, '#/') + `<nav aria-label="Bagian ujian">${Object.entries(TAB).map(([k, n]) => `<a href="#/u/${u.id}/${k}"${k === tab ? ' aria-current="page"' : ''}>${n}</a>`).join('')}</nav>` + isi;

function tabKunci(u) {
  const sisa = () => { const s = tanpaKunci(u); return s.length ? `Belum diisi: nomor ${s.slice(0, 12).join(', ')}${s.length > 12 ? `, dan ${s.length - 12} lagi` : ''}` : `Kunci ${u.jumlah} soal sudah lengkap.`; };
  app.innerHTML = bingkai(u, 'kunci', `<p id="sisa" class="redup">${sisa()}</p><div class="kolom">${u.kunci.map((k, i) => barisSoal(i, u.opsi, k)).join('')}</div><p class="redup">Tersimpan otomatis. Kunci boleh diperbaiki kapan saja, nilai yang sudah dipindai ikut menyesuaikan.</p><div class="deret"><a class="tombol utama" href="#/u/${u.id}/ljk">Lanjut cetak LJK</a></div>`);
  $('.kolom').onclick = async e => {
    const b = e.target.closest('button'); if (!b) return;
    const s = b.closest('.soal'), i = +s.dataset.i;
    u.kunci[i] = u.kunci[i] === b.dataset.h ? '' : b.dataset.h;
    s.querySelectorAll('button').forEach(x => x.setAttribute('aria-pressed', x.dataset.h === u.kunci[i]));
    $('#sisa').textContent = sisa();
    await tulis(U => U.put(u));
  };
}

function tabLjk(u) {
  const s = LJK.svg(u);
  app.innerHTML = bingkai(u, 'ljk', `<p>Satu kertas A4 berisi dua lembar. Cetak satu, fotokopi secukupnya, lalu <b>potong di tengah</b> sebelum dibagikan.</p>
    <p class="redup">Di jendela cetak pilih kertas A4, posisi mendatar, skala 100%. Kalau dari HP, pilih "Simpan sebagai PDF" lalu cetak PDF-nya.</p>
    <div class="deret"><button class="utama" id="print">Cetak LJK</button><a class="tombol" href="#/u/${u.id}/ubah">Ubah ujian</a></div>
    <div class="lembar">${s}</div><div class="deret"><button class="bahaya" id="hapus">Hapus ujian ini</button></div>`);
  $('#print').onclick = () => { $('#cetak').innerHTML = s + s; window.print(); };
  $('#hapus').onclick = async () => {
    const h = await hasilUjian(u.id);
    if (!confirm(`Hapus "${u.nama}" beserta ${h.length} lembar hasilnya? Tidak bisa dibatalkan.`)) return;
    await tulis((U, H) => { U.delete(u.id); h.forEach(x => H.delete(x.id)); });
    location.replace('#/');
  };
}

/* ---------- Pindai ---------- */
let antre = []; // foto dari galeri yang menunggu diperiksa
async function muatFoto(file) {
  const b = await createImageBitmap(file), k = Math.min(1, 1600 / Math.max(b.width, b.height));
  const c = document.createElement('canvas'); c.width = Math.round(b.width * k); c.height = Math.round(b.height * k);
  const x = c.getContext('2d', { willReadFrequently: true }); x.imageSmoothingQuality = 'high'; x.drawImage(b, 0, 0, c.width, c.height); b.close();
  return c;
}
const tombolFoto = teks => `<div class="deret"><label class="tombol utama" tabindex="0">${teks}<input type="file" accept="image/*" capture="environment" hidden></label><label class="tombol" tabindex="0">Pilih dari galeri<input type="file" accept="image/*" multiple hidden></label></div>`;
function pasangFoto(u) {
  app.querySelectorAll('label.tombol input[type=file]').forEach(i => {
    i.onchange = () => { antre = [...i.files]; if (antre.length) pindaiBerikut(u); };
    i.parentElement.onkeydown = e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); i.click(); } };
  });
}
async function tabPindai(u, gagal = '') {
  const kurang = tanpaKunci(u), n = (await hasilUjian(u.id)).length;
  if (kurang.length === u.jumlah) {
    app.innerHTML = bingkai(u, 'pindai', `<div class="kosong"><p>Isi kunci jawaban dulu supaya nilai bisa dihitung.</p><a class="tombol utama" href="#/u/${u.id}/kunci">Isi kunci</a></div>`); return;
  }
  app.innerHTML = bingkai(u, 'pindai', gagal +
    (kurang.length ? `<div class="kotak">Soal nomor ${kurang.join(', ')} belum ada kuncinya dan tidak ikut dinilai.</div>` : '') +
    tombolFoto('Foto LJK') + `<p class="redup">${n} lembar sudah tersimpan.</p>
    <h2>Supaya terbaca</h2><p>Letakkan satu lembar di meja yang rata. Foto dari atas sampai keempat kotak hitam di sudut terlihat, dan usahakan bayangan tangan tidak jatuh di kertas.</p>`);
  pasangFoto(u);
}
async function pindaiBerikut(u) {
  const file = antre.shift(), alamat = location.hash;
  pesan('Membaca lembar…'); await new Promise(r => setTimeout(r, 30));
  let c, h, sebab;
  try { c = await muatFoto(file); h = LJK.baca(c.getContext('2d').getImageData(0, 0, c.width, c.height), u); }
  catch (e) { console.error(e); sebab = 'Foto ini tidak bisa dibuka. Coba format JPG atau PNG.'; }
  $('#pesan').classList.remove('tampil');
  if (location.hash !== alamat) return;
  if (!h?.ok) {
    await tabPindai(u, `<div class="kotak gagal"><b>Lembar tidak terbaca.</b> ${sebab || 'Pastikan keempat kotak hitam di sudut masuk foto, hanya satu lembar yang terlihat, dan fotonya tidak buram.'}${antre.length ? `<div class="deret"><button id="lewat">Lewati, lanjut ${antre.length} foto berikutnya</button></div>` : ''}</div>`);
    if ($('#lewat')) $('#lewat').onclick = () => pindaiBerikut(u);
    scrollTo(0, 0); return;
  }
  const k = Math.min(1, 1100 / Math.max(c.width, c.height)), f = document.createElement('canvas');
  f.width = c.width * k; f.height = c.height * k; f.getContext('2d').drawImage(c, 0, 0, f.width, f.height);
  periksa(u, { id: idBaru(), ujian: u.id, absen: h.absen, nama: '', jawaban: h.jawaban, cek: h.cek, titik: h.titik, skala: h.skala, foto: f.toDataURL('image/jpeg', .72), waktu: Date.now() }, true);
  scrollTo(0, 0);
}

async function gambarFoto(u, r) {
  const c = $('canvas.foto'); if (!c || !r.foto) return;
  const im = new Image(); im.src = r.foto; await im.decode();
  c.width = im.width; c.height = im.height;
  const x = c.getContext('2d'); x.drawImage(im, 0, 0);
  const jari = LJK.R * r.skala * c.width * 1.25; x.lineWidth = Math.max(2, jari * .28);
  for (let i = 0; i < Math.min(u.jumlah, r.titik.length); i++) {
    const tanda = (h, warna) => { const p = r.titik[i][LJK.HURUF.indexOf(h)]; if (!p) return; x.strokeStyle = warna; x.beginPath(); x.arc(p[0] * c.width, p[1] * c.height, jari, 0, 7); x.stroke(); };
    const j = r.jawaban[i], k = u.kunci[i];
    if (!k) continue;
    if (j && j !== '*' && j !== k) tanda(j, '#d3281e');
    tanda(k, j === k ? '#12a150' : '#e39a00');
  }
}

/* Lembar hasil: dipakai setelah memindai dan saat membuka hasil lama. */
function periksa(u, r, baru) {
  const ket = i => { const j = r.jawaban[i], k = u.kunci[i]; return !k ? 'tanpa kunci' : j === '*' ? '<span class="salah">ganda</span>' : !j ? 'kosong' : j === k ? '<span class="benar">benar</span>' : '<span class="salah">salah</span>'; };
  const cek = r.cek.filter(i => i < u.jumlah), baris = i => barisSoal(i, u.opsi, r.jawaban[i], u.kunci[i], ket(i));
  app.innerHTML = kepala(baru ? 'Hasil pindai' : 'Lembar siswa', u.nama, `#/u/${u.id}/${baru ? 'pindai' : 'hasil'}`) +
    `<div class="skor"><strong></strong><span id="rinci"></span></div>
    <form><div class="dua" style="grid-template-columns:7.5em 1fr"><label class="isian">No. absen<input name="absen" type="number" inputmode="numeric" min="1" max="99" required value="${r.absen ?? ''}"></label>
    <label class="isian">Nama (boleh kosong)<input name="nama" maxlength="60" value="${esc(r.nama)}"></label></div>
    ${r.absen ? '' : '<p class="salah">Nomor absen tidak terbaca. Lihat foto, lalu isi sendiri.</p>'}
    ${cek.length ? `<div class="kotak"><h2>Perlu dicek (${cek.length})</h2><p>Arsirannya tipis, tidak bersih, atau lebih dari satu. Cocokkan dengan foto, lalu ketuk jawaban yang benar. Ketuk lagi untuk mengosongkan.</p>${cek.map(baris).join('')}</div>` : ''}
    <div class="deret"><button class="utama">${baru ? (antre.length ? `Simpan, lanjut (${antre.length} lagi)` : 'Simpan') : 'Simpan perubahan'}</button>${baru ? '<button type="button" id="ulang">Buang, foto ulang</button>' : ''}</div></form>
    ${r.foto ? '<canvas class="foto" role="img" aria-label="Foto lembar jawab dengan tanda koreksi"></canvas><p class="redup">Hijau: benar. Merah: jawaban salah. Kuning: kunci yang seharusnya.</p>' : '<p class="redup">Foto lembar ini tidak tersedia karena dipulihkan dari cadangan.</p>'}
    <details><summary>Lihat semua jawaban</summary><div class="kolom">${Array.from({ length: u.jumlah }, (_, i) => baris(i)).join('')}</div></details>
    ${baru ? '' : '<div class="deret"><button class="bahaya" id="hapus">Hapus lembar ini</button></div>'}`;
  const segar = () => {
    const h = hitung(u, r.jawaban);
    $('.skor strong').textContent = angka(h.nilai);
    $('#rinci').textContent = `${h.benar} benar, ${h.salah} salah, ${h.kosong} kosong`;
    gambarFoto(u, r);
  };
  segar();
  app.onclick = e => {
    const b = e.target.closest('.soal button'); if (!b) return;
    const i = +b.closest('.soal').dataset.i;
    r.jawaban[i] = r.jawaban[i] === b.dataset.h ? '' : b.dataset.h;
    app.querySelectorAll(`.soal[data-i="${i}"]`).forEach(s => {
      s.querySelectorAll('button').forEach(x => x.setAttribute('aria-pressed', x.dataset.h === r.jawaban[i]));
      $('.ket', s).innerHTML = ket(i);
    });
    segar();
  };
  $('form').onsubmit = async e => {
    e.preventDefault();
    const f = new FormData(e.target); r.absen = +f.get('absen'); r.nama = f.get('nama').trim();
    const kembar = (await hasilUjian(u.id)).filter(x => x.absen === r.absen && x.id !== r.id);
    if (kembar.length && !confirm(`Absen ${r.absen} sudah punya hasil (nilai ${angka(hitung(u, kembar[0].jawaban).nilai)}). Ganti dengan yang ini?`)) return;
    try { await tulis((_, H) => { kembar.forEach(x => H.delete(x.id)); H.put({ ...r, cek: baru ? [] : r.cek }); }); }
    catch (err) { console.error(err); pesan('Gagal menyimpan. Penyimpanan HP mungkin penuh.'); return; }
    if (!baru) { location.hash = `#/u/${u.id}/hasil`; pesan('Perubahan disimpan.'); return; }
    if (antre.length) { pindaiBerikut(u); return; }
    app.onclick = null; await tabPindai(u); scrollTo(0, 0); pesan(`Absen ${r.absen} disimpan, nilai ${angka(hitung(u, r.jawaban).nilai)}.`);
  };
  if (baru) {
    $('.kembali').onclick = $('#ulang').onclick = e => { e.preventDefault(); app.onclick = null; if (antre.length) pindaiBerikut(u); else tabPindai(u); };
  } else $('#hapus').onclick = async () => {
    if (!confirm(`Hapus hasil absen ${r.absen}? Tidak bisa dibatalkan.`)) return;
    await tulis((_, H) => H.delete(r.id)); location.replace(`#/u/${u.id}/hasil`);
  };
}

/* ---------- Hasil ---------- */
async function tabHasil(u) {
  const h = (await hasilUjian(u.id)).map(r => ({ ...r, ...hitung(u, r.jawaban) }));
  if (!h.length) { app.innerHTML = bingkai(u, 'hasil', `<div class="kosong"><p>Belum ada lembar yang dipindai.</p><a class="tombol utama" href="#/u/${u.id}/pindai">Pindai LJK</a></div>`); return; }
  const v = h.map(r => r.nilai), rata = Math.round(v.reduce((a, b) => a + b, 0) / v.length * 10) / 10;
  app.innerHTML = bingkai(u, 'hasil', `<p>${h.length} lembar. Rata-rata <b>${angka(rata)}</b>, tertinggi ${angka(Math.max(...v))}, terendah ${angka(Math.min(...v))}.</p>
    <div class="deret"><button class="utama" id="excel">Unduh Excel</button></div>
    <ul class="daftar">${h.map(r => `<li><a href="#/u/${u.id}/r/${r.id}"><span><b>Absen ${r.absen}${r.nama ? ` · ${esc(r.nama)}` : ''}</b><span class="redup">${r.benar} benar, ${r.salah} salah, ${r.kosong} kosong</span></span><span class="nilai">${angka(r.nilai)}</span></a></li>`).join('')}</ul>`);
  $('#excel').onclick = () => {
    const no = u.kunci.map((_, i) => i + 1);
    unduh(buatXlsx([
      { nama: 'Nilai', lebar: [10, 30, 8, 8, 8, 8], baris: [['No. Absen', 'Nama', 'Benar', 'Salah', 'Kosong', 'Nilai'], ...h.map(r => [r.absen, r.nama, r.benar, r.salah, r.kosong, r.nilai])] },
      { nama: 'Jawaban', lebar: [10, 30, ...no.map(() => 4)], baris: [['No. Absen', 'Nama', ...no], ['Kunci', '', ...u.kunci], ...h.map(r => [r.absen, r.nama, ...no.map(i => r.jawaban[i - 1] || '-')])] },
    ]), `${namaBerkas(`Nilai ${u.nama} ${u.ket}`)}.xlsx`);
  };
}

/* ---------- Alamat ---------- */
async function buka() {
  const [, a, id, tab, rid] = location.hash.split('/');
  app.onclick = null; antre = [];
  if (a === 'baru') formUjian();
  else if (a === 'u') {
    const u = await baca('ujian', s => s.get(id));
    if (!u) { location.replace('#/'); return; }
    if (tab === 'ubah') formUjian(u);
    else if (tab === 'r') { const r = await baca('hasil', s => s.get(rid)); if (r) periksa(u, r, false); else location.replace(`#/u/${id}/hasil`); }
    else await ({ kunci: tabKunci, ljk: tabLjk, hasil: tabHasil }[tab] || (x => tabPindai(x)))(u);
  } else await beranda();
  scrollTo(0, 0);
}
addEventListener('hashchange', buka);
buka().catch(e => { console.error(e); app.innerHTML = kepala('Koreksi LJK') + '<div class="kotak gagal">Penyimpanan browser tidak bisa dibuka. Jangan pakai mode samaran, lalu muat ulang halaman ini.</div>'; });
navigator.storage?.persist?.();
if ('serviceWorker' in navigator && location.protocol.startsWith('http')) navigator.serviceWorker.register('sw.js').catch(console.error);
