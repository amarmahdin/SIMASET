import React, { useState, useEffect, useMemo, useCallback } from "react";
import { useNavigate } from "react-router-dom";
import { useSelector } from "react-redux";
import {
  FaBell,
  FaSearch,
  FaChevronLeft,
  FaChevronRight,
  FaEye,
  FaEyeSlash,
  FaArrowLeft,
  FaCheck,
} from "react-icons/fa";
import Layout from "./Layout";
import { formatDateTimeIndonesiaFull } from "../utils/dateFormat";
import useSocket from "../hooks/useSocket";
import { getNotificationBgColor } from "../utils/notificationColors";
import { apiUrl } from "../utils/apiBase.js";

const RiwayatNotifikasi = () => {
  const navigate = useNavigate();
  const { role, user } = useSelector((state) => state.auth);
  const userRole = role || "Employee";
  const userId = user?.uuid;
  const { socket } = useSocket(userRole, userId);

  const handleBack = () => {
    // Navigate back to dashboard based on role
    if (role === "Driver") {
      navigate("/dashboardpengemudi");
    } else if (role === "Finance") {
      navigate("/dashboardfinance");
    } else if (role === "Cars Coordinator") {
      navigate("/dashboardkordinator");
    } else {
      navigate("/dashboardemployee");
    }
  };

  const [notifications, setNotifications] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [searchQuery, setSearchQuery] = useState("");
  const [typeFilter, setTypeFilter] = useState("Semua");
  const [readFilter, setReadFilter] = useState("Semua"); // Semua, Unread, Read
  const [currentPage, setCurrentPage] = useState(1);
  const [itemsPerPage, _setItemsPerPage] = useState(20);

  const fetchAllNotifications = useCallback(async () => {
    try {
      setLoading(true);
      setError(null);
      const response = await fetch(apiUrl("/notifications/all"), {
        credentials: "include",
      });

      if (response.status === 200) {
        const data = await response.json();
        const normalizedNotifications = (data.notifications || []).map(
          (notif) => {
            const normalized = {
              ...notif,
              createdAt: notif.createdAt || notif.created_at,
              is_read: notif.is_read !== undefined ? notif.is_read : false,
            };
            if (normalized.data && typeof normalized.data === "string") {
              try {
                normalized.data = JSON.parse(normalized.data);
              } catch {
                console.warn("Failed to parse notification data");
              }
            }
            return normalized;
          }
        );
        setNotifications(normalizedNotifications);
      } else {
        throw new Error("Gagal mengambil data notifikasi");
      }
    } catch (error) {
      console.error("Error fetching notifications:", error);
      setError(error.message);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchAllNotifications();
  }, [fetchAllNotifications]);

  // Listen for new notifications
  useEffect(() => {
    if (socket) {
      const handleNewNotification = (data) => {
        setNotifications((prev) => {
          const exists = prev.find((n) => n.uuid === data.uuid);
          if (exists) return prev;
          const parsed = { ...data };
          if (parsed.data && typeof parsed.data === "string") {
            try {
              parsed.data = JSON.parse(parsed.data);
            } catch (e) {
              console.warn("Failed to parse notification data:", e);
            }
          }
          return [parsed, ...prev];
        });
      };

      const handleNotificationUpdated = (data) => {
        setNotifications((prev) =>
          prev.map((n) =>
            n.uuid === data.uuid
              ? {
                  ...n,
                  is_read: data.is_read !== undefined ? data.is_read : true,
                }
              : n
          )
        );
      };

      socket.on("new-notification", handleNewNotification);
      socket.on("notification-updated", handleNotificationUpdated);

      return () => {
        socket.off("new-notification", handleNewNotification);
        socket.off("notification-updated", handleNotificationUpdated);
      };
    }
  }, [socket]);

  const filteredNotifications = useMemo(() => {
    let filtered = [...notifications];

    // Search filter
    if (searchQuery) {
      const query = searchQuery.toLowerCase();
      filtered = filtered.filter(
        (n) =>
          n.title?.toLowerCase().includes(query) ||
          n.content?.toLowerCase().includes(query) ||
          n.type?.toLowerCase().includes(query)
      );
    }

    // Type filter
    if (typeFilter !== "Semua") {
      filtered = filtered.filter((n) => n.type === typeFilter);
    }

    // Read filter
    if (readFilter === "Unread") {
      filtered = filtered.filter((n) => !n.is_read);
    } else if (readFilter === "Read") {
      filtered = filtered.filter((n) => n.is_read);
    }

    // Sort by createdAt DESC (newest first)
    filtered.sort((a, b) => {
      const dateA = new Date(a.createdAt || a.created_at || 0);
      const dateB = new Date(b.createdAt || b.created_at || 0);
      return dateB - dateA;
    });

    return filtered;
  }, [notifications, searchQuery, typeFilter, readFilter]);

  const totalPages = Math.ceil(filteredNotifications.length / itemsPerPage);
  const paginatedNotifications = useMemo(() => {
    const startIndex = (currentPage - 1) * itemsPerPage;
    return filteredNotifications.slice(startIndex, startIndex + itemsPerPage);
  }, [filteredNotifications, currentPage, itemsPerPage]);

  const uniqueTypes = useMemo(() => {
    const types = new Set(notifications.map((n) => n.type));
    return Array.from(types).sort();
  }, [notifications]);

  const markAsRead = async (notificationId) => {
    try {
      const response = await fetch(
        apiUrl(`/notifications/${notificationId}/dismiss`),
        {
          method: "PATCH",
          credentials: "include",
        }
      );
      if (response.status === 200) {
        setNotifications((prev) =>
          prev.map((n) =>
            n.uuid === notificationId ? { ...n, is_read: true } : n
          )
        );
      }
    } catch (error) {
      console.error("Error marking notification as read:", error);
    }
  };

  const getNotificationCategory = (type) => {
    switch (type) {
      case "new_request":
      case "request_approved":
      case "request_rejected":
      case "driver_assigned":
        return "Peminjaman";
      case "reimburse_submitted":
      case "reimburse_approved":
      case "reimburse_approved_with_proof":
      case "reimburse_rejected":
        return "Reimburse";
      case "advance_submitted":
      case "advance_approved":
      case "advance_rejected":
        return "Advance";
      case "wallet_topup":
        return "Wallet";
      case "inspection_pending":
      case "inspection_rejected":
        return "Inspeksi";
      case "return_request":
      case "return_approved":
        return "Pengembalian";
      case "maintenance_alert":
        return "Maintenance";
      case "policy_update":
        return "Kebijakan";
      case "urgent_alert":
        return "Alert";
      case "payment_received":
        return "Pembayaran";
      default:
        return type || "Lainnya";
    }
  };

  const handleNotificationClick = async (notification) => {
    // Parse notification data if needed
    let parsedNotification = { ...notification };
    if (
      parsedNotification.data &&
      typeof parsedNotification.data === "string"
    ) {
      try {
        parsedNotification.data = JSON.parse(parsedNotification.data);
      } catch (e) {
        console.warn("Error parsing notification data:", e);
      }
    }

    // Handle double-encoded JSON
    let data = parsedNotification.data;
    if (typeof data === "string") {
      try {
        data = JSON.parse(data);
      } catch {
        // If parsing fails, use original data
      }
    }

    // Mark as read if clicking on reimburse_approved notifications (for Employee/Driver)
    if (
      (notification.type === "reimburse_approved" ||
        notification.type === "reimburse_approved_with_proof") &&
      (role === "Employee" || role === "Driver") &&
      !notification.is_read
    ) {
      await markAsRead(notification.uuid);
    }

    // Navigate based on notification type (similar to Navbar logic)
    switch (notification.type) {
      case "new_request":
        if (data?.pengajuan_id) {
          navigate(`/permintaan/edit/${data.pengajuan_id}`);
        }
        break;
      case "reimburse_submitted":
      case "reimburse_approved":
      case "reimburse_approved_with_proof":
      case "reimburse_rejected": {
        const reimburseId =
          data?.reimburse_id ||
          data?.reimburse_uuid ||
          parsedNotification.related_id;
        if (reimburseId) {
          navigate(`/reimburse/detail/${reimburseId}`);
        }
        break;
      }
      case "advance_submitted":
      case "advance_approved":
      case "advance_rejected": {
        const advanceId =
          data?.advance_id ||
          data?.advance_uuid ||
          parsedNotification.related_id;
        if (advanceId) {
          navigate(`/advance/detail/${advanceId}`);
        }
        break;
      }
      case "wallet_topup": {
        const topupId =
          data?.transaction_id ||
          data?.id ||
          data?.topup_id ||
          parsedNotification.related_id;
        if (topupId) {
          navigate(`/wallet/topup/detail/${topupId}`);
        }
        break;
      }
      case "return_request": {
        const returnId =
          data?.related_id || data?.pengajuan_id || data?.pengajuan_uuid;
        if (returnId) {
          if (
            role === "Cars Coordinator" ||
            role === "Superadmin" ||
            role === "Administrator"
          ) {
            navigate(`/return-pending/detail/${returnId}`);
          } else {
            navigate(`/return-pending/detail/${returnId}`);
          }
        }
        break;
      }
      case "return_approved": {
        const returnApprovedId = data?.pengajuan_uuid || data?.pengajuan_id;
        if (returnApprovedId) {
          if (role === "Driver") {
            navigate(`/return-pending/detail/${returnApprovedId}`);
          } else {
            navigate(`/pengajuan/detail/${returnApprovedId}`);
          }
        }
        break;
      }
      case "inspection_pending":
      case "inspection_rejected": {
        const inspectionId =
          data?.trip_id || data?.related_id || data?.pengajuan_id;
        if (inspectionId) {
          navigate(`/inspection/detail/${inspectionId}`);
        }
        break;
      }
      case "request_approved":
      case "request_rejected":
      case "driver_assigned": {
        const requestId = data?.pengajuan_id || data?.pengajuan_uuid;
        if (requestId) {
          if (role === "Driver") {
            navigate(`/inspection/detail/${requestId}`);
          } else if (role === "Cars Coordinator") {
            navigate(`/inspection/detail/${requestId}`);
          } else if (role === "Employee") {
            // Employee should use /pengajuan/detail (not /permintaan/detail)
            navigate(`/pengajuan/detail/${requestId}`);
          } else {
            // For admin/HRD roles, use /permintaan/detail
            navigate(`/permintaan/detail/${requestId}`);
          }
        }
        break;
      }
      case "maintenance_alert":
        if (data?.mobil_id) {
          navigate(`/mobils/maintenance/${data.mobil_id}`);
        }
        break;
      case "policy_update":
        if (data?.policy_id) {
          navigate(`/policies/detail/${data.policy_id}`);
        }
        break;
      case "urgent_alert":
        if (data?.alert_id) {
          navigate(`/alerts/detail/${data.alert_id}`);
        }
        break;
      case "payment_received":
        if (data?.payment_id) {
          navigate(`/payments/detail/${data.payment_id}`);
        }
        break;
      default:
        console.log(
          "No navigation handler for notification type:",
          notification.type
        );
    }
  };

  return (
    <Layout>
      <div className="bg-white rounded-[8px] min-h-screen">
        <div className="flex justify-between items-center p-4 border-b border-[#E5E7E9]">
          <div>
            <div className="flex">
              <div className="w-[6px] h-[28px] bg-[#1F5AAD]"></div>
              <h1 className="font-bold text-xl text-[#333333] ml-2">
                Riwayat Notifikasi
              </h1>
            </div>
            <h1 className="text-[#9C9C9C] mt-1 ml-4">
              Semua Notifikasi Sistem
            </h1>
          </div>
          <div className="flex space-x-3">
            <button
              onClick={handleBack}
              className="flex items-center bg-[#2671D9] hover:bg-[#1F5AAD] text-white font-bold py-2 px-4 text-xs rounded focus:outline-none focus:shadow-outline cursor-pointer"
            >
              <FaArrowLeft className="mr-2" />
              Kembali
            </button>
          </div>
        </div>

        <div className="p-2 sm:p-4 mt-2">
          {/* Filters */}
          <div className="mb-4 flex flex-col sm:flex-row sm:items-center space-y-4 sm:space-y-0 sm:space-x-4">
            <div className="relative">
              <FaSearch className="absolute left-3 top-1/2 transform -translate-y-1/2 text-gray-400" />
              <input
                type="text"
                placeholder="Cari notifikasi..."
                value={searchQuery}
                onChange={(e) => {
                  setSearchQuery(e.target.value);
                  setCurrentPage(1);
                }}
                className="w-full sm:w-[200px] max-w-md pl-10 pr-4 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-[#2671D9] focus:border-transparent"
              />
            </div>
            <div className="relative">
              <select
                value={typeFilter}
                onChange={(e) => {
                  setTypeFilter(e.target.value);
                  setCurrentPage(1);
                }}
                className="text-sm px-3 py-[9px] border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-[#2671D9] focus:border-transparent bg-white w-full sm:w-auto"
              >
                <option value="Semua">Semua Tipe</option>
                {uniqueTypes.map((type) => (
                  <option key={type} value={type}>
                    {getNotificationCategory(type)}
                  </option>
                ))}
              </select>
            </div>
            <div className="relative">
              <select
                value={readFilter}
                onChange={(e) => {
                  setReadFilter(e.target.value);
                  setCurrentPage(1);
                }}
                className="text-sm px-3 py-[9px] border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-[#2671D9] focus:border-transparent bg-white w-full sm:w-auto"
              >
                <option value="Semua">Semua Status</option>
                <option value="Unread">Belum Dibaca</option>
                <option value="Read">Sudah Dibaca</option>
              </select>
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
            <div className="w-full max-w-[1200px]">
              <div className="overflow-x-auto rounded-lg">
                <table className="w-full bg-white border border-gray-200">
                  <thead>
                    <tr className="bg-gray-100">
                      <th className="py-2 sm:py-3 px-2 sm:px-4 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                        NO
                      </th>
                      <th className="py-2 sm:py-3 px-2 sm:px-4 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                        JUDUL
                      </th>
                      <th className="py-2 sm:py-3 px-2 sm:px-4 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                        NOTIFIKASI
                      </th>
                      <th className="py-2 sm:py-3 px-2 sm:px-4 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                        JENIS NOTIFIKASI
                      </th>
                      <th className="py-2 sm:py-3 px-2 sm:px-4 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                        WAKTU
                      </th>
                      <th className="py-2 sm:py-3 px-2 sm:px-4 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                        AKSI
                      </th>
                    </tr>
                  </thead>
                  <tbody className="bg-white divide-y divide-gray-200">
                    {paginatedNotifications.length === 0 ? (
                      <tr>
                        <td
                          colSpan="6"
                          className="py-8 text-center text-gray-500"
                        >
                          <FaBell className="w-12 h-12 mx-auto mb-4 text-gray-300" />
                          <p>Tidak ada notifikasi</p>
                        </td>
                      </tr>
                    ) : (
                      paginatedNotifications.map((notification, index) => (
                        <tr
                          key={notification.uuid}
                          className={`hover:bg-gray-50 ${getNotificationBgColor(
                            notification.type,
                            notification.is_read
                          )} border-l-4`}
                        >
                          <td className="py-3 sm:py-4 px-2 sm:px-4 whitespace-nowrap text-xs sm:text-sm text-gray-900">
                            {(currentPage - 1) * itemsPerPage + index + 1}
                          </td>
                          <td className="py-3 sm:py-4 px-2 sm:px-4 text-xs sm:text-sm text-gray-900">
                            <div className="flex items-center gap-2">
                              <span className="font-semibold">
                                {notification.title}
                              </span>
                              {!notification.is_read && (
                                <span className="px-2 py-0.5 text-xs bg-blue-500 text-white rounded-full">
                                  Baru
                                </span>
                              )}
                            </div>
                          </td>
                          <td className="py-3 sm:py-4 px-2 sm:px-4 text-xs sm:text-sm text-gray-900">
                            <p className="text-gray-600 text-xs sm:text-sm">
                              {notification.content}
                            </p>
                          </td>
                          <td className="py-3 sm:py-4 px-2 sm:px-4 whitespace-nowrap text-xs sm:text-sm text-gray-900">
                            <span className="px-2 py-1 rounded text-xs font-medium bg-gray-100 text-gray-800">
                              {getNotificationCategory(notification.type)}
                            </span>
                          </td>
                          <td className="py-3 sm:py-4 px-2 sm:px-4 whitespace-nowrap text-xs sm:text-sm text-gray-500">
                            {formatDateTimeIndonesiaFull(
                              notification.createdAt || notification.created_at
                            )}
                          </td>
                          <td className="py-3 sm:py-4 px-2 sm:px-4 whitespace-nowrap text-sm font-medium">
                            <div className="flex items-center gap-2">
                              <button
                                onClick={() =>
                                  handleNotificationClick(notification)
                                }
                                className="text-blue-600 hover:text-blue-900 p-1 cursor-pointer"
                                title="Lihat Detail"
                              >
                                <FaEye className="w-4 h-4" />
                              </button>
                              {!notification.is_read && (
                                <button
                                  onClick={() => markAsRead(notification.uuid)}
                                  className="text-green-600 hover:text-green-900 p-1 cursor-pointer"
                                  title="Tandai sebagai sudah dibaca"
                                >
                                  <FaCheck className="w-4 h-4" />
                                </button>
                              )}
                            </div>
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>

              {filteredNotifications.length > 0 && (
                <div className="flex items-center justify-between gap-3 mt-4 px-4 py-3 bg-white border-t border-gray-200">
                  <div className="text-sm text-gray-700">
                    Menampilkan {(currentPage - 1) * itemsPerPage + 1} -{" "}
                    {Math.min(
                      currentPage * itemsPerPage,
                      filteredNotifications.length
                    )}{" "}
                    dari{" "}
                    <span className="font-bold">
                      {filteredNotifications.length}
                    </span>{" "}
                    Data
                  </div>
                  <div className="max-w-full overflow-x-auto flex-shrink-0">
                    <nav className="relative z-0 inline-flex rounded-md space-x-1 text-[14px]">
                      <button
                        onClick={() =>
                          setCurrentPage((p) => Math.max(1, p - 1))
                        }
                        disabled={currentPage === 1}
                        className="relative inline-flex items-center px-3 py-2 text-sm font-medium text-gray-500 hover:bg-gray-50 disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer"
                      >
                        <span className="sr-only">Previous</span>
                        <FaChevronLeft className="h-4 w-4" />
                      </button>
                      {totalPages <= 5 ? (
                        Array.from({ length: totalPages }, (_, i) => (
                          <button
                            key={i + 1}
                            onClick={() => setCurrentPage(i + 1)}
                            className={`hidden sm:inline-flex items-center px-2 py-1 text-sm font-medium cursor-pointer ${
                              currentPage === i + 1
                                ? "z-10 rounded-md bg-[#2671D9] text-white"
                                : "text-gray-500 hover:bg-gray-50"
                            }`}
                          >
                            {i + 1}
                          </button>
                        ))
                      ) : (
                        <>
                          {currentPage <= 3 ? (
                            <>
                              {Array.from({ length: 5 }, (_, i) => (
                                <button
                                  key={i + 1}
                                  onClick={() => setCurrentPage(i + 1)}
                                  className={`hidden sm:inline-flex items-center px-2 py-1 text-sm font-medium cursor-pointer ${
                                    currentPage === i + 1
                                      ? "z-10 bg-[#2671D9] text-white"
                                      : "text-gray-500 hover:bg-gray-50"
                                  }`}
                                >
                                  {i + 1}
                                </button>
                              ))}
                              <span className="hidden sm:inline-flex items-center px-3 py-2 text-sm font-medium text-gray-500">
                                ...
                              </span>
                              <button
                                onClick={() => setCurrentPage(totalPages)}
                                className="hidden sm:inline-flex items-center px-3 py-2 text-sm font-medium text-gray-500 hover:bg-gray-50 rounded-r-md cursor-pointer"
                              >
                                {totalPages}
                              </button>
                            </>
                          ) : currentPage >= totalPages - 2 ? (
                            <>
                              <button
                                onClick={() => setCurrentPage(1)}
                                className="hidden sm:inline-flex items-center px-3 py-2 text-sm font-medium text-gray-500 hover:bg-gray-50 rounded-l-md cursor-pointer"
                              >
                                1
                              </button>
                              <span className="hidden sm:inline-flex items-center px-3 py-2 text-sm font-medium text-gray-500">
                                ...
                              </span>
                              {Array.from({ length: 5 }, (_, i) => {
                                const page = totalPages - 4 + i;
                                return (
                                  <button
                                    key={page}
                                    onClick={() => setCurrentPage(page)}
                                    className={`hidden sm:inline-flex items-center px-2 py-1 text-sm font-medium cursor-pointer ${
                                      currentPage === page
                                        ? "z-10 bg-[#2671D9] text-white"
                                        : "text-gray-500 hover:bg-gray-50"
                                    }`}
                                  >
                                    {page}
                                  </button>
                                );
                              })}
                            </>
                          ) : (
                            <>
                              <button
                                onClick={() => setCurrentPage(1)}
                                className="hidden sm:inline-flex items-center px-3 py-2 text-sm font-medium text-gray-500 hover:bg-gray-50 rounded-l-md cursor-pointer"
                              >
                                1
                              </button>
                              <span className="hidden sm:inline-flex items-center px-3 py-2 text-sm font-medium text-gray-500">
                                ...
                              </span>
                              {Array.from({ length: 3 }, (_, i) => {
                                const page = currentPage - 1 + i;
                                return (
                                  <button
                                    key={page}
                                    onClick={() => setCurrentPage(page)}
                                    className={`hidden sm:inline-flex items-center px-2 py-1 text-sm font-medium cursor-pointer ${
                                      currentPage === page
                                        ? "z-10 bg-[#2671D9] text-white"
                                        : "text-gray-500 hover:bg-gray-50"
                                    }`}
                                  >
                                    {page}
                                  </button>
                                );
                              })}
                              <span className="hidden sm:inline-flex items-center px-3 py-2 text-sm font-medium text-gray-500">
                                ...
                              </span>
                              <button
                                onClick={() => setCurrentPage(totalPages)}
                                className="hidden sm:inline-flex items-center px-3 py-2 text-sm font-medium text-gray-500 hover:bg-gray-50 rounded-r-md cursor-pointer"
                              >
                                {totalPages}
                              </button>
                            </>
                          )}
                        </>
                      )}
                      <button
                        onClick={() =>
                          setCurrentPage((p) => Math.min(totalPages, p + 1))
                        }
                        disabled={currentPage === totalPages}
                        className="relative inline-flex items-center px-3 py-2 text-sm font-medium rounded-r-md text-gray-500 hover:bg-gray-50 disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer"
                      >
                        <span className="sr-only">Next</span>
                        <FaChevronRight className="h-4 w-4" />
                      </button>
                    </nav>
                  </div>
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </Layout>
  );
};

export default RiwayatNotifikasi;
