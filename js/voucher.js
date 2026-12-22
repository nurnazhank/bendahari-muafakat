/**
 * Penjana Templat Baucer Bayaran Rasmi MUAFAKAT KPMBP
 * Header di-merge penuh tanpa kotak kecil Tarikh / No. Cek di sebelah kanan
 */
(function () {
  const Store = window.MuafakatStore;
  const { numberToMalayRinggit, formatRM } = window.MalayCurrency;

  function esc(str) {
    return String(str || "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");
  }

  function renderStampBox(label, approval, fallbackText) {
    if (approval) {
      return `
        <div class="v-stamp-box signed">
          <div class="v-stamp-role">${esc(label)}</div>
          <div class="v-stamp-title">${esc(approval.stamp || "DISAHKAN")}</div>
          ${
            approval.sig
              ? `<img src="${approval.sig}" alt="Tandatangan" class="v-sig-img">`
              : `<div class="v-sig-text">/s/ ${esc(approval.name)}</div>`
          }
          <div class="v-stamp-meta">${esc(approval.name)}<br>${esc(Store.formatDateMY(approval.date))}</div>
        </div>
      `;
    }
    return `
      <div class="v-stamp-box">
        <div class="v-stamp-role">${esc(label)}</div>
        <div class="v-stamp-placeholder">${esc(fallbackText || "Menunggu Cop / Tandatangan")}</div>
      </div>
    `;
  }

  function renderVoucherHtml(app) {
    const ap = app.approvals || {};
    const amountWords = numberToMalayRinggit(app.amount || 0);
    const isDraft = app.status !== Store.STATUS.COMPLETED && !app.chequeNo;

    return `
      <div class="voucher-sheet">
        <div class="v-logo-wrap">
          <img src="assets/logo-muafakat.png" alt="Logo MUAFAKAT" class="v-logo">
        </div>

        <table class="v-table">
          <thead>
            <tr>
              <th colspan="2" class="v-header-merged">
                <div class="v-main-title">BAUCER BAYARAN MUAFAKAT</div>
                <div class="v-sub-title">KOLEJ PROFESIONAL MARA BANDAR PENAWAR</div>
                <div class="v-sub-title">JOHOR.</div>
                <div class="v-doc-meta">
                  <span><strong>No. Rujukan:</strong> ${esc(app.id)}</span>
                  <span><strong>Status:</strong> ${esc(isDraft ? "DRAF" : app.status)}</span>
                </div>
              </th>
            </tr>
          </thead>
          <tbody>
            <tr>
              <td colspan="2" class="v-section-bar">BAYARAN KEPADA</td>
            </tr>
            <tr>
              <td colspan="2" class="v-payee-cell">
                <div><strong>Nama</strong>&nbsp;&nbsp;&nbsp;: ${esc((app.applicantName || "").toUpperCase())}</div>
                <div><strong>Alamat</strong> : ${esc(app.applicantAddress || "-")}</div>
              </td>
            </tr>
            <tr>
              <th style="width:65%;text-align:left;">KETERANGAN (JENIS SUMBANGAN &amp; PROGRAM)</th>
              <th style="width:35%;text-align:right;">JUMLAH (RM)</th>
            </tr>
            <tr>
              <td style="vertical-align:top;min-height:110px;">
                <div style="font-weight:700;margin-bottom:4px;">${esc(app.category || "")}</div>
                <div>${esc(app.description || "")}</div>
              </td>
              <td style="vertical-align:top;text-align:right;font-weight:700;font-size:1.05rem;">
                ${formatRM(app.amount || 0)}
              </td>
            </tr>
            <tr>
              <td colspan="2" class="v-words-row">
                <strong>RINGGIT MALAYSIA:</strong> ${esc(amountWords.toUpperCase())}
              </td>
            </tr>
          </tbody>
        </table>

        <div class="v-sign-grid">
          ${renderStampBox("DISEDIAKAN & DISEMAK (BENDAHARI)", ap.treasurer, "Menunggu Semakan Bendahari")}
          ${renderStampBox("DISOKONG (SETIAUSAHA)", ap.secretary, "Menunggu Semakan Setiausaha")}
          ${renderStampBox("DILULUSKAN (PELULUS)", ap.approver, "Menunggu Kelulusan Pelulus")}
          ${renderStampBox("DITERIMA OLEH (PEMOHON)", ap.receiver, "Menunggu Penerimaan Cek")}
        </div>
      </div>
    `;
  }

  window.MuafakatVoucher = { renderVoucherHtml };
})();
