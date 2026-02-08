import React, { useState, useEffect, useCallback } from "react";
import { apiUrl, API_BASE } from "../utils/apiBase";
import { useNavigate, useParams, useLocation } from "react-router-dom";
import {
  FaEdit,
  FaArrowLeft,
  FaCheck,
  FaTimes,
  FaUndo,
  FaFileExcel,
  FaFilePdf,
  FaChevronDown,
} from "react-icons/fa";
import Layout from "../pages/Layout";
import useSocket from "../hooks/useSocket";
import { useSelector } from "react-redux";
import { hasPermission } from "../utils/permissions";
import ReturnPopup from "./ReturnPopup";
import ConfirmModal from "./ConfirmModal";
import {
  formatDateIndonesia,
  formatDateTimeIndonesiaFull,
} from "../utils/dateFormat";
import { exportReimburseSummaryToExcel } from "../utils/exportToExcel";
import { exportToPdf } from "../utils/exportToPdf";
import { generateSuratPengajuanPdf } from "../utils/generateSuratPengajuanPdf";
import { uploadWithProgress } from "../utils/uploadWithProgress";

const DetailPermintaan = ({ onClose }) => {
  const { uuid } = useParams();
  const navigate = useNavigate();
  const location = useLocation();
  const { role, user, permissions } = useSelector((state) => state.auth);
  const [permintaanData, setPermintaanData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [successMessage, setSuccessMessage] = useState("");
  const [isExportDropdownOpen, setIsExportDropdownOpen] = useState(false);
  const exportDropdownRef = React.useRef(null);
  const [showReturnModal, setShowReturnModal] = useState(false);
  const [returnLoading, setReturnLoading] = useState(false);
  const [uploadProgress, setUploadProgress] = useState(0);
  const [reimburseTotal, setReimburseTotal] = useState(null);
  const [reimburseLoading, setReimburseLoading] = useState(false);

  // State untuk success modal
  const [showSuccessModal, setShowSuccessModal] = useState(false);

  // WebSocket setup
  const userRole = role || "Human Resource Development";
  const userId = user?.uuid;
  const { socket } = useSocket(userRole, userId);

  // Check if user has permission to view detail
  const adminRoles = ["Superadmin", "Administrator", "Human Resource Development"];
  const canViewDetail =
    hasPermission(permissions, "detail request", role) ||
    role === "Driver" ||
    adminRoles.includes(role);

  const fetchPermintaanData = useCallback(async () => {
    try {
      setLoading(true);
      const response = await fetch(apiUrl(`/permintaan/${uuid}`), {
        credentials: "include",
      });
      if (!response.ok) {
        if (response.status === 404) {
          throw new Error("Permintaan tidak ditemukan");
        } else if (response.status === 403) {
          const errorData = await response
            .json()
            .catch(() => ({ msg: "Akses terlarang" }));
          throw new Error(
            errorData.msg ||
              "Anda tidak memiliki izin untuk melihat detail pengajuan ini"
          );
        } else {
          const errorData = await response
            .json()
            .catch(() => ({ msg: "Gagal mengambil data permintaan" }));
          throw new Error(errorData.msg || "Gagal mengambil data permintaan");
        }
      }
      const data = await response.json();
      if (data.passengers && typeof data.passengers === "string") {
        data.passengers = JSON.parse(data.passengers);
      }
      setPermintaanData(data);
    } catch (err) {
      setError(err.message);
      console.error("Error fetching permintaan data:", err);
    } finally {
      setLoading(false);
    }
  }, [uuid]);

  // Mark return_approved notifications as read when viewing detail (for Employee/Driver)
  const markReturnApprovedAsRead = useCallback(async () => {
    if (!uuid || !user?.uuid) return;
    
    // Only mark as read for Employee or Driver roles
    if (role !== 'Employee' && role !== 'Driver') return;
    
    try {
      // Mark return_approved notifications as read for this pengajuan
      const response = await fetch(
        apiUrl(`/notifications/dismiss-by-pengajuan/${uuid}`),
        {
          method: "PATCH",
          credentials: "include",
        }
      );
      
      if (response.ok) {
        console.log("✅ Marked return_approved notifications as read");
      }
    } catch (error) {
      console.error("Error marking return_approved notifications as read:", error);
    }
  }, [uuid, user?.uuid, role]);

  useEffect(() => {
    if (canViewDetail) {
      fetchPermintaanData();
      // Mark return_approved notifications as read when viewing detail (only for Employee/Driver)
      if ((role === 'Employee' || role === 'Driver') && uuid) {
        markReturnApprovedAsRead();
      }
    }
  }, [fetchPermintaanData, canViewDetail, markReturnApprovedAsRead, role, uuid]);

  // Fetch reimburse total when permintaan data is loaded
  const fetchReimburseTotal = useCallback(async () => {
    if (!permintaanData?.uuid) return;
    try {
      setReimburseLoading(true);
      const response = await fetch(
        apiUrl(`/trip/${permintaanData.uuid}/reimburse-total`),
        {
          credentials: "include",
        }
      );
      if (response.ok) {
        const data = await response.json();
        setReimburseTotal(data.data);
      }
    } catch (err) {
      console.error("Error fetching reimburse total:", err);
    } finally {
      setReimburseLoading(false);
    }
  }, [permintaanData?.uuid]);

  useEffect(() => {
    fetchReimburseTotal();
  }, [fetchReimburseTotal]);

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

  // WebSocket listener for real-time updates
  useEffect(() => {
    if (socket && canViewDetail) {
      const handleRequestUpdated = (data) => {
        console.log(
          "Received request-updated event in DetailPermintaan:",
          data
        );
        if (data.pengajuan_id === uuid) {
          fetchPermintaanData();
        }
      };

      const handleRequestRejected = (data) => {
        console.log(
          "Received request-rejected event in DetailPermintaan:",
          data
        );
        if (data.pengajuan_id === uuid) {
          fetchPermintaanData();
        }
      };

      const handleReturnRequest = (data) => {
        console.log("Received return-request event in DetailPermintaan:", data);
        if (data.pengajuan_id === uuid) {
          fetchPermintaanData();
        }
      };

      const handleReturnApproved = (data) => {
        console.log(
          "Received return-approved event in DetailPermintaan:",
          data
        );
        if (data.pengajuan_id === uuid) {
          fetchPermintaanData();
        }
      };

      socket.on("request-updated", handleRequestUpdated);
      socket.on("request-rejected", handleRequestRejected);
      socket.on("return-request", handleReturnRequest);
      socket.on("return-approved", handleReturnApproved);

      return () => {
        socket.off("request-updated", handleRequestUpdated);
        socket.off("request-rejected", handleRequestRejected);
        socket.off("return-request", handleReturnRequest);
        socket.off("return-approved", handleReturnApproved);
      };
    }
  }, [socket, canViewDetail, uuid, fetchPermintaanData]);

  // WebSocket listeners for real-time updates
  useEffect(() => {
    // Always return cleanup function to ensure hooks consistency
    if (!socket) {
      return () => {
        // Empty cleanup if socket not available
      };
    }

    const handleRequestUpdated = (data) => {
      console.log("Request updated received:", data);
      // Refresh data when request is updated
      if (data.pengajuan_id === uuid) {
        fetchPermintaanData();
      }
    };

    const handleOTPUpdated = (data) => {
      console.log("OTP updated received:", data);
      // Refresh data when OTP is updated
      if (data.pengajuan_id === uuid) {
        fetchPermintaanData();
      }
    };

    socket.on("request-updated", handleRequestUpdated);
    socket.on("otp-updated", handleOTPUpdated);

    return () => {
      socket.off("request-updated", handleRequestUpdated);
      socket.off("otp-updated", handleOTPUpdated);
    };
  }, [socket, uuid, fetchPermintaanData]);

  const handleEdit = () => {
    navigate(`/permintaan/edit/${uuid}`);
  };

  const handleDownloadSuratPengajuan = async () => {
    if (!permintaanData) return;
    await generateSuratPengajuanPdf({
      driverName:
        permintaanData.driver?.name || permintaanData.driver_name || "-",
      employeeName:
        permintaanData.employee?.name ||
        permintaanData.user?.name ||
        permintaanData.borrower_name ||
        "-",
      destination: permintaanData.destination || "-",
      purpose: permintaanData.purpose || "-",
      unitKendaraan:
        permintaanData.mobil?.nama ||
        permintaanData.mobil?.tipe ||
        "-",
      nomorPolisi: permintaanData.mobil?.no_polisi || "-",
      borrowedAtPlan: permintaanData.borrowed_at_plan || "-",
      returnedAtPlan: permintaanData.returned_at_plan || "-",
      createdAt: permintaanData.created_at || "-",
      nomorSurat:
        permintaanData.surat_nomor ||
        permintaanData.nomor_surat ||
        permintaanData.code ||
        permintaanData.uuid ||
        "-",
      status: permintaanData.status || "-",
      uuid: permintaanData.uuid || "-",
    });
  };

  const handleBack = () => {
    if (onClose) {
      onClose();
    } else {
      const fromPath = location.state?.from;
      if (fromPath) {
        navigate(fromPath, { replace: true });
        return;
      }

      // Navigate based on role
      if (role === "Driver") {
        navigate("/driver/history");
      } else {
        navigate("/permintaan");
      }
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
          credentials: "include",
          method: "POST",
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
        
        throw new Error(
          errorData.msg || "Gagal mengirim permintaan pengembalian"
        );
      }

      const result = await response.json();
      setShowReturnModal(false);

      // Set success message dan tampilkan modal
      if (result.is_late) {
        setSuccessMessage(
          "Permintaan pengembalian terlambat berhasil dikirim ke Koordinator Mobil"
        );
      } else {
        setSuccessMessage(
          "Permintaan pengembalian berhasil dikirim ke Koordinator Mobil"
        );
      }
      setShowSuccessModal(true);

      fetchPermintaanData();
    } catch (err) {
      console.error("Error returning request:", err);
      alert(err.message || "Gagal mengirim permintaan pengembalian");
    } finally {
      setReturnLoading(false);
      setUploadProgress(0);
    }
  };

  // Always render - use conditional rendering in JSX instead of early return
  // This ensures hooks are always called with the same number every render
  return (
    <Layout>
      {!canViewDetail ? (
        <div className="bg-white rounded-[8px] min-h-screen p-6">
          <div className="bg-red-100 border border-red-400 text-red-700 px-4 py-3 rounded mb-4">
            <h2 className="font-bold text-lg mb-2">Akses Ditolak</h2>
            <p>Anda tidak memiliki izin untuk melihat detail pengajuan.</p>
          </div>
        </div>
      ) : loading ? (
        <div className="bg-white rounded-[8px] min-h-screen p-6">
          <div className="text-center py-8">
            <div className="inline-block animate-spin rounded-full h-8 w-8 border-b-2 border-[#2671D9]"></div>
            <p className="mt-2 text-gray-600">Memuat data permintaan...</p>
          </div>
        </div>
      ) : error ? (
        <div className="bg-white rounded-[8px] min-h-screen flex items-center justify-center p-6">
          <div className="bg-red-50 border-l-4 border-red-500 rounded-lg p-6 max-w-md w-full shadow-sm">
            <div className="flex items-start">
              <div className="flex-shrink-0">
                <svg
                  className="h-6 w-6 text-red-500"
                  fill="none"
                  viewBox="0 0 24 24"
                  stroke="currentColor"
                >
                  <path
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    strokeWidth={2}
                    d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-3L13.732 4c-.77-1.333-2.694-1.333-3.464 0L3.34 16c-.77 1.333.192 3 1.732 3z"
                  />
                </svg>
              </div>
              <div className="ml-3 flex-1">
                <h3 className="text-lg font-semibold text-red-800 mb-2">
                  Akses Ditolak
                </h3>
                <p className="text-sm text-red-700">{error}</p>
                <button
                  onClick={handleBack}
                  className="mt-4 px-4 py-2 bg-red-600 text-white text-sm font-medium rounded hover:bg-red-700 transition-colors"
                >
                  Kembali
                </button>
              </div>
            </div>
          </div>
        </div>
      ) : !permintaanData ? (
        <div className="bg-white rounded-[8px] min-h-screen p-6">
          <div className="text-center py-8 text-gray-500">
            Data permintaan tidak ditemukan
          </div>
        </div>
      ) : (
        <div className="bg-white rounded-[8px] min-h-screen">
          {/* Header with Action Buttons */}
          <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center p-4 border-b border-[#E5E7E9] border-w-[10px] gap-4">
            <div className="flex-1">
              <div className="flex">
                <div className="w-[6px] h-[28px] bg-[#1F5AAD]"></div>
                <h1 className="font-bold text-xl text-[#333333] ml-2">
                  Detail Permintaan
                </h1>
              </div>
              <h1 className="text-[#9C9C9C] mt-1">Detail Permintaan Mobil</h1>
            </div>
            <div className="flex flex-wrap gap-2">
            {role !== "Driver" && (
                <button
                  onClick={handleEdit}
                  className="flex items-center bg-[#FF9800] hover:bg-[#F57C00] text-white font-bold text-xs px-3 py-2 rounded focus:outline-none focus:shadow-outline cursor-pointer transition-colors"
                >
                  <FaEdit className="mr-2" />
                  Edit
                </button>
              )}
              {role === "Driver" && permintaanData?.status === "borrowed" && (
                <button
                  onClick={handleReturn}
                  className="flex items-center bg-green-600 hover:bg-green-700 text-white font-bold text-xs px-3 py-2 rounded focus:outline-none focus:shadow-outline cursor-pointer transition-colors"
                >
                  <FaUndo className="mr-2" />
                  Return
                </button>
              )}
            {(role === "Driver" || adminRoles.includes(role)) && (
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

          {/* Main Content Layout */}
          <div className="p-6">
            {/* Top Row: 3 Columns */}
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4 sm:gap-6 mb-6 sm:mb-8">
              {/* Left: Mobil Photo */}
              <div className="flex flex-col">
                <div className="border border-gray-200 rounded-md p-4">
                  <div className="relative w-full mx-auto mb-3">
                    {permintaanData.mobil?.url ? (
                      <img
                        src={permintaanData.mobil.url}
                        alt={permintaanData.mobil.tipe}
                        className="w-full h-auto object-contain rounded"
                      />
                    ) : (
                      <div className="w-[250px] h-[250px] bg-[#5D4E6D] rounded flex items-center justify-center text-white font-bold text-6xl">
                        {permintaanData.mobil?.tipe
                          ? permintaanData.mobil.tipe.charAt(0).toUpperCase()
                          : "M"}
                      </div>
                    )}
                  </div>
                </div>
              </div>

              {/* Center: Detail Mobil */}
              <div className="flex-1">
                <h3 className="text-lg font-semibold text-[#1F5AAD] mb-4">
                  Detail Mobil
                </h3>
                <div className="space-y-4">
                  <div className="flex border-b border-gray-300 pb-2">
                    <label className="block text-[#6B7FBD] text-sm font-semibold w-45">
                      Nama Mobil
                    </label>
                    <p className="text-gray-800 font-medium">
                      {permintaanData.mobil?.nama || "-"}
                    </p>
                  </div>
                  <div className="flex border-b border-gray-300 pb-2">
                    <label className="block text-[#6B7FBD] text-sm font-semibold w-45">
                      Merek
                    </label>
                    <p className="text-gray-800 font-medium">
                      {permintaanData.mobil?.merk || "-"}
                    </p>
                  </div>
                  <div className="flex border-b border-gray-300 pb-2">
                    <label className="block text-[#6B7FBD] text-sm font-semibold w-45">
                      Tipe
                    </label>
                    <p className="text-gray-800 font-medium">
                      {permintaanData.mobil?.tipe || "-"}
                    </p>
                  </div>
                  <div className="flex border-b border-gray-300 pb-2">
                    <label className="block text-[#6B7FBD] text-sm font-semibold w-45">
                      Nomor Polisi
                    </label>
                    <p className="text-gray-800 font-medium">
                      {permintaanData.mobil?.no_polisi || "-"}
                    </p>
                  </div>
                  <div className="flex border-b border-gray-300 pb-2">
                    <label className="block text-[#6B7FBD] text-sm font-semibold w-45">
                      Tahun
                    </label>
                    <p className="text-gray-800 font-medium">
                      {permintaanData.mobil?.tahun || "-"}
                    </p>
                  </div>
                  <div className="flex border-b border-gray-300 pb-2">
                    <label className="block text-[#6B7FBD] text-sm font-semibold w-45">
                      Warna
                    </label>
                    <p className="text-gray-800 font-medium">
                      {permintaanData.mobil?.warna || "-"}
                    </p>
                  </div>
                  <div className="flex border-b border-gray-300 pb-2">
                    <label className="block text-[#6B7FBD] text-sm font-semibold w-45">
                      Kapasitas Kursi
                    </label>
                    <p className="text-gray-800 font-medium">
                      {permintaanData.mobil?.kapasitas_kursi || "-"} kursi
                    </p>
                  </div>
                  <div className="flex border-b border-gray-300 pb-2">
                    <label className="block text-[#6B7FBD] text-sm font-semibold w-45">
                      Status
                    </label>
                    <span
                      className={`px-2 py-1 rounded-full text-xs font-semibold ${
                        permintaanData.mobil?.status === "Available"
                          ? "bg-[#E2FCF3] border border-[#8ADFC3] text-[#0EA976]"
                          : permintaanData.mobil?.status === "In Use"
                          ? "bg-orange-100 text-orange-800"
                          : permintaanData.mobil?.status === "Maintenance"
                          ? "bg-red-100 text-red-800"
                          : "bg-gray-100 text-gray-800"
                      }`}
                    >
                      {permintaanData.mobil?.status || "-"}
                    </span>
                  </div>
                  <div className="flex border-b border-gray-300 pb-2">
                    <label className="block text-[#6B7FBD] text-sm font-semibold w-45">
                      Masa Berlaku Asuransi
                    </label>
                    <p className="text-gray-800 font-medium">
                      {formatDateIndonesia(
                        permintaanData.mobil?.masa_berlaku_asuransi
                      )}
                    </p>
                  </div>
                  <div className="flex border-b border-gray-300 pb-2">
                    <label className="block text-[#6B7FBD] text-sm font-semibold w-45">
                      Masa Berlaku STNK
                    </label>
                    <p className="text-gray-800 font-medium">
                      {formatDateIndonesia(
                        permintaanData.mobil?.masa_berlaku_stnk
                      )}
                    </p>
                  </div>
                  <div className="flex border-b border-gray-300 pb-2">
                    <label className="block text-[#6B7FBD] text-sm font-semibold w-45">
                      Deskripsi
                    </label>
                    <p className="text-gray-800 font-medium">
                      {permintaanData.mobil?.deskripsi || "-"}
                    </p>
                  </div>
                </div>
              </div>

              {/* Right: Detail Peminjaman */}
              <div className="flex-1">
                <h3 className="text-lg font-semibold text-[#1F5AAD] mb-4">
                  Detail Peminjaman
                </h3>
                <div className="space-y-4">
                  <div className="flex flex-col sm:flex-row border-b border-gray-300 pb-2 gap-2 sm:gap-0">
                    <label className="block text-[#6B7FBD] text-sm font-semibold w-full sm:w-28 flex-shrink-0">
                      Pengemudi
                    </label>
                    <p className="text-gray-800 font-medium">
                      {permintaanData.driver?.name || "-"}
                    </p>
                  </div>
                  <div className="flex flex-col sm:flex-row border-b border-gray-300 pb-2 gap-2 sm:gap-0">
                    <label className="block text-[#6B7FBD] text-sm font-semibold w-full sm:w-28 flex-shrink-0">
                      Tujuan
                    </label>
                    <p className="text-gray-800 font-medium">
                      {permintaanData.destination || "-"}
                    </p>
                  </div>
                  <div className="flex flex-col sm:flex-row border-b border-gray-300 pb-2 gap-2 sm:gap-0">
                    <label className="block text-[#6B7FBD] text-sm font-semibold w-full sm:w-28 flex-shrink-0">
                      Keperluan
                    </label>
                    <p className="text-gray-800 font-medium">
                      {permintaanData.purpose || "-"}
                    </p>
                  </div>
                  <div className="flex flex-col sm:flex-row border-b border-gray-300 pb-2 gap-2 sm:gap-0">
                    <label className="block text-[#6B7FBD] text-sm font-semibold w-full sm:w-28 flex-shrink-0">
                      Waktu Pinjam
                    </label>
                    <p className="text-gray-800 font-medium">
                      {permintaanData.borrowed_at_plan
                        ? formatDateTimeIndonesiaFull(
                            permintaanData.borrowed_at_plan
                          )
                        : "-"}
                    </p>
                  </div>
                  <div className="flex flex-col sm:flex-row border-b border-gray-300 pb-2 gap-2 sm:gap-0">
                    <label className="block text-[#6B7FBD] text-sm font-semibold w-full sm:w-28 flex-shrink-0">
                      Waktu Kembali
                    </label>
                    <p className="text-gray-800 font-medium">
                      {permintaanData.returned_at_plan
                        ? formatDateTimeIndonesiaFull(
                            permintaanData.returned_at_plan
                          )
                        : "-"}
                    </p>
                  </div>
                  <div className="flex flex-col sm:flex-row border-b border-gray-300 pb-2 gap-2 sm:gap-0">
                    <label className="block text-[#6B7FBD] text-sm font-semibold w-full sm:w-28 flex-shrink-0">
                      Status
                    </label>
                    <span
                      className={`px-2 py-1 rounded-full text-xs font-semibold ${
                        permintaanData.status?.toLowerCase() === "pending"
                          ? "bg-[#FFF3E6] border border-[#FFD6AD] text-[#FF8000]"
                          : permintaanData.status?.toLowerCase() === "borrowed"
                          ? "bg-[#FFE5E6] border border-[#FD8A8A] text-[#FF5656]"
                          : permintaanData.status?.toLowerCase() === "returned"
                          ? "bg-[#E2FCF3] border border-[#8ADFC3] text-[#0EA976]"
                          : permintaanData.status?.toLowerCase() === "approved"
                          ? "bg-[#E3F2FD] border border-[#90CAF9] text-[#1976D2]"
                          : permintaanData.status?.toLowerCase() === "rejected"
                          ? "bg-[#FFE5E6] border border-[#FD8A8A] text-[#FF5656]"
                          : permintaanData.status?.toLowerCase() ===
                            "return_pending"
                          ? "bg-[#FFF7D6] border border-[#FFDB00] text-[#FF9500]"
                          : "bg-gray-100 text-gray-800"
                      }`}
                    >
                      {permintaanData.status?.toLowerCase() === "pending"
                        ? "Pending"
                        : permintaanData.status?.toLowerCase() === "borrowed"
                        ? "Borrowed"
                        : permintaanData.status?.toLowerCase() === "returned"
                        ? "Returned"
                        : permintaanData.status?.toLowerCase() === "approved"
                        ? "Approved"
                        : permintaanData.status?.toLowerCase() === "rejected"
                        ? "Rejected"
                        : permintaanData.status?.toLowerCase() ===
                          "return_pending"
                        ? "Return Pending"
                        : permintaanData.status || "-"}
                    </span>
                  </div>
                  {role !== 'Driver' && (
                    <>
                  <div className="flex flex-col sm:flex-row border-b border-gray-300 pb-2 gap-2 sm:gap-0">
                    <label className="block text-[#6B7FBD] text-sm font-semibold w-full sm:w-28 flex-shrink-0">
                      Kode OTP
                    </label>
                    <div className="flex-1">
                      {permintaanData.otp_code ? (
                        <span className="text-gray-800 font-medium font-mono bg-blue-100 px-2 py-1 rounded">
                          {permintaanData.otp_code}
                        </span>
                      ) : (
                        <span className="text-gray-800 font-medium">-</span>
                      )}
                    </div>
                  </div>
                  <div className="flex flex-col sm:flex-row border-b border-gray-300 pb-2 gap-2 sm:gap-0">
                    <label className="block text-[#6B7FBD] text-sm font-semibold w-full sm:w-28 flex-shrink-0">
                      OTP Expired
                    </label>
                    <div className="flex-1">
                      {permintaanData.otp_expired_at ? (
                        <span className="text-gray-800 font-medium">
                          {formatDateTimeIndonesiaFull(
                            permintaanData.otp_expired_at
                          )}{" "}
                          WIB
                        </span>
                      ) : (
                        <span className="text-gray-800 font-medium">-</span>
                      )}
                    </div>
                  </div>
                    </>
                  )}
                  {/* Total Reimburse - hanya muncul jika ada reimburse yang sudah approved */}
                  {!reimburseLoading && reimburseTotal?.totalAmount > 0 && (
                    <>
                      {/* Reimburse Summary Card - Tabel Only Layout */}
                      <div className="mt-6 bg-gradient-to-r from-blue-50 to-indigo-50 border border-blue-200 rounded-lg p-4 sm:p-6 shadow-sm">
                        <div className="flex justify-between items-center mb-4">
                          <h3 className="text-lg font-bold text-[#1F5AAD] flex items-center">
                            <svg
                              className="w-5 h-5 mr-2"
                              fill="none"
                              stroke="currentColor"
                              viewBox="0 0 24 24"
                            >
                              <path
                                strokeLinecap="round"
                                strokeLinejoin="round"
                                strokeWidth={2}
                                d="M12 8c-1.657 0-3 .895-3 2s1.343 2 3 2 3 .895 3 2-1.343 2-3 2m0-8c1.11 0 2.08.402 2.599 1M12 8V7m0 1v8m0 0v1m0-1c-1.11 0-2.08-.402-2.599-1M21 12a9 9 0 11-18 0 9 9 0 0118 0z"
                              />
                            </svg>
                            Ringkasan Reimburse
                          </h3>
                          {permintaanData?.status?.toLowerCase() === 'returned' && (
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
                                      
                                      const employeeName = permintaanData.employee?.name || permintaanData.user?.name || permintaanData.borrower_name || "Unknown";
                                      const driverName = permintaanData.driver?.name || permintaanData.driver_name || "Unknown";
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
                                          destination: permintaanData.destination,
                                          purpose: permintaanData.purpose,
                                          driver: permintaanData.driver?.name,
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
                                      
                                      const employeeName = permintaanData.employee?.name || permintaanData.user?.name || permintaanData.borrower_name || "Unknown";
                                      const driverName = permintaanData.driver?.name || permintaanData.driver_name || "Unknown";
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
                        {reimburseTotal?.reimburses &&
                          reimburseTotal.reimburses.length > 0 && (
                            <div className="bg-white rounded-lg border border-gray-200 shadow-sm overflow-hidden">
                              <div className="overflow-x-auto">
                                <table className="w-full min-w-[700px]">
                                  <thead className="bg-gray-50">
                                    <tr>
                                      <th className="px-3 py-2 text-left text-xs font-semibold text-gray-600 whitespace-nowrap">
                                        No
                                      </th>
                                      <th className="px-3 py-2 text-left text-xs font-semibold text-gray-600 whitespace-nowrap">
                                        Diajukan
                                      </th>
                                      <th className="px-3 py-2 text-left text-xs font-semibold text-gray-600 whitespace-nowrap">
                                        Disetujui
                                      </th>
                                      <th className="px-3 py-2 text-left text-xs font-semibold text-gray-600 whitespace-nowrap">
                                        Selisih
                                      </th>
                                      <th className="px-3 py-2 text-left text-xs font-semibold text-gray-600 whitespace-nowrap">
                                        Alasan
                                      </th>
                                      <th className="px-3 py-2 text-left text-xs font-semibold text-gray-600 whitespace-nowrap">
                                        Lokasi
                                      </th>
                                    </tr>
                                  </thead>
                                  <tbody className="divide-y divide-gray-200">
                                    {reimburseTotal.reimburses.map(
                                      (reimburse, idx) => {
                                        const isPartial =
                                          reimburse.approved_amount &&
                                          reimburse.approved_amount !==
                                            reimburse.amount;
                                        const difference =
                                          reimburse.amount -
                                          (reimburse.approved_amount ||
                                            reimburse.amount);
                                        return (
                                          <tr
                                            key={idx}
                                            className="hover:bg-gray-50 transition-colors"
                                          >
                                            <td className="px-3 py-2 text-sm text-gray-600 whitespace-nowrap">
                                              {idx + 1}
                                            </td>
                                            <td className="px-3 py-2 text-sm font-semibold text-gray-800 whitespace-nowrap">
                                              Rp{" "}
                                              {reimburse.amount.toLocaleString(
                                                "id-ID",
                                                {
                                                  minimumFractionDigits: 0,
                                                  maximumFractionDigits: 0,
                                                }
                                              )}
                                            </td>
                                            <td className="px-3 py-2 text-sm font-bold text-green-600 whitespace-nowrap">
                                              {reimburse.approved_amount ? (
                                                <>
                                                  Rp{" "}
                                                  {reimburse.approved_amount.toLocaleString(
                                                    "id-ID",
                                                    {
                                                      minimumFractionDigits: 0,
                                                      maximumFractionDigits: 0,
                                                    }
                                                  )}
                                                </>
                                              ) : (
                                                <span className="text-gray-400">
                                                  -
                                                </span>
                                              )}
                                            </td>
                                            <td className="px-3 py-2 text-sm font-bold text-red-600 whitespace-nowrap">
                                              {isPartial ? (
                                                <>
                                                  Rp{" "}
                                                  {difference.toLocaleString(
                                                    "id-ID",
                                                    {
                                                      minimumFractionDigits: 0,
                                                      maximumFractionDigits: 0,
                                                    }
                                                  )}
                                                </>
                                              ) : (
                                                <span className="text-gray-400">
                                                  -
                                                </span>
                                              )}
                                            </td>
                                            <td
                                              className="px-3 py-2 text-xs text-orange-600 max-w-[200px] truncate"
                                              title={
                                                reimburse.partial_approval_reason ||
                                                ""
                                              }
                                            >
                                              {reimburse.partial_approval_reason || (
                                                <span className="text-gray-400">
                                                  -
                                                </span>
                                              )}
                                            </td>
                                            <td
                                              className="px-3 py-2 text-xs text-gray-600 max-w-[150px] truncate"
                                              title={
                                                reimburse.fuel_station || ""
                                              }
                                            >
                                              {reimburse.fuel_station || (
                                                <span className="text-gray-400">
                                                  -
                                                </span>
                                              )}
                                            </td>
                                          </tr>
                                        );
                                      }
                                    )}
                                    {/* Summary Row */}
                                    <tr className="bg-blue-50 border-t-2 border-blue-200 font-semibold">
                                      <td
                                        colSpan="2"
                                        className="px-3 py-2 text-sm text-gray-700 whitespace-nowrap"
                                      >
                                        Total yang Diajukan: Rp{" "}
                                        {reimburseTotal.reimburses
                                          .reduce(
                                            (sum, r) =>
                                              sum + (parseFloat(r.amount) || 0),
                                            0
                                          )
                                          .toLocaleString("id-ID", {
                                            minimumFractionDigits: 0,
                                            maximumFractionDigits: 0,
                                          })}
                                      </td>
                                      <td className="px-3 py-2 text-sm font-bold text-green-600 whitespace-nowrap">
                                        Total yang Disetujui: Rp{" "}
                                        {reimburseTotal.totalAmount.toLocaleString(
                                          "id-ID",
                                          {
                                            minimumFractionDigits: 0,
                                            maximumFractionDigits: 0,
                                          }
                                        )}
                                      </td>
                                      <td
                                        colSpan="3"
                                        className="px-3 py-2 text-xs text-gray-500"
                                      >
                                        {reimburseTotal.latestApprovalDate && (
                                          <>
                                            Disetujui:{" "}
                                            {formatDateIndonesia(
                                              reimburseTotal.latestApprovalDate
                                            )}
                                          </>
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
            </div>

            {/* Bottom: Data Penumpang */}
            <div className="mt-8">
              <h3 className="text-lg font-semibold text-[#1F5AAD] mb-4">
                Data Penumpang
              </h3>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 sm:gap-4">
                {permintaanData.passengers &&
                Array.isArray(permintaanData.passengers) &&
                permintaanData.passengers.length > 0 ? (
                  permintaanData.passengers.map((passenger, index) => (
                    <div
                      key={index}
                      className="bg-gray-50 border border-gray-200 rounded-md p-3"
                    >
                      <div className="flex justify-between items-start">
                        <div>
                          <p className="font-semibold text-gray-800">
                            {passenger.type === "guest" ? "Guest" : "Employee"}
                          </p>
                          <p className="text-gray-600 text-sm">
                            {passenger.type === "guest"
                              ? passenger.name
                              : `${passenger.nip} - ${passenger.name}`}
                          </p>
                        </div>
                        <span
                          className={`px-2 py-1 rounded-full text-xs font-semibold ${
                            passenger.type === "guest"
                              ? "bg-blue-100 text-blue-800"
                              : "bg-green-100 text-green-800"
                          }`}
                        >
                          {passenger.type === "guest" ? "Guest" : "Employee"}
                        </span>
                      </div>
                    </div>
                  ))
                ) : (
                  <div className="col-span-2 text-center py-8 text-gray-500">
                    <p>Tidak ada data penumpang</p>
                  </div>
                )}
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
        pengajuanData={permintaanData}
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

export default DetailPermintaan;
