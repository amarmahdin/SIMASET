import jsPDF from "jspdf";
import { formatDateIndonesia, formatDateTimeIndonesiaFull } from "./dateFormat";
import { apiUrl } from "./apiBase";

/**
 * Generate "Surat Pengajuan Peminjaman Kendaraan Dinas" PDF with letterhead.
 * @param {Object} params
 * @param {string} params.driverName
 * @param {string} params.employeeName
 * @param {string} params.destination
 * @param {string} params.purpose
 * @param {string} params.unitKendaraan
 * @param {string} params.nomorPolisi
 * @param {string|Date} params.borrowedAtPlan
 * @param {string|Date} params.returnedAtPlan
 * @param {string|Date} params.createdAt
 * @param {string} params.nomorSurat
 * @param {string} params.status
 * @param {string} params.uuid - UUID pengajuan untuk QR code
 */
export const generateSuratPengajuanPdf = async ({
  driverName = "-",
  employeeName = "-",
  destination = "-",
  purpose = "-",
  unitKendaraan = "-",
  nomorPolisi = "-",
  borrowedAtPlan = "-",
  returnedAtPlan = "-",
  createdAt = "-",
  nomorSurat = "-",
  status = "-",
  uuid = "-",
}) => {
  // Fetch letterhead settings from API
  let letterheadSettings = {
    company_name: "PT MALAKA UTAMA",
    address: "Alamat Perusahaan",
    phone: "+00 0000 0000",
    email: "email@contoh.com",
    website: "www.contoh.com",
    logo_url: "/assets/logo.jpg",
  };

  try {
    const settingsResponse = await fetch(apiUrl("/letterhead-settings"), {
      credentials: "include",
    });
    if (settingsResponse.ok) {
      const settingsResult = await settingsResponse.json();
      if (settingsResult.success && settingsResult.data) {
        letterheadSettings = settingsResult.data;
      }
    }
  } catch (error) {
    console.warn("Failed to fetch letterhead settings, using defaults:", error);
  }

  const doc = new jsPDF("p", "pt", "a4");
  const startX = 40;
  let cursorY = 40;
  const logoPath = letterheadSettings.logo_url || "/assets/logo.jpg";

  // Header / Kop - Load logo as base64 first
  let logoData = null;
  try {
    const response = await fetch(logoPath);
    if (response.ok) {
      const blob = await response.blob();
      logoData = await new Promise((resolve, reject) => {
        const reader = new FileReader();
        reader.onloadend = () => resolve(reader.result);
        reader.onerror = reject;
        reader.readAsDataURL(blob);
      });
    }
  } catch {
    // If fetch fails, try direct path
    try {
      logoData = logoPath;
    } catch {
      // Continue without logo if all methods fail
    }
  }

  // Add logo if available
  if (logoData) {
    try {
      doc.addImage(logoData, "JPEG", startX, cursorY, 60, 60);
    } catch {
      // ignore if logo not found
    }
  }
  doc.setTextColor("#1B5E20");
  doc.setFontSize(16);
  doc.setFont("helvetica", "bold");
  doc.text(letterheadSettings.company_name || "PT MALAKA UTAMA", startX + 80, cursorY + 20);
  doc.setFontSize(11);
  doc.setFont("helvetica", "normal");
  doc.setTextColor("#333333");
  doc.text(letterheadSettings.address || "Alamat Perusahaan", startX + 80, cursorY + 36);
  doc.setFontSize(10);
  const contactInfo = `${letterheadSettings.phone || "+00 0000 0000"}  |  ${letterheadSettings.email || "email@contoh.com"}  |  ${letterheadSettings.website || "www.contoh.com"}`;
  doc.text(contactInfo, startX + 80, cursorY + 52);
  doc.setDrawColor("#1B5E20");
  doc.setLineWidth(1);
  doc.line(startX, cursorY + 72, doc.internal.pageSize.getWidth() - startX, cursorY + 72);
  cursorY += 96;

  const formattedBorrowed =
    borrowedAtPlan && borrowedAtPlan !== "-"
      ? formatDateTimeIndonesiaFull(borrowedAtPlan)
      : "-";
  const formattedReturned =
    returnedAtPlan && returnedAtPlan !== "-"
      ? formatDateTimeIndonesiaFull(returnedAtPlan)
      : "-";

  // Format tanggal pengajuan: "Bandung, 25 Oktober 2026" (berdasarkan tanggal pembuatan pengajuan)
  const formatDateWithCity = (dateString) => {
    if (!dateString || dateString === "-" || dateString === null || dateString === undefined) {
      return "-";
    }
    try {
      // Handle Date object
      const date = dateString instanceof Date ? dateString : new Date(dateString);
      if (isNaN(date.getTime())) {
        console.warn('Invalid date:', dateString);
        return "-";
      }
      
      const months = [
        'Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni',
        'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember'
      ];
      
      const day = date.getDate();
      const month = months[date.getMonth()];
      const year = date.getFullYear();
      
      return `Jakarta, ${day} ${month} ${year}`;
    } catch (error) {
      console.error('Error formatting date:', error, dateString);
      return "-";
    }
  };

  // Use createdAt, fallback to borrowedAtPlan if createdAt is not available
  const dateForTanggalPengajuan = (createdAt && createdAt !== "-" && createdAt !== null && createdAt !== undefined) 
    ? createdAt 
    : (borrowedAtPlan && borrowedAtPlan !== "-" && borrowedAtPlan !== null && borrowedAtPlan !== undefined)
    ? borrowedAtPlan
    : "-";
  
  const formattedTanggalPengajuan = formatDateWithCity(dateForTanggalPengajuan);

  // Judul surat (center)
  doc.setFontSize(13);
  doc.setFont("helvetica", "bold");
  const pageWidth = doc.internal.pageSize.getWidth();
  doc.text("SURAT PENGAJUAN PEMINJAMAN KENDARAAN DINAS", pageWidth / 2, cursorY, { align: "center" });
  cursorY += 18;

  // Tanggal Pengajuan (kanan)
  doc.setFontSize(10);
  doc.setFont("helvetica", "bold");
  doc.text(`Tanggal Pengajuan: ${formattedTanggalPengajuan}`, pageWidth - startX, cursorY, { align: "right" });
  cursorY += 18;

  doc.text("Kepada Yth,", startX, cursorY);
  cursorY += 14;
  const hrdText = `HRD ${letterheadSettings.company_name || "PT MALAKA UTAMA"}`;
  doc.text(hrdText, startX, cursorY);
  cursorY += 18;

  doc.setFont("helvetica", "normal");
  doc.text("Dengan hormat,", startX, cursorY);
  cursorY += 14;
  const pembuka =
    "Bersama surat ini, kami bermaksud mengajukan permohonan peminjaman kendaraan operasional perusahaan untuk menunjang kegiatan kedinasan dengan rincian sebagai berikut:";
  const pembukaWrapped = doc.splitTextToSize(pembuka, doc.internal.pageSize.getWidth() - startX * 2);
  doc.text(pembukaWrapped, startX, cursorY);
  cursorY += pembukaWrapped.length * 14 + 6;

  // Detail informasi (tanpa bullet point)
  doc.setFont("helvetica", "bold");
  const bullets = [
    `Nama Peminjam (Employee): ${employeeName}`,
    `Pengendara (Driver): ${driverName}`,
    `Tujuan Perjalanan: ${destination}`,
    `Keperluan: ${purpose}`,
    `Unit Kendaraan: ${unitKendaraan}`,
    `Nomor Polisi: ${nomorPolisi}`,
  ];
  bullets.forEach((txt) => {
    const wrapped = doc.splitTextToSize(txt, doc.internal.pageSize.getWidth() - startX * 2);
    doc.text(wrapped[0], startX, cursorY);
    if (wrapped.length > 1) {
      for (let i = 1; i < wrapped.length; i++) {
        doc.text(wrapped[i], startX, cursorY + i * 12);
      }
    }
    cursorY += wrapped.length * 12 + 4;
  });

  cursorY += 6;
  doc.text("Jadwal Penggunaan:", startX, cursorY);
  cursorY += 14;
  const jadwal = [
    `Waktu Pengambilan: ${formattedBorrowed}`,
    `Waktu Pengembalian: ${formattedReturned}`,
  ];
  jadwal.forEach((txt) => {
    const wrapped = doc.splitTextToSize(txt, doc.internal.pageSize.getWidth() - startX * 2);
    doc.text(wrapped[0], startX, cursorY);
    if (wrapped.length > 1) {
      for (let i = 1; i < wrapped.length; i++) {
        doc.text(wrapped[i], startX, cursorY + i * 12);
      }
    }
    cursorY += wrapped.length * 12 + 4;
  });

  cursorY += 8;
  doc.setFont("helvetica", "normal");
  const penutup1 =
    "Demikian permohonan ini kami sampaikan. Kami berkomitmen untuk menjaga kondisi kendaraan dengan baik dan mematuhi aturan lalu lintas yang berlaku. Mohon kiranya dapat diproses sesuai dengan prosedur operasional yang ada.";
  const penutup2 = "Atas perhatian dan kerja samanya, kami ucapkan terima kasih.";
  [penutup1, penutup2].forEach((txt) => {
    const wrapped = doc.splitTextToSize(txt, doc.internal.pageSize.getWidth() - startX * 2);
    doc.text(wrapped, startX, cursorY);
    cursorY += wrapped.length * 14 + 6;
  });

  // Signature (kanan). Tanda tangan oleh employee yang mengajukan.
  cursorY += 14;
  const sigX = startX + 350;
  
  // Generate QR Code dengan UUID (jika tersedia)
  let qrCodeImage = null;
  let qrSize = 50;
  if (uuid && uuid !== "-") {
    try {
      // Dynamic import untuk qrcode - menggunakan async import dengan fallback
      let QRCode;
      try {
        const qrcodeModule = await import("qrcode");
        QRCode = qrcodeModule.default || qrcodeModule;
      } catch (importError) {
        console.warn("QRCode library not available, skipping QR code generation:", importError);
        QRCode = null;
      }

      if (QRCode && typeof QRCode.toDataURL === "function") {
        // Generate URL verifikasi - menggunakan base URL dari window atau fallback
        const getBaseUrl = () => {
          if (typeof window !== 'undefined' && window.location) {
            return window.location.origin;
          }
          // Fallback untuk production (sesuaikan dengan domain Anda)
          return 'https://malakautama.my.id';
        };
        
        const verifyUrl = `${getBaseUrl()}/verify/pengajuan/${uuid}`;
        
        qrCodeImage = await QRCode.toDataURL(verifyUrl, {
          width: 60,
          margin: 1,
          color: {
            dark: "#000000",
            light: "#FFFFFF",
          },
        });
      }
    } catch (error) {
      console.error("Error generating QR code:", error);
      // Continue tanpa QR code jika error
    }
  }
  
  // Layout vertikal: "Hormat Kami," -> QR Code -> Nama -> Status
  doc.setFont("helvetica", "normal");
  doc.text("Hormat Kami,", sigX, cursorY, { align: "left" });
  cursorY += 20;
  
  // Tambahkan QR code di tengah antara "Hormat Kami" dan nama
  if (qrCodeImage) {
    doc.addImage(qrCodeImage, "PNG", sigX, cursorY, qrSize, qrSize);
    cursorY += qrSize + 15; // Spasi setelah QR code
  } else {
    cursorY += 15; // Jika tidak ada QR code, langsung lanjut
  }
  
  // Nama employee
  doc.setFont("helvetica", "bold");
  doc.text(employeeName !== "-" ? employeeName : driverName, sigX, cursorY, { align: "left" });
  cursorY += 18;

  // Status
  doc.setFontSize(10);
  doc.setFont("helvetica", "normal");
  doc.text(`Status : ${status || "-"}`, sigX, cursorY, { align: "left" });

  // Generate filename: Surat_Pengajuan_(nama employee)_(tanggal pengajuan)_(jam menit detik)
  const sanitizeFilename = (str) => {
    if (!str || str === "-") return "Unknown";
    return str
      .toString()
      .replace(/\s+/g, "_") // Replace spaces with underscore
      .replace(/[^a-zA-Z0-9_]/g, "") // Remove special characters except underscore
      .substring(0, 50); // Limit length
  };

  // Get date and time from createdAt or current time
  const dateForFilename = (createdAt && createdAt !== "-" && createdAt !== null && createdAt !== undefined)
    ? new Date(createdAt)
    : (borrowedAtPlan && borrowedAtPlan !== "-" && borrowedAtPlan !== null && borrowedAtPlan !== undefined)
    ? new Date(borrowedAtPlan)
    : new Date();

  // Format tanggal: "20 Oktober 2025"
  const formatDateFilename = (date) => {
    const months = [
      'Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni',
      'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember'
    ];
    const day = date.getDate();
    const month = months[date.getMonth()];
    const year = date.getFullYear();
    return `${day}_${month}_${year}`; // Replace spaces with underscore for filename
  };

  // Format jam: "09:11:00"
  const formatTimeFilename = (date) => {
    const hours = String(date.getHours()).padStart(2, "0");
    const minutes = String(date.getMinutes()).padStart(2, "0");
    const seconds = String(date.getSeconds()).padStart(2, "0");
    return `${hours}:${minutes}:${seconds}`;
  };

  const namaEmployee = sanitizeFilename(employeeName !== "-" ? employeeName : driverName);
  const tanggalPengajuan = formatDateFilename(dateForFilename);
  const jamMenitDetik = formatTimeFilename(dateForFilename);
  
  const filename = `Surat_Pengajuan_${namaEmployee}_${tanggalPengajuan}_${jamMenitDetik}.pdf`;

  doc.save(filename);
};


