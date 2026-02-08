import React, { useState, useEffect, useCallback, useMemo } from "react";
import {
  FaBell,
  FaTimes,
  FaPaperPlane,
  FaCar,
  FaExclamationTriangle,
  FaInfoCircle,
  FaCheck,
  FaCheckCircle,
  FaKey,
  FaMoneyBillWave,
  FaHistory,
} from "react-icons/fa";
import { useSelector } from "react-redux";
import { useNavigate } from "react-router-dom";
import useSocket from "../hooks/useSocket";
import { getNotificationBgColor } from "../utils/notificationColors";
import { apiUrl } from "../utils/apiBase.js";

const NotifBell = ({ onNotificationClick }) => {
  const [notifications, setNotifications] = useState([]);
  const [loading, setLoading] = useState(true);
  const [showDropdown, setShowDropdown] = useState(false);
  const navigate = useNavigate();

  // Get user role and user ID from Redux state
  const { role, user } = useSelector((state) => state.auth);
  const userRole = role || "Human Resource Development";
  const userId = user?.uuid;
  const { socket } = useSocket(userRole, userId);

  // Calculate unread count (only notifications with is_read: false)
  const unreadCount = useMemo(() => {
    return notifications.filter((n) => !n.is_read).length;
  }, [notifications]);

  // Get 5 latest notifications (sorted by createdAt DESC)
  const latestNotifications = useMemo(() => {
    return [...notifications]
      .sort((a, b) => {
        const dateA = new Date(a.createdAt || a.created_at || 0);
        const dateB = new Date(b.createdAt || b.created_at || 0);
        return dateB - dateA; // DESC order (newest first)
      })
      .slice(0, 5);
  }, [notifications]);

  const fetchAllNotifications = useCallback(async () => {
    try {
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

        const inspectionKeyMap = new Map();
        const returnKeyMap = new Map();
        const nonInspectionNotifications = [];

        normalizedNotifications.forEach((notif) => {
          const hasRequiredFields =
            notif.uuid && (notif.title || notif.content);
          const hasValidType = notif.type && notif.type.trim() !== "";

          if (!hasRequiredFields || !hasValidType) {
            if (!hasValidType) {
              console.warn("⚠️ Filtering out notification with invalid type:", {
                uuid: notif.uuid,
                type: notif.type,
                typeValue: String(notif.type),
                typeLength: notif.type?.length,
                title: notif.title,
                content: notif.content?.substring(0, 100),
                fullNotification: notif,
              });
            }
            return;
          }

          if (notif.type === "inspection_pending") {
            let tripId = "";
            const extractTripId = (data) => {
              if (!data) return "";
              let parsed = data;
              for (let i = 0; i < 3 && typeof parsed === "string"; i++) {
                try {
                  parsed = JSON.parse(parsed);
                } catch {
                  break;
                }
              }
              return (
                parsed?.related_id ||
                parsed?.trip_id ||
                parsed?.pengajuan_id ||
                notif.related_id ||
                notif.trip_id ||
                ""
              );
            };

            tripId = extractTripId(notif.data);
            if (!tripId) {
              tripId = extractTripId(notif.content);
            }

            const titleKey = `${tripId}-${notif.type}-${notif.title || ""}`;
            if (!inspectionKeyMap.has(titleKey)) {
              inspectionKeyMap.set(titleKey, notif);
            }
            return;
          }

          if (notif.type === "return_request") {
            const extractRelated = (data) => {
              if (!data) return "";
              let parsed = data;
              for (let i = 0; i < 2 && typeof parsed === "string"; i++) {
                try {
                  parsed = JSON.parse(parsed);
                } catch {
                  parsed = String(parsed);
                  break;
                }
              }
              return (
                parsed?.related_id ||
                parsed?.trip_id ||
                parsed?.pengajuan_id ||
                notif.related_id ||
                ""
              );
            };

            const relatedId =
              extractRelated(notif.data) || extractRelated(notif.content);
            const key = `${relatedId}-${notif.type}`;
            if (!returnKeyMap.has(key)) {
              returnKeyMap.set(key, notif);
            }
            return;
          }

          nonInspectionNotifications.push(notif);
        });

        const validNotifications = [
          ...nonInspectionNotifications,
          ...Array.from(inspectionKeyMap.values()),
          ...Array.from(returnKeyMap.values()),
        ];

        setNotifications((prev) => {
          // All notifications are now kept as history - no need to filter by type
          // Just merge with existing notifications, updating is_read status
          const existingUuids = new Set(prev.map((n) => n.uuid));
          const newNotifications = validNotifications.filter(
            (n) => !existingUuids.has(n.uuid)
          );

          // Update existing notifications with latest data (especially is_read status)
          const updatedNotifications = prev.map((existing) => {
            const updated = validNotifications.find(
              (n) => n.uuid === existing.uuid
            );
            return updated ? { ...existing, ...updated } : existing;
          });

          // Combine updated and new notifications, ensuring uniqueness
          const combined = [...updatedNotifications, ...newNotifications];
          const uniqueNotifications = combined.reduce((acc, current) => {
            const exists = acc.find((item) => item.uuid === current.uuid);
            if (!exists) {
              acc.push(current);
            }
            return acc;
          }, []);

          return uniqueNotifications;
        });
      } else if (response.status === 401 || response.status === 403) {
        // All notifications are kept as history - no need to filter
        // Just keep existing notifications
      } else {
        console.error(
          "Error fetching notifications:",
          response.status,
          response.statusText
        );
      }
    } catch (error) {
      console.error("Error fetching notifications:", error);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchAllNotifications();
    // Smart polling - much less frequent to prevent notification loss
    const interval = setInterval(() => {
      if (!document.hidden && !window.recentWebSocketActivity) {
        // console.log('🔄 Polling notifications (tab active)');
        fetchAllNotifications();
      } else {
        // console.log('⏸️ Skipping poll (tab hidden or recent WebSocket activity)');
      }
    }, 300000); // 5 minutes - very infrequent polling

    return () => clearInterval(interval);
  }, [socket, fetchAllNotifications]);

  // WebSocket event listeners for real-time updates
  useEffect(() => {
    if (socket) {
      // console.log('Setting up WebSocket listeners for user:', { userRole, userId });

      const handleNewRequest = (data) => {
        // console.log('Received new-request event:', data);
        // Mark WebSocket activity to prevent polling
        window.recentWebSocketActivity = true;
        setTimeout(() => {
          window.recentWebSocketActivity = false;
        }, 5000);
        setNotifications((prev) => {
          // Check if notification already exists to prevent duplicates
          const exists = prev.some((notif) => notif.uuid === data.uuid);
          if (exists) {
            // console.log('New request notification already exists, skipping duplicate:', data.uuid);
            return prev;
          }
          // console.log('Adding new request notification to state:', data.uuid);
          return [data, ...prev];
        });
      };

      const handleNewNotification = (data) => {
        console.log("🔔 Received new-notification event:", data);
        console.log("🔔 Notification type:", data.type);
        console.log("🔔 Notification UUID:", data.uuid);
        console.log("🔔 Notification title:", data.title);
        console.log("🔔 Notification to_user_id:", data.to_user_id);
        console.log("🔔 Notification to_role:", data.to_role);
        console.log("🔔 Current user ID:", userId);
        console.log("🔔 Current user role:", userRole);

        // Check if notification is for this user
        // Match by to_user_id first (most specific), then by to_role (case-insensitive)
        const isForThisUser = data.to_user_id
          ? data.to_user_id === userId
          : data.to_role &&
            userRole &&
            data.to_role.toLowerCase() === userRole.toLowerCase();

        if (!isForThisUser) {
          console.log("🔔 Notification not for this user, skipping:", {
            to_user_id: data.to_user_id,
            to_role: data.to_role,
            current_user_id: userId,
            current_role: userRole,
            match_by_user_id: data.to_user_id === userId,
            match_by_role:
              data.to_role &&
              userRole &&
              data.to_role.toLowerCase() === userRole.toLowerCase(),
          });
          return;
        }

        console.log("🔔 Notification matched for this user:", {
          type: data.type,
          uuid: data.uuid,
          to_user_id: data.to_user_id,
          to_role: data.to_role,
        });

        // Mark WebSocket activity to prevent polling
        window.recentWebSocketActivity = true;
        setTimeout(() => {
          window.recentWebSocketActivity = false;
        }, 5000);

        setNotifications((prev) => {
          const parseTwice = (val) => {
            let parsed = val;
            try {
              if (typeof parsed === "string") parsed = JSON.parse(parsed);
            } catch {
              parsed = String(parsed);
            }
            try {
              if (typeof parsed === "string") parsed = JSON.parse(parsed);
            } catch {
              parsed = String(parsed);
            }
            return parsed;
          };

          const newType = data.type;
          const newData = parseTwice(data.data);
          const newRelatedId =
            (newData &&
              (newData.related_id ||
                newData.trip_id ||
                newData.pengajuan_id)) ||
            data.related_id ||
            "";

          const exists = prev.some((notif) => {
            if (
              notif.type === "return_request" &&
              newType === "return_request"
            ) {
              let nd = notif.data;
              nd = parseTwice(nd);
              const prevRelatedId =
                (nd && (nd.related_id || nd.trip_id || nd.pengajuan_id)) ||
                notif.related_id ||
                "";
              return String(prevRelatedId) === String(newRelatedId);
            }
            return notif.uuid === data.uuid;
          });

          if (exists) {
            return prev;
          }
          return [data, ...prev];
        });
      };

      const handleReturnRequest = (data) => {
        console.log("Received return-request event:", data);
        // Mark WebSocket activity to prevent polling
        window.recentWebSocketActivity = true;
        setTimeout(() => {
          window.recentWebSocketActivity = false;
        }, 5000);
        setNotifications((prev) => {
          // Check if notification already exists to prevent duplicates
          const exists = prev.some((notif) => notif.uuid === data.uuid);
          if (exists) {
            console.log(
              "Return request notification already exists, skipping duplicate:",
              data.uuid
            );
            return prev;
          }
          return [data, ...prev];
        });
      };

      const handleDriverAssigned = (data) => {
        console.log("Received driver-assigned event:", data);
        // Mark WebSocket activity to prevent polling
        window.recentWebSocketActivity = true;
        setTimeout(() => {
          window.recentWebSocketActivity = false;
        }, 5000);
        setNotifications((prev) => {
          // Check if notification already exists to prevent duplicates
          const exists = prev.some((notif) => notif.uuid === data.uuid);
          if (exists) {
            console.log(
              "Driver assigned notification already exists, skipping duplicate:",
              data.uuid
            );
            return prev;
          }
          return [data, ...prev];
        });
      };

      const handleRequestApproved = (data) => {
        console.log("Received request-approved event:", data);
        // Mark WebSocket activity to prevent polling
        window.recentWebSocketActivity = true;
        setTimeout(() => {
          window.recentWebSocketActivity = false;
        }, 5000);
        setNotifications((prev) => {
          // Check if notification already exists to prevent duplicates
          const exists = prev.some((notif) => notif.uuid === data.uuid);
          if (exists) {
            console.log(
              "Request approved notification already exists, skipping duplicate:",
              data.uuid
            );
            return prev;
          }
          return [data, ...prev];
        });
      };

      // Fallback mechanism for when WebSocket fails
      const handleWebSocketError = () => {
        console.log("WebSocket error detected, using polling fallback");
        // Increase polling frequency when WebSocket fails
        const fallbackInterval = setInterval(() => {
          fetchAllNotifications();
        }, 5000); // Poll every 5 seconds

        // Store interval ID for cleanup
        window.fallbackInterval = fallbackInterval;
      };

      const handleNotificationDismissed = (data) => {
        // No longer removing notifications - they are kept as history
        // This event is now deprecated but kept for backward compatibility
        console.log(
          "🔔 Received notification-dismissed event (deprecated):",
          data
        );
      };

      const handleNotificationDeleted = (data) => {
        console.log("🔔 Received notification-deleted event:", data);
        // No longer removing notifications - they are kept as history
        // This event is now deprecated but kept for backward compatibility
      };

      socket.on("new-request", handleNewRequest);
      socket.on("new-notification", handleNewNotification);
      socket.on("return-request", handleReturnRequest);
      socket.on("driver-assigned", handleDriverAssigned);
      socket.on("request-approved", handleRequestApproved);
      const handleNotificationUpdated = (data) => {
        console.log("🔔 Received notification-updated event:", data);
        // Update is_read status (don't remove from UI - all notifications are kept as history)
        setNotifications((prev) =>
          prev.map((notif) =>
            notif.uuid === data.uuid
              ? {
                  ...notif,
                  is_read: data.is_read !== undefined ? data.is_read : true,
                }
              : notif
          )
        );
      };

      socket.on("notification-dismissed", handleNotificationDismissed);
      socket.on("notification-deleted", handleNotificationDeleted);
      socket.on("notification-updated", handleNotificationUpdated);
      socket.on("refresh-notifications", () => {
        console.log(
          "🔄 Received refresh-notifications signal - fetching notifications from server"
        );
        // Force immediate fetch without waiting for polling interval
        fetchAllNotifications();
      });

      // WebSocket error handling
      socket.on("connect_error", (error) => {
        console.log("WebSocket connection error:", error);
        handleWebSocketError();
      });

      socket.on("disconnect", (reason) => {
        console.log("WebSocket disconnected:", reason);
        if (reason === "io server disconnect") {
          // Server disconnected, use fallback
          handleWebSocketError();
        }
      });

      // console.log('WebSocket listeners set up for:', { userRole, userId });

      return () => {
        if (socket) {
          // console.log('Cleaning up WebSocket listeners for:', { userRole, userId });
          socket.off("new-request", handleNewRequest);
          socket.off("new-notification", handleNewNotification);
          socket.off("return-request", handleReturnRequest);
          socket.off("driver-assigned", handleDriverAssigned);
          socket.off("request-approved", handleRequestApproved);
          socket.off("notification-dismissed", handleNotificationDismissed);
          socket.off("notification-deleted", handleNotificationDeleted);
          socket.off("notification-updated", handleNotificationUpdated);
          socket.off("refresh-notifications");
          socket.off("connect_error");
          socket.off("disconnect");
        }

        // Cleanup fallback interval
        if (window.fallbackInterval) {
          clearInterval(window.fallbackInterval);
          delete window.fallbackInterval;
        }
      };
    }
  }, [socket, fetchAllNotifications, userRole, userId]);

  // Expose refresh function to window for external access
  useEffect(() => {
    window.refreshNotifications = async () => {
      try {
        // Try WebSocket first
        if (socket && socket.connected) {
          fetchAllNotifications();
        } else {
          // Fallback to direct API call
          const response = await fetch(apiUrl("/notifications/refresh"), {
            method: "POST",
            credentials: "include",
          });

          if (response.ok) {
            const data = await response.json();
            if (data.notifications) {
              setNotifications(data.notifications);
            }
          } else {
            // Final fallback to regular fetch
            fetchAllNotifications();
          }
        }
      } catch (error) {
        console.error("Error refreshing notifications:", error);
        // Final fallback
        fetchAllNotifications();
      }
    };

    return () => {
      delete window.refreshNotifications;
    };
  }, [socket, fetchAllNotifications, userRole, userId]);

  const dismissNotification = useCallback(async (notificationId) => {
    try {
      const response = await fetch(
        apiUrl(`/notifications/${notificationId}/dismiss`),
        {
          method: "PATCH",
          credentials: "include",
        }
      );

      if (response.status === 200) {
        // Notification was marked as read, update is_read status (don't remove from UI)
        setNotifications((prev) =>
          prev.map((n) =>
            n.uuid === notificationId ? { ...n, is_read: true } : n
          )
        );
      } else {
        console.error("Error marking notification as read:", response.status);
      }
    } catch (error) {
      console.error("Error marking notification as read:", error);
    }
  }, []);

  useEffect(() => {
    const handleDismissInspectionEvent = (event) => {
      const { tripId, notificationUuid } = event.detail || {};

      if (notificationUuid) {
        dismissNotification(notificationUuid);
      }

      if (tripId) {
        // No longer removing notifications - they are kept as history
        // Just refresh to get updated is_read status
        setTimeout(() => {
          fetchAllNotifications();
        }, 150);
      }
    };

    window.addEventListener(
      "dismiss-inspection-notification",
      handleDismissInspectionEvent
    );

    return () => {
      window.removeEventListener(
        "dismiss-inspection-notification",
        handleDismissInspectionEvent
      );
    };
  }, [dismissNotification, fetchAllNotifications]);

  const getNotificationIcon = (type) => {
    switch (type) {
      case "new_request":
        return <FaPaperPlane className="w-3 h-3 text-blue-500" />;
      case "reimburse_submitted":
        return <FaPaperPlane className="w-3 h-3 text-blue-500" />;
      case "maintenance_alert":
        return <FaCar className="w-3 h-3 text-orange-500" />;
      case "policy_update":
        return <FaInfoCircle className="w-3 h-3 text-green-500" />;
      case "urgent_alert":
        return <FaExclamationTriangle className="w-3 h-3 text-red-500" />;
      case "return_approved":
        return <FaPaperPlane className="w-3 h-3 text-blue-500" />;
      case "return_request":
        return <FaPaperPlane className="w-3 h-3 text-blue-500" />;
      case "driver_assigned":
        return <FaCar className="w-3 h-3 text-green-500" />;
      case "request_approved":
        return <FaCheckCircle className="w-3 h-3 text-green-500" />;
      case "request_rejected":
        return <FaExclamationTriangle className="w-3 h-3 text-red-500" />;
      case "reimburse_approved":
      case "reimburse_approved_with_proof":
        return <FaCheckCircle className="w-3 h-3 text-green-500" />;
      case "reimburse_rejected":
        return <FaExclamationTriangle className="w-3 h-3 text-red-500" />;
      case "otp_ready":
        return <FaKey className="w-3 h-3 text-purple-500" />;
      case "inspection_pending":
        return <FaCar className="w-3 h-3 text-orange-500" />;
      case "inspection_rejected":
        return <FaExclamationTriangle className="w-3 h-3 text-red-500" />;
      case "advance_submitted":
        return <FaPaperPlane className="w-3 h-3 text-blue-500" />;
      case "advance_approved":
        return <FaCheckCircle className="w-3 h-3 text-green-500" />;
      case "advance_rejected":
        return <FaExclamationTriangle className="w-3 h-3 text-red-500" />;
      case "wallet_topup":
        return <FaMoneyBillWave className="w-3 h-3 text-green-500" />;
      default:
        return <FaBell className="w-3 h-3 text-gray-500" />;
    }
  };

  const renderNotification = (notification, index) => {
    return (
      <div
        key={notification.uuid || `notification-${index}`}
        className={`p-4 border-b border-gray-200 hover:bg-gray-50 transition-colors ${getNotificationBgColor(
          notification.type,
          notification.is_read
        )} border-l-4`}
      >
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-start space-x-3 flex-1 min-w-0">
            <div className="flex-shrink-0 mt-0.5">
              <div className="p-2 rounded-full bg-white shadow-sm">
                {(() => {
                  // Log if type is invalid or missing
                  if (!notification.type || notification.type.trim() === "") {
                    console.warn("⚠️ Notification with invalid/missing type:", {
                      uuid: notification.uuid,
                      title: notification.title,
                      content: notification.content?.substring(0, 50),
                    });
                  }
                  return getNotificationIcon(notification.type);
                })()}
              </div>
            </div>
            <div className="flex-1 min-w-0">
              <p className="text-sm font-semibold text-gray-900 leading-tight mb-1">
                {notification.title}
              </p>
              {notification.type === "return_request" ? (
                // Special formatting for return_request notifications
                <div className="text-xs text-gray-600 mt-1">
                  {(() => {
                    try {
                      const content = notification.content;

                      // Split content by \n\n to get main message, reason, and model info
                      const parts = content.split("\n\n");
                      const mainMessage = parts[0] || "";
                      const reasonLine = parts[1] || "";
                      const modelLine = parts[2] || "";

                      return (
                        <div>
                          <p className="font-medium text-gray-800">
                            {mainMessage}
                          </p>
                          {reasonLine && (
                            <p className="text-gray-600 mt-1">{reasonLine}</p>
                          )}
                          {modelLine && (
                            <p className="text-gray-500 mt-1">{modelLine}</p>
                          )}
                        </div>
                      );
                    } catch {
                      return <p>{notification.content}</p>;
                    }
                  })()}
                </div>
              ) : notification.type === "driver_assigned" ? (
                // Special formatting for driver_assigned notifications
                <div className="text-xs text-gray-600 mt-1">
                  {(() => {
                    try {
                      const data =
                        typeof notification.data === "string"
                          ? JSON.parse(notification.data)
                          : notification.data;
                      const content = notification.content;

                      return (
                        <div>
                          <p className="font-medium text-green-700">
                            {content}
                          </p>
                          {data.user && (
                            <p className="text-gray-500 mt-1">
                              Penumpang: {data.user.name}
                            </p>
                          )}
                          {data.borrowed_at_plan && (
                            <p className="text-gray-500 mt-1">
                              Jadwal:{" "}
                              {new Date(
                                data.borrowed_at_plan
                              ).toLocaleDateString("id-ID")}
                            </p>
                          )}
                          {data.purpose && (
                            <p className="text-gray-500 mt-1">
                              Tujuan: {data.purpose}
                            </p>
                          )}
                        </div>
                      );
                    } catch {
                      return <p>{notification.content}</p>;
                    }
                  })()}
                </div>
              ) : notification.type === "request_approved" ? (
                // Special formatting for request_approved notifications
                <div className="text-xs text-gray-600 mt-1">
                  {(() => {
                    try {
                      const data =
                        typeof notification.data === "string"
                          ? JSON.parse(notification.data)
                          : notification.data;
                      const content = notification.content;

                      return (
                        <div>
                          <p className="font-medium text-green-700">
                            {content}
                          </p>
                          {data.user && (
                            <p className="text-gray-500 mt-1">
                              Penumpang: {data.user.name}
                            </p>
                          )}
                          {data.borrowed_at_plan && (
                            <p className="text-gray-500 mt-1">
                              Jadwal:{" "}
                              {new Date(
                                data.borrowed_at_plan
                              ).toLocaleDateString("id-ID")}
                            </p>
                          )}
                          {data.purpose && (
                            <p className="text-gray-500 mt-1">
                              Tujuan: {data.purpose}
                            </p>
                          )}
                        </div>
                      );
                    } catch {
                      return <p>{notification.content}</p>;
                    }
                  })()}
                </div>
              ) : notification.type === "reimburse_submitted" ? (
                <div className="text-xs text-gray-600 mt-1">
                  {(() => {
                    try {
                      const data =
                        typeof notification.data === "string"
                          ? JSON.parse(notification.data)
                          : notification.data;
                      return (
                        <div>
                          {data?.submitter_name && data?.submitter_role ? (
                            <p className="text-gray-500 mt-1">
                              <span className="font-semibold">
                                Yang Mengajukan:
                              </span>{" "}
                              {data.submitter_name} ({data.submitter_role})
                            </p>
                          ) : data?.driver_name &&
                            data.driver_name !== "Unknown Driver" ? (
                            <p className="text-gray-500 mt-1">
                              <span className="font-semibold">Driver:</span>{" "}
                              {data.driver_name}
                            </p>
                          ) : null}
                          {data?.amount != null && (
                            <p className="text-gray-500 mt-1">
                              Jumlah: Rp{" "}
                              {Number(data.amount || 0).toLocaleString("id-ID")}
                            </p>
                          )}
                          {data?.description && (
                            <p className="text-gray-500 mt-1">
                              Keterangan: {data.description}
                            </p>
                          )}
                        </div>
                      );
                    } catch {
                      console.warn(
                        "⚠️ Failed to parse reimburse_submitted notification data:",
                        {
                          uuid: notification.uuid,
                          error: undefined,
                          rawData: notification.data,
                          content: notification.content,
                        }
                      );
                      return <p>{notification.content}</p>;
                    }
                  })()}
                </div>
              ) : notification.type === "reimburse_approved" ||
                notification.type === "reimburse_approved_with_proof" ? (
                <div className="text-xs text-gray-600 mt-1">
                  {(() => {
                    try {
                      const data =
                        typeof notification.data === "string"
                          ? JSON.parse(notification.data)
                          : notification.data;
                      return (
                        <div>
                          <p className="font-medium text-green-700">
                            {notification.content}
                          </p>
                          {data?.amount != null && (
                            <p className="text-gray-500 mt-1">
                              Jumlah: Rp{" "}
                              {Number(data.amount || 0).toLocaleString("id-ID")}
                            </p>
                          )}
                          {notification.type ===
                            "reimburse_approved_with_proof" &&
                            data?.transfer_proof &&
                            userRole !== "Employee" && (
                              <p className="text-blue-600 mt-1 font-medium"></p>
                            )}
                        </div>
                      );
                    } catch {
                      return <p>{notification.content}</p>;
                    }
                  })()}
                </div>
              ) : notification.type === "reimburse_rejected" ? (
                <div className="text-xs text-gray-600 mt-1">
                  {(() => {
                    try {
                      const data =
                        typeof notification.data === "string"
                          ? JSON.parse(notification.data)
                          : notification.data;
                      return (
                        <div>
                          {data?.amount != null && (
                            <p className="text-gray-500 mt-1">
                              Ditolak: Rp{" "}
                              {Number(data.amount || 0).toLocaleString("id-ID")}
                            </p>
                          )}
                          {data?.rejection_reason && (
                            <p className="text-gray-500 mt-1">
                              Alasan: {data.rejection_reason}
                            </p>
                          )}
                        </div>
                      );
                    } catch {
                      return <p>{notification.content}</p>;
                    }
                  })()}
                </div>
              ) : notification.type === "inspection_pending" ? (
                // Special formatting for inspection_pending notifications
                <div className="text-xs text-gray-600 mt-1">
                  {(() => {
                    try {
                      let data =
                        typeof notification.data === "string"
                          ? JSON.parse(notification.data)
                          : notification.data;
                      // Handle double-encoded JSON
                      if (typeof data === "string") {
                        data = JSON.parse(data);
                      }
                      const content = notification.content;

                      return (
                        <div>
                          <p className="font-medium text-orange-700">
                            {content}
                          </p>
                          {data?.driver && (
                            <p className="text-gray-500 mt-1">
                              Driver: {data.driver.name || data.driver}
                            </p>
                          )}
                          {data?.mobil && (
                            <p className="text-gray-500 mt-1">
                              Mobil:{" "}
                              {data.mobil.nama || data.mobil.merk || data.mobil}{" "}
                              - {data.mobil.no_polisi || ""}
                            </p>
                          )}
                          {data?.purpose && (
                            <p className="text-gray-500 mt-1">
                              Tujuan: {data.purpose}
                            </p>
                          )}
                        </div>
                      );
                    } catch {
                      return (
                        <p className="text-gray-700">{notification.content}</p>
                      );
                    }
                  })()}
                </div>
              ) : notification.type === "inspection_rejected" ? (
                // Special formatting for inspection_rejected notifications
                <div className="text-xs text-gray-600 mt-1">
                  {(() => {
                    try {
                      let data =
                        typeof notification.data === "string"
                          ? JSON.parse(notification.data)
                          : notification.data;
                      // Handle double-encoded JSON
                      if (typeof data === "string") {
                        data = JSON.parse(data);
                      }
                      const content = notification.content;

                      const reasonLineMatch =
                        content.match(/Alasan:\s*([^]+)$/i);
                      const inlineReason = reasonLineMatch
                        ? reasonLineMatch[1].trim()
                        : null;
                      const detailReason =
                        data?.rejection_reason || inlineReason;

                      return (
                        <div>
                          <p className="font-medium text-red-700">
                            {content.replace(/\s*Alasan:\s*[^]+$/i, "").trim()}
                          </p>
                          {detailReason && (
                            <p className="text-red-600 mt-1 font-semibold">
                              Alasan: {detailReason}
                            </p>
                          )}
                          {data?.mobil && (
                            <p className="text-gray-500 mt-1">
                              Mobil:{" "}
                              {data.mobil.nama || data.mobil.merk || data.mobil}{" "}
                              - {data.mobil.no_polisi || ""}
                            </p>
                          )}
                        </div>
                      );
                    } catch {
                      return (
                        <p className="text-gray-700">{notification.content}</p>
                      );
                    }
                  })()}
                </div>
              ) : notification.type === "wallet_topup" ? (
                <div className="text-xs text-gray-600 mt-1">
                  {(() => {
                    try {
                      const data =
                        typeof notification.data === "string"
                          ? JSON.parse(notification.data)
                          : notification.data;
                      // Clean content - remove any "Keterangan" or "Saldo saat ini" that might be in old notifications
                      const cleanContent = notification.content
                        .replace(/\s*Keterangan:.*$/i, "")
                        .replace(/\s*Saldo saat ini:.*$/i, "")
                        .trim();

                      return (
                        <div>
                          <p className="font-medium text-green-700">
                            {cleanContent}
                          </p>
                          {data?.description && data.description.trim() && (
                            <p className="text-gray-500 mt-1">
                              Keterangan: {data.description.trim()}
                            </p>
                          )}
                        </div>
                      );
                    } catch {
                      return (
                        <p className="font-medium text-green-700">
                          {notification.content}
                        </p>
                      );
                    }
                  })()}
                </div>
              ) : notification.type === "advance_approved" ? (
                <div className="text-xs text-gray-600 mt-1">
                  {(() => {
                    try {
                      const data =
                        typeof notification.data === "string"
                          ? JSON.parse(notification.data)
                          : notification.data;
                      return (
                        <div>
                          <p className="font-medium text-green-700">
                            {notification.content}
                          </p>
                          {data?.amount != null && (
                            <p className="text-gray-500 mt-1">
                              Jumlah: Rp{" "}
                              {Number(data.amount || 0).toLocaleString("id-ID")}
                            </p>
                          )}
                        </div>
                      );
                    } catch {
                      return <p>{notification.content}</p>;
                    }
                  })()}
                </div>
              ) : notification.type === "advance_rejected" ? (
                <div className="text-xs text-gray-600 mt-1">
                  {(() => {
                    try {
                      const data =
                        typeof notification.data === "string"
                          ? JSON.parse(notification.data)
                          : notification.data;
                      return (
                        <div>
                          <p className="font-medium text-red-700">
                            {notification.content}
                          </p>
                          {data?.amount != null && (
                            <p className="text-gray-500 mt-1">
                              Ditolak: Rp{" "}
                              {Number(data.amount || 0).toLocaleString("id-ID")}
                            </p>
                          )}
                          {data?.rejection_reason && (
                            <p className="text-gray-500 mt-1">
                              Alasan: {data.rejection_reason}
                            </p>
                          )}
                        </div>
                      );
                    } catch {
                      return <p>{notification.content}</p>;
                    }
                  })()}
                </div>
              ) : notification.type === "advance_submitted" ? (
                <div className="text-xs text-gray-600 mt-1">
                  {(() => {
                    try {
                      const data =
                        typeof notification.data === "string"
                          ? JSON.parse(notification.data)
                          : notification.data;
                      return (
                        <div>
                          {(data?.user_name || data?.employee_name) && (
                            <p className="text-gray-500 mt-1">
                              {/* Tampilkan role dinamis: Employee atau Driver berdasarkan from_role atau user_role di data */}
                              {notification.from_role ||
                                data?.user_role ||
                                "Employee"}
                              : {data.user_name || data.employee_name}
                              {data?.user_nip || data?.employee_nip ? (
                                <span className="text-gray-400 ml-1">
                                  ({data.user_nip || data.employee_nip})
                                </span>
                              ) : null}
                            </p>
                          )}
                          {(data?.amount != null ||
                            data?.requested_amount != null) && (
                            <p className="text-gray-500 mt-1">
                              Jumlah: Rp{" "}
                              {Number(
                                data.amount || data.requested_amount || 0
                              ).toLocaleString("id-ID")}
                            </p>
                          )}
                          {data?.description && (
                            <p className="text-gray-500 mt-1">
                              Keterangan: {data.description}
                            </p>
                          )}
                        </div>
                      );
                    } catch {
                      return <p>{notification.content}</p>;
                    }
                  })()}
                </div>
              ) : (
                <>
                  <p className="text-xs text-gray-700 leading-relaxed">
                    {notification.content}
                  </p>
                  {notification.data && (
                    <p className="text-xs text-gray-500 mt-1.5">
                      {(() => {
                        try {
                          const data =
                            typeof notification.data === "string"
                              ? JSON.parse(notification.data)
                              : notification.data;
                          if (data.mobil)
                            return `${data.mobil.nama} - ${data.mobil.merk}`;
                          if (data.payment)
                            return `Pembayaran: ${data.payment.amount}`;
                          return "";
                        } catch {
                          return "";
                        }
                      })()}
                    </p>
                  )}
                </>
              )}
              <div className="mt-2 flex items-center justify-between">
                <p
                  className="text-xs text-blue-600 font-medium cursor-pointer hover:text-blue-800 transition-colors"
                  onClick={(e) => {
                    e.stopPropagation(); // Prevent double click
                    console.log("🔔 NotifBell - Notification link clicked:", {
                      type: notification.type,
                      uuid: notification.uuid,
                      title: notification.title,
                      rawData: notification.data,
                      dataType: typeof notification.data,
                      related_id: notification.related_id,
                    });

                    // Ensure data is parsed if needed
                    let parsedNotification = { ...notification };
                    if (
                      parsedNotification.data &&
                      typeof parsedNotification.data === "string"
                    ) {
                      try {
                        parsedNotification.data = JSON.parse(
                          parsedNotification.data
                        );
                        console.log(
                          "📦 NotifBell - Parsed notification data:",
                          parsedNotification.data
                        );
                      } catch {
                        console.warn(
                          "⚠️ NotifBell - Failed to parse notification data:",
                          undefined
                        );
                      }
                    }

                    onNotificationClick(parsedNotification);
                    setShowDropdown(false);
                    // Mark notification as read (don't remove - all notifications are kept as history)
                    if (notification.uuid && !notification.is_read) {
                      dismissNotification(notification.uuid);
                    }
                  }}
                >
                  {notification.type === "reimburse_approved_with_proof"
                    ? "Klik untuk melihat detail & bukti transfer"
                    : "Klik untuk melihat detail"}
                </p>
                {notification.createdAt && (
                  <span className="text-xs text-gray-400">
                    {new Date(notification.createdAt).toLocaleTimeString(
                      "id-ID",
                      { hour: "2-digit", minute: "2-digit" }
                    )}
                  </span>
                )}
              </div>
            </div>
          </div>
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
        <FaBell className="text-xs sm:text-sm md:text-base" />
        {unreadCount > 0 && (
          <div className="absolute -top-1 -right-1 inline-flex items-center justify-center min-w-[14px] h-3.5 px-0.5 text-[9px] sm:min-w-[16px] sm:h-4 sm:px-1 sm:text-[10px] bg-red-500 text-white font-bold rounded-full">
            {unreadCount > 9 ? "9+" : unreadCount}
          </div>
        )}
      </button>

      {/* Notification Dropdown */}
      {showDropdown && (
        <div className="fixed left-1/2 -translate-x-1/2 top-16 sm:absolute sm:top-full sm:left-auto sm:right-0 sm:translate-x-0 mt-2 w-[95vw] sm:w-80 max-w-[95vw] bg-white rounded-lg shadow-lg border border-gray-200 z-[100]">
          <div className="p-3 border-b border-gray-200">
            <div className="flex items-center justify-between">
              <h3 className="font-semibold text-gray-800">Notifikasi</h3>
              <button
                onClick={() => setShowDropdown(false)}
                className="text-gray-400 hover:text-gray-600"
              >
                <FaTimes className="w-4 h-4" />
              </button>
            </div>
          </div>

          <div className="max-h-[60vh] overflow-y-auto">
            {latestNotifications.length === 0 ? (
              <div className="p-4 text-center text-gray-500">
                <FaBell className="w-8 h-8 mx-auto mb-2 text-gray-300" />
                <p className="text-sm">Tidak ada notifikasi</p>
              </div>
            ) : (
              latestNotifications.map((notification, index) =>
                renderNotification(notification, index)
              )
            )}
          </div>

          {/* Button Riwayat Notifikasi */}
          <div className="p-3 border-t border-gray-200">
            <button
              onClick={() => {
                setShowDropdown(false);
                navigate("/riwayat-notifikasi");
              }}
              className="w-full flex items-center justify-center gap-2 px-4 py-2 text-sm font-medium text-blue-600 hover:text-blue-800 hover:bg-blue-50 rounded-lg transition-colors"
            >
              <FaHistory className="w-4 h-4" />
              <span>Riwayat Notifikasi ({notifications.length})</span>
            </button>
          </div>
        </div>
      )}
    </div>
  );
};

export default NotifBell;
