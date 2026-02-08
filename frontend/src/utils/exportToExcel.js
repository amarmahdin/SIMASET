import * as XLSX from 'xlsx';

const formatCurrency = (value) => {
  if (value === null || value === undefined || value === '') return '-';
  const number = Number(value);
  if (Number.isNaN(number)) return value;
  // Format: RP. 30.000 (tanpa desimal jika bulat)
  const rounded = Math.round(number);
  const formatted = rounded.toString().replace(/\B(?=(\d{3})+(?!\d))/g, '.');
  return `RP. ${formatted}`;
};


export const exportReimburseToExcel = ({
  data = [],
  filename = 'reimburse-report.xlsx',
  worksheetName = 'Reimburse',
}) => {
  if (!Array.isArray(data) || data.length === 0) {
    alert('Tidak ada data reimburse yang dapat diekspor.');
    return;
  }

  // Format date helper for full datetime
  const formatDateTime = (value) => {
    if (!value) return '-';
    const date = new Date(value);
    if (Number.isNaN(date.getTime())) return value;
    return date.toLocaleString('id-ID', {
      day: '2-digit',
      month: 'long',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    });
  };

  // Get source type label
  const getSourceTypeLabel = (sourceType) => {
    const type = (sourceType || "personal").toLowerCase();
    if (type === "company_wallet") return "Kas Perusahaan";
    if (type === "advance") return "Dana Advance";
    return "Uang Pribadi";
  };

  const rows = data.map((item, index) => {
    const driverName = item.driver_name || (item.trip && item.trip.driver?.name) || (item.driver && item.driver.name) || '-';
    const submitterName = item.submitter_name || driverName;
    const submitterRole = item.submitter_role || '-';
    const submitterDisplay = submitterName !== '-' && submitterRole !== '-' 
      ? `${submitterName} (${submitterRole})`
      : submitterName;
    
    const employeeName = item.employee_name ||
      item.borrower_name ||
      item.user_name ||
      (item.user && item.user.name) ||
      (item.employee && item.employee.name) ||
      (item.trip && (item.trip.user?.name || item.trip.employee?.name)) ||
      '-';
    
    const mobilDisplay = item.trip?.mobil
      ? `${item.trip.mobil.tipe || item.trip.mobil.nama || '-'} - ${item.trip.mobil.no_polisi || '-'}`
      : (item.mobil 
        ? `${item.mobil.tipe || item.mobil.nama || '-'} - ${item.mobil.no_polisi || '-'}`
        : (item.car_plate || item.no_polisi || item.mobil_no_polisi || '-'));
    
    const tujuan = item.trip?.destination || item.destination || item.trip?.purpose || item.purpose || '-';
    const tanggalPerjalanan = item.trip?.borrowed_at_plan || item.borrowed_at_plan || item.trip?.borrowed_at || '-';
    const tanggalPengeluaran = item.date || item.created_at || item.updated_at || '';
    const lokasiPengeluaran = item.fuel_station || item.expense_location || '-';
    
    const amount = parseFloat(item.amount || 0);
    const approvedAmount = parseFloat(item.approved_amount || 0);
    const selisih = item.status === 'approved' && approvedAmount > 0 && approvedAmount !== amount
      ? amount - approvedAmount
      : null;
    
    const isPersonalSource = (item.source_type || "personal").toLowerCase() === "personal";
    
    return {
      No: index + 1,
      'Pengemudi': driverName,
      'Yang Mengajukan': submitterDisplay,
      'Employee (Peminjam)': employeeName,
      'Mobil': mobilDisplay,
      'Tujuan': tujuan,
      'Tanggal Perjalanan': tanggalPerjalanan ? formatDateTime(tanggalPerjalanan) : '-',
      'Tanggal Pengeluaran': tanggalPengeluaran ? formatDateTime(tanggalPengeluaran) : '-',
      'Lokasi Pengeluaran': lokasiPengeluaran,
      'Deskripsi': item.description || '-',
      'Jumlah Diajukan': formatCurrency(item.amount),
      'Jumlah yang Disetujui': item.status === 'approved' && approvedAmount > 0 ? formatCurrency(approvedAmount) : '-',
      'Selisih': selisih !== null ? formatCurrency(selisih) : '-',
      'Alasan Pemotongan': item.partial_approval_reason || '-',
      'Sumber Dana': getSourceTypeLabel(item.source_type),
      'Nomor Rekening': isPersonalSource ? (item.account_number || '-') : '-',
      'Nama Bank': isPersonalSource ? (item.bank_name || '-') : '-',
      'Nama Pemilik Rekening': isPersonalSource ? (item.account_owner_name || '-') : '-',
      'Status': (item.status || '-').toUpperCase(),
      'Alasan Penolakan': item.rejection_reason || '-',
      'Tanggal Upload Bukti Transfer': item.transfer_proof_uploaded_at ? formatDateTime(item.transfer_proof_uploaded_at) : '-',
    };
  });

  const worksheet = XLSX.utils.json_to_sheet(rows);

  // Adjust column widths
  const columnWidths = [
    { wch: 5 },   // No
    { wch: 20 },  // Pengemudi
    { wch: 25 },  // Yang Mengajukan
    { wch: 25 },  // Employee (Peminjam)
    { wch: 30 },  // Mobil
    { wch: 25 },  // Tujuan
    { wch: 28 },  // Tanggal Perjalanan
    { wch: 28 },  // Tanggal Pengeluaran
    { wch: 25 },  // Lokasi Pengeluaran
    { wch: 35 },  // Deskripsi
    { wch: 18 },  // Jumlah Diajukan
    { wch: 20 },  // Jumlah yang Disetujui
    { wch: 18 },  // Selisih
    { wch: 30 },  // Alasan Pemotongan
    { wch: 18 },  // Sumber Dana
    { wch: 20 },  // Nomor Rekening
    { wch: 20 },  // Nama Bank
    { wch: 25 },  // Nama Pemilik Rekening
    { wch: 15 },  // Status
    { wch: 30 },  // Alasan Penolakan
    { wch: 28 },  // Tanggal Upload Bukti Transfer
  ];

  worksheet['!cols'] = columnWidths;

  const workbook = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(workbook, worksheet, worksheetName);
  XLSX.writeFile(workbook, filename);
};

