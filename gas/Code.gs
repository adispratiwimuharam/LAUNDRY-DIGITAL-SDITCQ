/**
 * ============================================================================
 * LAUNDRY DIGITAL SDIT CAHAYA QURANI — GOOGLE APPS SCRIPT BACKEND API
 * ============================================================================
 *
 * CARA PEMASANGAN:
 * 1. Buka Google Sheets milik sekolah (buat spreadsheet baru atau gunakan yang ada).
 * 2. Klik menu: Ekstensi (Extensions) -> Apps Script.
 * 3. Hapus isi default di Code.gs, lalu tempel seluruh kode file ini.
 * 4. Buka Project Settings (ikon roda gigi) -> Script Properties -> Add script property:
 *    - Key   : GAS_API_SECRET
 *    - Value : (buat teks acak panjang & rahasia, samakan dengan env GAS_API_SECRET di server aplikasi)
 * 5. Pilih fungsi `setupAwalSpreadsheet` di toolbar editor, lalu klik Run (Jalankan)
 *    untuk membuat 8 sheet resmi + 13 data kelas + pengaturan default secara otomatis.
 * 6. Klik Deploy -> New deployment -> pilih jenis "Web app":
 *    - Execute as       : Me (akun admin spreadsheet sekolah)
 *    - Who has access   : Anyone (tetap aman karena setiap request wajib membawa GAS_API_SECRET)
 * 7. Salin Web App URL (https://script.google.com/macros/s/.../exec).
 * 8. Masukkan URL & GAS_API_SECRET ke panel Secrets / environment server aplikasi.
 *
 * PENTING:
 * - JANGAN membagikan link spreadsheet utama kepada siswa.
 * - JANGAN menyimpan GAS_API_SECRET di kode frontend / browser.
 * ============================================================================
 */

const SHEET_NAMES = {
  DATA_SISWA: 'DATA_SISWA',
  DATA_KELAS: 'DATA_KELAS',
  DATA_ADMIN: 'DATA_ADMIN',
  TRANSAKSI_LAUNDRY: 'TRANSAKSI_LAUNDRY',
  PEMBAYARAN: 'PEMBAYARAN',
  RIWAYAT_STATUS: 'RIWAYAT_STATUS',
  RIWAYAT_NOTIFIKASI: 'RIWAYAT_NOTIFIKASI',
  PENGATURAN: 'PENGATURAN',
  RIWAYAT_AKTIVITAS: 'RIWAYAT_AKTIVITAS',
};

const SHEET_HEADERS = {
  DATA_SISWA: [
    'id',
    'nis',
    'namaLengkap',
    'kelas',
    'noWaOrtu',
    'kodeVerifikasi',
    'statusAkun',
    'pinHash',
    'createdAt',
    'updatedAt',
  ],
  DATA_KELAS: ['id', 'namaKelas', 'tingkat', 'waliKelas', 'urutan'],
  DATA_ADMIN: [
    'id',
    'nama',
    'email',
    'passwordHash',
    'jabatan',
    'createdAt',
    'updatedAt',
  ],
  TRANSAKSI_LAUNDRY: [
    'id',
    'nomorTransaksi',
    'tanggalMasuk',
    'siswaId',
    'nis',
    'namaSiswa',
    'kelas',
    'layanan',
    'beratKg',
    'tarifPerKg',
    'totalBiaya',
    'statusPembayaran',
    'metodePembayaran',
    'statusLaundry',
    'namaAdmin',
    'catatan',
    'createdAt',
    'updatedAt',
  ],
  PEMBAYARAN: [
    'id',
    'transaksiId',
    'nomorTransaksi',
    'nis',
    'namaSiswa',
    'kelas',
    'jumlah',
    'metode',
    'status',
    'referensiTransfer',
    'namaAdmin',
    'catatan',
    'tanggalBayar',
    'verifiedAt',
    'createdAt',
  ],
  RIWAYAT_STATUS: [
    'id',
    'transaksiId',
    'nomorTransaksi',
    'statusSebelumnya',
    'statusBaru',
    'diubahOleh',
    'catatan',
    'waktuPerubahan',
  ],
  RIWAYAT_NOTIFIKASI: [
    'id',
    'transaksiId',
    'nomorTransaksi',
    'nis',
    'namaSiswa',
    'kelas',
    'nomorTujuan',
    'jenisPesan',
    'isiPesan',
    'status',
    'dibuatOleh',
    'tanggalDibuat',
    'tanggalDitandaiKirim',
  ],
  PENGATURAN: ['key', 'value', 'updatedAt'],
  RIWAYAT_AKTIVITAS: ['id', 'waktu', 'aktor', 'role', 'aksi', 'detail'],
};

