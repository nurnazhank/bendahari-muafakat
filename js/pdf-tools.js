/**
 * Utiliti PDF untuk Sistem Bendahari MUAFAKAT KPMBP.
 * Menggunakan pdf-lib untuk:
 * 1) Mengecop keputusan Pelulus terus pada muka akhir PDF Kertas Kerja / Surat Permohonan.
 * 2) Menjana PDF contoh sebenar bagi rekod demo supaya pratonton & cop boleh diuji terus.
 */
(function (global) {
  function dataUrlToUint8Array(dataUrl) {
    const base64 = dataUrl.includes(",") ? dataUrl.split(",")[1] : dataUrl;
    const binary = atob(base64);
    const bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i++) {
      bytes[i] = binary.charCodeAt(i);
    }
    return bytes;
  }

  function uint8ArrayToDataUrl(bytes, mime = "application/pdf") {
    let binary = "";
    const chunkSize = 0x8000;
    for (let i = 0; i < bytes.length; i += chunkSize) {
      const slice = bytes.subarray(i, i + chunkSize);
      binary += String.fromCharCode.apply(null, slice);
    }
    return `data:${mime};base64,${btoa(binary)}`;
  }

  function wrapLines(text, maxChars) {
    const words = String(text || "-").trim().split(/\s+/);
    const lines = [];
    let current = "";
    for (const word of words) {
      const candidate = current ? `${current} ${word}` : word;
      if (candidate.length > maxChars && current) {
        lines.push(current);
        current = word;
      } else {
        current = candidate;
      }
    }
    if (current) lines.push(current);
    return lines.slice(0, 4);
  }

  /**
   * Cop keputusan Pelulus pada halaman terakhir PDF Kertas Kerja.
   */
  async function stampLastPageOfPdf(pdfDataUrl, options) {
    if (!global.PDFLib) {
      throw new Error(
        "Pustaka pdf-lib belum dimuatkan (semak sambungan internet)."
      );
    }

    const { PDFDocument, StandardFonts, rgb } = global.PDFLib;
    const existingBytes = dataUrlToUint8Array(pdfDataUrl);
    const pdfDoc = await PDFDocument.load(existingBytes);
    const pages = pdfDoc.getPages();
    if (!pages.length) {
      throw new Error("Fail PDF tidak mempunyai halaman.");
    }

    const lastPage = pages[pages.length - 1];
    const { width } = lastPage.getSize();
    const fontBold = await pdfDoc.embedFont(StandardFonts.HelveticaBold);
    const fontRegular = await pdfDoc.embedFont(StandardFonts.Helvetica);

    const isApproved = options.approved === true;
    const accent = isApproved ? rgb(0.05, 0.45, 0.25) : rgb(0.75, 0.12, 0.16);
    const bgTint = isApproved ? rgb(0.94, 0.99, 0.96) : rgb(0.99, 0.94, 0.94);

    const boxW = Math.min(285, width - 48);
    const boxH = 152;
    const x = Math.max(24, width - boxW - 24);
    const y = 24;

    lastPage.drawRectangle({
      x,
      y,
      width: boxW,
      height: boxH,
      color: bgTint,
      borderColor: accent,
      borderWidth: 2,
      opacity: 0.96,
    });

    lastPage.drawRectangle({
      x,
      y: y + boxH - 26,
      width: boxW,
      height: 26,
      color: accent,
    });

    lastPage.drawText(
      isApproved ? "COP KELULUSAN MUAFAKAT KPMBP" : "COP PENOLAKAN MUAFAKAT KPMBP",
      {
        x: x + 10,
        y: y + boxH - 17,
        size: 9.5,
        font: fontBold,
        color: rgb(1, 1, 1),
      }
    );

    const statusLabel = isApproved ? "STATUS: DILULUSKAN" : "STATUS: TIDAK DILULUSKAN";
    lastPage.drawText(statusLabel, {
      x: x + 10,
      y: y + boxH - 42,
      size: 10.5,
      font: fontBold,
      color: accent,
    });

    lastPage.drawText(`Tarikh: ${options.date || "-"}`, {
      x: x + 10,
      y: y + boxH - 56,
      size: 8.5,
      font: fontRegular,
      color: rgb(0.15, 0.18, 0.22),
    });

    lastPage.drawText(`Pelulus: ${String(options.approverName || "-").slice(0, 38)}`, {
      x: x + 10,
      y: y + boxH - 69,
      size: 8.5,
      font: fontRegular,
      color: rgb(0.15, 0.18, 0.22),
    });

    const reasonLines = wrapLines(`Catatan: ${options.reason || "Tiada catatan"}`, 44);
    reasonLines.forEach((line, idx) => {
      lastPage.drawText(line, {
        x: x + 10,
        y: y + boxH - 83 - idx * 10,
        size: 8,
        font: fontRegular,
        color: rgb(0.2, 0.22, 0.25),
      });
    });

    if (options.signatureDataUrl && options.signatureDataUrl.startsWith("data:image/png")) {
      try {
        const sigBytes = dataUrlToUint8Array(options.signatureDataUrl);
        const sigImg = await pdfDoc.embedPng(sigBytes);
        const dims = sigImg.scaleToFit(105, 34);
        lastPage.drawImage(sigImg, {
          x: x + boxW - dims.width - 12,
          y: y + 8,
          width: dims.width,
          height: dims.height,
        });
      } catch (_) {
        // Ignore invalid PNG signature gracefully
      }
    }

    lastPage.drawText("Tandatangan Digital Pelulus", {
      x: x + 10,
      y: y + 12,
      size: 7.5,
      font: fontBold,
      color: rgb(0.35, 0.4, 0.45),
    });

    const outBytes = await pdfDoc.save();
    return uint8ArrayToDataUrl(outBytes, "application/pdf");
  }

  /**
   * Menjana PDF contoh ringkas untuk data demo supaya pengguna dapat menguji
   * pratonton PDF & cop muka akhir tanpa perlu muat naik fail manual dahulu.
   */
  async function createSamplePdfDataUrl(title, lines) {
    if (!global.PDFLib) return null;
    const { PDFDocument, StandardFonts, rgb } = global.PDFLib;
    const doc = await PDFDocument.create();
    const page1 = doc.addPage([595, 842]);
    const page2 = doc.addPage([595, 842]);
    const bold = await doc.embedFont(StandardFonts.HelveticaBold);
    const reg = await doc.embedFont(StandardFonts.Helvetica);

    page1.drawText("MUAFAKAT CAWANGAN KPM BANDAR PENAWAR", {
      x: 50,
      y: 780,
      size: 13,
      font: bold,
      color: rgb(0.1, 0.22, 0.42),
    });
    page1.drawText(String(title || "DOKUMEN PERMOHONAN"), {
      x: 50,
      y: 752,
      size: 15,
      font: bold,
      color: rgb(0.1, 0.1, 0.12),
    });

    (lines || []).forEach((line, i) => {
      page1.drawText(String(line), {
        x: 50,
        y: 710 - i * 20,
        size: 11,
        font: reg,
        color: rgb(0.2, 0.22, 0.26),
      });
    });

    page2.drawText("HALAMAN TERAKHIR - PENGESAHAN & KELULUSAN", {
      x: 50,
      y: 780,
      size: 13,
      font: bold,
      color: rgb(0.1, 0.22, 0.42),
    });
    page2.drawText(
      "Ruangan di bahagian bawah kanan halaman ini dikhaskan untuk cop kelulusan Pelulus MUAFAKAT.",
      {
        x: 50,
        y: 745,
        size: 10.5,
        font: reg,
        color: rgb(0.28, 0.3, 0.34),
      }
    );

    const bytes = await doc.save();
    return uint8ArrayToDataUrl(bytes, "application/pdf");
  }

  global.PdfTools = {
    stampLastPageOfPdf,
    createSamplePdfDataUrl,
  };
})(window);
