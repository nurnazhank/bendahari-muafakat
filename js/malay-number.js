/**
 * Tukar angka mata wang (RM) kepada ejaan penuh Bahasa Melayu.
 * Contoh:
 *   300    -> "TIGA RATUS SAHAJA"
 *   480    -> "EMPAT RATUS LAPAN PULUH SAHAJA"
 *   1250.5 -> "SERIBU DUA RATUS LIMA PULUH DAN LIMA PULUH SEN SAHAJA"
 */
(function (global) {
  const ONES = [
    "",
    "SATU",
    "DUA",
    "TIGA",
    "EMPAT",
    "LIMA",
    "ENAM",
    "TUJUH",
    "LAPAN",
    "SEMBILAN",
  ];

  function underThousandToWords(n) {
    const parts = [];
    const hundreds = Math.floor(n / 100);
    const rem = n % 100;

    if (hundreds === 1) {
      parts.push("SERATUS");
    } else if (hundreds > 1) {
      parts.push(`${ONES[hundreds]} RATUS`);
    }

    if (rem > 0) {
      if (rem < 10) {
        parts.push(ONES[rem]);
      } else if (rem === 10) {
        parts.push("SEPULUH");
      } else if (rem === 11) {
        parts.push("SEBELAS");
      } else if (rem < 20) {
        parts.push(`${ONES[rem % 10]} BELAS`);
      } else {
        const tens = Math.floor(rem / 10);
        const unit = rem % 10;
        parts.push(`${ONES[tens]} PULUH`);
        if (unit > 0) parts.push(ONES[unit]);
      }
    }

    return parts.join(" ");
  }

  function integerToMalayWords(num) {
    if (num === 0) return "KOSONG";
    const millions = Math.floor(num / 1000000);
    const thousands = Math.floor((num % 1000000) / 1000);
    const rest = num % 1000;
    const parts = [];

    if (millions === 1) {
      parts.push("SEJUTA");
    } else if (millions > 1) {
      parts.push(`${underThousandToWords(millions)} JUTA`);
    }

    if (thousands === 1) {
      parts.push("SERIBU");
    } else if (thousands > 1) {
      parts.push(`${underThousandToWords(thousands)} RIBU`);
    }

    if (rest > 0) {
      parts.push(underThousandToWords(rest));
    }

    return parts.join(" ").trim();
  }

  function numberToMalayRinggit(amount) {
    const parsed = Number(amount);
    if (!Number.isFinite(parsed) || parsed < 0) return "KOSONG SAHAJA";

    const totalSen = Math.round(parsed * 100);
    const ringgit = Math.floor(totalSen / 100);
    const sen = totalSen % 100;

    if (ringgit === 0 && sen === 0) return "KOSONG SAHAJA";

    if (sen === 0) {
      return `${integerToMalayWords(ringgit)} SAHAJA`;
    }

    if (ringgit === 0) {
      return `${underThousandToWords(sen)} SEN SAHAJA`;
    }

    return `${integerToMalayWords(ringgit)} RINGGIT DAN ${underThousandToWords(sen)} SEN SAHAJA`;
  }

  function splitRmSen(amount) {
    const parsed = Number(amount) || 0;
    const totalSen = Math.round(parsed * 100);
    const rm = Math.floor(totalSen / 100);
    const sen = totalSen % 100;
    return {
      rm: rm.toLocaleString("en-MY"),
      sen: String(sen).padStart(2, "0"),
    };
  }

  function formatRM(amount) {
    const parsed = Number(amount) || 0;
    return `RM ${parsed.toLocaleString("en-MY", {
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    })}`;
  }

  global.MalayCurrency = {
    numberToMalayRinggit,
    splitRmSen,
    formatRM,
  };
})(window);
