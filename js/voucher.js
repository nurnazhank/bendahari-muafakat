/**
 * Penjana HTML rasmi mengikut templat Baucer Bayaran MUAFAKAT KPMBP.
 */
(function (global) {
  function esc(str) {
    return String(str || "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");
  }

  function renderSigBlock(info, defaultTitle) {
    if (!info) {
      return `
        <div style="min-height:46px;display:flex;align-items:center;justify-content:center;color:#94a3b8;font-size:10px;">
          (Belum ditandatangani)
        </div>
      `;
    }
    const imgHtml = info.sig
      ? `<img class="v-sig-img" src="${info.sig}" alt="Tandatangan">`
      : `<div style="font-style:italic;font-family:Georgia,serif;font-size:13px;padding:8px 0;">/tt/ ${esc(info.name)}</div>`;
    const stampHtml = info.stamp
      ? `<div class="v-stamp-pill">${esc(info.stamp)}</div>`
      : defaultTitle
      ? `<div class="v-stamp-pill">${esc(defaultTitle)}</div>`
      : "";
    return `${imgHtml}${stampHtml}`;
  }

  function renderVoucherHtml(app) {
    const { splitRmSen, numberToMalayRinggit } = global.MalayCurrency;
    const { formatDateMY } = global.MuafakatStore;
    const amt = splitRmSen(app.amount);
    const words = numberToMalayRinggit(app.amount);
    const sec = app.approvals && app.approvals.secretary;
    const tre = app.approvals && app.approvals.treasurer;
    const apr = app.approvals && app.approvals.approver;
    const rec = app.approvals && app.approvals.receiver;

    return `
      <div class="voucher-paper" id="printable-voucher">
        <div class="voucher-logo">
          <img src="assets/logo-muafakat.png" alt="Logo MUAFAKAT" onerror="this.style.display='none'">
        </div>

        <table class="voucher-table">
          <tr>
            <td colspan="2" class="v-center v-bold" style="width:68%;font-size:13px;line-height:1.4;">
              BAUCER BAYARAN MUAFAKAT<br>
              KOLEJ PROFESIONAL MARA BANDAR PENAWAR<br>
              JOHOR.
            </td>
            <td class="v-center v-bold" style="width:32%;font-size:11px;">
              TARIKH BAUCER/<br>CEK/TRANSAKSI
            </td>
          </tr>
          <tr>
            <td colspan="2" class="v-center v-bold">BAYARAN KEPADA</td>
            <td rowspan="2" style="vertical-align:top;font-size:11px;line-height:1.8;">
              <div><strong>TARIKH BAUCER:</strong> ${esc(formatDateMY(app.voucherDate))}</div>
              <div><strong>NO. CEK:</strong> ${esc(app.chequeNo || "-")}</div>
              <div><strong>TARIKH CEK:</strong> ${esc(app.chequeIssuedDate ? formatDateMY(app.chequeIssuedDate) : "-")}</div>
            </td>
          </tr>
          <tr>
            <td colspan="2" style="vertical-align:top;line-height:1.7;min-height:70px;">
              <div><strong>Nama &nbsp;&nbsp;:</strong> ${esc(String(app.applicantName || "").toUpperCase())}</div>
              <div><strong>Alamat :</strong> ${esc(app.applicantAddress || "-")}</div>
            </td>
          </tr>
          <tr>
            <td colspan="3" class="v-center v-bold">KERANA BAYARAN</td>
          </tr>
          <tr>
            <td class="v-center v-bold" style="width:68%;">KETERANGAN</td>
            <td class="v-center v-bold" style="width:16%;">RM</td>
            <td class="v-center v-bold" style="width:16%;">SEN</td>
          </tr>
          <tr>
            <td style="height:68px;vertical-align:top;">
              <div>${esc(app.description)}</div>
              <div style="margin-top:6px;font-size:11px;color:#333;">
                Jenis Sumbangan: <strong>${esc(app.category)}</strong> | Ruj: ${esc(app.id)}
              </div>
            </td>
            <td class="v-right" style="vertical-align:top;font-weight:700;">${esc(amt.rm)}</td>
            <td class="v-center" style="vertical-align:top;font-weight:700;">${esc(amt.sen)}</td>
          </tr>
          <tr>
            <td class="v-center v-bold">JUMLAH KESELURUHAN</td>
            <td class="v-right v-bold">${esc(amt.rm)}</td>
            <td class="v-center v-bold">${esc(amt.sen)}</td>
          </tr>
          <tr>
            <td colspan="3" class="v-bold" style="padding:8px;">
              Ringgit Malaysia: ${esc(words)}
            </td>
          </tr>
        </table>

        <table class="voucher-table" style="border-top:none;">
          <tr>
            <td class="v-center v-bold" style="width:50%;">PENGESAHAN PERMOHONAN</td>
            <td class="v-center v-bold" style="width:50%;">PERAKUAN PENERIMAAN BAYARAN</td>
          </tr>
          <tr>
            <td style="vertical-align:top;height:130px;">
              <div>Adalah disahkan bahawa permohonan peruntukan diluluskan.</div>
              <div style="margin-top:10px;text-align:center;">
                ${renderSigBlock(apr, "DILULUSKAN")}
              </div>
              <div style="margin-top:6px;border-top:1px dotted #000;padding-top:4px;text-align:center;font-size:11px;">
                Tandatangan YDP MUAFAKAT<br>/PENGARAH/TIMB PENGARAH
              </div>
            </td>
            <td style="vertical-align:top;height:130px;">
              <div>Saya mengaku menerima bayaran seperti yang tersebut di atas.</div>
              <div style="margin-top:10px;text-align:center;">
                ${renderSigBlock(rec, "DITERIMA")}
              </div>
              <div style="margin-top:6px;border-top:1px dotted #000;padding-top:4px;text-align:center;font-size:11px;">
                Tandatangan Penerima
                ${rec ? `<br><span>${esc(rec.name)} (${esc(formatDateMY(rec.date))})</span>` : ""}
              </div>
            </td>
          </tr>
          <tr>
            <td colspan="2" class="v-center v-bold">UNTUK KEGUNAAN PEJABAT BAYARAN</td>
          </tr>
        </table>

        <table class="voucher-table" style="border-top:none;">
          <tr>
            <td style="width:16%;"></td>
            <td class="v-center v-bold" style="width:28%;">DISEDIAKAN<br>(BENDAHARI MUAFAKAT)</td>
            <td class="v-center v-bold" style="width:28%;">DISEMAK<br>(TIMB PENGARAH /AJK MUAFAKAT)</td>
            <td class="v-center v-bold" style="width:28%;">DILULUSKAN<br>(YDP MUAFAKAT)</td>
          </tr>
          <tr>
            <td class="v-bold" style="font-size:10px;">TANDATANGAN</td>
            <td class="v-center">${renderSigBlock(tre, "BENDAHARI")}</td>
            <td class="v-center">${renderSigBlock(sec, "SETIAUSAHA / AJK")}</td>
            <td class="v-center">${renderSigBlock(apr, "PELULUS / YDP")}</td>
          </tr>
          <tr>
            <td class="v-bold" style="font-size:10px;">NAMA</td>
            <td class="v-center">${esc(tre ? tre.name : "")}</td>
            <td class="v-center">${esc(sec ? sec.name : "")}</td>
            <td class="v-center">${esc(apr ? apr.name : "")}</td>
          </tr>
          <tr>
            <td class="v-bold" style="font-size:10px;">TARIKH</td>
            <td class="v-center">${esc(tre ? formatDateMY(tre.date) : "")}</td>
            <td class="v-center">${esc(sec ? formatDateMY(sec.date) : "")}</td>
            <td class="v-center">${esc(apr ? formatDateMY(apr.date) : "")}</td>
          </tr>
        </table>
      </div>
    `;
  }

  global.MuafakatVoucher = {
    renderVoucherHtml,
  };
})(window);
