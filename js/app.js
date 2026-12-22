/**
 * Logik Antaramuka & Aliran Kerja Utama
 * Sistem Bendahari MUAFAKAT Cawangan Kolej Profesional MARA Bandar Penawar
 */
(function () {
  const Store = window.MuafakatStore;
  const { STATUS } = Store;
  const { numberToMalayRinggit, formatRM } = window.MalayCurrency;
  const { renderVoucherHtml } = window.MuafakatVoucher;

  let activeTab = "";
  let authTab = "login";
  let cashFilterMonth = "ALL";
  let cashFilterCategory = "ALL";
  let cashEditRowId = null;

  // Penapis Dashboard
  let dashDateFrom = "";
  let dashDateTo = "";
  let dashCategoryFilter = "ALL";
  let dashStatusFilter = "ALL";

  // Penapis Rekod Dicop & Ditandatangani
  let reviewedStatusFilter = "ALL";
  let reviewedSearchQuery = "";

  function esc(str) {
    return String(str || "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");
  }

  function statusBadge(status) {
    switch (status) {
      case STATUS.PENDING_SECRETARY:
        return `<span class="badge badge-amber">${esc(status)}</span>`;
      case STATUS.PENDING_TREASURER:
        return `<span class="badge badge-blue">${esc(status)}</span>`;
      case STATUS.PENDING_APPROVER:
        return `<span class="badge badge-purple">${esc(status)}</span>`;
      case STATUS.APPROVED_WAIT_CHEQUE:
        return `<span class="badge badge-blue">${esc(status)}</span>`;
      case STATUS.CHEQUE_ISSUED:
        return `<span class="badge badge-amber">${esc(status)}</span>`;
      case STATUS.PENDING_COMPLETION:
        return `<span class="badge badge-purple">${esc(status)}</span>`;
      case STATUS.COMPLETED:
        return `<span class="badge badge-green">${esc(status)}</span>`;
      case STATUS.RETURNED:
        return `<span class="badge badge-red">${esc(status)}</span>`;
      default:
        return `<span class="badge badge-gray">${esc(status)}</span>`;
    }
  }

  function roleLabel(role) {
    const map = {
      pemohon: "Pemohon Sumbangan",
      setiausaha: "Setiausaha (Penyemak 1)",
      bendahari: "Bendahari (Admin & Penyemak 2)",
      pelulus: "Pelulus Sumbangan",
    };
    return map[role] || role;
  }

  function hasRoleSigned(app, role) {
    const ap = app.approvals || {};
    if (role === "setiausaha") return Boolean(ap.secretary);
    if (role === "bendahari") return Boolean(ap.treasurer);
    if (role === "pelulus") return Boolean(ap.approver);
    return false;
  }

  function getRoleApprovalInfo(app, role) {
    const ap = app.approvals || {};
    if (role === "setiausaha") return ap.secretary;
    if (role === "bendahari") return ap.treasurer;
    if (role === "pelulus") return ap.approver;
    return null;
  }

  function readFileAsDataUrl(file) {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve({ name: file.name, mime: file.type, dataUrl: reader.result });
      reader.onerror = () => reject(reader.error);
      reader.readAsDataURL(file);
    });
  }

  function formatWhatsAppPhone(raw) {
    const digits = String(raw || "").replace(/\D/g, "");
    if (!digits) return "";
    if (digits.startsWith("60")) return digits;
    if (digits.startsWith("0")) return `6${digits}`;
    return `60${digits}`;
  }

  function buildSecretaryWhatsAppUrl(app) {
    const user = Store.getCurrentUser();
    const state = Store.getState();
    const phone = formatWhatsAppPhone(app.phone);
    const linkTarget = state.settings.appBaseUrl
      ? `${state.settings.appBaseUrl.replace(/\/$/, "")}/#upload-${app.id}`
      : `${window.location.href.split("#")[0]}#upload-${app.id}`;

    const senderFirst = (user.name || "Setiausaha").split(" ")[0];
    const chequeRef = app.chequeNo
      ? `${app.chequeNo} (${Store.formatDateMY(app.chequeIssuedDate)})`
      : Store.formatDateMY(app.chequeIssuedDate);

    const msg =
      `Salam Tuan/Puan ${app.applicantName}. Saya ${senderFirst} dari Muafakat.\n\n` +
      `Hasil semakan anda tuan/puan ada mohon ${app.description}.\n` +
      `Cek telah dijana ${chequeRef}.\n` +
      `Jumlah ${formatRM(app.amount)}\n\n` +
      `Untuk proses pendokumentasian, tuan/puan diminta untuk melampirkan document di link berikut:\n` +
      `${linkTarget}\n\n` +
      `Setelah selesai, sila respon SELESAI. Terima kasih.`;

    return `https://wa.me/${phone}?text=${encodeURIComponent(msg)}`;
  }

  let successCountdownTimer = null;

  function clearSuccessCountdown() {
    if (successCountdownTimer) {
      clearInterval(successCountdownTimer);
      successCountdownTimer = null;
    }
  }

  async function runWithLoader(label, asyncFn) {
    const overlay = document.getElementById("loading-overlay");
    const labelEl = document.getElementById("loading-label");
    const timerEl = document.getElementById("loading-timer");
    let seconds = 0;
    labelEl.textContent = label || "Sedang memproses...";
    timerEl.textContent = "Sila tunggu... (0 saat)";
    overlay.classList.remove("hidden");
    const interval = setInterval(() => {
      seconds += 1;
      timerEl.textContent = `Sila tunggu... (${seconds} saat)`;
    }, 1000);
    try {
      return await asyncFn();
    } finally {
      clearInterval(interval);
      overlay.classList.add("hidden");
    }
  }

  function showSuccessCountdown({ title, message, detailsHtml, buttonLabel, seconds = 4, onDone }) {
    clearSuccessCountdown();
    let remaining = seconds;

    openModal(
      "Pengesahan Berjaya",
      `
        <div class="congrats-box">
          <div class="congrats-icon">✓</div>
          <h2 class="congrats-title">${esc(title)}</h2>
          <p style="margin:0;color:var(--text);font-size:0.95rem;">${esc(message)}</p>
          ${detailsHtml ? `<div class="congrats-details">${detailsHtml}</div>` : ""}
          <div id="success-countdown-text" class="countdown-pill">
            Meneruskan secara automatik dalam ${remaining} saat...
          </div>
        </div>
      `,
      `<button class="btn btn-success" id="btn-success-continue" type="button">${esc(buttonLabel || "Teruskan Sekarang")}</button>`
    );

    const finish = () => {
      clearSuccessCountdown();
      closeModal();
      if (typeof onDone === "function") onDone();
    };

    document.getElementById("btn-success-continue").addEventListener("click", finish);

    successCountdownTimer = setInterval(() => {
      remaining -= 1;
      const pill = document.getElementById("success-countdown-text");
      if (remaining <= 0) {
        finish();
      } else if (pill) {
        pill.textContent = `Meneruskan secara automatik dalam ${remaining} saat...`;
      }
    }, 1000);
  }

  function openModal(title, bodyHtml, footerHtml) {
    clearSuccessCountdown();
    document.getElementById("modal-title").textContent = title;
    document.getElementById("modal-body").innerHTML = bodyHtml;
    document.getElementById("modal-footer").innerHTML = footerHtml || "";
    document.getElementById("modal-root").classList.remove("hidden");
  }

  function closeModal() {
    clearSuccessCountdown();
    document.getElementById("modal-root").classList.add("hidden");
    document.getElementById("modal-body").innerHTML = "";
    document.getElementById("modal-footer").innerHTML = "";
  }

  function initSignaturePad(canvasId, clearBtnId) {
    const canvas = document.getElementById(canvasId);
    if (!canvas) return null;
    const ctx = canvas.getContext("2d");
    ctx.strokeStyle = "#0f2d59";
    ctx.lineWidth = 2.2;
    ctx.lineCap = "round";
    ctx.lineJoin = "round";

    let drawing = false;
    let hasInk = false;

    function pos(e) {
      const rect = canvas.getBoundingClientRect();
      const touch = e.touches && e.touches[0];
      const cx = touch ? touch.clientX : e.clientX;
      const cy = touch ? touch.clientY : e.clientY;
      return { x: cx - rect.left, y: cy - rect.top };
    }

    function start(e) {
      drawing = true;
      hasInk = true;
      const p = pos(e);
      ctx.beginPath();
      ctx.moveTo(p.x, p.y);
      e.preventDefault();
    }

    function move(e) {
      if (!drawing) return;
      const p = pos(e);
      ctx.lineTo(p.x, p.y);
      ctx.stroke();
      e.preventDefault();
    }

    function end() {
      drawing = false;
    }

    canvas.addEventListener("mousedown", start);
    canvas.addEventListener("mousemove", move);
    window.addEventListener("mouseup", end);
    canvas.addEventListener("touchstart", start, { passive: false });
    canvas.addEventListener("touchmove", move, { passive: false });
    canvas.addEventListener("touchend", end);

    const clearBtn = document.getElementById(clearBtnId);
    if (clearBtn) {
      clearBtn.addEventListener("click", () => {
        ctx.clearRect(0, 0, canvas.width, canvas.height);
        hasInk = false;
      });
    }

    return {
      isEmpty: () => !hasInk,
      toDataUrl: () => (hasInk ? canvas.toDataURL("image/png") : ""),
    };
  }

  function printHtml(html) {
    const printArea = document.getElementById("print-area");
    printArea.innerHTML = html;
    window.print();
  }

  function getTabsForRole(role) {
    const apps = Store.getState().applications;
    if (role === "pemohon") {
      const returnedCount = apps.filter((a) => a.status === STATUS.RETURNED).length;
      return [
        { id: "pemohon-list", label: "Permohonan Saya & Baucer", badge: returnedCount || null },
        { id: "pemohon-new", label: "+ Mohon Sumbangan Baharu" },
      ];
    }
    if (role === "setiausaha") {
      const pending = apps.filter(
        (a) => a.status === STATUS.PENDING_SECRETARY || a.status === STATUS.PENDING_COMPLETION
      ).length;
      return [
        { id: "dashboard", label: "Dashboard" },
        { id: "setiausaha-work", label: "Semakan & Pemantauan WhatsApp", badge: pending || null },
        { id: "reviewed-history", label: "Rekod Dicop & Ditandatangani" },
        { id: "cashflow", label: "Aliran Kewangan (View Sahaja)" },
        { id: "reports", label: "Laporan Bulanan & Tahunan" },
      ];
    }
    if (role === "bendahari") {
      const pending = apps.filter(
        (a) => a.status === STATUS.PENDING_TREASURER || a.status === STATUS.APPROVED_WAIT_CHEQUE
      ).length;
      return [
        { id: "dashboard", label: "Dashboard" },
        { id: "bendahari-work", label: "Semakan & Pengeluaran Cek", badge: pending || null },
        { id: "reviewed-history", label: "Rekod Dicop & Ditandatangani" },
        { id: "cashflow", label: "Aliran Kewangan (Cash In/Out)" },
        { id: "reports", label: "Laporan Bulanan & Tahunan" },
        { id: "admin", label: "Tetapan Admin (Bendahari)" },
      ];
    }
    const pendingApr = apps.filter((a) => a.status === STATUS.PENDING_APPROVER).length;
    return [
      { id: "dashboard", label: "Dashboard" },
      { id: "pelulus-work", label: "Kelulusan & Cop Muka Akhir PDF", badge: pendingApr || null },
      { id: "reviewed-history", label: "Rekod Dicop & Ditandatangani" },
      { id: "cashflow", label: "Aliran Kewangan (View Sahaja)" },
      { id: "reports", label: "Laporan Bulanan & Tahunan" },
    ];
  }

  function renderHeaderAndNav() {
    const state = Store.getState();
    const user = Store.getCurrentUser();
    const authBar = document.getElementById("auth-user-bar");
    const badgeEl = document.getElementById("active-user-badge");
    const nav = document.getElementById("nav-bar");

    const modePill = document.getElementById("connection-mode-pill");
    if (state.settings.gasUrl && state.settings.gasUrl.trim()) {
      modePill.textContent = "Mod Langsung: Google Sheets & Drive";
    } else {
      modePill.textContent = "Mod Simpanan Lokal (Demo)";
    }

    if (!user) {
      authBar.classList.add("hidden");
      nav.classList.add("hidden");
      nav.innerHTML = "";
      return;
    }

    authBar.classList.remove("hidden");
    nav.classList.remove("hidden");
    badgeEl.textContent = `${user.name} (${roleLabel(user.role)})`;

    const tabs = getTabsForRole(user.role);
    if (!tabs.some((t) => t.id === activeTab)) {
      activeTab = tabs[0].id;
    }

    nav.innerHTML = tabs
      .map(
        (t) => `
          <button class="nav-tab ${t.id === activeTab ? "active" : ""}" data-tab="${esc(t.id)}" type="button">
            ${esc(t.label)}
            ${t.badge ? `<span class="nav-badge">${t.badge}</span>` : ""}
          </button>
        `
      )
      .join("");

    nav.querySelectorAll(".nav-tab").forEach((btn) => {
      btn.addEventListener("click", () => {
        activeTab = btn.dataset.tab;
        renderAll();
      });
    });
  }

  function renderAuthScreen(root) {
    const state = Store.getState();
    const isDemo = !(state.settings.gasUrl && state.settings.gasUrl.trim());

    root.innerHTML = `
      <div class="auth-shell">
        <div class="card">
          <div class="card-header" style="justify-content:center;text-align:center;margin-bottom:10px;">
            <div>
              <h2 class="card-title">Portal Sistem Bendahari MUAFAKAT KPMBP</h2>
              <p class="card-subtitle">Sila log masuk dengan Username &amp; Kata Laluan, atau daftar akaun Pemohon baharu.</p>
            </div>
          </div>

          <div class="auth-tabs">
            <button class="auth-tab-btn ${authTab === "login" ? "active" : ""}" id="tab-auth-login" type="button">Log Masuk</button>
            <button class="auth-tab-btn ${authTab === "register" ? "active" : ""}" id="tab-auth-register" type="button">Daftar Pemohon Baharu</button>
          </div>

          <div id="auth-error" class="alert alert-danger hidden"></div>

          ${
            authTab === "login"
              ? `<form id="login-form" class="form-grid" style="grid-template-columns:1fr;">
                   <div class="form-group">
                     <label>Username</label>
                     <input type="text" id="login-username" required autocomplete="username" placeholder="Masukkan username anda">
                   </div>
                   <div class="form-group">
                     <label>Kata Laluan</label>
                     <input type="password" id="login-password" required autocomplete="current-password" placeholder="Masukkan kata laluan">
                   </div>
                   <button class="btn btn-primary" type="submit" style="width:100%;padding:10px;">Log Masuk Sistem</button>
                 </form>`
              : `<form id="register-form" class="form-grid" style="grid-template-columns:1fr;">
                   <div class="form-group">
                     <label>Nama Penuh (Seperti Dalam IC — Untuk Rekod &amp; Cek)</label>
                     <input type="text" id="reg-name" required placeholder="Contoh: Siti Nuraisyah binti Rahim">
                   </div>
                   <div class="form-group">
                     <label>No. Telefon WhatsApp (Aktif)</label>
                     <input type="tel" id="reg-phone" required placeholder="Contoh: 0137788990">
                   </div>
                   <div class="form-group">
                     <label>Alamat / Kelab / Unit (Untuk Ruang Baucer)</label>
                     <input type="text" id="reg-address" required value="KPM Bandar Penawar, Johor">
                   </div>
                   <div class="form-group">
                     <label>Username Pilihan (Huruf kecil, tanpa ruang)</label>
                     <input type="text" id="reg-username" required placeholder="Contoh: aisyah.rahim">
                   </div>
                   <div class="form-group">
                     <label>Kata Laluan</label>
                     <input type="password" id="reg-password" required minlength="4" placeholder="Minimum 4 aksara">
                   </div>
                   <div class="form-group">
                     <label>Sahkan Kata Laluan</label>
                     <input type="password" id="reg-password2" required minlength="4" placeholder="Taip semula kata laluan">
                   </div>
                   <button class="btn btn-success" type="submit" style="width:100%;padding:10px;">Daftar Akaun Pemohon &amp; Masuk</button>
                 </form>`
          }

          ${
            isDemo && authTab === "login"
              ? `<div class="demo-cred-box">
                   <strong>Akaun Ujian Demo Lokal</strong> (klik untuk isi automatik — kata laluan: <code>123456</code>):
                   <div class="demo-cred-grid">
                     <button type="button" class="demo-cred-btn" data-u="pemohon1"><strong>Pemohon:</strong> <code>pemohon1</code></button>
                     <button type="button" class="demo-cred-btn" data-u="setiausaha"><strong>Setiausaha:</strong> <code>setiausaha</code></button>
                     <button type="button" class="demo-cred-btn" data-u="bendahari"><strong>Bendahari (Admin):</strong> <code>bendahari</code></button>
                     <button type="button" class="demo-cred-btn" data-u="pelulus"><strong>Pelulus:</strong> <code>pelulus</code></button>
                   </div>
                 </div>`
              : ""
          }
        </div>
      </div>
    `;

    document.getElementById("tab-auth-login").addEventListener("click", () => {
      authTab = "login";
      renderAll();
    });
    document.getElementById("tab-auth-register").addEventListener("click", () => {
      authTab = "register";
      renderAll();
    });

    const errBox = document.getElementById("auth-error");
    function showErr(msg) {
      errBox.textContent = msg;
      errBox.classList.remove("hidden");
    }

    if (authTab === "login") {
      root.querySelectorAll(".demo-cred-btn").forEach((btn) => {
        btn.addEventListener("click", () => {
          document.getElementById("login-username").value = btn.dataset.u;
          document.getElementById("login-password").value = "123456";
        });
      });

      document.getElementById("login-form").addEventListener("submit", async (e) => {
        e.preventDefault();
        const u = document.getElementById("login-username").value;
        const p = document.getElementById("login-password").value;
        await runWithLoader("Sedang menyemak akaun anda...", async () => {
          try {
            await Store.pullFromGas();
          } catch (_) {}
        });
        const ok = Store.loginWithCredentials(u, p);
        if (!ok) {
          showErr("Username atau kata laluan tidak sah.");
          return;
        }
        activeTab = "";
        renderAll();
      });
    } else {
      document.getElementById("register-form").addEventListener("submit", async (e) => {
        e.preventDefault();
        const p1 = document.getElementById("reg-password").value;
        const p2 = document.getElementById("reg-password2").value;
        if (p1 !== p2) {
          showErr("Pengesahan kata laluan tidak sepadan.");
          return;
        }
        try {
          const newUser = await runWithLoader(
            "Sedang mendaftarkan akaun ke Google Sheets...",
            async () =>
              Store.registerApplicant({
                name: document.getElementById("reg-name").value,
                phone: document.getElementById("reg-phone").value,
                address: document.getElementById("reg-address").value,
                username: document.getElementById("reg-username").value,
                password: p1,
              })
          );
          activeTab = "";
          showSuccessCountdown({
            title: "TAHNIAH! Akaun anda telah berjaya didaftarkan.",
            message: "Rekod nama dan nombor WhatsApp anda telah disimpan dalam sistem.",
            detailsHtml: `
              <div><strong>Nama Penuh:</strong> ${esc(newUser.name)}</div>
              <div><strong>Username:</strong> <code>${esc(newUser.username)}</code></div>
              <div><strong>No. WhatsApp:</strong> ${esc(newUser.phone)}</div>
            `,
            buttonLabel: "Masuk ke Sistem Sekarang",
            seconds: 4,
            onDone: () => renderAll(),
          });
        } catch (err) {
          showErr(err.message);
        }
      });
    }
  }

  function renderAll() {
    renderHeaderAndNav();
    const root = document.getElementById("app-content");
    if (!Store.getCurrentUser()) {
      renderAuthScreen(root);
      return;
    }
    switch (activeTab) {
      case "pemohon-list":
        renderPemohonList(root);
        break;
      case "pemohon-new":
        renderPemohonForm(root);
        break;
      case "dashboard":
        renderDashboard(root);
        break;
      case "setiausaha-work":
        renderSetiausahaWorkspace(root);
        break;
      case "bendahari-work":
        renderBendahariWorkspace(root);
        break;
      case "pelulus-work":
        renderPelulusWorkspace(root);
        break;
      case "reviewed-history":
        renderReviewedHistory(root);
        break;
      case "cashflow":
        renderCashflow(root);
        break;
      case "reports":
        renderReports(root);
        break;
      case "admin":
        renderAdminSettings(root);
        break;
      default:
        renderDashboard(root);
    }
  }

  // ==================== DASHBOARD ====================
  function renderDashboard(root) {
    const state = Store.getState();
    const cf = Store.computeCashflowRows();
    const apps = state.applications;

    const approvedApps = apps.filter((a) =>
      [
        STATUS.APPROVED_WAIT_CHEQUE,
        STATUS.CHEQUE_ISSUED,
        STATUS.PENDING_COMPLETION,
        STATUS.COMPLETED,
      ].includes(a.status)
    );
    const totalApproved = approvedApps.reduce((s, a) => s + Number(a.amount || 0), 0);
    const totalCompleted = apps.filter((a) => a.status === STATUS.COMPLETED).length;
    const waitReport = apps.filter((a) => a.status === STATUS.CHEQUE_ISSUED).length;

    const catTotals = state.settings.categories.map((cat) => {
      const sum = approvedApps
        .filter((a) => a.category === cat)
        .reduce((s, a) => s + Number(a.amount || 0), 0);
      const count = apps.filter((a) => a.category === cat).length;
      return { cat, sum, count };
    });
    const maxCat = Math.max(1, ...catTotals.map((c) => c.sum));

    const filteredApps = apps.filter((a) => {
      const created = String(a.createdDate || "");
      const matchFrom = !dashDateFrom || (created && created >= dashDateFrom);
      const matchTo = !dashDateTo || (created && created <= dashDateTo);
      const matchCat = dashCategoryFilter === "ALL" || a.category === dashCategoryFilter;
      const matchStatus = dashStatusFilter === "ALL" || a.status === dashStatusFilter;
      return matchFrom && matchTo && matchCat && matchStatus;
    });

    root.innerHTML = `
      <div class="kpi-grid">
        <div class="kpi-card">
          <div class="kpi-label">Baki Sebenar Bank (Disahkan)</div>
          <div class="kpi-value" style="color:var(--green);">${formatRM(cf.confirmedBalance)}</div>
          <div class="kpi-note">Mengikut baris Aliran Kewangan yang disahkan</div>
        </div>
        <div class="kpi-card">
          <div class="kpi-label">Baki Komited (Selepas Cek Pending)</div>
          <div class="kpi-value">${formatRM(cf.committedBalance)}</div>
          <div class="kpi-note">Cek belum disahkan bank: ${formatRM(cf.pendingOutflow)}</div>
        </div>
        <div class="kpi-card">
          <div class="kpi-label">Jumlah Sumbangan Diluluskan</div>
          <div class="kpi-value">${formatRM(totalApproved)}</div>
          <div class="kpi-note">${approvedApps.length} permohonan lulus | ${totalCompleted} selesai</div>
        </div>
        <div class="kpi-card">
          <div class="kpi-label">Belum Hantar Laporan Akhir</div>
          <div class="kpi-value" style="color:var(--amber);">${waitReport}</div>
          <div class="kpi-note">Cek sudah dijana, tunggu laporan &amp; resit</div>
        </div>
      </div>

      <div class="grid-2">
        <div class="card">
          <div class="card-header">
            <div>
              <h2 class="card-title">Pecahan Mengikut Jenis Sumbangan</h2>
              <p class="card-subtitle">Jumlah sumbangan diluluskan bagi 3 kategori rasmi MUAFAKAT</p>
            </div>
          </div>
          ${catTotals
            .map(
              (c) => `
              <div class="bar-row">
                <div class="bar-meta">
                  <span>${esc(c.cat)} (${c.count} permohonan)</span>
                  <span>${formatRM(c.sum)}</span>
                </div>
                <div class="bar-track">
                  <div class="bar-fill" style="width:${Math.round((c.sum / maxCat) * 100)}%"></div>
                </div>
              </div>
            `
            )
            .join("")}
        </div>

        <div class="card">
          <div class="card-header">
            <div>
              <h2 class="card-title">Ringkasan Aliran Status Semasa</h2>
              <p class="card-subtitle">Jumlah permohonan mengikut peringkat kelulusan</p>
            </div>
          </div>
          <table>
            <tbody>
              ${Object.values(STATUS)
                .map((st) => {
                  const cnt = apps.filter((a) => a.status === st).length;
                  return `
                    <tr>
                      <td>${statusBadge(st)}</td>
                      <td class="text-right"><strong>${cnt}</strong></td>
                    </tr>
                  `;
                })
                .join("")}
            </tbody>
          </table>
        </div>
      </div>

      <div class="card">
        <div class="card-header">
          <div>
            <h2 class="card-title">Senarai Penuh Permohonan &amp; Status</h2>
            <p class="card-subtitle">Tapis mengikut julat tarikh permohonan, jenis sumbangan, atau status semasa.</p>
          </div>
          <div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap;">
            <span class="badge badge-blue">${filteredApps.length} / ${apps.length} Rekod</span>
            <button class="btn btn-outline btn-sm" id="btn-dash-reset" type="button">Reset Penapis</button>
          </div>
        </div>

        <div class="form-grid" style="margin-bottom:14px;">
          <div class="form-group">
            <label>Dari Tarikh</label>
            <input type="date" id="dash-date-from" value="${esc(dashDateFrom)}">
          </div>
          <div class="form-group">
            <label>Hingga Tarikh</label>
            <input type="date" id="dash-date-to" value="${esc(dashDateTo)}">
          </div>
          <div class="form-group">
            <label>Jenis Sumbangan</label>
            <select id="dash-cat">
              <option value="ALL">Semua Jenis Sumbangan</option>
              ${state.settings.categories
                .map(
                  (c) =>
                    `<option value="${esc(c)}" ${dashCategoryFilter === c ? "selected" : ""}>${esc(c)}</option>`
                )
                .join("")}
            </select>
          </div>
          <div class="form-group">
            <label>Status Semasa</label>
            <select id="dash-status">
              <option value="ALL">Semua Status</option>
              ${Object.values(STATUS)
                .map(
                  (st) =>
                    `<option value="${esc(st)}" ${dashStatusFilter === st ? "selected" : ""}>${esc(st)}</option>`
                )
                .join("")}
            </select>
          </div>
        </div>

        <div class="table-wrap">
          <table>
            <thead>
              <tr>
                <th>Rujukan &amp; Tarikh</th>
                <th>Pemohon</th>
                <th>Program / Keterangan</th>
                <th>Jenis Sumbangan</th>
                <th class="text-right">Jumlah</th>
                <th>No. Cek</th>
                <th>Status Semasa</th>
                <th>Paparan</th>
              </tr>
            </thead>
            <tbody>
              ${
                filteredApps.length
                  ? filteredApps
                      .map(
                        (a) => `
                          <tr>
                            <td>
                              <strong>${esc(a.id)}</strong><br>
                              <small style="color:var(--text-muted);">${esc(Store.formatDateMY(a.createdDate))}</small>
                            </td>
                            <td>${esc(a.applicantName)}</td>
                            <td>${esc(a.description)}</td>
                            <td><span class="badge badge-gray">${esc(a.category)}</span></td>
                            <td class="text-right"><strong>${formatRM(a.amount)}</strong></td>
                            <td>${esc(a.chequeNo || "-")}</td>
                            <td>${statusBadge(a.status)}</td>
                            <td style="white-space:nowrap;">
                              <button class="btn btn-outline btn-sm btn-view-docs" data-id="${esc(a.id)}" type="button">Dokumen</button>
                              <button class="btn btn-navy btn-sm btn-view-voucher" data-id="${esc(a.id)}" type="button">Baucer</button>
                            </td>
                          </tr>
                        `
                      )
                      .join("")
                  : `<tr><td colspan="8" style="text-align:center;color:var(--text-muted);">Tiada permohonan yang sepadan dengan penapis dipilih.</td></tr>`
              }
            </tbody>
          </table>
        </div>
      </div>
    `;

    document.getElementById("dash-date-from").addEventListener("change", (e) => {
      dashDateFrom = e.target.value;
      renderDashboard(root);
    });
    document.getElementById("dash-date-to").addEventListener("change", (e) => {
      dashDateTo = e.target.value;
      renderDashboard(root);
    });
    document.getElementById("dash-cat").addEventListener("change", (e) => {
      dashCategoryFilter = e.target.value;
      renderDashboard(root);
    });
    document.getElementById("dash-status").addEventListener("change", (e) => {
      dashStatusFilter = e.target.value;
      renderDashboard(root);
    });
    document.getElementById("btn-dash-reset").addEventListener("click", () => {
      dashDateFrom = "";
      dashDateTo = "";
      dashCategoryFilter = "ALL";
      dashStatusFilter = "ALL";
      renderDashboard(root);
    });

    attachCommonAppActions(root);
  }

  // ==================== REKOD DICOP & DITANDATANGANI ====================
  function renderReviewedHistory(root) {
    const user = Store.getCurrentUser();
    const role = user.role;
    const allApps = Store.getState().applications;

    const mySignedApps = allApps.filter((a) => hasRoleSigned(a, role));
    const statusOptions = Array.from(new Set(mySignedApps.map((a) => a.status)));

    const filtered = mySignedApps.filter((a) => {
      const matchStatus = reviewedStatusFilter === "ALL" || a.status === reviewedStatusFilter;
      const q = reviewedSearchQuery.trim().toLowerCase();
      const matchQuery =
        !q ||
        String(a.id).toLowerCase().includes(q) ||
        String(a.applicantName).toLowerCase().includes(q) ||
        String(a.description).toLowerCase().includes(q) ||
        String(a.chequeNo || "").toLowerCase().includes(q);
      return matchStatus && matchQuery;
    });

    root.innerHTML = `
      <div class="card">
        <div class="card-header">
          <div>
            <h2 class="card-title">Senarai Permohonan Yang Telah Dicop &amp; Ditandatangani</h2>
            <p class="card-subtitle">Paparan arkib aktif untuk <strong>${esc(roleLabel(role))}</strong> — tapis mengikut status semasa, semak dokumen, atau lihat baucer.</p>
          </div>
          <span class="badge badge-blue">${filtered.length} / ${mySignedApps.length} Rekod</span>
        </div>

        <div class="form-grid" style="margin-bottom:14px;">
          <div class="form-group">
            <label>Tapis Status Semasa</label>
            <select id="rev-hist-status">
              <option value="ALL">Semua Status Semasa</option>
              ${statusOptions
                .map(
                  (st) =>
                    `<option value="${esc(st)}" ${reviewedStatusFilter === st ? "selected" : ""}>${esc(st)}</option>`
                )
                .join("")}
            </select>
          </div>
          <div class="form-group">
            <label>Cari (No. Rujukan / Pemohon / Program / No. Cek)</label>
            <input type="text" id="rev-hist-search" placeholder="Contoh: APP-2026-001 atau MBB-884210" value="${esc(reviewedSearchQuery)}">
          </div>
        </div>

        <div class="table-wrap">
          <table>
            <thead>
              <tr>
                <th>Rujukan &amp; Tarikh Cop</th>
                <th>Pemohon &amp; Program</th>
                <th>Jenis</th>
                <th class="text-right">Jumlah</th>
                <th>No. Cek</th>
                <th>Status Semasa</th>
                <th>Semakan &amp; Dokumen</th>
              </tr>
            </thead>
            <tbody>
              ${
                filtered.length
                  ? filtered
                      .map((a) => {
                        const info = getRoleApprovalInfo(a, role);
                        return `
                          <tr>
                            <td>
                              <strong>${esc(a.id)}</strong><br>
                              <small style="color:var(--text-muted);">Dicop: ${esc(info && info.date ? Store.formatDateMY(info.date) : "-")}</small>
                            </td>
                            <td>
                              <strong>${esc(a.applicantName)}</strong><br>
                              <small>${esc(a.description)}</small>
                            </td>
                            <td><span class="badge badge-gray">${esc(a.category)}</span></td>
                            <td class="text-right"><strong>${formatRM(a.amount)}</strong></td>
                            <td>${esc(a.chequeNo || "-")}</td>
                            <td>${statusBadge(a.status)}</td>
                            <td style="white-space:nowrap;">
                              <button class="btn btn-outline btn-sm btn-view-docs" data-id="${esc(a.id)}" type="button">Dokumen</button>
                              <button class="btn btn-navy btn-sm btn-view-voucher" data-id="${esc(a.id)}" type="button">Lihat Baucer</button>
                            </td>
                          </tr>
                        `;
                      })
                      .join("")
                  : `<tr><td colspan="7" style="text-align:center;color:var(--text-muted);">Tiada rekod yang telah anda cop/tandatangani sepadan dengan tapisan ini.</td></tr>`
              }
            </tbody>
          </table>
        </div>
      </div>
    `;

    document.getElementById("rev-hist-status").addEventListener("change", (e) => {
      reviewedStatusFilter = e.target.value;
      renderAll();
    });
    document.getElementById("rev-hist-search").addEventListener("input", (e) => {
      reviewedSearchQuery = e.target.value;
      renderAll();
    });

    attachCommonAppActions(root);
  }

  // ==================== PEMOHON ====================
  function renderPemohonList(root) {
    const user = Store.getCurrentUser();
    const apps = Store.getState().applications.filter((a) => a.applicantId === user.id);

    root.innerHTML = `
      <div class="card">
        <div class="card-header">
          <div>
            <h2 class="card-title">Senarai Permohonan Sumbangan &amp; Baucer</h2>
            <p class="card-subtitle">Setiap permohonan menjana Baucer Draf automatik untuk disemak Setiausaha, Bendahari &amp; Pelulus.</p>
          </div>
          <button class="btn btn-primary" id="btn-go-new" type="button">+ Mohon Sumbangan Baharu</button>
        </div>
        <div class="table-wrap">
          <table>
            <thead>
              <tr>
                <th>Rujukan &amp; Tarikh</th>
                <th>Program / Keterangan</th>
                <th>Jenis</th>
                <th class="text-right">Jumlah</th>
                <th>Status Semasa</th>
                <th>Baucer</th>
                <th>Tindakan Pemohon</th>
              </tr>
            </thead>
            <tbody>
              ${apps
                .map((a) => {
                  const needFix = a.status === STATUS.RETURNED;
                  const canReceiveAndReport = a.status === STATUS.CHEQUE_ISSUED;
                  return `
                    <tr>
                      <td>
                        <strong>${esc(a.id)}</strong><br>
                        <small style="color:var(--text-muted)">${esc(Store.formatDateMY(a.createdDate))}</small>
                      </td>
                      <td>
                        <strong>${esc(a.description)}</strong>
                        ${
                          needFix && a.returnReason
                            ? `<div class="alert alert-danger" style="margin:6px 0 0;padding:6px 8px;font-size:0.77rem;">
                                 <strong>Sebab Dipulangkan:</strong> ${esc(a.returnReason)}
                               </div>`
                            : ""
                        }
                      </td>
                      <td><span class="badge badge-gray">${esc(a.category)}</span></td>
                      <td class="text-right"><strong>${formatRM(a.amount)}</strong></td>
                      <td>${statusBadge(a.status)}</td>
                      <td>
                        <button class="btn btn-outline btn-sm btn-view-voucher" data-id="${esc(a.id)}" type="button">Baucer</button>
                        <button class="btn btn-outline btn-sm btn-view-docs" data-id="${esc(a.id)}" type="button">Dokumen</button>
                      </td>
                      <td>
                        ${
                          needFix
                            ? `<button class="btn btn-danger btn-sm btn-resubmit" data-id="${esc(a.id)}" type="button">Baiki &amp; Hantar Semula</button>`
                            : ""
                        }
                        ${
                          canReceiveAndReport
                            ? `<button class="btn btn-success btn-sm btn-receive-report" data-id="${esc(a.id)}" type="button">Terima Cek &amp; Hantar Laporan</button>`
                            : ""
                        }
                        ${
                          !needFix && !canReceiveAndReport
                            ? `<small style="color:var(--text-muted)">Sedang diproses</small>`
                            : ""
                        }
                      </td>
                    </tr>
                  `;
                })
                .join("")}
            </tbody>
          </table>
        </div>
      </div>
    `;

    document.getElementById("btn-go-new").addEventListener("click", () => {
      activeTab = "pemohon-new";
      renderAll();
    });
    attachCommonAppActions(root);
  }

  function renderPemohonForm(root, editApp = null) {
    const state = Store.getState();
    const user = Store.getCurrentUser();
    const isEdit = Boolean(editApp);

    root.innerHTML = `
      <div class="card">
        <div class="card-header">
          <div>
            <h2 class="card-title">${isEdit ? `Semakan Semula Permohonan (${esc(editApp.id)})` : "Borang Permohonan Sumbangan MUAFAKAT KPMBP"}</h2>
            <p class="card-subtitle">Lampirkan PDF Surat Permohonan / Kertas Kerja Program dan PDF Sebut Harga. Baucer Draf akan dijana automatik.</p>
          </div>
          <button class="btn btn-outline btn-sm" id="btn-back-list" type="button">← Kembali</button>
        </div>

        ${
          isEdit && editApp.returnReason
            ? `<div class="alert alert-danger"><strong>Catatan Semakan Semula:</strong> ${esc(editApp.returnReason)}</div>`
            : ""
        }

        <form id="pemohon-form" class="form-grid">
          <div class="form-group">
            <label>Nama Penuh Pemohon (Untuk Cek &amp; Baucer)</label>
            <input type="text" id="f-name" required value="${esc(editApp ? editApp.applicantName : user.name)}">
          </div>
          <div class="form-group">
            <label>No. Telefon WhatsApp</label>
            <input type="tel" id="f-phone" required placeholder="0137788990" value="${esc(editApp ? editApp.phone : user.phone)}">
          </div>
          <div class="form-group full">
            <label>Alamat / Unit / Kelab (Untuk Ruang "Bayaran Kepada" Baucer)</label>
            <input type="text" id="f-address" required value="${esc(editApp ? editApp.applicantAddress : user.address)}">
          </div>
          <div class="form-group">
            <label>Jenis Sumbangan</label>
            <select id="f-category" required>
              ${state.settings.categories
                .map(
                  (c) =>
                    `<option value="${esc(c)}" ${editApp && editApp.category === c ? "selected" : ""}>${esc(c)}</option>`
                )
                .join("")}
            </select>
          </div>
          <div class="form-group">
            <label>Jumlah Permohonan (RM)</label>
            <input type="number" id="f-amount" step="0.01" min="1" required value="${esc(editApp ? editApp.amount : "")}">
            <small id="f-amount-words" style="color:var(--navy);font-weight:700;"></small>
          </div>
          <div class="form-group full">
            <label>Keterangan (Program / Tujuan Sumbangan)</label>
            <input type="text" id="f-desc" required placeholder="Contoh: Program Kepimpinan Pelajar KPMBP 2026" value="${esc(editApp ? editApp.description : "")}">
          </div>
          <div class="form-group">
            <label>Surat Permohonan / Kertas Kerja Program (PDF) ${isEdit ? "(Muat naik baharu jika ditukar)" : "*"}</label>
            <input type="file" id="f-proposal" accept="application/pdf" ${isEdit ? "" : "required"}>
          </div>
          <div class="form-group">
            <label>Sebut Harga Pembekal (PDF) ${isEdit ? "(Muat naik baharu jika ditukar)" : "*"}</label>
            <input type="file" id="f-quote" accept="application/pdf" ${isEdit ? "" : "required"}>
          </div>
          <div class="form-group full" style="flex-direction:row;justify-content:flex-end;gap:10px;margin-top:6px;">
            <button type="submit" class="btn btn-primary">
              ${isEdit ? "Hantar Semula ke Setiausaha" : "Hantar Permohonan & Jana Baucer Draf"}
            </button>
          </div>
        </form>
      </div>
    `;

    document.getElementById("btn-back-list").addEventListener("click", () => {
      activeTab = "pemohon-list";
      renderAll();
    });

    const amountInput = document.getElementById("f-amount");
    const wordsEl = document.getElementById("f-amount-words");
    const updateWords = () => {
      const val = Number(amountInput.value || 0);
      wordsEl.textContent = val > 0 ? `Ejaan: Ringgit Malaysia: ${numberToMalayRinggit(val)}` : "";
    };
    amountInput.addEventListener("input", updateWords);
    updateWords();

    document.getElementById("pemohon-form").addEventListener("submit", async (e) => {
      e.preventDefault();
      const propInput = document.getElementById("f-proposal");
      const quoteInput = document.getElementById("f-quote");

      try {
        const savedApp = await runWithLoader(
          "Sedang memuat naik PDF ke Google Drive & menyimpan permohonan...",
          async () => {
            let proposalId = editApp ? editApp.files.proposalId : null;
            let quoteId = editApp ? editApp.files.quoteId : null;
            const fileUrls = editApp && editApp.fileUrls ? { ...editApp.fileUrls } : {};

            if (propInput.files[0]) {
              const fileObj = await readFileAsDataUrl(propInput.files[0]);
              proposalId = `file-prop-${Date.now()}`;
              await Store.saveFileBlob(proposalId, fileObj);
              const up = await Store.syncToGas("uploadFile", {
                fileName: fileObj.name,
                mime: fileObj.mime,
                dataUrl: fileObj.dataUrl,
              });
              if (up && up.fileId) fileUrls.proposal = `https://drive.google.com/file/d/${up.fileId}/preview`;
            }
            if (quoteInput.files[0]) {
              const fileObj = await readFileAsDataUrl(quoteInput.files[0]);
              quoteId = `file-quote-${Date.now()}`;
              await Store.saveFileBlob(quoteId, fileObj);
              const up = await Store.syncToGas("uploadFile", {
                fileName: fileObj.name,
                mime: fileObj.mime,
                dataUrl: fileObj.dataUrl,
              });
              if (up && up.fileId) fileUrls.quote = `https://drive.google.com/file/d/${up.fileId}/preview`;
            }

            const today = Store.todayISO();
            const appObj = editApp
              ? {
                  ...editApp,
                  applicantName: document.getElementById("f-name").value.trim(),
                  applicantAddress: document.getElementById("f-address").value.trim(),
                  phone: document.getElementById("f-phone").value.trim(),
                  category: document.getElementById("f-category").value,
                  description: document.getElementById("f-desc").value.trim(),
                  amount: Number(document.getElementById("f-amount").value),
                  status: STATUS.PENDING_SECRETARY,
                  returnReason: "",
                  files: { ...editApp.files, proposalId, quoteId },
                  fileUrls,
                  approvals: { secretary: null, treasurer: null, approver: null, receiver: null },
                  history: [
                    ...(editApp.history || []),
                    {
                      at: today,
                      actor: document.getElementById("f-name").value.trim(),
                      note: "Permohonan diperbaiki & dihantar semula kepada Setiausaha.",
                    },
                  ],
                }
              : {
                  id: `APP-${state.settings.fiscalYear}-${String(state.applications.length + 1).padStart(3, "0")}`,
                  createdDate: today,
                  voucherDate: today,
                  applicantId: user.id,
                  applicantName: document.getElementById("f-name").value.trim(),
                  applicantAddress: document.getElementById("f-address").value.trim(),
                  phone: document.getElementById("f-phone").value.trim(),
                  category: document.getElementById("f-category").value,
                  description: document.getElementById("f-desc").value.trim(),
                  amount: Number(document.getElementById("f-amount").value),
                  status: STATUS.PENDING_SECRETARY,
                  returnReason: "",
                  chequeNo: "",
                  chequeIssuedDate: "",
                  files: {
                    proposalId,
                    quoteId,
                    chequeScanId: null,
                    programReportId: null,
                    financeReportId: null,
                  },
                  fileUrls,
                  approvals: { secretary: null, treasurer: null, approver: null, receiver: null },
                  history: [
                    {
                      at: today,
                      actor: document.getElementById("f-name").value.trim(),
                      note: "Permohonan dihantar & Baucer Draf dijana.",
                    },
                  ],
                };

            await Store.syncToGas("upsertApplication", appObj);
            if (isEdit) {
              const idx = state.applications.findIndex((x) => x.id === editApp.id);
              state.applications[idx] = appObj;
            } else {
              state.applications.unshift(appObj);
            }
            Store.persistState();
            return appObj;
          }
        );

        activeTab = "pemohon-list";
        showSuccessCountdown({
          title: isEdit
            ? "TAHNIAH! Permohonan diperbaiki telah dihantar semula."
            : "TAHNIAH! Permohonan anda telah berjaya dihantar.",
          message: "Baucer Draf telah dijana dan terus dihantar untuk semakan Setiausaha.",
          detailsHtml: `
            <div><strong>No. Rujukan:</strong> ${esc(savedApp.id)}</div>
            <div><strong>Keterangan:</strong> ${esc(savedApp.description)}</div>
            <div><strong>Jumlah:</strong> ${formatRM(savedApp.amount)} (${esc(numberToMalayRinggit(savedApp.amount))})</div>
            <div><strong>Status:</strong> ${esc(savedApp.status)}</div>
          `,
          buttonLabel: "Lihat Senarai & Baucer",
          seconds: 4,
          onDone: () => renderAll(),
        });
      } catch (err) {
        alert("Gagal menghantar permohonan: " + err.message);
      }
    });
  }

  // ==================== SETIAUSAHA ====================
  function renderSetiausahaWorkspace(root) {
    const apps = Store.getState().applications;
    const toReview = apps.filter((a) => a.status === STATUS.PENDING_SECRETARY);
    const toComplete = apps.filter((a) => a.status === STATUS.PENDING_COMPLETION);

    root.innerHTML = `
      <div class="card">
        <div class="card-header">
          <div>
            <h2 class="card-title">1. Semakan Permohonan Baharu (Setiausaha — Penyemak 1)</h2>
            <p class="card-subtitle">Semak PDF kertas kerja &amp; sebut harga. Luluskan untuk cop pada Baucer Draf &amp; teruskan ke Bendahari.</p>
          </div>
        </div>
        ${
          toReview.length
            ? `<div class="table-wrap">
                 <table>
                   <thead>
                     <tr>
                       <th>Rujukan</th>
                       <th>Pemohon &amp; Program</th>
                       <th>Jenis</th>
                       <th class="text-right">Jumlah</th>
                       <th>Tindakan</th>
                     </tr>
                   </thead>
                   <tbody>
                     ${toReview
                       .map(
                         (a) => `
                           <tr>
                             <td><strong>${esc(a.id)}</strong><br><small>${esc(Store.formatDateMY(a.createdDate))}</small></td>
                             <td><strong>${esc(a.applicantName)}</strong><br><small>${esc(a.description)}</small></td>
                             <td><span class="badge badge-gray">${esc(a.category)}</span></td>
                             <td class="text-right"><strong>${formatRM(a.amount)}</strong></td>
                             <td>
                               <button class="btn btn-primary btn-sm btn-sec-review" data-id="${esc(a.id)}" type="button">Semak &amp; Cop Baucer</button>
                             </td>
                           </tr>
                         `
                       )
                       .join("")}
                   </tbody>
                 </table>
               </div>`
            : `<div class="alert alert-info">Tiada permohonan baharu menunggu semakan Setiausaha buat masa ini.</div>`
        }
      </div>

      <div class="card">
        <div class="card-header">
          <div>
            <h2 class="card-title">2. Pengesahan Laporan Akhir &amp; Status SELESAI</h2>
            <p class="card-subtitle">Semak Laporan Program dan Laporan Kewangan + Resit yang dimuat naik pemohon untuk sahkan status SELESAI.</p>
          </div>
        </div>
        ${
          toComplete.length
            ? `<div class="table-wrap">
                 <table>
                   <thead>
                     <tr>
                       <th>Rujukan</th>
                       <th>Pemohon &amp; Program</th>
                       <th>No. Cek</th>
                       <th class="text-right">Jumlah</th>
                       <th>Tindakan</th>
                     </tr>
                   </thead>
                   <tbody>
                     ${toComplete
                       .map(
                         (a) => `
                           <tr>
                             <td><strong>${esc(a.id)}</strong></td>
                             <td><strong>${esc(a.applicantName)}</strong><br><small>${esc(a.description)}</small></td>
                             <td>${esc(a.chequeNo || "-")}</td>
                             <td class="text-right"><strong>${formatRM(a.amount)}</strong></td>
                             <td>
                               <button class="btn btn-success btn-sm btn-sec-complete" data-id="${esc(a.id)}" type="button">Semak Laporan &amp; Sahkan SELESAI</button>
                             </td>
                           </tr>
                         `
                       )
                       .join("")}
                   </tbody>
                 </table>
               </div>`
            : `<div class="alert alert-info">Tiada laporan akhir menunggu pengesahan SELESAI.</div>`
        }
      </div>

      <div class="card">
        <div class="card-header">
          <div>
            <h2 class="card-title">3. Pemantauan Rekod &amp; Peringatan WhatsApp (Laporan Belum Dihantar)</h2>
            <p class="card-subtitle">Klik butang WhatsApp untuk menghubungi pemohon yang sudah menerima cek tetapi belum melampirkan laporan.</p>
          </div>
        </div>
        <div class="table-wrap">
          <table>
            <thead>
              <tr>
                <th>Date</th>
                <th>Description</th>
                <th>Beneficiaries</th>
                <th>Cheque No</th>
                <th>Cheque Issued</th>
                <th class="text-right">Amount</th>
                <th>Phone Number</th>
                <th>Status</th>
                <th>Baucer</th>
                <th>WhatsApp</th>
              </tr>
            </thead>
            <tbody>
              ${apps
                .map((a) => {
                  const showWa = a.status === STATUS.CHEQUE_ISSUED && a.phone;
                  return `
                    <tr>
                      <td>${esc(Store.formatDateMY(a.createdDate))}</td>
                      <td>${esc(a.description)}</td>
                      <td>${esc(a.applicantName)}</td>
                      <td>${esc(a.chequeNo || "-")}</td>
                      <td>${esc(a.chequeIssuedDate ? Store.formatDateMY(a.chequeIssuedDate) : "-")}</td>
                      <td class="text-right"><strong>${formatRM(a.amount)}</strong></td>
                      <td>${esc(a.phone)}</td>
                      <td>${statusBadge(a.status)}</td>
                      <td>
                        <button class="btn btn-outline btn-sm btn-view-voucher" data-id="${esc(a.id)}" type="button">Baucer</button>
                      </td>
                      <td>
                        ${
                          showWa
                            ? `<a class="btn btn-whatsapp btn-sm" href="${esc(buildSecretaryWhatsAppUrl(a))}" target="_blank" rel="noopener">WhatsApp</a>`
                            : `<small style="color:var(--text-muted)">-</small>`
                        }
                      </td>
                    </tr>
                  `;
                })
                .join("")}
            </tbody>
          </table>
        </div>
      </div>
    `;

    attachCommonAppActions(root);

    root.querySelectorAll(".btn-sec-review").forEach((btn) => {
      btn.addEventListener("click", () => openReviewModal(btn.dataset.id, "setiausaha"));
    });

    root.querySelectorAll(".btn-sec-complete").forEach((btn) => {
      btn.addEventListener("click", () => openCompleteConfirmModal(btn.dataset.id));
    });
  }

  // ==================== BENDAHARI ====================
  function renderBendahariWorkspace(root) {
    const apps = Store.getState().applications;
    const toReview = apps.filter((a) => a.status === STATUS.PENDING_TREASURER);
    const toIssueCheque = apps.filter((a) => a.status === STATUS.APPROVED_WAIT_CHEQUE);

    root.innerHTML = `
      <div class="card">
        <div class="card-header">
          <div>
            <h2 class="card-title">1. Semakan Bendahari (Ejaan Nama Penuh, Jumlah &amp; Dokumen Asal)</h2>
            <p class="card-subtitle">Sahkan ejaan nama penuh pemohon, ejaan jumlah RM, serta dokumen permohonan &amp; sebut harga sebelum ke Pelulus.</p>
          </div>
        </div>
        ${
          toReview.length
            ? toReview
                .map(
                  (a) => `
                  <div class="treasurer-verify-box">
                    <div class="grid-2" style="align-items:center;">
                      <div>
                        <div class="label">Ejaan Nama Penuh Pemohon (Untuk Cek &amp; Baucer)</div>
                        <div class="big-name">${esc(a.applicantName.toUpperCase())}</div>
                        <div style="font-size:0.84rem;color:var(--text-muted);">
                          <strong>Program:</strong> ${esc(a.description)} (${esc(a.category)})<br>
                          <strong>Alamat:</strong> ${esc(a.applicantAddress)}
                        </div>
                      </div>
                      <div>
                        <div class="label">Jumlah Permohonan &amp; Ejaan Penuh</div>
                        <div class="big-amount">${formatRM(a.amount)}</div>
                        <div class="amount-words">Ringgit Malaysia: ${esc(numberToMalayRinggit(a.amount))}</div>
                        <div style="margin-top:10px;display:flex;flex-wrap:wrap;gap:8px;">
                          <button class="btn btn-outline btn-sm btn-view-docs" data-id="${esc(a.id)}" type="button">Lihat PDF Permohonan &amp; Sebut Harga</button>
                          <button class="btn btn-outline btn-sm btn-view-voucher" data-id="${esc(a.id)}" type="button">Lihat Baucer Draf</button>
                          <button class="btn btn-primary btn-sm btn-tre-review" data-id="${esc(a.id)}" type="button">Semak &amp; Cop Baucer</button>
                        </div>
                      </div>
                    </div>
                  </div>
                `
                )
                .join("")
            : `<div class="alert alert-info">Tiada permohonan menunggu semakan Bendahari.</div>`
        }
      </div>

      <div class="card">
        <div class="card-header">
          <div>
            <h2 class="card-title">2. Pengeluaran Cek &amp; Baucer Rasmi (Sudah Lulus Pelulus)</h2>
            <p class="card-subtitle">Bendahari boleh menyemak semula dokumen permohonan &amp; sebut harga untuk pengesahan sebelum menulis cek.</p>
          </div>
        </div>
        ${
          toIssueCheque.length
            ? `<div class="table-wrap">
                 <table>
                   <thead>
                     <tr>
                       <th>Rujukan</th>
                       <th>Nama Penuh Pemohon (Cek)</th>
                       <th>Jumlah &amp; Ejaan</th>
                       <th>Dokumen Verifikasi</th>
                       <th>Tindakan</th>
                     </tr>
                   </thead>
                   <tbody>
                     ${toIssueCheque
                       .map(
                         (a) => `
                           <tr>
                             <td><strong>${esc(a.id)}</strong></td>
                             <td><strong>${esc(a.applicantName.toUpperCase())}</strong><br><small>${esc(a.description)}</small></td>
                             <td>
                               <strong>${formatRM(a.amount)}</strong><br>
                               <small style="color:var(--navy);font-weight:700;">${esc(numberToMalayRinggit(a.amount))}</small>
                             </td>
                             <td>
                               <button class="btn btn-outline btn-sm btn-view-docs" data-id="${esc(a.id)}" type="button">PDF Permohonan &amp; Sebut Harga</button>
                               <button class="btn btn-outline btn-sm btn-view-voucher" data-id="${esc(a.id)}" type="button">Baucer</button>
                             </td>
                             <td>
                               <button class="btn btn-success btn-sm btn-issue-cheque" data-id="${esc(a.id)}" type="button">Keluarkan Cek &amp; Baucer</button>
                             </td>
                           </tr>
                         `
                       )
                       .join("")}
                   </tbody>
                 </table>
               </div>`
            : `<div class="alert alert-info">Tiada permohonan yang sedang menunggu pengeluaran cek.</div>`
        }
      </div>
    `;

    attachCommonAppActions(root);

    root.querySelectorAll(".btn-tre-review").forEach((btn) => {
      btn.addEventListener("click", () => openReviewModal(btn.dataset.id, "bendahari"));
    });

    root.querySelectorAll(".btn-issue-cheque").forEach((btn) => {
      btn.addEventListener("click", () => openIssueChequeModal(btn.dataset.id));
    });
  }

  // ==================== PELULUS ====================
  function renderPelulusWorkspace(root) {
    const apps = Store.getState().applications;
    const toApprove = apps.filter((a) => a.status === STATUS.PENDING_APPROVER);

    root.innerHTML = `
      <div class="card">
        <div class="card-header">
          <div>
            <h2 class="card-title">Kelulusan Pelulus &amp; Cop Muka Akhir PDF Kertas Kerja</h2>
            <p class="card-subtitle">Pelulus menyemak dokumen &amp; baucer, kemudian mengecop kelulusan/penolakan pada muka akhir PDF kertas kerja serta baucer.</p>
          </div>
        </div>
        ${
          toApprove.length
            ? `<div class="table-wrap">
                 <table>
                   <thead>
                     <tr>
                       <th>Rujukan</th>
                       <th>Pemohon &amp; Program</th>
                       <th>Jenis</th>
                       <th class="text-right">Jumlah</th>
                       <th>Semakan Terdahulu</th>
                       <th>Tindakan</th>
                     </tr>
                   </thead>
                   <tbody>
                     ${toApprove
                       .map(
                         (a) => `
                           <tr>
                             <td><strong>${esc(a.id)}</strong></td>
                             <td><strong>${esc(a.applicantName)}</strong><br><small>${esc(a.description)}</small></td>
                             <td><span class="badge badge-gray">${esc(a.category)}</span></td>
                             <td class="text-right"><strong>${formatRM(a.amount)}</strong></td>
                             <td>
                               <small>Setiausaha: ${esc(a.approvals.secretary ? a.approvals.secretary.name : "-")}</small><br>
                               <small>Bendahari: ${esc(a.approvals.treasurer ? a.approvals.treasurer.name : "-")}</small>
                             </td>
                             <td>
                               <button class="btn btn-primary btn-sm btn-apr-review" data-id="${esc(a.id)}" type="button">Semak &amp; Cop Kelulusan</button>
                             </td>
                           </tr>
                         `
                       )
                       .join("")}
                   </tbody>
                 </table>
               </div>`
            : `<div class="alert alert-info">Tiada permohonan menunggu kelulusan Pelulus buat masa ini.</div>`
        }
      </div>
    `;

    root.querySelectorAll(".btn-apr-review").forEach((btn) => {
      btn.addEventListener("click", () => openApproverModal(btn.dataset.id));
    });
  }

  // ==================== CASHFLOW (CASH IN / CASH OUT) ====================
  function renderCashflow(root) {
    const state = Store.getState();
    const user = Store.getCurrentUser();
    const canEdit = user.role === "bendahari";
    const cf = Store.computeCashflowRows();

    root.innerHTML = `
      <div class="kpi-grid">
        <div class="kpi-card">
          <div class="kpi-label">Opening Balance (${esc(state.settings.fiscalYear)})</div>
          <div class="kpi-value">${formatRM(state.settings.openingBalance)}</div>
        </div>
        <div class="kpi-card">
          <div class="kpi-label">Baki Sebenar Bank (Disahkan)</div>
          <div class="kpi-value" style="color:var(--green);">${formatRM(cf.confirmedBalance)}</div>
        </div>
        <div class="kpi-card">
          <div class="kpi-label">Baki Komited (Selepas Baris Kuning)</div>
          <div class="kpi-value">${formatRM(cf.committedBalance)}</div>
        </div>
      </div>

      ${
        canEdit
          ? `<div class="alert alert-warn">
               <strong>Panduan Pengesahan Baris Kuning (Bendahari):</strong> Rekod cek baharu masuk secara automatik berwarna <strong>kuning</strong>.
               Jika tarikh penolakan duit di penyata bank berbeza daripada tarikh cek dikeluarkan, ubah lajur <strong>Date</strong> dan tekan kekunci <strong>Enter</strong> (atau klik Sahkan) untuk mengesahkan baki bank sebenar.
             </div>`
          : `<div class="alert alert-info">
               <strong>Mod Paparan Sahaja (${esc(roleLabel(user.role))}):</strong> Anda hanya boleh melihat aliran kewangan ini tanpa mengubah rekod.
             </div>`
      }

      ${
        canEdit
          ? `<div class="card">
               <div class="card-header">
                 <div>
                   <h2 class="card-title">Tambah Rekod Manual (Cash Inflow / Cash Outflow) &amp; Baki Awal</h2>
                 </div>
               </div>
               <form id="cf-add-form" class="form-grid" style="margin-bottom:10px;">
                 <div class="form-group">
                   <label>Tarikh Transaksi Bank</label>
                   <input type="date" id="cf-date" required value="${Store.todayISO()}">
                 </div>
                 <div class="form-group">
                   <label>Description</label>
                   <input type="text" id="cf-desc" required placeholder="Contoh: Kutipan Yuran MUAFAKAT">
                 </div>
                 <div class="form-group">
                   <label>Beneficiaries</label>
                   <input type="text" id="cf-ben" required placeholder="Contoh: Pelajar KPMBP">
                 </div>
                 <div class="form-group">
                   <label>Jenis</label>
                   <select id="cf-type">
                     <option value="in">Cash Inflow (Wang Masuk)</option>
                     <option value="out">Cash Outflow (Wang Keluar)</option>
                   </select>
                 </div>
                 <div class="form-group">
                   <label>Jumlah (RM)</label>
                   <input type="number" id="cf-amt" step="0.01" min="0.01" required>
                 </div>
                 <div class="form-group" style="justify-content:flex-end;">
                   <button class="btn btn-primary" type="submit">+ Tambah Baris (Kuning)</button>
                 </div>
               </form>
               <div style="display:flex;align-items:center;gap:10px;flex-wrap:wrap;padding-top:10px;border-top:1px solid var(--border);">
                 <label for="cf-opening-input" style="font-size:0.82rem;font-weight:700;">Baki Awal Tahun (Opening Balance RM):</label>
                 <input type="number" id="cf-opening-input" step="0.01" style="width:160px;" value="${esc(state.settings.openingBalance)}">
                 <button class="btn btn-outline btn-sm" id="btn-save-opening" type="button">Kemaskini Baki Awal</button>
               </div>
             </div>`
          : ""
      }

      <div class="card">
        <div class="card-header">
          <div>
            <h2 class="card-title">ALIRAN KEWANGAN MUAFAKAT KPM BANDAR PENAWAR ${esc(state.settings.fiscalYear)}</h2>
            <p class="card-subtitle">Opening Balance, Cash Inflow, Cash Outflow &amp; Closing Balance automatik</p>
          </div>
        </div>
        <div class="table-wrap">
          <table>
            <thead>
              <tr>
                <th>Date (Bank)</th>
                <th>Description</th>
                <th>Beneficiaries</th>
                <th class="text-right">Opening Balance</th>
                <th class="text-right">Cash Inflow</th>
                <th class="text-right">Cash Outflow</th>
                <th class="text-right">Closing Balance</th>
                <th>Status</th>
                ${canEdit ? "<th>Tindakan</th>" : ""}
              </tr>
            </thead>
            <tbody>
              ${cf.rows
                .map((r) => {
                  const isEditing = canEdit && (!r.confirmed || cashEditRowId === r.id);
                  const rowClass = r.confirmed ? "cash-confirmed" : "cash-pending";
                  if (isEditing) {
                    return `
                      <tr class="${rowClass}" data-cf-row="${esc(r.id)}">
                        <td><input class="inline-input cf-edit-date" type="date" value="${esc(r.date)}"></td>
                        <td>
                          <input class="inline-input cf-edit-desc" type="text" value="${esc(r.description)}">
                          ${
                            r.chequeNo
                              ? `<div style="font-size:0.72rem;color:var(--text-muted);margin-top:3px;">No. Cek: ${esc(r.chequeNo)} (Cek keluar: ${esc(Store.formatDateMY(r.chequeIssuedDate))})</div>`
                              : ""
                          }
                        </td>
                        <td><input class="inline-input cf-edit-ben" type="text" value="${esc(r.beneficiaries)}"></td>
                        <td class="text-right">${formatRM(r.openingBalance)}</td>
                        <td class="text-right"><input class="inline-input inline-num cf-edit-in" type="number" step="0.01" value="${esc(r.inflow)}"></td>
                        <td class="text-right"><input class="inline-input inline-num cf-edit-out" type="number" step="0.01" value="${esc(r.outflow)}"></td>
                        <td class="text-right"><strong>${formatRM(r.closingBalance)}</strong></td>
                        <td><span class="badge ${r.confirmed ? "badge-blue" : "badge-amber"}">${r.confirmed ? "Sunting" : "Kuning: Tekan Enter"}</span></td>
                        <td>
                          <button class="btn btn-success btn-sm btn-cf-confirm" data-id="${esc(r.id)}" type="button">Sahkan</button>
                        </td>
                      </tr>
                    `;
                  }
                  return `
                    <tr class="${rowClass}">
                      <td>${esc(Store.formatDateMY(r.date))}</td>
                      <td>
                        ${esc(r.description)}
                        ${
                          r.chequeNo
                            ? `<div style="font-size:0.72rem;color:var(--text-muted);">No. Cek: ${esc(r.chequeNo)} (Tarikh Cek: ${esc(Store.formatDateMY(r.chequeIssuedDate))})</div>`
                            : ""
                        }
                      </td>
                      <td>${esc(r.beneficiaries)}</td>
                      <td class="text-right">${formatRM(r.openingBalance)}</td>
                      <td class="text-right" style="color:var(--green);">${r.inflow ? formatRM(r.inflow) : "-"}</td>
                      <td class="text-right" style="color:var(--red);">${r.outflow ? formatRM(r.outflow) : "-"}</td>
                      <td class="text-right"><strong>${formatRM(r.closingBalance)}</strong></td>
                      <td><span class="badge ${r.confirmed ? "badge-green" : "badge-amber"}">${r.confirmed ? "Disahkan" : "Belum Disahkan"}</span></td>
                      ${
                        canEdit
                          ? `<td>
                               <button class="btn btn-outline btn-sm btn-cf-edit" data-id="${esc(r.id)}" type="button">Ubah</button>
                               <button class="btn btn-danger btn-sm btn-cf-del" data-id="${esc(r.id)}" type="button">Padam</button>
                             </td>`
                          : ""
                      }
                    </tr>
                  `;
                })
                .join("")}
            </tbody>
          </table>
        </div>
      </div>
    `;

    if (!canEdit) return;

    const addForm = document.getElementById("cf-add-form");
    addForm.addEventListener("submit", async (e) => {
      e.preventDefault();
      const type = document.getElementById("cf-type").value;
      const amt = Number(document.getElementById("cf-amt").value || 0);
      state.cashflow.push({
        id: `CF-${Date.now()}`,
        applicationId: "",
        date: document.getElementById("cf-date").value,
        chequeNo: "",
        chequeIssuedDate: "",
        description: document.getElementById("cf-desc").value.trim(),
        beneficiaries: document.getElementById("cf-ben").value.trim(),
        category: type === "in" ? "TERIMAAN DANA" : "PERBELANJAAN LAIN",
        inflow: type === "in" ? amt : 0,
        outflow: type === "out" ? amt : 0,
        confirmed: false,
      });
      Store.persistState();
      await Store.syncToGas("syncCashflow", {
        rows: Store.computeCashflowRows().rows,
        openingBalance: state.settings.openingBalance,
      });
      renderAll();
    });

    document.getElementById("btn-save-opening").addEventListener("click", async () => {
      state.settings.openingBalance = Number(document.getElementById("cf-opening-input").value || 0);
      Store.persistState();
      await Store.syncToGas("syncCashflow", {
        rows: Store.computeCashflowRows().rows,
        openingBalance: state.settings.openingBalance,
      });
      renderAll();
    });

    async function commitRow(rowEl, id) {
      const target = state.cashflow.find((r) => r.id === id);
      if (!target) return;
      target.date = rowEl.querySelector(".cf-edit-date").value;
      target.description = rowEl.querySelector(".cf-edit-desc").value.trim();
      target.beneficiaries = rowEl.querySelector(".cf-edit-ben").value.trim();
      target.inflow = Number(rowEl.querySelector(".cf-edit-in").value || 0);
      target.outflow = Number(rowEl.querySelector(".cf-edit-out").value || 0);
      target.confirmed = true;
      cashEditRowId = null;
      Store.persistState();
      await Store.syncToGas("syncCashflow", {
        rows: Store.computeCashflowRows().rows,
        openingBalance: state.settings.openingBalance,
      });
      renderAll();
    }

    root.querySelectorAll("tr[data-cf-row]").forEach((tr) => {
      const id = tr.dataset.cfRow;
      tr.querySelectorAll("input").forEach((inp) => {
        inp.addEventListener("keydown", (e) => {
          if (e.key === "Enter") {
            e.preventDefault();
            commitRow(tr, id);
          }
        });
      });
    });

    root.querySelectorAll(".btn-cf-confirm").forEach((btn) => {
      btn.addEventListener("click", () => {
        const tr = root.querySelector(`tr[data-cf-row="${btn.dataset.id}"]`);
        if (tr) commitRow(tr, btn.dataset.id);
      });
    });

    root.querySelectorAll(".btn-cf-edit").forEach((btn) => {
      btn.addEventListener("click", () => {
        cashEditRowId = btn.dataset.id;
        renderAll();
      });
    });

    root.querySelectorAll(".btn-cf-del").forEach((btn) => {
      btn.addEventListener("click", async () => {
        if (!confirm("Padam baris aliran kewangan ini?")) return;
        state.cashflow = state.cashflow.filter((r) => r.id !== btn.dataset.id);
        Store.persistState();
        await Store.syncToGas("syncCashflow", {
          rows: Store.computeCashflowRows().rows,
          openingBalance: state.settings.openingBalance,
        });
        renderAll();
      });
    });
  }

  // ==================== LAPORAN BULANAN & TAHUNAN ====================
  function renderReports(root) {
    const state = Store.getState();
    const cf = Store.computeCashflowRows();
    const months = [
      ["ALL", "Semua Bulan (Laporan Tahunan)"],
      ["01", "Januari"],
      ["02", "Februari"],
      ["03", "Mac"],
      ["04", "April"],
      ["05", "Mei"],
      ["06", "Jun"],
      ["07", "Julai"],
      ["08", "Ogos"],
      ["09", "September"],
      ["10", "Oktober"],
      ["11", "November"],
      ["12", "Disember"],
    ];

    const filtered = cf.rows.filter((r) => {
      const m = (r.date || "").split("-")[1];
      const matchMonth = cashFilterMonth === "ALL" || m === cashFilterMonth;
      const matchCat = cashFilterCategory === "ALL" || r.category === cashFilterCategory;
      return matchMonth && matchCat;
    });

    const sumIn = filtered.reduce((s, r) => s + Number(r.inflow || 0), 0);
    const sumOut = filtered.reduce((s, r) => s + Number(r.outflow || 0), 0);
    const reportTitle =
      cashFilterMonth === "ALL"
        ? `LAPORAN KEWANGAN TAHUNAN MUAFAKAT KPM BANDAR PENAWAR ${state.settings.fiscalYear}`
        : `LAPORAN KEWANGAN BULANAN (${months.find((x) => x[0] === cashFilterMonth)[1].toUpperCase()} ${state.settings.fiscalYear})`;

    root.innerHTML = `
      <div class="card">
        <div class="card-header">
          <div>
            <h2 class="card-title">Laporan Kewangan Bulanan &amp; Tahunan</h2>
            <p class="card-subtitle">Eksport ke Excel (CSV) atau cetak PDF rasmi</p>
          </div>
          <div style="display:flex;gap:8px;flex-wrap:wrap;">
            <button class="btn btn-outline" id="btn-export-csv" type="button">Muat Turun CSV (Excel)</button>
            <button class="btn btn-navy" id="btn-print-report" type="button">Cetak / Simpan PDF</button>
          </div>
        </div>

        <div class="form-grid" style="margin-bottom:16px;">
          <div class="form-group">
            <label>Tempoh Laporan</label>
            <select id="rep-month">
              ${months
                .map(
                  ([val, lbl]) =>
                    `<option value="${val}" ${cashFilterMonth === val ? "selected" : ""}>${lbl}</option>`
                )
                .join("")}
            </select>
          </div>
          <div class="form-group">
            <label>Tapis Jenis Sumbangan / Kategori</label>
            <select id="rep-cat">
              <option value="ALL">Semua Kategori</option>
              ${[...state.settings.categories, "TERIMAAN DANA", "PERBELANJAAN LAIN"]
                .map(
                  (c) =>
                    `<option value="${esc(c)}" ${cashFilterCategory === c ? "selected" : ""}>${esc(c)}</option>`
                )
                .join("")}
            </select>
          </div>
        </div>

        <div class="kpi-grid">
          <div class="kpi-card">
            <div class="kpi-label">Jumlah Cash Inflow</div>
            <div class="kpi-value" style="color:var(--green);">${formatRM(sumIn)}</div>
          </div>
          <div class="kpi-card">
            <div class="kpi-label">Jumlah Cash Outflow</div>
            <div class="kpi-value" style="color:var(--red);">${formatRM(sumOut)}</div>
          </div>
          <div class="kpi-card">
            <div class="kpi-label">Aliran Bersih Tempoh Ini</div>
            <div class="kpi-value">${formatRM(sumIn - sumOut)}</div>
          </div>
        </div>

        <div class="table-wrap" id="report-table-wrap">
          <table>
            <thead>
              <tr>
                <th>Date</th>
                <th>Description</th>
                <th>Beneficiaries</th>
                <th class="text-right">Opening Balance</th>
                <th class="text-right">Cash Inflow</th>
                <th class="text-right">Cash Outflow</th>
                <th class="text-right">Closing Balance</th>
              </tr>
            </thead>
            <tbody>
              ${
                filtered.length
                  ? filtered
                      .map(
                        (r) => `
                          <tr>
                            <td>${esc(Store.formatDateMY(r.date))}</td>
                            <td>${esc(r.description)}</td>
                            <td>${esc(r.beneficiaries)}</td>
                            <td class="text-right">${formatRM(r.openingBalance)}</td>
                            <td class="text-right">${r.inflow ? formatRM(r.inflow) : "-"}</td>
                            <td class="text-right">${r.outflow ? formatRM(r.outflow) : "-"}</td>
                            <td class="text-right"><strong>${formatRM(r.closingBalance)}</strong></td>
                          </tr>
                        `
                      )
                      .join("")
                  : `<tr><td colspan="7" style="text-align:center;color:var(--text-muted);">Tiada transaksi untuk tempoh yang dipilih.</td></tr>`
              }
            </tbody>
          </table>
        </div>
      </div>
    `;

    document.getElementById("rep-month").addEventListener("change", (e) => {
      cashFilterMonth = e.target.value;
      renderAll();
    });
    document.getElementById("rep-cat").addEventListener("change", (e) => {
      cashFilterCategory = e.target.value;
      renderAll();
    });

    document.getElementById("btn-export-csv").addEventListener("click", () => {
      const headers = [
        "Date",
        "Description",
        "Beneficiaries",
        "Opening Balance",
        "Cash Inflow",
        "Cash Outflow",
        "Closing Balance",
      ];
      const csvRows = [
        headers.join(","),
        ...filtered.map((r) =>
          [
            Store.formatDateMY(r.date),
            `"${String(r.description).replace(/"/g, '""')}"`,
            `"${String(r.beneficiaries).replace(/"/g, '""')}"`,
            r.openingBalance.toFixed(2),
            Number(r.inflow || 0).toFixed(2),
            Number(r.outflow || 0).toFixed(2),
            r.closingBalance.toFixed(2),
          ].join(",")
        ),
      ];
      const blob = new Blob([csvRows.join("\n")], { type: "text/csv;charset=utf-8;" });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `Aliran_Kewangan_MUAFAKAT_${state.settings.fiscalYear}_${cashFilterMonth}.csv`;
      a.click();
      URL.revokeObjectURL(url);
    });

    document.getElementById("btn-print-report").addEventListener("click", () => {
      const tableHtml = document.getElementById("report-table-wrap").innerHTML;
      printHtml(`
        <div style="font-family:Arial,sans-serif;padding:12px;">
          <h2 style="margin:0 0 4px;font-size:15px;">${esc(reportTitle)}</h2>
          <p style="margin:0 0 12px;font-size:12px;">Jumlah Masuk: ${formatRM(sumIn)} | Jumlah Keluar: ${formatRM(sumOut)}</p>
          ${tableHtml}
        </div>
      `);
    });
  }

  // ==================== ADMIN SETTINGS (BENDAHARI SAHAJA) ====================
  function renderAdminSettings(root) {
    const state = Store.getState();

    root.innerHTML = `
      <div class="grid-2">
        <div class="card">
          <div class="card-header">
            <div>
              <h2 class="card-title">Sambungan Percuma: Google Apps Script (Sheets &amp; Drive)</h2>
              <p class="card-subtitle">Kosongkan URL untuk kekal dalam Mod Demo Lokal. Masukkan Web App URL dari <code>gas/Code.gs</code> untuk mod langsung.</p>
            </div>
          </div>
          <div class="form-group">
            <label>Google Apps Script Web App URL</label>
            <input type="url" id="adm-gas-url" placeholder="https://script.google.com/macros/s/.../exec" value="${esc(state.settings.gasUrl || "")}">
          </div>
          <div class="form-group" style="margin-top:10px;">
            <label>Pautan Asas Laman Web (Untuk Pautan Dalam WhatsApp Setiausaha)</label>
            <input type="url" id="adm-base-url" placeholder="https://muafakat-kpmbp.github.io/sistem/" value="${esc(state.settings.appBaseUrl || "")}">
          </div>
          <div style="display:flex;gap:8px;flex-wrap:wrap;margin-top:14px;">
            <button class="btn btn-primary" id="btn-save-gas" type="button">Simpan Tetapan</button>
            <button class="btn btn-outline" id="btn-pull-gas" type="button">Tarik Data Dari Google Sheets</button>
            <button class="btn btn-danger" id="btn-reset-demo" type="button">Set Semula Data Demo</button>
          </div>
        </div>

        <div class="card">
          <div class="card-header">
            <div>
              <h2 class="card-title">Pengurusan Kategori Sumbangan</h2>
              <p class="card-subtitle">3 jenis rasmi: PROGRAM, FASILITI &amp; PERALATAN, KEBAJIKAN &amp; KEROHANIAN</p>
            </div>
          </div>
          <ul style="padding-left:18px;margin:0 0 12px;">
            ${state.settings.categories.map((c) => `<li><strong>${esc(c)}</strong></li>`).join("")}
          </ul>
          <div style="display:flex;gap:8px;">
            <input type="text" id="adm-new-cat" placeholder="Tambah kategori baharu (pilihan)">
            <button class="btn btn-outline" id="btn-add-cat" type="button">Tambah</button>
          </div>
        </div>
      </div>

      <div class="card">
        <div class="card-header">
          <div>
            <h2 class="card-title">Pengurusan Pengguna &amp; Peranan (Admin: Bendahari Sahaja)</h2>
            <p class="card-subtitle">Tambah atau tukar pengguna bagi 4 peranan dalam sistem</p>
          </div>
        </div>
        <form id="adm-user-form" class="form-grid" style="margin-bottom:16px;">
          <div class="form-group">
            <label>Nama Penuh</label>
            <input type="text" id="u-name" required>
          </div>
          <div class="form-group">
            <label>Username</label>
            <input type="text" id="u-username" required placeholder="Contoh: setiausaha2">
          </div>
          <div class="form-group">
            <label>Kata Laluan Awal</label>
            <input type="password" id="u-password" required minlength="4" placeholder="Min. 4 aksara">
          </div>
          <div class="form-group">
            <label>Peranan</label>
            <select id="u-role">
              <option value="pemohon">Pemohon Sumbangan</option>
              <option value="setiausaha">Setiausaha (Penyemak 1)</option>
              <option value="bendahari">Bendahari (Admin &amp; Penyemak 2)</option>
              <option value="pelulus">Pelulus Sumbangan</option>
            </select>
          </div>
          <div class="form-group">
            <label>No. Telefon WhatsApp</label>
            <input type="tel" id="u-phone" placeholder="01...">
          </div>
          <div class="form-group">
            <label>Alamat / Unit / Jawatan</label>
            <input type="text" id="u-address" placeholder="Unit / Jabatan / KPMBP">
          </div>
          <div class="form-group full" style="flex-direction:row;justify-content:flex-end;">
            <button class="btn btn-primary" type="submit">+ Daftar Pengguna</button>
          </div>
        </form>

        <div class="table-wrap">
          <table>
            <thead>
              <tr>
                <th>Nama &amp; Username</th>
                <th>Peranan</th>
                <th>Telefon WhatsApp</th>
                <th>Alamat / Unit</th>
                <th>Tindakan</th>
              </tr>
            </thead>
            <tbody>
              ${state.users
                .map(
                  (u) => `
                    <tr>
                      <td>
                        <strong>${esc(u.name)}</strong><br>
                        <small style="color:var(--text-muted)">@${esc(u.username || "-")}</small>
                      </td>
                      <td><span class="badge badge-blue">${esc(roleLabel(u.role))}</span></td>
                      <td>${esc(u.phone || "-")}</td>
                      <td>${esc(u.address || "-")}</td>
                      <td style="display:flex;gap:6px;flex-wrap:wrap;">
                        <button class="btn btn-outline btn-sm btn-reset-pw" data-id="${esc(u.id)}" type="button">Tukar Kata Laluan</button>
                        ${
                          state.users.length > 1 && u.id !== state.currentUserId
                            ? `<button class="btn btn-danger btn-sm btn-del-user" data-id="${esc(u.id)}" type="button">Padam</button>`
                            : `<small style="color:var(--text-muted);align-self:center;">Aktif</small>`
                        }
                      </td>
                    </tr>
                  `
                )
                .join("")}
            </tbody>
          </table>
        </div>
      </div>
    `;

    document.getElementById("btn-save-gas").addEventListener("click", () => {
      state.settings.gasUrl = document.getElementById("adm-gas-url").value.trim();
      state.settings.appBaseUrl = document.getElementById("adm-base-url").value.trim();
      Store.persistState();
      alert("Tetapan berjaya disimpan.");
      renderAll();
    });

    document.getElementById("btn-pull-gas").addEventListener("click", async () => {
      try {
        const res = await Store.pullFromGas();
        if (!res) {
          alert("Sila masukkan URL Google Apps Script terlebih dahulu.");
          return;
        }
        alert("Data berjaya ditarik daripada Google Sheets.");
        renderAll();
      } catch (err) {
        alert("Gagal menyambung ke Google Apps Script: " + err.message);
      }
    });

    document.getElementById("btn-reset-demo").addEventListener("click", async () => {
      if (!confirm("Set semula semua rekod kepada data demo asal?")) return;
      await Store.resetDemoData();
      renderAll();
    });

    document.getElementById("btn-add-cat").addEventListener("click", () => {
      const val = document.getElementById("adm-new-cat").value.trim().toUpperCase();
      if (!val || state.settings.categories.includes(val)) return;
      state.settings.categories.push(val);
      Store.persistState();
      renderAll();
    });

    document.getElementById("adm-user-form").addEventListener("submit", async (e) => {
      e.preventDefault();
      const uname = document.getElementById("u-username").value.trim().toLowerCase();
      if (state.users.some((u) => String(u.username || "").toLowerCase() === uname)) {
        alert("Username ini sudah wujud.");
        return;
      }
      state.users.push({
        id: `u-${Date.now()}`,
        username: uname,
        passwordHash: Store.hashPassword(document.getElementById("u-password").value),
        name: document.getElementById("u-name").value.trim(),
        role: document.getElementById("u-role").value,
        title: roleLabel(document.getElementById("u-role").value),
        phone: document.getElementById("u-phone").value.trim(),
        address: document.getElementById("u-address").value.trim(),
      });
      Store.persistState();
      await Store.syncToGas("saveUsers", { users: state.users });
      renderAll();
    });

    root.querySelectorAll(".btn-reset-pw").forEach((btn) => {
      btn.addEventListener("click", async () => {
        const pw = prompt("Masukkan kata laluan baharu (minimum 4 aksara):");
        if (!pw || pw.length < 4) return;
        const target = state.users.find((u) => u.id === btn.dataset.id);
        if (!target) return;
        target.passwordHash = Store.hashPassword(pw);
        Store.persistState();
        await Store.syncToGas("saveUsers", { users: state.users });
        alert(`Kata laluan untuk ${target.name} telah dikemaskini.`);
      });
    });

    root.querySelectorAll(".btn-del-user").forEach((btn) => {
      btn.addEventListener("click", async () => {
        state.users = state.users.filter((u) => u.id !== btn.dataset.id);
        Store.persistState();
        await Store.syncToGas("saveUsers", { users: state.users });
        renderAll();
      });
    });
  }

  // ==================== MODALS: BAUCER, DOKUMEN, SEMAKAN & COP PDF ====================
  function attachCommonAppActions(root) {
    root.querySelectorAll(".btn-view-voucher").forEach((btn) => {
      btn.addEventListener("click", () => openVoucherModal(btn.dataset.id));
    });
    root.querySelectorAll(".btn-view-docs").forEach((btn) => {
      btn.addEventListener("click", () => openDocsModal(btn.dataset.id));
    });
    root.querySelectorAll(".btn-resubmit").forEach((btn) => {
      btn.addEventListener("click", () => {
        const app = Store.getState().applications.find((a) => a.id === btn.dataset.id);
        if (app) renderPemohonForm(document.getElementById("app-content"), app);
      });
    });
    root.querySelectorAll(".btn-receive-report").forEach((btn) => {
      btn.addEventListener("click", () => openPemohonReceiveReportModal(btn.dataset.id));
    });
  }

  function openVoucherModal(appId) {
    const app = Store.getState().applications.find((a) => a.id === appId);
    if (!app) return;
    openModal(
      `Baucer Bayaran MUAFAKAT — ${app.id}`,
      renderVoucherHtml(app),
      `<button class="btn btn-navy" id="btn-print-v" type="button">Cetak / Simpan PDF</button>
       <button class="btn btn-outline" id="btn-close-v" type="button">Tutup</button>`
    );
    document.getElementById("btn-print-v").addEventListener("click", () => {
      printHtml(renderVoucherHtml(app));
    });
    document.getElementById("btn-close-v").addEventListener("click", closeModal);
  }

  async function renderDocViewerSection(app, defaultTab = "proposal") {
    const fileUrls = app.fileUrls || {};
    const tabs = [
      { key: "proposal", label: "Kertas Kerja / Surat Permohonan (PDF)", fileId: app.files.proposalId, url: fileUrls.proposal },
      { key: "quote", label: "Sebut Harga (PDF)", fileId: app.files.quoteId, url: fileUrls.quote },
      { key: "cheque", label: "Scan Cek", fileId: app.files.chequeScanId, url: fileUrls.cheque },
      { key: "progReport", label: "Laporan Program (PDF)", fileId: app.files.programReportId, url: fileUrls.progReport },
      { key: "finReport", label: "Laporan Kewangan & Resit (PDF)", fileId: app.files.financeReportId, url: fileUrls.finReport },
    ].filter((t) => Boolean(t.fileId || t.url));

    const containerId = `doc-viewer-${Date.now()}`;
    setTimeout(async () => {
      const wrap = document.getElementById(containerId);
      if (!wrap) return;
      async function showFile(fileId, remoteUrl) {
        const frameWrap = wrap.querySelector(".viewer-frame-wrap");
        const blob = fileId ? await Store.getFileBlob(fileId) : null;
        if (blob && blob.dataUrl) {
          if (blob.mime && blob.mime.startsWith("image/")) {
            frameWrap.innerHTML = `
              <div style="text-align:center;background:#f1f5f9;padding:12px;border-radius:8px;">
                <img src="${blob.dataUrl}" alt="${esc(blob.name)}" style="max-width:100%;max-height:460px;">
              </div>
            `;
          } else {
            frameWrap.innerHTML = `<iframe class="pdf-frame" src="${blob.dataUrl}" title="${esc(blob.name)}"></iframe>`;
          }
          return;
        }
        if (remoteUrl) {
          frameWrap.innerHTML = `<iframe class="pdf-frame" src="${esc(remoteUrl)}" title="Dokumen Google Drive"></iframe>`;
          return;
        }
        frameWrap.innerHTML = `<div class="alert alert-warn">Dokumen tidak ditemui dalam storan lokal atau Google Drive.</div>`;
      }

      wrap.querySelectorAll(".doc-switch-btn").forEach((b) => {
        b.addEventListener("click", () => {
          wrap.querySelectorAll(".doc-switch-btn").forEach((x) => x.classList.remove("btn-primary"));
          b.classList.add("btn-primary");
          showFile(b.dataset.fid, b.dataset.url);
        });
      });

      const initial = tabs.find((t) => t.key === defaultTab) || tabs[0];
      if (initial) await showFile(initial.fileId, initial.url);
    }, 0);

    return `
      <div id="${containerId}">
        <div class="doc-pills">
          ${tabs
            .map(
              (t, idx) => `
                <button class="btn btn-outline btn-sm doc-switch-btn ${t.key === defaultTab || (idx === 0 && !tabs.some((x) => x.key === defaultTab)) ? "btn-primary" : ""}" data-fid="${esc(t.fileId || "")}" data-url="${esc(t.url || "")}" type="button">
                  ${esc(t.label)}
                </button>
              `
            )
            .join("")}
        </div>
        <div class="viewer-frame-wrap">
          <div class="alert alert-info">Memuatkan dokumen...</div>
        </div>
      </div>
    `;
  }

  async function openDocsModal(appId) {
    const app = Store.getState().applications.find((a) => a.id === appId);
    if (!app) return;
    const viewerHtml = await renderDocViewerSection(app, "proposal");
    openModal(
      `Dokumen Lampiran — ${app.id}`,
      viewerHtml,
      `<button class="btn btn-outline" id="btn-close-d" type="button">Tutup</button>`
    );
    document.getElementById("btn-close-d").addEventListener("click", closeModal);
  }

  async function openReviewModal(appId, role) {
    const state = Store.getState();
    const app = state.applications.find((a) => a.id === appId);
    const user = Store.getCurrentUser();
    if (!app) return;

    const viewerHtml = await renderDocViewerSection(app, "proposal");
    const isTreasurer = role === "bendahari";

    openModal(
      `${isTreasurer ? "Semakan Bendahari" : "Semakan Setiausaha"} — ${app.id}`,
      `
        ${
          isTreasurer
            ? `<div class="treasurer-verify-box">
                 <div class="label">Pengesahan Ejaan Nama Penuh Pemohon &amp; Jumlah</div>
                 <div class="big-name">${esc(app.applicantName.toUpperCase())}</div>
                 <div class="big-amount">${formatRM(app.amount)}</div>
                 <div class="amount-words">Ringgit Malaysia: ${esc(numberToMalayRinggit(app.amount))}</div>
               </div>`
            : `<div class="alert alert-info">
                 <strong>Pemohon:</strong> ${esc(app.applicantName)} | <strong>Jumlah:</strong> ${formatRM(app.amount)} (${esc(numberToMalayRinggit(app.amount))})<br>
                 <strong>Program:</strong> ${esc(app.description)}
               </div>`
        }
        ${viewerHtml}
        <hr style="border:none;border-top:1px solid var(--border);margin:16px 0;">
        <div class="grid-2">
          <div>
            <label style="display:block;font-size:0.82rem;font-weight:700;margin-bottom:6px;">
              Tandatangan &amp; Cop Digital Baucer (${isTreasurer ? "Bendahari MUAFAKAT" : "Setiausaha / AJK MUAFAKAT"})
            </label>
            <div class="sig-wrap">
              <canvas id="rev-sig-canvas" class="sig-canvas" width="320" height="110"></canvas>
            </div>
            <div style="margin-top:6px;">
              <button class="btn btn-outline btn-sm" id="rev-sig-clear" type="button">Padam Tandatangan</button>
            </div>
          </div>
          <div class="form-group">
            <label>Sebab Penolakan (Wajib jika Tidak Lulus / Pulangkan ke Pemohon)</label>
            <textarea id="rev-reason" rows="4" placeholder="Contoh: Sila kemaskini sebut harga pembekal atau butiran bajet pada kertas kerja."></textarea>
          </div>
        </div>
      `,
      `
        <button class="btn btn-outline" id="btn-rev-voucher" type="button">Pratonton Baucer Draf</button>
        <button class="btn btn-danger" id="btn-rev-reject" type="button">Tidak Lulus (Pulangkan ke Pemohon)</button>
        <button class="btn btn-success" id="btn-rev-approve" type="button">Lulus &amp; Cop pada Baucer</button>
      `
    );

    const pad = initSignaturePad("rev-sig-canvas", "rev-sig-clear");

    document.getElementById("btn-rev-voucher").addEventListener("click", () => {
      openVoucherModal(app.id);
    });

    document.getElementById("btn-rev-approve").addEventListener("click", async () => {
      const today = Store.todayISO();
      const sigData = pad ? pad.toDataUrl() : "";
      await runWithLoader("Sedang menyimpan cop baucer & mengemaskini Google Sheets...", async () => {
        if (isTreasurer) {
          app.approvals.treasurer = {
            name: user.name,
            date: today,
            sig: sigData,
            stamp: "DISEDIAKAN & DISEMAK BENDAHARI",
          };
          app.status = STATUS.PENDING_APPROVER;
          app.history.push({ at: today, actor: user.name, note: "Lulus semakan Bendahari & cop Baucer Draf." });
        } else {
          app.approvals.secretary = {
            name: user.name,
            date: today,
            sig: sigData,
            stamp: "DISEMAK & DISOKONG SETIAUSAHA",
          };
          app.status = STATUS.PENDING_TREASURER;
          app.history.push({ at: today, actor: user.name, note: "Lulus semakan Setiausaha & cop Baucer Draf." });
        }
        Store.persistState();
        await Store.syncToGas("upsertApplication", app);
      });
      showSuccessCountdown({
        title: "BERJAYA! Semakan & cop Baucer Draf telah disimpan.",
        message: isTreasurer
          ? "Permohonan kini diteruskan ke peringkat Pelulus."
          : "Permohonan kini diteruskan ke peringkat Bendahari.",
        buttonLabel: "Kembali ke Senarai",
        seconds: 3,
        onDone: () => renderAll(),
      });
    });

    document.getElementById("btn-rev-reject").addEventListener("click", async () => {
      const reason = document.getElementById("rev-reason").value.trim();
      if (!reason) {
        alert("Sila nyatakan sebab penolakan supaya pemohon tahu perkara yang perlu diperbaiki.");
        return;
      }
      const today = Store.todayISO();
      await runWithLoader("Sedang memulangkan permohonan ke Pemohon...", async () => {
        app.status = STATUS.RETURNED;
        app.returnReason = reason;
        app.history.push({
          at: today,
          actor: user.name,
          note: `Tidak lulus (${isTreasurer ? "Bendahari" : "Setiausaha"}): ${reason}`,
        });
        Store.persistState();
        await Store.syncToGas("upsertApplication", app);
      });
      showSuccessCountdown({
        title: "Permohonan Dipulangkan kepada Pemohon",
        message: "Sebab semakan semula telah direkodkan.",
        buttonLabel: "OK",
        seconds: 3,
        onDone: () => renderAll(),
      });
    });
  }

  async function openApproverModal(appId) {
    const state = Store.getState();
    const app = state.applications.find((a) => a.id === appId);
    const user = Store.getCurrentUser();
    if (!app) return;

    const viewerHtml = await renderDocViewerSection(app, "proposal");

    openModal(
      `Kelulusan Pelulus & Cop Muka Akhir PDF — ${app.id}`,
      `
        <div class="alert alert-info">
          <strong>Pemohon:</strong> ${esc(app.applicantName)} | <strong>Jumlah:</strong> ${formatRM(app.amount)} (${esc(numberToMalayRinggit(app.amount))})<br>
          <strong>Program:</strong> ${esc(app.description)}
        </div>
        ${viewerHtml}
        <hr style="border:none;border-top:1px solid var(--border);margin:16px 0;">
        <div class="grid-2">
          <div>
            <label style="display:block;font-size:0.82rem;font-weight:700;margin-bottom:6px;">
              Tandatangan Digital Pelulus (Akan dicop pada muka akhir PDF Kertas Kerja &amp; Baucer)
            </label>
            <div class="sig-wrap">
              <canvas id="apr-sig-canvas" class="sig-canvas" width="320" height="110"></canvas>
            </div>
            <div style="margin-top:6px;">
              <button class="btn btn-outline btn-sm" id="apr-sig-clear" type="button">Padam Tandatangan</button>
            </div>
          </div>
          <div class="form-group">
            <label>Catatan / Sebab Kelulusan atau Penolakan (Dicop pada muka akhir PDF)</label>
            <textarea id="apr-reason" rows="4" placeholder="Contoh: Diluluskan mengikut peruntukan MUAFAKAT. (Wajib diisi jika Tidak Lulus)"></textarea>
          </div>
        </div>
      `,
      `
        <button class="btn btn-outline" id="btn-apr-voucher" type="button">Pratonton Baucer Draf</button>
        <button class="btn btn-danger" id="btn-apr-reject" type="button">Tidak Lulus &amp; Cop Muka Akhir PDF</button>
        <button class="btn btn-success" id="btn-apr-approve" type="button">Luluskan &amp; Cop Muka Akhir PDF + Baucer</button>
      `
    );

    const pad = initSignaturePad("apr-sig-canvas", "apr-sig-clear");

    document.getElementById("btn-apr-voucher").addEventListener("click", () => {
      openVoucherModal(app.id);
    });

    async function handleDecision(approved) {
      const reason = document.getElementById("apr-reason").value.trim();
      if (!approved && !reason) {
        alert("Sila nyatakan sebab kegagalan/penolakan untuk dicop pada muka akhir kertas kerja.");
        return;
      }

      const today = Store.todayISO();
      const sigData = pad ? pad.toDataUrl() : "";

      await runWithLoader(
        "Sedang mengecop muka akhir PDF & menyimpan keputusan ke Google Drive...",
        async () => {
          const propFile = await Store.getFileBlob(app.files.proposalId);
          if (propFile && propFile.dataUrl && window.PDFLib) {
            try {
              const stampedDataUrl = await window.PdfTools.stampLastPageOfPdf(propFile.dataUrl, {
                approved,
                date: Store.formatDateMY(today),
                approverName: user.name,
                reason: reason || (approved ? "Permohonan peruntukan diluluskan." : ""),
                signatureDataUrl: sigData,
              });
              const newId = `file-prop-stamped-${Date.now()}`;
              const stampedName = `COP_${propFile.name || "Kertas_Kerja.pdf"}`;
              await Store.saveFileBlob(newId, {
                name: stampedName,
                mime: "application/pdf",
                dataUrl: stampedDataUrl,
              });
              const up = await Store.syncToGas("uploadFile", {
                fileName: stampedName,
                mime: "application/pdf",
                dataUrl: stampedDataUrl,
              });
              app.files.proposalId = newId;
              app.fileUrls = app.fileUrls || {};
              if (up && up.fileId) {
                app.fileUrls.proposal = `https://drive.google.com/file/d/${up.fileId}/preview`;
              }
            } catch (err) {
              alert("Amaran cop PDF: " + err.message);
            }
          }

          if (approved) {
            app.approvals.approver = {
              name: user.name,
              date: today,
              sig: sigData,
              stamp: "DILULUSKAN YDP MUAFAKAT",
              note: reason || "Diluluskan",
            };
            app.status = STATUS.APPROVED_WAIT_CHEQUE;
            app.history.push({
              at: today,
              actor: user.name,
              note: "Diluluskan oleh Pelulus (cop muka akhir PDF & Baucer).",
            });
          } else {
            app.status = STATUS.RETURNED;
            app.returnReason = reason;
            app.history.push({
              at: today,
              actor: user.name,
              note: `Tidak diluluskan oleh Pelulus (cop muka akhir PDF): ${reason}`,
            });
          }

          Store.persistState();
          await Store.syncToGas("upsertApplication", app);
        }
      );

      showSuccessCountdown({
        title: approved
          ? "TAHNIAH! Permohonan diluluskan & muka akhir PDF telah dicop."
          : "Permohonan telah dicop TIDAK DILULUSKAN & dipulangkan.",
        message: approved
          ? "Bendahari kini boleh mengeluarkan cek dan baucer rasmi."
          : "Pemohon boleh menyemak PDF yang dicop dan menghantar semula.",
        buttonLabel: "Kembali ke Senarai",
        seconds: 3,
        onDone: () => renderAll(),
      });
    }

    document.getElementById("btn-apr-approve").addEventListener("click", () => handleDecision(true));
    document.getElementById("btn-apr-reject").addEventListener("click", () => handleDecision(false));
  }

  async function openIssueChequeModal(appId) {
    const state = Store.getState();
    const app = state.applications.find((a) => a.id === appId);
    const user = Store.getCurrentUser();
    if (!app) return;

    const viewerHtml = await renderDocViewerSection(app, "proposal");

    openModal(
      `Pengeluaran Cek & Baucer — ${app.id}`,
      `
        <div class="treasurer-verify-box">
          <div class="label">Semakan Terakhir Sebelum Menulis Cek</div>
          <div class="big-name">${esc(app.applicantName.toUpperCase())}</div>
          <div class="big-amount">${formatRM(app.amount)}</div>
          <div class="amount-words">Ringgit Malaysia: ${esc(numberToMalayRinggit(app.amount))}</div>
        </div>
        ${viewerHtml}
        <hr style="border:none;border-top:1px solid var(--border);margin:16px 0;">
        <form id="cheque-form" class="form-grid">
          <div class="form-group">
            <label>No. Cek</label>
            <input type="text" id="chq-no" required placeholder="Contoh: MBB-884215">
          </div>
          <div class="form-group">
            <label>Tarikh Cek Dikeluarkan (Cheque Issued)</label>
            <input type="date" id="chq-date" required value="${Store.todayISO()}">
          </div>
          <div class="form-group full">
            <label>Muat Naik Scan Cek (PDF atau Imej PNG/JPG)</label>
            <input type="file" id="chq-file" accept="application/pdf,image/*" required>
          </div>
        </form>
      `,
      `
        <button class="btn btn-outline" id="btn-chq-voucher" type="button">Pratonton Baucer</button>
        <button class="btn btn-success" id="btn-chq-submit" type="button">Simpan Cek, Keluarkan Baucer &amp; Jana Baris Kuning</button>
      `
    );

    document.getElementById("btn-chq-voucher").addEventListener("click", () => {
      openVoucherModal(app.id);
    });

    document.getElementById("btn-chq-submit").addEventListener("click", async () => {
      const chqNo = document.getElementById("chq-no").value.trim();
      const chqDate = document.getElementById("chq-date").value;
      const chqInput = document.getElementById("chq-file");

      if (!chqNo || !chqDate || !chqInput.files[0]) {
        alert("Sila lengkapkan No. Cek, Tarikh Cek Dikeluarkan, dan muat naik fail Scan Cek.");
        return;
      }

      await runWithLoader("Sedang memuat naik scan cek & menjana baris kuning Cash Outflow...", async () => {
        const fileObj = await readFileAsDataUrl(chqInput.files[0]);
        const chequeScanId = `file-cheque-${Date.now()}`;
        await Store.saveFileBlob(chequeScanId, fileObj);
        const up = await Store.syncToGas("uploadFile", { fileName: fileObj.name, mime: fileObj.mime, dataUrl: fileObj.dataUrl });
        app.fileUrls = app.fileUrls || {};
        if (up && up.fileId) {
          app.fileUrls.cheque = `https://drive.google.com/file/d/${up.fileId}/preview`;
        }

        app.chequeNo = chqNo;
        app.chequeIssuedDate = chqDate;
        app.files.chequeScanId = chequeScanId;
        app.status = STATUS.CHEQUE_ISSUED;
        app.history.push({
          at: Store.todayISO(),
          actor: user.name,
          note: `Cek ${chqNo} dikeluarkan (${Store.formatDateMY(chqDate)}) & baris kuning Cash Outflow dijana.`,
        });

        const alreadyExists = state.cashflow.some((c) => c.applicationId === app.id);
        if (!alreadyExists) {
          state.cashflow.push({
            id: `CF-${Date.now()}`,
            applicationId: app.id,
            date: chqDate,
            chequeNo: chqNo,
            chequeIssuedDate: chqDate,
            description: app.description,
            beneficiaries: app.applicantName,
            category: app.category,
            inflow: 0,
            outflow: Number(app.amount),
            confirmed: false,
          });
        }

        Store.persistState();
        await Store.syncToGas("upsertApplication", app);
        await Store.syncToGas("syncCashflow", {
          rows: Store.computeCashflowRows().rows,
          openingBalance: state.settings.openingBalance,
        });
      });

      showSuccessCountdown({
        title: "BERJAYA! Cek telah dikeluarkan & baris kuning Aliran Kewangan dijana.",
        message: "Pemohon kini boleh muat turun cek, tandatangan baucer & hantar laporan.",
        detailsHtml: `<div><strong>No. Cek:</strong> ${esc(chqNo)} | <strong>Jumlah:</strong> ${formatRM(app.amount)}</div>`,
        buttonLabel: "Selesai",
        seconds: 4,
        onDone: () => renderAll(),
      });
    });
  }

  async function openPemohonReceiveReportModal(appId) {
    const app = Store.getState().applications.find((a) => a.id === appId);
    const user = Store.getCurrentUser();
    if (!app) return;

    const viewerHtml = await renderDocViewerSection(app, "cheque");

    openModal(
      `Penerimaan Cek & Muat Naik Laporan Akhir — ${app.id}`,
      `
        <div class="alert alert-info">
          <strong>No. Cek:</strong> ${esc(app.chequeNo)} | <strong>Tarikh Cek:</strong> ${esc(Store.formatDateMY(app.chequeIssuedDate))} | <strong>Jumlah:</strong> ${formatRM(app.amount)}
        </div>
        ${viewerHtml}
        <hr style="border:none;border-top:1px solid var(--border);margin:16px 0;">
        <div class="grid-2">
          <div>
            <label style="display:block;font-size:0.82rem;font-weight:700;margin-bottom:6px;">
              1. Cop &amp; Tandatangan Penerimaan Wang pada Baucer
            </label>
            <div class="sig-wrap">
              <canvas id="rec-sig-canvas" class="sig-canvas" width="320" height="110"></canvas>
            </div>
            <div style="margin-top:6px;">
              <button class="btn btn-outline btn-sm" id="rec-sig-clear" type="button">Padam Tandatangan</button>
            </div>
          </div>
          <div>
            <div class="form-group" style="margin-bottom:12px;">
              <label>2. Muat Naik Laporan Program (PDF) *</label>
              <input type="file" id="rep-prog-file" accept="application/pdf" required>
            </div>
            <div class="form-group">
              <label>3. Muat Naik Laporan Kewangan &amp; Bukti Resit Perbelanjaan (PDF) *</label>
              <input type="file" id="rep-fin-file" accept="application/pdf" required>
            </div>
          </div>
        </div>
      `,
      `
        <button class="btn btn-outline" id="btn-rec-voucher" type="button">Lihat Baucer</button>
        <button class="btn btn-success" id="btn-rec-submit" type="button">Sah Terima Wang &amp; Hantar Laporan</button>
      `
    );

    const pad = initSignaturePad("rec-sig-canvas", "rec-sig-clear");

    document.getElementById("btn-rec-voucher").addEventListener("click", () => {
      openVoucherModal(app.id);
    });

    document.getElementById("btn-rec-submit").addEventListener("click", async () => {
      const progInput = document.getElementById("rep-prog-file");
      const finInput = document.getElementById("rep-fin-file");
      if (!progInput.files[0] || !finInput.files[0]) {
        alert("Sila muat naik kedua-dua PDF: Laporan Program dan Laporan Kewangan + Resit.");
        return;
      }

      const today = Store.todayISO();
      await runWithLoader("Sedang memuat naik 2 laporan & mengesahkan penerimaan wang...", async () => {
        const progObj = await readFileAsDataUrl(progInput.files[0]);
        const finObj = await readFileAsDataUrl(finInput.files[0]);

        const progId = `file-rep-prog-${Date.now()}`;
        const finId = `file-rep-fin-${Date.now()}`;
        await Store.saveFileBlob(progId, progObj);
        await Store.saveFileBlob(finId, finObj);
        const upProg = await Store.syncToGas("uploadFile", { fileName: progObj.name, mime: progObj.mime, dataUrl: progObj.dataUrl });
        const upFin = await Store.syncToGas("uploadFile", { fileName: finObj.name, mime: finObj.mime, dataUrl: finObj.dataUrl });
        app.fileUrls = app.fileUrls || {};
        if (upProg && upProg.fileId) app.fileUrls.progReport = `https://drive.google.com/file/d/${upProg.fileId}/preview`;
        if (upFin && upFin.fileId) app.fileUrls.finReport = `https://drive.google.com/file/d/${upFin.fileId}/preview`;

        app.files.programReportId = progId;
        app.files.financeReportId = finId;
        app.approvals.receiver = {
          name: app.applicantName || user.name,
          date: today,
          sig: pad ? pad.toDataUrl() : "",
          stamp: "DITERIMA PEMOHON",
        };
        app.status = STATUS.PENDING_COMPLETION;
        app.history.push({
          at: today,
          actor: app.applicantName || user.name,
          note: "Baucer penerimaan ditandatangani & 2 laporan akhir dimuat naik.",
        });

        Store.persistState();
        await Store.syncToGas("upsertApplication", app);
      });

      showSuccessCountdown({
        title: "TAHNIAH! Penerimaan baucer & kedua-dua laporan telah dihantar.",
        message: "Setiausaha akan menyemak laporan anda dan mengesahkan status SELESAI.",
        buttonLabel: "Kembali ke Senarai",
        seconds: 4,
        onDone: () => renderAll(),
      });
    });
  }

  async function openCompleteConfirmModal(appId) {
    const app = Store.getState().applications.find((a) => a.id === appId);
    const user = Store.getCurrentUser();
    if (!app) return;

    const viewerHtml = await renderDocViewerSection(app, "progReport");

    openModal(
      `Pengesahan Laporan Akhir (Setiausaha) — ${app.id}`,
      `
        <div class="alert alert-info">
          Semak <strong>Laporan Program</strong> dan <strong>Laporan Kewangan beserta Bukti Resit</strong> sebelum mengesahkan status <strong>SELESAI</strong>.
        </div>
        ${viewerHtml}
      `,
      `
        <button class="btn btn-outline" id="btn-comp-voucher" type="button">Lihat Baucer Lengkap</button>
        <button class="btn btn-success" id="btn-comp-confirm" type="button">Sahkan Laporan Lengkap &amp; SELESAI</button>
      `
    );

    document.getElementById("btn-comp-voucher").addEventListener("click", () => {
      openVoucherModal(app.id);
    });

    document.getElementById("btn-comp-confirm").addEventListener("click", async () => {
      const today = Store.todayISO();
      await runWithLoader("Sedang mengesahkan status SELESAI...", async () => {
        app.status = STATUS.COMPLETED;
        app.history.push({
          at: today,
          actor: user.name,
          note: "Laporan Program & Laporan Kewangan + Resit disemak. Status disahkan SELESAI oleh Setiausaha.",
        });
        Store.persistState();
        await Store.syncToGas("upsertApplication", app);
      });
      showSuccessCountdown({
        title: "TAHNIAH! Permohonan ini telah disahkan SELESAI.",
        message: "Semua dokumen, baucer dan laporan akhir kini lengkap direkodkan.",
        buttonLabel: "Kembali ke Senarai",
        seconds: 3,
        onDone: () => renderAll(),
      });
    });
  }

  async function init() {
    Store.loadState();

    document.getElementById("btn-logout").addEventListener("click", () => {
      Store.logout();
      activeTab = "";
      authTab = "login";
      renderAll();
    });

    document.getElementById("modal-close-btn").addEventListener("click", closeModal);
    document.getElementById("modal-root").addEventListener("click", (e) => {
      if (e.target.id === "modal-root") closeModal();
    });

    renderAll();

    try {
      await Store.pullFromGas();
    } catch (_) {}
    await Store.ensureSeedPdfs();
    renderAll();
  }

  document.addEventListener("DOMContentLoaded", init);
})();
