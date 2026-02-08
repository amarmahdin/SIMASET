import React, { useState, useEffect, useCallback } from "react";
import { useNavigate, useParams, useLocation } from "react-router-dom";
import { FaArrowLeft, FaCheck, FaTimes, FaClock, FaCheckCircle, FaTimesCircle, FaUpload, FaTrash, FaEye, FaDownload } from "react-icons/fa";
import Layout from "../pages/Layout";
import { useSelector } from "react-redux";
import ConfirmModal from "./ConfirmModal";
import { compressImage, validateImage } from "../utils/imageCompression";
import { formatDateTimeIndonesiaFull } from "../utils/dateFormat";
import { apiUrl, API_BASE } from "../utils/apiBase";

const DetailAdvance = () => {
  const { uuid } = useParams();
  const navigate = useNavigate();
  const location = useLocation();
  const { role } = useSelector((state) => state.auth);
  
  const [advanceData, setAdvanceData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [actionLoading, setActionLoading] = useState(false);
  const [showConfirmModal, setShowConfirmModal] = useState(false);
  const [confirmAction, setConfirmAction] = useState(null);
  const [rejectReason, setRejectReason] = useState('');
  const [approvedAmount, setApprovedAmount] = useState('');
  const [partialApprovalReason, setPartialApprovalReason] = useState('');
  const [transferProofFiles, setTransferProofFiles] = useState([]);
  const [successMessage, setSuccessMessage] = useState('');
  const [showSuccessModal, setShowSuccessModal] = useState(false);
  const [lastActionType, setLastActionType] = useState(null); // 'approve' or 'reject'
  const [isCompressing, setIsCompressing] = useState(false);

  // Check if role has finance access (Finance, HRD, Superadmin, Administrator)
  const isFinanceRole = role === 'Finance' || 
                        role === 'Human Resource Development' || 
                        role === 'Superadmin' || 
                        role === 'Administrator';
  
  // Check if coming from Dashboard Finance
  // removed unused isFromDashboardFinance to satisfy lint

  // Helper function to parse metadata
  const parseMetadata = (metadata) => {
    try {
      if (!metadata) {
        console.log('parseMetadata: metadata is null/undefined');
        return null;
      }
      
      // If already an object, return as is
      if (typeof metadata === 'object' && !Array.isArray(metadata)) {
        console.log('parseMetadata: metadata is already an object:', metadata);
        return metadata;
      }
      
      // If string, try to parse as JSON
      if (typeof metadata === 'string') {
        try {
          const parsed = JSON.parse(metadata);
          console.log('parseMetadata: successfully parsed JSON string:', parsed);
          return parsed;
        } catch (e) {
          console.warn('parseMetadata: Failed to parse metadata as JSON:', e, 'Raw:', metadata);
          return null;
        }
      }
      
      console.log('parseMetadata: metadata is neither object nor string, type:', typeof metadata);
      return null;
    } catch (error) {
      console.error('parseMetadata: Error parsing metadata:', error);
      return null;
    }
  };

  // Helper function to get transfer proofs
  const getTransferProofs = (metadata) => {
    if (!metadata) {
      console.log('getTransferProofs: metadata is null/undefined');
      return [];
    }
    
    const parsed = parseMetadata(metadata);
    if (!parsed) {
      console.log('getTransferProofs: parsed metadata is null');
      return [];
    }
    
    console.log('getTransferProofs: parsed metadata:', parsed);
    
    // Try multiple possible field names
    const proofs = parsed.transferProof || parsed.transfer_proof || parsed.transferProofFiles || [];
    console.log('getTransferProofs: found proofs:', proofs, 'Type:', typeof proofs, 'IsArray:', Array.isArray(proofs));
    
    // Ensure it's an array
    if (!Array.isArray(proofs)) {
      console.warn('getTransferProofs: proofs is not an array, returning empty array');
      return [];
    }
    
    return proofs;
  };

  const fetchAdvanceData = useCallback(async () => {
    try {
      setLoading(true);
      setError(null);
      const endpoint = isFinanceRole 
        ? apiUrl(`/finance/advance/${uuid}`)
        : apiUrl(`/advances`);
      
      const response = await fetch(endpoint, {
        credentials: "include",
      });
      
      if (!response.ok) {
        if (response.status === 404) {
          throw new Error("Pengajuan advance tidak ditemukan");
        } else {
          throw new Error("Gagal mengambil data pengajuan advance");
        }
      }
      
      const data = await response.json();
      let advanceDataToSet = data.data || data;
      
      // If employee, find the specific advance from list
      if (!isFinanceRole && Array.isArray(advanceDataToSet)) {
        const found = advanceDataToSet.find(a => a.uuid === uuid);
        if (!found) {
          throw new Error("Pengajuan advance tidak ditemukan");
        }
        advanceDataToSet = found;
      }
      
      // Ensure requester data is available - fetch if missing
      if (!advanceDataToSet.requester && advanceDataToSet.user_id) {
        try {
          const userResponse = await fetch(apiUrl(`/users/${advanceDataToSet.user_id}`), {
            credentials: "include",
          });
          if (userResponse.ok) {
            const userData = await userResponse.json();
            const requesterData = userData.data || userData;
            // Ensure role is available - backend returns role: { name: ... }
            if (requesterData.role && typeof requesterData.role === 'object' && requesterData.role.name) {
              requesterData.role = requesterData.role.name;
            } else if (requesterData.Role && requesterData.Role.name) {
              requesterData.role = requesterData.Role.name;
            }
            advanceDataToSet.requester = requesterData;
          }
        } catch (err) {
          console.warn('Failed to fetch requester data:', err);
        }
      }
      
        setAdvanceData(advanceDataToSet);
      
      // Set default approved amount
      if (advanceDataToSet.requested_amount) {
        setApprovedAmount(Number(advanceDataToSet.requested_amount).toLocaleString('id-ID'));
      }
    } catch (err) {
      setError(err.message);
      console.error("Error fetching advance data:", err);
    } finally {
      setLoading(false);
    }
  }, [uuid, isFinanceRole]);

  // Mark advance_approved notifications as read when viewing detail (for Employee/Driver)
  const markAdvanceApprovedAsRead = useCallback(async () => {
    if (!uuid || !role) return;
    
    // Only mark as read for Employee or Driver roles
    if (role !== 'Employee' && role !== 'Driver') return;
    
    try {
      // Mark advance_approved and advance_rejected notifications as read
      const response = await fetch(
        apiUrl(`/notifications/dismiss-by-advance/${uuid}`),
        {
          method: "PATCH",
          credentials: "include",
        }
      );
      
      if (response.ok) {
        console.log("✅ Marked advance_approved/advance_rejected notifications as read");
      }
    } catch (error) {
      console.error("Error marking advance_approved notifications as read:", error);
    }
  }, [uuid, role]);

  useEffect(() => {
    fetchAdvanceData();
    // Mark advance_approved notifications as read when viewing detail (only for Employee/Driver)
    if ((role === 'Employee' || role === 'Driver') && uuid) {
      markAdvanceApprovedAsRead();
    }
  }, [fetchAdvanceData, markAdvanceApprovedAsRead, role, uuid]);

  const handleBack = () => {
    const fromPath = location.state?.from;
    
    // Jika dari riwayat wallet, kembali ke riwayat wallet
    if (fromPath === '/wallet/history') {
      navigate('/wallet/history', { replace: true });
      return;
    }
    
    // Jika dari dashboard, kembali ke dashboard sesuai role
    if (isFinanceRole) {
      if (fromPath === '/dashboardfinance') {
        navigate('/dashboardfinance', { replace: true });
        return;
      }
      // Default untuk Finance: kembali ke dashboard finance
      navigate("/dashboardfinance", { replace: true });
      return;
    }
    
    // Untuk Employee
    if (fromPath === '/dashboardemployee') {
      navigate('/dashboardemployee', { replace: true });
      return;
    }
    
    // Jika ada fromPath lain, gunakan itu
    if (fromPath) {
      navigate(fromPath, { replace: true });
      return;
    }
    
    // Default: kembali ke dashboard sesuai role
    if (isFinanceRole) {
      navigate("/dashboardfinance", { replace: true });
    } else {
      navigate("/dashboardemployee", { replace: true });
    }
  };

  const handleApprove = () => {
    setConfirmAction({ type: 'approve' });
    setShowConfirmModal(true);
  };

  const handleReject = () => {
    setConfirmAction({ type: 'reject' });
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
    setTransferProofFiles(prev => prev.filter((_, i) => i !== index));
  };

  const executeApprove = async () => {
    if (!advanceData) return;
    
    // Validate transfer proof is required
    if (!transferProofFiles || transferProofFiles.length === 0) {
      alert('Bukti transfer wajib diupload saat approve advance');
      return;
    }
    
    const normalizedAmount = approvedAmount.replace(/[^\d]/g, '');
    const numericAmount = Number(normalizedAmount || 0);
    const originalAmount = Number(advanceData.requested_amount || 0);
    
    if (Number.isNaN(numericAmount) || numericAmount <= 0) {
      alert('Jumlah approval tidak valid');
      return;
    }

    // Validate partial approval reason if amount differs
    const isPartialApproval = numericAmount !== originalAmount;
    if (isPartialApproval && (!partialApprovalReason || partialApprovalReason.trim() === '')) {
      alert('Alasan wajib diisi jika jumlah yang disetujui berbeda dari yang diajukan');
      return;
    }

    setActionLoading(true);
    try {
      const formData = new FormData();
      
      // Append transfer proof files
      transferProofFiles.forEach((file) => {
        formData.append('transferProof', file);
      });

      // Append approved amount and partial approval reason
      const normalizedApprovedAmount = approvedAmount.replace(/\./g, '');
      formData.append('approvedAmount', normalizedApprovedAmount);
      if (isPartialApproval && partialApprovalReason.trim()) {
        formData.append('partial_approval_reason', partialApprovalReason.trim());
      }

      const response = await fetch(apiUrl(`/finance/advance/${advanceData.uuid}/approve`), {
        method: 'PUT',
        credentials: 'include',
        body: formData
      });

      if (!response.ok) {
        const text = await response.text();
        let message = 'Gagal menyetujui advance';
        try {
          const data = JSON.parse(text);
          message = data.message || data.msg || message;
        } catch {
          message = text || message;
        }
        throw new Error(message);
      }

      setShowConfirmModal(false);
      setTransferProofFiles([]);
      setApprovedAmount('');
      setPartialApprovalReason('');
      setSuccessMessage('Advance berhasil disetujui!');
      setLastActionType('approve');
      setShowSuccessModal(true);
      
      // Dismiss submit notification
      try {
        await fetch(apiUrl(`/notifications/dismiss-by-advance/${advanceData.uuid}`), {
          method: 'PATCH',
          credentials: 'include'
        });
        if (window.refreshNotifications) {
          window.refreshNotifications();
        }
      } catch (e) {
        console.error('Failed to dismiss notification:', e);
      }
      
      await fetchAdvanceData();
    } catch (error) {
      alert(error.message);
    } finally {
      setActionLoading(false);
    }
  };

  const executeReject = async () => {
    if (!advanceData) return;
    
    if (!rejectReason.trim()) {
      alert('Alasan penolakan harus diisi');
      return;
    }

    setActionLoading(true);
    try {
      const response = await fetch(apiUrl(`/finance/advance/${advanceData.uuid}/reject`), {
        method: 'PUT',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          reason: rejectReason
        })
      });

      if (!response.ok) {
        const text = await response.text();
        let message = 'Gagal menolak advance';
        try {
          const data = JSON.parse(text);
          message = data.message || data.msg || message;
        } catch {
          message = text || message;
        }
        throw new Error(message);
      }

      setSuccessMessage('Advance berhasil ditolak');
      setLastActionType('reject');
      setShowSuccessModal(true);
      setShowConfirmModal(false);
      setRejectReason('');
      
      // Dismiss submit notification
      try {
        await fetch(apiUrl(`/notifications/dismiss-by-advance/${advanceData.uuid}`), {
          method: 'PATCH',
          credentials: 'include'
        });
        if (window.refreshNotifications) {
          window.refreshNotifications();
        }
      } catch (e) {
        console.error('Failed to dismiss notification:', e);
      }
      
      await fetchAdvanceData();
    } catch (error) {
      alert(error.message);
    } finally {
      setActionLoading(false);
    }
  };

  const handleConfirmAction = () => {
    if (confirmAction?.type === 'approve') {
      executeApprove();
    } else if (confirmAction?.type === 'reject') {
      executeReject();
    }
  };

  // removed unused helpers getStatusStyle/getStatusText to satisfy lint

  if (loading) {
    return (
      <Layout>
        <div className="bg-white rounded-[8px] min-h-screen p-6">
          <div className="text-center py-8">
            <div className="inline-block animate-spin rounded-full h-8 w-8 border-b-2 border-[#2671D9]"></div>
            <p className="mt-2 text-gray-600">Memuat data advance...</p>
          </div>
        </div>
      </Layout>
    );
  }

  if (error) {
    return (
      <Layout>
        <div className="bg-white rounded-[8px] min-h-screen p-6">
          <div className="bg-red-100 border border-red-400 text-red-700 px-4 py-3 rounded mb-4">
            Error: {error}
          </div>
        </div>
      </Layout>
    );
  }

  if (!advanceData) {
    return (
      <Layout>
        <div className="bg-white rounded-[8px] min-h-screen p-6">
          <div className="text-center py-8 text-gray-500">
            Data advance tidak ditemukan
          </div>
        </div>
      </Layout>
    );
  }

  const transferProofs = getTransferProofs(advanceData.metadata);
  
  // Debug logging
  console.log('DetailAdvance - advanceData:', advanceData);
  console.log('DetailAdvance - metadata:', advanceData.metadata);
  console.log('DetailAdvance - transferProofs:', transferProofs);
  console.log('DetailAdvance - status:', advanceData.status);
  console.log('DetailAdvance - should show transfer proof:', advanceData.status === 'approved' && transferProofs.length > 0);
    console.log('DetailAdvance - approved_amount:', advanceData.approved_amount);
    console.log('DetailAdvance - requested_amount:', advanceData.requested_amount);
    console.log('DetailAdvance - partial_approval_reason:', advanceData.partial_approval_reason);

  return (
    <Layout>
      <div className="bg-white rounded-[8px] min-h-screen">
        {/* Header with Action Buttons */}
        <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center p-4 border-b border-[#E5E7E9] border-w-[10px] gap-4">
          <div className="flex-1">
            <div className="flex">
              <div className="w-[6px] h-[28px] bg-[#1F5AAD]"></div>
              <h1 className="font-bold text-xl text-[#333333] ml-2">
                Detail Pengajuan Advance
              </h1>
            </div>
            <h1 className="text-[#9C9C9C] mt-1">Detail Pengajuan Dana Advance</h1>
          </div>
          <div className="flex flex-wrap gap-2">
            {isFinanceRole && advanceData?.status === 'pending' && (
              <>
                <button
                  onClick={handleApprove}
                  disabled={actionLoading || transferProofFiles.length === 0}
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
          {/* Top Row: Flex Layout - Left: Transfer Proof (only if approved), Right: Detail Advance */}
          <div className="flex flex-col lg:flex-row gap-4 lg:gap-6 mb-6 lg:mb-8">
            {/* Left: Transfer Proof Section */}
            {/* 
              LOGIKA DIV BUKTI TRANSFER:
              - Status 'pending' atau 'rejected' → DIV TIDAK MUNCUL
              - Status 'approved' → DIV MUNCUL (jika ada transfer proof)
            */}
            {advanceData.status === 'approved' && transferProofs && transferProofs.length > 0 && (
              <div className="flex-shrink-0 lg:w-1/2">
                <div className="bg-white rounded-lg border border-gray-200 p-4 shadow-sm">
                  <h3 className="text-lg font-semibold text-[#1F5AAD] mb-4 flex items-center">
                    <svg className="w-5 h-5 mr-2" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z" />
                    </svg>
                    Bukti Transfer
                  </h3>
                  <div className="space-y-4">
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                      {transferProofs.map((proof, index) => (
                        <div key={index} className="border border-gray-200 rounded-lg overflow-hidden hover:shadow-md transition-shadow">
                          <div className="relative">
                            <img
                              src={`${API_BASE}/uploads/wallet/${proof.filename}`}
                              alt={`Bukti transfer ${index + 1}`}
                              className="w-full h-48 sm:h-40 object-cover cursor-pointer hover:opacity-90 transition-opacity"
                              onClick={() => window.open(`${API_BASE}/uploads/wallet/${proof.filename}`, '_blank')}
                              onError={(e) => {
                                e.target.style.display = 'none';
                                if (e.target.nextSibling) {
                                  e.target.nextSibling.style.display = 'flex';
                                }
                              }}
                              loading="lazy"
                            />
                            <div 
                              className="absolute inset-0 bg-gray-100 flex items-center justify-center hidden"
                              style={{ display: 'none' }}
                            >
                              <div className="text-center">
                                <FaDownload className="text-2xl text-gray-400 mx-auto mb-2" />
                                <p className="text-sm text-gray-500">Klik untuk melihat</p>
                              </div>
                            </div>
                          </div>
                          <div className="p-3 bg-gray-50">
                            <div className="flex items-center justify-between">
                              <div className="flex items-center space-x-2 flex-1 min-w-0">
                                <FaEye className="text-blue-500 flex-shrink-0" />
                                <span className="text-sm text-gray-600 truncate">{proof.originalname || proof.filename}</span>
                              </div>
                              <button
                                onClick={() => window.open(`${API_BASE}/uploads/wallet/${proof.filename}`, '_blank')}
                                className="text-blue-500 hover:text-blue-700 p-1 flex-shrink-0 ml-2"
                                title="Buka di tab baru"
                              >
                                <FaDownload className="text-sm" />
                              </button>
                            </div>
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                </div>
              </div>
            )}

            {/* Right: Detail Advance */}
            <div className={advanceData.status === 'approved' && transferProofs.length > 0 ? "flex-1 lg:w-1/2" : "flex-1"}>
              <div className="bg-white rounded-lg border border-gray-200 p-4 sm:p-6 shadow-sm">
                <h3 className="text-lg font-semibold text-[#1F5AAD] mb-4 flex items-center">
                  <svg className="w-5 h-5 mr-2" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z" />
                  </svg>
                  Detail Advance
                </h3>
                <div className="space-y-4">
                  <div className="flex flex-col sm:flex-row sm:items-center border-b border-gray-200 pb-3 gap-2">
                    <label className="block text-[#6B7FBD] text-sm font-semibold w-full sm:w-40 flex-shrink-0">Judul Pengajuan</label>
                    <p className="text-gray-800 font-medium flex-1">{advanceData.title || "-"}</p>
                  </div>
                  <div className="flex flex-col sm:flex-row sm:items-center border-b border-gray-200 pb-3 gap-2">
                    <label className="block text-[#6B7FBD] text-sm font-semibold w-full sm:w-40 flex-shrink-0">Yang Mengajukan</label>
                    <p className="text-gray-800 font-medium flex-1">
                      {advanceData.requester?.name ? (
                        <>
                          {advanceData.requester.name}
                      {advanceData.requester?.nip && ` (${advanceData.requester.nip})`}
                      {advanceData.requester?.role || advanceData.requester?.Role?.name ? (
                        <span className="text-xs text-gray-500 block">{advanceData.requester.role || advanceData.requester.Role?.name}</span>
                      ) : null}
                        </>
                      ) : "-"}
                    </p>
                  </div>
                  <div className="flex flex-col sm:flex-row sm:items-center border-b border-gray-200 pb-3 gap-2">
                    <label className="block text-[#6B7FBD] text-sm font-semibold w-full sm:w-40 flex-shrink-0">Jumlah Diajukan</label>
                    <p className="text-gray-800 font-medium flex-1 text-lg font-bold text-blue-600">
                      Rp {Number(advanceData.requested_amount || 0).toLocaleString('id-ID')}
                    </p>
                  </div>
                  {advanceData.status === 'approved' && advanceData.approved_amount && (
                    <>
                    <div className="bg-green-50 border border-green-200 rounded-lg p-4">
                      <div className="flex items-center gap-2 mb-2">
                        <FaCheckCircle className="text-green-600" />
                        <label className="block text-[#6B7FBD] text-sm font-semibold">Jumlah yang Disetujui</label>
                      </div>
                      <p className="text-gray-800 font-medium text-green-600 font-bold text-lg">
                        Rp {Number(advanceData.approved_amount).toLocaleString('id-ID')}
                        </p>
                      </div>
                      {/* Tampilkan selisih dan alasan pemotongan jika ada perbedaan */}
                      {Number(advanceData.approved_amount) !== Number(advanceData.requested_amount || 0) && (
                        <>
                          <div className="bg-red-50 border border-red-200 rounded-lg p-4">
                            <label className="block text-[#6B7FBD] text-sm font-semibold mb-2">
                              Selisih
                            </label>
                            <p className="text-gray-800 font-medium text-red-600 font-bold text-lg">
                              Rp{" "}
                              {(Number(advanceData.requested_amount || 0) - Number(advanceData.approved_amount)).toLocaleString("id-ID", {
                                minimumFractionDigits: 0,
                                maximumFractionDigits: 0,
                              })}
                            </p>
                          </div>
                          {advanceData.partial_approval_reason && (
                            <div className="bg-orange-50 border border-orange-200 rounded-lg p-4">
                              <label className="block text-[#6B7FBD] text-sm font-semibold mb-2">
                                Alasan Pemotongan
                              </label>
                              <p className="text-gray-800 font-medium text-orange-600">
                                {advanceData.partial_approval_reason}
                      </p>
                    </div>
                          )}
                        </>
                      )}
                    </>
                  )}
                  <div className="flex flex-col sm:flex-row sm:items-start border-b border-gray-200 pb-3 gap-2">
                    <label className="block text-[#6B7FBD] text-sm font-semibold w-full sm:w-40 flex-shrink-0">Deskripsi</label>
                    <p className="text-gray-800 font-medium flex-1 whitespace-pre-wrap">{advanceData.description || "-"}</p>
                  </div>
                  <div className="flex flex-col sm:flex-row sm:items-center border-b border-gray-200 pb-3 gap-2">
                    <label className="block text-[#6B7FBD] text-sm font-semibold w-full sm:w-40 flex-shrink-0">Nama Pemilik Rekening</label>
                    <p className="text-gray-800 font-medium flex-1">{advanceData.account_owner_name || "-"}</p>
                  </div>
                  <div className="flex flex-col sm:flex-row sm:items-center border-b border-gray-200 pb-3 gap-2">
                    <label className="block text-[#6B7FBD] text-sm font-semibold w-full sm:w-40 flex-shrink-0">Nama Bank</label>
                    <p className="text-gray-800 font-medium flex-1">{advanceData.bank_name || "-"}</p>
                  </div>
                  <div className="flex flex-col sm:flex-row sm:items-center border-b border-gray-200 pb-3 gap-2">
                    <label className="block text-[#6B7FBD] text-sm font-semibold w-full sm:w-40 flex-shrink-0">Nomor Rekening</label>
                    <p className="text-gray-800 font-medium flex-1">{advanceData.account_number || "-"}</p>
                  </div>
                  <div className="flex flex-col sm:flex-row sm:items-center border-b border-gray-200 pb-3 gap-2">
                    <label className="block text-[#6B7FBD] text-sm font-semibold w-full sm:w-40 flex-shrink-0">Tanggal Pengajuan</label>
                    <p className="text-gray-800 font-medium flex-1">
                      {advanceData.created_at ? formatDateTimeIndonesiaFull(advanceData.created_at) : "-"}
                    </p>
                  </div>
                  {advanceData.approver && (
                    <div className="flex flex-col sm:flex-row sm:items-center border-b border-gray-200 pb-3 gap-2">
                      <label className="block text-[#6B7FBD] text-sm font-semibold w-full sm:w-40 flex-shrink-0">Disetujui Oleh</label>
                      <p className="text-gray-800 font-medium flex-1">{advanceData.approver.name || "-"}</p>
                    </div>
                  )}
                  {advanceData.rejection_reason && (
                    <div className="flex flex-col sm:flex-row sm:items-start border-b border-gray-200 pb-3 gap-2">
                      <label className="block text-[#6B7FBD] text-sm font-semibold w-full sm:w-40 flex-shrink-0">Alasan Penolakan</label>
                      <p className="text-gray-800 font-medium text-red-600 flex-1">{advanceData.rejection_reason}</p>
                    </div>
                  )}
                </div>
              </div>
            </div>
          </div>

          {/* Approval Section (Finance only, for pending status) */}
          {isFinanceRole && advanceData.status === 'pending' && (
            <div className="mt-6 bg-blue-50 border border-blue-200 rounded-lg p-4 sm:p-6 shadow-sm">
              {/* Approved Amount Input */}
              <div className="mb-4 bg-white p-4 rounded-lg border border-gray-200 shadow-sm">
                <label className="block text-sm font-semibold text-gray-700 mb-2">
                  Total Advance yang Disetujui <span className="text-red-500">*</span>
                </label>
                <div className="flex items-center space-x-2">
                  <span className="text-gray-700 font-medium">Rp</span>
                  <input
                    type="text"
                    value={approvedAmount}
                    onChange={(e) => {
                      const value = e.target.value.replace(/[^\d.]/g, '');
                      const numericValue = value.replace(/\./g, '');
                      if (numericValue === '' || !isNaN(numericValue)) {
                        setApprovedAmount(value);
                      }
                    }}
                    onBlur={(e) => {
                      const numericValue = parseFloat(e.target.value.replace(/\./g, '')) || 0;
                      setApprovedAmount(numericValue.toLocaleString('id-ID'));
                    }}
                    placeholder={advanceData?.requested_amount ? Number(advanceData.requested_amount).toLocaleString('id-ID') : '0'}
                    className="flex-1 border-2 border-gray-300 rounded-lg px-4 py-2 text-base sm:text-lg font-semibold focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
                  />
                </div>
                <div className="mt-2 space-y-1">
                  <p className="text-sm text-gray-600">
                    <span className="font-semibold">Jumlah yang diajukan:</span> Rp {advanceData?.requested_amount ? Number(advanceData.requested_amount).toLocaleString('id-ID') : '0'}
                  </p>
                  {approvedAmount && 
                    parseFloat(approvedAmount.replace(/\./g, '')) !== 
                    parseFloat(advanceData?.requested_amount || 0) && (
                    <div className="mt-2 p-2 bg-orange-50 border border-orange-200 rounded">
                      <p className="text-sm text-orange-700 font-semibold">
                        ⚠️ Jumlah berbeda: Rp{' '}
                        {Math.abs(
                          parseFloat(approvedAmount.replace(/\./g, '')) -
                          parseFloat(advanceData?.requested_amount || 0)
                        ).toLocaleString('id-ID')}
                        {parseFloat(approvedAmount.replace(/\./g, '')) <
                        parseFloat(advanceData?.requested_amount || 0)
                          ? ' (Dikurangi)'
                          : ' (Ditambah)'}
                      </p>
                    </div>
                  )}
                </div>
              </div>

              {/* Partial Approval Reason Input (shown only if amount differs) */}
              {approvedAmount &&
                parseFloat(approvedAmount.replace(/\./g, '')) !==
                  parseFloat(advanceData?.requested_amount || 0) && (
                  <div className="mb-4 bg-white p-4 rounded-lg border border-gray-200 shadow-sm">
                    <label className="block text-sm font-semibold text-gray-700 mb-2">
                      Alasan Pengurangan/Penambahan Jumlah{' '}
                      <span className="text-red-500">*</span>
                    </label>
                    <textarea
                      value={partialApprovalReason}
                      onChange={(e) =>
                        setPartialApprovalReason(e.target.value)
                      }
                      placeholder="Contoh: Jumlah terlalu tinggi, tidak sesuai dengan kebijakan perusahaan, dll."
                      rows={4}
                      className="w-full border-2 border-gray-300 rounded-lg px-4 py-2 focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-blue-500 resize-none"
                    />
                    <p className="text-xs text-orange-600 mt-2 font-medium">
                      ⚠️ Wajib diisi karena jumlah yang disetujui berbeda
                      dari yang diajukan
                    </p>
                  </div>
                )}

              {/* Transfer Proof Upload */}
              <div className="mb-4 bg-white p-4 rounded-lg border border-gray-200 shadow-sm">
                <label className="block text-sm font-semibold text-gray-700 mb-2">
                  Bukti Transfer <span className="text-red-500">*</span>
                </label>
                <div className="mt-2">
                  <label className={`flex flex-col items-center justify-center w-full h-32 border-2 border-gray-300 border-dashed rounded-lg cursor-pointer bg-gray-50 hover:bg-gray-100 transition-colors ${isCompressing ? 'opacity-50 cursor-not-allowed' : ''}`}>
                    <div className="flex flex-col items-center justify-center pt-5 pb-6">
                      <FaUpload className="w-8 h-8 mb-2 text-gray-400" />
                      <p className="mb-2 text-sm text-gray-500">
                        {isCompressing ? 'Mengompresi foto...' : <><span className="font-semibold">Klik untuk upload</span> atau drag and drop</>}
                      </p>
                      <p className="text-xs text-gray-500">PNG, JPG, JPEG (Max 2MB setelah kompresi)</p>
                    </div>
                    <input
                      type="file"
                      className="hidden"
                      multiple
                      accept="image/*"
                      onChange={handleTransferProofUpload}
                      disabled={isCompressing}
                    />
                  </label>
                </div>
                {transferProofFiles.length > 0 && (
                  <div className="mt-3 space-y-2">
                    {transferProofFiles.map((file, index) => (
                      <div key={index} className="flex items-center justify-between bg-gray-50 p-2 rounded text-sm">
                        <span className="text-gray-700 truncate flex-1">{file.name}</span>
                        <span className="text-xs text-gray-500 mx-2">
                          {(file.size / 1024 / 1024).toFixed(2)} MB
                        </span>
                        <button
                          onClick={() => removeTransferProofFile(index)}
                          className="text-red-500 hover:text-red-700 cursor-pointer ml-2"
                          type="button"
                        >
                          <FaTrash className="w-4 h-4" />
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </div>

            </div>
          )}
        </div>
      </div>

      {/* Success Modal using ConfirmModal */}
      <ConfirmModal
        isOpen={showSuccessModal}
        onClose={() => {
          setShowSuccessModal(false);
          setSuccessMessage('');
          // If reject, always navigate to dashboard. Otherwise, navigate based on where user came from
          if (lastActionType === 'reject') {
            if (isFinanceRole) {
              navigate('/dashboardfinance', { replace: true });
            } else {
              navigate('/dashboardemployee', { replace: true });
            }
          } else {
            const fromPath = location.state?.from;
            if (fromPath === '/wallet/history') {
              navigate('/wallet/history', { replace: true });
            } else if (isFinanceRole) {
              navigate('/dashboardfinance', { replace: true });
            } else {
              navigate('/dashboardemployee', { replace: true });
            }
          }
          setLastActionType(null);
        }}
        onConfirm={() => {
          setShowSuccessModal(false);
          setSuccessMessage('');
          // If reject, always navigate to dashboard. Otherwise, navigate based on where user came from
          if (lastActionType === 'reject') {
            if (isFinanceRole) {
              navigate('/dashboardfinance', { replace: true });
            } else {
              navigate('/dashboardemployee', { replace: true });
            }
          } else {
            const fromPath = location.state?.from;
            if (fromPath === '/wallet/history') {
              navigate('/wallet/history', { replace: true });
            } else if (isFinanceRole) {
              navigate('/dashboardfinance', { replace: true });
            } else {
              navigate('/dashboardemployee', { replace: true });
            }
          }
          setLastActionType(null);
        }}
        title="Berhasil"
        message={successMessage}
        type="success"
        action="confirm"
        confirmText="OK"
        showIcon={true}
      />

      {/* Confirm Modal */}
      <ConfirmModal
        isOpen={showConfirmModal}
        onClose={() => {
          setShowConfirmModal(false);
          setConfirmAction(null);
          setRejectReason('');
          setPartialApprovalReason('');
        }}
        onConfirm={handleConfirmAction}
        loading={actionLoading}
        title={confirmAction?.type === 'approve' ? 'Konfirmasi Persetujuan' : 'Konfirmasi Penolakan'}
        message={
          confirmAction?.type === 'approve' ? (
            <div className="space-y-4">
              <p>Apakah Anda yakin ingin menyetujui pengajuan advance ini?</p>
              <div className="bg-gray-50 p-3 rounded-lg space-y-1 text-sm">
                <p><span className="font-semibold">Employee:</span> {advanceData?.requester?.name || 'Unknown'}</p>
                <p><span className="font-semibold">Judul:</span> {advanceData?.title || '-'}</p>
                <p><span className="font-semibold">Jumlah yang Disetujui:</span> Rp {approvedAmount.replace(/[^\d]/g, '').replace(/\B(?=(\d{3})+(?!\d))/g, '.')}</p>
                <p><span className="font-semibold">Bukti Transfer:</span> {transferProofFiles.length} file</p>
                {partialApprovalReason && parseFloat(approvedAmount.replace(/\./g, '')) !== parseFloat(advanceData?.requested_amount || 0) && (
                  <p><span className="font-semibold">Alasan:</span> {partialApprovalReason}</p>
                )}
              </div>
              <p className="text-xs text-gray-600 mt-2">Pastikan semua data sudah benar sebelum melanjutkan.</p>
            </div>
          ) : (
            <div className="space-y-4">
              <p>Apakah Anda yakin ingin menolak pengajuan advance ini?</p>
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-2">
                  Alasan Penolakan <span className="text-red-500">*</span>
                </label>
                <textarea
                  value={rejectReason}
                  onChange={(e) => setRejectReason(e.target.value)}
                  className="w-full border border-gray-300 rounded px-3 py-2 focus:outline-none focus:ring-2 focus:ring-red-500"
                  rows="3"
                  placeholder="Masukkan alasan penolakan"
                  required
                />
              </div>
            </div>
          )
        }
        type={confirmAction?.type === 'approve' ? 'success' : 'danger'}
        action="confirm"
        confirmText={confirmAction?.type === 'approve' ? 'Setujui' : 'Tolak'}
        confirmDisabled={
          actionLoading ||
          (confirmAction?.type === 'approve' && (
            !approvedAmount.replace(/[^\d]/g, '') || 
            transferProofFiles.length === 0 ||
            (parseFloat(approvedAmount.replace(/\./g, '')) !== parseFloat(advanceData?.requested_amount || 0) && !partialApprovalReason.trim())
          )) ||
          (confirmAction?.type === 'reject' && !rejectReason.trim())
        }
      />
    </Layout>
  );
};

export default DetailAdvance;