const DEFAULT_KELAS_LIST = [
  { id: 'KLS-01', namaKelas: 'Kelas 1 Al-Fatih', tingkat: 1, waliKelas: '', urutan: 1 },
  { id: 'KLS-02', namaKelas: 'Kelas 1 An-Nur', tingkat: 1, waliKelas: '', urutan: 2 },
  { id: 'KLS-03', namaKelas: 'Kelas 2 Al-Falah', tingkat: 2, waliKelas: '', urutan: 3 },
  { id: 'KLS-04', namaKelas: 'Kelas 2 Ar-Rahman', tingkat: 2, waliKelas: '', urutan: 4 },
  { id: 'KLS-05', namaKelas: 'Kelas 3 Al-Kautsar', tingkat: 3, waliKelas: '', urutan: 5 },
  { id: 'KLS-06', namaKelas: 'Kelas 3 Al-Ikhlas', tingkat: 3, waliKelas: '', urutan: 6 },
  { id: 'KLS-07', namaKelas: 'Kelas 4 Al-Azhar', tingkat: 4, waliKelas: '', urutan: 7 },
  { id: 'KLS-08', namaKelas: 'Kelas 4 As-Salam', tingkat: 4, waliKelas: '', urutan: 8 },
  { id: 'KLS-09', namaKelas: 'Kelas 5 Al-Hikmah', tingkat: 5, waliKelas: '', urutan: 9 },
  { id: 'KLS-10', namaKelas: 'Kelas 5 Al-Bayan', tingkat: 5, waliKelas: '', urutan: 10 },
  { id: 'KLS-11', namaKelas: 'Kelas 5 Al-Madinah', tingkat: 5, waliKelas: '', urutan: 11 },
  { id: 'KLS-12', namaKelas: 'Kelas 6 Al-Aqsha', tingkat: 6, waliKelas: '', urutan: 12 },
  { id: 'KLS-13', namaKelas: 'Kelas 6 Al-Furqan', tingkat: 6, waliKelas: '', urutan: 13 },
];

const DEFAULT_PENGATURAN = {
  namaSekolah: 'SDIT Cahaya Qurani',
  namaLayananLaundry: 'Laundry Digital SDIT Cahaya Qurani',
  alamatSekolah: 'Lingkungan Kampus SDIT Cahaya Qurani',
  nomorTeleponSekolah: '',
  tarifPerKg: '8000',
  jenisLayananDefault: 'Cuci dan kering',
  footerNota: 'Terima kasih telah menggunakan layanan Laundry SDIT Cahaya Qurani.',
};

/**
 * Jalankan fungsi ini SEKALI dari editor Apps Script untuk membuat seluruh struktur sheet.
 */
