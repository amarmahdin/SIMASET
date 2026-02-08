import React, { useState, useEffect, useCallback } from "react";
import { useNavigate, useParams, useLocation } from "react-router-dom";
import {
  FaArrowLeft,
  FaCheck,
  FaTimes,
  FaEye,
  FaDownload,
  FaUpload,
  FaTrash,
  FaCheckCircle,
} from "react-icons/fa";
import Layout from "../pages/Layout";
import useSocket from "../hooks/useSocket";
import { useSelector } from "react-redux";
import { hasPermission } from "../utils/permissions";
import ConfirmModal from "./ConfirmModal";
import { formatDateTimeIndonesiaFull } from "../utils/dateFormat";
import { compressImage, validateImage } from "../utils/imageCompression";
import { apiUrl, API_BASE } from "../utils/apiBase";

const DetailReimburse = () => {
  const { uuid } = useParams();
  const navigate = useNavigate();
  const location = useLocation();
  const { role, user, permissions } = useSelector((state) => state.auth);

  // Helper function to parse photos
  const parsePhotos = (photosString) => {
    try {
      return typeof photosString === "string"
        ? JSON.parse(photosString)
        : photosString;
    } catch {
      return [];
    }
  };
  const [reimburseData, setReimburseData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [actionLoading, setActionLoading] = useState(false);
  const [successMessage, setSuccessMessage] = useState("");
  const [showSuccessModal, setShowSuccessModal] = useState(false);
  const [showConfirmModal, setShowConfirmModal] = useState(false);
  const [confirmAction, setConfirmAction] = useState(null);
  const [rejectReason, setRejectReason] = useState("");
  const [transferProofFiles, setTransferProofFiles] = useState([]);
  const [approvedAmount, setApprovedAmount] = useState("");
  const [partialApprovalReason, setPartialApprovalReason] = useState("");
  const [isCompressing, setIsCompressing] = useState(false);

  // Normalize role for consistent checking
  const userRole = role || "";
  const normalizedRole = userRole ? userRole.toLowerCase().trim() : "";

  // Helper to check if role is finance/admin role
  const isFinanceRole = React.useMemo(() => {
    const financeRoles = [
      "Finance",
      "Superadmin",
      "Administrator",
      "Human Resource Development",
    ];
    return financeRoles.includes(role);
  }, [role]);

  const isPersonalSource = React.useMemo(() => {
    const type = String(reimburseData?.source_type || "").toLowerCase();
    return type === "personal";
  }, [reimburseData?.source_type]);

  // WebSocket setup
  const userId = user?.uuid;
  const { socket } = useSocket(userRole || "Finance", userId);

  // Check if user has permission to view detail
  // Allow Finance, Superadmin, Administrator, Human Resource Development, Driver, Employee
  // Also check permissions as fallback
  const canViewDetail = React.useMemo(() => {
    const allowedRoles = [
      "finance",
      "superadmin",
      "administrator",
      "human resource development",
      "driver",
      "employee",
    ];

    const hasAllowedRole = allowedRoles.includes(normalizedRole);
    const hasPermissionCheck = hasPermission(
      permissions,
      "view reimburse",
      role
    );

    console.log("🔍 DetailReimburse - Access Check:", {
      role,
      normalizedRole,
      hasAllowedRole,
      hasPermissionCheck,
      canViewDetail: hasAllowedRole || hasPermissionCheck,
    });

    return hasAllowedRole || hasPermissionCheck;
  }, [normalizedRole, role, permissions]);

  const fetchReimburseData = useCallback(async () => {
    try {
      setLoading(true);
      const response = await fetch(
        apiUrl(`/finance/reimburse/${uuid}`),
        {
          credentials: "include",
        }
      );
      if (!response.ok) {
        if (response.status === 404) {
          throw new Error("Reimburse tidak ditemukan");
        } else {
          throw new Error("Gagal mengambil data reimburse");
        }
      }
      const data = await response.json();
      console.log("DetailReimburse - Raw data:", data);
      console.log("DetailReimburse - Parsed data:", data.data || data);
      console.log(
        "DetailReimburse - Amount value:",
        (data.data || data)?.amount
      );
      console.log(
        "DetailReimburse - Amount type:",
        typeof (data.data || data)?.amount
      );
      const reimburseDataToSet = data.data || data;
      console.log("DetailReimburse - Full reimburse data:", reimburseDataToSet);
      console.log("DetailReimburse - Trip data:", reimburseDataToSet.trip);
      console.log("DetailReimburse - Purpose (trip):", reimburseDataToSet.trip?.purpose);
      console.log("DetailReimburse - Destination (trip):", reimburseDataToSet.trip?.destination);
      console.log("DetailReimburse - Purpose (direct):", reimburseDataToSet.purpose);
      console.log("DetailReimburse - Destination (direct):", reimburseDataToSet.destination);
      console.log("DetailReimburse - Borrowed at plan (trip):", reimburseDataToSet.trip?.borrowed_at_plan);
      console.log("DetailReimburse - Borrowed at plan (direct):", reimburseDataToSet.borrowed_at_plan);
      setReimburseData(reimburseDataToSet);
      // Set approved amount to original amount by default (or approved_amount if exists)
      if (reimburseDataToSet.amount) {
        const defaultAmount = reimburseDataToSet.approved_amount
          ? parseFloat(reimburseDataToSet.approved_amount)
          : parseFloat(reimburseDataToSet.amount);
        setApprovedAmount(defaultAmount.toLocaleString("id-ID"));
      }
      // Set partial approval reason if exists
      if (reimburseDataToSet.partial_approval_reason) {
        setPartialApprovalReason(reimburseDataToSet.partial_approval_reason);
      }
    } catch (err) {
      setError(err.message);
      console.error("Error fetching reimburse data:", err);
    } finally {
      setLoading(false);
    }
  }, [uuid]);

  // Wait for role to be loaded before checking access
  const [roleLoaded, setRoleLoaded] = useState(false);

  useEffect(() => {
    // Mark role as loaded once we have a role value (even if empty string)
    if (role !== undefined) {
      setRoleLoaded(true);
    }
  }, [role]);

  // Mark reimburse_approved notifications as read when viewing detail
  const markReimburseApprovedAsRead = useCallback(async () => {
    if (!uuid || !user?.uuid) return;
    
    try {
      // Find and mark reimburse_approved_with_proof notifications for this reimburse
      const response = await fetch(
        apiUrl(`/notifications/dismiss-by-reimburse/${uuid}`),
        {
          method: "PATCH",
          credentials: "include",
        }
      );
      
      if (response.ok) {
        console.log("✅ Marked reimburse_approved notifications as read");
      }
    } catch (error) {
      console.error("Error marking reimburse_approved notifications as read:", error);
    }
  }, [uuid, user?.uuid]);

  useEffect(() => {
    // Only fetch data if role is loaded and user has access
    if (roleLoaded && canViewDetail) {
      fetchReimburseData();
      // Mark reimburse_approved notifications as read when viewing detail (only for Employee/Driver)
      if ((normalizedRole === "employee" || normalizedRole === "driver") && uuid) {
        markReimburseApprovedAsRead();
      }
    } else if (roleLoaded && !canViewDetail) {
      // If role is loaded but no access, set error immediately
      setLoading(false);
      setError("Akses Ditolak");
    }
  }, [fetchReimburseData, canViewDetail, roleLoaded, markReimburseApprovedAsRead, normalizedRole, uuid]);

  // WebSocket listener for real-time updates
  useEffect(() => {
    if (socket && canViewDetail) {
      const handleReimburseUpdated = (data) => {
        console.log(
          "Received reimburse-updated event in DetailReimburse:",
          data
        );
        if (data.reimburse_id === uuid) {
          fetchReimburseData();
        }
      };

      const handleReimburseSubmitted = (data) => {
        console.log(
          "Received reimburse-submitted event in DetailReimburse:",
          data
        );
        if (data.reimburse_id === uuid) {
          fetchReimburseData();
        }
      };

      socket.on("reimburse-updated", handleReimburseUpdated);
      socket.on("reimburse-submitted", handleReimburseSubmitted);

      return () => {
        socket.off("reimburse-updated", handleReimburseUpdated);
        socket.off("reimburse-submitted", handleReimburseSubmitted);
      };
    }
  }, [socket, canViewDetail, uuid, fetchReimburseData]);

  const handleBack = () => {
    const fromPath = location.state?.from;
    const financeView = location.state?.financeView;

    if (isFinanceRole) {
      // Jika dari /reimburse/history, kembali ke /reimburse/history
      if (fromPath === "/reimburse/history") {
        navigate("/reimburse/history", { replace: true });
        return;
      }
      // Jika dari Dashboard Finance (riwayat atau recent), kembali ke Dashboard dengan state yang sesuai
      if (fromPath === "/dashboardfinance") {
        navigate("/dashboardfinance", {
          replace: true,
          state: {
            financeView: financeView === "history" ? "history" : "recent",
          },
        });
        return;
      }
      // Default: kembali ke Dashboard Finance
      navigate("/dashboardfinance");
      return;
    }

    if (fromPath) {
      navigate(fromPath, { replace: true });
      return;
    }

    if (role === "Driver" || role === "Employee") {
      navigate("/reimburse/history");
    } else {
      navigate(-1);
    }
  };

  const handleApprove = () => {
    setConfirmAction({ type: "approve", id: uuid });
    setShowConfirmModal(true);
  };

  const handleReject = () => {
    setConfirmAction({ type: "reject", id: uuid });
    setShowConfirmModal(true);
  };

  const handleTransferProofUpload = async (e) => {
    const files = Array.from(e.target.files);
    if (files.length === 0) return;

    setIsCompressing(true);

    try {
      // Validasi semua file terlebih dahulu
      for (const file of files) {
        const validation = validateImage(file);
        if (!validation.valid) {
          alert(validation.error);
          setIsCompressing(false);
          e.target.value = ''; // Reset input
          return;
        }
      }

      // Kompresi semua foto secara paralel
      const compressedFiles = await Promise.all(
        files.map(async (file) => await compressImage(file))
      );

      setTransferProofFiles(compressedFiles);
    } catch (error) {
      console.error('Error compressing transfer proof:', error);
      alert('Gagal mengompresi foto. Silakan coba lagi.');
      e.target.value = ''; // Reset input
    } finally {
      setIsCompressing(false);
    }
  };

  const removeTransferProofFile = (index) => {
    setTransferProofFiles((prev) => prev.filter((_, i) => i !== index));
  };

  const executeApprove = async () => {
    // Validate transfer proof only for personal source
    if (
      isPersonalSource &&
      (!transferProofFiles || transferProofFiles.length === 0)
    ) {
      alert(
        "Bukti transfer wajib diupload saat approve reimburse (uang pribadi)"
      );
      return;
    }

    // Validate approved amount
    const originalAmount = parseFloat(reimburseData?.amount || 0);
    const approvedAmountValue = approvedAmount
      ? parseFloat(approvedAmount.replace(/\./g, ""))
      : originalAmount;

    if (isNaN(approvedAmountValue) || approvedAmountValue < 0) {
      alert("Jumlah yang disetujui tidak valid");
      return;
    }

    const isPartialApproval = approvedAmountValue !== originalAmount;
    if (
      isPartialApproval &&
      (!partialApprovalReason || partialApprovalReason.trim() === "")
    ) {
      alert(
        "Alasan wajib diisi jika jumlah yang disetujui berbeda dari yang diajukan"
      );
      return;
    }

    try {
      setActionLoading(true);
      const formData = new FormData();

      // Append transfer proof files only for personal source
      if (isPersonalSource) {
        transferProofFiles.forEach((file) => {
          formData.append("transferProof", file);
        });
      } else {
        const base64 =
          "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+7qmkAAAAASUVORK5CYII=";
        const bin = atob(base64);
        const len = bin.length;
        const bytes = new Uint8Array(len);
        for (let i = 0; i < len; i++) bytes[i] = bin.charCodeAt(i);
        const blob = new Blob([bytes], { type: "image/png" });
        const file = new File([blob], "no-transfer-proof.png", {
          type: "image/png",
        });
        formData.append("transferProof", file);
      }

      // Append approved amount and partial approval reason
      // Normalize approved amount using computed value to avoid empty payload
      const normalizedApprovedAmount = String(approvedAmountValue);
      formData.append("approved_amount", normalizedApprovedAmount);
      console.log(
        "📤 DetailReimburse - Sending approved_amount:",
        normalizedApprovedAmount,
        "(original:",
        approvedAmount,
        ")"
      );

      if (isPartialApproval && partialApprovalReason.trim()) {
        formData.append(
          "partial_approval_reason",
          partialApprovalReason.trim()
        );
        console.log(
          "📤 DetailReimburse - Sending partial_approval_reason:",
          partialApprovalReason.trim()
        );
      } else {
        console.log(
          "📤 DetailReimburse - No partial approval reason (full approval)"
        );
      }

      // Append sourceType for backend context (compat with submission payload)
      if (reimburseData?.source_type) {
        formData.append("sourceType", String(reimburseData.source_type));
        formData.append("source_type", String(reimburseData.source_type));
      }

      // Explicitly inform backend when transfer proof is not applicable
      if (!isPersonalSource) {
        formData.append("no_transfer_proof", "true");
        formData.append("skipTransferProof", "true");
        formData.append("isNonPersonal", "true");
        formData.append("transferProofOptional", "true");
      }

      const response = await fetch(
        apiUrl(`/finance/reimburse/${uuid}/approve`),
        {
          method: "PUT",
          credentials: "include",
          body: formData,
        }
      );

      console.log("📡 DetailReimburse - Response status:", response.status);
      console.log("📡 DetailReimburse - Response ok:", response.ok);

      if (!response.ok) {
        const errorData = await response.json();
        console.error("❌ DetailReimburse - Error response:", errorData);
        throw new Error(errorData.message || "Gagal menyetujui reimburse");
      }

      const result = await response.json();
      console.log("✅ DetailReimburse - Success response:", result);

      // Show success message with approval details
      // approvedAmountValue and originalAmount are already declared above
      if (isPartialApproval) {
        setSuccessMessage(
          `Reimburse disetujui sebagian! Jumlah yang disetujui: Rp ${approvedAmountValue.toLocaleString(
            "id-ID"
          )} dari Rp ${originalAmount.toLocaleString("id-ID")} yang diajukan.`
        );
      } else {
        setSuccessMessage("Reimburse berhasil disetujui!");
      }
      setShowSuccessModal(true);
      setTransferProofFiles([]);
      setApprovedAmount("");
      setPartialApprovalReason("");

      // Dismiss submit notification (if any) related to this reimburse so it disappears after action
      try {
        console.log(
          `[DetailReimburse] Calling dismiss-by-reimburse for ${uuid} after approve`
        );
        const dismissResponse = await fetch(
          apiUrl(`/notifications/dismiss-by-reimburse/${uuid}`),
          {
            method: "PATCH",
            credentials: "include",
          }
        );
        const dismissData = await dismissResponse.json();
        console.log(
          `[DetailReimburse] Dismiss response:`,
          dismissResponse.status,
          dismissData
        );
        if (window.refreshNotifications) {
          window.refreshNotifications();
        }
      } catch (e) {
        console.error(
          "[DetailReimburse] Failed to dismiss submit notification after approve:",
          e
        );
      }

      await fetchReimburseData();
    } catch (err) {
      setError(err.message);
    } finally {
      setActionLoading(false);
    }
  };

  const executeReject = async () => {
    try {
      setActionLoading(true);
      const response = await fetch(
        apiUrl(`/finance/reimburse/${uuid}/reject`),
        {
          method: "PUT",
          credentials: "include",
          headers: {
            "Content-Type": "application/json",
          },
          body: JSON.stringify({ rejection_reason: rejectReason }),
        }
      );

      if (!response.ok) {
        throw new Error("Gagal menolak reimburse");
      }

      setSuccessMessage("Reimburse berhasil ditolak");
      setShowSuccessModal(true);

      // Dismiss submit notification (if any) related to this reimburse so it disappears after action
      try {
        console.log(
          `[DetailReimburse] Calling dismiss-by-reimburse for ${uuid} after reject`
        );
        const dismissResponse = await fetch(
          apiUrl(`/notifications/dismiss-by-reimburse/${uuid}`),
          {
            method: "PATCH",
            credentials: "include",
          }
        );
        const dismissData = await dismissResponse.json();
        console.log(
          `[DetailReimburse] Dismiss response:`,
          dismissResponse.status,
          dismissData
        );
        if (window.refreshNotifications) {
          window.refreshNotifications();
        }
      } catch (e) {
        console.error(
          "[DetailReimburse] Failed to dismiss submit notification after reject:",
          e
        );
      }

      await fetchReimburseData();
    } catch (err) {
      setError(err.message);
    } finally {
      setActionLoading(false);
    }
  };

  const handleConfirmAction = async () => {
    if (!confirmAction) return;

    if (confirmAction.type === "approve") {
      await executeApprove();
    } else if (confirmAction.type === "reject") {
      if (!rejectReason.trim()) {
        alert("Mohon isi alasan penolakan");
        return;
      }
      await executeReject();
    }

    setShowConfirmModal(false);
    setConfirmAction(null);
    setRejectReason("");
  };

  // Always render - use conditional rendering in JSX instead of early return
  // This ensures hooks are always called with the same number every render
  return (
    <Layout>
      {/* Permission Check - Only show if role is loaded */}
      {roleLoaded && !canViewDetail ? (
        <div className="bg-white rounded-[8px] min-h-screen p-6">
          <div className="bg-red-100 border border-red-400 text-red-700 px-4 py-3 rounded mb-4">
            <h2 className="font-bold text-lg mb-2">Akses Ditolak</h2>
            <p>Anda tidak memiliki izin untuk melihat detail reimburse.</p>
            <p className="text-sm mt-2">Role: {role || "Tidak terdeteksi"}</p>
          </div>
        </div>
      ) : !roleLoaded || loading ? (
        <div className="bg-white rounded-[8px] min-h-screen p-6">
          <div className="text-center py-8">
            <div className="inline-block animate-spin rounded-full h-8 w-8 border-b-2 border-[#2671D9]"></div>
            <p className="mt-2 text-gray-600">Memuat data reimburse...</p>
          </div>
        </div>
      ) : error ? (
        <div className="bg-white rounded-[8px] min-h-screen p-6">
          <div className="bg-red-100 border border-red-400 text-red-700 px-4 py-3 rounded mb-4">
            Error: {error}
          </div>
        </div>
      ) : !reimburseData ? (
        <div className="bg-white rounded-[8px] min-h-screen p-6">
          <div className="text-center py-8 text-gray-500">
            Data reimburse tidak ditemukan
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
                  Detail Reimburse
                </h1>
              </div>
              <h1 className="text-[#9C9C9C] mt-1">
                Detail Pengajuan Reimburse
              </h1>
            </div>
            <div className="flex flex-wrap gap-2">
              {isFinanceRole && reimburseData?.status === "pending" && (
                <>
                  <button
                    onClick={handleApprove}
                    disabled={
                      actionLoading ||
                      (isPersonalSource && transferProofFiles.length === 0)
                    }
                    className="flex items-center bg-green-600 hover:bg-green-700 text-white font-bold text-xs px-3 py-2 rounded focus:outline-none focus:shadow-outline cursor-pointer disabled:bg-gray-400 disabled:cursor-not-allowed transition-colors"
                  >
                    <FaCheck className="mr-2" />
                    Approve
                  </button>
                  <button
                    onClick={handleReject}
                    disabled={actionLoading}
                    className="flex items-center bg-red-600 hover:bg-red-700 text-white font-bold text-xs px-3 py-2 rounded focus:outline-none focus:shadow-outline cursor-pointer disabled:bg-gray-400 transition-colors"
                  >
                    <FaTimes className="mr-2" />
                    Reject
                  </button>
                </>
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
            {/* Top Row: 2 Columns - Left: Bukti Nota & Bukti Foto, Right: Detail Reimburse */}
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 lg:gap-6 mb-6 lg:mb-8">
              {/* Left: Receipt Photos and Fuel Photos */}
              <div className="flex flex-col space-y-6">
                {/* Receipt Photos Section */}
                <div className="bg-white rounded-lg border border-gray-200 p-4 shadow-sm">
                  <h3 className="text-lg font-semibold text-[#1F5AAD] mb-4 flex items-center">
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
                        d="M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z"
                      />
                    </svg>
                    Bukti Nota
                  </h3>
                  <div className="space-y-4">
                    {(() => {
                      const photos = parsePhotos(reimburseData.receipt_photos);
                      return (
                        photos && Array.isArray(photos) && photos.length > 0
                      );
                    })() ? (
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                        {parsePhotos(reimburseData.receipt_photos).map(
                          (photo, index) => (
                            <div
                              key={index}
                              className="border border-gray-200 rounded-lg overflow-hidden hover:shadow-md transition-shadow"
                            >
                              <div className="relative">
                                <img
                                  src={`${API_BASE}/uploads/reimburse/${photo.filename}`}
                                  alt={`Bukti nota ${index + 1}`}
                                  className="w-full h-48 sm:h-40 object-cover cursor-pointer hover:opacity-90 transition-opacity"
                                  onClick={() =>
                                    window.open(
                                      `${API_BASE}/uploads/reimburse/${photo.filename}`,
                                      "_blank"
                                    )
                                  }
                                  onError={(e) => {
                                    e.target.style.display = "none";
                                    if (e.target.nextSibling) {
                                      e.target.nextSibling.style.display =
                                        "flex";
                                    }
                                  }}
                                  loading="lazy"
                                />
                                <div
                                  className="absolute inset-0 bg-gray-100 flex items-center justify-center hidden"
                                  style={{ display: "none" }}
                                >
                                  <div className="text-center">
                                    <FaDownload className="text-2xl text-gray-400 mx-auto mb-2" />
                                    <p className="text-sm text-gray-500">
                                      Klik untuk melihat
                                    </p>
                                  </div>
                                </div>
                              </div>
                              <div className="p-3 bg-gray-50">
                                <div className="flex items-center justify-between">
                                  <div className="flex items-center space-x-2 flex-1 min-w-0">
                                    <FaEye className="text-blue-500 flex-shrink-0" />
                                    <span className="text-sm text-gray-600 truncate">
                                      {photo.originalname || photo.filename}
                                    </span>
                                  </div>
                                  <button
                                    onClick={() =>
                                      window.open(
                                        `${API_BASE}/uploads/reimburse/${photo.filename}`,
                                        "_blank"
                                      )
                                    }
                                    className="text-blue-500 hover:text-blue-700 p-1 flex-shrink-0 ml-2"
                                    title="Buka di tab baru"
                                  >
                                    <FaDownload className="text-sm" />
                                  </button>
                                </div>
                              </div>
                            </div>
                          )
                        )}
                      </div>
                    ) : (
                      <div className="text-center py-8 text-gray-500 bg-gray-50 rounded-lg">
                        <FaEye className="text-3xl mx-auto mb-2 text-gray-400" />
                        <p>Tidak ada bukti nota</p>
                      </div>
                    )}
                  </div>
                </div>

                {/* Fuel Photos Section */}
                <div className="bg-white rounded-lg border border-gray-200 p-4 shadow-sm">
                  <h3 className="text-lg font-semibold text-[#1F5AAD] mb-4 flex items-center">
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
                        d="M3 9a2 2 0 012-2h.93a2 2 0 001.664-.89l.812-1.22A2 2 0 0110.07 4h3.86a2 2 0 011.664.89l.812 1.22A2 2 0 0018.07 7H19a2 2 0 012 2v9a2 2 0 01-2 2H5a2 2 0 01-2-2V9z"
                      />
                      <path
                        strokeLinecap="round"
                        strokeLinejoin="round"
                        strokeWidth={2}
                        d="M15 13a3 3 0 11-6 0 3 3 0 016 0z"
                      />
                    </svg>
                    Bukti Foto
                  </h3>
                  <div className="space-y-4">
                    {(() => {
                      const photos = parsePhotos(reimburseData.fuel_photos);
                      return (
                        photos && Array.isArray(photos) && photos.length > 0
                      );
                    })() ? (
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                        {parsePhotos(reimburseData.fuel_photos).map(
                          (photo, index) => (
                            <div
                              key={index}
                              className="border border-gray-200 rounded-lg overflow-hidden hover:shadow-md transition-shadow"
                            >
                              <div className="relative">
                                <img
                                  src={`${API_BASE}/uploads/reimburse/${photo.filename}`}
                                  alt={`Bukti tempat ${index + 1}`}
                                  className="w-full h-48 sm:h-40 object-cover cursor-pointer hover:opacity-90 transition-opacity"
                                  onClick={() =>
                                    window.open(
                                      `${API_BASE}/uploads/reimburse/${photo.filename}`,
                                      "_blank"
                                    )
                                  }
                                  onError={(e) => {
                                    e.target.style.display = "none";
                                    if (e.target.nextSibling) {
                                      e.target.nextSibling.style.display =
                                        "flex";
                                    }
                                  }}
                                  loading="lazy"
                                />
                                <div
                                  className="absolute inset-0 bg-gray-100 flex items-center justify-center hidden"
                                  style={{ display: "none" }}
                                >
                                  <div className="text-center">
                                    <FaDownload className="text-2xl text-gray-400 mx-auto mb-2" />
                                    <p className="text-sm text-gray-500">
                                      Klik untuk melihat
                                    </p>
                                  </div>
                                </div>
                              </div>
                              <div className="p-3 bg-gray-50">
                                <div className="flex items-center justify-between">
                                  <div className="flex items-center space-x-2 flex-1 min-w-0">
                                    <FaEye className="text-blue-500 flex-shrink-0" />
                                    <span className="text-sm text-gray-600 truncate">
                                      {photo.originalname || photo.filename}
                                    </span>
                                  </div>
                                  <button
                                    onClick={() =>
                                      window.open(
                                        `${API_BASE}/uploads/reimburse/${photo.filename}`,
                                        "_blank"
                                      )
                                    }
                                    className="text-blue-500 hover:text-blue-700 p-1 flex-shrink-0 ml-2"
                                    title="Buka di tab baru"
                                  >
                                    <FaDownload className="text-sm" />
                                  </button>
                                </div>
                              </div>
                            </div>
                          )
                        )}
                      </div>
                    ) : (
                      <div className="text-center py-8 text-gray-500 bg-gray-50 rounded-lg">
                        <FaEye className="text-3xl mx-auto mb-2 text-gray-400" />
                        <p>Tidak ada bukti tempat</p>
                      </div>
                    )}
                  </div>
                </div>
              </div>

              {/* Right: Detail Reimburse */}
              <div className="flex-1">
                <div className="bg-white rounded-lg border border-gray-200 p-4 sm:p-6 shadow-sm">
                  <h3 className="text-lg font-semibold text-[#1F5AAD] mb-4 flex items-center">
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
                        d="M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z"
                      />
                    </svg>
                    Detail Reimburse
                  </h3>
                  <div className="space-y-4">
                    <div className="flex flex-col sm:flex-row sm:items-center border-b border-gray-200 pb-3 gap-2">
                      <label className="block text-[#6B7FBD] text-sm font-semibold w-full sm:w-40 flex-shrink-0">
                        Pengemudi
                      </label>
                      <p className="text-gray-800 font-medium flex-1">
                        {reimburseData.driver?.name ||
                          reimburseData.trip?.driver?.name ||
                          reimburseData.driver_name ||
                          "-"}
                      </p>
                    </div>
                    <div className="flex flex-col sm:flex-row sm:items-center border-b border-gray-200 pb-3 gap-2">
                      <label className="block text-[#6B7FBD] text-sm font-semibold w-full sm:w-40 flex-shrink-0">
                        Yang Mengajukan
                      </label>
                      <p className="text-gray-800 font-medium flex-1">
                        {reimburseData.submitter_name &&
                        reimburseData.submitter_role ? (
                          <>
                            <span className="font-semibold">
                              {reimburseData.submitter_name}
                            </span>
                            <span className="text-gray-500 text-xs ml-2">
                              ({reimburseData.submitter_role})
                            </span>
                          </>
                        ) : (
                          reimburseData.driver?.name ||
                          reimburseData.trip?.driver?.name ||
                          reimburseData.driver_name ||
                          "-"
                        )}
                      </p>
                    </div>
                    <div className="flex flex-col sm:flex-row sm:items-center border-b border-gray-200 pb-3 gap-2">
                      <label className="block text-[#6B7FBD] text-sm font-semibold w-full sm:w-40 flex-shrink-0">
                        Employee (Peminjam)
                      </label>
                      <p className="text-gray-800 font-medium flex-1">
                        {reimburseData.trip?.user?.name ||
                          reimburseData.employee_name ||
                          "-"}
                      </p>
                    </div>
                    <div className="flex flex-col sm:flex-row sm:items-center border-b border-gray-200 pb-3 gap-2">
                      <label className="block text-[#6B7FBD] text-sm font-semibold w-full sm:w-40 flex-shrink-0">
                        Mobil
                      </label>
                      <p className="text-gray-800 font-medium flex-1">
                        {reimburseData.trip?.mobil
                          ? `${
                              reimburseData.trip.mobil.tipe ||
                              reimburseData.trip.mobil.nama ||
                              "-"
                            } - ${reimburseData.trip.mobil.no_polisi || "-"}`
                          : "-"}
                      </p>
                    </div>
                    <div className="flex flex-col sm:flex-row sm:items-center border-b border-gray-200 pb-3 gap-2">
                      <label className="block text-[#6B7FBD] text-sm font-semibold w-full sm:w-40 flex-shrink-0">
                        Tujuan
                      </label>
                      <p className="text-gray-800 font-medium flex-1">
                        {reimburseData.trip?.destination ||
                          reimburseData.destination ||
                          reimburseData.trip?.purpose ||
                          reimburseData.purpose ||
                          "-"}
                      </p>
                    </div>
                    <div className="flex flex-col sm:flex-row sm:items-center border-b border-gray-200 pb-3 gap-2">
                      <label className="block text-[#6B7FBD] text-sm font-semibold w-full sm:w-40 flex-shrink-0">
                        Tanggal Perjalanan
                      </label>
                      <p className="text-gray-800 font-medium flex-1">
                        {(reimburseData.trip?.borrowed_at_plan ||
                          reimburseData.borrowed_at_plan ||
                          reimburseData.trip?.borrowed_at)
                          ? formatDateTimeIndonesiaFull(
                              reimburseData.trip?.borrowed_at_plan ||
                              reimburseData.borrowed_at_plan ||
                              reimburseData.trip?.borrowed_at
                            )
                          : "-"}
                      </p>
                    </div>
                    <div className="flex flex-col sm:flex-row sm:items-center border-b border-gray-200 pb-3 gap-2">
                      <label className="block text-[#6B7FBD] text-sm font-semibold w-full sm:w-40 flex-shrink-0">
                        Tanggal Pengeluaran
                      </label>
                      <p className="text-gray-800 font-medium flex-1">
                        {reimburseData.date
                          ? formatDateTimeIndonesiaFull(reimburseData.date)
                          : "-"}
                      </p>
                    </div>
                    <div className="flex flex-col sm:flex-row sm:items-center border-b border-gray-200 pb-3 gap-2">
                      <label className="block text-[#6B7FBD] text-sm font-semibold w-full sm:w-40 flex-shrink-0">
                        Lokasi Pengeluaran
                      </label>
                      <p className="text-gray-800 font-medium flex-1">
                        {reimburseData.fuel_station ||
                          reimburseData.expense_location ||
                          "-"}
                      </p>
                    </div>
                    <div className="flex flex-col sm:flex-row sm:items-center border-b border-gray-200 pb-3 gap-2">
                      <label className="block text-[#6B7FBD] text-sm font-semibold w-full sm:w-40 flex-shrink-0">
                        Deskripsi
                      </label>
                      <p className="text-gray-800 font-medium flex-1">
                        {reimburseData.description || "-"}
                      </p>
                    </div>
                    <div className="flex flex-col sm:flex-row sm:items-center border-b border-gray-200 pb-3 gap-2">
                      <label className="block text-[#6B7FBD] text-sm font-semibold w-full sm:w-40 flex-shrink-0">
                        Jumlah Diajukan
                      </label>
                      <p className="text-gray-800 font-medium flex-1 text-lg font-bold">
                        Rp{" "}
                        {parseFloat(reimburseData.amount || 0).toLocaleString(
                          "id-ID",
                          {
                            minimumFractionDigits: 0,
                            maximumFractionDigits: 0,
                          }
                        )}
                      </p>
                    </div>
                    {/* Jumlah yang Disetujui - selalu tampilkan jika sudah approved */}
                    {reimburseData.status === "approved" &&
                      reimburseData.approved_amount && (
                        <>
                          <div className="bg-green-50 border border-green-200 rounded-lg p-4">
                            <div className="flex items-center gap-2 mb-2">
                              <FaCheckCircle className="text-green-600" />
                              <label className="block text-[#6B7FBD] text-sm font-semibold">
                                Jumlah yang Disetujui
                              </label>
                            </div>
                            <p className="text-gray-800 font-medium text-green-600 font-bold text-lg">
                              Rp{" "}
                              {parseFloat(
                                reimburseData.approved_amount
                              ).toLocaleString("id-ID", {
                                minimumFractionDigits: 0,
                                maximumFractionDigits: 0,
                              })}
                            </p>
                          </div>
                          {/* Tampilkan alasan pemotongan jika ada perbedaan */}
                          {parseFloat(reimburseData.approved_amount) !==
                            parseFloat(reimburseData.amount || 0) && (
                            <>
                              <div className="bg-red-50 border border-red-200 rounded-lg p-4">
                                <label className="block text-[#6B7FBD] text-sm font-semibold mb-2">
                                  Selisih
                                </label>
                                <p className="text-gray-800 font-medium text-red-600 font-bold text-lg">
                                  Rp{" "}
                                  {(
                                    parseFloat(reimburseData.amount || 0) -
                                    parseFloat(reimburseData.approved_amount)
                                  ).toLocaleString("id-ID", {
                                    minimumFractionDigits: 0,
                                    maximumFractionDigits: 0,
                                  })}
                                </p>
                              </div>
                              {reimburseData.partial_approval_reason && (
                                <div className="bg-orange-50 border border-orange-200 rounded-lg p-4">
                                  <label className="block text-[#6B7FBD] text-sm font-semibold mb-2">
                                    Alasan Pemotongan
                                  </label>
                                  <p className="text-gray-800 font-medium text-orange-600">
                                    {reimburseData.partial_approval_reason}
                                  </p>
                                </div>
                              )}
                            </>
                          )}
                        </>
                      )}
                    <div className="flex flex-col sm:flex-row sm:items-center border-b border-gray-200 pb-3 gap-2">
                      <label className="block text-[#6B7FBD] text-sm font-semibold w-full sm:w-40 flex-shrink-0">
                        Sumber Dana
                      </label>
                      <div className="flex-1">
                        {(() => {
                          const type = (
                            reimburseData.source_type || "personal"
                          ).toLowerCase();
                          if (type === "company_wallet") {
                            return (
                              <span className="inline-block px-2 py-1 rounded-full font-medium bg-blue-50/60 border border-blue-200 text-blue-600">
                                Kas Perusahaan
                              </span>
                            );
                          }
                          if (type === "advance") {
                            return (
                              <span className="inline-block px-2 py-1 rounded-full font-medium bg-amber-50/60 border border-amber-200 text-amber-600">
                                Dana Advance
                              </span>
                            );
                          }
                          return (
                            <span className="inline-block px-2 py-1 rounded-full font-medium bg-yellow-50/60 border border-yellow-200 text-yellow-600">
                              Uang Pribadi
                            </span>
                          );
                        })()}
                      </div>
                    </div>
                    {/* Informasi Rekening - hanya tampil untuk Dana Pribadi */}
                    {isPersonalSource && (
                      <>
                        <div className="flex flex-col sm:flex-row sm:items-center border-b border-gray-200 pb-3 gap-2">
                          <label className="block text-[#6B7FBD] text-sm font-semibold w-full sm:w-40 flex-shrink-0">
                            Nomor Rekening
                          </label>
                          <p className="text-gray-800 font-medium flex-1">
                            {reimburseData.account_number || "-"}
                          </p>
                        </div>
                        <div className="flex flex-col sm:flex-row sm:items-center border-b border-gray-200 pb-3 gap-2">
                          <label className="block text-[#6B7FBD] text-sm font-semibold w-full sm:w-40 flex-shrink-0">
                            Nama Bank
                          </label>
                          <p className="text-gray-800 font-medium flex-1">
                            {reimburseData.bank_name || "-"}
                          </p>
                        </div>
                        <div className="flex flex-col sm:flex-row sm:items-center border-b border-gray-200 pb-3 gap-2">
                          <label className="block text-[#6B7FBD] text-sm font-semibold w-full sm:w-40 flex-shrink-0">
                            Nama Pemilik Rekening
                          </label>
                          <p className="text-gray-800 font-medium flex-1">
                            {reimburseData.account_owner_name || "-"}
                          </p>
                        </div>
                      </>
                    )}
                    {reimburseData.rejection_reason && (
                      <div className="flex flex-col sm:flex-row sm:items-start border-b border-gray-200 pb-3 gap-2">
                        <label className="block text-[#6B7FBD] text-sm font-semibold w-full sm:w-40 flex-shrink-0">
                          Alasan Penolakan
                        </label>
                        <p className="text-gray-800 font-medium text-red-600 flex-1">
                          {reimburseData.rejection_reason}
                        </p>
                      </div>
                    )}
                  </div>
                </div>
              </div>
            </div>

            {/* Transfer Proof Section - tampil hanya untuk dana pribadi */}
            {isPersonalSource &&
              reimburseData.status?.toLowerCase() === "approved" &&
              reimburseData.transfer_proof && (
                <div className="mt-6 bg-green-50 border border-green-200 rounded-lg p-4 sm:p-6 shadow-sm">
                  <div className="flex items-center mb-4">
                    <FaCheckCircle className="text-green-600 text-2xl mr-3 flex-shrink-0" />
                    <h3 className="text-lg font-semibold text-green-800">
                      Bukti Transfer dari Finance
                    </h3>
                  </div>
                  <p className="text-sm text-gray-600 mb-4">
                    {role === "Driver" || role === "Employee"
                      ? "Bukti transfer pembayaran reimburse Anda telah diupload oleh Finance. Silakan cek bukti transfer di bawah ini."
                      : "Bukti transfer yang telah diupload untuk reimburse ini."}
                  </p>
                  {reimburseData.transfer_proof_uploaded_at && (
                    <p className="text-xs text-gray-500 mb-4">
                      Diupload pada:{" "}
                      {formatDateTimeIndonesiaFull(
                        reimburseData.transfer_proof_uploaded_at
                      )}
                    </p>
                  )}
                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                    {(() => {
                      const transferProofs = parsePhotos(
                        reimburseData.transfer_proof
                      );
                      return transferProofs &&
                        Array.isArray(transferProofs) &&
                        transferProofs.length > 0 ? (
                        transferProofs.map((proof, index) => {
                          // Handle different proof formats
                          let proofFilename = '';
                          let imageUrl = '';
                          
                          // Use API_BASE for image URLs (empty string in production = relative path)
                          const baseUrl = API_BASE || '';
                          
                          if (typeof proof === 'string') {
                            proofFilename = proof;
                            imageUrl = `${baseUrl}/uploads/reimburse/${proof}`;
                          } else if (proof.url) {
                            // Replace any absolute URL with baseUrl
                            imageUrl = proof.url.replace(/^https?:\/\/[^/]+/, baseUrl);
                            proofFilename = proof.filename || proof.originalname || proof.url;
                          } else if (proof.path) {
                            if (proof.path.startsWith('http')) {
                              // Replace 10.0.2.2 with localhost for web
                              imageUrl = proof.path.replace('http://10.0.2.2:5000', baseUrl);
                            } else {
                              // Handle Windows path like D:\PROJECTKU\...
                              const pathParts = proof.path.split('\\');
                              const filename = pathParts[pathParts.length - 1];
                              imageUrl = `${baseUrl}/uploads/reimburse/${filename}`;
                            }
                            proofFilename = proof.filename || proof.originalname || proof.path;
                          } else if (proof.filename) {
                            proofFilename = proof.filename;
                            imageUrl = `${baseUrl}/uploads/reimburse/${proof.filename}`;
                          } else {
                            proofFilename = `Bukti transfer ${index + 1}`;
                            imageUrl = '';
                          }
                          
                          console.log(`Proof ${index}:`, proof, 'Image URL:', imageUrl);
                          
                          return (
                          <div
                            key={index}
                            className="border border-gray-200 rounded-lg overflow-hidden hover:shadow-md transition-shadow bg-white"
                          >
                            <div className="relative">
                              <img
                                src={imageUrl}
                                alt={`Bukti transfer ${index + 1}`}
                                className="w-full h-48 sm:h-40 object-cover cursor-pointer hover:opacity-90 transition-opacity"
                                onClick={() => window.open(imageUrl, "_blank")}
                                onError={(e) => {
                                  console.error('Error loading transfer proof image:', imageUrl, e);
                                  e.target.style.display = "none";
                                  if (e.target.nextSibling) {
                                    e.target.nextSibling.style.display = "flex";
                                  }
                                }}
                                loading="lazy"
                              />
                              <div
                                className="absolute inset-0 bg-gray-100 flex items-center justify-center hidden"
                                style={{ display: "none" }}
                              >
                                <div className="text-center">
                                  <FaDownload className="text-2xl text-gray-400 mx-auto mb-2" />
                                  <p className="text-sm text-gray-500">
                                    Klik untuk melihat
                                  </p>
                                </div>
                              </div>
                            </div>
                            <div className="p-3 bg-gray-50">
                              <div className="flex items-center justify-between">
                                <div className="flex items-center space-x-2 flex-1 min-w-0">
                                  <FaEye className="text-blue-500 flex-shrink-0" />
                                  <span className="text-sm text-gray-600 truncate">
                                    {proofFilename}
                                  </span>
                                </div>
                                <button
                                  onClick={() => window.open(imageUrl, "_blank")}
                                  className="text-blue-500 hover:text-blue-700 p-1 flex-shrink-0 ml-2"
                                  title="Buka di tab baru"
                                >
                                  <FaDownload className="text-sm" />
                                </button>
                              </div>
                            </div>
                          </div>
                        );
                        })
                      ) : (
                        <div className="col-span-full text-center py-8 text-gray-500 bg-white rounded-lg">
                          <FaEye className="text-3xl mx-auto mb-2 text-gray-400" />
                          <p>Tidak ada bukti transfer</p>
                        </div>
                      );
                    })()}
                  </div>
                </div>
              )}

            {/* Partial Approval Section (only for Finance/Admin when pending) */}
            {isFinanceRole &&
              reimburseData.status?.toLowerCase() === "pending" && (
                <div className="mt-6 bg-blue-50 border border-blue-200 rounded-lg p-4 sm:p-6 shadow-sm">
                  <h3 className="text-lg font-semibold text-[#1F5AAD] mb-4 flex items-center">
                    <FaCheckCircle className="mr-2 text-blue-600 flex-shrink-0" />
                    Pengaturan Persetujuan Reimburse
                  </h3>

                  {/* Approved Amount Input */}
                  <div className="mb-4 bg-white p-4 rounded-lg border border-gray-200 shadow-sm">
                    <label className="block text-sm font-semibold text-gray-700 mb-2">
                      Total Reimburse yang Disetujui{" "}
                      <span className="text-red-500">*</span>
                    </label>
                    <div className="flex items-center space-x-2">
                      <span className="text-gray-700 font-medium">Rp</span>
                      <input
                        type="text"
                        value={approvedAmount}
                        onChange={(e) => {
                          const value = e.target.value.replace(/[^\d.]/g, "");
                          const numericValue = value.replace(/\./g, "");
                          if (numericValue === "" || !isNaN(numericValue)) {
                            setApprovedAmount(value);
                          }
                        }}
                        onBlur={(e) => {
                          const numericValue =
                            parseFloat(e.target.value.replace(/\./g, "")) || 0;
                          setApprovedAmount(
                            numericValue.toLocaleString("id-ID")
                          );
                        }}
                        placeholder={
                          reimburseData?.amount
                            ? parseFloat(reimburseData.amount).toLocaleString(
                                "id-ID"
                              )
                            : "0"
                        }
                        className="flex-1 border-2 border-gray-300 rounded-lg px-4 py-2 text-base sm:text-lg font-semibold focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
                      />
                    </div>
                    <div className="mt-2 space-y-1">
                      <p className="text-sm text-gray-600">
                        <span className="font-semibold">
                          Jumlah yang diajukan:
                        </span>{" "}
                        Rp{" "}
                        {reimburseData?.amount
                          ? parseFloat(reimburseData.amount).toLocaleString(
                              "id-ID"
                            )
                          : "0"}
                      </p>
                      {approvedAmount &&
                        parseFloat(approvedAmount.replace(/\./g, "")) !==
                          parseFloat(reimburseData?.amount || 0) && (
                          <div className="mt-2 p-2 bg-orange-50 border border-orange-200 rounded">
                            <p className="text-sm text-orange-700 font-semibold">
                              ⚠️ Jumlah berbeda: Rp{" "}
                              {Math.abs(
                                parseFloat(approvedAmount.replace(/\./g, "")) -
                                  parseFloat(reimburseData?.amount || 0)
                              ).toLocaleString("id-ID")}
                              {parseFloat(approvedAmount.replace(/\./g, "")) <
                              parseFloat(reimburseData?.amount || 0)
                                ? " (Dikurangi)"
                                : " (Ditambah)"}
                            </p>
                          </div>
                        )}
                    </div>
                  </div>

                  {/* Partial Approval Reason Input (shown only if amount differs) */}
                  {approvedAmount &&
                    parseFloat(approvedAmount.replace(/\./g, "")) !==
                      parseFloat(reimburseData?.amount || 0) && (
                      <div className="mb-4 bg-white p-4 rounded-lg border border-gray-200 shadow-sm">
                        <label className="block text-sm font-semibold text-gray-700 mb-2">
                          Alasan Pengurangan/Penambahan Jumlah{" "}
                          <span className="text-red-500">*</span>
                        </label>
                        <textarea
                          value={partialApprovalReason}
                          onChange={(e) =>
                            setPartialApprovalReason(e.target.value)
                          }
                          placeholder="Contoh: Biaya terlalu tinggi, tidak sesuai dengan kebijakan perusahaan, biaya parkir tidak sesuai dengan lokasi, dll."
                          rows={4}
                          className="w-full border-2 border-gray-300 rounded-lg px-4 py-2 focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-blue-500 resize-none"
                        />
                        <p className="text-xs text-orange-600 mt-2 font-medium">
                          ⚠️ Wajib diisi karena jumlah yang disetujui berbeda
                          dari yang diajukan
                        </p>
                      </div>
                    )}

                  {/* Transfer Proof Upload Section - only for personal source */}
                  {isPersonalSource && (
                    <div className="mt-6">
                      <h3 className="text-lg font-semibold text-[#1F5AAD] mb-4">
                        Upload Bukti Transfer
                      </h3>
                      <div className="border-2 border-dashed border-gray-300 rounded-lg p-4 sm:p-6">
                        <input
                          type="file"
                          id="transfer-proof-upload"
                          multiple
                          accept="image/*"
                          onChange={handleTransferProofUpload}
                          className="hidden"
                          disabled={isCompressing}
                        />
                        <label
                          htmlFor="transfer-proof-upload"
                          className={`cursor-pointer flex flex-col items-center ${isCompressing ? 'opacity-50 cursor-not-allowed' : ''}`}
                        >
                          <FaUpload className="w-6 h-6 text-gray-400 mb-2" />
                          <span className="text-sm text-gray-600 text-center">
                            {isCompressing ? 'Mengompresi foto...' : 'Upload Bukti Transfer'}
                          </span>
                          <span className="text-xs text-gray-400 text-center">
                            (Wajib, minimal 1 foto, Max 2MB setelah kompresi)
                          </span>
                          {transferProofFiles.length > 0 && (
                            <div className="mt-2 text-sm text-blue-600 font-semibold">
                              {transferProofFiles.length} file terupload
                            </div>
                          )}
                        </label>
                      </div>

                      {transferProofFiles.length > 0 && (
                        <div className="mt-3 space-y-2">
                          {transferProofFiles.map((file, index) => (
                            <div
                              key={index}
                              className="flex items-center justify-between bg-gray-50 p-3 rounded-lg border border-gray-200 text-sm"
                            >
                              <span className="text-gray-700 truncate flex-1 min-w-0">
                                {file.name}
                              </span>
                              <button
                                onClick={() => removeTransferProofFile(index)}
                                className="text-red-500 hover:text-red-700 cursor-pointer ml-2 flex-shrink-0"
                                title="Hapus file"
                              >
                                <FaTrash className="w-4 h-4" />
                              </button>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  )}
                </div>
              )}
          </div>
        </div>
      )}

      {/* Confirm Modal */}
      <ConfirmModal
        isOpen={showConfirmModal}
        onClose={() => {
          setShowConfirmModal(false);
          setConfirmAction(null);
          setRejectReason("");
        }}
        onConfirm={handleConfirmAction}
        loading={actionLoading}
        title={
          confirmAction?.type === "approve"
            ? "Konfirmasi Persetujuan"
            : "Konfirmasi Penolakan"
        }
        message={
          confirmAction?.type === "approve"
            ? isPersonalSource
              ? "Apakah Anda yakin ingin menyetujui reimburse ini? Pastikan bukti transfer sudah diupload."
              : "Apakah Anda yakin ingin menyetujui reimburse ini?"
            : "Apakah Anda yakin ingin menolak reimburse ini?"
        }
        type={confirmAction?.type === "approve" ? "success" : "danger"}
        action={confirmAction?.type === "approve" ? "approve" : "reject"}
        confirmText={confirmAction?.type === "approve" ? "Setujui" : "Tolak"}
        showIcon={true}
      />

      {/* Reject Reason Input Modal */}
      <ConfirmModal
        isOpen={showConfirmModal && confirmAction?.type === "reject"}
        onClose={() => {
          setShowConfirmModal(false);
          setConfirmAction(null);
          setRejectReason("");
        }}
        onConfirm={handleConfirmAction}
        loading={actionLoading}
        title="Alasan Penolakan"
        message={
          <textarea
            value={rejectReason}
            onChange={(e) => setRejectReason(e.target.value)}
            placeholder="Masukkan alasan penolakan reimburse..."
            className="w-full h-24 p-3 border border-gray-300 rounded-lg resize-none focus:ring-2 focus:ring-red-500 focus:border-red-500"
            required
          />
        }
        type="danger"
        action="reject"
        confirmText="Tolak"
        cancelText="Batal"
        confirmDisabled={!rejectReason.trim()}
        customContent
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

export default DetailReimburse;
