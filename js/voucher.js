/**
 * Penjana Templat Baucer Bayaran Rasmi MUAFAKAT KPMBP
 * Memulihkan reka bentuk baucer asal & menggabungkan header atas tanpa kotak kanan.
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
        <div class="stamp-box signed">
          <div class="stamp-role">${esc(label)}</div>
          <div class="stamp-title">${esc(approval.stamp || "DISAHKAN")}</div>
          ${
            approval.sig
              ? `<img src="${approval.sig}" alt="Tandatangan" class="sig-img">`
              : `<div class="sig-text">/s/ ${esc(approval.name)}</div>`
          }
          <div class="stamp-meta">${esc(approval.name)}<br>${esc(Store.formatDateMY(approval.date))}</div>
        </div>
      `;
    }
    return `
      <div class="stamp-box">
        <div class="stamp-role">${esc(label)}</div>
        <div class="stamp-placeholder">${esc(fallbackText || "Menunggu Cop / Tandatangan")}</div>
      </div>
    `;
  }

  function renderVoucherHtml(app) {
    const ap = app.approvals || {};
    const amountWords = numberToMalayRinggit(app.amount || 0);
    const isDraft = app.status !== Store.STATUS.COMPLETED && !app.chequeNo;

    return `
      <div class="voucher-box">
        <div class="voucher-logo-row" style="text-align:center;margin-bottom:10px;">
          <img src="assets/logo-muafakat.png" alt="Logo MUAFAKAT" class="voucher-logo" style="max-height:76px;width:auto;">
        </div>

        <table class="voucher-table" style="width:100%;border-collapse:collapse;">
          <thead>
            <tr>
              <th colspan="2" style="text-align:center;padding:12px 14px;border:1px solid #111827;line-height:1.45;">
                <div style="font-size:1rem;font-weight:800;">BAUCER BAYARAN MUAFAKAT</div>
                <div style="font-size:0.95rem;font-weight:700;">KOLEJ PROFESIONAL MARA BANDAR PENAWAR, JOHOR</div>
              </th>
            </tr>
          </thead>
          <tbody>
            <tr>
              <td colspan="2" style="text-align:center;font-weight:700;padding:8px;border:1px solid #111827;">
                BAYARAN KEPADA
              </td>
            </tr>
            <tr>
              <td colspan="2" style="padding:10px 12px;border:1px solid #111827;line-height:1.6;">
                <div><strong>Nama</strong>&nbsp;&nbsp;&nbsp;: ${esc((app.applicantName || "").toUpperCase())}</div>
                <div><strong>Alamat</strong> : ${esc(app.applicantAddress || "-")}</div>
              </td>
            </tr>
            <tr>
              <th style="width:72%;text-align:left;padding:8px 12px;border:1px solid #111827;">KETERANGAN</th>
              <th style="width:28%;text-align:right;padding:8px 12px;border:1px solid #111827;">JUMLAH (RM)</th>
            </tr>
            <tr>
              <td style="padding:12px;border:1px solid #111827;vertical-align:top;min-height:90px;">
                <div style="font-weight:700;margin-bottom:4px;">${esc(app.category || "")}</div>
                <div>${esc(app.description || "")}</div>
              </td>
              <td style="padding:12px;border:1px solid #111827;vertical-align:top;text-align:right;font-weight:700;">
                ${formatRM(app.amount || 0)}
              </td>
            </tr>
            <tr>
              <td colspan="2" style="padding:9px 12px;border:1px solid #111827;font-weight:700;">
                RINGGIT MALAYSIA: ${esc(amountWords.toUpperCase())}
              </td>
            </tr>
          </tbody>
        </table>

        <div class="voucher-footer-note" style="margin-top:8px;font-size:0.78rem;color:#475569;display:flex;justify-content:space-between;flex-wrap:wrap;gap:8px;">
          <span><strong>Rujukan:</strong> ${esc(app.id)} (${esc(isDraft ? "Draf" : app.status)})</span>
          <span><strong>Tarikh Baucer:</strong> ${esc(Store.formatDateMY(app.voucherDate || app.createdDate))}</span>
          ${app.chequeNo ? `<span><strong>No. Cek:</strong> ${esc(app.chequeNo)} (${esc(Store.formatDateMY(app.chequeIssuedDate))})</span>` : ""}
        </div>

        <div class="voucher-signatures" style="display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:10px;margin-top:12px;">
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