function setupAwalSpreadsheet() {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  Object.keys(SHEET_NAMES).forEach(function (name) {
    ensureSheet_(ss, name, SHEET_HEADERS[name]);
  });

  // Seed 13 kelas jika kosong
  const kelasSheet = ss.getSheetByName(SHEET_NAMES.DATA_KELAS);
  if (kelasSheet.getLastRow() <= 1) {
    const rows = DEFAULT_KELAS_LIST.map(function (k) {
      return [k.id, k.namaKelas, k.tingkat, k.waliKelas, k.urutan];
    });
    kelasSheet.getRange(2, 1, rows.length, 5).setValues(rows);
  }

  // Seed pengaturan jika kosong
  const settingSheet = ss.getSheetByName(SHEET_NAMES.PENGATURAN);
  if (settingSheet.getLastRow() <= 1) {
    const now = new Date().toISOString();
    const rows = Object.keys(DEFAULT_PENGATURAN).map(function (key) {
      return [key, DEFAULT_PENGATURAN[key], now];
    });
    settingSheet.getRange(2, 1, rows.length, 3).setValues(rows);
  }

  return { ok: true, message: 'Struktur Google Sheets berhasil disiapkan.' };
}

function ensureSheet_(ss, name, headers) {
  let sheet = ss.getSheetByName(name);
  if (!sheet) {
    sheet = ss.insertSheet(name);
  }
  if (sheet.getLastRow() === 0) {
    sheet.getRange(1, 1, 1, headers.length).setValues([headers]);
    const headerRange = sheet.getRange(1, 1, 1, headers.length);
    headerRange.setBackground('#0B1F4B');
    headerRange.setFontColor('#FFFFFF');
    headerRange.setFontWeight('bold');
    sheet.setFrozenRows(1);
  }
  return sheet;
}

function jsonResponse_(payload) {
  return ContentService.createTextOutput(JSON.stringify(payload)).setMimeType(
    ContentService.MimeType.JSON
  );
}

function getExpectedSecret_() {
  return PropertiesService.getScriptProperties().getProperty('GAS_API_SECRET') || '';
}

function timingSafeEquals_(a, b) {
  if (typeof a !== 'string' || typeof b !== 'string') return false;
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) {
    diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  }
  return diff === 0;
}

function doGet() {
  return jsonResponse_({
    ok: true,
    service: 'Laundry Digital SDIT Cahaya Qurani API',
    status: 'Siap menerima permintaan POST terautentikasi',
  });
}

function doPost(e) {
  const lock = LockService.getScriptLock();
  try {
    lock.waitLock(15000);
  } catch (err) {
    return jsonResponse_({
      ok: false,
      error: 'Server spreadsheet sedang sibuk. Silakan coba beberapa saat lagi.',
    });
  }

  try {
    if (!e || !e.postData || !e.postData.contents) {
      return jsonResponse_({ ok: false, error: 'Body permintaan tidak valid.' });
    }

    const body = JSON.parse(e.postData.contents);
    const expectedSecret = getExpectedSecret_();
    if (expectedSecret) {
      const provided = String(body.apiSecret || '');
      if (!timingSafeEquals_(provided, expectedSecret)) {
        return jsonResponse_({ ok: false, error: 'Akses ditolak: kunci API tidak cocok.' });
      }
    }

    const action = String(body.action || '');
    const ss = SpreadsheetApp.getActiveSpreadsheet();

    if (action === 'ping') {
      setupAwalSpreadsheet();
      return jsonResponse_({
        ok: true,
        spreadsheetName: ss.getName(),
        sheets: Object.keys(SHEET_NAMES),
        timestamp: new Date().toISOString(),
      });
    }

    if (action === 'initSheets') {
      setupAwalSpreadsheet();
      return jsonResponse_({ ok: true, message: 'Semua 8 sheet utama siap digunakan.' });
    }

    if (action === 'readAll') {
      setupAwalSpreadsheet();
      const state = readAllState_(ss);
      return jsonResponse_({ ok: true, data: state });
    }

    if (action === 'writeAll') {
      setupAwalSpreadsheet();
      const data = body.data;
      if (!data || typeof data !== 'object') {
        return jsonResponse_({ ok: false, error: 'Data state tidak lengkap.' });
      }
      writeAllState_(ss, data);
      return jsonResponse_({ ok: true, savedAt: new Date().toISOString() });
    }

    return jsonResponse_({ ok: false, error: 'Aksi tidak dikenal: ' + action });
  } catch (err) {
    return jsonResponse_({
      ok: false,
      error: 'Kesalahan Google Apps Script: ' + (err && err.message ? err.message : String(err)),
    });
  } finally {
    lock.releaseLock();
  }
}

