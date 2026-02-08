import React, { useState, useEffect, useCallback } from "react";
import { apiUrl, API_BASE } from "../utils/apiBase";
import { useNavigate, useParams, useLocation } from "react-router-dom";
import {
  FaEdit,
  FaArrowLeft,
  FaUndo,
  FaFileExcel,
  FaFilePdf,
  FaChevronDown,
} from "react-icons/fa";
import { useSelector } from "react-redux";
import Layout from "../pages/Layout";
import { hasPermission } from "../utils/permissions";
import ReturnPopup from "./ReturnPopup";
import ConfirmModal from "./ConfirmModal";
import { formatDateIndonesia, formatDateTimeIndonesiaFull } from "../utils/dateFormat";
import { exportReimburseSummaryToExcel } from "../utils/exportToExcel";
import { exportToPdf } from "../utils/exportToPdf";
import { generateSuratPengajuanPdf } from "../utils/generateSuratPengajuanPdf";
import { uploadWithProgress } from "../utils/uploadWithProgress";

const Detailpengajuan = ({ onClose }) => {
  const { uuid } = useParams();
  const navigate = useNavigate();
  const location = useLocation();
  const { role, permissions } = useSelector((state) => state.auth);
  const [pengajuanData, setPengajuanData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [showReturnModal, setShowReturnModal] = useState(false);
  const [returnLoading, setReturnLoading] = useState(false);
  const [uploadProgress, setUploadProgress] = useState(0);
  const [reimburseTotal, setReimburseTotal] = useState(null);
  const [reimburseLoading, setReimburseLoading] = useState(false);
  
  // State untuk success modal
  const [showSuccessModal, setShowSuccessModal] = useState(false);
  const [successMessage, setSuccessMessage] = useState('');
  const [isExportDropdownOpen, setIsExportDropdownOpen] = useState(false);
  const exportDropdownRef = React.useRef(null);

  const adminRoles = ["Superadmin", "Administrator", "Human Resource Development"];

  const fetchPengajuanData = useCallback(async () => {
    try {
      setLoading(true);
      const response = await fetch(apiUrl(`/pengajuan/${uuid}`), {
        credentials: "include",
      });
      if (!response.ok) {
        if (response.status === 404) {
          throw new Error("Pengajuan tidak ditemukan");
        } else {
          throw new Error("Gagal mengambil data pengajuan");
        }
      }
      const data = await response.json();
      if (data.passengers && typeof data.passengers === 'string') {
        data.passengers = JSON.parse(data.passengers);
      }
      setPengajuanData(data);
    } catch (err) {
      setError(err.message);
      console.error("Error fetching pengajuan data:", err);
    } finally {
      setLoading(false);
    }
  }, [uuid]);

  useEffect(() => {
    fetchPengajuanData();
  }, [fetchPengajuanData]);

  // Fetch reimburse total when pengajuan data is loaded
  const fetchReimburseTotal = useCallback(async () => {
    if (!pengajuanData?.uuid) return;
    try {
      setReimburseLoading(true);
      const response = await fetch(apiUrl(`/trip/${pengajuanData.uuid}/reimburse-total`), {
        credentials: "include",
      });
      if (response.ok) {
        const data = await response.json();
        setReimburseTotal(data.data);
      }
    } catch (err) {
      console.error("Error fetching reimburse total:", err);
    } finally {
      setReimburseLoading(false);
    }
  }, [pengajuanData?.uuid]);

  useEffect(() => {
    fetchReimburseTotal();
  }, [fetchReimburseTotal]);

  const handleDownloadSuratPengajuan = async () => {
    if (!pengajuanData) return;
    await generateSuratPengajuanPdf({
      driverName:
        pengajuanData.driver?.name || pengajuanData.driver_name || "-",
      employeeName:
        pengajuanData.employee?.name ||
        pengajuanData.user?.name ||
        pengajuanData.borrower_name ||
        "-",
      destination: pengajuanData.destination || "-",
      purpose: pengajuanData.purpose || "-",
      unitKendaraan:
        pengajuanData.mobil?.nama ||
        pengajuanData.mobil?.tipe ||
        "-",
      nomorPolisi: pengajuanData.mobil?.no_polisi || "-",
      borrowedAtPlan: pengajuanData.borrowed_at_plan || "-",
      returnedAtPlan: pengajuanData.returned_at_plan || "-",
      createdAt: pengajuanData.created_at || "-",
      nomorSurat:
        pengajuanData.surat_nomor ||
        pengajuanData.nomor_surat ||
        pengajuanData.code ||
        pengajuanData.uuid ||
        "-",
      status: pengajuanData.status || "-",
      uuid: pengajuanData.uuid || "-",
    });
  };

  useEffect(() => {
    const handleClickOutside = (event) => {
      if (
        exportDropdownRef.current &&
        !exportDropdownRef.current.contains(event.target)
      ) {
        setIsExportDropdownOpen(false);
      }
    };
    if (isExportDropdownOpen) {
      document.addEventListener("mousedown", handleClickOutside);
    } else {
      document.removeEventListener("mousedown", handleClickOutside);
    }
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, [isExportDropdownOpen]);

  const handleEdit = () => {
    navigate(`/pengajuan/edit/${uuid}`);
  };

  const handleBack = () => {
    if (onClose) {
      onClose();
      return;
    }

    const fromPath = location.state?.from;
    if (fromPath) {
      navigate(fromPath, { replace: true });
      return;
    }

    // Default fallback based on role (Employee dashboard or general pengajuan list)
    if (role === 'Employee') {
      navigate('/dashboardemployee');
    } else {
      navigate('/pengajuan');
    }
  };

  const handleReturn = () => {
    setShowReturnModal(true);
  };

  const handleReturnSubmit = async (formData) => {
    setReturnLoading(true);
    setUploadProgress(0);
    try {
      const response = await uploadWithProgress(
        apiUrl(`/permintaan/${uuid}/return`),
        formData,
        {
          credentials: 'include',
          method: 'POST',
          onProgress: (percent) => {
            setUploadProgress(percent);
          },
        }
      );

      if (!response.ok) {
        // Handle 413 Payload Too Large error
        if (response.status === 413) {
          throw new Error(
            "Error 413: Ukuran file terlalu besar untuk server. " +
            "Masalah ini terjadi karena batasan nginx server yang perlu diperbesar. " +
            "Silakan hubungi administrator untuk memperbesar 'client_max_body_size' di konfigurasi nginx, " +
            "atau kurangi ukuran/jumlah video yang diupload."
          );
        }
        
        // Try to parse error response
        let errorData;
        try {
          errorData = await response.json();
        } catch (parseError) {
          // If response is not JSON (might be HTML error page)
          const text = await response.text();
          if (response.status === 413) {
            throw new Error(
              "Ukuran file terlalu besar. Silakan kurangi jumlah atau ukuran video/foto yang diupload."
            );
          }
          throw new Error(`Server error (${response.status}): ${text.substring(0, 100)}`);
        }
        
        throw new Error(errorData.msg || 'Gagal mengirim permintaan pengembalian');
      }

      const result = await response.json();
      setShowReturnModal(false);
      
      // Set success message dan tampilkan modal
      if (result.is_late) {
        setSuccessMessage('Permintaan pengembalian terlambat berhasil dikirim ke Koordinator Mobil');
      } else {
        setSuccessMessage('Permintaan pengembalian berhasil dikirim ke Koordinator Mobil');
      }
      setShowSuccessModal(true);
      
      fetchPengajuanData();
    } catch (err) {
      console.error('Error returning request:', err);
      alert(err.message || 'Gagal mengirim permintaan pengembalian');
    } finally {
      setReturnLoading(false);
      setUploadProgress(0);
    }
  };

  // Always render - use conditional rendering in JSX instead of early return
  // This ensures hooks are always called with the same number every render
  return (
    <Layout>
      {loading ? (
        <div className="bg-white rounded-[8px] min-h-screen p-6">
          <div className="text-center py-8">
            <div className="inline-block animate-spin rounded-full h-8 w-8 border-b-2 border-[#2671D9]"></div>
            <p className="mt-2 text-gray-600">Memuat data pengajuan...</p>
          </div>
        </div>
      ) : error ? (
        <div className="bg-white rounded-[8px] min-h-screen p-6">
          <div className="bg-red-100 border border-red-400 text-red-700 px-4 py-3 rounded mb-4">
            Error: {error}
          </div>
        </div>
      ) : !pengajuanData ? (
        <div className="bg-white rounded-[8px] min-h-screen p-6">
          <div className="text-center py-8 text-gray-500">
            Data pengajuan tidak ditemukan
          </div>
        </div>
      ) : !hasPermission(permissions, 'my detail request', role) ? (
        <div className="bg-white rounded-[8px] min-h-screen p-6">
          <div className="text-center py-8">
            <h1 className="text-2xl font-bold text-gray-800 mb-4">Akses Ditolak</h1>
            <p className="text-gray-600">Anda tidak memiliki izin untuk melihat detail pengajuan.</p>
          </div>
        </div>
      ) : (
        <div className="bg-white rounded-[8px] min-h-screen">
        {/* Header with Action Buttons */}
        <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center p-4 border-b border-[#E5E7E9] border-w-[10px] gap-4">
          <div className="flex-1">
              <div className="flex items-center gap-2">
                <div className="w-[6px] h-[28px] bg-[#1F5AAD]"></div>
                <h1 className="font-bold text-xl text-[#333333]">
                  Detail Pengajuan
                </h1>
                {pengajuanData?.status?.toLowerCase() === "approved" && (
                  <span className="px-3 py-1 rounded-full text-xs font-semibold bg-[#E2FCF3] border border-[#8ADFC3] text-[#0EA976]">
                    Approved
                  </span>
                )}
              </div>
              <h1 className="text-[#9C9C9C] mt-1">Detail Pengajuan Mobil</h1>
          </div>
          <div className="flex flex-wrap gap-2">
            {role !== 'Employee' && (
              <button
                onClick={handleEdit}
                className="flex items-center bg-[#FF9800] hover:bg-[#F57C00] text-white font-bold text-xs px-3 py-2 rounded focus:outline-none focus:shadow-outline cursor-pointer transition-colors"
              >
                <FaEdit className="mr-2" />
                Edit
              </button>
            )}
            {pengajuanData?.status === 'borrowed' && (
              <button
                onClick={handleReturn}
                className="flex items-center bg-green-600 hover:bg-green-700 text-white font-bold text-xs px-3 py-2 rounded focus:outline-none focus:shadow-outline cursor-pointer transition-colors"
              >
                <FaUndo className="mr-2" />
                Return
              </button>
            )}
            {(adminRoles.includes(role) || role === 'Employee' || role === 'Driver') && (
              <button
                onClick={handleDownloadSuratPengajuan}
                className="flex items-center bg-[#1B5E20] hover:bg-[#145a16] text-white font-bold text-xs px-3 py-2 rounded focus:outline-none focus:shadow-outline cursor-pointer transition-colors"
              >
                <FaFilePdf className="mr-2" />
                Surat Pengajuan
              </button>
            )}
            <button
              onClick={handleBack}
              className="flex items-center bg-[#2671D9] hover:bg-[#1F5AAD] text-white font-bold py-2 px-3 text-xs rounded focus:outline-none focus:shadow-outline cursor-pointer transition-colors"
            >
              <FaArrowLeft className="mr-2" />
              Kembali
            </button>
          </div>
        </div>

        <div className="p-4 sm:p-6 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4 sm:gap-6">
          {/* Left: Mobil Photo */}
          <div className="flex flex-col">
            <div className="border border-gray-200 rounded-md p-4">
              <div className="relative w-[250px] h-[250px] mx-auto mb-3">
                {pengajuanData.mobil?.url ? (
                  <img
                    src={pengajuanData.mobil.url}
                    alt={pengajuanData.mobil.tipe}
                    className="w-[250px] h-[250px] object-contain object-center rounded"
                  />
                ) : (
                  <div className="w-[250px] h-[250px] bg-[#5D4E6D] rounded flex items-center justify-center text-white font-bold text-6xl">
                    {pengajuanData.mobil?.tipe ? pengajuanData.mobil.tipe.charAt(0).toUpperCase() : "M"}
                  </div>
                )}
              </div>
            </div>
          </div>

          {/* Center: Details */}
          <div className="flex-1">
            <div className="space-y-4">
              <div className="flex border-b border-gray-300 pb-2">
                <label className="block text-[#6B7FBD] text-sm font-semibold w-32">Mobil</label>
                <p className="text-gray-800 font-medium">{pengajuanData.mobil?.tipe || "-"} - {pengajuanData.mobil?.no_polisi || "-"} - {pengajuanData.mobil?.kapasitas_kursi || "-"} kursi</p>
              </div>
              <div className="flex border-b border-gray-300 pb-2">
                <label className="block text-[#6B7FBD] text-sm font-semibold w-32">Waktu Pinjam</label>
                <p className="text-gray-800 font-medium">{pengajuanData.borrowed_at_plan ? formatDateTimeIndonesiaFull(pengajuanData.borrowed_at_plan) : "-"}</p>
              </div>
              <div className="flex border-b border-gray-300 pb-2">
                <label className="block text-[#6B7FBD] text-sm font-semibold w-32">Waktu Kembali</label>
                <p className="text-gray-800 font-medium">{pengajuanData.returned_at_plan ? formatDateTimeIndonesiaFull(pengajuanData.returned_at_plan) : "-"}</p>
              </div>
              <div className="flex border-b border-gray-300 pb-2">
                <label className="block text-[#6B7FBD] text-sm font-semibold w-32">Kode OTP</label>
                <p className="text-gray-800 font-medium">
                  {pengajuanData.otp_code ? (
                    <span className="font-mono bg-blue-100 px-2 py-1 rounded">{pengajuanData.otp_code}</span>
                  ) : (
                    "-"
                  )}
                </p>
              </div>
              <div className="flex border-b border-gray-300 pb-2">
                <label className="block text-[#6B7FBD] text-sm font-semibold w-32">OTP Expired</label>
                <p className="text-gray-800 font-medium">
                  {pengajuanData.otp_expired_at ? formatDateTimeIndonesiaFull(pengajuanData.otp_expired_at) : "-"}
                </p>
              </div>
              <div className="flex border-b border-gray-300 pb-2">
                <label className="block text-[#6B7FBD] text-sm font-semibold w-32 flex-shrink-0">Status</label>
                <span className={`px-2 py-1 rounded-full text-xs font-semibold ${
                  pengajuanData.status?.toLowerCase() === "pending"
                    ? "bg-[#FFF3E6] border border-[#FFD6AD] text-[#FF8000]"
                    : pengajuanData.status?.toLowerCase() === "borrowed"
                    ? "bg-[#FFE5E6] border border-[#FD8A8A] text-[#FF5656]"
                    : pengajuanData.status?.toLowerCase() === "returned"
                    ? "bg-[#E2FCF3] border border-[#8ADFC3] text-[#0EA976]"
                    : pengajuanData.status?.toLowerCase() === "approved"
                    ? "bg-[#E3F2FD] border border-[#90CAF9] text-[#1976D2]"
                    : pengajuanData.status?.toLowerCase() === "rejected"
                    ? "bg-[#FFE5E6] border border-[#FD8A8A] text-[#FF5656]"
                    : pengajuanData.status?.toLowerCase() === "return_pending"
                    ? "bg-[#FFF7D6] border border-[#FFDB00] text-[#FF9500]"
                    : "bg-gray-100 text-gray-800"
                }`}>
                  {pengajuanData.status?.toLowerCase() === "pending"
                    ? "Pending"
                    : pengajuanData.status?.toLowerCase() === "borrowed"
                    ? "Borrowed"
                    : pengajuanData.status?.toLowerCase() === "returned"
                    ? "Returned"
                    : pengajuanData.status?.toLowerCase() === "approved"
                    ? "Approved"
                    : pengajuanData.status?.toLowerCase() === "rejected"
                    ? "Rejected"
                    : pengajuanData.status?.toLowerCase() === "return_pending"
                    ? "Return Pending"
                    : pengajuanData.status || "-"}
                </span>
              </div>
              {pengajuanData.driver && (
                <div className="flex border-b border-gray-300 pb-2">
                  <label className="block text-[#6B7FBD] text-sm font-semibold w-32 flex-shrink-0">Pengemudi</label>
                  <p className="text-gray-800 font-medium flex-1">{pengajuanData.driver?.name || "-"}</p>
                </div>
              )}
              <div className="flex border-b border-gray-300 pb-2">
                <label className="block text-[#6B7FBD] text-sm font-semibold w-32 flex-shrink-0">Tujuan</label>
                <p className="text-gray-800 font-medium flex-1">{pengajuanData.destination || "-"}</p>
              </div>
              <div className="flex border-b border-gray-300 pb-2">
                <label className="block text-[#6B7FBD] text-sm font-semibold w-32 flex-shrink-0">Keperluan</label>
                <p className="text-gray-800 font-medium flex-1">{pengajuanData.purpose || "-"}</p>
              </div>
              {/* Total Reimburse - hanya muncul jika ada reimburse yang sudah approved */}
              {!reimburseLoading && reimburseTotal?.totalAmount > 0 && (
                <>
                  {/* Reimburse Summary Card - Tabel Only Layout */}
                  <div className="mt-6 bg-gradient-to-r from-blue-50 to-indigo-50 border border-blue-200 rounded-lg p-4 sm:p-6 shadow-sm">
                    <div className="flex justify-between items-center mb-4">
                      <h3 className="text-lg font-bold text-[#1F5AAD] flex items-center">
                        <svg className="w-5 h-5 mr-2" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 8c-1.657 0-3 .895-3 2s1.343 2 3 2 3 .895 3 2-1.343 2-3 2m0-8c1.11 0 2.08.402 2.599 1M12 8V7m0 1v8m0 0v1m0-1c-1.11 0-2.08-.402-2.599-1M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
                        </svg>
                        Ringkasan Reimburse
                      </h3>
                      {pengajuanData?.status?.toLowerCase() === 'returned' && (
                        <div className="relative" ref={exportDropdownRef}>
                          <button
                            onClick={() => setIsExportDropdownOpen(!isExportDropdownOpen)}
                            className="flex items-center space-x-1 bg-[#E6F4EA] text-[#1B5E20] px-3 py-2 rounded text-sm font-semibold hover:bg-[#C8E6C9] transition-colors cursor-pointer"
                          >
                            <FaFileExcel className="text-base" />
                            <span>Export</span>
                            <FaChevronDown className="text-xs" />
                          </button>
                          {isExportDropdownOpen && (
                            <div className="absolute right-0 mt-1 bg-white border border-gray-200 rounded shadow-md z-10 w-36">
                              <button
                                onClick={() => {
                                  // Helper to sanitize filename
                                  const sanitizeFilename = (str) => {
                                    if (!str || str === "-") return "Unknown";
                                    return str
                                      .toString()
                                      .replace(/\s+/g, "_")
                                      .replace(/[^a-zA-Z0-9_]/g, "")
                                      .substring(0, 50);
                                  };
                                  
                                  const employeeName = pengajuanData.employee?.name || pengajuanData.user?.name || pengajuanData.borrower_name || "Unknown";
                                  const driverName = pengajuanData.driver?.name || pengajuanData.driver_name || "Unknown";
                                  const nameToUse = employeeName !== "Unknown" ? employeeName : driverName;
                                  const sanitizedName = sanitizeFilename(nameToUse);
                                  const dateStr = new Date().toISOString().slice(0, 10);
                                  const filename = `Ringkasan_Reimburse_${sanitizedName}_${dateStr}.xlsx`;
                                  
                                  const totalRequested = reimburseTotal.reimburses.reduce((sum, r) => sum + (parseFloat(r.amount) || 0), 0);
                                  exportReimburseSummaryToExcel({
                                    reimburses: reimburseTotal.reimburses,
                                    totalRequested: totalRequested,
                                    totalApproved: reimburseTotal.totalAmount,
                                    approvalDate: reimburseTotal.latestApprovalDate,
                                    tripInfo: {
                                      destination: pengajuanData.destination,
                                      purpose: pengajuanData.purpose,
                                      driver: pengajuanData.driver?.name,
                                    },
                                    filename,
                                    worksheetName: 'Ringkasan Reimburse',
                                  });
                                  setIsExportDropdownOpen(false);
                                }}
                                className="w-full flex items-center px-3 py-2 text-sm hover:bg-gray-100"
                              >
                                <FaFileExcel className="mr-2 text-green-700" />
                                Excel
                              </button>
                              <button
                                onClick={async () => {
                                  // Format currency helper
                                  const formatCurrency = (value) => {
                                    if (value === null || value === undefined || value === '') return '-';
                                    const number = Number(value);
                                    if (Number.isNaN(number)) return value;
                                    const rounded = Math.round(number);
                                    const formatted = rounded.toString().replace(/\B(?=(\d{3})+(?!\d))/g, '.');
                                    return `RP. ${formatted}`;
                                  };

                                  const rows = reimburseTotal.reimburses.map((reimburse, idx) => ({
                                    __no: idx + 1,
                                    amount: formatCurrency(reimburse.amount),
                                    approved_amount: formatCurrency(reimburse.approved_amount || reimburse.amount),
                                    diff: formatCurrency(reimburse.amount - (reimburse.approved_amount || reimburse.amount)),
                                    reason: reimburse.partial_approval_reason || "-",
                                    fuel_station: reimburse.fuel_station || "-",
                                  }));
                                  const columns = [
                                    { label: "No", key: "__no" },
                                    { label: "Diajukan", key: "amount" },
                                    { label: "Disetujui", key: "approved_amount" },
                                    { label: "Selisih", key: "diff" },
                                    { label: "Alasan", key: "reason" },
                                    { label: "Lokasi", key: "fuel_station" },
                                  ];
                                  // Helper to sanitize filename
                                  const sanitizeFilename = (str) => {
                                    if (!str || str === "-") return "Unknown";
                                    return str
                                      .toString()
                                      .replace(/\s+/g, "_")
                                      .replace(/[^a-zA-Z0-9_]/g, "")
                                      .substring(0, 50);
                                  };
                                  
                                  const employeeName = pengajuanData.employee?.name || pengajuanData.user?.name || pengajuanData.borrower_name || "Unknown";
                                  const driverName = pengajuanData.driver?.name || pengajuanData.driver_name || "Unknown";
                                  const nameToUse = employeeName !== "Unknown" ? employeeName : driverName;
                                  const sanitizedName = sanitizeFilename(nameToUse);
                                  const dateStr = new Date().toISOString().slice(0, 10);
                                  
                                  await exportToPdf({
                                    title: "Ringkasan Reimburse",
                                    columns,
                                    data: rows,
                                    filename: `Ringkasan_Reimburse_${sanitizedName}_${dateStr}.pdf`,
                                  });
                                  setIsExportDropdownOpen(false);
                                }}
                                className="w-full flex items-center px-3 py-2 text-sm hover:bg-gray-100"
                              >
                                <FaFilePdf className="mr-2 text-red-600" />
                                PDF
                              </button>
                            </div>
                          )}
                        </div>
                      )}
                    </div>
                    
                    {/* Tabel Reimburse - All in One */}
                    {reimburseTotal?.reimburses && reimburseTotal.reimburses.length > 0 && (
                      <div className="bg-white rounded-lg border border-gray-200 shadow-sm overflow-hidden">
                        <div className="overflow-x-auto">
                          <table className="w-full min-w-[700px]">
                            <thead className="bg-gray-50">
                              <tr>
                                <th className="px-3 py-2 text-left text-xs font-semibold text-gray-600 whitespace-nowrap">No</th>
                                <th className="px-3 py-2 text-left text-xs font-semibold text-gray-600 whitespace-nowrap">Diajukan</th>
                                <th className="px-3 py-2 text-left text-xs font-semibold text-gray-600 whitespace-nowrap">Disetujui</th>
                                <th className="px-3 py-2 text-left text-xs font-semibold text-gray-600 whitespace-nowrap">Selisih</th>
                                <th className="px-3 py-2 text-left text-xs font-semibold text-gray-600 whitespace-nowrap">Alasan</th>
                                <th className="px-3 py-2 text-left text-xs font-semibold text-gray-600 whitespace-nowrap">Lokasi</th>
                              </tr>
                            </thead>
                            <tbody className="divide-y divide-gray-200">
                              {reimburseTotal.reimburses.map((reimburse, idx) => {
                                const isPartial = reimburse.approved_amount && reimburse.approved_amount !== reimburse.amount;
                                const difference = reimburse.amount - (reimburse.approved_amount || reimburse.amount);
                                return (
                                  <tr key={idx} className="hover:bg-gray-50 transition-colors">
                                    <td className="px-3 py-2 text-sm text-gray-600 whitespace-nowrap">{idx + 1}</td>
                                    <td className="px-3 py-2 text-sm font-semibold text-gray-800 whitespace-nowrap">
                                      Rp {reimburse.amount.toLocaleString('id-ID', { 
                                        minimumFractionDigits: 0, 
                                        maximumFractionDigits: 0 
                                      })}
                                    </td>
                                    <td className="px-3 py-2 text-sm font-bold text-green-600 whitespace-nowrap">
                                      {reimburse.approved_amount ? (
                                        <>Rp {reimburse.approved_amount.toLocaleString('id-ID', { 
                                          minimumFractionDigits: 0, 
                                          maximumFractionDigits: 0 
                                        })}</>
                                      ) : (
                                        <span className="text-gray-400">-</span>
                                      )}
                                    </td>
                                    <td className="px-3 py-2 text-sm font-bold text-red-600 whitespace-nowrap">
                                      {isPartial ? (
                                        <>Rp {difference.toLocaleString('id-ID', { 
                                          minimumFractionDigits: 0, 
                                          maximumFractionDigits: 0 
                                        })}</>
                                      ) : (
                                        <span className="text-gray-400">-</span>
                                      )}
                                    </td>
                                    <td className="px-3 py-2 text-xs text-orange-600 max-w-[200px] truncate" title={reimburse.partial_approval_reason || ''}>
                                      {reimburse.partial_approval_reason || <span className="text-gray-400">-</span>}
                                    </td>
                                    <td className="px-3 py-2 text-xs text-gray-600 max-w-[150px] truncate" title={reimburse.fuel_station || ''}>
                                      {reimburse.fuel_station || <span className="text-gray-400">-</span>}
                                    </td>
                                  </tr>
                                );
                              })}
                              {/* Summary Row */}
                              <tr className="bg-blue-50 border-t-2 border-blue-200 font-semibold">
                                <td colSpan="2" className="px-3 py-2 text-sm text-gray-700 whitespace-nowrap">
                                  Total yang Diajukan: Rp {reimburseTotal.reimburses.reduce((sum, r) => sum + (parseFloat(r.amount) || 0), 0).toLocaleString('id-ID', { 
                                    minimumFractionDigits: 0, 
                                    maximumFractionDigits: 0 
                                  })}
                                </td>
                                <td className="px-3 py-2 text-sm font-bold text-green-600 whitespace-nowrap">
                                  Total yang Disetujui: Rp {reimburseTotal.totalAmount.toLocaleString('id-ID', { 
                                    minimumFractionDigits: 0, 
                                    maximumFractionDigits: 0 
                                  })}
                                </td>
                                <td colSpan="3" className="px-3 py-2 text-xs text-gray-500">
                                  {reimburseTotal.latestApprovalDate && (
                                    <>Disetujui: {formatDateIndonesia(reimburseTotal.latestApprovalDate)}</>
                                  )}
                                </td>
                              </tr>
                            </tbody>
                          </table>
                        </div>
                      </div>
                    )}
                  </div>
                </>
              )}
            </div>
          </div>

          {/* Right: Penumpang */}
          <div className="flex-1">
            <div className="flex flex-col sm:flex-row sm:items-start border-b border-gray-200 pb-3 gap-2">
              <label className="block text-[#6B7FBD] text-sm font-semibold w-full sm:w-32 flex-shrink-0">Penumpang</label>
              <ul className="list-disc list-inside text-gray-800 font-medium flex-1">
                {pengajuanData.passengers && Array.isArray(pengajuanData.passengers) && pengajuanData.passengers.length > 0 ? (
                  pengajuanData.passengers.map((passenger, index) => (
                    <li key={index}>
                      {passenger.type === 'guest' ? `Guest: ${passenger.name}` : `${passenger.nip} - ${passenger.name}`}
                    </li>
                  ))
                ) : (
                  <li>-</li>
                )}
              </ul>
            </div>
          </div>
        </div>
      </div>
      )}

      {/* ReturnModal */}
      <ReturnPopup
        isOpen={showReturnModal}
        onClose={() => setShowReturnModal(false)}
        onConfirm={handleReturnSubmit}
        pengajuanData={pengajuanData}
        loading={returnLoading}
        uploadProgress={uploadProgress}
      />

      {/* Success Modal */}
      <ConfirmModal
        isOpen={showSuccessModal}
        onClose={() => setShowSuccessModal(false)}
        onConfirm={() => setShowSuccessModal(false)}
        title="Berhasil"
        message={successMessage}
        type="success"
        action="success"
        confirmText="Oke"
        showIcon={true}
      />
    </Layout>
  );
};

export default Detailpengajuan;
