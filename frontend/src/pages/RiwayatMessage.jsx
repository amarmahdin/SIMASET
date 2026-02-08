import React, { useState, useEffect, useMemo, useCallback } from "react";
import { useNavigate } from "react-router-dom";
import { useSelector } from "react-redux";
import {
  FaEnvelope,
  FaSearch,
  FaChevronLeft,
  FaChevronRight,
  FaEye,
  FaEyeSlash,
  FaKey,
  FaExclamationCircle,
  FaInfoCircle,
  FaCreditCard,
  FaArrowLeft,
  FaCheck,
} from "react-icons/fa";
import Layout from "./Layout";
import { formatDateTimeIndonesiaFull } from "../utils/dateFormat";
import useSocket from "../hooks/useSocket";
import { getMessageBgColor } from "../utils/notificationColors";
import { apiUrl } from "../utils/apiBase.js";

const RiwayatMessage = () => {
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

  const [messages, setMessages] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [searchQuery, setSearchQuery] = useState("");
  const [typeFilter, setTypeFilter] = useState("Semua");
  const [readFilter, setReadFilter] = useState("Semua");
  const [currentPage, setCurrentPage] = useState(1);
  const [itemsPerPage, _setItemsPerPage] = useState(20);
  const [permintaanStatuses, setPermintaanStatuses] = useState({}); // Store status for each pengajuan_id
  const [inspectionStatuses, setInspectionStatuses] = useState({}); // Store inspection status for each trip_id
  const [reimburseStatuses, setReimburseStatuses] = useState({}); // Store status for each reimburse_id
  const [advanceStatuses, setAdvanceStatuses] = useState({}); // Store status for each advance_id
  const [otpPengajuanData, setOtpPengajuanData] = useState({}); // Store pengajuan data (status, otp_expired_at) for each pengajuan_id in OTP messages

  // Fetch permintaan status for reject_feedback messages
  const fetchPermintaanStatus = useCallback(
    async (pengajuanId) => {
      if (!pengajuanId || permintaanStatuses[pengajuanId]) return;

      try {
        // Employee should use /pengajuan/ endpoint, other roles use /permintaan/
        const endpoint = role === "Employee" 
          ? apiUrl(`/pengajuan/${pengajuanId}`)
          : apiUrl(`/permintaan/${pengajuanId}`);
        const response = await fetch(endpoint, {
          credentials: "include",
        });
        if (response.ok) {
          const data = await response.json();
          setPermintaanStatuses((prev) => ({
            ...prev,
            [pengajuanId]: data.status?.toLowerCase() || "unknown",
          }));
        } else if (response.status === 404) {
          // Pengajuan tidak ditemukan - set status as "not_found" to prevent repeated fetches
          setPermintaanStatuses((prev) => ({
            ...prev,
            [pengajuanId]: "not_found",
          }));
        }
      } catch (error) {
        // Only log if not a network error for 404
        if (!error.message?.includes('404')) {
          console.error("Error fetching permintaan status:", error);
        }
      }
    },
    [permintaanStatuses, role]
  );

  // Fetch inspection status for inspection_rejected messages
  const fetchInspectionStatus = useCallback(
    async (tripId) => {
      if (!tripId || inspectionStatuses[tripId]) return;

      try {
        const response = await fetch(
          apiUrl(`/driver/inspection/${tripId}`),
          {
            credentials: "include",
          }
        );
        if (response.ok) {
          const data = await response.json();
          const inspectionData =
            data?.data?.inspectionData || data?.inspectionData;
          let inspectionStatus = "unknown";

          if (inspectionData) {
            // Parse if it's a string
            let parsedData = inspectionData;
            if (typeof inspectionData === "string") {
              try {
                parsedData = JSON.parse(inspectionData);
              } catch (e) {
                console.warn("Error parsing inspection data:", e);
              }
            }
            inspectionStatus =
              parsedData?.inspection_status?.toLowerCase() || "unknown";
          }

          setInspectionStatuses((prev) => ({
            ...prev,
            [tripId]: inspectionStatus,
          }));
        }
      } catch (error) {
        console.error("Error fetching inspection status:", error);
      }
    },
    [inspectionStatuses]
  );

  // Fetch reimburse status for reject_feedback messages
  const fetchReimburseStatus = useCallback(
    async (reimburseId) => {
      if (!reimburseId || reimburseStatuses[reimburseId]) return;

      try {
        const response = await fetch(
          apiUrl(`/finance/reimburse/${reimburseId}`),
          {
            credentials: "include",
          }
        );
        if (response.ok) {
          const data = await response.json();
          const reimburseData = data?.data || data;
          const status = reimburseData?.status?.toLowerCase() || "unknown";

          setReimburseStatuses((prev) => ({
            ...prev,
            [reimburseId]: status,
          }));
        }
      } catch (error) {
        console.error("Error fetching reimburse status:", error);
      }
    },
    [reimburseStatuses]
  );

  // Fetch advance status for reject_feedback messages
  const fetchAdvanceStatus = useCallback(
    async (advanceId) => {
      if (!advanceId || advanceStatuses[advanceId]) return;

      try {
        const response = await fetch(
          apiUrl(`/finance/advance/${advanceId}`),
          {
            credentials: "include",
          }
        );
        if (response.ok) {
          const data = await response.json();
          const advanceData = data?.data || data;
          const status = advanceData?.status?.toLowerCase() || "unknown";

          setAdvanceStatuses((prev) => ({
            ...prev,
            [advanceId]: status,
          }));
        }
      } catch (error) {
        console.error("Error fetching advance status:", error);
      }
    },
    [advanceStatuses]
  );

  // Fetch pengajuan data for OTP messages (to check status and otp_expired_at)
  const fetchOtpPengajuanData = useCallback(
    async (pengajuanId) => {
      if (!pengajuanId || otpPengajuanData[pengajuanId]) return;

      try {
        // Employee should use /pengajuan/ endpoint, other roles use /permintaan/
        const endpoint = role === "Employee" 
          ? apiUrl(`/pengajuan/${pengajuanId}`)
          : apiUrl(`/permintaan/${pengajuanId}`);
        const response = await fetch(endpoint, {
          credentials: "include",
        });
        if (response.ok) {
          const data = await response.json();
          setOtpPengajuanData((prev) => ({
            ...prev,
            [pengajuanId]: {
              status: data.status?.toLowerCase() || "unknown",
              otp_expired_at: data.otp_expired_at,
            },
          }));
        } else if (response.status === 404) {
          // Pengajuan tidak ditemukan - set as "not_found" to prevent repeated fetches
          setOtpPengajuanData((prev) => ({
            ...prev,
            [pengajuanId]: {
              status: "not_found",
              otp_expired_at: null,
            },
          }));
        }
      } catch (error) {
        // Only log if not a network error for 404
        if (!error.message?.includes('404')) {
          console.error("Error fetching OTP pengajuan data:", error);
        }
      }
    },
    [otpPengajuanData, role]
  );

  const fetchAllMessages = useCallback(async () => {
    try {
      setLoading(true);
      setError(null);
      const response = await fetch(apiUrl("/messages/all"), {
        credentials: "include",
      });

      if (response.status === 200) {
        const data = await response.json();
        const msgs = data.messages || [];
        // Filter messages based on role
        const filtered = msgs.filter((m) => {
          // OTP messages hanya untuk Employee
          if (m.type === "otp") {
            return role === "Employee";
          }
          // reject_feedback messages hanya untuk Employee/Driver (bukan untuk HRD/Admin)
          if (m.type === "reject_feedback") {
            return role === "Employee" || role === "Driver";
          }
          // Semua message type lainnya ditampilkan untuk semua role
          return true;
        });
        const parsedMessages = filtered.map((msg) => {
          const parsedMsg = { ...msg };
          if (parsedMsg.data && typeof parsedMsg.data === "string") {
            try {
              parsedMsg.data = JSON.parse(parsedMsg.data);
            } catch (e) {
              console.warn("Error parsing message data:", e);
            }
          }
          return parsedMsg;
        });
        setMessages(parsedMessages);

        // Fetch status for reject_feedback messages
        parsedMessages.forEach((msg) => {
          if (msg.type === "reject_feedback") {
            // Fetch pengajuan status (Employee only)
            if (role === "Employee" && msg.data?.pengajuan_id) {
              fetchPermintaanStatus(msg.data.pengajuan_id);
            }
            // Fetch reimburse status (Employee/Driver)
            if (msg.data?.reimburse_id) {
              fetchReimburseStatus(msg.data.reimburse_id);
            }
            // Fetch advance status (Employee and Driver)
            if (
              (role === "Employee" || role === "Driver") &&
              msg.data?.advance_id
            ) {
              fetchAdvanceStatus(msg.data.advance_id);
            }
          }
        });

        // Fetch status for inspection_rejected messages with trip_id (Driver only)
        if (role === "Driver") {
          parsedMessages.forEach((msg) => {
            if (msg.type === "inspection_rejected") {
              const tripId = msg.data?.related_id || msg.data?.trip_id;
              if (tripId) {
                fetchInspectionStatus(tripId);
              }
            }
          });
        }

        // Fetch pengajuan data for OTP messages (Employee only)
        if (role === "Employee") {
          parsedMessages.forEach((msg) => {
            if (msg.type === "otp" && msg.data?.pengajuan_id) {
              fetchOtpPengajuanData(msg.data.pengajuan_id);
            }
          });
        }
      } else {
        throw new Error("Gagal mengambil data message");
      }
    } catch (error) {
      console.error("Error fetching messages:", error);
      setError(error.message);
    } finally {
      setLoading(false);
    }
  }, [
    role,
    fetchPermintaanStatus,
    fetchInspectionStatus,
    fetchReimburseStatus,
    fetchAdvanceStatus,
    fetchOtpPengajuanData,
  ]);

  useEffect(() => {
    fetchAllMessages();
  }, [fetchAllMessages]);

  // Listen for new messages
  useEffect(() => {
    if (socket) {
      const handleNewMessage = (data) => {
        setMessages((prev) => {
          const exists = prev.find((m) => m.uuid === data.uuid);
          if (exists) return prev;
          const parsed = { ...data };
          if (parsed.data && typeof parsed.data === "string") {
            try {
              parsed.data = JSON.parse(parsed.data);
            } catch (e) {
              console.warn("Failed to parse message data:", e);
            }
          }
          return [parsed, ...prev];
        });
      };

      const handleMessageUpdated = (data) => {
        setMessages((prev) =>
          prev.map((m) =>
            m.uuid === data.uuid
              ? {
                  ...m,
                  is_read: data.is_read !== undefined ? data.is_read : true,
                }
              : m
          )
        );
      };

      socket.on("new-message", handleNewMessage);
      socket.on("message-updated", handleMessageUpdated);

      return () => {
        socket.off("new-message", handleNewMessage);
        socket.off("message-updated", handleMessageUpdated);
      };
    }
  }, [socket]);

  const filteredMessages = useMemo(() => {
    let filtered = [...messages];

    // Search filter
    if (searchQuery) {
      const query = searchQuery.toLowerCase();
      filtered = filtered.filter(
        (m) =>
          m.title?.toLowerCase().includes(query) ||
          m.content?.toLowerCase().includes(query) ||
          m.type?.toLowerCase().includes(query)
      );
    }

    // Type filter
    if (typeFilter !== "Semua") {
      filtered = filtered.filter((m) => m.type === typeFilter);
    }

    // Read filter
    if (readFilter === "Unread") {
      filtered = filtered.filter((m) => !m.is_read);
    } else if (readFilter === "Read") {
      filtered = filtered.filter((m) => m.is_read);
    }

    // Sort by createdAt DESC (newest first)
    filtered.sort((a, b) => {
      // First sort by is_read: unread (false) comes before read (true)
      const isReadA = a.is_read === true ? 1 : 0;
      const isReadB = b.is_read === true ? 1 : 0;
      if (isReadA !== isReadB) {
        return isReadA - isReadB; // false (0) comes before true (1)
      }
      // If same read status, sort by date DESC (newest first)
      const dateA = new Date(a.createdAt || a.created_at || 0);
      const dateB = new Date(b.createdAt || b.created_at || 0);
      return dateB - dateA;
    });

    return filtered;
  }, [messages, searchQuery, typeFilter, readFilter]);

  const totalPages = Math.ceil(filteredMessages.length / itemsPerPage);
  const paginatedMessages = useMemo(() => {
    const startIndex = (currentPage - 1) * itemsPerPage;
    return filteredMessages.slice(startIndex, startIndex + itemsPerPage);
  }, [filteredMessages, currentPage, itemsPerPage]);

  const uniqueTypes = useMemo(() => {
    const types = new Set(messages.map((m) => m.type));
    return Array.from(types).sort();
  }, [messages]);

  const markAsRead = async (messageId) => {
    try {
      const response = await fetch(apiUrl(`/messages/${messageId}/dismiss`), {
        method: "PATCH",
        credentials: "include",
      });
      if (response.status === 200) {
        setMessages((prev) =>
          prev.map((m) => (m.uuid === messageId ? { ...m, is_read: true } : m))
        );
      }
    } catch (error) {
      console.error("Error marking message as read:", error);
    }
  };

  const getMessageCategory = (type) => {
    switch (type) {
      case "otp":
        return "OTP";
      case "reject_feedback":
        return "Feedback";
      case "inspection_rejected":
        return "Pemeriksaan Ditolak";
      case "inter_department":
        return "Inter Department";
      case "broadcast":
        return "Broadcast";
      case "payment_reminder":
        return "Pembayaran";
      default:
        return type || "Lainnya";
    }
  };

  const handleMessageClick = async (message) => {
    // Navigate based on message type
    switch (message.type) {
      case "otp":
        try {
          const data = message.data;
          if (data?.pengajuan_id) {
            navigate(`/permintaan/edit/${data.pengajuan_id}`);
          }
        } catch (e) {
          console.warn("Error navigating to OTP:", e);
        }
        break;
      case "reject_feedback":
        try {
          const data = message.data;
          if (data?.reimburse_id) {
            navigate(`/reimburse/detail/${data.reimburse_id}`);
          } else if (data?.advance_id) {
            navigate(`/advance/detail/${data.advance_id}`);
          } else if (data?.pengajuan_id) {
            // For Employee role, check if permintaan is already approved/borrowed
            if (role === "Employee") {
              // Fetch status first to check if navigation should be disabled
              // Employee should use /pengajuan/ endpoint
              fetch(apiUrl(`/pengajuan/${data.pengajuan_id}`), {
                credentials: "include",
              })
                .then((res) => {
                  // If 404, pengajuan doesn't exist - skip navigation
                  if (res.status === 404) {
                    console.warn("Pengajuan tidak ditemukan, skip navigation");
                    return null;
                  }
                  if (!res.ok) {
                    throw new Error(`HTTP ${res.status}`);
                  }
                  return res.json();
                })
                .then((permintaanData) => {
                  // If null, pengajuan doesn't exist - skip navigation
                  if (!permintaanData) return;
                  
                  const status = permintaanData.status?.toLowerCase();
                  // Only navigate if status is not approved or borrowed
                  if (status !== "approved" && status !== "borrowed") {
                    navigate(`/pengajuan/edit/${data.pengajuan_id}`);
                  }
                  // If approved/borrowed, do nothing (no navigation)
                })
                .catch((err) => {
                  // Only log if not 404 (404 already handled above)
                  if (!err.message?.includes('404')) {
                    console.warn("Error checking permintaan status:", err);
                  }
                  // On error, allow navigation (fallback behavior)
                  navigate(`/pengajuan/edit/${data.pengajuan_id}`);
                });
            } else {
              // For other roles (Driver, Admin), navigate normally
              if (role === "Driver") {
                navigate(`/permintaan/edit/${data.pengajuan_id}`);
              } else {
                navigate(`/pengajuan/edit/${data.pengajuan_id}`);
              }
            }
          }
        } catch (e) {
          console.warn("Error navigating to reject_feedback:", e);
        }
        break;
      case "inspection_rejected":
        try {
          const data = message.data;
          // For Driver, check if inspection is already approved
          if (role === "Driver" && (data?.related_id || data?.trip_id)) {
            const tripId = data.related_id || data.trip_id;
            const inspectionStatus = inspectionStatuses[tripId];
            const isApproved = inspectionStatus === "approved";

            // If already approved, don't navigate
            if (isApproved) {
              return;
            }

            const rejectionReason =
              data?.rejection_reason || data?.feedback || null;

            // Mark message as read
            if (message.uuid && !message.is_read) {
              await markAsRead(message.uuid);
            }

            // Prepare detail payload for InspectionModal
            const detailPayload = {
              type: "inspection_rejected",
              tripId: tripId,
              relatedId: tripId,
              rejectionReason: rejectionReason,
              messageUuid: message.uuid,
              data: data,
            };

            // Store in sessionStorage for persistence
            try {
              sessionStorage.setItem(
                "driverInspectionPopup",
                JSON.stringify(detailPayload)
              );
            } catch (storageError) {
              console.warn(
                "Failed to persist driverInspectionPopup payload:",
                storageError
              );
            }

            // Navigate to driver dashboard
            navigate("/dashboardpengemudi");

            // Dispatch event to open InspectionModal
            setTimeout(() => {
              window.dispatchEvent(
                new CustomEvent("open-inspection-popup", {
                  detail: detailPayload,
                })
              );
            }, 300);
          } else {
            // For other roles, navigate to inspection history
            if (data?.related_id || data?.trip_id) {
              navigate(`/inspection/history`);
            } else {
              console.warn(
                "related_id atau trip_id tidak ditemukan pada inspection_rejected:",
                message
              );
            }
          }
        } catch (e) {
          console.warn("Error navigating to inspection_rejected:", e);
        }
        break;
      case "inter_department":
        if (message.uuid) {
          navigate(`/messages/detail/${message.uuid}`);
        }
        break;
      case "broadcast":
        if (message.data?.announcement_id) {
          navigate(`/announcements/detail/${message.data.announcement_id}`);
        }
        break;
      case "payment_reminder":
        if (message.data?.payment_id) {
          navigate(`/payments/detail/${message.data.payment_id}`);
        }
        break;
      default:
        if (message.uuid) {
          navigate(`/messages/detail/${message.uuid}`);
        }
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
                Riwayat Message
              </h1>
            </div>
            <h1 className="text-[#9C9C9C] mt-1 ml-4">Semua Message Sistem</h1>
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
                placeholder="Cari message..."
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
                    {getMessageCategory(type)}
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
                        MESSAGE
                      </th>
                      <th className="py-2 sm:py-3 px-2 sm:px-4 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                        JENIS MESSAGE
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
                    {paginatedMessages.length === 0 ? (
                      <tr>
                        <td
                          colSpan="6"
                          className="py-8 text-center text-gray-500"
                        >
                          <FaEnvelope className="w-12 h-12 mx-auto mb-4 text-gray-300" />
                          <p>Tidak ada message</p>
                        </td>
                      </tr>
                    ) : (
                      paginatedMessages.map((message, index) => (
                        <tr
                          key={message.uuid}
                          className={`hover:bg-gray-50 ${getMessageBgColor(
                            message.type,
                            message.is_read
                          )} border-l-4`}
                        >
                          <td className="py-3 sm:py-4 px-2 sm:px-4 whitespace-nowrap text-xs sm:text-sm text-gray-900">
                            {(currentPage - 1) * itemsPerPage + index + 1}
                          </td>
                          <td className="py-3 sm:py-4 px-2 sm:px-4 text-xs sm:text-sm text-gray-900">
                            <div className="flex items-center gap-2">
                              <span className="font-semibold">
                                {message.title}
                              </span>
                              {!message.is_read && (
                                <span className="px-2 py-0.5 text-xs bg-blue-500 text-white rounded-full">
                                  Baru
                                </span>
                              )}
                            </div>
                          </td>
                          <td className="py-3 sm:py-4 px-2 sm:px-4 text-xs sm:text-sm text-gray-900">
                            <div className="flex-1">
                              <p className="text-gray-600 text-xs sm:text-sm">
                                {message.content}
                              </p>
                              {message.type === "otp" &&
                                message.data?.otp_code && (
                                  <div className="mt-1 p-1 bg-blue-100 rounded text-xs">
                                    <p className="font-semibold text-blue-800">
                                      OTP: {message.data.otp_code}
                                    </p>
                                  </div>
                                )}
                              {message.type === "reject_feedback" &&
                                message.data?.feedback && (
                                  <div className="mt-1 p-1 bg-red-100 rounded text-xs">
                                    <p className="font-semibold text-red-800">
                                      Alasan: {message.data.feedback}
                                    </p>
                                  </div>
                                )}
                            </div>
                          </td>
                          <td className="py-3 sm:py-4 px-2 sm:px-4 whitespace-nowrap text-xs sm:text-sm text-gray-900">
                            <span className="px-2 py-1 rounded text-xs font-medium bg-gray-100 text-gray-800">
                              {getMessageCategory(message.type)}
                            </span>
                          </td>
                          <td className="py-3 sm:py-4 px-2 sm:px-4 whitespace-nowrap text-xs sm:text-sm text-gray-500">
                            {formatDateTimeIndonesiaFull(
                              message.createdAt || message.created_at
                            )}
                          </td>
                          <td className="py-3 sm:py-4 px-2 sm:px-4 whitespace-nowrap text-sm font-medium">
                            <div className="flex items-center gap-2">
                              {/* Check if reject_feedback message should have navigation disabled */}
                              {message.type === "reject_feedback" &&
                                (() => {
                                  // Check pengajuan status (Employee only)
                                  if (
                                    role === "Employee" &&
                                    message.data?.pengajuan_id
                                  ) {
                                    const status =
                                      permintaanStatuses[
                                        message.data.pengajuan_id
                                      ];
                                    const isApprovedOrBorrowed =
                                      status === "approved" ||
                                      status === "borrowed";

                                    if (isApprovedOrBorrowed) {
                                      return (
                                        <button
                                          disabled
                                          className="text-gray-400 p-1 cursor-not-allowed"
                                          title="Permintaan sudah disetujui"
                                        >
                                          <FaEyeSlash className="w-4 h-4" />
                                        </button>
                                      );
                                    }
                                  }

                                  // Check reimburse status (Employee/Driver)
                                  if (message.data?.reimburse_id) {
                                    const status =
                                      reimburseStatuses[
                                        message.data.reimburse_id
                                      ];
                                    const isApproved = status === "approved";

                                    if (isApproved) {
                                      return (
                                        <button
                                          disabled
                                          className="text-gray-400 p-1 cursor-not-allowed"
                                          title="Reimburse sudah disetujui"
                                        >
                                          <FaEyeSlash className="w-4 h-4" />
                                        </button>
                                      );
                                    }
                                  }

                                  // Check advance status (Employee and Driver)
                                  if (
                                    (role === "Employee" ||
                                      role === "Driver") &&
                                    message.data?.advance_id
                                  ) {
                                    const status =
                                      advanceStatuses[message.data.advance_id];
                                    const isApproved = status === "approved";

                                    if (isApproved) {
                                      return (
                                        <button
                                          disabled
                                          className="text-gray-400 p-1 cursor-not-allowed"
                                          title="Advance sudah disetujui"
                                        >
                                          <FaEyeSlash className="w-4 h-4" />
                                        </button>
                                      );
                                    }
                                  }

                                  // Enabled button if not disabled
                                  return (
                                    <button
                                      onClick={() =>
                                        handleMessageClick(message)
                                      }
                                      className="text-blue-600 hover:text-blue-900 p-1 cursor-pointer"
                                      title="Lihat Detail"
                                    >
                                      <FaEye className="w-4 h-4" />
                                    </button>
                                  );
                                })()}
                              {/* Check if inspection_rejected message should have navigation disabled */}
                              {message.type === "inspection_rejected" &&
                                role === "Driver" &&
                                (message.data?.related_id ||
                                  message.data?.trip_id) &&
                                // Check if inspection is already approved - disable button
                                (() => {
                                  const tripId =
                                    message.data.related_id ||
                                    message.data.trip_id;
                                  const inspectionStatus =
                                    inspectionStatuses[tripId];
                                  const isApproved =
                                    inspectionStatus === "approved";

                                  if (isApproved) {
                                    // Disabled button with tooltip
                                    return (
                                      <button
                                        disabled
                                        className="text-gray-400 p-1 cursor-not-allowed"
                                        title="Pemeriksaan sudah disetujui"
                                      >
                                        <FaEyeSlash className="w-4 h-4" />
                                      </button>
                                    );
                                  } else {
                                    // Enabled button
                                    return (
                                      <button
                                        onClick={async () => {
                                          // Mark as read first
                                          if (!message.is_read) {
                                            await markAsRead(message.uuid);
                                          }
                                          // Then trigger navigation
                                          handleMessageClick(message);
                                        }}
                                        className="text-blue-600 hover:text-blue-900 p-1 cursor-pointer"
                                        title="Lihat Detail"
                                      >
                                        <FaEye className="w-4 h-4" />
                                      </button>
                                    );
                                  }
                                })()}
                              {/* Check if OTP message should have navigation disabled */}
                              {message.type === "otp" &&
                                role === "Employee" &&
                                message.data?.pengajuan_id &&
                                // Check if OTP is already used (borrowed) or expired
                                (() => {
                                  const pengajuanId = message.data.pengajuan_id;
                                  const pengajuanData =
                                    otpPengajuanData[pengajuanId];
                                  const isBorrowed =
                                    pengajuanData?.status === "borrowed";
                                  const isExpired =
                                    pengajuanData?.otp_expired_at
                                      ? new Date(pengajuanData.otp_expired_at) <
                                        new Date()
                                      : false;
                                  const isDisabled = isBorrowed || isExpired;

                                  if (isDisabled) {
                                    // Disabled button with tooltip
                                    return (
                                      <button
                                        disabled
                                        className="text-gray-400 p-1 cursor-not-allowed"
                                        title={
                                          isBorrowed
                                            ? "OTP sudah digunakan"
                                            : "OTP sudah expired"
                                        }
                                      >
                                        <FaEyeSlash className="w-4 h-4" />
                                      </button>
                                    );
                                  } else {
                                    // Enabled button
                                    return (
                                      <button
                                        onClick={async () => {
                                          // Mark as read first
                                          if (!message.is_read) {
                                            await markAsRead(message.uuid);
                                          }
                                          // Then trigger navigation
                                          handleMessageClick(message);
                                        }}
                                        className="text-blue-600 hover:text-blue-900 p-1 cursor-pointer"
                                        title="Lihat Detail"
                                      >
                                        <FaEye className="w-4 h-4" />
                                      </button>
                                    );
                                  }
                                })()}
                              {/* Default behavior for other message types */}
                              {message.type !== "reject_feedback" &&
                                message.type !== "inspection_rejected" &&
                                !(
                                  message.type === "otp" &&
                                  role === "Employee" &&
                                  message.data?.pengajuan_id
                                ) && (
                                  <button
                                    onClick={() => handleMessageClick(message)}
                                    className="text-blue-600 hover:text-blue-900 p-1 cursor-pointer"
                                    title="Lihat Detail"
                                  >
                                    <FaEye className="w-4 h-4" />
                                  </button>
                                )}
                              {!message.is_read && (
                                <button
                                  onClick={() => markAsRead(message.uuid)}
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

              {filteredMessages.length > 0 && (
                <div className="flex items-center justify-between gap-3 mt-4 px-4 py-3 bg-white border-t border-gray-200">
                  <div className="text-sm text-gray-700">
                    Menampilkan {(currentPage - 1) * itemsPerPage + 1} -{" "}
                    {Math.min(
                      currentPage * itemsPerPage,
                      filteredMessages.length
                    )}{" "}
                    dari{" "}
                    <span className="font-bold">{filteredMessages.length}</span>{" "}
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

export default RiwayatMessage;
