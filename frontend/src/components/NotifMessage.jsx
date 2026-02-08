import React, { useState, useEffect, useCallback, useMemo } from "react";
import {
  FaEnvelope,
  FaTimes,
  FaKey,
  FaExclamationCircle,
  FaInfoCircle,
  FaCreditCard,
  FaHistory,
} from "react-icons/fa";
import { useSelector } from "react-redux";
import { useNavigate } from "react-router-dom";
import useSocket from "../hooks/useSocket";
import { getMessageBgColor } from "../utils/notificationColors";
import { apiUrl } from "../utils/apiBase.js";

const NotifMessage = ({ onMessageClick }) => {
  const [messages, setMessages] = useState([]);
  const [loading, setLoading] = useState(true);
  const [showDropdown, setShowDropdown] = useState(false);
  const [permintaanStatuses, setPermintaanStatuses] = useState({}); // Store status for each pengajuan_id
  const [inspectionStatuses, setInspectionStatuses] = useState({}); // Store inspection status for each trip_id
  const [reimburseStatuses, setReimburseStatuses] = useState({}); // Store status for each reimburse_id
  const [advanceStatuses, setAdvanceStatuses] = useState({}); // Store status for each advance_id
  const [otpPengajuanData, setOtpPengajuanData] = useState({}); // Store pengajuan data (status, otp_expired_at) for each pengajuan_id in OTP messages
  const navigate = useNavigate();

  // Get user role and user ID from Redux state
  const { role, user } = useSelector((state) => state.auth);
  const userRole = role || "Employee";
  const userId = user?.uuid;
  const { socket } = useSocket(userRole, userId);

  // Calculate unread count (only messages with is_read: false)
  const unreadCount = useMemo(() => {
    return messages.filter((m) => !m.is_read).length;
  }, [messages]);

  // Get 5 latest messages (sorted by is_read first, then createdAt DESC)
  // Unread messages (is_read: false) appear first, then sorted by newest first
  const latestMessages = useMemo(() => {
    return [...messages]
      .sort((a, b) => {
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
      })
      .slice(0, 5);
  }, [messages]);

  // Fetch permintaan status for reject_feedback messages
  const fetchPermintaanStatus = useCallback(async (pengajuanId) => {
    if (!pengajuanId) return;

    // Check if already fetched
    setPermintaanStatuses((prev) => {
      if (prev[pengajuanId]) return prev;

      // Fetch status asynchronously
      // Employee should use /pengajuan/ endpoint, other roles use /permintaan/
      (async () => {
        try {
          // Get role from context or props - if Employee, use /pengajuan/, else /permintaan/
          const endpoint = role === "Employee" 
            ? apiUrl(`/pengajuan/${pengajuanId}`)
            : apiUrl(`/permintaan/${pengajuanId}`);
          const response = await fetch(endpoint, {
            credentials: "include",
          });
          if (response.ok) {
            const data = await response.json();
            setPermintaanStatuses((prevState) => ({
              ...prevState,
              [pengajuanId]: data.status?.toLowerCase() || "unknown",
            }));
          } else if (response.status === 404) {
            // Pengajuan tidak ditemukan - set status as "not_found" to prevent repeated fetches
            setPermintaanStatuses((prevState) => ({
              ...prevState,
              [pengajuanId]: "not_found",
            }));
          }
        } catch (error) {
          // Only log if not a network error for 404
          if (!error.message?.includes('404')) {
            console.error("Error fetching permintaan status:", error);
          }
        }
      })();

      return prev;
    });
  }, [role]);

  // Fetch inspection status for inspection_rejected messages
  const fetchInspectionStatus = useCallback(async (tripId) => {
    if (!tripId) return;

    // Check if already fetched
    setInspectionStatuses((prev) => {
      if (prev[tripId]) return prev;

      // Fetch status asynchronously
      (async () => {
        try {
          const response = await fetch(apiUrl(`/driver/inspection/${tripId}`), {
            credentials: "include",
          });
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

            setInspectionStatuses((prevState) => ({
              ...prevState,
              [tripId]: inspectionStatus,
            }));
          }
        } catch (error) {
          console.error("Error fetching inspection status:", error);
        }
      })();

      return prev;
    });
  }, []);

  // Fetch reimburse status for reject_feedback messages
  const fetchReimburseStatus = useCallback(async (reimburseId) => {
    if (!reimburseId) return;

    // Check if already fetched
    setReimburseStatuses((prev) => {
      if (prev[reimburseId]) return prev;

      // Fetch status asynchronously
      (async () => {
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

            setReimburseStatuses((prevState) => ({
              ...prevState,
              [reimburseId]: status,
            }));
          }
        } catch (error) {
          console.error("Error fetching reimburse status:", error);
        }
      })();

      return prev;
    });
  }, []);

  // Fetch advance status for reject_feedback messages
  const fetchAdvanceStatus = useCallback(async (advanceId) => {
    if (!advanceId) return;

    // Check if already fetched
    setAdvanceStatuses((prev) => {
      if (prev[advanceId]) return prev;

      // Fetch status asynchronously
      (async () => {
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

            setAdvanceStatuses((prevState) => ({
              ...prevState,
              [advanceId]: status,
            }));
          }
        } catch (error) {
          console.error("Error fetching advance status:", error);
        }
      })();

      return prev;
    });
  }, []);

  // Fetch pengajuan data for OTP messages (to check status and otp_expired_at)
  const fetchOtpPengajuanData = useCallback(async (pengajuanId) => {
    if (!pengajuanId) return;

    // Check if already fetched
    setOtpPengajuanData((prev) => {
      if (prev[pengajuanId]) return prev;

      // Fetch data asynchronously
      // Employee should use /pengajuan/ endpoint, other roles use /permintaan/
      (async () => {
        try {
          const endpoint = role === "Employee" 
            ? apiUrl(`/pengajuan/${pengajuanId}`)
            : apiUrl(`/permintaan/${pengajuanId}`);
          const response = await fetch(endpoint, {
            credentials: "include",
          });
          if (response.ok) {
            const data = await response.json();
            setOtpPengajuanData((prevState) => ({
              ...prevState,
              [pengajuanId]: {
                status: data.status?.toLowerCase() || "unknown",
                otp_expired_at: data.otp_expired_at,
              },
            }));
          } else if (response.status === 404) {
            // Pengajuan tidak ditemukan - set as "not_found" to prevent repeated fetches
            setOtpPengajuanData((prevState) => ({
              ...prevState,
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
      })();

      return prev;
    });
  }, [role]);

  const fetchAllMessages = useCallback(async () => {
    try {
      const response = await fetch(apiUrl("/messages/all"), {
        credentials: "include",
      });

      if (response.status === 200) {
        const data = await response.json();
        const msgs = data.messages || [];
        const filtered = msgs.filter((m) => {
          // OTP messages hanya untuk Employee
          if (m.type === "otp") {
            return role === "Employee";
          }
          // reject_feedback messages hanya untuk Employee/Driver (bukan untuk HRD/Admin)
          if (m.type === "reject_feedback") {
            return role === "Employee" || role === "Driver";
          }
          // inspection_rejected messages hanya untuk Driver (bukan untuk Coordinator/HRD/Admin)
          if (m.type === "inspection_rejected") {
            return role === "Driver";
          }
          // Semua message type lainnya ditampilkan untuk semua role
          return true;
        });
        // Parse data for each message if it's a string
        const parsedMessages = filtered.map((msg) => {
          const parsedMsg = { ...msg };
          if (parsedMsg.data && typeof parsedMsg.data === "string") {
            try {
              parsedMsg.data = JSON.parse(parsedMsg.data);
            } catch (e) {
              console.warn(
                "Error parsing message data in fetchAllMessages:",
                e
              );
            }
          }
          return parsedMsg;
        });
        // Remove duplicates by UUID to prevent duplicate key warnings
        const uniqueMessages = parsedMessages.reduce((acc, msg) => {
          if (!acc.find((m) => m.uuid === msg.uuid)) {
            acc.push(msg);
          }
          return acc;
        }, []);
        setMessages(uniqueMessages);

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

        // Fetch pengajuan data for OTP messages (Employee only)
        if (role === "Employee") {
          parsedMessages.forEach((msg) => {
            if (msg.type === "otp" && msg.data?.pengajuan_id) {
              fetchOtpPengajuanData(msg.data.pengajuan_id);
            }
          });
        }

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
      } else if (response.status === 401) {
        setMessages([]);
      } else if (response.status === 403) {
        setMessages([]);
      } else {
        console.error(
          "Error fetching messages:",
          response.status,
          response.statusText
        );
      }
    } catch (error) {
      console.error("Error fetching messages:", error);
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
    // Smart polling - only when tab is active
    const interval = setInterval(() => {
      if (!document.hidden) {
        fetchAllMessages();
      }
    }, 30000); // 30 seconds

    return () => clearInterval(interval);
  }, [socket, fetchAllMessages]);

  // Filter out messages that shouldn't be visible to current role whenever role changes
  useEffect(() => {
    setMessages((prev) => {
      const filtered = prev.filter((msg) => {
        // OTP messages hanya untuk Employee
        if (msg.type === "otp" && role !== "Employee") {
          return false;
        }
        // reject_feedback messages hanya untuk Employee/Driver (bukan untuk HRD/Admin)
        if (
          msg.type === "reject_feedback" &&
          role !== "Employee" &&
          role !== "Driver"
        ) {
          return false;
        }
        // inspection_rejected messages hanya untuk Driver (bukan untuk Coordinator/HRD/Admin)
        if (msg.type === "inspection_rejected" && role !== "Driver") {
          return false;
        }
        return true;
      });
      return filtered;
    });
  }, [role]);

  // WebSocket event listeners for real-time updates
  useEffect(() => {
    if (socket) {
      const handleOTPNotification = (data) => {
        if (role === "Employee") {
          setMessages((prev) => {
            // Check if message already exists to prevent duplicates
            if (prev.find((m) => m.uuid === data.uuid)) {
              return prev;
            }
            // Parse data if it's a string
            const parsedMessage = { ...data };
            if (parsedMessage.data && typeof parsedMessage.data === "string") {
              try {
                parsedMessage.data = JSON.parse(parsedMessage.data);
              } catch (e) {
                console.warn(
                  "Error parsing OTP message data in handleOTPNotification:",
                  e
                );
              }
            }
            return [parsedMessage, ...prev];
          });
        }
      };

      const handleRejectFeedback = (data) => {
        // reject_feedback messages hanya untuk Employee/Driver (bukan untuk HRD/Admin)
        if (role !== "Employee" && role !== "Driver") {
          return; // Skip jika bukan Employee atau Driver
        }
        setMessages((prev) => {
          // Check if message already exists to prevent duplicates
          if (prev.find((m) => m.uuid === data.uuid)) {
            return prev;
          }
          // Parse data if it's a string
          const parsedMessage = { ...data };
          if (parsedMessage.data && typeof parsedMessage.data === "string") {
            try {
              parsedMessage.data = JSON.parse(parsedMessage.data);
            } catch (e) {
              console.warn(
                "Error parsing reject_feedback message data in handleRejectFeedback:",
                e
              );
            }
          }
          return [parsedMessage, ...prev];
        });
      };

      const handleInspectionRejected = (data) => {
        // inspection_rejected messages hanya untuk Driver (bukan untuk Coordinator/HRD/Admin)
        if (role !== "Driver") {
          return; // Skip jika bukan Driver
        }
        setMessages((prev) => {
          // Check if message already exists to prevent duplicates
          if (prev.find((m) => m.uuid === data.uuid)) {
            return prev;
          }
          // Parse data if it's a string
          const parsedMessage = { ...data };
          if (parsedMessage.data && typeof parsedMessage.data === "string") {
            try {
              parsedMessage.data = JSON.parse(parsedMessage.data);
            } catch (e) {
              console.warn(
                "Error parsing inspection_rejected message data in handleInspectionRejected:",
                e
              );
            }
          }
          return [parsedMessage, ...prev];
        });
      };

      const handleNewMessage = (data) => {
        // Filter berdasarkan type dan role
        // OTP messages hanya untuk Employee
        if (data.type === "otp" && role !== "Employee") {
          return; // Skip jika bukan Employee
        }
        // reject_feedback messages hanya untuk Employee/Driver (bukan untuk HRD/Admin)
        if (
          data.type === "reject_feedback" &&
          role !== "Employee" &&
          role !== "Driver"
        ) {
          return; // Skip jika bukan Employee atau Driver
        }
        // inspection_rejected messages hanya untuk Driver (bukan untuk Coordinator/HRD/Admin)
        if (data.type === "inspection_rejected" && role !== "Driver") {
          return; // Skip jika bukan Driver
        }
        setMessages((prev) => {
          // Check if message already exists to prevent duplicates
          if (prev.find((m) => m.uuid === data.uuid)) {
            return prev;
          }
          // Parse data if it's a string (for OTP messages)
          const parsedMessage = { ...data };
          if (parsedMessage.data && typeof parsedMessage.data === "string") {
            try {
              parsedMessage.data = JSON.parse(parsedMessage.data);
            } catch (e) {
              console.warn(
                "Error parsing message data in handleNewMessage:",
                e
              );
            }
          }
          return [parsedMessage, ...prev];
        });
      };

      const handleMessageDismissed = (data) => {
        console.log("📨 Received message-dismissed event:", data);
        setMessages((prev) => {
          const filtered = prev.filter((msg) => msg.uuid !== data.uuid);
          console.log(
            `📊 Filtered messages after dismiss: ${prev.length} -> ${filtered.length}`
          );
          return filtered;
        });
      };

      const handleMessageUpdated = (data) => {
        console.log("📨 Received message-updated event:", data);
        setMessages((prev) => {
          // First, filter out messages that shouldn't be visible to this role
          const filtered = prev.filter((msg) => {
            // OTP messages hanya untuk Employee
            if (msg.type === "otp" && role !== "Employee") {
              return false;
            }
            // reject_feedback messages hanya untuk Employee/Driver (bukan untuk HRD/Admin)
            if (
              msg.type === "reject_feedback" &&
              role !== "Employee" &&
              role !== "Driver"
            ) {
              return false;
            }
            // inspection_rejected messages hanya untuk Driver (bukan untuk Coordinator/HRD/Admin)
            if (msg.type === "inspection_rejected" && role !== "Driver") {
              return false;
            }
            return true;
          });

          // Then update the matching message
          return filtered.map((msg) => {
            // Match by UUID
            if (msg.uuid === data.uuid) {
              return {
                ...msg,
                is_read: data.is_read !== undefined ? data.is_read : true,
              };
            }
            // Also match by pengajuan_id for reject_feedback and otp messages
            if (
              data.pengajuan_id &&
              (msg.type === "reject_feedback" || msg.type === "otp") &&
              msg.data
            ) {
              let msgData = msg.data;
              if (typeof msgData === "string") {
                try {
                  msgData = JSON.parse(msgData);
                } catch {
                  return msg;
                }
              }
              if (
                msgData.pengajuan_id === data.pengajuan_id &&
                msg.type === data.type
              ) {
                return {
                  ...msg,
                  is_read: data.is_read !== undefined ? data.is_read : true,
                };
              }
            }
            return msg;
          });
        });
      };

      const handleMessageDeleted = (data) => {
        console.log("📨 Received message-deleted event (deprecated):", data);
        // No longer removing messages - they are kept as history
        // This event is now deprecated but kept for backward compatibility
      };

      socket.on("otp-notification", handleOTPNotification);
      socket.on("reject-feedback", handleRejectFeedback);
      socket.on("inspection-rejected", handleInspectionRejected);
      socket.on("new-message", handleNewMessage);
      socket.on("message-dismissed", handleMessageDismissed);
      socket.on("message-updated", handleMessageUpdated);
      socket.on("message-deleted", handleMessageDeleted);

      return () => {
        if (socket) {
          socket.off("otp-notification", handleOTPNotification);
          socket.off("reject-feedback", handleRejectFeedback);
          socket.off("inspection-rejected", handleInspectionRejected);
          socket.off("new-message", handleNewMessage);
          socket.off("message-dismissed", handleMessageDismissed);
          socket.off("message-updated", handleMessageUpdated);
          socket.off("message-deleted", handleMessageDeleted);
        }
      };
    }
  }, [socket, role]);

  const dismissMessage = async (messageId) => {
    try {
      console.log(`📤 Marking message as read: ${messageId}`);
      const response = await fetch(apiUrl(`/messages/${messageId}/dismiss`), {
        method: "PATCH",
        credentials: "include",
      });

      if (response.status === 200) {
        // Message was marked as read, update is_read status (don't remove from UI)
        setMessages((prev) =>
          prev.map((m) => (m.uuid === messageId ? { ...m, is_read: true } : m))
        );
        console.log(`✅ Message ${messageId} marked as read successfully`);
      } else {
        console.error("Error marking message as read:", response.status);
      }
    } catch (error) {
      console.error("Error marking message as read:", error);
    }
  };

  const getMessageIcon = (type) => {
    switch (type) {
      case "otp":
        return <FaKey className="w-3 h-3 text-blue-500" />;
      case "reject_feedback":
      case "inspection_rejected":
        return <FaExclamationCircle className="w-3 h-3 text-red-500" />;
      case "inter_department":
        return <FaInfoCircle className="w-3 h-3 text-green-500" />;
      case "broadcast":
        return <FaEnvelope className="w-3 h-3 text-purple-500" />;
      case "payment_reminder":
        return <FaCreditCard className="w-3 h-3 text-yellow-500" />;
      default:
        return <FaEnvelope className="w-3 h-3 text-gray-500" />;
    }
  };

  const formatOTPExpiry = (expiryDate) => {
    if (!expiryDate) return "";
    return (
      new Date(expiryDate).toLocaleString("id-ID", {
        weekday: "long",
        year: "numeric",
        month: "long",
        day: "numeric",
        hour: "2-digit",
        minute: "2-digit",
        second: "2-digit",
        timeZone: "Asia/Jakarta",
      }) + " WIB"
    );
  };

  const renderMessage = (message, index) => {
    // Ensure unique key - use UUID if available, otherwise use combination of type and index
    const uniqueKey = message.uuid
      ? message.uuid
      : `${message.type}-${
          message.createdAt || message.created_at || index
        }-${index}`;

    // Parse message.data if it's a string
    let parsedData = null;
    if (message.data) {
      try {
        parsedData =
          typeof message.data === "string"
            ? JSON.parse(message.data)
            : message.data;
      } catch (e) {
        console.warn("Error parsing message data:", e);
        parsedData = message.data;
      }
    }

    return (
      <div
        key={uniqueKey}
        className={`p-3 border-b border-gray-100 hover:bg-gray-50 ${getMessageBgColor(
          message.type,
          message.is_read
        )} border-l-4`}
      >
        <div className="flex items-start justify-between">
          <div className="flex items-start space-x-2 flex-1">
            <div className="flex-shrink-0 mt-0.5">
              {getMessageIcon(message.type)}
            </div>
            <div className="flex-1 min-w-0">
              <p className="text-xs font-medium text-gray-800 leading-tight">
                {message.title}
              </p>
              <p className="text-xs text-gray-600 mt-1">{message.content}</p>

              {/* OTP specific content */}
              {message.type === "otp" && parsedData?.otp_code && (
                <div className="mt-2 p-2 bg-blue-100 rounded text-xs">
                  <p className="font-semibold text-blue-800">
                    Kode OTP: {parsedData.otp_code}
                  </p>
                  <p className="text-blue-700">
                    Expired: {formatOTPExpiry(parsedData.otp_expired_at)}
                  </p>
                </div>
              )}

              {/* Reject feedback specific content */}
              {message.type === "reject_feedback" && parsedData?.feedback && (
                <div className="mt-2 p-2 bg-red-100 rounded text-xs">
                  <p className="font-semibold text-red-800">
                    Alasan Penolakan:
                  </p>
                  <p className="text-red-700">{parsedData.feedback}</p>
                </div>
              )}

              {/* Inspection rejected specific content (same style as reject_feedback) */}
              {message.type === "inspection_rejected" &&
                (parsedData?.feedback || parsedData?.rejection_reason) && (
                  <div className="mt-2 p-2 bg-red-100 rounded text-xs">
                    <p className="font-semibold text-red-800">
                      Alasan Penolakan:
                    </p>
                    <p className="text-red-700">
                      {parsedData.feedback || parsedData.rejection_reason}
                    </p>
                  </div>
                )}

              {/* Payment specific content */}
              {message.type === "payment_reminder" && parsedData?.amount && (
                <div className="mt-2 p-2 bg-yellow-100 rounded text-xs">
                  <p className="font-semibold text-yellow-800">
                    Jumlah: Rp {parsedData.amount.toLocaleString("id-ID")}
                  </p>
                  <p className="text-yellow-700">
                    Due Date:{" "}
                    {new Date(parsedData.due_date).toLocaleDateString("id-ID")}
                  </p>
                </div>
              )}

              <div className="flex items-center justify-between mt-2">
                {/* Check if reject_feedback message should have navigation disabled */}
                {message.type === "reject_feedback" &&
                  (() => {
                    // Check pengajuan status (Employee only)
                    if (role === "Employee" && parsedData?.pengajuan_id) {
                      const status =
                        permintaanStatuses[parsedData.pengajuan_id];
                      const isApprovedOrBorrowed =
                        status === "approved" || status === "borrowed";

                      if (isApprovedOrBorrowed) {
                        return (
                          <p className="text-xs text-gray-500">
                            Permintaan sudah disetujui
                          </p>
                        );
                      }
                    }

                    // Check reimburse status (Employee/Driver)
                    if (parsedData?.reimburse_id) {
                      const status = reimburseStatuses[parsedData.reimburse_id];
                      const isApproved = status === "approved";

                      if (isApproved) {
                        return (
                          <p className="text-xs text-gray-500">
                            Reimburse sudah disetujui
                          </p>
                        );
                      }
                    }

                    // Check advance status (Employee and Driver)
                    if (
                      (role === "Employee" || role === "Driver") &&
                      parsedData?.advance_id
                    ) {
                      const status = advanceStatuses[parsedData.advance_id];
                      const isApproved = status === "approved";

                      if (isApproved) {
                        return (
                          <p className="text-xs text-gray-500">
                            Advance sudah disetujui
                          </p>
                        );
                      }
                    }

                    // Show navigation link if not disabled
                    return (
                      <p
                        className="text-xs text-blue-600 font-medium cursor-pointer hover:text-blue-800"
                        onClick={() => {
                          onMessageClick(message);
                          setShowDropdown(false);
                        }}
                      >
                        Klik untuk melihat detail
                      </p>
                    );
                  })()}
                {/* Check if inspection_rejected message should have navigation disabled */}
                {message.type === "inspection_rejected" &&
                  role === "Driver" &&
                  (parsedData?.related_id || parsedData?.trip_id) &&
                  // Check if inspection is already approved - disable navigation
                  (() => {
                    const tripId = parsedData.related_id || parsedData.trip_id;
                    const inspectionStatus = inspectionStatuses[tripId];
                    const isApproved = inspectionStatus === "approved";

                    if (isApproved) {
                      // No navigation link - just show text
                      return (
                        <p className="text-xs text-gray-500">
                          Pemeriksaan sudah disetujui
                        </p>
                      );
                    } else {
                      // Show navigation link
                      return (
                        <p
                          className="text-xs text-blue-600 font-medium cursor-pointer hover:text-blue-800"
                          onClick={async () => {
                            // Mark as read first
                            if (!message.is_read) {
                              await dismissMessage(message.uuid);
                            }
                            // Then trigger navigation
                            onMessageClick(message);
                            setShowDropdown(false);
                          }}
                        >
                          Klik untuk melihat detail
                        </p>
                      );
                    }
                  })()}
                {/* Check if OTP message should have navigation disabled */}
                {message.type === "otp" &&
                  role === "Employee" &&
                  parsedData?.pengajuan_id &&
                  // Check if OTP is already used (borrowed) or expired
                  (() => {
                    const pengajuanId = parsedData.pengajuan_id;
                    const pengajuanData = otpPengajuanData[pengajuanId];

                    // Check if borrowed (OTP already used)
                    const isBorrowed = pengajuanData?.status === "borrowed";

                    // Check if expired - use pengajuanData first, fallback to parsedData
                    const otpExpiredAt =
                      pengajuanData?.otp_expired_at ||
                      parsedData?.otp_expired_at;
                    const isExpired = otpExpiredAt
                      ? new Date(otpExpiredAt) < new Date()
                      : false;

                    const isDisabled = isBorrowed || isExpired;

                    if (isDisabled) {
                      // No navigation link - just show text
                      return (
                        <p className="text-xs text-gray-500">
                          {isBorrowed
                            ? "OTP sudah digunakan"
                            : "OTP sudah expired"}
                        </p>
                      );
                    } else {
                      // Show navigation link
                      return (
                        <p
                          className="text-xs text-blue-600 font-medium cursor-pointer hover:text-blue-800"
                          onClick={async () => {
                            // Mark as read first
                            if (!message.is_read) {
                              await dismissMessage(message.uuid);
                            }
                            // Then trigger navigation
                            onMessageClick(message);
                            setShowDropdown(false);
                          }}
                        >
                          Klik di sini
                        </p>
                      );
                    }
                  })()}
                {/* Default behavior for other message types */}
                {message.type !== "reject_feedback" &&
                  message.type !== "inspection_rejected" &&
                  !(
                    message.type === "otp" &&
                    role === "Employee" &&
                    parsedData?.pengajuan_id
                  ) && (
                    <p
                      className="text-xs text-blue-600 font-medium cursor-pointer hover:text-blue-800"
                      onClick={() => {
                        onMessageClick(message);
                        setShowDropdown(false);
                      }}
                    >
                      {message.type === "otp"
                        ? "Klik di sini"
                        : "Klik untuk melihat detail"}
                    </p>
                  )}
                {/* Show timestamp for reject_feedback and inspection_rejected messages (Employee/Driver only) */}
                {(message.type === "reject_feedback" ||
                  message.type === "inspection_rejected") &&
                  (role === "Employee" || role === "Driver") && (
                    <span className="text-xs text-gray-500 ml-2">
                      {(() => {
                        const date = new Date(
                          message.createdAt || message.created_at
                        );
                        if (isNaN(date.getTime())) return "";
                        const hours = String(date.getHours()).padStart(2, "0");
                        const minutes = String(date.getMinutes()).padStart(
                          2,
                          "0"
                        );
                        return `${hours}.${minutes}`;
                      })()}
                    </span>
                  )}
              </div>
            </div>
          </div>
          {/* Show dismiss button except reject_feedback for Employee and inspection_rejected for Driver */}
          {!message.is_read &&
            !(message.type === "reject_feedback" && role === "Employee") &&
            !(message.type === "inspection_rejected" && role === "Driver") && (
              <button
                onClick={() => dismissMessage(message.uuid)}
                className="ml-2 text-gray-400 hover:text-gray-600 flex-shrink-0"
                title="Tandai sebagai sudah dibaca"
              >
                <FaTimes className="w-3 h-3" />
              </button>
            )}
        </div>
      </div>
    );
  };

  if (loading) {
    return (
      <div className="relative">
        <div className="inline-flex items-center justify-center w-8 h-8 bg-gray-200 rounded-full">
          <div className="w-3 h-3 bg-gray-400 rounded-full animate-pulse"></div>
        </div>
      </div>
    );
  }

  return (
    <div className="relative">
      <button
        onClick={() => setShowDropdown(!showDropdown)}
        className="relative text-gray-600 hover:text-gray-900 focus:outline-none cursor-pointer"
      >
        <FaEnvelope className="text-xs sm:text-sm md:text-base" />
        {unreadCount > 0 && (
          <div className="absolute -top-1 -right-1 inline-flex items-center justify-center min-w-[14px] h-3.5 px-0.5 text-[9px] sm:min-w-[16px] sm:h-4 sm:px-1 sm:text-[10px] bg-red-500 text-white font-bold rounded-full">
            {unreadCount > 9 ? "9+" : unreadCount}
          </div>
        )}
      </button>

      {/* Message Dropdown */}
      {showDropdown && (
        <div className="fixed left-1/2 -translate-x-1/2 top-16 sm:absolute sm:top-full sm:left-auto sm:right-0 sm:translate-x-0 mt-2 w-[95vw] sm:w-80 max-w-[95vw] bg-white rounded-lg shadow-lg border border-gray-200 z-[100]">
          <div className="p-3 border-b border-gray-200">
            <div className="flex items-center justify-between">
              <h3 className="font-semibold text-gray-800">Pesan</h3>
              <button
                onClick={() => setShowDropdown(false)}
                className="text-gray-400 hover:text-gray-600 cursor-pointer"
              >
                <FaTimes className="w-4 h-4" />
              </button>
            </div>
          </div>

          <div className="max-h-[60vh] overflow-y-auto">
            {latestMessages.length === 0 ? (
              <div className="p-4 text-center text-gray-500">
                <FaEnvelope className="w-8 h-8 mx-auto mb-2 text-gray-300" />
                <p className="text-sm">Tidak ada pesan</p>
              </div>
            ) : (
              latestMessages.map((message, index) =>
                renderMessage(message, index)
              )
            )}
          </div>

          {/* Button Riwayat Message */}
          <div className="p-3 border-t border-gray-200">
            <button
              onClick={() => {
                setShowDropdown(false);
                navigate("/riwayat-message");
              }}
              className="w-full flex items-center justify-center gap-2 px-4 py-2 text-sm font-medium text-blue-600 hover:text-blue-800 hover:bg-blue-50 rounded-lg transition-colors"
            >
              <FaHistory className="w-4 h-4" />
              <span>Riwayat Message ({messages.length})</span>
            </button>
          </div>
        </div>
      )}
    </div>
  );
};

export default NotifMessage;