function readSheetObjects_(ss, sheetName, headers) {
  const sheet = ensureSheet_(ss, sheetName, headers);
  const lastRow = sheet.getLastRow();
  if (lastRow <= 1) return [];
  const values = sheet.getRange(2, 1, lastRow - 1, headers.length).getValues();
  return values
    .filter(function (row) {
      return row.some(function (cell) {
        return cell !== '' && cell !== null && cell !== undefined;
      });
    })
    .map(function (row) {
      const obj = {};
      headers.forEach(function (h, idx) {
        const val = row[idx];
        obj[h] = val instanceof Date ? val.toISOString() : val;
      });
      return obj;
    });
}

function writeSheetObjects_(ss, sheetName, headers, items) {
  const sheet = ensureSheet_(ss, sheetName, headers);
  const lastRow = sheet.getLastRow();
  if (lastRow > 1) {
    sheet.getRange(2, 1, lastRow - 1, headers.length).clearContent();
  }
  if (!Array.isArray(items) || items.length === 0) return;

  const rows = items.map(function (item) {
    return headers.map(function (h) {
      const v = item && item[h] !== undefined && item[h] !== null ? item[h] : '';
      // Hindari formula injection di Google Sheets
      if (typeof v === 'string' && /^[=+\-@\t\r]/.test(v)) {
        return "'" + v;
      }
      return v;
    });
  });

  sheet.getRange(2, 1, rows.length, headers.length).setValues(rows);
}

function stripLeadingApostrophe_(value) {
  if (typeof value === 'string' && value.startsWith("'") && /^'[=+\-@\t\r]/.test(value)) {
    return value.slice(1);
  }
  return value;
}

function sanitizeObj_(obj) {
  const out = {};
  Object.keys(obj).forEach(function (k) {
    out[k] = stripLeadingApostrophe_(obj[k]);
  });
  return out;
}

