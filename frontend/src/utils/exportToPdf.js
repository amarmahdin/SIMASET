import jsPDF from 'jspdf';
import autoTable from 'jspdf-autotable';
import { apiUrl } from './apiBase';

// Format currency to RP. 30.000
const formatCurrency = (value) => {
  if (value === null || value === undefined || value === '') return '-';
  const number = Number(value);
  if (Number.isNaN(number)) return value;
  // Format: RP. 30.000 (tanpa desimal jika bulat)
  const rounded = Math.round(number);
  const formatted = rounded.toString().replace(/\B(?=(\d{3})+(?!\d))/g, '.');
  return `RP. ${formatted}`;
};

export const exportToPdf = async ({
  title = 'Laporan',
  columns = [],
  data = [],
  filename = 'laporan.pdf',
}) => {
  if (!Array.isArray(data) || data.length === 0) {
    alert('Tidak ada data yang dapat diekspor.');
    return;
  }

  // Fetch letterhead settings from API
  let letterheadSettings = {
    company_name: 'PT MALAKA UTAMA',
    address: 'Alamat Perusahaan',
    phone: '+00 0000 0000',
    email: 'email@contoh.com',
    website: 'www.contoh.com',
    logo_url: '/assets/logo.jpg',
  };

  try {
    const settingsResponse = await fetch(apiUrl('/letterhead-settings'), {
      credentials: 'include',
    });
    if (settingsResponse.ok) {
      const settingsResult = await settingsResponse.json();
      if (settingsResult.success && settingsResult.data) {
        letterheadSettings = settingsResult.data;
      }
    }
  } catch (error) {
    console.warn('Failed to fetch letterhead settings, using defaults:', error);
  }

  const doc = new jsPDF('p', 'pt', 'a4');
  const theme = '#1B5E20'; // hijau

  // Header dengan logo + identitas
  const startX = 40;
  let cursorY = 40;
  const logoPath = letterheadSettings.logo_url || '/assets/logo.jpg';

  // Load logo as base64 first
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
      doc.addImage(logoData, 'JPEG', startX, cursorY, 60, 60);
    } catch {
      // jika gagal load logo, biarkan saja
    }
  }

  doc.setTextColor(theme);
  doc.setFontSize(16);
  doc.setFont('helvetica', 'bold');
  doc.text(letterheadSettings.company_name || 'PT MALAKA UTAMA', startX + 80, cursorY + 20);

  doc.setFontSize(11);
  doc.setFont('helvetica', 'normal');
  doc.setTextColor('#333333');
  doc.text(letterheadSettings.address || 'Alamat Perusahaan', startX + 80, cursorY + 36);

  doc.setFontSize(10);
  const contactInfo = `${letterheadSettings.phone || '+00 0000 0000'}  |  ${letterheadSettings.email || 'email@contoh.com'}  |  ${letterheadSettings.website || 'www.contoh.com'}`;
  doc.text(contactInfo, startX + 80, cursorY + 52);

  // Garis pemisah
  doc.setDrawColor(theme);
  doc.setLineWidth(1);
  doc.line(startX, cursorY + 72, doc.internal.pageSize.getWidth() - startX, cursorY + 72);

  cursorY += 96;

  // Judul laporan
  doc.setTextColor('#000000');
  doc.setFontSize(14);
  doc.setFont('helvetica', 'bold');
  doc.text(title, startX, cursorY);
  cursorY += 14;

  // Table data (mendukung struktur {label/key} maupun {header/dataKey})
  const tableColumns = columns.map((c, idx) => ({
    header: c.header || c.label || `Kolom ${idx + 1}`,
    dataKey: c.dataKey || c.key || idx,
  }));
  
  // Check if this is a reimburse export (has amount or approved_amount columns)
  const isReimburseExport = tableColumns.some(
    (c) => 
      c.dataKey === 'amount' || 
      c.dataKey === 'approved_amount' || 
      c.dataKey === 'diff' ||
      c.header?.toLowerCase().includes('diajukan') ||
      c.header?.toLowerCase().includes('disetujui') ||
      c.header?.toLowerCase().includes('selisih')
  );

  autoTable(doc, {
    startY: cursorY + 6,
    head: [tableColumns.map((c) => c.header)],
    body: data.map((row, idx) =>
      tableColumns.map((c) => {
        const valueByDataKey = row[c.dataKey];
        const valueByKey = row[c.key];
        let v =
          c.dataKey === '__no' || c.key === '__no'
            ? idx + 1
            : valueByDataKey !== undefined
            ? valueByDataKey
            : valueByKey;
        
        // Format currency for reimburse exports
        if (isReimburseExport && (c.dataKey === 'amount' || c.dataKey === 'approved_amount' || c.dataKey === 'diff')) {
          v = formatCurrency(v);
        } else if (v === null || v === undefined || v === '') {
          v = '-';
        }
        
        return v;
      }),
    ),
    styles: { fontSize: 9, cellPadding: 6 },
    headStyles: {
      fillColor: theme,
      textColor: '#FFFFFF',
    },
    alternateRowStyles: { fillColor: '#F7F7F7' },
    tableLineColor: '#DDDDDD',
    tableLineWidth: 0.5,
  });

  doc.save(filename);
};


