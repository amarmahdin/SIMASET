import React, { useState, useEffect, useMemo, useCallback } from "react";
import { useNavigate } from "react-router-dom";
import Layout from "./Layout";
import {
  FaEye,
  FaSort,
  FaPlus,
  FaEdit,
  FaTrash,
  FaClock,
  FaCheckCircle,
  FaRoad,
  FaFileAlt,
  FaUpload,
  FaUser,
  FaWallet,
  FaMoneyBillWave,
} from "react-icons/fa";
import { useSelector } from "react-redux";
import { hasPermission } from "../utils/permissions";
import useSocket from "../hooks/useSocket";
import ReimbursePopup from "../components/ReimbursePopup";
import { formatDateIndonesia } from "../utils/dateFormat";
import AdvanceRequestModal from "../components/AdvanceRequestModal";
import { apiUrl } from "../utils/apiBase";

const DashboardEmployee = () => {
  const navigate = useNavigate();
  const { permissions, role, user } = useSelector((state) => state.auth);
  const [permintaan, setPermintaan] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  // WebSocket setup
  const userRole = role || "Employee";
  const userId = user?.uuid;
  const { socket } = useSocket(userRole, userId);

  const [sortField, setSortField] = useState(null);
  const [sortDirection, setSortDirection] = useState("asc");

  // Statistics state
  const [stats, setStats] = useState({
    totalPengajuan: 0,
    pendingPengajuan: 0,
    approvedPengajuan: 0,
    rejectedPengajuan: 0,
    borrowedPengajuan: 0,
    returnedPengajuan: 0,
  });

  // Reimburse state
  const [reimburseStats, setReimburseStats] = useState({
    totalReimburse: 0,
    pendingReimburse: 0,
    approvedReimburse: 0,
    totalAmount: 0,
  });
  const [walletInfo, setWalletInfo] = useState({
    balance: 0,
    allowOverdraft: false,
    overdraftLimit: 0,
    transactions: [],
  });
  const [walletLoading, setWalletLoading] = useState(true);
  const [walletError, setWalletError] = useState(null);
  const [advances, setAdvances] = useState([]);
  const [advanceLoading, setAdvanceLoading] = useState(false);
  const [advanceError, setAdvanceError] = useState(null);
  const [showAdvanceModal, setShowAdvanceModal] = useState(false);
  const [advanceInitialData, setAdvanceInitialData] = useState(null);
  const [showReimbursePopup, setShowReimbursePopup] = useState(false);
  const [, setReimburseLoading] = useState(false);
  const [reimburseInitialData, setReimburseInitialData] = useState(null);
  const [currentTrip, setCurrentTrip] = useState(null);
  const [pendingDismissNotifUuid, setPendingDismissNotifUuid] = useState(null);
  const [pendingDismissMessageUuid, setPendingDismissMessageUuid] =
    useState(null);
  // Define fetch functions BEFORE useEffect hooks to ensure they are available
  const fetchReimburseStats = useCallback(async () => {
    try {
      const response = await fetch(
        apiUrl("/employee/reimburse-stats"),
        {
          credentials: "include",
        }
      );
      if (response.ok) {
        const data = await response.json();
        setReimburseStats(
          data.data || {
            totalReimburse: 0,
            pendingReimburse: 0,
            approvedReimburse: 0,
            totalAmount: 0,
          }
        );
      }
    } catch (err) {
      console.error("Error fetching reimburse stats:", err);
    }
  }, []); // Empty dependency array - function doesn't depend on any props/state

  const fetchWalletInfo = useCallback(async () => {
    try {
      setWalletLoading(true);
      setWalletError(null);
      const response = await fetch(apiUrl("/wallet"), {
        credentials: "include",
      });
      if (!response.ok) {
        throw new Error("Gagal mengambil saldo kas perusahaan");
      }
      const result = await response.json();
      if (result.success) {
        setWalletInfo({
          balance: Number(result.data?.balance ?? 0),
          allowOverdraft: !!result.data?.allowOverdraft,
          overdraftLimit: Number(result.data?.overdraftLimit ?? 0),
          transactions: result.data?.transactions || [],
        });
      } else {
        throw new Error(
          result.message || "Gagal mengambil saldo kas perusahaan"
        );
      }
    } catch (err) {
      console.error("Error fetching wallet info:", err);
      setWalletError(err.message);
    } finally {
      setWalletLoading(false);
    }
  }, []);

  const fetchAdvanceRequests = useCallback(async () => {
    try {
      setAdvanceLoading(true);
      setAdvanceError(null);
      const response = await fetch(apiUrl("/advances"), {
        credentials: "include",
      });
      if (!response.ok) {
        throw new Error("Gagal mengambil data advance");
      }
      const result = await response.json();
      if (result.success) {
        setAdvances(result.data || []);
      } else {
        throw new Error(result.message || "Gagal mengambil data advance");
      }
    } catch (err) {
      console.error("Error fetching advances:", err);
      setAdvanceError(err.message);
    } finally {
      setAdvanceLoading(false);
    }
  }, []);

  const fetchMyPermintaan = useCallback(async () => {
    try {
      setLoading(true);
      const response = await fetch(apiUrl("/pengajuan"), {
        credentials: "include",
      });
      if (!response.ok) {
        throw new Error("Failed to fetch pengajuan");
      }
      const data = await response.json();
      // Backend sudah filter berdasarkan user_id untuk role Employee
      setPermintaan(data);

      // Calculate statistics
      const pendingPengajuan = data.filter(
        (item) => item.status?.toLowerCase() === "pending"
      ).length;
      const approvedPengajuan = data.filter(
        (item) => item.status?.toLowerCase() === "approved"
      ).length;
      const rejectedPengajuan = data.filter(
        (item) => item.status?.toLowerCase() === "rejected"
      ).length;
      const borrowedPengajuan = data.filter(
        (item) => item.status?.toLowerCase() === "borrowed"
      ).length;
      const returnedPengajuan = data.filter(
        (item) => item.status?.toLowerCase() === "returned"
      ).length;

      setStats({
        totalPengajuan: returnedPengajuan,
        pendingPengajuan,
        approvedPengajuan,
        rejectedPengajuan,
        borrowedPengajuan,
        returnedPengajuan,
      });

      // Refresh reimburse stats when trip status changes
      fetchReimburseStats();
    } catch (err) {
      setError(err.message);
      console.error("Error fetching my pengajuan:", err);
    } finally {
      setLoading(false);
    }
  }, [fetchReimburseStats]); // Depend on fetchReimburseStats

  useEffect(() => {
    if (hasPermission(permissions, "my view request", role)) {
      fetchMyPermintaan();
      fetchReimburseStats();
      fetchWalletInfo();
      fetchAdvanceRequests();
    }
  }, [
    role,
    permissions,
    socket,
    fetchMyPermintaan,
    fetchReimburseStats,
    fetchWalletInfo,
    fetchAdvanceRequests,
  ]);

  // WebSocket event listeners for real-time updates
  useEffect(() => {
    if (socket) {
      const handleNewRequest = () => {
        // Refresh data when new request is created
        fetchMyPermintaan();
      };

      const handleRequestUpdated = () => {
        // Refresh data when request is updated (status change, etc.)
        fetchMyPermintaan();
      };

      const handleRequestDeleted = () => {
        // Refresh data when request is deleted
        fetchMyPermintaan();
      };

      const handleRequestRejected = () => {
        // Refresh data when request is rejected by HRD
        fetchMyPermintaan();
      };

      const handleRequestApproved = () => {
        // Refresh data when request is approved by HRD
        fetchMyPermintaan();
      };

      const handleReturnApproved = () => {
        // Refresh data when return is approved by coordinator
        fetchMyPermintaan();
      };

      const handleReimburseUpdate = (data) => {
        console.log("Received reimburse update in DashboardEmployee:", data);
        fetchReimburseStats();
        fetchWalletInfo();
        fetchAdvanceRequests();
      };

      // Refresh kas perusahaan jika ada topup / reimburse / expense (socket backend emit wallet-updated)
      const handleWalletUpdated = (data) => {
        console.log("Received wallet-updated event in DashboardEmployee:", data);
        fetchWalletInfo();
      };

      // Refresh advance jika ada approve / pengurangan melalui reimburse atau expense (socket backend emit advance-updated)
      const handleAdvanceUpdated = (data) => {
        console.log("Received advance-updated event in DashboardEmployee:", data);
        fetchAdvanceRequests();
      };

      // Open ReimbursePopup with initial data when employee clicks rejected notification
      const openReimburseFromNotification = async (event) => {
        if (
          event?.detail?.type === "reimburse_rejected" &&
          role === "Employee"
        ) {
          const d = event.detail;
          let init = d.initialData || d.data || {};
          if (d.notificationUuid)
            setPendingDismissNotifUuid(d.notificationUuid);
          if (d.messageUuid) setPendingDismissMessageUuid(d.messageUuid);

          // If reimburse_id exists, fetch complete detail
          if (init.reimburse_id) {
            try {
              const resReim = await fetch(
                apiUrl(`/finance/reimburse/${init.reimburse_id}`),
                { credentials: "include" }
              );
              if (resReim.ok) {
                const reimDetail = await resReim.json();
                const rd = reimDetail.data || reimDetail;
                init = {
                  ...init,
                  amount: rd.amount ?? init.amount,
                  description: rd.description ?? init.description,
                  fuel_station: rd.fuel_station ?? init.fuel_station,
                  date: rd.date ?? init.date,
                  trip_id: rd.trip_id ?? init.trip_id,
                  account_number: rd.account_number ?? init.account_number,
                  bank_name: rd.bank_name ?? init.bank_name,
                  account_owner_name: rd.account_owner_name ?? init.account_owner_name,
                };
              }
            } catch (e) {
              console.warn("Failed to fetch reimburse detail:", e);
            }
          }

          setReimburseInitialData({
            ...init,
            notificationUuid: d.notificationUuid,
            messageUuid: d.messageUuid,
          });

          // Fetch trip detail
          // Employee should use /pengajuan/ endpoint
          try {
            const tripId = init.trip_id;
            if (tripId) {
              const res = await fetch(
                apiUrl(`/pengajuan/${tripId}`),
                { credentials: "include" }
              );
              if (res.ok) {
                const tripData = await res.json();
                setCurrentTrip(tripData);
              } else if (res.status === 404) {
                // Trip tidak ditemukan - set basic trip data
                console.warn("Trip tidak ditemukan untuk reimburse popup");
                setCurrentTrip({ uuid: tripId });
              } else {
                setCurrentTrip({ uuid: tripId });
              }
            }
          } catch (e) {
            // Only log if not 404
            if (!e.message?.includes('404')) {
            console.warn("Failed to fetch trip for reimburse popup:", e);
            }
          }

          setShowReimbursePopup(true);
        }
      };

      // Open AdvanceRequestModal with initial data when employee clicks rejected notification
      const openAdvanceFromNotification = async (event) => {
        if (event?.detail?.type === "advance_rejected" && role === "Employee") {
          const d = event.detail;
          let init = d.initialData || d.data || {};
          if (d.notificationUuid)
            setPendingDismissNotifUuid(d.notificationUuid);
          if (d.messageUuid) setPendingDismissMessageUuid(d.messageUuid);

          // If advance_id exists, fetch complete detail
          if (init.advance_id || init.advance_uuid) {
            try {
              const advanceId = init.advance_id || init.advance_uuid;
              const resAdvance = await fetch(
                apiUrl(`/finance/advance/${advanceId}`),
                { credentials: "include" }
              );
              if (resAdvance.ok) {
                const advanceDetail = await resAdvance.json();
                const ad = advanceDetail.data || advanceDetail;
                // Ensure amount is integer (remove decimals)
                const amountValue = ad.requested_amount ?? ad.amount ?? init.amount;
                const cleanAmount = amountValue != null 
                  ? Math.floor(Number(amountValue))
                  : null;
                init = {
                  ...init,
                  title: ad.title ?? init.title,
                  amount: cleanAmount ?? init.amount,
                  description: ad.description ?? init.description,
                  advance_id: ad.uuid ?? advanceId,
                  rejection_reason:
                    ad.rejection_reason ?? init.rejection_reason,
                  account_number: ad.account_number ?? init.account_number,
                  bank_name: ad.bank_name ?? init.bank_name,
                  account_owner_name: ad.account_owner_name ?? init.account_owner_name,
                };
              }
            } catch (e) {
              console.warn("Failed to fetch advance detail:", e);
            }
          }

          setAdvanceInitialData({
            ...init,
            notificationUuid: d.notificationUuid,
            messageUuid: d.messageUuid,
          });
          setShowAdvanceModal(true);
        }
      };

      socket.on("new-request", handleNewRequest);
      socket.on("request-updated", handleRequestUpdated);
      socket.on("request-deleted", handleRequestDeleted);
      socket.on("request-rejected", handleRequestRejected);
      socket.on("request-approved", handleRequestApproved);
      socket.on("return-approved", handleReturnApproved);
      socket.on("reimburse-updated", handleReimburseUpdate);
      socket.on("wallet-updated", handleWalletUpdated);
      socket.on("advance-updated", handleAdvanceUpdated);
      window.addEventListener(
        "open-reimburse-popup",
        openReimburseFromNotification
      );
      window.addEventListener(
        "open-advance-modal",
        openAdvanceFromNotification
      );

      return () => {
        if (socket) {
          socket.off("new-request", handleNewRequest);
          socket.off("request-updated", handleRequestUpdated);
          socket.off("request-deleted", handleRequestDeleted);
          socket.off("request-rejected", handleRequestRejected);
          socket.off("request-approved", handleRequestApproved);
          socket.off("return-approved", handleReturnApproved);
          socket.off("reimburse-updated", handleReimburseUpdate);
          socket.off("wallet-updated", handleWalletUpdated);
          socket.off("advance-updated", handleAdvanceUpdated);
          window.removeEventListener(
            "open-reimburse-popup",
            openReimburseFromNotification
          );
          window.removeEventListener(
            "open-advance-modal",
            openAdvanceFromNotification
          );
        }
      };
    }
  }, [
    socket,
    role,
    fetchMyPermintaan,
    fetchReimburseStats,
    fetchWalletInfo,
    fetchAdvanceRequests,
  ]);

  const filteredPermintaan = useMemo(() => {
    let filtered = permintaan;

    // Hide returned status from view by default
    filtered = filtered.filter(
      (item) => item.status?.toLowerCase() !== "returned"
    );

    // Sort
    if (sortField) {
      filtered = [...filtered].sort((a, b) => {
        let aValue = a[sortField];
        let bValue = b[sortField];

        if (sortField === "mobil") {
          aValue = a.mobil?.merk || "";
          bValue = b.mobil?.merk || "";
        } else if (sortField === "driver") {
          aValue = a.driver?.name || "";
          bValue = b.driver?.name || "";
        }

        if (typeof aValue === "string") {
          aValue = aValue.toLowerCase();
          bValue = bValue.toLowerCase();
        }

        if (sortDirection === "asc") {
          return aValue > bValue ? 1 : -1;
        } else {
          return aValue < bValue ? 1 : -1;
        }
      });
    }

    return filtered;
  }, [permintaan, sortField, sortDirection]);

  const handleSort = (field) => {
    if (sortField === field) {
      setSortDirection(sortDirection === "asc" ? "desc" : "asc");
    } else {
      setSortField(field);
      setSortDirection("asc");
    }
  };

  const handleDetail = (uuid) => {
    navigate(`/pengajuan/detail/${uuid}`, {
      state: { from: "/dashboardemployee" },
    });
  };

  const handleEdit = (uuid) => {
    navigate(`/pengajuan/edit/${uuid}`);
  };

  const handleDelete = async (uuid) => {
    if (window.confirm("Apakah Anda yakin ingin menghapus pengajuan ini?")) {
      try {
        const response = await fetch(
          apiUrl(`/pengajuan/${uuid}`),
          {
            method: "DELETE",
            credentials: "include",
          }
        );
        if (response.ok) {
          setPermintaan(permintaan.filter((item) => item.uuid !== uuid));
        } else {
          alert("Gagal menghapus pengajuan");
        }
      } catch (error) {
        console.error("Error deleting pengajuan:", error);
        alert("Gagal menghapus pengajuan");
      }
    }
  };

  // Check if there's an active trip for reimburse
  const hasActiveTrip = permintaan.some(
    (trip) => trip.status?.toLowerCase() === "borrowed"
  );
  const activeAdvances = useMemo(() => {
    return (advances || []).filter((advance) => {
      const remaining = Number(
        advance?.remaining_amount ?? advance?.approved_amount ?? 0
      );
      return advance.status === "approved" && remaining > 0;
    });
  }, [advances]);

  const totalActiveAdvanceRemaining = useMemo(() => {
    return activeAdvances.reduce((sum, advance) => {
      const remaining = Number(
        advance?.remaining_amount ?? advance?.approved_amount ?? 0
      );
      return sum + remaining;
    }, 0);
  }, [activeAdvances]);

  const formatCurrency = (value = 0) => {
    const numeric = Number(value ?? 0);
    return `Rp ${numeric.toLocaleString("id-ID")}`;
  };

  const walletBalance = Number(walletInfo?.balance ?? 0);
  const overdraftLabel = walletInfo?.allowOverdraft
    ? `Limit overdraft ${formatCurrency(walletInfo.overdraftLimit ?? 0)}`
    : "Overdraft nonaktif";

  const handleInputReimburse = async () => {
    // Find current borrowed trip for reimburse
    const borrowedTrip = permintaan.find(
      (trip) => trip.status?.toLowerCase() === "borrowed"
    );
    if (borrowedTrip) {
      try {
        // Fetch detailed trip data including mobil information
        const response = await fetch(
          apiUrl(`/pengajuan/${borrowedTrip.uuid}`),
          {
            credentials: "include",
          }
        );

        if (response.ok) {
          const tripData = await response.json();
          setCurrentTrip(tripData);
          setShowReimbursePopup(true);
        } else if (response.status === 404) {
          // Trip tidak ditemukan - use basic trip data
          console.warn("Trip tidak ditemukan, menggunakan data dasar");
          setCurrentTrip(borrowedTrip);
          setShowReimbursePopup(true);
        } else {
          // Fallback to basic trip data
          setCurrentTrip(borrowedTrip);
          setShowReimbursePopup(true);
        }
      } catch (error) {
        // Only log if not 404
        if (!error.message?.includes('404')) {
        console.error("Error fetching trip details:", error);
        }
        // Fallback to basic trip data
        setCurrentTrip(borrowedTrip);
        setShowReimbursePopup(true);
      }
    } else {
      alert("Tidak ada perjalanan yang sedang berlangsung untuk reimburse");
    }
  };

  const handleReimburseConfirm = async (reimburseData) => {
    // NOTE: ReimbursePopup already submits directly to backend
    // This callback is only for cleanup/notification dismissal, not for resubmission
    // So we don't need to submit again here

    setReimburseLoading(false); // Set to false since submission already happened in ReimbursePopup

    try {
      // Close modal and refresh data
      setShowReimbursePopup(false);
      setCurrentTrip(null);
      fetchReimburseStats();
      fetchWalletInfo();
      fetchAdvanceRequests();

      // Dismiss rejected notification if exists
      try {
        if (pendingDismissNotifUuid) {
          await fetch(
            apiUrl(`/notifications/${pendingDismissNotifUuid}/dismiss`),
            {
              method: "PATCH",
              credentials: "include",
            }
          );
          setPendingDismissNotifUuid(null);
        }
      } catch (e) {
        console.warn(
          "Failed to dismiss rejected notification after resubmit:",
          e
        );
      }

      // Dismiss rejected notifications and messages by reimburse ID
      // This endpoint handles both notifications and messages, so it's more reliable
      // Note: submitReimburse already deletes reject_feedback messages, so we don't need to dismiss them separately
      if (reimburseData?.reimburseId) {
        try {
            await fetch(
              apiUrl(`/notifications/dismiss-by-reimburse/${reimburseData.reimburseId}`),
              {
                method: "PATCH",
                credentials: "include",
              }
            );
        } catch (e) {
          console.warn("Failed to dismiss notifications by reimburse ID:", e);
        }
      }
      
      // Clear pending dismiss UUID (messages are already deleted by submitReimburse or dismiss-by-reimburse)
      setPendingDismissMessageUuid(null);
    } catch (error) {
      console.error("Error in reimburse confirm callback:", error);
    }
  };

  if (loading) {
    return (
      <Layout>
        <div className="flex justify-center items-center h-64">
          <div className="text-lg">Loading...</div>
        </div>
      </Layout>
    );
  }

  if (error) {
    return (
      <Layout>
        <div className="flex justify-center items-center h-64">
          <div className="text-red-500">Error: {error}</div>
        </div>
      </Layout>
    );
  }

  if (!hasPermission(permissions, "my view request", role)) {
    return (
      <Layout>
        <div className="bg-white rounded-[8px] min-h-screen flex items-center justify-center">
          <div className="text-center">
            <h1 className="text-2xl font-bold text-gray-800 mb-4">
              Akses Ditolak
            </h1>
            <p className="text-gray-600">
              Anda tidak memiliki izin untuk melihat data pengajuan.
            </p>
          </div>
        </div>
      </Layout>
    );
  }

  return (
    <Layout>
      <div className="bg-white rounded-[8px] min-h-screen">
        {/* Header */}
        <div className="mb-6">
          <div className="flex">
            <div className="ml-4 mt-5 w-[6px] h-[28px] bg-[#1F5AAD]"></div>
            <h1 className="mt-5 font-bold text-xl text-[#333333] ml-1">
              Dashboard
            </h1>
          </div>
          <h1 className="text-[#9C9C9C] ml-4 mt-1">Dashboard Employee</h1>
        </div>

        {/* Status Card */}
        <div className="bg-gradient-to-r from-blue-500 to-blue-600 rounded-lg p-6 text-white mb-6 ml-4 mr-4">
          <div className="flex items-center justify-between">
            <div className="flex gap-3 items-stretch">
              <div className="flex items-center">
                <FaUser
                  className="flex-shrink-0"
                  style={{ fontSize: "3rem", lineHeight: "1" }}
                />
              </div>
              <div className="flex flex-col justify-center">
                <h2 className="text-xl font-semibold mb-2">Pengajuan Saya</h2>
                <span className="text-blue-100 text-xs sm:text-sm whitespace-nowrap leading-tight">
                  Terakhir update: {new Date().toLocaleTimeString()}
                </span>
              </div>
            </div>
            <div className="flex items-center gap-4">
              <FaFileAlt className="text-4xl text-blue-200" />
            </div>
          </div>
        </div>

        {/* Dana Anda */}
        <div className="mx-4 mb-6 bg-white border border-gray-200 rounded-lg shadow-sm overflow-hidden">
          <div className="bg-gradient-to-r from-gray-50 to-gray-100 px-4 py-3 border-b border-gray-200">
            <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
              <div>
                <h3 className="text-base font-bold text-gray-900 mb-0.5">
                  Dana Anda
                </h3>
                <p className="text-xs text-gray-600">
                  Saldo kas, advance, dan status reimburse Anda
                </p>
              </div>
              <div className="flex flex-wrap gap-2">
                <button
                  onClick={() => setShowAdvanceModal(true)}
                  className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-white bg-blue-600 rounded-lg hover:bg-blue-700 transition-colors shadow-sm cursor-pointer"
                >
                  <FaPlus className="text-[10px]" />
                  <span>Ajukan Advance</span>
                </button>
                <button
                  onClick={handleInputReimburse}
                  disabled={!hasActiveTrip}
                  className={`flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg transition-colors shadow-sm ${
                    hasActiveTrip
                      ? "bg-green-600 text-white hover:bg-green-700 cursor-pointer"
                      : "bg-gray-200 text-gray-500 cursor-not-allowed"
                  }`}
                >
                  <FaUpload className="text-[10px]" />
                  <span>Kirim Reimburse</span>
                </button>
                {role === "Employee" && (
                  <button
                    onClick={() => navigate("/wallet/expense/new")}
                    className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-white bg-[#2671D9] rounded-lg hover:bg-[#1F5AAD] transition-colors shadow-sm cursor-pointer"
                  >
                    <FaPlus className="text-[10px]" />
                    <span>Penggunaan Saldo</span>
                  </button>
                )}
              </div>
            </div>
          </div>

          <div className="p-4">
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 mb-3">
              <div className="bg-gradient-to-br from-blue-50 to-blue-100 border border-blue-200 rounded-lg p-3 shadow-sm hover:shadow-md transition-shadow">
                <div className="flex items-center justify-between mb-2">
                  <div className="w-8 h-8 bg-blue-500 rounded-lg flex items-center justify-center shadow-sm">
                    <FaWallet className="text-white text-sm" />
                  </div>
                </div>
                <p className="text-[10px] font-semibold text-blue-700 uppercase tracking-wide mb-0.5">
                  Kas Perusahaan
                </p>
                <p className="text-lg font-bold text-gray-900 mb-1">
                  {walletLoading ? "..." : formatCurrency(walletBalance)}
                </p>
                <p className="text-[10px] text-blue-600">
                  {walletLoading
                    ? "Memuat saldo..."
                    : walletError
                    ? walletError
                    : overdraftLabel}
                </p>
                <button
                  onClick={() => navigate("/wallet/history")}
                  className="mt-2 text-[10px] text-blue-600 hover:text-blue-800 underline"
                >
                  Lihat Riwayat
                </button>
              </div>

              <div className="bg-gradient-to-br from-orange-50 to-orange-100 border border-orange-200 rounded-lg p-3 shadow-sm hover:shadow-md transition-shadow">
                <div className="flex items-center justify-between mb-2">
                  <div className="w-8 h-8 bg-orange-500 rounded-lg flex items-center justify-center shadow-sm">
                    <FaMoneyBillWave className="text-white text-sm" />
                  </div>
                </div>
                <p className="text-[10px] font-semibold text-orange-700 uppercase tracking-wide mb-0.5">
                  Dana Advance
                </p>
                <p className="text-lg font-bold text-gray-900 mb-1">
                  {advanceLoading
                    ? "..."
                    : formatCurrency(totalActiveAdvanceRemaining)}
                </p>
                <p className="text-[10px] text-orange-600">
                  {advanceLoading
                    ? "Memuat advance..."
                    : advanceError
                    ? advanceError
                    : "Total Dana Advance"}
                </p>
              </div>

              <div className="bg-gradient-to-br from-green-50 to-green-100 border border-green-200 rounded-lg p-3 shadow-sm hover:shadow-md transition-shadow">
                <div className="flex items-center justify-between mb-2">
                  <div className="w-8 h-8 bg-green-500 rounded-lg flex items-center justify-center shadow-sm">
                    <FaRoad className="text-white text-sm" />
                  </div>
                </div>
                <p className="text-[10px] font-semibold text-green-700 uppercase tracking-wide mb-0.5">
                  Trip Reimburse
                </p>
                <p className="text-lg font-bold text-gray-900 mb-1">
                  {formatCurrency(reimburseStats.totalAmount)}
                </p>
                <p className="text-[10px] text-green-600">Total Reimburse</p>
              </div>

              <div className="bg-gradient-to-br from-yellow-50 to-yellow-100 border border-yellow-200 rounded-lg p-3 shadow-sm hover:shadow-md transition-shadow">
                <div className="flex items-center justify-between mb-2">
                  <div className="w-8 h-8 bg-yellow-500 rounded-lg flex items-center justify-center shadow-sm">
                    <FaClock className="text-white text-sm" />
                  </div>
                </div>
                <p className="text-[10px] font-semibold text-yellow-700 uppercase tracking-wide mb-0.5">
                  Reimburse Pending
                </p>
                <p className="text-lg font-bold text-gray-900 mb-1">
                  {reimburseStats.pendingReimburse}
                </p>
                <p className="text-[10px] text-yellow-600">
                  Menunggu review finance
                </p>
              </div>
            </div>
          </div>
        </div>

        {/* Statistics Cards */}
        <div className="flex flex-wrap p-4 gap-4 text-white text-sm justify-center">
          <div className="flex-1 min-w-[250px] max-w-xs h-[68px] bg-[#0686D4] rounded-[8px] flex">
            <div className="ml-2 flex p-2 w-full">
              <div className="flex-1">
                <p>Total Pengajuan</p>
                <h1 className="font-bold text-2xl">{stats.totalPengajuan}</h1>
              </div>
              <div className="w-10 h-10 bg-white rounded-[20px] mt-2 flex items-center justify-center">
                <FaRoad className="w-5 h-5 text-[#0686D4]" />
              </div>
            </div>
          </div>

          <div className="flex-1 min-w-[250px] max-w-xs h-[68px] bg-[#FF8000] rounded-[8px] flex">
            <div className="ml-2 flex p-2 w-full">
              <div className="flex-1">
                <p>Pending</p>
                <h1 className="font-bold text-2xl">{stats.pendingPengajuan}</h1>
              </div>
              <div className="w-10 h-10 bg-white rounded-[20px] mt-2 flex items-center justify-center">
                <FaClock className="w-5 h-5 text-[#FF8000]" />
              </div>
            </div>
          </div>

          <div className="flex-1 min-w-[250px] max-w-xs h-[68px] bg-[#0EA976] rounded-[8px] flex">
            <div className="ml-2 flex p-2 w-full">
              <div className="flex-1">
                <p>Approved</p>
                <h1 className="font-bold text-2xl">
                  {stats.approvedPengajuan}
                </h1>
              </div>
              <div className="w-10 h-10 bg-white rounded-[20px] mt-2 flex items-center justify-center">
                <FaCheckCircle className="w-5 h-5 text-[#0EA976]" />
              </div>
            </div>
          </div>

          <div className="flex-1 min-w-[250px] max-w-xs h-[68px] bg-[#8C62FF] rounded-[8px] flex">
            <div className="ml-2 flex p-2 w-full">
              <div className="flex-1">
                <p>Borrowed</p>
                <h1 className="font-bold text-2xl">
                  {stats.borrowedPengajuan}
                </h1>
              </div>
              <div className="w-10 h-10 bg-white rounded-[20px] mt-2 flex items-center justify-center">
                <FaRoad className="w-5 h-5 text-[#8C62FF]" />
              </div>
            </div>
          </div>
        </div>

        {/* Recent Trips */}
        <div className="bg-white border border-gray-200 rounded-lg p-6 shadow-sm ml-4 mr-4">
          <div className="mb-4 flex flex-row items-center justify-between">
            <h3 className="text-lg font-semibold text-gray-800">
              Pengajuan Terkini
            </h3>
            <div className="flex gap-1 items-center">
              <button
                onClick={() =>
                  navigate("/pengajuan/add", {
                    state: { from: "dashboardEmployee" },
                  })
                }
                className="flex items-center text-sm font-semibold px-2 py-2 bg-blue-500 text-white rounded-md hover:bg-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-500 focus:ring-offset-2 ml-auto"
              >
                <FaPlus className="mr-2 text-[10px]" />
                Tambah
              </button>
            </div>
          </div>

          {loading && (
            <div className="text-center py-8">
              <div className="inline-block animate-spin rounded-full h-8 w-8 border-b-2 border-[#2671D9]"></div>
              <p className="mt-2 text-gray-600">Memuat data...</p>
            </div>
          )}

          {error && (
            <div className="bg-red-100 border border-red-400 text-red-700 px-4 py-3 rounded mb-4">
              Error: {error}
            </div>
          )}

          {!loading && !error && (
            <div className="w-full max-w-[1200px] pb-4">
              <div className="overflow-x-auto rounded-lg">
                <table className="w-full bg-white border border-gray-200">
                  <thead>
                    <tr className="bg-gray-100">
                      <th className="py-2 sm:py-3 px-2 sm:px-4 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                        <button
                          onClick={() => handleSort("no")}
                          className="flex items-center hover:text-gray-700 cursor-pointer select-none"
                        >
                          NO
                          <FaSort
                            className="ml-1"
                            style={{ color: "#93B8EC" }}
                          />
                        </button>
                      </th>
                      <th className="py-2 sm:py-3 px-2 sm:px-4 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                        <button
                          onClick={() => handleSort("peminjam")}
                          className="flex items-center hover:text-gray-700 cursor-pointer"
                        >
                          PEMINJAMAN
                          <FaSort
                            className="ml-1"
                            style={{ color: "#93B8EC" }}
                          />
                        </button>
                      </th>
                      <th className="py-2 sm:py-3 px-2 sm:px-4 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                        <button
                          onClick={() => handleSort("no_polisi")}
                          className="flex items-center hover:text-gray-700 cursor-pointer"
                        >
                          NOMOR POLISI
                          <FaSort
                            className="ml-1"
                            style={{ color: "#93B8EC" }}
                          />
                        </button>
                      </th>
                      <th className="py-2 sm:py-3 px-2 sm:px-4 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                        <button
                          onClick={() => handleSort("borrowed_at_plan")}
                          className="flex items-center hover:text-gray-700 cursor-pointer"
                        >
                          RENCANA PINJAM
                          <FaSort
                            className="ml-1"
                            style={{ color: "#93B8EC" }}
                          />
                        </button>
                      </th>
                      <th className="py-2 sm:py-3 px-2 sm:px-4 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                        <button
                          onClick={() => handleSort("returned_at_plan")}
                          className="flex items-center hover:text-gray-700 cursor-pointer"
                        >
                          RENCANA KEMBALI
                          <FaSort
                            className="ml-1"
                            style={{ color: "#93B8EC" }}
                          />
                        </button>
                      </th>
                      <th className="py-2 sm:py-3 px-2 sm:px-4 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                        <button
                          onClick={() => handleSort("status")}
                          className="flex items-center hover:text-gray-700 cursor-pointer"
                        >
                          STATUS
                          <FaSort
                            className="ml-1"
                            style={{ color: "#93B8EC" }}
                          />
                        </button>
                      </th>
                      <th className="py-2 sm:py-3 px-2 sm:px-4 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                        AKSI
                      </th>
                    </tr>
                  </thead>
                  <tbody className="bg-white divide-y divide-gray-200">
                    {filteredPermintaan.map((item, index) => (
                      <tr
                        key={item.id || `permintaan-${index}`}
                        className="hover:bg-gray-50"
                      >
                        <td className="py-2 sm:py-3 px-2 sm:px-4 whitespace-nowrap text-xs sm:text-sm text-gray-900">
                          {index + 1}
                        </td>
                        <td className="py-2 sm:py-3 px-2 sm:px-4 whitespace-nowrap text-xs sm:text-sm text-gray-900">
                          {item.user?.name || "-"}
                        </td>
                        <td className="py-2 sm:py-3 px-2 sm:px-4 whitespace-nowrap text-xs sm:text-sm text-gray-900">
                          {item.mobil?.no_polisi || "-"}
                        </td>
                        <td className="py-2 sm:py-3 px-2 sm:px-4 whitespace-nowrap text-xs sm:text-sm text-gray-900">
                          {item.borrowed_at_plan
                            ? formatDateIndonesia(item.borrowed_at_plan) +
                              " (" +
                              new Date(
                                item.borrowed_at_plan
                              ).toLocaleTimeString("id-ID", {
                                hour: "2-digit",
                                minute: "2-digit",
                              }) +
                              ")"
                            : "-"}
                        </td>
                        <td className="py-2 sm:py-3 px-2 sm:px-4 whitespace-nowrap text-xs sm:text-sm text-gray-900">
                          {item.returned_at_plan
                            ? formatDateIndonesia(item.returned_at_plan) +
                              " (" +
                              new Date(
                                item.returned_at_plan
                              ).toLocaleTimeString("id-ID", {
                                hour: "2-digit",
                                minute: "2-digit",
                              }) +
                              ")"
                            : "-"}
                        </td>
                        <td className="py-2 sm:py-3 px-2 sm:px-4 whitespace-nowrap text-xs sm:text-sm text-gray-900">
                          <span
                            className={`px-2 py-1 rounded-full text-xs font-semibold ${
                              item.status?.toLowerCase() === "pending"
                                ? "bg-[#FFF3E6] border border-[#FFD6AD] text-[#FF8000]"
                                : item.status?.toLowerCase() === "approved"
                                ? "bg-[#E3F2FD] border border-[#90CAF9] text-[#1976D2]"
                                : item.status?.toLowerCase() === "rejected"
                                ? "bg-[#FFE5E6] border border-[#FD8A8A] text-[#FF5656]"
                                : item.status?.toLowerCase() === "borrowed"
                                ? "bg-[#FFE5E6] border border-[#FD8A8A] text-[#FF5656]"
                                : item.status?.toLowerCase() ===
                                  "return_pending"
                                ? "bg-[#FFF7D6] border border-[#FFDB00] text-[#FF9500]"
                                : item.status?.toLowerCase() === "returned"
                                ? "bg-[#E2FCF3] border border-[#8ADFC3] text-[#0EA976]"
                                : "bg-gray-100 text-gray-800"
                            }`}
                          >
                            {item.status?.toLowerCase() === "pending"
                              ? "Pending"
                              : item.status?.toLowerCase() === "approved"
                              ? "Approved"
                              : item.status?.toLowerCase() === "rejected"
                              ? "Rejected"
                              : item.status?.toLowerCase() === "borrowed"
                              ? "Borrowed"
                              : item.status?.toLowerCase() === "returned"
                              ? "Returned"
                              : item.status?.toLowerCase() === "return_pending"
                              ? "Returned Pending"
                              : item.status || "-"}
                          </span>
                        </td>
                        <td className="py-2 sm:py-3 px-2 sm:px-4 whitespace-nowrap text-sm font-medium">
                          <div className="flex space-x-2 items-center">
                            <button
                              onClick={() => handleDetail(item.uuid)}
                              className="text-blue-600 hover:text-blue-900 p-1 cursor-pointer"
                              title="Detail"
                            >
                              <FaEye />
                            </button>
                            <button
                              onClick={() => handleEdit(item.uuid)}
                              className={`p-1 ${
                                // Disable edit untuk Employee dengan status pending, borrowed, approved, returned, return_pending
                                [
                                  "pending",
                                  "borrowed",
                                  "approved",
                                  "returned",
                                  "return_pending",
                                ].includes(item.status?.toLowerCase())
                                  ? "text-gray-400 cursor-not-allowed"
                                  : "text-green-600 hover:text-green-900 cursor-pointer"
                              }`}
                              title={
                                [
                                  "pending",
                                  "borrowed",
                                  "approved",
                                  "returned",
                                  "return_pending",
                                ].includes(item.status?.toLowerCase())
                                  ? "Edit tidak tersedia untuk status ini"
                                  : "Edit"
                              }
                              disabled={[
                                "pending",
                                "borrowed",
                                "approved",
                                "returned",
                                "return_pending",
                              ].includes(item.status?.toLowerCase())}
                            >
                              <FaEdit />
                            </button>
                            <button
                              onClick={() => handleDelete(item.uuid)}
                              className={`p-1 ${
                                // Disable delete untuk Employee dengan status pending, borrowed, approved, returned, return_pending
                                [
                                  "pending",
                                  "borrowed",
                                  "approved",
                                  "returned",
                                  "return_pending",
                                ].includes(item.status?.toLowerCase())
                                  ? "text-gray-400 cursor-not-allowed"
                                  : "text-red-600 hover:text-red-900 cursor-pointer"
                              }`}
                              title={
                                [
                                  "pending",
                                  "borrowed",
                                  "approved",
                                  "returned",
                                  "return_pending",
                                ].includes(item.status?.toLowerCase())
                                  ? "Hapus tidak tersedia untuk status ini"
                                  : "Hapus"
                              }
                              disabled={[
                                "pending",
                                "borrowed",
                                "approved",
                                "returned",
                                "return_pending",
                              ].includes(item.status?.toLowerCase())}
                            >
                              <FaTrash />
                            </button>
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {!loading && !error && filteredPermintaan.length === 0 && (
            <div className="text-center py-8 text-gray-500">Tidak Ada Data</div>
          )}
        </div>
      </div>

      {/* Reimburse Popup */}
      <ReimbursePopup
        isOpen={showReimbursePopup}
        onClose={() => {
          setShowReimbursePopup(false);
          setCurrentTrip(null);
          setReimburseInitialData(null);
        }}
        initialData={reimburseInitialData}
        onConfirm={(result) => {
          handleReimburseConfirm(result);
        }}
        currentTrip={currentTrip}
        endpoint={apiUrl("/employee/reimburse")}
        role="Employee"
      />
      <AdvanceRequestModal
        isOpen={showAdvanceModal}
        onClose={() => {
          setShowAdvanceModal(false);
          setAdvanceInitialData(null);
        }}
        onSuccess={async () => {
          fetchAdvanceRequests();
          fetchWalletInfo();

          // Dismiss notifications and messages by advance_id (like reimburse)
          if (
            advanceInitialData?.advance_id ||
            advanceInitialData?.advance_uuid
          ) {
            const advanceId =
              advanceInitialData.advance_id || advanceInitialData.advance_uuid;
            try {
              await fetch(
                apiUrl(`/notifications/dismiss-by-advance/${advanceId}`),
                {
                  method: "PATCH",
                  credentials: "include",
                }
              );
              console.log(
                `[DashboardEmployee] Dismissed notifications and messages for advance ${advanceId}`
              );
            } catch (e) {
              console.warn(
                "Failed to dismiss notifications/messages after resubmit:",
                e
              );
            }
          }

          // Fallback: Dismiss by UUID if advance_id not available
          if (pendingDismissNotifUuid || advanceInitialData?.notificationUuid) {
            const targetNotifUuid =
              advanceInitialData?.notificationUuid || pendingDismissNotifUuid;
            if (targetNotifUuid) {
              fetch(
                apiUrl(`/notifications/${targetNotifUuid}/dismiss`),
                {
                  method: "PATCH",
                  credentials: "include",
                }
              ).catch((e) =>
                console.warn(
                  "Failed to dismiss notification after resubmit:",
                  e
                )
              );
            }
          }
          if (pendingDismissMessageUuid || advanceInitialData?.messageUuid) {
            const targetMessageUuid =
              advanceInitialData?.messageUuid || pendingDismissMessageUuid;
            if (targetMessageUuid) {
              fetch(
                apiUrl(`/messages/${targetMessageUuid}/dismiss`),
                {
                  method: "PATCH",
                  credentials: "include",
                }
              )
                .then((response) => {
                  // 404 is OK - message might already be deleted
                  if (response.status === 404) {
                    console.log("Message already deleted, skipping dismiss");
                  } else if (!response.ok) {
                    console.warn("Failed to dismiss message:", response.status);
                  }
                })
                .catch((e) =>
                  console.log("Message dismiss skipped (might already be deleted):", e.message)
              );
            }
          }

          setPendingDismissNotifUuid(null);
          setPendingDismissMessageUuid(null);
        }}
        initialData={advanceInitialData}
        role="Employee"
      />
    </Layout>
  );
};

export default DashboardEmployee;