export const exportReimburseSummaryToExcel = ({
  reimburses = [],
  totalRequested = 0,
  totalApproved = 0,
  approvalDate = null,
  tripInfo = {},
  filename = 'ringkasan-reimburse-trip.xlsx',
  worksheetName = 'Ringkasan Reimburse',
}) => {
  if (!Array.isArray(reimburses) || reimburses.length === 0) {
    alert('Tidak ada data reimburse yang dapat diekspor.');
    return;
  }

  // Format date helper
  const formatDate = (value) => {
    if (!value) return '-';
    const date = new Date(value);
    if (Number.isNaN(date.getTime())) return value;
    return date.toLocaleString('id-ID', {
      day: '2-digit',
      month: 'long',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    });
  };

  // Create rows for reimburses with all fields
  const rows = reimburses.map((item, index) => ({
    No: index + 1,
    'Description': item.description || '-',
    'Fuel Station': item.fuel_station || '-',
    'Amount Requested': formatCurrency(item.amount),
    'Amount Approved': formatCurrency(item.approved_amount || item.amount),
    'Date': formatDate(item.date || item.approvedAt || item.created_at),
    'Borrower': item.borrower_name || '-',
    'Driver': item.driver_name || '-',
    'Car Plate': item.car_plate || '-',
  }));

  // Add summary row
  rows.push({
    No: '',
    'Description': '',
    'Fuel Station': '',
    'Amount Requested': `Total yang Diajukan: ${formatCurrency(totalRequested)}`,
    'Amount Approved': `Total yang Disetujui: ${formatCurrency(totalApproved)}`,
    'Date': approvalDate ? `Disetujui: ${formatDate(approvalDate)}` : '',
    'Borrower': '',
    'Driver': '',
    'Car Plate': '',
  });

  // Add trip info if available
  if (tripInfo.destination || tripInfo.purpose || tripInfo.driver) {
    rows.push({ 
      No: '', 
      'Description': '', 
      'Fuel Station': '', 
      'Amount Requested': '', 
      'Amount Approved': '', 
      'Date': '', 
      'Borrower': '', 
      'Driver': '', 
      'Car Plate': '' 
    });
    if (tripInfo.destination) {
      rows.push({ 
        No: 'Tujuan', 
        'Description': tripInfo.destination, 
        'Fuel Station': '', 
        'Amount Requested': '', 
        'Amount Approved': '', 
        'Date': '', 
        'Borrower': '', 
        'Driver': '', 
        'Car Plate': '' 
      });
    }
    if (tripInfo.purpose) {
      rows.push({ 
        No: 'Keperluan', 
        'Description': tripInfo.purpose, 
        'Fuel Station': '', 
        'Amount Requested': '', 
        'Amount Approved': '', 
        'Date': '', 
        'Borrower': '', 
        'Driver': '', 
        'Car Plate': '' 
      });
    }
    if (tripInfo.driver) {
      rows.push({ 
        No: 'Pengemudi', 
        'Description': tripInfo.driver, 
        'Fuel Station': '', 
        'Amount Requested': '', 
        'Amount Approved': '', 
        'Date': '', 
        'Borrower': '', 
        'Driver': '', 
        'Car Plate': '' 
      });
    }
  }

  const worksheet = XLSX.utils.json_to_sheet(rows);

  // Adjust column widths
  const columnWidths = [
    { wch: 5 }, // No
    { wch: 35 }, // Description
    { wch: 25 }, // Fuel Station
    { wch: 20 }, // Amount Requested
    { wch: 20 }, // Amount Approved
    { wch: 28 }, // Date
    { wch: 25 }, // Borrower
    { wch: 25 }, // Driver
    { wch: 15 }, // Car Plate
  ];

  worksheet['!cols'] = columnWidths;

  const workbook = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(workbook, worksheet, worksheetName);
  XLSX.writeFile(workbook, filename);
};

