import React, { useState, useEffect, useCallback } from "react";
import { apiUrl, API_BASE } from "../utils/apiBase";
import {
  FaArrowLeft,
  FaCheck,
  FaTimes,
  FaCamera,
  FaVideo,
} from "react-icons/fa";
import Layout from "../pages/Layout";
import { useNavigate, useParams, useLocation } from "react-router-dom";
import ConfirmModal from "./ConfirmModal";
import { useSelector } from "react-redux";
import useSocket from "../hooks/useSocket";

const DetailInspection = ({ inspectionData, onClose, onApprove, onReject }) => {
  const navigate = useNavigate();
  const location = useLocation();
  const { tripId } = useParams();
  const { role } = useSelector((state) => state.auth);
  const { user } = useSelector((state) => state.auth);
  const { socket } = useSocket(role, user?.uuid);
  const [actionLoading, setActionLoading] = useState(false);
  const [data, setData] = useState(inspectionData);
  const [loading, setLoading] = useState(!inspectionData);
  const [error, setError] = useState(null);
  const [showAcceptNotification, setShowAcceptNotification] = useState(false);
  const [notificationMessage, setNotificationMessage] = useState("");
  const [isSuccessNotification, setIsSuccessNotification] = useState(true);

  // State untuk ConfirmModal
  const [showApproveModal, setShowApproveModal] = useState(false);
  const [showRejectModal, setShowRejectModal] = useState(false);
  const [rejectReason, setRejectReason] = useState("");

  // State untuk foto modal
  const [showPhotoModal, setShowPhotoModal] = useState(false);
  const [selectedPhoto, setSelectedPhoto] = useState(null);
  const [showVideoModal, setShowVideoModal] = useState(false);
  const [selectedVideo, setSelectedVideo] = useState(null);

  // User info not used in this component

  const fetchInspectionData = useCallback(async () => {
    try {
      setLoading(true);
      setError(null);
      const response = await fetch(
        apiUrl(`/driver/inspection/${tripId}`),
        {
          credentials: "include",
        }
      );

      if (!response.ok) {
        if (response.status === 403) {
          const errorData = await response
            .json()
            .catch(() => ({ message: "Akses terlarang" }));
          throw new Error(
            errorData.message ||
              "Anda tidak memiliki izin untuk melihat detail inspeksi ini"
          );
        } else if (response.status === 404) {
          const errorData = await response
            .json()
            .catch(() => ({ message: "Data tidak ditemukan" }));
          throw new Error(errorData.message || "Perjalanan tidak ditemukan");
        } else {
          const errorData = await response
            .json()
            .catch(() => ({ message: "Gagal mengambil data inspeksi" }));
          throw new Error(errorData.message || "Gagal mengambil data inspeksi");
        }
      }

      const result = await response.json();
      if (result.success && result.data) {
        setData(result.data);
      } else {
        throw new Error(result.message || "Data inspeksi tidak tersedia");
      }
    } catch (err) {
      console.error("Error fetching inspection data:", err);
      if (err.message) {
        setError(err.message);
      } else {
        setError(
          "Gagal mengambil data inspeksi. Silakan coba lagi atau hubungi administrator."
        );
      }
    } finally {
      setLoading(false);
    }
  }, [tripId]);

  useEffect(() => {
    if (!inspectionData && tripId) {
      fetchInspectionData();
    }
  }, [tripId, inspectionData, fetchInspectionData]);

  useEffect(() => {
    if (!socket) return;

    const handleInspectionUpdated = () => {
      fetchInspectionData();
    };

    const handleNewNotification = (notification) => {
      const t = notification?.type || "";
      if (
        t === "inspection_rejected" ||
        t === "inspection_pending" ||
        t === "inspection_approved"
      ) {
        fetchInspectionData();
      }
    };

    socket.on("inspection-updated", handleInspectionUpdated);
    socket.on("new-notification", handleNewNotification);

    return () => {
      socket.off("inspection-updated", handleInspectionUpdated);
      socket.off("new-notification", handleNewNotification);
    };
  }, [socket, fetchInspectionData]);

  const handleApproveClick = () => {
    setShowApproveModal(true);
  };

  const handleApproveConfirm = async () => {
    setActionLoading(true);
    setShowApproveModal(false);

    try {
      const targetUuid = data?.trip?.uuid || tripId;

      if (!targetUuid) {
        throw new Error("UUID tidak ditemukan");
      }

      if (onApprove) {
        await onApprove(targetUuid);
        await dismissCoordinatorInspectionNotification(targetUuid);
      } else {
        const response = await fetch(
          apiUrl(`/driver/coordinator/inspection/${targetUuid}/approve`),
          {
            method: "POST",
            credentials: "include",
            headers: {
              "Content-Type": "application/json",
            },
          }
        );

        if (!response.ok) {
          const errorData = await response.json();
          throw new Error(errorData.message || "Gagal menyetujui inspeksi");
        }

        // Refresh data inspection untuk update status
        await fetchInspectionData();

        setNotificationMessage("Inspeksi Berhasil Disetujui");
        setIsSuccessNotification(true);
        setShowAcceptNotification(true);

        if (window.refreshNotifications) {
          window.refreshNotifications();
        }

        await dismissCoordinatorInspectionNotification(targetUuid);
      }
    } catch (error) {
      console.error("Error approving inspection:", error);
      setNotificationMessage(error.message || "Gagal menyetujui inspeksi");
      setIsSuccessNotification(false);
      setShowAcceptNotification(true);

      setTimeout(() => {
        setShowAcceptNotification(false);
      }, 5000);
    } finally {
      setActionLoading(false);
    }
  };

  const handleRejectClick = () => {
    setShowRejectModal(true);
  };

  const dismissCoordinatorInspectionNotification = async (tripUuid) => {
    try {
      const storedNotifUuid = sessionStorage.getItem(
        "coordinatorInspectionNotificationUuid"
      );
      const storedTripId = sessionStorage.getItem(
        "coordinatorInspectionTripId"
      );
      const relatedId = tripUuid || storedTripId;

      if (storedNotifUuid) {
        try {
          await fetch(
            apiUrl(`/notifications/${storedNotifUuid}/dismiss`),
            {
              method: "PATCH",
              credentials: "include",
            }
          );
        } catch (dismissError) {
          console.warn(
            "Failed to dismiss coordinator notification by UUID:",
            dismissError
          );
        }
        sessionStorage.removeItem("coordinatorInspectionNotificationUuid");
      }

      if (storedTripId) {
        sessionStorage.removeItem("coordinatorInspectionTripId");
      }

      if (relatedId) {
        try {
          await fetch(
            apiUrl(`/notifications/dismiss-by-inspection/${relatedId}`),
            {
              method: "PATCH",
              credentials: "include",
            }
          );
        } catch (fetchError) {
          console.warn(
            "Failed to dismiss inspection notifications via API:",
            fetchError
          );
        }
      }

      if (window.dispatchEvent && relatedId) {
        window.dispatchEvent(
          new CustomEvent("dismiss-inspection-notification", {
            detail: { tripId: relatedId },
          })
        );
      }
    } catch (e) {
      console.warn("dismissCoordinatorInspectionNotification error:", e);
    }
  };

  const handleRejectConfirm = async () => {
    if (!rejectReason.trim()) {
      alert("Alasan penolakan harus diisi");
      return;
    }

    setActionLoading(true);
    setShowRejectModal(false);

    try {
      const targetUuid = data?.trip?.uuid || tripId;

      if (!targetUuid) {
        throw new Error("UUID tidak ditemukan");
      }

      if (onReject) {
        await onReject(targetUuid, rejectReason);
        await dismissCoordinatorInspectionNotification(targetUuid);
      } else {
        const response = await fetch(
          apiUrl(`/driver/coordinator/inspection/${targetUuid}/reject`),
          {
            method: "POST",
            credentials: "include",
            headers: {
              "Content-Type": "application/json",
            },
            body: JSON.stringify({ rejectionReason: rejectReason }),
          }
        );

        if (!response.ok) {
          const errorData = await response.json();
          throw new Error(errorData.message || "Gagal menolak inspeksi");
        }

        // Refresh data inspection untuk update status
        await fetchInspectionData();

        setNotificationMessage("Inspeksi Ditolak");
        setIsSuccessNotification(true);
        setShowAcceptNotification(true);

        if (window.refreshNotifications) {
          window.refreshNotifications();
        }

        await dismissCoordinatorInspectionNotification(targetUuid);
      }
    } catch (error) {
      console.error("Error rejecting inspection:", error);
      setNotificationMessage(error.message || "Gagal menolak inspeksi");
      setIsSuccessNotification(false);
      setShowAcceptNotification(true);

      setTimeout(() => {
        setShowAcceptNotification(false);
      }, 5000);
    } finally {
      setActionLoading(false);
      setRejectReason("");
    }
  };

  const handleBack = () => {
    if (onClose) {
      onClose();
      return;
    }

    const fallbackPath =
      role === "Cars Coordinator"
        ? "/dashboardkordinator"
        : role === "Driver"
        ? "/dashboardpengemudi"
        : "/dashboard";

    if (location.state?.from) {
      navigate(location.state.from, { replace: true });
    } else {
      navigate(fallbackPath, { replace: true });
    }
  };

  const handlePhotoClick = (photoUrl) => {
    setSelectedPhoto(photoUrl);
    setShowPhotoModal(true);
  };

  const handleClosePhotoModal = () => {
    setShowPhotoModal(false);
    setSelectedPhoto(null);
  };

  const handleVideoClick = (videoUrl) => {
    setSelectedVideo(videoUrl);
    setShowVideoModal(true);
  };

  const handleCloseVideoModal = () => {
    setShowVideoModal(false);
    setSelectedVideo(null);
  };

  if (loading) {
    return (
      <Layout>
        <div className="bg-white rounded-[8px] min-h-screen flex items-center justify-center">
          <div className="text-center">
            <div className="inline-block animate-spin rounded-full h-8 w-8 border-b-2 border-[#2671D9] mb-4"></div>
            <p className="text-gray-600">Memuat data...</p>
          </div>
        </div>
      </Layout>
    );
  }

  if (error) {
    return (
      <Layout>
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
      </Layout>
    );
  }

  // If no data but trip exists, it means inspection hasn't been done yet
  // For Driver, they should be redirected to detail permintaan to do inspection
  // For Coordinator, show message that inspection hasn't been done
  if (!data || !data.trip) {
    return (
      <Layout>
        <div className="bg-white rounded-[8px] min-h-screen flex items-center justify-center">
          <div className="text-center">
            <h1 className="text-2xl font-bold text-gray-800 mb-4">
              Data Tidak Ditemukan
            </h1>
            <p className="text-gray-600">Data inspeksi tidak tersedia.</p>
            <button
              onClick={handleBack}
              className="mt-4 px-4 py-2 bg-blue-600 text-white text-sm font-medium rounded hover:bg-blue-700 transition-colors"
            >
              Kembali
            </button>
          </div>
        </div>
      </Layout>
    );
  }

  const trip = data.trip || {};
  const inspection = data.inspectionData || {};

  // If trip exists but no inspection data yet, show message
  if (!inspection || Object.keys(inspection).length === 0) {
    return (
      <Layout>
        <div className="bg-white rounded-[8px] min-h-screen flex items-center justify-center p-6">
          <div className="bg-yellow-50 border-l-4 border-yellow-500 rounded-lg p-6 max-w-md w-full shadow-sm">
            <div className="flex items-start">
              <div className="flex-shrink-0">
                <svg
                  className="h-6 w-6 text-yellow-500"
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
                <h3 className="text-lg font-semibold text-yellow-800 mb-2">
                  Inspeksi Belum Dilakukan
                </h3>
                <p className="text-sm text-yellow-700 mb-4">
                  {role === "Driver"
                    ? "Silakan lakukan inspeksi mobil terlebih dahulu di halaman detail permintaan."
                    : "Driver belum melakukan inspeksi untuk perjalanan ini."}
                </p>
                <div className="flex gap-2">
                  {role === "Driver" && trip.uuid && (
                    <button
                      onClick={() =>
                        navigate(`/permintaan/detail/${trip.uuid}`)
                      }
                      className="px-4 py-2 bg-blue-600 text-white text-sm font-medium rounded hover:bg-blue-700 transition-colors"
                    >
                      Ke Detail Permintaan
                    </button>
                  )}
                  <button
                    onClick={handleBack}
                    className="px-4 py-2 bg-gray-600 text-white text-sm font-medium rounded hover:bg-gray-700 transition-colors"
                  >
                    Kembali
                  </button>
                </div>
              </div>
            </div>
          </div>
        </div>
      </Layout>
    );
  }
  const photos = inspection.photos || [];
  const videos = inspection.videos || [];
  const checkedItems = inspection.checkedItems || {};
  const mobilBarang = inspection.mobilBarang || [];
  const barangQuantities = inspection.barangQuantities || {};
  const barangNotes = inspection.barangNotes || {};
  const inspectionNotes = inspection.inspectionNotes || "";

  return (
    <Layout>
      <div className="bg-white rounded-[8px] min-h-screen">
        {/* Header with Action Buttons */}
        <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-3 sm:gap-4 p-4 border-b border-[#E5E7E9] border-w-[10px]">
          <div className="flex-1">
            <div className="flex">
              <div className="w-[6px] h-[28px] bg-[#1F5AAD]"></div>
              <h1 className="font-bold text-xl text-[#333333] ml-2">
                Detail Inspeksi
              </h1>
            </div>
            <h1 className="text-[#9C9C9C] mt-1">Detail Pemeriksaan Mobil</h1>
          </div>
          <div className="flex flex-wrap gap-2">
            {inspection?.inspection_status === "pending" &&
              role !== "Driver" && (
                <>
                  <button
                    onClick={handleApproveClick}
                    disabled={actionLoading}
                    className="flex items-center bg-green-600 hover:bg-green-700 text-white font-bold text-xs px-3 py-2 rounded focus:outline-none focus:shadow-outline cursor-pointer transition-colors disabled:opacity-50"
                  >
                    {actionLoading ? (
                      <div className="animate-spin rounded-full h-4 w-4 border-b-2 border-white mr-2"></div>
                    ) : (
                      <FaCheck className="mr-2" />
                    )}
                    Accept
                  </button>
                  <button
                    onClick={handleRejectClick}
                    disabled={actionLoading}
                    className="flex items-center bg-red-600 hover:bg-red-700 text-white font-bold text-xs px-3 py-2 rounded focus:outline-none focus:shadow-outline cursor-pointer transition-colors disabled:opacity-50"
                  >
                    {actionLoading ? (
                      <div className="animate-spin rounded-full h-4 w-4 border-b-2 border-white mr-2"></div>
                    ) : (
                      <FaTimes className="mr-2" />
                    )}
                    Reject
                  </button>
                </>
              )}
            <button
              onClick={handleBack}
              className="flex items-center bg-[#2671D9] hover:bg-[#1F5AAD] text-white font-bold text-xs px-3 py-2 rounded focus:outline-none focus:shadow-outline cursor-pointer transition-colors"
            >
              <FaArrowLeft className="mr-2" />
              Kembali
            </button>
          </div>
        </div>

        {/* Accept Notification */}
        {showAcceptNotification && (
          <div
            className={`px-4 py-3 rounded mb-4 mx-6 ${
              isSuccessNotification
                ? "bg-green-100 border border-green-400 text-green-700"
                : "bg-red-100 border border-red-400 text-red-700"
            }`}
          >
            <div className="flex items-center">
              <div
                className={`w-4 h-4 rounded-full animate-pulse mr-2 ${
                  isSuccessNotification ? "bg-green-500" : "bg-red-500"
                }`}
              ></div>
              <span className="font-medium">{notificationMessage}</span>
            </div>
          </div>
        )}

        {/* Main Content Layout */}
        <div className="p-4 sm:p-6">
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4 sm:gap-6 mb-6 sm:mb-8">
            <div className="flex flex-col">
              <div className="border border-gray-200 rounded-md p-4">
                <div className="relative w-full mx-auto mb-3">
                  {trip.mobil?.url ? (
                    <img
                      src={trip.mobil.url}
                      alt={trip.mobil.nama}
                      className="w-full h-auto object-contain rounded"
                    />
                  ) : (
                    <div className="w-[250px] h-[250px] bg-[#5D4E6D] rounded flex items-center justify-center text-white font-bold text-6xl">
                      {trip.mobil?.nama
                        ? trip.mobil.nama.charAt(0).toUpperCase()
                        : "M"}
                    </div>
                  )}
                </div>
              </div>
            </div>

            <div className="flex-1">
              <h3 className="text-lg font-semibold text-[#1F5AAD] mb-4">
                Detail Mobil
              </h3>
              <div className="space-y-4">
                <div className="flex border-b border-gray-300 pb-2">
                  <label className="block text-[#6B7FBD] text-sm font-semibold w-40">
                    Nama Mobil
                  </label>
                  <p className="text-gray-800 font-medium">
                    {trip.mobil?.nama || "-"}
                  </p>
                </div>
                <div className="flex border-b border-gray-300 pb-2">
                  <label className="block text-[#6B7FBD] text-sm font-semibold w-40">
                    Merek
                  </label>
                  <p className="text-gray-800 font-medium">
                    {trip.mobil?.merk || "-"}
                  </p>
                </div>
                <div className="flex border-b border-gray-300 pb-2">
                  <label className="block text-[#6B7FBD] text-sm font-semibold w-40">
                    Tipe
                  </label>
                  <p className="text-gray-800 font-medium">
                    {trip.mobil?.tipe || "-"}
                  </p>
                </div>
                <div className="flex border-b border-gray-300 pb-2">
                  <label className="block text-[#6B7FBD] text-sm font-semibold w-40">
                    Nomor Polisi
                  </label>
                  <p className="text-gray-800 font-medium">
                    {trip.mobil?.no_polisi || "-"}
                  </p>
                </div>
                <div className="flex border-b border-gray-300 pb-2">
                  <label className="block text-[#6B7FBD] text-sm font-semibold w-40">
                    Tahun
                  </label>
                  <p className="text-gray-800 font-medium">
                    {trip.mobil?.tahun || "-"}
                  </p>
                </div>
                <div className="flex border-b border-gray-300 pb-2">
                  <label className="block text-[#6B7FBD] text-sm font-semibold w-40">
                    Warna
                  </label>
                  <p className="text-gray-800 font-medium">
                    {trip.mobil?.warna || "-"}
                  </p>
                </div>
                <div className="flex border-b border-gray-300 pb-2">
                  <label className="block text-[#6B7FBD] text-sm font-semibold w-40">
                    Kapasitas Kursi
                  </label>
                  <p className="text-gray-800 font-medium">
                    {trip.mobil?.kapasitas_kursi || "-"} kursi
                  </p>
                </div>
              </div>
            </div>

            <div className="flex-1">
              <h3 className="text-lg font-semibold text-[#1F5AAD] mb-4">
                Detail Peminjaman
              </h3>
              <div className="space-y-4">
                <div className="flex border-b border-gray-300 pb-2">
                  <label className="block text-[#6B7FBD] text-sm font-semibold w-40 flex-shrink-0">
                    Peminjam
                  </label>
                  <p className="text-gray-800 font-medium ml-4">
                    {trip.user?.name || "-"}
                  </p>
                </div>
                <div className="flex border-b border-gray-300 pb-2">
                  <label className="block text-[#6B7FBD] text-sm font-semibold w-40 flex-shrink-0">
                    Pengemudi
                  </label>
                  <p className="text-gray-800 font-medium ml-4">
                    {trip.driver?.name || "-"}
                  </p>
                </div>
                <div className="flex border-b border-gray-300 pb-2">
                  <label className="block text-[#6B7FBD] text-sm font-semibold w-40 flex-shrink-0">
                    Tujuan
                  </label>
                  <p className="text-gray-800 font-medium ml-4">
                    {trip.destination || "-"}
                  </p>
                </div>
                <div className="flex border-b border-gray-300 pb-2">
                  <label className="block text-[#6B7FBD] text-sm font-semibold w-40 flex-shrink-0">
                    Keperluan
                  </label>
                  <p className="text-gray-800 font-medium ml-4">
                    {trip.purpose || "-"}
                  </p>
                </div>
                <div className="flex border-b border-gray-300 pb-2">
                  <label className="block text-[#6B7FBD] text-sm font-semibold w-40 flex-shrink-0">
                    Waktu Pinjam
                  </label>
                  <p className="text-gray-800 font-medium ml-4">
                    {trip.borrowed_at_plan
                      ? new Date(trip.borrowed_at_plan)
                          .toLocaleString("id-ID", {
                            weekday: "long",
                            year: "numeric",
                            month: "long",
                            day: "numeric",
                            hour: "2-digit",
                            minute: "2-digit",
                            timeZone: "Asia/Jakarta",
                            hour12: false,
                          })
                          .replace("pukul", "")
                      : "-"}
                  </p>
                </div>
                <div className="flex border-b border-gray-300 pb-2">
                  <label className="block text-[#6B7FBD] text-sm font-semibold w-40 flex-shrink-0">
                    Waktu Kembali
                  </label>
                  <p className="text-gray-800 font-medium ml-4">
                    {trip.returned_at_plan
                      ? new Date(trip.returned_at_plan)
                          .toLocaleString("id-ID", {
                            weekday: "long",
                            year: "numeric",
                            month: "long",
                            day: "numeric",
                            hour: "2-digit",
                            minute: "2-digit",
                            timeZone: "Asia/Jakarta",
                            hour12: false,
                          })
                          .replace("pukul", "")
                      : "-"}
                  </p>
                </div>
              </div>
            </div>
          </div>

          {/* Inspection Data Section - Combined Card */}
          <div className="bg-white border border-gray-200 rounded-lg shadow-sm p-4 sm:p-6">
            <h3 className="text-base font-semibold text-[#1F5AAD] mb-4 pb-2 border-b border-gray-200">
              Data Inspeksi
            </h3>

            <div className="flex flex-col lg:flex-row gap-4 lg:gap-6">
              {/* Left Column: Checklist & Notes */}
              <div className="flex-1 space-y-4">
                {/* Checklist Items */}
                {mobilBarang.length > 0 && (
                  <div>
                    <div className="mb-3">
                      <h4 className="text-sm font-semibold text-gray-800 flex items-center">
                        <FaCheck className="mr-2 text-green-600" />
                        Checklist Barang
                      </h4>
                    </div>
                    <div className="space-y-2">
                      {mobilBarang.map((item, index) => {
                        // Handle both object format {nama, jumlah} and string format
                        const itemName =
                          typeof item === "string"
                            ? item
                            : item?.nama || "Barang";
                        const originalJumlah =
                          typeof item === "object" && item?.jumlah
                            ? item.jumlah
                            : null;
                        const isChecked = checkedItems[index] || false;
                        const editedJumlah = barangQuantities[index];
                        const note = barangNotes[index] || "";

                        return (
                          <div key={index} className="border-b border-gray-100 pb-2 last:border-b-0">
                            <div className="flex items-start gap-2">
                              <div className="flex-shrink-0 mt-0.5">
                                {isChecked ? (
                                  <FaCheck className="text-green-600 text-sm" />
                                ) : (
                                  <FaTimes className="text-red-500 text-sm" />
                                )}
                              </div>
                              <div className="flex-1 min-w-0">
                                <div className="flex items-center gap-2">
                                  <span
                                    className={`text-xs font-medium ${
                                      isChecked
                                        ? "text-green-700"
                                        : "text-red-700"
                                    }`}
                                  >
                                    {itemName}
                                  </span>
                                  {originalJumlah && (
                                    <span className="text-xs text-gray-500">
                                      (Data: {originalJumlah})
                                    </span>
                                  )}
                                </div>
                                
                                {/* Tampilkan jumlah yang di-edit dan catatan jika checkbox tidak dicentang */}
                                {!isChecked && (
                                  <div className="mt-1 ml-4 pl-2 border-l-2 border-orange-200 bg-orange-50 p-2 rounded text-xs">
                                    {editedJumlah !== undefined && editedJumlah !== null && editedJumlah !== '' && (
                                      <div className="mb-1">
                                        <span className="text-gray-600 font-medium">Jumlah Aktual: </span>
                                        <span className="text-red-700 font-semibold">{editedJumlah}</span>
                                      </div>
                                    )}
                                    {note && (
                                      <div>
                                        <span className="text-gray-600 font-medium">Catatan: </span>
                                        <span className="text-gray-700">{note}</span>
                                      </div>
                                    )}
                                  </div>
                                )}
                              </div>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                )}

                {/* Inspection Notes */}
                {inspectionNotes && (
                  <div>
                    <h4 className="text-sm font-semibold text-gray-800 mb-2">
                      Catatan Inspeksi
                    </h4>
                    <div className="bg-gray-50 border border-gray-200 rounded-lg p-3">
                      <p className="text-xs text-gray-700 leading-relaxed whitespace-pre-wrap">
                        {inspectionNotes}
                      </p>
                    </div>
                  </div>
                )}
              </div>

              {/* Right Column: Photos & Videos */}
              <div className="flex-1 space-y-4">
                {/* Photos and Videos Side by Side */}
                {(photos.length > 0 || videos.length > 0) && (
                  <div className="flex flex-col lg:flex-row gap-4">
                    {/* Photos Section */}
                    {photos.length > 0 && (
                      <div className="flex-1">
                        <h4 className="text-sm font-semibold text-gray-800 mb-3 flex items-center">
                          <FaCamera className="mr-2 text-blue-600" />
                          Foto Inspeksi
                          <span className="ml-2 px-2 py-0.5 bg-blue-100 text-blue-700 rounded-full text-xs font-semibold">
                            {photos.length}
                          </span>
                        </h4>
                        <div className="grid grid-cols-1 gap-4 sm:gap-6">
                          {photos.map((photo, index) => {
                            const photoUrl = photo.startsWith("http")
                              ? photo
                              : `${API_BASE}/${photo}`;
                            return (
                              <div
                                key={index}
                                className="relative group cursor-pointer overflow-hidden rounded-lg border-2 border-gray-200 hover:border-blue-500 transition-all shadow-sm hover:shadow-md aspect-[16/9]"
                                onClick={() => handlePhotoClick(photoUrl)}
                              >
                                <img
                                  src={photoUrl}
                                  alt={`Foto inspeksi ${index + 1}`}
                                  className="w-full h-full object-contain bg-gray-100 transition-transform group-hover:scale-105"
                                />
                                <div className="absolute inset-0 bg-gradient-to-t from-black/60 via-transparent to-transparent opacity-0 group-hover:opacity-100 transition-opacity flex items-end justify-center pb-1">
                                  <span className="text-white text-xs font-medium">
                                    Klik
                                  </span>
                                </div>
                                <div className="absolute top-1 right-1 bg-black/50 text-white text-xs px-1.5 py-0.5 rounded-full">
                                  {index + 1}
                                </div>
                              </div>
                            );
                          })}
                        </div>
                      </div>
                    )}

                    {/* Videos Section */}
                    {videos.length > 0 && (
                      <div className="flex-1">
                        <h4 className="text-sm font-semibold text-gray-800 mb-3 flex items-center">
                          <FaVideo className="mr-2 text-purple-600" />
                          Video Inspeksi
                          <span className="ml-2 px-2 py-0.5 bg-purple-100 text-purple-700 rounded-full text-xs font-semibold">
                            {videos.length}
                          </span>
                        </h4>
                        <div className="grid grid-cols-1 gap-4 sm:gap-6">
                          {videos.map((video, index) => {
                            const videoUrl = video.startsWith("http")
                              ? video
                              : `${API_BASE}/${video}`;
                            return (
                              <div
                                key={index}
                                className="relative bg-gray-900 rounded-lg overflow-hidden border-2 border-gray-200 shadow-sm aspect-video group cursor-pointer"
                                onClick={() => handleVideoClick(videoUrl)}
                                title="Klik untuk melihat"
                              >
                                <video
                                  src={videoUrl}
                                  className="w-full h-full object-cover opacity-80 group-hover:opacity-100 transition-opacity pointer-events-none"
                                >
                                  Browser Anda tidak mendukung video.
                                </video>
                                <div className="absolute inset-0 flex items-center justify-center bg-black/40 opacity-0 group-hover:opacity-100 transition-opacity">
                                  <span className="text-white text-sm font-semibold">
                                    Klik untuk memutar
                                  </span>
                                </div>
                                <div className="absolute top-2 left-2 bg-black/70 text-white text-xs px-2 py-1 rounded">
                                  Video {index + 1}
                                </div>
                              </div>
                            );
                          })}
                        </div>
                      </div>
                    )}
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Photo Modal */}
      {showPhotoModal && selectedPhoto && (
        <div
          className="fixed inset-0 flex items-center justify-center z-50 p-4"
          onClick={handleClosePhotoModal}
        >
          <div className="absolute inset-0 bg-black/60"></div>
          <div
            className="relative max-w-4xl max-h-full w-full flex flex-col items-center bg-transparent"
            onClick={(e) => e.stopPropagation()}
          >
            <button
              onClick={handleClosePhotoModal}
              className="absolute -top-2 -right-2 bg-red-500 hover:bg-red-600 text-white rounded-full p-2 z-10 transition-all shadow-lg"
              title="Tutup"
            >
              <FaTimes className="w-4 h-4" />
            </button>
            <img
              src={selectedPhoto}
              alt="Foto inspeksi"
              className="w-full max-h-[80vh] object-contain rounded-xl shadow-2xl"
            />
            <div className="mt-3 px-4 py-2 bg-white/90 backdrop-blur-sm text-gray-800 text-xs sm:text-sm rounded-lg shadow">
              Foto Inspeksi Mobil - {trip?.mobil?.merk || "Mobil"}{" "}
              {trip?.mobil?.no_polisi || ""}
            </div>
          </div>
        </div>
      )}

      {/* Video Modal */}
      {showVideoModal && selectedVideo && (
        <div
          className="fixed inset-0 flex items-center justify-center z-50 p-4"
          onClick={handleCloseVideoModal}
        >
          <div className="absolute inset-0 bg-black/60"></div>
          <div
            className="relative max-w-4xl max-h-full w-full flex flex-col items-center bg-transparent"
            onClick={(e) => e.stopPropagation()}
          >
            <button
              onClick={handleCloseVideoModal}
              className="absolute -top-2 -right-2 bg-red-500 hover:bg-red-600 text-white rounded-full p-2 z-10 transition-all shadow-lg"
              title="Tutup"
            >
              <FaTimes className="w-4 h-4" />
            </button>
            <video
              src={selectedVideo}
              controls
              autoPlay
              className="w-full max-h-[80vh] rounded-xl shadow-2xl bg-black"
            >
              Browser Anda tidak mendukung video.
            </video>
            <div className="mt-3 px-4 py-2 bg-white/90 backdrop-blur-sm text-gray-800 text-xs sm:text-sm rounded-lg shadow text-center">
              Video Inspeksi Mobil - {trip?.mobil?.merk || "Mobil"}{" "}
              {trip?.mobil?.no_polisi || ""}
            </div>
          </div>
        </div>
      )}

      {/* Approve Modal */}
      <ConfirmModal
        isOpen={showApproveModal}
        onClose={() => setShowApproveModal(false)}
        onConfirm={handleApproveConfirm}
        title="Setujui Inspeksi"
        message="Apakah Anda yakin ingin menyetujui inspeksi ini?"
        type="success"
        action="confirm"
        confirmText="Setujui"
        cancelText="Batal"
        loading={actionLoading}
      />

      {/* Reject Modal */}
      <ConfirmModal
        isOpen={showRejectModal}
        onClose={() => {
          setShowRejectModal(false);
          setRejectReason("");
        }}
        onConfirm={handleRejectConfirm}
        title="Tolak Inspeksi"
        message={
          <div>
            <p className="mb-3">
              Apakah Anda yakin ingin menolak inspeksi ini?
            </p>
            <textarea
              value={rejectReason}
              onChange={(e) => setRejectReason(e.target.value)}
              placeholder="Masukkan alasan penolakan..."
              className="w-full p-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-red-500"
              rows="3"
            />
          </div>
        }
        type="danger"
        action="confirm"
        confirmText="Tolak"
        cancelText="Batal"
        loading={actionLoading}
        confirmDisabled={!rejectReason.trim()}
      />
    </Layout>
  );
};

export default DetailInspection;
