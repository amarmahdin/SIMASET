import React, { useState } from "react";
import { useSelector } from "react-redux";
import { useLocation, useNavigate } from "react-router-dom";
import { FaBell, FaEnvelope, FaUser, FaBars } from "react-icons/fa";
import NotifBell from "./NotifBell";
import NotifMessage from "./NotifMessage";
import OTPInputPopup from "./OTPInputPopup";
import ProfilePopup from "./ProfilePopup";
import { apiUrl } from "../utils/apiBase";

const Navbar = ({ onMenuClick }) => {
  const { user, role } = useSelector((state) => state.auth);
  const location = useLocation();
  const navigate = useNavigate();
  const [showOTPPopup, setShowOTPPopup] = useState(false);
  const [selectedPermintaan, setSelectedPermintaan] = useState(null);
  const [showProfilePopup, setShowProfilePopup] = useState(false);

  const getBreadcrumb = () => {
    const path = location.pathname;
    if (
      path.startsWith("/users") &&
      !path.includes("/edit") &&
      !path.includes("/add") &&
      !path.includes("/detail")
    )
      return ["Pengguna", "Data Pengguna"];
    if (path === "/users/add") return ["Pengguna", "Tambah Pengguna"];
    if (path.startsWith("/users/edit/"))
      return ["Pengguna", "Data Pengguna", "Edit Pengguna"];
    if (path.startsWith("/users/detail/"))
      return ["Pengguna", "Data Pengguna", "Detail Pengguna"];
    if (path === "/pengemudi") return ["Pengemudi", "Data Saya"];
    if (path.startsWith("/pengemudi/detail/"))
      return ["Pengemudi", "Data Saya", "Detail Pengemudi"];
    if (path === "/driver/history") return ["Pengemudi", "Riwayat Pengemudi"];
    if (path === "/driver/return/history") return ["Pengemudi", "Riwayat Return"];
    if (path.startsWith("/permintaan/detail/") && role === "Driver")
      return ["Pengemudi", "Riwayat Pengemudi", "Detail Perjalanan"];
    if (
      path.startsWith("/mobils") &&
      !path.includes("/add") &&
      !path.includes("/edit") &&
      !path.includes("/detail")
    )
      return ["Mobil", "Data Mobil"];
    if (path === "/mobils/add") return ["Mobil", "Tambah Mobil"];
    if (path.startsWith("/mobils/edit/"))
      return ["Mobil", "Data Mobil", "Edit Mobil"];
    if (path.startsWith("/mobils/detail/"))
      return ["Mobil", "Data Mobil", "Detail Mobil"];
    if (
      path.startsWith("/jabatan") &&
      !path.includes("/add") &&
      !path.includes("/edit") &&
      !path.includes("/detail") &&
      !path.includes("/user-permissions")
    )
      return ["Jabatan", "Data Jabatan"];
    if (path === "/jabatan/add")
      return ["Jabatan", "Data Jabatan", "Tambah Jabatan"];
    if (path.startsWith("/jabatan/edit/"))
      return ["Jabatan", "Data Jabatan", "Edit Jabatan"];
    if (path.startsWith("/jabatan/detail/"))
      return ["Jabatan", "Data Jabatan", "Detail Jabatan"];
    if (path.startsWith("/jabatan/user-permissions/"))
      return [
        "Jabatan",
        "Data Jabatan",
        "Detail Jabatan",
        "Manage Permissions Per User",
      ];
    if (path === "/pengajuan") return ["Pengajuan", "Semua Pengajuan"];
    if (path === "/pengajuan/add")
      return ["Pengajuan", "Semua Pengajuan", "Tambah Pengajuan"];
    if (path.startsWith("/pengajuan/edit/"))
      return ["Pengajuan", "Semua Pengajuan", "Edit Pengajuan"];
    if (path.startsWith("/pengajuan/detail/"))
      return ["Pengajuan", "Semua Pengajuan", "Detail Pengajuan"];
    if (path === "/pengajuan/riwayat")
      return ["Pengajuan", "Riwayat Pengajuan"];
    if (path === "/permintaan") return ["Permintaan", "Semua Permintaan"];
    if (path.startsWith("/permintaan/detail/"))
      return ["Permintaan", "Semua Permintaan", "Detail Permintaan"];
    if (path.startsWith("/permintaan/edit/"))
      return ["Permintaan", "Semua Permintaan", "Edit Permintaan"];
    if (path === "/permintaan/add")
      return ["Permintaan", "Semua Permintaan", "Tambah Permintaan"];
    if (path === "/permintaan/pending")
      return ["Permintaan", "Pending Permintaan"];
    if (path === "/permintaan/borrowed")
      return ["Permintaan", "Borrowed Permintaan"];
    if (path === "/permintaan/returned")
      return ["Permintaan", "Returned Permintaan"];
    if (path === "/reimburse/history") {
      if (role === "Driver") return ["Pengemudi", "Riwayat Reimburse"];
      if (role === "Employee") return ["Pengajuan", "Riwayat Reimburse"];
      if (role === "Finance" || role === "Human Resource Development" || role === "Superadmin" || role === "Administrator") return ["Finance", "Riwayat Reimburse"];
      return ["Reimburse", "Riwayat Reimburse"];
    }
    if (path === "/wallet/history") {
      if (role === "Finance" || role === "Human Resource Development" || role === "Superadmin" || role === "Administrator") return ["Finance", "Riwayat Wallet"];
      if (role === "Driver") return ["Pengemudi", "Riwayat Wallet"];
      return ["Pengajuan", "Riwayat Wallet"];
    }
    if (path === "/wallet/expense/new") {
      if (role === "Finance" || role === "Human Resource Development" || role === "Superadmin" || role === "Administrator")
        return ["Finance", "Riwayat Wallet", "Penggunaan Saldo"];
      if (role === "Driver")
        return ["Pengemudi", "Riwayat Wallet", "Penggunaan Saldo"];
      return ["Pengajuan", "Riwayat Wallet", "Penggunaan Saldo"];
    }
    if (path.startsWith("/wallet/expense/detail/")) {
      if (role === "Finance" || role === "Human Resource Development" || role === "Superadmin" || role === "Administrator")
        return ["Finance", "Riwayat Wallet", "Detail Pengeluaran"];
      if (role === "Driver")
        return ["Pengemudi", "Riwayat Wallet", "Detail Pengeluaran"];
      return ["Pengajuan", "Riwayat Wallet", "Detail Pengeluaran"];
    }
    if (path.startsWith("/wallet/topup/detail/")) {
      if (role === "Finance" || role === "Human Resource Development" || role === "Superadmin" || role === "Administrator")
        return ["Finance", "Riwayat Wallet", "Detail Top Up"];
      if (role === "Driver")
        return ["Pengemudi", "Riwayat Wallet", "Detail Top Up"];
      return ["Pengajuan", "Riwayat Wallet", "Detail Top Up"];
    }
    if (path.startsWith("/reimburse/detail/")) {
      if (role === "Finance" || role === "Human Resource Development" || role === "Superadmin" || role === "Administrator")
        return ["Finance", "Riwayat Reimburse", "Detail Reimburse"];
      if (role === "Driver")
        return ["Pengemudi", "Riwayat Reimburse", "Detail Reimburse"];
      if (role === "Employee")
        return ["Pengajuan", "Riwayat Reimburse", "Detail Reimburse"];
      return ["Reimburse", "Detail Reimburse"];
    }
    if (path === "/inspection/history") {
      if (role === "Superadmin" || role === "Administrator" || role === "Human Resource Development" || role === "Cars Coordinator")
        return ["Kordinator Mobil", "Riwayat Inspeksi"];
      return ["Kordinator Mobil", "Riwayat Inspeksi"];
    }
    if (path === "/driver/inspection/history")
      return ["Pengemudi", "Riwayat Inspeksi"];
    if (path.startsWith("/inspection/detail/")) {
      if (role === "Driver") {
        return ["Pengemudi", "Riwayat Inspeksi", "Detail Inspeksi"];
      }
      if (role === "Superadmin" || role === "Administrator" || role === "Human Resource Development" || role === "Cars Coordinator")
        return ["Kordinator Mobil", "Riwayat Inspeksi", "Detail Inspeksi"];
      return ["Kordinator Mobil", "Riwayat Inspeksi", "Detail Inspeksi"];
    }
    if (path === "/return/history") {
      if (role === "Superadmin" || role === "Administrator" || role === "Human Resource Development" || role === "Cars Coordinator")
        return ["Kordinator Mobil", "Riwayat Return"];
      return ["Kordinator Mobil", "Riwayat Return"];
    }
    if (path.startsWith("/return-pending/detail/")) {
      if (role === "Driver") {
        return ["Pengemudi", "Riwayat Return", "Detail Return"];
      }
      if (role === "Superadmin" || role === "Administrator" || role === "Human Resource Development" || role === "Cars Coordinator")
        return ["Kordinator Mobil", "Riwayat Return", "Detail Return"];
      return ["Kordinator Mobil", "Riwayat Return", "Detail Return"];
    }
    if (path === "/finance/advance") return ["Top Up Saldo"];
    if (path.startsWith("/advance/detail/")) {
      if (role === "Finance" || role === "Human Resource Development" || role === "Superadmin" || role === "Administrator")
        return ["Finance", "Riwayat Wallet", "Detail Advance"];
      if (role === "Driver")
        return ["Pengemudi", "Riwayat Wallet", "Detail Advance"];
      return ["Pengajuan", "Riwayat Wallet", "Detail Advance"];
    }
    if (path === "/riwayat-notifikasi") return ["Dashboard", "Daftar Notifikasi"];
    if (path === "/riwayat-message") return ["Dashboard", "Daftar Message"];
    if (path === "/pengemudi/data") {
      if (role === "Superadmin" || role === "Human Resource Development" || role === "Administrator")
        return ["Pengemudi", "Perjalanan"];
      return ["Pengemudi", "Perjalanan"];
    }
    if (path.startsWith("/pengemudi/data/detail/")) {
      if (role === "Superadmin" || role === "Human Resource Development" || role === "Administrator")
        return ["Pengemudi", "Perjalanan", "Detail Perjalanan"];
      return ["Pengemudi", "Perjalanan", "Detail Perjalanan"];
    }
    if (path === "/dashboardfinance" || path === "/dashboard/finance")
      return [];
    if (path === "/setting-kop-surat")
      return ["Setting Kop Surat"];
    return [];
  };

  const breadcrumb = getBreadcrumb();

  const getReimburseNavigationState = (fallbackView = "recent") => {
    // Finance and admin roles should have access to finance dashboard
    const financeRoles = [
      "Finance",
      "Superadmin",
      "Administrator",
      "Human Resource Development",
    ];
    const isFinanceRole = financeRoles.includes(role);

    if (isFinanceRole) {
      return {
        state: {
          from:
            location.pathname === "/dashboardfinance"
              ? location.pathname
              : "/dashboardfinance",
          financeView:
            location.pathname === "/dashboardfinance"
              ? (location.state && location.state.financeView) || fallbackView
              : fallbackView,
        },
      };
    }
    return {
      state: {
        from: `${location.pathname}${location.search}`,
      },
    };
  };

  return (
    <div className="h-[112px] lg:h-[112px]">
      <div className="h-[58px] border-b border-gray-300 flex justify-between items-center px-2 sm:px-3 md:px-4 lg:px-6 gap-1 sm:gap-2">
        <div className="flex items-center flex-1 min-w-0 overflow-hidden">
          <button
            onClick={onMenuClick}
            aria-label="Toggle sidebar menu"
            className="lg:hidden mr-1.5 sm:mr-2 md:mr-3 p-1.5 sm:p-2 rounded-md bg-gray-200 hover:bg-gray-300 focus:outline-none focus:ring-2 focus:ring-offset-1 focus:ring-blue-500 flex-shrink-0"
          >
            <FaBars className="text-gray-700 w-4 h-4 sm:w-5 sm:h-5 md:w-6 md:h-6" />
          </button>
          <h1 className="font-bold text-[10px] min-[375px]:text-xs sm:text-sm md:text-base lg:text-lg xl:text-xl truncate leading-tight">
            <span className="hidden min-[375px]:inline">
              Selamat Datang di{" "}
            </span>
            <span className="min-[375px]:hidden">Selamat Datang </span>
            <strong className="text-[#28a745] whitespace-nowrap">SIMASET</strong>
          </h1>
        </div>
        <div className="flex items-center gap-1 sm:gap-1.5 md:gap-2 lg:gap-3 flex-shrink-0">
          <div className="flex items-center gap-1 sm:gap-1.5 md:gap-2 lg:gap-3">
            {/* Universal Bell Icon - Show for all roles */}
            <div className="relative">
              <NotifBell
                onNotificationClick={(notification) => {
                  console.log("🎯 Navbar onNotificationClick called:", {
                    type: notification.type,
                    uuid: notification.uuid,
                    title: notification.title,
                    role: role,
                    fullNotification: notification,
                  });
                  console.log("🎯 Navbar - Notification type check:", {
                    type: notification.type,
                    typeString: String(notification.type),
                    typeLength: notification.type?.length,
                    isReimburseSubmitted:
                      notification.type === "reimburse_submitted",
                    strictEqual: notification.type === "reimburse_submitted",
                    includes: notification.type?.includes(
                      "reimburse_submitted"
                    ),
                  });
                  // Handle different notification types
                  switch (notification.type) {
                    case "new_request":
                      try {
                        let data =
                          typeof notification.data === "string"
                            ? JSON.parse(notification.data)
                            : notification.data;
                        if (data?.pengajuan_id) {
                          navigate(`/permintaan/edit/${data.pengajuan_id}`);
                        } else {
                          console.warn(
                            "pengajuan_id not found in notification data:",
                            notification
                          );
                        }
                      } catch (e) {
                        console.warn("Error parsing notification data:", e);
                      }
                      break;

                    case "maintenance_alert":
                      if (notification.data?.mobil_id) {
                        navigate(
                          `/mobils/maintenance/${notification.data.mobil_id}`
                        );
                      } else {
                        console.warn(
                          "mobil_id not found in notification data:",
                          notification
                        );
                      }
                      break;

                    case "policy_update":
                      if (notification.data?.policy_id) {
                        navigate(
                          `/policies/detail/${notification.data.policy_id}`
                        );
                      } else {
                        console.warn(
                          "policy_id not found in notification data:",
                          notification
                        );
                      }
                      break;

                    case "return_approved":
                      try {
                        let data =
                          typeof notification.data === "string"
                            ? JSON.parse(notification.data)
                            : notification.data;
                        if (data?.pengajuan_uuid || data?.pengajuan_id) {
                          const pengajuanId =
                            data.pengajuan_uuid || data.pengajuan_id;
                          // For Driver, navigate to DetailReturnPending; for Employee, navigate to detail pengajuan
                          if (role === "Driver") {
                            navigate(`/return-pending/detail/${pengajuanId}`);
                          } else {
                            navigate(`/pengajuan/detail/${pengajuanId}`);
                          }
                        } else {
                          console.warn(
                            "pengajuan_uuid not found in return_approved notification:",
                            notification
                          );
                        }
                      } catch (e) {
                        console.warn(
                          "Error parsing return_approved notification data:",
                          e
                        );
                      }
                      break;

                    case "urgent_alert":
                      if (notification.data?.alert_id) {
                        navigate(
                          `/alerts/detail/${notification.data.alert_id}`
                        );
                      } else {
                        console.warn(
                          "alert_id not found in notification data:",
                          notification
                        );
                      }
                      break;

                    case "return_request":
                      try {
                        let data =
                          typeof notification.data === "string"
                            ? JSON.parse(notification.data)
                            : notification.data;
                        // Handle double-encoded JSON
                        if (typeof data === "string") {
                          data = JSON.parse(data);
                        }
                        if (data?.related_id) {
                          // For Cars Coordinator, navigate to DetailReturnPending
                          navigate(
                            `/return-pending/detail/${data.related_id}`,
                            {
                              state: {
                                from: `${location.pathname}${location.search}`,
                              },
                            }
                          );
                        } else {
                          console.warn(
                            "related_id not found in return_request notification data:",
                            notification
                          );
                        }
                      } catch (e) {
                        console.warn(
                          "Error parsing return_request notification data:",
                          e
                        );
                      }
                      break;

                    case "inspection_pending":
                      try {
                        console.log(
                          "🔔 inspection_pending notification clicked:",
                          {
                            notification,
                            role,
                            notificationType: notification.type,
                            rawData: notification.data,
                          }
                        );

                        let data =
                          typeof notification.data === "string"
                            ? JSON.parse(notification.data)
                            : notification.data;
                        // Handle double-encoded JSON
                        if (typeof data === "string") {
                          try {
                            data = JSON.parse(data);
                            console.log("📦 Parsed double-encoded JSON:", data);
                          } catch (e) {
                            // If still can't parse, use original data
                            console.warn(
                              "⚠️ Failed to parse double-encoded JSON:",
                              e
                            );
                          }
                        }

                        // Debug logging
                        console.log("🔍 inspection_pending navigation check:", {
                          role,
                          data,
                          related_id: data?.related_id,
                          hasRelatedId: !!data?.related_id,
                          notificationData: notification.data,
                        });

                        if (data?.related_id) {
                          // For Cars Coordinator, navigate to detail inspection
                          if (role === "Cars Coordinator") {
                            try {
                              sessionStorage.setItem(
                                "coordinatorInspectionNotificationUuid",
                                notification.uuid
                              );
                              sessionStorage.setItem(
                                "coordinatorInspectionTripId",
                                data.related_id
                              );
                            } catch (storageError) {
                              console.warn(
                                "Failed to persist coordinator inspection notification data:",
                                storageError
                              );
                            }
                            const inspectionPath = `/inspection/detail/${data.related_id}`;
                            console.log(
                              "✅ Navigating Cars Coordinator to inspection detail:",
                              inspectionPath
                            );
                            navigate(inspectionPath);
                            break; // Important: stop handling other cases
                          } else {
                            // For others, navigate to dashboard
                            console.log(
                              "⚠️ Non-Coordinator role, navigating to dashboard"
                            );
                            navigate("/dashboard");
                            break;
                          }
                        } else {
                          console.error(
                            "❌ related_id not found in inspection_pending notification data:",
                            {
                              notification,
                              parsedData: data,
                              notificationData: notification.data,
                            }
                          );
                          // Fallback: try to navigate to dashboard
                          navigate("/dashboard");
                          break;
                        }
                      } catch (e) {
                        console.error(
                          "❌ Error parsing inspection_pending notification data:",
                          e,
                          {
                            notification,
                            error: e.message,
                            stack: e.stack,
                          }
                        );
                        // Fallback: navigate to dashboard on error
                        navigate("/dashboard");
                        break;
                      }
                    case "inspection_rejected":
                      try {
                        let data =
                          typeof notification.data === "string"
                            ? JSON.parse(notification.data)
                            : notification.data;
                        if (typeof data === "string") {
                          try {
                            data = JSON.parse(data);
                          } catch (parseError) {
                            console.warn(
                              "Failed to parse double-encoded inspection_rejected data:",
                              parseError
                            );
                          }
                        }

                        const relatedId =
                          data?.related_id ||
                          data?.trip_id ||
                          data?.pengajuan_id;
                        const rejectionReason =
                          data?.rejection_reason || data?.reason;
                        const detailPayload = {
                          type: "inspection_rejected",
                          tripId: relatedId,
                          relatedId,
                          rejectionReason,
                          notificationUuid: notification.uuid,
                          inspectionData: data?.inspection_data || null,
                          data,
                        };

                        if (!relatedId) {
                          console.warn(
                            "related_id not found in inspection_rejected notification data:",
                            notification
                          );
                          break;
                        }

                        if (role === "Driver") {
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

                          if (location.pathname !== "/dashboardpengemudi") {
                            navigate("/dashboardpengemudi");
                          }

                          setTimeout(() => {
                            window.dispatchEvent(
                              new CustomEvent("open-inspection-popup", {
                                detail: detailPayload,
                              })
                            );
                          }, 300);
                        } else if (role === "Cars Coordinator") {
                          navigate(`/inspection/detail/${relatedId}`, {
                            state: {
                              from: `${location.pathname}${location.search}`,
                            },
                          });
                        } else if (role === "Employee") {
                          // Employee should use /pengajuan/detail (not /permintaan/detail)
                          navigate(`/pengajuan/detail/${relatedId}`);
                        } else {
                          // For admin/HRD roles, use /permintaan/detail
                          navigate(`/permintaan/detail/${relatedId}`);
                        }
                      } catch (e) {
                        console.warn(
                          "Error parsing inspection_rejected notification data:",
                          e
                        );
                      }
                      break;
                    case "driver_assigned":
                      try {
                        let data =
                          typeof notification.data === "string"
                            ? JSON.parse(notification.data)
                            : notification.data;
                        // Handle double-encoded JSON
                        let parsedData = data;
                        if (typeof data === "string") {
                          try {
                            parsedData = JSON.parse(data);
                          } catch {
                            parsedData = data;
                          }
                        }
                        if (parsedData?.pengajuan_id) {
                          // For Driver, navigate directly to detail inspection (not detail permintaan)
                          if (role === "Driver") {
                            navigate(
                              `/inspection/detail/${parsedData.pengajuan_id}`,
                              {
                                state: {
                                  from: `${location.pathname}${location.search}`,
                                },
                              }
                            );
                          } else if (role === "Cars Coordinator") {
                            // For Cars Coordinator, navigate to detail inspection to review
                            navigate(
                              `/inspection/detail/${parsedData.pengajuan_id}`,
                              {
                                state: {
                                  from: `${location.pathname}${location.search}`,
                                },
                              }
                            );
                          } else {
                            // For Employee and others, navigate to detail pengajuan
                            navigate(
                              `/pengajuan/detail/${parsedData.pengajuan_id}`
                            );
                          }
                        } else {
                          console.warn(
                            "pengajuan_id not found in driver_assigned notification:",
                            notification
                          );
                        }
                      } catch (e) {
                        console.warn(
                          "Error parsing driver_assigned notification data:",
                          e
                        );
                      }
                      break;
                    case "request_approved":
                      try {
                        let data =
                          typeof notification.data === "string"
                            ? JSON.parse(notification.data)
                            : notification.data;
                        // Handle double-encoded JSON
                        let parsedData = data;
                        if (typeof data === "string") {
                          try {
                            parsedData = JSON.parse(data);
                          } catch {
                            parsedData = data;
                          }
                        }
                        if (parsedData?.pengajuan_id) {
                          // For Driver, navigate directly to detail inspection (not detail permintaan)
                          // Because after approval, driver needs to do inspection
                          if (role === "Driver") {
                            navigate(
                              `/inspection/detail/${parsedData.pengajuan_id}`,
                              {
                                state: {
                                  from: `${location.pathname}${location.search}`,
                                },
                              }
                            );
                          } else if (role === "Cars Coordinator") {
                            // For Cars Coordinator, navigate to detail inspection to review
                            navigate(
                              `/inspection/detail/${parsedData.pengajuan_id}`,
                              {
                                state: {
                                  from: `${location.pathname}${location.search}`,
                                },
                              }
                            );
                          } else {
                            // For Employee and others, navigate to detail pengajuan
                            navigate(
                              `/pengajuan/detail/${parsedData.pengajuan_id}`
                            );
                          }
                        } else {
                          console.warn(
                            "pengajuan_id not found in request_approved notification:",
                            notification
                          );
                        }
                      } catch (e) {
                        console.warn(
                          "Error parsing request_approved notification data:",
                          e
                        );
                      }
                      break;
                    case "request_rejected":
                      try {
                        let data =
                          typeof notification.data === "string"
                            ? JSON.parse(notification.data)
                            : notification.data;
                        // Handle double-encoded JSON
                        if (typeof data === "string") {
                          data = JSON.parse(data);
                        }
                        if (data?.pengajuan_id) {
                          // For Employee, navigate to detail pengajuan to see rejection reason
                          navigate(`/pengajuan/detail/${data.pengajuan_id}`);
                        } else {
                          console.warn(
                            "pengajuan_id not found in request_rejected notification:",
                            notification
                          );
                        }
                      } catch (e) {
                        console.warn(
                          "Error parsing request_rejected notification data:",
                          e
                        );
                      }
                      break;
                    case "reimburse_rejected":
                      try {
                        let data =
                          typeof notification.data === "string"
                            ? JSON.parse(notification.data)
                            : notification.data;
                        // Untuk Driver: buka popup Reimburse dengan data awal agar bisa perbaiki & kirim ulang
                        if (role === "Driver") {
                          const detail = {
                            type: "reimburse_rejected",
                            initialData: data,
                            notificationUuid: notification.uuid,
                          };
                          window.dispatchEvent(
                            new CustomEvent("open-reimburse-popup", { detail })
                          );
                          if (notification.uuid) {
                            fetch(
                              apiUrl(`/notifications/${notification.uuid}/dismiss`),
                              {
                                method: "PATCH",
                                credentials: "include",
                              }
                            ).catch((err) =>
                              console.error(
                                "Failed to dismiss notification:",
                                err
                              )
                            );
                          }
                        } else {
                          // Default: arahkan ke detail
                          if (data?.reimburse_id) {
                            navigate(
                              `/reimburse/detail/${data.reimburse_id}`,
                              getReimburseNavigationState()
                            );
                          } else if (notification.related_id) {
                            navigate(
                              `/reimburse/detail/${notification.related_id}`,
                              getReimburseNavigationState()
                            );
                          } else {
                            console.warn(
                              "reimburse_id not found in reimburse_rejected notification:",
                              notification
                            );
                          }
                        }
                      } catch (e) {
                        console.warn(
                          "Error parsing reimburse_rejected notification data:",
                          e
                        );
                      }
                      break;
                    case "reimburse_submitted":
                      try {
                        console.log(
                          "🔔 Navbar - reimburse_submitted clicked:",
                          {
                            notification,
                            rawData: notification.data,
                            related_id: notification.related_id,
                            role,
                          }
                        );

                        let data =
                          typeof notification.data === "string"
                            ? JSON.parse(notification.data)
                            : notification.data;

                        // Handle double-encoded JSON
                        if (typeof data === "string") {
                          try {
                            data = JSON.parse(data);
                            console.log(
                              "📦 Navbar - Parsed double-encoded JSON:",
                              data
                            );
                          } catch (e) {
                            console.warn(
                              "⚠️ Navbar - Failed to parse double-encoded JSON:",
                              e
                            );
                          }
                        }

                        console.log("📋 Navbar - Parsed notification data:", {
                          reimburse_id: data?.reimburse_id,
                          related_id: notification.related_id,
                          hasReimburseId: !!data?.reimburse_id,
                          hasRelatedId: !!notification.related_id,
                        });

                        const reimburseId =
                          data?.reimburse_id || notification.related_id;

                        if (reimburseId) {
                          const navState =
                            getReimburseNavigationState("recent");
                          console.log(
                            "✅ Navbar - Navigating to:",
                            `/reimburse/detail/${reimburseId}`,
                            navState
                          );
                          navigate(
                            `/reimburse/detail/${reimburseId}`,
                            navState
                          );
                        } else {
                          console.error(
                            "❌ Navbar - reimburse_id not found in reimburse_submitted notification:",
                            {
                              notification,
                              parsedData: data,
                              related_id: notification.related_id,
                            }
                          );
                        }
                      } catch (e) {
                        console.error(
                          "❌ Navbar - Error parsing reimburse_submitted notification data:",
                          e,
                          {
                            notification,
                            error: e.message,
                            stack: e.stack,
                          }
                        );
                      }
                      break;
                    case "reimburse_approved":
                    case "reimburse_approved_with_proof":
                      try {
                        let data =
                          typeof notification.data === "string"
                            ? JSON.parse(notification.data)
                            : notification.data;
                        if (data?.reimburse_id) {
                          // Dismiss notification after clicking for Driver and Employee
                          if (
                            (role === "Driver" || role === "Employee") &&
                            notification.uuid
                          ) {
                            fetch(
                              apiUrl(`/notifications/${notification.uuid}/dismiss`),
                              {
                                method: "PATCH",
                                credentials: "include",
                              }
                            ).catch((err) =>
                              console.error(
                                "Failed to dismiss notification:",
                                err
                              )
                            );
                          }
                          navigate(
                            `/reimburse/detail/${data.reimburse_id}`,
                            getReimburseNavigationState()
                          );
                        } else if (notification.related_id) {
                          // Dismiss notification after clicking for Driver and Employee
                          if (
                            (role === "Driver" || role === "Employee") &&
                            notification.uuid
                          ) {
                            fetch(
                              apiUrl(`/notifications/${notification.uuid}/dismiss`),
                              {
                                method: "PATCH",
                                credentials: "include",
                              }
                            ).catch((err) =>
                              console.error(
                                "Failed to dismiss notification:",
                                err
                              )
                            );
                          }
                          navigate(
                            `/reimburse/detail/${notification.related_id}`,
                            getReimburseNavigationState()
                          );
                        } else {
                          console.warn(
                            "reimburse_id not found in reimburse_approved notification:",
                            notification
                          );
                        }
                      } catch (e) {
                        console.warn(
                          "Error parsing reimburse_approved notification data:",
                          e
                        );
                      }
                      break;
                    case "wallet_topup":
                      try {
                        let data =
                          typeof notification.data === "string"
                            ? JSON.parse(notification.data)
                            : notification.data;
                        // Handle double-encoded JSON
                        if (typeof data === "string") {
                          try {
                            data = JSON.parse(data);
                          } catch (e) {
                            console.warn(
                              "Failed to parse double-encoded wallet_topup data:",
                              e
                            );
                          }
                        }

                        if (data?.transaction_id) {
                          // Dismiss notification immediately before navigation for instant badge update
                          if (notification.uuid) {
                            fetch(
                              apiUrl(`/notifications/${notification.uuid}/dismiss`),
                              {
                                method: "PATCH",
                                credentials: "include",
                              }
                            ).catch((err) =>
                              console.error(
                                "Failed to dismiss notification:",
                                err
                              )
                            );
                          }
                          
                          if (role === "Employee" || role === "Driver") {
                            navigate(
                              `/wallet/topup/detail/${data.transaction_id}`,
                              {
                                state: {
                                  from: location.pathname,
                                  notificationUuid: notification.uuid, // Pass notification UUID to detail page for cleanup
                                },
                              }
                            );
                          } else {
                            // For Finance, dismiss immediately and navigate to dashboard
                            if (notification.uuid) {
                              fetch(
                                apiUrl(`/notifications/${notification.uuid}/dismiss`),
                                {
                                  method: "PATCH",
                                  credentials: "include",
                                }
                              ).catch((err) =>
                                console.error(
                                  "Failed to dismiss notification:",
                                  err
                                )
                              );
                            }
                            navigate("/dashboardfinance");
                          }
                        } else {
                          // Fallback: navigate to wallet history if transaction_id not found
                          console.warn(
                            "transaction_id not found in wallet_topup notification:",
                            notification
                          );
                          if (role === "Employee") {
                            // Dismiss immediately for fallback navigation
                            if (notification.uuid) {
                              fetch(
                                apiUrl(`/notifications/${notification.uuid}/dismiss`),
                                {
                                  method: "PATCH",
                                  credentials: "include",
                                }
                              ).catch((err) =>
                                console.error(
                                  "Failed to dismiss notification:",
                                  err
                                )
                              );
                            }
                            navigate("/wallet/history");
                          } else {
                            if (notification.uuid) {
                              fetch(
                                apiUrl(`/notifications/${notification.uuid}/dismiss`),
                                {
                                  method: "PATCH",
                                  credentials: "include",
                                }
                              ).catch((err) =>
                                console.error(
                                  "Failed to dismiss notification:",
                                  err
                                )
                              );
                            }
                            navigate("/dashboardfinance");
                          }
                        }
                      } catch (e) {
                        console.warn(
                          "Error parsing wallet_topup notification data:",
                          e
                        );
                        // Fallback navigation
                        if (role === "Employee") {
                          navigate("/wallet/history");
                        } else {
                          navigate("/dashboardfinance");
                        }
                      }
                      break;
                    case "advance_approved":
                      try {
                        let data =
                          typeof notification.data === "string"
                            ? JSON.parse(notification.data)
                            : notification.data;
                        // Handle double-encoded JSON
                        if (typeof data === "string") {
                          try {
                            data = JSON.parse(data);
                          } catch (e) {
                            console.warn(
                              "Failed to parse double-encoded advance_approved data:",
                              e
                            );
                          }
                        }

                        const advanceId =
                          data?.advance_id ||
                          data?.advance_uuid ||
                          notification.related_id;

                        if (advanceId) {
                          // Dismiss notification after clicking
                          if (notification.uuid) {
                            fetch(
                              apiUrl(`/notifications/${notification.uuid}/dismiss`),
                              {
                                method: "PATCH",
                                credentials: "include",
                              }
                            ).catch((err) =>
                              console.error(
                                "Failed to dismiss notification:",
                                err
                              )
                            );
                          }
                          // Navigate to advance detail page
                          navigate(`/advance/detail/${advanceId}`, {
                            state: {
                              from: location.pathname,
                              notificationUuid: notification.uuid,
                            },
                          });
                        } else {
                          // Fallback: navigate to dashboard
                          if (notification.uuid) {
                            fetch(
                              apiUrl(`/notifications/${notification.uuid}/dismiss`),
                              {
                                method: "PATCH",
                                credentials: "include",
                              }
                            ).catch((err) =>
                              console.error(
                                "Failed to dismiss notification:",
                                err
                              )
                            );
                          }
                          if (role === "Employee") {
                            navigate("/dashboardemployee");
                          } else {
                            navigate("/dashboardfinance");
                          }
                        }
                      } catch (e) {
                        console.warn(
                          "Error parsing advance_approved notification data:",
                          e
                        );
                        // Fallback navigation
                        if (notification.uuid) {
                          fetch(
                            apiUrl(`/notifications/${notification.uuid}/dismiss`),
                            {
                              method: "PATCH",
                              credentials: "include",
                            }
                          ).catch((err) =>
                            console.error(
                              "Failed to dismiss notification:",
                              err
                            )
                          );
                        }
                        if (role === "Employee") {
                          navigate("/dashboardemployee");
                        } else {
                          navigate("/dashboardfinance");
                        }
                      }
                      break;
                    case "advance_rejected":
                      // For Employee and Driver, open AdvanceRequestModal for resubmit
                      if (role === "Employee" || role === "Driver") {
                        try {
                          let data =
                            typeof notification.data === "string"
                              ? JSON.parse(notification.data)
                              : notification.data;
                          if (typeof data === "string") {
                            try {
                              data = JSON.parse(data);
                            } catch (e) {
                              console.warn(
                                "Failed to parse double-encoded advance_rejected data:",
                                e
                              );
                            }
                          }

                          const detail = {
                            type: "advance_rejected",
                            initialData: data,
                            notificationUuid: notification.uuid,
                          };
                          window.dispatchEvent(
                            new CustomEvent("open-advance-modal", { detail })
                          );
                        } catch (e) {
                          console.warn(
                            "Error parsing advance_rejected notification data:",
                            e
                          );
                          // Fallback: navigate to dashboard
                          if (role === "Employee") {
                          navigate("/dashboardemployee");
                          } else if (role === "Driver") {
                            navigate("/dashboardpengemudi");
                          }
                        }
                      } else {
                        // For Finance, navigate to finance dashboard
                        if (notification.uuid) {
                          fetch(
                            apiUrl(`/notifications/${notification.uuid}/dismiss`),
                            {
                              method: "PATCH",
                              credentials: "include",
                            }
                          ).catch((err) =>
                            console.error(
                              "Failed to dismiss notification:",
                              err
                            )
                          );
                        }
                        navigate("/dashboardfinance");
                      }
                      break;
                    case "advance_submitted":
                      try {
                        let data =
                          typeof notification.data === "string"
                            ? JSON.parse(notification.data)
                            : notification.data;
                        if (typeof data === "string") {
                          try {
                            data = JSON.parse(data);
                          } catch (e) {
                            console.warn(
                              "Failed to parse double-encoded advance_submitted data:",
                              e
                            );
                          }
                        }

                        const advanceId =
                          data?.advance_id ||
                          data?.advance_uuid ||
                          notification.related_id;

                        if (advanceId) {
                          if (role === "Finance") {
                            navigate(`/advance/detail/${advanceId}`, {
                              state: {
                                from: location.pathname,
                                notificationUuid: notification.uuid,
                              },
                            });
                          } else {
                            navigate("/dashboardemployee");
                          }
                        } else {
                          // Fallback: navigate to dashboard
                          if (role === "Finance") {
                            navigate("/dashboardfinance");
                          } else {
                            navigate("/dashboardemployee");
                          }
                        }
                      } catch (e) {
                        console.warn(
                          "Error parsing advance_submitted notification data:",
                          e
                        );
                        // Fallback navigation
                        if (role === "Finance") {
                          navigate("/dashboardfinance");
                        } else {
                          navigate("/dashboardemployee");
                        }
                      }
                      break;
                    default:
                      console.warn("⚠️ Navbar - Unknown notification type:", {
                        type: notification.type,
                        uuid: notification.uuid,
                        title: notification.title,
                        fullNotification: notification,
                      });
                      if (notification.uuid) {
                        navigate(`/notifications/detail/${notification.uuid}`);
                      } else {
                        console.warn(
                          "notification uuid not found:",
                          notification
                        );
                      }
                  }
                }}
              />
            </div>

            {/* Universal Message Icon - Show for all roles */}
            <div className="relative">
              <NotifMessage
                onMessageClick={(message) => {
                  // Handle different message types
                  switch (message.type) {
                    case "otp":
                      try {
                        const data =
                          typeof message.data === "string"
                            ? JSON.parse(message.data)
                            : message.data;
                        if (data) {
                          setSelectedPermintaan(data);
                          setShowOTPPopup(true);
                        } else {
                          console.warn("OTP message data not found:", message);
                        }
                      } catch (e) {
                        console.warn("Error parsing OTP message data:", e);
                      }
                      break;
                    case "reject_feedback":
                      try {
                        const data =
                          typeof message.data === "string"
                            ? JSON.parse(message.data)
                            : message.data;
                        if (data?.reimburse_id) {
                          const detail = {
                            type: "reimburse_rejected",
                            initialData: data,
                            messageUuid: message.uuid,
                          };
                          window.dispatchEvent(
                            new CustomEvent("open-reimburse-popup", { detail })
                          );
                        } else if (data?.advance_id) {
                          const detail = {
                            type: "advance_rejected",
                            initialData: data,
                            messageUuid: message.uuid,
                          };
                          window.dispatchEvent(
                            new CustomEvent("open-advance-modal", { detail })
                          );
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
                        } else {
                          console.warn(
                            "pengajuan_id, reimburse_id, atau advance_id tidak ditemukan pada reject feedback:",
                            message
                          );
                        }
                      } catch (e) {
                        console.warn("Error parsing reject feedback data:", e);
                      }
                      break;
                    case "inspection_rejected":
                      try {
                        const data =
                          typeof message.data === "string"
                            ? JSON.parse(message.data)
                            : message.data;
                        // For Driver, check if inspection is already approved before opening modal
                        if (role === "Driver" && (data?.related_id || data?.trip_id)) {
                          const tripId = data.related_id || data.trip_id;
                          
                          // Check inspection status first
                          fetch(apiUrl(`/driver/inspection/${tripId}`), {
                            credentials: "include",
                          })
                            .then((res) => res.json())
                            .then((inspectionResponse) => {
                              const inspectionData = inspectionResponse?.data?.inspectionData || inspectionResponse?.inspectionData;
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
                                inspectionStatus = parsedData?.inspection_status?.toLowerCase() || "unknown";
                              }
                              
                              // If already approved, don't open modal
                              if (inspectionStatus === "approved") {
                                console.log("Inspection already approved, not opening modal");
                                return;
                              }
                              
                              const rejectionReason = data?.rejection_reason || data?.feedback || null;
                              
                              // Mark message as read
                              if (message.uuid && !message.is_read) {
                                fetch(apiUrl(`/messages/${message.uuid}/dismiss`), {
                                  method: "PATCH",
                                  credentials: "include",
                                }).catch((err) => {
                                  console.warn("Error marking inspection_rejected message as read:", err);
                                });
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
                              
                              // Navigate to driver dashboard if not already there
                              if (location.pathname !== "/dashboardpengemudi") {
                                navigate("/dashboardpengemudi");
                              }
                              
                              // Dispatch event to open InspectionModal
                              setTimeout(() => {
                                window.dispatchEvent(
                                  new CustomEvent("open-inspection-popup", {
                                    detail: detailPayload,
                                  })
                                );
                              }, 300);
                            })
                            .catch((err) => {
                              console.warn("Error checking inspection status:", err);
                              // On error, allow navigation (fallback behavior)
                              const rejectionReason = data?.rejection_reason || data?.feedback || null;
                              
                              // Mark message as read
                              if (message.uuid && !message.is_read) {
                                fetch(apiUrl(`/messages/${message.uuid}/dismiss`), {
                                  method: "PATCH",
                                  credentials: "include",
                                }).catch((err) => {
                                  console.warn("Error marking inspection_rejected message as read:", err);
                                });
                              }
                              
                              const detailPayload = {
                                type: "inspection_rejected",
                                tripId: tripId,
                                relatedId: tripId,
                                rejectionReason: rejectionReason,
                                messageUuid: message.uuid,
                                data: data,
                              };
                              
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
                              
                              if (location.pathname !== "/dashboardpengemudi") {
                                navigate("/dashboardpengemudi");
                              }
                              
                              setTimeout(() => {
                                window.dispatchEvent(
                                  new CustomEvent("open-inspection-popup", {
                                    detail: detailPayload,
                                  })
                                );
                              }, 300);
                            });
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
                        console.warn("Error parsing inspection_rejected data:", e);
                      }
                      break;
                    case "inter_department":
                      if (message.uuid) {
                        navigate(`/messages/detail/${message.uuid}`);
                      } else {
                        console.warn("message uuid not found:", message);
                      }
                      break;
                    case "broadcast":
                      if (message.data?.announcement_id) {
                        navigate(
                          `/announcements/detail/${message.data.announcement_id}`
                        );
                      } else {
                        console.warn(
                          "announcement_id not found in broadcast:",
                          message
                        );
                      }
                      break;
                    case "payment_reminder":
                      if (message.data?.payment_id) {
                        navigate(`/payments/detail/${message.data.payment_id}`);
                      } else {
                        console.warn(
                          "payment_id not found in payment reminder:",
                          message
                        );
                      }
                      break;
                    default:
                      if (message.uuid) {
                        navigate(`/messages/detail/${message.uuid}`);
                      } else {
                        console.warn("message uuid not found:", message);
                      }
                  }
                }}
              />
            </div>
          </div>
          <div className="flex items-center gap-1 sm:gap-1.5 md:gap-2">
            {user?.url ? (
              <img
                src={user.url}
                alt="Profile"
                className="w-5 h-5 sm:w-6 sm:h-6 md:w-7 md:h-7 lg:w-8 lg:h-8 rounded-full object-cover object-center cursor-pointer hover:ring-2 hover:ring-blue-500 transition-all flex-shrink-0"
                onClick={() => setShowProfilePopup(true)}
              />
            ) : (
              <div
                className="w-5 h-5 sm:w-6 sm:h-6 md:w-7 md:h-7 lg:w-8 lg:h-8 rounded-full bg-gray-200 flex items-center justify-center cursor-pointer hover:ring-2 hover:ring-blue-500 transition-all flex-shrink-0"
                onClick={() => setShowProfilePopup(true)}
              >
                <FaUser className="text-gray-600 text-[8px] sm:text-[10px] md:text-xs lg:text-sm" />
              </div>
            )}
            <p className="text-[9px] min-[375px]:text-[10px] sm:text-xs md:text-sm lg:text-base text-gray-800 leading-tight">
              {/* Desktop: satu baris */}
              <span className="hidden lg:inline whitespace-nowrap">
                <span className="hidden min-[375px]:inline">hi, </span>
                <strong className="font-semibold">
                  {user?.name || "User"}
                </strong>
              </span>
              {/* Mobile: ambil satu kata saja jika panjang */}
              <span className="lg:hidden">
                <span className="hidden min-[375px]:inline">hi, </span>
                <strong className="font-semibold">
                  {(() => {
                    const name = user?.name || "User";
                    const firstWord = name.split(' ')[0];
                    return firstWord;
                  })()}
                </strong>
              </span>
            </p>
          </div>
        </div>
      </div>
      {breadcrumb.length > 0 && (
        <div className="p-1 sm:p-2 md:p-4 flex space-x-1 sm:space-x-2 md:space-x-3 items-center text-[8px] sm:text-xs md:text-sm text-gray-500 overflow-x-auto">
          {breadcrumb.map((crumb, index) => {
            const isLast = index === breadcrumb.length - 1;
            const getBreadcrumbPath = () => {
              const path = location.pathname;
              if (path.startsWith("/reimburse/detail/")) {
                if (index === 0) {
                  if (role === "Finance" || role === "Human Resource Development" || role === "Superadmin" || role === "Administrator") return "/dashboardfinance";
                  if (role === "Driver") return "/dashboardpengemudi";
                  if (role === "Employee") return "/dashboardemployee";
                } else if (index === 1) {
                  if (role === "Driver" || role === "Employee")
                    return "/reimburse/history";
                  if (role === "Finance" || role === "Human Resource Development" || role === "Superadmin" || role === "Administrator") return "/dashboardfinance";
                }
              }
              if (path.startsWith("/reimburse/history")) {
                if (index === 0) {
                  if (role === "Finance" || role === "Human Resource Development" || role === "Superadmin" || role === "Administrator") return "/dashboardfinance";
                  if (role === "Driver") return "/dashboardpengemudi";
                  if (role === "Employee") return "/dashboardemployee";
                }
              }
              if (path === "/finance/advance") {
                if (index === 0) {
                  if (role === "Finance") return "/dashboardfinance";
                }
              }
              if (path.startsWith("/wallet/topup/detail/")) {
                if (index === 0) {
                  return (role === "Finance" || role === "Human Resource Development" || role === "Superadmin" || role === "Administrator")
                    ? "/dashboardfinance"
                    : "/dashboardemployee";
                } else if (index === 1) {
                  return "/wallet/history";
                }
              }
              if (path.startsWith("/wallet/expense/detail/")) {
                if (index === 0) {
                  return (role === "Finance" || role === "Human Resource Development" || role === "Superadmin" || role === "Administrator")
                    ? "/dashboardfinance"
                    : "/dashboardemployee";
                } else if (index === 1) {
                  return "/wallet/history";
                }
              }
              if (path === "/wallet/history") {
                if (index === 0) {
                  if (role === "Finance" || role === "Human Resource Development" || role === "Superadmin" || role === "Administrator") return "/dashboardfinance";
                  if (role === "Driver") return "/dashboardpengemudi";
                  return "/dashboardemployee";
                }
              }
              if (path.startsWith("/advance/detail/")) {
                if (index === 0) {
                  // First breadcrumb: Pengemudi (Driver), Pengajuan (Employee) or Finance (Finance/Admin)
                  if (role === "Finance" || role === "Human Resource Development" || role === "Superadmin" || role === "Administrator") return "/dashboardfinance";
                  if (role === "Driver") return "/dashboardpengemudi";
                  return "/dashboardemployee";
                } else if (index === 1) {
                  // Second breadcrumb: Riwayat Wallet
                  return "/wallet/history";
                }
              }
              if (path === "/driver/return/history") {
                if (index === 0) {
                  // First breadcrumb: Dashboard - navigate to driver dashboard
                  if (role === "Driver") return "/dashboardpengemudi";
                }
              }
              if (path === "/riwayat-notifikasi" || path === "/riwayat-message") {
                if (index === 0) {
                  // First breadcrumb: Dashboard - navigate to appropriate dashboard based on role
                  if (role === "Driver") return "/dashboardpengemudi";
                  if (role === "Finance") return "/dashboardfinance";
                  if (role === "Cars Coordinator") return "/dashboardkordinator";
                  return "/dashboardemployee";
                }
              }
              return null;
            };
            const breadcrumbPath = getBreadcrumbPath();

            return (
              <React.Fragment key={index}>
                {isLast ? (
                  <h1 className="font-semibold whitespace-nowrap text-[#39AD1F]">
                    {crumb}
                  </h1>
                ) : (
                  <h1
                    className={`font-semibold whitespace-nowrap ${
                      breadcrumbPath
                        ? "cursor-pointer hover:text-[#39AD1F] transition-colors"
                        : ""
                    }`}
                    onClick={() => {
                      if (breadcrumbPath) {
                        navigate(breadcrumbPath);
                      }
                    }}
                  >
                    {crumb}
                  </h1>
                )}
                {index < breadcrumb.length - 1 && (
                  <span className="mx-1">{">"}</span>
                )}
              </React.Fragment>
            );
          })}
        </div>
      )}

      {/* OTP Input Popup */}
      {showOTPPopup && selectedPermintaan && (
        <OTPInputPopup
          isOpen={showOTPPopup}
          onClose={() => {
            setShowOTPPopup(false);
            setSelectedPermintaan(null);
          }}
          permintaanData={selectedPermintaan}
          onSuccess={() => {
            // Refresh notifications and close popup
            setShowOTPPopup(false);
            setSelectedPermintaan(null);
            // Trigger refresh notifications to ensure OTP message is dismissed
            if (window.refreshNotifications) {
              window.refreshNotifications();
            }
            // Notifications will also be updated via WebSocket 'message-deleted' event
          }}
        />
      )}

      {/* Profile Popup */}
      <ProfilePopup
        isOpen={showProfilePopup}
        onClose={() => setShowProfilePopup(false)}
      />
    </div>
  );
};

export default Navbar;
