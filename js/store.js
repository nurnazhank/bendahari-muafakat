/**
 * Lapisan Data & Pengurusan State — Sistem Bendahari MUAFAKAT KPMBP
 * Menyokong Mod Simpanan Lokal (IndexedDB/localStorage) untuk ujian segera
 * dan Mod Langsung Google Apps Script (Sheets + Drive) untuk penggunaan percuma jangka panjang.
 */
(function (global) {
  const STORAGE_KEY = "muafakat_kpmbp_state_v4";
  const DB_NAME = "muafakat_kpmbp_files_v1";
  const STORE_NAME = "files";
  const DEFAULT_GAS_URL =
    "https://script.google.com/macros/s/AKfycbzpkDOZtpOFOVEGfiz0dZZsOl83FL2AyHeDqISOOxfJnT3V4NXqdwzhKC1pLVB-qbzd/exec";

  const STATUS = {
    PENDING_SECRETARY: "BELUM DISEMAK (SETIAUSAHA)",
    RETURNED: "TIDAK LULUS / SEMAKAN SEMULA",
    PENDING_TREASURER: "MENUNGGU SEMAKAN BENDAHARI",
    PENDING_APPROVER: "MENUNGGU KELULUSAN PELULUS",
    APPROVED_WAIT_CHEQUE: "LULUS - MENUNGGU CEK",
    CHEQUE_ISSUED: "CEK DIKELUARKAN - TUNGGU LAPORAN",
    PENDING_COMPLETION: "LAPORAN DIHANTAR - TUNGGU SETIAUSAHA",
    COMPLETED: "SELESAI",
  };

  const CATEGORIES = [
    "PROGRAM",
    "FASILITI & PERALATAN",
    "KEBAJIKAN & KEROHANIAN",
  ];

  // Hash kata laluan ringkas & serasi pada file:// dan https://
  function hashPassword(pw) {
    const str = `muafakat_kpmbp::${String(pw || "")}`;
    let h1 = 0xdeadbeef;
    let h2 = 0x41c6ce57;
    for (let i = 0; i < str.length; i++) {
      const ch = str.charCodeAt(i);
      h1 = Math.imul(h1 ^ ch, 2654435761);
      h2 = Math.imul(h2 ^ ch, 1597334677);
    }
    h1 = Math.imul(h1 ^ (h1 >>> 16), 2246822507) ^ Math.imul(h2 ^ (h2 >>> 13), 3266489909);
    h2 = Math.imul(h2 ^ (h2 >>> 16), 2246822507) ^ Math.imul(h1 ^ (h1 >>> 13), 3266489909);
    return (h2 >>> 0).toString(16).padStart(8, "0") + (h1 >>> 0).toString(16).padStart(8, "0");
  }

  const DEFAULT_USERS = [
    {
      id: "u-pemohon-1",
      username: "pemohon1",
      passwordHash: hashPassword("123456"),
      name: "Ahmad Faizal bin Abdullah",
      role: "pemohon",
      title: "Penyelaras MPP / Kelab Pelajar",
      phone: "0137788990",
      address: "Majlis Perwakilan Pelajar, KPM Bandar Penawar, Johor",
    },
    {
      id: "u-setiausaha-1",
      username: "setiausaha",
      passwordHash: hashPassword("123456"),
      name: "Muhammad Nazhan bin Roslan",
      role: "setiausaha",
      title: "Setiausaha MUAFAKAT KPMBP",
      phone: "0123344556",
      address: "Pejabat MUAFAKAT KPM Bandar Penawar, Johor",
    },
    {
      id: "u-bendahari-1",
      username: "bendahari",
      passwordHash: hashPassword("123456"),
      name: "Nurul Huda binti Ismail",
      role: "bendahari",
      title: "Bendahari MUAFAKAT KPMBP (Admin)",
      phone: "0198877665",
      address: "Pejabat Bendahari MUAFAKAT KPMBP, Johor",
    },
    {
      id: "u-pelulus-1",
      username: "pelulus",
      passwordHash: hashPassword("123456"),
      name: "Hj. Kamaruddin bin Mansor",
      role: "pelulus",
      title: "YDP MUAFAKAT / Pengarah KPMBP",
      phone: "0112233445",
      address: "Pejabat Pengarah, KPM Bandar Penawar, Johor",
    },
  ];

  function todayISO() {
    const d = new Date();
    const y = d.getFullYear();
    const m = String(d.getMonth() + 1).padStart(2, "0");
    const day = String(d.getDate()).padStart(2, "0");
    return `${y}-${m}-${day}`;
  }

  function formatDateMY(iso) {
    if (!iso) return "-";
    const parts = String(iso).split("-");
    if (parts.length !== 3) return iso;
    return `${parts[2]}/${parts[1]}/${parts[0]}`;
  }

  // IndexedDB wrapper for large PDF/image files
  function openFilesDb() {
    return new Promise((resolve, reject) => {
      if (!global.indexedDB) {
        reject(new Error("IndexedDB tidak disokong"));
        return;
      }
      const req = indexedDB.open(DB_NAME, 1);
      req.onupgradeneeded = () => {
        const db = req.result;
        if (!db.objectStoreNames.contains(STORE_NAME)) {
          db.createObjectStore(STORE_NAME);
        }
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error);
    });
  }

  async function saveFileBlob(fileId, payload) {
    try {
      const db = await openFilesDb();
      return await new Promise((resolve, reject) => {
        const tx = db.transaction(STORE_NAME, "readwrite");
        tx.objectStore(STORE_NAME).put(payload, fileId);
        tx.oncomplete = () => resolve(fileId);
        tx.onerror = () => reject(tx.error);
      });
    } catch (_) {
      // Fallback in memory if IDB blocked
      memoryFiles[fileId] = payload;
      return fileId;
    }
  }

  const memoryFiles = {};

  async function getFileBlob(fileId) {
    if (!fileId) return null;
    if (memoryFiles[fileId]) return memoryFiles[fileId];
    try {
      const db = await openFilesDb();
      return await new Promise((resolve, reject) => {
        const tx = db.transaction(STORE_NAME, "readonly");
        const req = tx.objectStore(STORE_NAME).get(fileId);
        req.onsuccess = () => resolve(req.result || null);
        req.onerror = () => reject(req.error);
      });
    } catch (_) {
      return null;
    }
  }

  function createSeedState() {
    return {
      settings: {
        gasUrl: DEFAULT_GAS_URL,
        openingBalance: 15000,
        fiscalYear: "2026",
        categories: [...CATEGORIES],
        appBaseUrl: "",
      },
      currentUserId: null,
      users: [...DEFAULT_USERS],
      applications: [
        {
          id: "APP-2026-001",
          createdDate: "2026-12-10",
          voucherDate: "2026-12-10",
          applicantId: "u-pemohon-1",
          applicantName: "Ahmad Faizal bin Abdullah",
          applicantAddress: "Majlis Perwakilan Pelajar, KPM Bandar Penawar, Johor",
          phone: "0137788990",
          category: "PROGRAM",
          description: "Program Kepimpinan & Jati Diri Pelajar KPMBP 2026",
          amount: 480,
          status: STATUS.CHEQUE_ISSUED,
          returnReason: "",
          chequeNo: "MBB-884210",
          chequeIssuedDate: "2026-12-14",
          files: {
            proposalId: "seed-prop-1",
            quoteId: "seed-quote-1",
            chequeScanId: "seed-cheque-1",
            programReportId: null,
            financeReportId: null,
          },
          approvals: {
            secretary: {
              name: "Muhammad Nazhan bin Roslan",
              date: "2026-12-11",
              sig: "",
              stamp: "DISEMAK & DISOKONG",
            },
            treasurer: {
              name: "Nurul Huda binti Ismail",
              date: "2026-12-12",
              sig: "",
              stamp: "DISEDIAKAN BENDAHARI",
            },
            approver: {
              name: "Hj. Kamaruddin bin Mansor",
              date: "2026-12-13",
              sig: "",
              stamp: "DILULUSKAN YDP MUAFAKAT",
              note: "Diluluskan mengikut peruntukan aktiviti pelajar.",
            },
            receiver: null,
          },
          history: [
            { at: "2026-12-10", actor: "Ahmad Faizal bin Abdullah", note: "Permohonan dihantar & Baucer Draf dijana." },
            { at: "2026-12-11", actor: "Muhammad Nazhan bin Roslan", note: "Lulus semakan Setiausaha." },
            { at: "2026-12-12", actor: "Nurul Huda binti Ismail", note: "Lulus semakan Bendahari." },
            { at: "2026-12-13", actor: "Hj. Kamaruddin bin Mansor", note: "Diluluskan Pelulus & cop muka akhir PDF." },
            { at: "2026-12-14", actor: "Nurul Huda binti Ismail", note: "Cek MBB-884210 dikeluarkan & baucer dijana." },
          ],
        },
        {
          id: "APP-2026-002",
          createdDate: "2026-12-18",
          voucherDate: "2026-12-18",
          applicantId: "u-pemohon-1",
          applicantName: "Siti Nuraisyah binti Rahim",
          applicantAddress: "Unit Kerohanian & Surau Al-Muttaqin, KPMBP",
          phone: "0175544332",
          category: "KEBAJIKAN & KEROHANIAN",
          description: "Sumbangan Ihya Maulidur Rasul & Bantuan Kebajikan Pelajar",
          amount: 300,
          status: STATUS.PENDING_TREASURER,
          returnReason: "",
          chequeNo: "",
          chequeIssuedDate: "",
          files: {
            proposalId: "seed-prop-2",
            quoteId: "seed-quote-2",
            chequeScanId: null,
            programReportId: null,
            financeReportId: null,
          },
          approvals: {
            secretary: {
              name: "Muhammad Nazhan bin Roslan",
              date: "2026-12-19",
              sig: "",
              stamp: "DISEMAK & DISOKONG",
            },
            treasurer: null,
            approver: null,
            receiver: null,
          },
          history: [
            { at: "2026-12-18", actor: "Siti Nuraisyah binti Rahim", note: "Permohonan dihantar & Baucer Draf dijana." },
            { at: "2026-12-19", actor: "Muhammad Nazhan bin Roslan", note: "Lulus semakan Setiausaha." },
          ],
        },
        {
          id: "APP-2026-003",
          createdDate: "2026-12-20",
          voucherDate: "2026-12-20",
          applicantId: "u-pemohon-1",
          applicantName: "Mohd Hafizuddin bin Zulkifli",
          applicantAddress: "Kelab Sukan & Rekreasi KPMBP, Johor",
          phone: "0149988776",
          category: "FASILITI & PERALATAN",
          description: "Pembelian Jaring & Peralatan Gelanggang Futsal Pelajar",
          amount: 650,
          status: STATUS.PENDING_SECRETARY,
          returnReason: "",
          chequeNo: "",
          chequeIssuedDate: "",
          files: {
            proposalId: "seed-prop-3",
            quoteId: "seed-quote-3",
            chequeScanId: null,
            programReportId: null,
            financeReportId: null,
          },
          approvals: {
            secretary: null,
            treasurer: null,
            approver: null,
            receiver: null,
          },
          history: [
            { at: "2026-12-20", actor: "Mohd Hafizuddin bin Zulkifli", note: "Permohonan dihantar & Baucer Draf dijana." },
          ],
        },
      ],
      cashflow: [
        {
          id: "CF-2026-001",
          applicationId: "",
          date: "2026-12-01",
          chequeNo: "",
          chequeIssuedDate: "",
          description: "Sumbangan Yuran MUAFAKAT Sesi 2/2026",
          beneficiaries: "Dana MUAFAKAT KPMBP",
          category: "TERIMAAN DANA",
          inflow: 5400,
          outflow: 0,
          confirmed: true,
        },
        {
          id: "CF-2026-002",
          applicationId: "APP-2026-001",
          date: "2026-12-14",
          chequeNo: "MBB-884210",
          chequeIssuedDate: "2026-12-14",
          description: "Program Kepimpinan & Jati Diri Pelajar KPMBP 2026",
          beneficiaries: "Ahmad Faizal bin Abdullah",
          category: "PROGRAM",
          inflow: 0,
          outflow: 480,
          confirmed: false, // Baris kuning menunggu pengesahan Bendahari dengan tekan Enter!
        },
      ],
    };
  }

  let state = null;

  function loadState() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (raw) {
        state = JSON.parse(raw);
      } else {
        state = createSeedState();
        persistState();
      }
    } catch (_) {
      state = createSeedState();
    }
    return state;
  }

  function persistState() {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    } catch (_) {
      // Ignore quota issue
    }
  }

  async function ensureSeedPdfs() {
    if (!global.PdfTools) return;
    const seeds = [
      {
        id: "seed-prop-1",
        name: "Kertas_Kerja_Kepimpinan_2026.pdf",
        title: "KERTAS KERJA: PROGRAM KEPIMPINAN & JATI DIRI 2026",
        lines: [
          "Pemohon: Ahmad Faizal bin Abdullah",
          "Kategori: PROGRAM",
          "Jumlah Dipohon: RM 480.00 (EMPAT RATUS LAPAN PULUH SAHAJA)",
          "Tarikh Cadangan: 28 Disember 2026",
        ],
      },
      {
        id: "seed-quote-1",
        name: "Sebut_Harga_Kepimpinan.pdf",
        title: "SEBUT HARGA PEMBEKAL RASMI",
        lines: [
          "Pembekal: Penawar Event & Catering Enterprise",
          "Butiran: Makan minum peserta & bahan bengkel",
          "Jumlah Sebut Harga: RM 480.00",
        ],
      },
      {
        id: "seed-prop-2",
        name: "Surat_Permohonan_Kebajikan_2026.pdf",
        title: "PERMOHONAN SUMBANGAN KEBAJIKAN & KEROHANIAN",
        lines: [
          "Pemohon: Siti Nuraisyah binti Rahim",
          "Kategori: KEBAJIKAN & KEROHANIAN",
          "Jumlah Dipohon: RM 300.00 (TIGA RATUS SAHAJA)",
        ],
      },
      {
        id: "seed-quote-2",
        name: "Sebut_Harga_Ihya_2026.pdf",
        title: "SEBUT HARGA KELENGKAPAN PROGRAM",
        lines: ["Jumlah: RM 300.00", "Tempoh sah sebut harga: 30 hari"],
      },
      {
        id: "seed-prop-3",
        name: "Kertas_Kerja_Fasiliti_Futsal.pdf",
        title: "PERMOHONAN FASILITI & PERALATAN SUKAN",
        lines: [
          "Pemohon: Mohd Hafizuddin bin Zulkifli",
          "Kategori: FASILITI & PERALATAN",
          "Jumlah Dipohon: RM 650.00 (ENAM RATUS LIMA PULUH SAHAJA)",
        ],
      },
      {
        id: "seed-quote-3",
        name: "Sebut_Harga_Peralatan_Sukan.pdf",
        title: "SEBUT HARGA PERALATAN SUKAN",
        lines: ["Item: Set Jaring Futsal & Bola Pertandingan", "Jumlah: RM 650.00"],
      },
    ];

    for (const s of seeds) {
      const existing = await getFileBlob(s.id);
      if (!existing) {
        const dataUrl = await global.PdfTools.createSamplePdfDataUrl(s.title, s.lines);
        if (dataUrl) {
          await saveFileBlob(s.id, {
            name: s.name,
            mime: "application/pdf",
            dataUrl,
          });
        }
      }
    }

    const existingCheque = await getFileBlob("seed-cheque-1");
    if (!existingCheque) {
      const chequePdf = await global.PdfTools.createSamplePdfDataUrl(
        "SALINAN SCAN CEK MUAFAKAT KPMBP",
        [
          "No. Cek: MBB-884210",
          "Tarikh Cek: 14/12/2026",
          "Bayar Kepada: AHMAD FAIZAL BIN ABDULLAH",
          "Jumlah: RM 480.00 (EMPAT RATUS LAPAN PULUH SAHAJA)",
        ]
      );
      if (chequePdf) {
        await saveFileBlob("seed-cheque-1", {
          name: "Scan_Cek_MBB884210.pdf",
          mime: "application/pdf",
          dataUrl: chequePdf,
        });
      }
    }
  }

  function getState() {
    if (!state) loadState();
    return state;
  }

  function getCurrentUser() {
    const s = getState();
    if (!s.currentUserId) return null;
    return s.users.find((u) => u.id === s.currentUserId) || null;
  }

  function setCurrentUser(userId) {
    const s = getState();
    if (userId === null) {
      s.currentUserId = null;
      persistState();
      return;
    }
    if (s.users.some((u) => u.id === userId)) {
      s.currentUserId = userId;
      persistState();
    }
  }

  function loginWithCredentials(username, password) {
    const s = getState();
    const cleanUser = String(username || "").trim().toLowerCase();
    const hashed = hashPassword(password);
    const found = s.users.find(
      (u) => String(u.username || "").toLowerCase() === cleanUser && u.passwordHash === hashed
    );
    if (!found) return null;
    s.currentUserId = found.id;
    persistState();
    return found;
  }

  function logout() {
    setCurrentUser(null);
  }

  async function registerApplicant({ name, phone, address, username, password }) {
    const s = getState();
    const cleanUser = String(username || "").trim().toLowerCase();
    if (!cleanUser || !/^[a-z0-9._-]{3,24}$/.test(cleanUser)) {
      throw new Error("Username mestilah 3-24 aksara (huruf kecil, nombor, titik atau _ sahaja).");
    }
    if (s.users.some((u) => String(u.username || "").toLowerCase() === cleanUser)) {
      throw new Error("Username ini telah didaftarkan. Sila pilih username lain.");
    }
    if (!password || password.length < 4) {
      throw new Error("Kata laluan mestilah sekurang-kurangnya 4 aksara.");
    }

    const newUser = {
      id: `u-pem-${Date.now()}`,
      username: cleanUser,
      passwordHash: hashPassword(password),
      name: String(name || "").trim(),
      role: "pemohon",
      title: "Pemohon Sumbangan",
      phone: String(phone || "").trim(),
      address: String(address || "KPM Bandar Penawar, Johor").trim(),
    };
    await syncToGas("registerApplicant", newUser);
    s.users.push(newUser);
    s.currentUserId = newUser.id;
    persistState();
    return newUser;
  }

  function computeCashflowRows() {
    const s = getState();
    const sorted = [...s.cashflow].sort((a, b) => {
      if (a.date !== b.date) return a.date.localeCompare(b.date);
      return a.id.localeCompare(b.id);
    });

    let running = Number(s.settings.openingBalance) || 0;
    const rows = sorted.map((row) => {
      const opening = running;
      const inflow = Number(row.inflow) || 0;
      const outflow = Number(row.outflow) || 0;
      const closing = opening + inflow - outflow;
      running = closing;
      return {
        ...row,
        openingBalance: opening,
        closingBalance: closing,
      };
    });

    let confirmedBalance = Number(s.settings.openingBalance) || 0;
    let pendingOutflow = 0;
    let pendingInflow = 0;
    rows.forEach((r) => {
      if (r.confirmed) {
        confirmedBalance += (Number(r.inflow) || 0) - (Number(r.outflow) || 0);
      } else {
        pendingOutflow += Number(r.outflow) || 0;
        pendingInflow += Number(r.inflow) || 0;
      }
    });

    return {
      rows,
      confirmedBalance,
      committedBalance: confirmedBalance + pendingInflow - pendingOutflow,
      pendingOutflow,
    };
  }

  /**
   * Hantar permintaan ke Google Apps Script Web App jika URL GAS telah dikonfigurasi.
   * Dalam Mod Demo Lokal, semua perubahan kekal dalam localStorage/IndexedDB.
   */
  async function syncToGas(action, payload) {
    const s = getState();
    const url = (s.settings.gasUrl || "").trim();
    if (!url) return { ok: true, mode: "local" };

    try {
      const res = await fetch(url, {
        method: "POST",
        redirect: "follow",
        headers: { "Content-Type": "text/plain;charset=utf-8" },
        body: JSON.stringify({ action, payload }),
      });
      return await res.json();
    } catch (err) {
      if (window.location.protocol === "file:") {
        throw new Error(
          "Gagal berhubung terus dari fail lokal (file://) kerana sekatan keselamatan pelayar. Sila buka melalui GitHub Pages (https://) atau pelayan lokal (http://localhost)."
        );
      }
      throw new Error(
        "Gagal menghubungi Google Apps Script. Pastikan pautan Web App betul dan tetapan Deploy 'Who has access' ialah 'Anyone'."
      );
    }
  }

  function normalizeDateStr(val) {
    if (!val) return "";
    const s = String(val).trim();
    if (/^\d{4}-\d{2}-\d{2}$/.test(s)) return s;
    if (s.includes("T")) {
      const d = new Date(s);
      if (!Number.isNaN(d.getTime())) {
        // Selaraskan kepada waktu Malaysia (UTC+8)
        const my = new Date(d.getTime() + 8 * 60 * 60 * 1000);
        const y = my.getUTCFullYear();
        const m = String(my.getUTCMonth() + 1).padStart(2, "0");
        const day = String(my.getUTCDate()).padStart(2, "0");
        return `${y}-${m}-${day}`;
      }
    }
    return s;
  }

  function normalizePhone(val) {
    if (val === null || val === undefined) return "";
    const digits = String(val).trim();
    if (/^1\d{7,9}$/.test(digits)) return `0${digits}`;
    return digits;
  }

  async function pullFromGas() {
    const s = getState();
    const url = (s.settings.gasUrl || "").trim();
    if (!url) return null;
    const res = await fetch(`${url}?action=bootstrap`, { redirect: "follow" });
    const data = await res.json();
    if (data && data.ok) {
      if (Array.isArray(data.applications)) {
        s.applications = data.applications.map((a) => ({
          ...a,
          createdDate: normalizeDateStr(a.createdDate),
          voucherDate: normalizeDateStr(a.voucherDate),
          chequeIssuedDate: normalizeDateStr(a.chequeIssuedDate),
          phone: normalizePhone(a.phone),
        }));
      }
      if (Array.isArray(data.cashflow)) {
        s.cashflow = data.cashflow.map((r) => ({
          ...r,
          date: normalizeDateStr(r.date),
          chequeIssuedDate: normalizeDateStr(r.chequeIssuedDate),
        }));
      }
      if (Array.isArray(data.users) && data.users.length) {
        s.users = data.users.map((u) => ({
          ...u,
          phone: normalizePhone(u.phone),
        }));
      }
      if (data.settings) {
        s.settings = {
          ...s.settings,
          ...data.settings,
          openingBalance: Number(
            data.settings.openingBalance !== undefined
              ? data.settings.openingBalance
              : s.settings.openingBalance
          ),
        };
      }
      persistState();
    }
    return data;
  }

  function resetDemoData() {
    state = createSeedState();
    persistState();
    return ensureSeedPdfs();
  }

  global.MuafakatStore = {
    STATUS,
    CATEGORIES,
    todayISO,
    formatDateMY,
    hashPassword,
    loadState,
    getState,
    persistState,
    getCurrentUser,
    setCurrentUser,
    loginWithCredentials,
    logout,
    registerApplicant,
    saveFileBlob,
    getFileBlob,
    ensureSeedPdfs,
    computeCashflowRows,
    syncToGas,
    pullFromGas,
    resetDemoData,
  };
})(window);
