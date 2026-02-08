import React, { useState, useEffect, useCallback } from "react";
import { useNavigate, useParams, useLocation } from "react-router-dom";
import { FaArrowLeft, FaEye, FaDownload, FaWallet, FaUser, FaMoneyBillWave, FaCalendarAlt, FaFileAlt, FaCheckCircle } from "react-icons/fa";
import Layout from "../pages/Layout";
import { useSelector } from "react-redux";
import { formatDateIndonesia, formatDateTimeIndonesiaFull } from "../utils/dateFormat";
import { apiUrl, API_BASE } from "../utils/apiBase.js";

const DetailWalletTopup = () => {
  const { id } = useParams();
  const navigate = useNavigate();
  const location = useLocation();
  const { role } = useSelector((state) => state.auth);
  
  const [transactionData, setTransactionData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  const fetchTransactionData = useCallback(async () => {
    try {
      setLoading(true);
      setError(null);
      const response = await fetch(apiUrl(`/wallet/transaction/${id}`), {
        credentials: "include",
      });
      if (!response.ok) {
        if (response.status === 404) {
          throw new Error("Transaksi tidak ditemukan");
        } else if (response.status === 403) {
          throw new Error("Akses ditolak");
        } else {
          throw new Error("Gagal mengambil data transaksi");
        }
      }
      const data = await response.json();
      if (data.success) {
        // Ensure metadata is parsed if it's a string
        let transactionData = data.data;
        if (transactionData.metadata && typeof transactionData.metadata === 'string') {
          try {
            transactionData.metadata = JSON.parse(transactionData.metadata);
          } catch (e) {
            console.warn('Failed to parse metadata:', e);
            transactionData.metadata = {};
          }
        }
        setTransactionData(transactionData);
        
        // Dismiss notification will be handled in useEffect after component is fully rendered
        // This ensures notification persists if user refreshes before navigation completes
      } else {
        throw new Error(data.message || "Gagal mengambil data transaksi");
      }
    } catch (err) {
      setError(err.message);
      console.error("Error fetching transaction data:", err);
    } finally {
      setLoading(false);
    }
  }, [id]);

  useEffect(() => {
    fetchTransactionData();
  }, [fetchTransactionData]);

  // Mark notification as read when viewing detail (don't delete, only remove badge)
  useEffect(() => {
      // Only mark as read if transaction data is loaded and page is not in loading/error state
      if (transactionData && !loading && !error) {
        const notificationUuid = location.state?.notificationUuid;
        if (notificationUuid && (role === 'Employee' || role === 'Driver')) {
          // Mark as read (dismiss already handled by Navbar before navigation, but we ensure it's marked here too)
          fetch(apiUrl(`/notifications/${notificationUuid}/dismiss`), {
            method: 'PATCH',
            credentials: 'include',
          })
            .then(dismissResponse => {
              if (dismissResponse.ok) {
                console.log('✅ DetailWalletTopup - Notification marked as read successfully');
              } else {
                console.warn('⚠️ DetailWalletTopup - Failed to mark notification as read:', dismissResponse.status);
              }
            })
            .catch(err => {
              console.error('❌ DetailWalletTopup - Error marking notification as read:', err);
            });
        }
      }
    }, [transactionData, loading, error, location.state, role]);

  const handleBack = () => {
    const fromPath = location.state?.from;
    if (fromPath) {
      navigate(fromPath, { replace: true });
    } else {
      navigate('/wallet/history');
    }
  };

  const parseTransferProof = (proof) => {
    try {
      if (Array.isArray(proof)) {
        return proof;
      }
      if (typeof proof === 'string') {
        const parsed = JSON.parse(proof);
        return Array.isArray(parsed) ? parsed : [parsed];
      }
      if (proof && typeof proof === 'object') {
        return [proof];
      }
      return [];
    } catch {
      return [];
    }
  };

  // removed unused formatCurrency helper to satisfy lint

  if (loading) {
    return (
      <Layout>
        <div className="bg-white rounded-[8px] min-h-screen p-6">
          <div className="text-center py-8">
            <div className="inline-block animate-spin rounded-full h-8 w-8 border-b-2 border-[#2671D9]"></div>
            <p className="mt-2 text-gray-600">Memuat data transaksi...</p>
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
            <h2 className="font-bold text-lg mb-2">Error</h2>
            <p>{error}</p>
          </div>
          <button
            onClick={handleBack}
            className="flex items-center bg-[#2671D9] hover:bg-[#1F5AAD] text-white font-bold py-2 px-4 text-sm rounded focus:outline-none focus:shadow-outline cursor-pointer transition-colors"
          >
            <FaArrowLeft className="mr-2" />
            Kembali
          </button>
        </div>
      </Layout>
    );
  }

  if (!transactionData) {
    return (
      <Layout>
        <div className="bg-white rounded-[8px] min-h-screen p-6">
          <div className="text-center py-8 text-gray-500">
            Data transaksi tidak ditemukan
          </div>
          <button
            onClick={handleBack}
            className="flex items-center bg-[#2671D9] hover:bg-[#1F5AAD] text-white font-bold py-2 px-4 text-sm rounded focus:outline-none focus:shadow-outline cursor-pointer transition-colors"
          >
            <FaArrowLeft className="mr-2" />
            Kembali
          </button>
        </div>
      </Layout>
    );
  }

  // Try both camelCase and snake_case for metadata transfer proof
  // Also check if metadata exists and is an object
  const getTransferProofs = () => {
    if (!transactionData.metadata) return [];
    
    const metadata = transactionData.metadata;
    
    // Try camelCase first (as stored in backend)
    if (metadata.transferProof) {
      return parseTransferProof(metadata.transferProof);
    }
    
    // Try snake_case (fallback)
    if (metadata.transfer_proof) {
      return parseTransferProof(metadata.transfer_proof);
    }
    
    return [];
  };
  
  const transferProofs = getTransferProofs();

  return (
    <Layout>
      <div className="bg-white rounded-[8px] min-h-screen">
        {/* Header with Action Buttons */}
        <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center p-4 border-b border-[#E5E7E9] border-w-[10px] gap-4">
          <div className="flex-1">
            <div className="flex">
              <div className="w-[6px] h-[28px] bg-[#1F5AAD]"></div>
              <h1 className="font-bold text-xl text-[#333333] ml-2">
                Detail Top Up Saldo
              </h1>
            </div>
            <h1 className="text-[#9C9C9C] mt-1">Detail Transaksi Top Up Kas Perusahaan</h1>
          </div>
          <div className="flex flex-wrap gap-2">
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
          {/* Top Row: 2 Columns - Left: Bukti Transfer, Right: Detail Top Up */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 lg:gap-6 mb-6 lg:mb-8">
            {/* Left: Transfer Proof Photos */}
            <div className="flex flex-col space-y-6">
              <div className="bg-white rounded-lg border border-gray-200 p-4 shadow-sm">
                <h3 className="text-lg font-semibold text-[#1F5AAD] mb-4 flex items-center">
                  <svg className="w-5 h-5 mr-2" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z" />
                  </svg>
                  Bukti Transfer
                </h3>
                <div className="space-y-4">
                  {transferProofs.length > 0 ? (
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                      {transferProofs.map((proof, index) => {
                        const imageUrl = proof.url || `${API_BASE}/uploads/wallet/${proof.filename}`;
                        return (
                          <div key={index} className="border border-gray-200 rounded-lg overflow-hidden hover:shadow-md transition-shadow">
                            <div className="relative">
                              <img
                                src={imageUrl}
                                alt={`Bukti transfer ${index + 1}`}
                                className="w-full h-48 sm:h-40 object-cover cursor-pointer hover:opacity-90 transition-opacity"
                                onClick={() => window.open(imageUrl, '_blank')}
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
                                  onClick={() => window.open(imageUrl, '_blank')}
                                  className="text-blue-500 hover:text-blue-700 p-1 flex-shrink-0 ml-2"
                                  title="Buka di tab baru"
                                >
                                  <FaDownload className="text-sm" />
                                </button>
                              </div>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  ) : (
                    <div className="text-center py-8 text-gray-500 bg-gray-50 rounded-lg">
                      <FaEye className="text-3xl mx-auto mb-2 text-gray-400" />
                      <p>Tidak ada bukti transfer</p>
                    </div>
                  )}
                </div>
              </div>
            </div>

            {/* Right: Detail Top Up */}
            <div className="flex-1">
              <div className="bg-white rounded-lg border border-gray-200 p-4 sm:p-6 shadow-sm">
                <h3 className="text-lg font-semibold text-[#1F5AAD] mb-4 flex items-center">
                  <svg className="w-5 h-5 mr-2" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z" />
                  </svg>
                  Detail Top Up
                </h3>
                <div className="space-y-4">
                  <div className="flex flex-col sm:flex-row sm:items-center border-b border-gray-200 pb-3 gap-2">
                    <label className="block text-[#6B7FBD] text-sm font-semibold w-full sm:w-40 flex-shrink-0 flex items-center">
                      <FaUser className="mr-2" />
                      Penerima
                    </label>
                    <div className="text-gray-800 font-medium flex-1">
                      <p>
                        {transactionData.wallet?.user?.name || '-'}
                        {transactionData.wallet?.user?.nip && (
                          <span className="text-gray-500 text-xs ml-2">({transactionData.wallet.user.nip})</span>
                        )}
                      </p>
                      {(transactionData.wallet?.user?.role?.name || transactionData.wallet?.user?.Role?.name) && (
                        <p className="text-gray-500 text-xs mt-1">
                          ({transactionData.wallet.user.role?.name || transactionData.wallet.user.Role?.name})
                        </p>
                      )}
                    </div>
                  </div>
                  
                  <div className="flex flex-col sm:flex-row sm:items-center border-b border-gray-200 pb-3 gap-2">
                    <label className="block text-[#6B7FBD] text-sm font-semibold w-full sm:w-40 flex-shrink-0 flex items-center">
                      <FaMoneyBillWave className="mr-2" />
                      Jumlah Dana
                    </label>
                    <p className="text-gray-800 font-medium flex-1 text-lg font-bold text-green-600">
                      Rp {parseFloat(transactionData.amount || 0).toLocaleString('id-ID', {
                        minimumFractionDigits: 0,
                        maximumFractionDigits: 0
                      })}
                    </p>
                  </div>

                  <div className="flex flex-col sm:flex-row sm:items-center border-b border-gray-200 pb-3 gap-2">
                    <label className="block text-[#6B7FBD] text-sm font-semibold w-full sm:w-40 flex-shrink-0 flex items-center">
                      <FaCalendarAlt className="mr-2" />
                      Tanggal Transfer
                    </label>
                    <p className="text-gray-800 font-medium flex-1">
                      {transactionData.metadata?.transfer_date 
                        ? formatDateIndonesia(transactionData.metadata.transfer_date)
                        : transactionData.created_at 
                        ? formatDateIndonesia(transactionData.created_at)
                        : '-'}
                    </p>
                  </div>

                  <div className="flex flex-col sm:flex-row sm:items-center border-b border-gray-200 pb-3 gap-2">
                    <label className="block text-[#6B7FBD] text-sm font-semibold w-full sm:w-40 flex-shrink-0 flex items-center">
                      <FaFileAlt className="mr-2" />
                      Keterangan
                    </label>
                    <p className="text-gray-800 font-medium flex-1">
                      {transactionData.description || transactionData.metadata?.description || '-'}
                    </p>
                  </div>

                  {transactionData.finance_user && (
                    <div className="flex flex-col sm:flex-row sm:items-center border-b border-gray-200 pb-3 gap-2">
                      <label className="block text-[#6B7FBD] text-sm font-semibold w-full sm:w-40 flex-shrink-0 flex items-center">
                        <FaUser className="mr-2" />
                        Finance (Pengirim)
                      </label>
                      <p className="text-gray-800 font-medium flex-1">
                        {transactionData.finance_user.name || transactionData.metadata?.financeName || '-'}
                        {transactionData.finance_user.nip && (
                          <span className="text-gray-500 text-xs ml-2">({transactionData.finance_user.nip})</span>
                        )}
                      </p>
                    </div>
                  )}


                  {transactionData.created_at && (
                    <div className="flex flex-col sm:flex-row sm:items-center border-b border-gray-200 pb-3 gap-2">
                      <label className="block text-[#6B7FBD] text-sm font-semibold w-full sm:w-40 flex-shrink-0">
                        Waktu Transaksi
                      </label>
                      <p className="text-gray-800 font-medium flex-1 text-sm">
                        {formatDateTimeIndonesiaFull(transactionData.created_at)}
                      </p>
                    </div>
                  )}
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </Layout>
  );
};

export default DetailWalletTopup;