function readAllState_(ss) {
  const kelasRaw = readSheetObjects_(ss, SHEET_NAMES.DATA_KELAS, SHEET_HEADERS.DATA_KELAS).map(sanitizeObj_);
  const siswaRaw = readSheetObjects_(ss, SHEET_NAMES.DATA_SISWA, SHEET_HEADERS.DATA_SISWA).map(sanitizeObj_);
  const adminRaw = readSheetObjects_(ss, SHEET_NAMES.DATA_ADMIN, SHEET_HEADERS.DATA_ADMIN).map(sanitizeObj_);
  const trxRaw = readSheetObjects_(ss, SHEET_NAMES.TRANSAKSI_LAUNDRY, SHEET_HEADERS.TRANSAKSI_LAUNDRY).map(sanitizeObj_);
  const payRaw = readSheetObjects_(ss, SHEET_NAMES.PEMBAYARAN, SHEET_HEADERS.PEMBAYARAN).map(sanitizeObj_);
  const statusRaw = readSheetObjects_(ss, SHEET_NAMES.RIWAYAT_STATUS, SHEET_HEADERS.RIWAYAT_STATUS).map(sanitizeObj_);
  const notifRaw = readSheetObjects_(ss, SHEET_NAMES.RIWAYAT_NOTIFIKASI, SHEET_HEADERS.RIWAYAT_NOTIFIKASI).map(sanitizeObj_);
  const activityRaw = readSheetObjects_(ss, SHEET_NAMES.RIWAYAT_AKTIVITAS, SHEET_HEADERS.RIWAYAT_AKTIVITAS).map(sanitizeObj_);
  const settingsRaw = readSheetObjects_(ss, SHEET_NAMES.PENGATURAN, SHEET_HEADERS.PENGATURAN).map(sanitizeObj_);

  const settingsMap = Object.assign({}, DEFAULT_PENGATURAN);
  let latestUpdate = new Date().toISOString();
  settingsRaw.forEach(function (row) {
    if (row.key) {
      settingsMap[String(row.key)] = String(row.value !== undefined ? row.value : '');
      if (row.updatedAt) latestUpdate = String(row.updatedAt);
    }
  });

  return {
    DATA_KELAS: kelasRaw.map(function (k) {
      return {
        id: String(k.id),
        namaKelas: String(k.namaKelas),
        tingkat: Number(k.tingkat) || 1,
        waliKelas: String(k.waliKelas || ''),
        urutan: Number(k.urutan) || 1,
      };
    }),
    DATA_SISWA: siswaRaw.map(function (s) {
      return {
        id: String(s.id),
        nis: String(s.nis),
        namaLengkap: String(s.namaLengkap),
        kelas: String(s.kelas),
        noWaOrtu: String(s.noWaOrtu || ''),
        kodeVerifikasi: String(s.kodeVerifikasi || ''),
        statusAkun: String(s.statusAkun || 'BELUM_AKTIF'),
        pinHash: s.pinHash ? String(s.pinHash) : '',
        createdAt: String(s.createdAt || ''),
        updatedAt: String(s.updatedAt || ''),
      };
    }),
    DATA_ADMIN: adminRaw.map(function (a) {
      return {
        id: String(a.id),
        nama: String(a.nama),
        email: String(a.email),
        passwordHash: String(a.passwordHash || ''),
        jabatan: String(a.jabatan || 'Admin Laundry'),
        createdAt: String(a.createdAt || ''),
        updatedAt: String(a.updatedAt || ''),
      };
    }),
    TRANSAKSI_LAUNDRY: trxRaw.map(function (t) {
      return {
        id: String(t.id),
        nomorTransaksi: String(t.nomorTransaksi),
        tanggalMasuk: String(t.tanggalMasuk),
        siswaId: String(t.siswaId || ''),
        nis: String(t.nis),
        namaSiswa: String(t.namaSiswa),
        kelas: String(t.kelas),
        layanan: String(t.layanan || 'Cuci dan kering'),
        beratKg: Number(t.beratKg) || 0,
        tarifPerKg: Number(t.tarifPerKg) || 8000,
        totalBiaya: Number(t.totalBiaya) || 0,
        statusPembayaran: String(t.statusPembayaran || 'BELUM_DIBAYAR'),
        metodePembayaran: String(t.metodePembayaran || ''),
        statusLaundry: String(t.statusLaundry || 'MENUNGGU_ANTREAN'),
        namaAdmin: String(t.namaAdmin || ''),
        catatan: String(t.catatan || ''),
        createdAt: String(t.createdAt || ''),
        updatedAt: String(t.updatedAt || ''),
      };
    }),
    PEMBAYARAN: payRaw.map(function (p) {
      return {
        id: String(p.id),
        transaksiId: String(p.transaksiId),
        nomorTransaksi: String(p.nomorTransaksi),
        nis: String(p.nis),
        namaSiswa: String(p.namaSiswa),
        kelas: String(p.kelas),
        jumlah: Number(p.jumlah) || 0,
        metode: String(p.metode || 'TUNAI'),
        status: String(p.status || 'SUDAH_DIBAYAR'),
        referensiTransfer: String(p.referensiTransfer || ''),
        namaAdmin: String(p.namaAdmin || ''),
        catatan: String(p.catatan || ''),
        tanggalBayar: String(p.tanggalBayar || ''),
        verifiedAt: String(p.verifiedAt || ''),
        createdAt: String(p.createdAt || ''),
      };
    }),
    RIWAYAT_STATUS: statusRaw,
    RIWAYAT_NOTIFIKASI: notifRaw,
    RIWAYAT_AKTIVITAS: activityRaw,
    PENGATURAN: {
      namaSekolah: settingsMap.namaSekolah,
      namaLayananLaundry: settingsMap.namaLayananLaundry,
      alamatSekolah: settingsMap.alamatSekolah,
      nomorTeleponSekolah: settingsMap.nomorTeleponSekolah,
      tarifPerKg: Number(settingsMap.tarifPerKg) || 8000,
      jenisLayananDefault: settingsMap.jenisLayananDefault,
      footerNota: settingsMap.footerNota,
      updatedAt: latestUpdate,
    },
  };
}

