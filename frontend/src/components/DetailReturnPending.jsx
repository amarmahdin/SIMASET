import React, { useState, useEffect, useCallback } from "react";
import { apiUrl, API_BASE } from "../utils/apiBase";
import { FaArrowLeft, FaCheck, FaTimes, FaCamera, FaVideo } from "react-icons/fa";
import Layout from "../pages/Layout";
import { useNavigate, useParams, useLocation } from "react-router-dom";
import ConfirmModal from "./ConfirmModal";
import useSocket from "../hooks/useSocket";
import { useSelector } from "react-redux";

const DetailReturnPending = ({ returnData, onClose, onApprove }) => {
  const navigate = useNavigate();
  const location = useLocation();
  const { uuid } = useParams();
  const { role, user } = useSelector((state) => state.auth);
  const [actionLoading, setActionLoading] = useState(false);
  const [data, setData] = useState(returnData);
  const [loading, setLoading] = useState(!returnData);
  const [showAcceptNotification, setShowAcceptNotification] = useState(false);
  const [notificationMessage, setNotificationMessage] = useState("");
  const [isSuccessNotification, setIsSuccessNotification] = useState(true);

  // State untuk ConfirmModal
  const [showApproveModal, setShowApproveModal] = useState(false);

  // State untuk foto modal
  const [showPhotoModal, setShowPhotoModal] = useState(false);
  const [selectedPhoto, setSelectedPhoto] = useState(null);
  const [showVideoModal, setShowVideoModal] = useState(false);
  const [selectedVideo, setSelectedVideo] = useState(null);

  // WebSocket setup
  const userRole = role || "Cars Coordinator";
  const userId = user?.uuid;
  const { socket } = useSocket(userRole, userId);

  const fetchReturnData = useCallback(async () => {
    try {
      setLoading(true);
      const response = await fetch(apiUrl(`/permintaan/${uuid}`), {
        credentials: "include",
      });

      if (response.ok) {
        const result = await response.json();
        setData(result);
      } else {
        console.error("Failed to fetch return data");
      }
    } catch (error) {
      console.error("Error fetching return data:", error);
    } finally {
      setLoading(false);
    }
  }, [uuid]);

  // Mark return_request notifications as read when viewing detail (for Cars Coordinator)
  const markReturnRequestAsRead = useCallback(async () => {
    if (!uuid || !user?.uuid) return;
    
    // Only mark as read for Cars Coordinator role
    if (role !== 'Cars Coordinator') return;
    
    try {
      // Mark return_request notifications as read for this pengajuan
      const response = await fetch(
        apiUrl(`/notifications/dismiss-by-pengajuan/${uuid}`),
        {
          method: "PATCH",
          credentials: "include",
        }
      );
      
      if (response.ok) {
        console.log("✅ Marked return_request notifications as read");
      }
    } catch (error) {
      console.error("Error marking return_request notifications as read:", error);
    }
  }, [uuid, user?.uuid, role]);

  useEffect(() => {
    if (!returnData && uuid) {
      fetchReturnData();
    }
    // Mark return_request notifications as read when viewing detail (only for Cars Coordinator)
    if (role === 'Cars Coordinator' && uuid) {
      markReturnRequestAsRead();
    }
  }, [uuid, returnData, fetchReturnData, markReturnRequestAsRead, role]);

  useEffect(() => {
    if (!socket) return;

    const handleReturnApproved = (data) => {
      const currentUuid = data?.uuid || data?.pengajuan_id;
      if (currentUuid && (currentUuid === uuid || currentUuid === data?.uuid)) {
        setData((prevData) => ({
          ...prevData,
          status: "returned",
        }));
        setNotificationMessage("Pengembalian Berhasil Disetujui");
        setIsSuccessNotification(true);
        setShowAcceptNotification(true);
        setTimeout(() => {
          setShowAcceptNotification(false);
        }, 3000);
      }
    };

    const handleRequestUpdated = (data) => {
      const currentUuid = data?.uuid || data?.pengajuan_id;
      if (currentUuid && (currentUuid === uuid || currentUuid === data?.uuid)) {
        fetchReturnData();
      }
    };

    socket.on("return-approved", handleReturnApproved);
    socket.on("request-updated", handleRequestUpdated);

    return () => {
      socket.off("return-approved", handleReturnApproved);
      socket.off("request-updated", handleRequestUpdated);
    };
  }, [socket, uuid, fetchReturnData]);

  const handleApproveClick = () => {
    setShowApproveModal(true);
  };

  const handleApproveConfirm = async () => {
    setActionLoading(true);
    setShowApproveModal(false);

    try {
      const targetUuid = data?.uuid || uuid;

      if (!targetUuid) {
        throw new Error("UUID tidak ditemukan");
      }

      if (onApprove) {
        await onApprove(targetUuid);
      } else {
        const response = await fetch(
          apiUrl(`/permintaan/${targetUuid}/approve-return`),
          {
            method: "PATCH",
            credentials: "include",
            headers: {
              "Content-Type": "application/json",
            },
          }
        );

        if (!response.ok) {
          const errorData = await response.json();
          throw new Error(errorData.msg || "Gagal menyetujui pengembalian");
        }

        // Show accept notification
        setNotificationMessage("Pengembalian Berhasil Disetujui");
        setIsSuccessNotification(true);
        setShowAcceptNotification(true);

        // Navigate back after 3 seconds
        setTimeout(() => {
          if (window.refreshNotifications) {
            window.refreshNotifications();
          }
          const redirectPath =
            location.state?.from ||
            (role === "Cars Coordinator"
              ? "/dashboardkordinator"
              : role === "Driver"
              ? "/dashboardpengemudi"
              : "/dashboard");
          navigate(redirectPath, { replace: true });
        }, 3000);
      }
    } catch (error) {
      console.error("Error approving return:", error);
      setNotificationMessage(error.message || "Gagal menyetujui pengembalian");
      setIsSuccessNotification(false);
      setShowAcceptNotification(true);

      setTimeout(() => {
        setShowAcceptNotification(false);
      }, 5000);
    } finally {
      setActionLoading(false);
    }
  };

  const handleBack = () => {
    if (onClose) {
      onClose();
      return;
    }

    const fallbackPath =
      location.state?.from ||
      (role === "Cars Coordinator"
        ? "/dashboardkordinator"
        : role === "Driver"
        ? "/dashboardpengemudi"
        : "/dashboard");

    navigate(fallbackPath, { replace: true });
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

  if (!data) {
    return (
      <Layout>
        <div className="bg-white rounded-[8px] min-h-screen flex items-center justify-center">
          <div className="text-center">
            <h1 className="text-2xl font-bold text-gray-800 mb-4">
              Data Tidak Ditemukan
            </h1>
            <p className="text-gray-600">Data return pending tidak tersedia.</p>
          </div>
        </div>
      </Layout>
    );
  }

  return (
    <Layout>
      <div className="bg-white rounded-[8px] min-h-screen">
        {/* Header with Action Buttons */}
        <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-3 sm:gap-4 p-4 border-b border-[#E5E7E9] border-w-[10px]">
          <div className="flex-1">
            <div className="flex">
              <div className="w-[6px] h-[28px] bg-[#1F5AAD]"></div>
              <h1 className="font-bold text-xl text-[#333333] ml-2">
                Detail Return
              </h1>
            </div>
            <h1 className="text-[#9C9C9C] mt-1">Detail Pengembalian Mobil</h1>
          </div>
          <div className="flex flex-wrap gap-2">
            {data.status?.toLowerCase() !== "returned" && (role === "Cars Coordinator" || role === "Superadmin" || role === "Administrator") && (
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
            {/* Left: Mobil Photo */}
            <div className="flex flex-col">
              <div className="border border-gray-200 rounded-md p-4">
                <div className="relative w-full mx-auto mb-3">
                  {data.mobil?.url ? (
                    <img
                      src={data.mobil.url}
                      alt={data.mobil.tipe}
                      className="w-full h-auto object-contain rounded"
                    />
                  ) : (
                    <div className="w-[250px] h-[250px] bg-[#5D4E6D] rounded flex items-center justify-center text-white font-bold text-6xl">
                      {data.mobil?.tipe
                        ? data.mobil.tipe.charAt(0).toUpperCase()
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
                  <label className="block text-[#6B7FBD] text-sm font-semibold w-40">
                    Nama Mobil
                  </label>
                  <p className="text-gray-800 font-medium">
                    {data.mobil?.nama || "-"}
                  </p>
                </div>
                <div className="flex border-b border-gray-300 pb-2">
                  <label className="block text-[#6B7FBD] text-sm font-semibold w-40">
                    Merek
                  </label>
                  <p className="text-gray-800 font-medium">
                    {data.mobil?.merk || "-"}
                  </p>
                </div>
                <div className="flex border-b border-gray-300 pb-2">
                  <label className="block text-[#6B7FBD] text-sm font-semibold w-40">
                    Tipe
                  </label>
                  <p className="text-gray-800 font-medium">
                    {data.mobil?.tipe || "-"}
                  </p>
                </div>
                <div className="flex border-b border-gray-300 pb-2">
                  <label className="block text-[#6B7FBD] text-sm font-semibold w-40">
                    Nomor Polisi
                  </label>
                  <p className="text-gray-800 font-medium">
                    {data.mobil?.no_polisi || "-"}
                  </p>
                </div>
                <div className="flex border-b border-gray-300 pb-2">
                  <label className="block text-[#6B7FBD] text-sm font-semibold w-40">
                    Tahun
                  </label>
                  <p className="text-gray-800 font-medium">
                    {data.mobil?.tahun || "-"}
                  </p>
                </div>
                <div className="flex border-b border-gray-300 pb-2">
                  <label className="block text-[#6B7FBD] text-sm font-semibold w-40">
                    Warna
                  </label>
                  <p className="text-gray-800 font-medium">
                    {data.mobil?.warna || "-"}
                  </p>
                </div>
                <div className="flex border-b border-gray-300 pb-2">
                  <label className="block text-[#6B7FBD] text-sm font-semibold w-40">
                    Kapasitas Kursi
                  </label>
                  <p className="text-gray-800 font-medium">
                    {data.mobil?.kapasitas_kursi || "-"} kursi
                  </p>
                </div>
                <div className="flex border-b border-gray-300 pb-2">
                  <label className="block text-[#6B7FBD] text-sm font-semibold w-40">
                    Status
                  </label>
                  <span
                    className={`px-2 py-1 rounded-full text-xs font-semibold ${
                      data.mobil?.status === "Available"
                        ? "bg-[#E2FCF3] border border-[#8ADFC3] text-[#0EA976]"
                        : data.mobil?.status === "In Use"
                        ? "bg-orange-100 text-orange-800"
                        : data.mobil?.status === "Maintenance"
                        ? "bg-red-100 text-red-800"
                        : "bg-gray-100 text-gray-800"
                    }`}
                  >
                    {data.mobil?.status || "-"}
                  </span>
                </div>
                <div className="flex border-b border-gray-300 pb-2">
                  <label className="block text-[#6B7FBD] text-sm font-semibold w-40">
                    Masa Berlaku Asuransi
                  </label>
                  <p className="text-gray-800 font-medium">
                    {data.mobil?.masa_berlaku_asuransi
                      ? new Date(
                          data.mobil.masa_berlaku_asuransi
                        ).toLocaleDateString("id-ID", {
                          day: "numeric",
                          month: "long",
                          year: "numeric",
                        })
                      : "-"}
                  </p>
                </div>
                <div className="flex border-b border-gray-300 pb-2">
                  <label className="block text-[#6B7FBD] text-sm font-semibold w-40">
                    Masa Berlaku STNK
                  </label>
                  <p className="text-gray-800 font-medium">
                    {data.mobil?.masa_berlaku_stnk
                      ? new Date(
                          data.mobil.masa_berlaku_stnk
                        ).toLocaleDateString("id-ID", {
                          day: "numeric",
                          month: "long",
                          year: "numeric",
                        })
                      : "-"}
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
                <div className="flex border-b border-gray-300 pb-2">
                  <label className="block text-[#6B7FBD] text-sm font-semibold w-40 flex-shrink-0">
                    Peminjam
                  </label>
                  <p className="text-gray-800 font-medium ml-4">
                    {data.user?.name || "-"}
                  </p>
                </div>
                <div className="flex border-b border-gray-300 pb-2">
                  <label className="block text-[#6B7FBD] text-sm font-semibold w-40 flex-shrink-0">
                    Pengemudi
                  </label>
                  <p className="text-gray-800 font-medium ml-4">
                    {data.driver?.name || "-"}
                  </p>
                </div>
                <div className="flex border-b border-gray-300 pb-2">
                  <label className="block text-[#6B7FBD] text-sm font-semibold w-40 flex-shrink-0">
                    Tujuan
                  </label>
                  <p className="text-gray-800 font-medium ml-4">
                    {data.destination || "-"}
                  </p>
                </div>
                <div className="flex border-b border-gray-300 pb-2">
                  <label className="block text-[#6B7FBD] text-sm font-semibold w-40 flex-shrink-0">
                    Keperluan
                  </label>
                  <p className="text-gray-800 font-medium ml-4">
                    {data.purpose || "-"}
                  </p>
                </div>
                <div className="flex border-b border-gray-300 pb-2">
                  <label className="block text-[#6B7FBD] text-sm font-semibold w-40 flex-shrink-0">
                    Waktu Pinjam
                  </label>
                  <p className="text-gray-800 font-medium ml-4">
                    {data.borrowed_at_plan
                      ? new Date(data.borrowed_at_plan)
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
                    {data.returned_at_plan
                      ? new Date(data.returned_at_plan)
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
                    Status
                  </label>
                  <span
                    className={`ml-4 px-2 py-1 rounded-full text-xs font-semibold ${
                      data.status?.toLowerCase() === "returned"
                        ? "bg-[#E2FCF3] border border-[#8ADFC3] text-[#0EA976]"
                        : data.is_late_return
                        ? "bg-red-100 text-red-800"
                        : "bg-[#FFF7D6] border border-[#FFDB00] text-[#FF9500]"
                    }`}
                  >
                    {data.status?.toLowerCase() === "returned"
                      ? "Returned"
                      : data.is_late_return
                      ? "Late"
                      : "Return Pending"}
                  </span>
                </div>
              </div>
            </div>
          </div>

          {/* Return Data Section - Combined Card */}
          <div className="bg-white border border-gray-200 rounded-lg shadow-sm p-4 sm:p-6">
            <h3 className="text-base font-semibold text-[#1F5AAD] mb-4 pb-2 border-b border-gray-200">
              Data Return
            </h3>

            {(() => {
              let returnData = null;
              try {
                if (data.return_data) {
                  returnData =
                    typeof data.return_data === "string"
                      ? JSON.parse(data.return_data)
                      : data.return_data;
                }
              } catch (error) {
                console.error(error);
                returnData = null;
              }

              const photos = returnData?.photos || [];
              const videos = returnData?.videos || [];
              const returnNotes = returnData?.returnNotes || "";
              const checklistItems =
                returnData?.checklist_items || returnData?.checkedItems || {};
              const barangQuantities = returnData?.barangQuantities || {};
              const barangNotes = returnData?.barangNotes || {};

              let barangData = returnData?.barangDataWithHistory || [];
              if (barangData.length === 0 && data.mobil?.barang) {
                try {
                  barangData =
                    typeof data.mobil.barang === "string"
                      ? JSON.parse(data.mobil.barang)
                      : data.mobil.barang;
                } catch {
                  barangData = [];
                }
              }

              const hasReturnData =
                returnData &&
                (photos.length > 0 ||
                  videos.length > 0 ||
                  (barangData && barangData.length > 0) ||
                  returnNotes ||
                  data.return_reason);
              const hasOldPhoto =
                data.return_photo && !returnData?.photos;

              if (!hasReturnData && !hasOldPhoto)
                return (
                  <p className="text-sm text-gray-500 italic text-center py-4">
                    Tidak ada data tambahan pengembalian
                  </p>
                );

              return (
                <div className="flex flex-col lg:flex-row gap-4 lg:gap-6">
                  {/* Left Column: Checklist & Notes */}
                  <div className="flex-1 space-y-4">
                    {/* Checklist Barang */}
                    {barangData && barangData.length > 0 && (
                      <div>
                        <div className="mb-3">
                          <h4 className="text-sm font-semibold text-gray-800 flex items-center">
                            <FaCheck className="mr-2 text-green-600" />
                            Checklist Barang
                          </h4>
                        </div>
                        <div className="space-y-2">
                          {barangData.map((item, index) => {
                            const itemName =
                              typeof item === "string"
                                ? item
                                : item?.nama || "Barang";
                            const originalJumlah =
                              typeof item === "object"
                                ? item?.jumlah
                                : null;
                            const isChecked =
                              checklistItems[index] === true ||
                              checklistItems[index] === "true" ||
                              checklistItems[index] === true;
                            const editedJumlah = barangQuantities[index];
                            const note = barangNotes[index];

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

                                    {!isChecked && (editedJumlah !== undefined || note) && (
                                      <div className="mt-1 ml-4 pl-2 border-l-2 border-orange-200 bg-orange-50 p-2 rounded text-xs">
                                        {editedJumlah !== undefined && editedJumlah !== null && editedJumlah !== '' && (
                                          <div className="mb-1">
                                            <span className="text-gray-600 font-medium">
                                              Jumlah Aktual:{" "}
                                            </span>
                                            <span className="text-red-700 font-semibold">
                                              {editedJumlah}
                                            </span>
                                          </div>
                                        )}
                                        {note && (
                                          <div>
                                            <span className="text-gray-600 font-medium">
                                              Catatan:{" "}
                                            </span>
                                            <span className="text-gray-700">
                                              {note}
                                            </span>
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

                    {/* Notes Section */}
                    {(data.return_reason || returnNotes) && (
                      <div>
                        <h4 className="text-sm font-semibold text-gray-800 mb-2">
                          Catatan Return
                        </h4>
                        <div className="bg-gray-50 border border-gray-200 rounded-lg p-3">
                          {data.return_reason && (
                            <p className="text-xs text-red-700 font-semibold mb-2">
                              Alasan: {data.return_reason}
                            </p>
                          )}
                          <p className="text-xs text-gray-700 leading-relaxed whitespace-pre-wrap">
                            {returnNotes || "Tidak ada catatan tambahan."}
                          </p>
                        </div>
                      </div>
                    )}
                  </div>

                  {/* Right Column: Photos & Videos */}
                  <div className="flex-1 space-y-4">
                    <div className="flex flex-col lg:flex-row gap-4">
                      {/* Photos Section */}
                      {(photos.length > 0 || hasOldPhoto) && (
                        <div className="flex-1">
                          <h4 className="text-sm font-semibold text-gray-800 mb-3 flex items-center">
                            <FaCamera className="mr-2 text-blue-600" />
                            Foto Bukti
                            <span className="ml-2 px-2 py-0.5 bg-blue-100 text-blue-700 rounded-full text-xs font-semibold">
                              {photos.length || 1}
                            </span>
                          </h4>
                          <div className="grid grid-cols-1 gap-4 sm:gap-6">
                            {photos.length > 0
                              ? photos.map((photoPath, idx) => {
                                  const fullPath = photoPath.startsWith(
                                    "http"
                                  )
                                    ? photoPath
                                    : `${API_BASE}/${photoPath}`;
                                  return (
                                    <div
                                      key={idx}
                                      className="relative group cursor-pointer overflow-hidden rounded-lg border-2 border-gray-200 hover:border-blue-500 transition-all shadow-sm hover:shadow-md aspect-[16/9]"
                                      onClick={() =>
                                        handlePhotoClick(fullPath)
                                      }
                                    >
                                      <img
                                        src={fullPath}
                                        alt={`Bukti ${idx + 1}`}
                                        className="w-full h-full object-contain bg-gray-100 transition-transform group-hover:scale-105"
                                      />
                                      <div className="absolute inset-0 bg-gradient-to-t from-black/60 via-transparent to-transparent opacity-0 group-hover:opacity-100 transition-opacity flex items-end justify-center pb-1">
                                        <span className="text-white text-xs font-medium">
                                          Klik
                                        </span>
                                      </div>
                                      <div className="absolute top-1 right-1 bg-black/50 text-white text-xs px-1.5 py-0.5 rounded-full">
                                        {idx + 1}
                                      </div>
                                    </div>
                                  );
                                })
                              : hasOldPhoto && (
                                  <div
                                    className="relative aspect-[16/9] rounded-lg overflow-hidden border-2 border-gray-200 bg-gray-100 cursor-pointer group"
                                    onClick={() =>
                                      handlePhotoClick(
                                        `${API_BASE}/uploads/${data.return_photo}`
                                      )
                                    }
                                  >
                                    <img
                                      src={`${API_BASE}/uploads/${data.return_photo}`}
                                      alt="Bukti Pengembalian"
                                      className="w-full h-full object-contain transition-transform group-hover:scale-105"
                                    />
                                    <div className="absolute inset-0 bg-gradient-to-t from-black/60 via-transparent to-transparent opacity-0 group-hover:opacity-100 transition-opacity flex items-end justify-center pb-1">
                                      <span className="text-white text-xs font-medium">
                                        Klik
                                      </span>
                                    </div>
                                  </div>
                                )}
                          </div>
                        </div>
                      )}

                      {/* Videos Section */}
                      {videos.length > 0 && (
                        <div className="flex-1">
                          <h4 className="text-sm font-semibold text-gray-800 mb-3 flex items-center">
                            <FaVideo className="mr-2 text-purple-600" />
                            Video Bukti
                            <span className="ml-2 px-2 py-0.5 bg-purple-100 text-purple-700 rounded-full text-xs font-semibold">
                              {videos.length}
                            </span>
                          </h4>
                          <div className="grid grid-cols-1 gap-4 sm:gap-6">
                            {videos.map((videoPath, idx) => {
                              const fullPath = videoPath.startsWith(
                                "http"
                              )
                                ? videoPath
                                : `${API_BASE}/${videoPath}`;
                              return (
                                <div
                                  key={idx}
                                  className="relative bg-gray-900 rounded-lg overflow-hidden border-2 border-gray-200 shadow-sm aspect-video group cursor-pointer"
                                  onClick={() => handleVideoClick(fullPath)}
                                  title="Klik untuk melihat"
                                >
                                  <video
                                    src={fullPath}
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
                                    Video {idx + 1}
                                  </div>
                                </div>
                              );
                            })}
                          </div>
                        </div>
                      )}
                    </div>
                  </div>
                </div>
              );
            })()}
          </div>
        </div>
      </div>

      {/* ConfirmModal untuk Approve */}
      <ConfirmModal
        isOpen={showApproveModal}
        onClose={() => setShowApproveModal(false)}
        onConfirm={handleApproveConfirm}
        title="Konfirmasi Pengembalian"
        message={`Apakah Anda yakin ingin menyetujui pengembalian mobil ${data?.mobil?.merk} - ${data?.mobil?.no_polisi}?`}
        type="success"
        action="confirm"
        confirmText="Setujui"
        cancelText="Batal"
        loading={actionLoading}
        showIcon={true}
      />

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
              alt="Bukti Pengembalian"
              className="w-full max-h-[80vh] object-contain rounded-xl shadow-2xl bg-white"
            />
            <div className="mt-3 px-4 py-2 bg-white/90 backdrop-blur-sm text-gray-800 text-xs sm:text-sm rounded-lg shadow text-center">
              Bukti Pengembalian Mobil - {data?.mobil?.merk || "Mobil"}{" "}
              {data?.mobil?.no_polisi || ""}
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
              Video Bukti Pengembalian - {data?.mobil?.merk || "Mobil"}{" "}
              {data?.mobil?.no_polisi || ""}
            </div>
          </div>
        </div>
      )}
    </Layout>
  );
};

export default DetailReturnPending;