// Format date untuk permintaan/pengajuan (dengan waktu)
const formatDateWithTime = (value) => {
  if (!value) return '-';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return value;
  return date.toLocaleString('id-ID', {
    day: '2-digit',
    month: 'long',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
};

// Format status untuk permintaan/pengajuan
const formatStatus = (status) => {
  if (!status) return '-';
  const statusLower = status.toLowerCase();
  if (statusLower === 'pending') return 'Pending';
  if (statusLower === 'approved') return 'Approved';
  if (statusLower === 'borrowed') return 'Borrowed';
  if (statusLower === 'returned') return 'Returned';
  if (statusLower === 'return_pending') return 'Return Pending';
  if (statusLower === 'rejected') return 'Rejected';
  return status.toUpperCase();
};

export const exportPermintaanToExcel = ({
  data = [],
  filename = 'permintaan-report.xlsx',
  worksheetName = 'Permintaan',
}) => {
  if (!Array.isArray(data) || data.length === 0) {
    alert('Tidak ada data permintaan yang dapat diekspor.');
    return;
  }

  const rows = data.map((item, index) => ({
    No: index + 1,
    Peminjam: item.user?.name || '-',
    'Nomor Polisi': item.mobil?.no_polisi || '-',
    'Rencana Pinjam': formatDateWithTime(item.borrowed_at_plan),
    'Rencana Kembali': formatDateWithTime(item.returned_at_plan),
    Status: formatStatus(item.status),
  }));

  const worksheet = XLSX.utils.json_to_sheet(rows);

  // Adjust column widths
  const columnWidths = [
    { wch: 5 }, // No
    { wch: 25 }, // Peminjam
    { wch: 15 }, // Nomor Polisi
    { wch: 30 }, // Rencana Pinjam
    { wch: 30 }, // Rencana Kembali
    { wch: 15 }, // Status
  ];

  worksheet['!cols'] = columnWidths;

  const workbook = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(workbook, worksheet, worksheetName);
  XLSX.writeFile(workbook, filename);
};

export const exportPengajuanToExcel = ({
  data = [],
  filename = 'pengajuan-report.xlsx',
  worksheetName = 'Pengajuan',
}) => {
  if (!Array.isArray(data) || data.length === 0) {
    alert('Tidak ada data pengajuan yang dapat diekspor.');
    return;
  }

  const rows = data.map((item, index) => ({
    No: index + 1,
    Peminjam: item.user?.name || '-',
    'Nomor Polisi': item.mobil?.no_polisi || '-',
    'Rencana Pinjam': formatDateWithTime(item.borrowed_at_plan),
    'Rencana Kembali': formatDateWithTime(item.returned_at_plan),
    Status: formatStatus(item.status),
  }));

  const worksheet = XLSX.utils.json_to_sheet(rows);

  // Adjust column widths
  const columnWidths = [
    { wch: 5 }, // No
    { wch: 25 }, // Peminjam
    { wch: 15 }, // Nomor Polisi
    { wch: 30 }, // Rencana Pinjam
    { wch: 30 }, // Rencana Kembali
    { wch: 15 }, // Status
  ];

  worksheet['!cols'] = columnWidths;

  const workbook = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(workbook, worksheet, worksheetName);
  XLSX.writeFile(workbook, filename);
};

export const exportDriverHistoryToExcel = ({
  data = [],
  filename = 'riwayat-driver-report.xlsx',
  worksheetName = 'Riwayat Driver',
}) => {
  if (!Array.isArray(data) || data.length === 0) {
    alert('Tidak ada data riwayat driver yang dapat diekspor.');
    return;
  }

  const rows = data.map((item, index) => ({
    No: index + 1,
    Peminjam: item.user?.name || '-',
    'Nomor Polisi': item.mobil?.no_polisi || '-',
    Tujuan: item.destination || item.purpose || '-',
    'Tanggal Pinjam': formatDateWithTime(item.borrowed_at),
    'Tanggal Kembali': formatDateWithTime(item.returned_at),
    Status: formatStatus(item.status),
  }));

  const worksheet = XLSX.utils.json_to_sheet(rows);

  // Adjust column widths
  const columnWidths = [
    { wch: 5 }, // No
    { wch: 25 }, // Peminjam
    { wch: 15 }, // Nomor Polisi
    { wch: 30 }, // Tujuan
    { wch: 30 }, // Tanggal Pinjam
    { wch: 30 }, // Tanggal Kembali
    { wch: 15 }, // Status
  ];

  worksheet['!cols'] = columnWidths;

  const workbook = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(workbook, worksheet, worksheetName);
  XLSX.writeFile(workbook, filename);
};

export default exportReimburseToExcel;