function writeAllState_(ss, data) {
  if (Array.isArray(data.DATA_KELAS)) {
    writeSheetObjects_(ss, SHEET_NAMES.DATA_KELAS, SHEET_HEADERS.DATA_KELAS, data.DATA_KELAS);
  }
  if (Array.isArray(data.DATA_SISWA)) {
    writeSheetObjects_(ss, SHEET_NAMES.DATA_SISWA, SHEET_HEADERS.DATA_SISWA, data.DATA_SISWA);
  }
  if (Array.isArray(data.DATA_ADMIN)) {
    writeSheetObjects_(ss, SHEET_NAMES.DATA_ADMIN, SHEET_HEADERS.DATA_ADMIN, data.DATA_ADMIN);
  }
  if (Array.isArray(data.TRANSAKSI_LAUNDRY)) {
    writeSheetObjects_(ss, SHEET_NAMES.TRANSAKSI_LAUNDRY, SHEET_HEADERS.TRANSAKSI_LAUNDRY, data.TRANSAKSI_LAUNDRY);
  }
  if (Array.isArray(data.PEMBAYARAN)) {
    writeSheetObjects_(ss, SHEET_NAMES.PEMBAYARAN, SHEET_HEADERS.PEMBAYARAN, data.PEMBAYARAN);
  }
  if (Array.isArray(data.RIWAYAT_STATUS)) {
    writeSheetObjects_(ss, SHEET_NAMES.RIWAYAT_STATUS, SHEET_HEADERS.RIWAYAT_STATUS, data.RIWAYAT_STATUS);
  }
  if (Array.isArray(data.RIWAYAT_NOTIFIKASI)) {
    writeSheetObjects_(ss, SHEET_NAMES.RIWAYAT_NOTIFIKASI, SHEET_HEADERS.RIWAYAT_NOTIFIKASI, data.RIWAYAT_NOTIFIKASI);
  }
  if (Array.isArray(data.RIWAYAT_AKTIVITAS)) {
    writeSheetObjects_(ss, SHEET_NAMES.RIWAYAT_AKTIVITAS, SHEET_HEADERS.RIWAYAT_AKTIVITAS, data.RIWAYAT_AKTIVITAS);
  }
  if (data.PENGATURAN && typeof data.PENGATURAN === 'object') {
    const now = new Date().toISOString();
    const rows = [
      { key: 'namaSekolah', value: String(data.PENGATURAN.namaSekolah || ''), updatedAt: now },
      { key: 'namaLayananLaundry', value: String(data.PENGATURAN.namaLayananLaundry || ''), updatedAt: now },
      { key: 'alamatSekolah', value: String(data.PENGATURAN.alamatSekolah || ''), updatedAt: now },
      { key: 'nomorTeleponSekolah', value: String(data.PENGATURAN.nomorTeleponSekolah || ''), updatedAt: now },
      { key: 'tarifPerKg', value: String(data.PENGATURAN.tarifPerKg || 8000), updatedAt: now },
      { key: 'jenisLayananDefault', value: String(data.PENGATURAN.jenisLayananDefault || 'Cuci dan kering'), updatedAt: now },
      { key: 'footerNota', value: String(data.PENGATURAN.footerNota || ''), updatedAt: now },
    ];
    writeSheetObjects_(ss, SHEET_NAMES.PENGATURAN, SHEET_HEADERS.PENGATURAN, rows);
  }
}
