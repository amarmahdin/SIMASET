import React, { useState, useEffect, useMemo, useCallback } from "react";
import { useNavigate, useLocation } from "react-router-dom";
import { useSelector } from "react-redux";
import {
  FaCar,
  FaRoad,
  FaMoneyBillWave,
  FaCheckCircle,
  FaClock,
  FaExclamationTriangle,
  FaCamera,
  FaUpload,
  FaHistory,
  FaMapMarkerAlt,
  FaUser,
  FaGasPump,
  FaReceipt,
  FaEye,
  FaUndo,
  FaSort,
  FaWallet,
  FaPlus,
} from "react-icons/fa";
import Layout from "./Layout";
import { hasPermission } from "../utils/permissions";
import useSocket from "../hooks/useSocket";
import { getDriverStatusText } from "../utils/driverStatus";
import InspectionModal from "../components/InspectionModal";
import ReimbursePopup from "../components/ReimbursePopup";
import AdvanceRequestModal from "../components/AdvanceRequestModal";
import { apiUrl } from "../utils/apiBase.js";
import { uploadWithProgress } from "../utils/uploadWithProgress";

const DashboardPengemudi = () => {
  const navigate = useNavigate();
  const location = useLocation();
  const { permissions, role, user } = useSelector((state) => state.auth);
  const [loading, setLoading] = useState(true);
  const { socket } = useSocket(role, user?.uuid);
  const [driverStats, setDriverStats] = useState({
    totalTrips: 0,
    activeTrips: 0,
    totalReimburse: 0,
    pendingReimburse: 0,
    status: "Available",
  });
  const [recentTrips, setRecentTrips] = useState([]);
  const [currentTrip, setCurrentTrip] = useState(null);
  const [showInspectionModal, setShowInspectionModal] = useState(false);
  const [inspectionLoading, setInspectionLoading] = useState(false);
  const [inspectionUploadProgress, setInspectionUploadProgress] = useState(0);
  const [showReimbursePopup, setShowReimbursePopup] = useState(false);
  const [reimburseLoading, setReimburseLoading] = useState(false);
  const [reimburseInitialData, setReimburseInitialData] = useState(null);
  const [pendingDismissNotifUuid, setPendingDismissNotifUuid] = useState(null);
  const [pendingDismissMessageUuid, setPendingDismissMessageUuid] =
    useState(null);
  const [pendingInspectionNotifUuid, setPendingInspectionNotifUuid] =
    useState(null);
  const [inspectionRejectionReason, setInspectionRejectionReason] =
    useState(null);
  const [previousInspectionData, setPreviousInspectionData] = useState(null);
  const [inspectionNotificationContext, setInspectionNotificationContext] =
    useState(null);

  // Sort state
  const [sortField, setSortField] = useState(null);
  const [sortDirection, setSortDirection] = useState("asc");

  // Wallet state (sama seperti DashboardEmployee)
  const [walletInfo, setWalletInfo] = useState({
    balance: 0,
    allowOverdraft: false,
    overdraftLimit: 0,
    transactions: [],
  });
  const [walletLoading, setWalletLoading] = useState(true);
  const [walletError, setWalletError] = useState(null);

  // Advance state (sama seperti DashboardEmployee)
  const [advances, setAdvances] = useState([]);
  const [advanceLoading, setAdvanceLoading] = useState(false);
  const [advanceError, setAdvanceError] = useState(null);
  const [showAdvanceModal, setShowAdvanceModal] = useState(false);
  const [advanceInitialData, setAdvanceInitialData] = useState(null);

  // WebSocket listener for real-time driver status updates

  const fetchDriverData = useCallback(async () => {
    try {
      setLoading(true);

      // For Admin roles, show general driver dashboard data
      const isAdmin =
        role === "Superadmin" ||
        role === "Human Resource Development" ||
        role === "Administrator";

      if (isAdmin) {
        // For Admin, fetch all drivers data and aggregate statistics
        try {
          // Fetch all drivers data for admin view
          const driversResponse = await fetch(
            apiUrl("/users/drivers"),
            {
              credentials: "include",
            }
          );

          console.log(
            "Admin Dashboard - Drivers Response Status:",
            driversResponse.status
          );

          if (driversResponse.ok) {
            const driversData = await driversResponse.json();
            console.log("Admin Dashboard - Drivers Data:", driversData);
            console.log(
              "Admin Dashboard - Number of drivers found:",
              driversData.length
            );

            // Fetch statistics for each driver and aggregate
            let totalTrips = 0;
            let activeTrips = 0;
            let totalReimburse = 0;
            let pendingReimburse = 0;
            const allRecentTrips = [];

            // Get stats and trips for each driver
            for (const driver of driversData) {
              try {
                console.log(
                  `Admin Dashboard - Processing driver: ${driver.name} (${driver.uuid})`
                );

                // Get driver stats
                const statsResponse = await fetch(
                  apiUrl(`/driver/stats/${driver.uuid}`),
                  {
                    credentials: "include",
                  }
                );

                if (statsResponse.ok) {
                  const statsData = await statsResponse.json();

                  // Aggregate statistics
                  totalTrips += statsData.totalTrips || 0;
                  totalReimburse += statsData.totalReimburse || 0;
                  pendingReimburse += statsData.pendingReimburse || 0;
                }

                // Get all trips for this driver (including returned)
                const tripsResponse = await fetch(
                  apiUrl(`/driver/trips/${driver.uuid}`),
                  {
                    credentials: "include",
                  }
                );

                console.log(
                  `Admin Dashboard - Trips response for ${driver.name}:`,
                  tripsResponse.status
                );

                if (tripsResponse.ok) {
                  const tripsData = await tripsResponse.json();
                  console.log(
                    `Admin Dashboard - Trips data for ${driver.name}:`,
                    tripsData
                  );

                  // Collect all trips with driver name and count active trips
                  if (tripsData.success && tripsData.data) {
                    tripsData.data.forEach((trip) => {
                      allRecentTrips.push({
                        ...trip,
                        driverName: driver.name,
                        driverId: driver.uuid,
                      });

                      // Count active trips (borrowed, approved, pending)
                      if (
                        trip.status?.toLowerCase() === "borrowed" ||
                        trip.status?.toLowerCase() === "approved" ||
                        trip.status?.toLowerCase() === "pending"
                      ) {
                        activeTrips++;
                      }
                    });
                  }
                }
              } catch (error) {
                console.error(
                  `Error fetching data for driver ${driver.name}:`,
                  error
                );
              }
            }

            const adminStats = {
              totalTrips,
              activeTrips,
              totalReimburse,
              pendingReimburse,
              status: "Admin View",
            };

            console.log("Admin Dashboard - All Recent Trips:", allRecentTrips);
            console.log("Admin Dashboard - Active Trips Count:", activeTrips);
            console.log("Admin Dashboard - Total Trips Count:", totalTrips);

            // Sort by date and take latest 10 (shows active trips - pending, approved, borrowed)
            const sortedTrips = allRecentTrips
              .sort(
                (a, b) =>
                  new Date(b.createdAt || b.borrowed_at_plan) -
                  new Date(a.createdAt || a.borrowed_at_plan)
              )
              .slice(0, 10)
              .map((trip) => {
                let rawInspectionData = null;
                if (trip.inspectionData) {
                  rawInspectionData = trip.inspectionData;
                } else if (trip.inspection_data) {
                  try {
                    rawInspectionData =
                      typeof trip.inspection_data === "string"
                        ? JSON.parse(trip.inspection_data)
                        : trip.inspection_data;
                  } catch {
                    rawInspectionData = null;
                  }
                }

                const inspectionStatus =
                  rawInspectionData?.inspection_status || null;
                const inspectionRejectionReason =
                  rawInspectionData?.rejection_reason || null;

                return {
                  id: trip.id,
                  uuid: trip.uuid,
                  user: { name: trip.user?.name || "-" },
                  mobil: { no_polisi: trip.mobil?.no_polisi || "-" },
                  borrowed_at_plan: trip.borrowed_at_plan,
                  returned_at_plan: trip.returned_at_plan,
                  status: trip.status,
                  purpose: trip.purpose || trip.destination || "-",
                  driverName: trip.driverName,
                  inspectionStatus,
                  inspectionRejectionReason,
                  rawInspectionData,
                };
              });

            console.log("Admin Dashboard - Sorted Trips:", sortedTrips);

            setDriverStats(adminStats);
            setRecentTrips(sortedTrips);
            setCurrentTrip(null);

            setInspectionNotificationContext((prev) => {
              if (!prev?.tripId) return prev;
              const matchedTrip = sortedTrips.find(
                (trip) => trip.uuid === prev.tripId
              );
              if (!matchedTrip) return prev;
              const matchedInspectionData =
                matchedTrip.rawInspectionData ||
                matchedTrip.inspectionData ||
                prev.inspectionData ||
                null;
              const matchedReason =
                prev.rejectionReason ||
                matchedTrip.inspectionRejectionReason ||
                (matchedInspectionData
                  ? matchedInspectionData.rejection_reason
                  : null) ||
                null;
              return {
                ...prev,
                tripData: matchedTrip,
                inspectionData: matchedInspectionData,
                rejectionReason: matchedReason,
              };
            });
          } else {
            // Fallback if API fails
            console.error(
              "Admin Dashboard - Failed to fetch drivers:",
              driversResponse.status,
              driversResponse.statusText
            );
            const errorText = await driversResponse.text();
            console.error("Admin Dashboard - Error response:", errorText);

            const adminStats = {
              totalTrips: 0,
              activeTrips: 0,
              totalReimburse: 0,
              pendingReimburse: 0,
              status: "Admin View",
            };

            setDriverStats(adminStats);
            setRecentTrips([]);
            setCurrentTrip(null);
          }
        } catch (error) {
          console.error("Error fetching drivers data for admin:", error);
          // Fallback data
          const adminStats = {
            totalTrips: 0,
            activeTrips: 0,
            totalReimburse: 0,
            pendingReimburse: 0,
            status: "Admin View",
          };

          setDriverStats(adminStats);
          setRecentTrips([]);
          setCurrentTrip(null);
        }

        setLoading(false);
        return;
      }

      // Fetch driver statistics from API for actual drivers
      const statsResponse = await fetch(
        apiUrl(`/driver/stats/${user?.uuid}`),
        {
          credentials: "include",
        }
      );

      if (statsResponse.ok) {
        const statsData = await statsResponse.json();

        // Update driver stats with real data
        const realStats = {
          totalTrips: statsData.totalTrips || 0,
          activeTrips: statsData.activeTrips || 0,
          totalReimburse: statsData.totalReimburse || 0,
          pendingReimburse: statsData.pendingReimburse || 0,
          status: statsData.status
            ? statsData.status.charAt(0).toUpperCase() +
              statsData.status.slice(1).replace("_", " ")
            : "Available",
        };

        // Update recent trips with real data (shows active trips - pending, approved, borrowed)
        const realTrips = statsData.recentTrips
          ? statsData.recentTrips.map((trip) => {
              let rawInspectionData = null;
              if (trip.inspectionData) {
                rawInspectionData = trip.inspectionData;
              } else if (trip.inspection_data) {
                try {
                  rawInspectionData =
                    typeof trip.inspection_data === "string"
                      ? JSON.parse(trip.inspection_data)
                      : trip.inspection_data;
                } catch {
                  rawInspectionData = null;
                }
              }

              const inspectionStatus =
                rawInspectionData?.inspection_status || null;
              const inspectionRejectionReason =
                rawInspectionData?.rejection_reason || null;

              return {
                id: trip.id,
                uuid: trip.uuid,
                user: { name: trip.user?.name || "-" },
                mobil: { no_polisi: trip.mobil?.no_polisi || "-" },
                borrowed_at_plan: trip.borrowed_at_plan,
                returned_at_plan: trip.returned_at_plan,
                status: trip.status,
                purpose: trip.purpose || trip.destination || "-",
                inspectionStatus,
                inspectionRejectionReason,
                rawInspectionData,
              };
            })
          : [];

        // Update current trip with real data
        let realCurrentTrip = null;
        if (statsData.currentTrip) {
          realCurrentTrip = {
            id: statsData.currentTrip.id,
            employee: statsData.currentTrip.user?.name || "-",
            destination: statsData.currentTrip.destination || "-",
            startTime: statsData.currentTrip.borrowed_at_plan
              ? new Date(
                  statsData.currentTrip.borrowed_at_plan
                ).toLocaleTimeString("id-ID", {
                  hour: "2-digit",
                  minute: "2-digit",
                })
              : "-",
            estimatedEnd: statsData.currentTrip.returned_at_plan
              ? new Date(
                  statsData.currentTrip.returned_at_plan
                ).toLocaleTimeString("id-ID", {
                  hour: "2-digit",
                  minute: "2-digit",
                })
              : "-",
            car: statsData.currentTrip.mobil
              ? `${statsData.currentTrip.mobil.merk} ${statsData.currentTrip.mobil.nama} - ${statsData.currentTrip.mobil.no_polisi}`
              : "-",
            purpose:
              statsData.currentTrip.purpose ||
              statsData.currentTrip.destination ||
              "-",
            status: "On Trip",
            progress: 65, // This would need to be calculated based on actual trip progress
          };
        }

        setDriverStats(realStats);
        setRecentTrips(realTrips);
        setCurrentTrip(realCurrentTrip);

        setInspectionNotificationContext((prev) => {
          if (!prev?.tripId) return prev;
          const matchedTrip =
            realTrips.find((trip) => trip.uuid === prev.tripId) ||
            (realCurrentTrip && realCurrentTrip.uuid === prev.tripId
              ? realCurrentTrip
              : null);
          if (!matchedTrip) return prev;

          const matchedInspectionData =
            matchedTrip.rawInspectionData ||
            matchedTrip.inspectionData ||
            prev.inspectionData ||
            null;

          const matchedReason =
            prev.rejectionReason ||
            matchedTrip.inspectionRejectionReason ||
            (matchedInspectionData
              ? matchedInspectionData.rejection_reason
              : null) ||
            null;

          return {
            ...prev,
            tripData: matchedTrip,
            inspectionData: matchedInspectionData,
            rejectionReason: matchedReason,
          };
        });
      } else {
        // Fallback to mock data if API fails
        console.warn("Failed to fetch driver stats, using mock data");
        const mockStats = {
          totalTrips: 0,
          activeTrips: 0,
          totalReimburse: 0,
          pendingReimburse: 0,
          status: "Available",
        };

        setDriverStats(mockStats);
        setRecentTrips([]);
        setCurrentTrip(null);
      }
    } catch (error) {
      console.error("Error fetching driver data:", error);
      // Fallback to empty data on error
      const emptyStats = {
        totalTrips: 0,
        activeTrips: 0,
        totalReimburse: 0,
        pendingReimburse: 0,
        status: "Available",
      };

      setDriverStats(emptyStats);
      setRecentTrips([]);
      setCurrentTrip(null);
    } finally {
      setLoading(false);
    }
  }, [role, user?.uuid]);

  // Fetch wallet info (sama seperti DashboardEmployee)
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

  // Fetch advance requests (sama seperti DashboardEmployee)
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

  // WebSocket listener for real-time driver status updates
  useEffect(() => {
    const isDriver = role === "Driver";
    const isAdmin =
      role === "Superadmin" ||
      role === "Human Resource Development" ||
      role === "Administrator";

    if (socket && (isDriver || isAdmin)) {
      const handleDriverStatusUpdate = (data) => {
        console.log("Received driver status update:", data);
        if (data.userId === user?.uuid) {
          setDriverStats((prev) => ({
            ...prev,
            status: data.status
              ? data.status.charAt(0).toUpperCase() +
                data.status.slice(1).replace("_", " ")
              : "Available",
          }));
        }
      };

      const handleRequestUpdated = (data) => {
        console.log(
          "Received request-updated event in DashboardPengemudi:",
          data
        );
        fetchDriverData();
      };

      const handleRequestRejected = (data) => {
        console.log(
          "Received request-rejected event in DashboardPengemudi:",
          data
        );
        fetchDriverData();
      };

      const handleReturnRequest = (data) => {
        console.log(
          "Received return-request event in DashboardPengemudi:",
          data
        );
        fetchDriverData();
      };

      const handleReturnApproved = (data) => {
        console.log(
          "Received return-approved event in DashboardPengemudi:",
          data
        );
        fetchDriverData();
      };

      const handleReimburseUpdate = (data) => {
        console.log("Received reimburse update in DashboardPengemudi:", data);
        fetchDriverData();
      };

      // Refresh kas perusahaan jika ada topup / reimburse / expense (socket backend emit wallet-updated)
      const handleWalletUpdated = (data) => {
        console.log(
          "Received wallet-updated event in DashboardPengemudi:",
          data
        );
        fetchWalletInfo();
      };

      // Refresh advance jika ada approve / pengurangan melalui reimburse atau expense (socket backend emit advance-updated)
      const handleAdvanceUpdated = (data) => {
        console.log(
          "Received advance-updated event in DashboardPengemudi:",
          data
        );
        fetchAdvanceRequests();
      };

      const openReimburseFromNotification = async (event) => {
        if (event?.detail?.type === "reimburse_rejected" && role === "Driver") {
          const d = event.detail;
          let init = d.initialData || d.data || {};
          if (d.notificationUuid)
            setPendingDismissNotifUuid(d.notificationUuid);
          if (d.messageUuid) setPendingDismissMessageUuid(d.messageUuid);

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
                  account_owner_name:
                    rd.account_owner_name ?? init.account_owner_name,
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

          try {
            const tripId = init.trip_id;
            if (tripId) {
              const res = await fetch(apiUrl(`/permintaan/${tripId}`), {
                credentials: "include",
              });
              if (res.ok) {
                const tripData = await res.json();
                setCurrentTrip(tripData);
              } else {
                setCurrentTrip({ uuid: tripId });
              }
            }
          } catch (e) {
            console.warn("Failed to fetch trip for reimburse popup:", e);
          }

          setShowReimbursePopup(true);
        }
      };

      // Open AdvanceRequestModal with initial data when driver clicks rejected notification
      const openAdvanceFromNotification = async (event) => {
        if (event?.detail?.type === "advance_rejected" && role === "Driver") {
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
                const amountValue =
                  ad.requested_amount ?? ad.amount ?? init.amount;
                const cleanAmount =
                  amountValue != null ? Math.floor(Number(amountValue)) : null;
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
                  account_owner_name:
                    ad.account_owner_name ?? init.account_owner_name,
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

      const openInspectionFromNotification = async (event) => {
        const detail = event?.detail;
        if (
          !detail ||
          detail.type !== "inspection_rejected" ||
          role !== "Driver"
        ) {
          return;
        }

        const {
          tripId,
          relatedId,
          rejectionReason,
          notificationUuid,
          inspectionData: detailInspectionData,
          data,
        } = detail;

        const resolvedTripId = tripId || relatedId || data?.related_id;
        if (!resolvedTripId) {
          console.warn(
            "openInspectionFromNotification: tripId not found in detail",
            detail
          );
          return;
        }

        if (notificationUuid) {
          setPendingInspectionNotifUuid(notificationUuid);
        }
        const reason =
          rejectionReason ||
          detail.rejection_reason ||
          data?.rejection_reason ||
          null;
        setInspectionRejectionReason(reason);

        let inspectionDetailData =
          detailInspectionData || data?.inspection_data || null;

        try {
          const response = await fetch(
            apiUrl(`/driver/inspection/${resolvedTripId}`),
            {
              credentials: "include",
            }
          );
          if (response.ok) {
            const inspectionResponse = await response.json();
            const tripData =
              inspectionResponse?.data?.trip ||
              inspectionResponse?.trip ||
              inspectionResponse;
            const inspectionPayload =
              inspectionResponse?.data?.inspectionData ||
              inspectionResponse?.inspectionData ||
              null;
            if (inspectionPayload) {
              inspectionDetailData = inspectionPayload;
            }
            if (tripData) {
              setCurrentTrip(tripData);
              setShowInspectionModal(true);
              setPreviousInspectionData(inspectionDetailData);
              setInspectionNotificationContext({
                tripId: resolvedTripId,
                tripData,
                inspectionData: inspectionDetailData,
                rejectionReason: reason,
              });
              return;
            }
          } else {
            console.warn(
              "Failed to fetch inspection detail, status:",
              response.status
            );
          }
        } catch (e) {
          console.error("Error fetching inspection detail:", e);
        }

        const fallbackTrip =
          recentTrips.find((trip) => trip.uuid === resolvedTripId) ||
          recentTrips.find((trip) => trip.id === resolvedTripId);

        if (fallbackTrip) {
          const fallbackInspectionData =
            fallbackTrip.rawInspectionData ||
            fallbackTrip.inspectionData ||
            inspectionDetailData ||
            null;

          setCurrentTrip(fallbackTrip);
          setPreviousInspectionData(fallbackInspectionData);
          setShowInspectionModal(true);
          setInspectionNotificationContext({
            tripId: resolvedTripId,
            tripData: fallbackTrip,
            inspectionData: fallbackInspectionData,
            rejectionReason: reason,
          });
        } else {
          console.warn(
            "open-inspection-popup fallback: trip not found for",
            resolvedTripId
          );
          setInspectionNotificationContext({
            tripId: resolvedTripId,
            tripData: detail?.tripData || null,
            inspectionData: inspectionDetailData || null,
            rejectionReason: reason,
          });
        }
      };

      socket.on("driver-status-updated", handleDriverStatusUpdate);
      socket.on("request-updated", handleRequestUpdated);
      socket.on("request-rejected", handleRequestRejected);
      socket.on("return-request", handleReturnRequest);
      socket.on("return-approved", handleReturnApproved);
      socket.on("reimburse-updated", handleReimburseUpdate);
      socket.on("wallet-updated", handleWalletUpdated);
      socket.on("advance-updated", handleAdvanceUpdated);

      // Listen untuk wallet_topup notifications (sama seperti DashboardEmployee)
      const handleWalletNotification = (notification) => {
        if (notification.type === "wallet_topup") {
          fetchWalletInfo();
        }
        if (
          notification.type === "advance_approved" ||
          notification.type === "advance_rejected"
        ) {
          fetchAdvanceRequests();
          fetchWalletInfo();
        }
      };
      socket.on("new-notification", handleWalletNotification);

      // Listen for refresh-notifications event
      const handleRefreshNotifications = () => {
        console.log(
          "Received refresh-notifications event in DashboardPengemudi"
        );
        if (window.refreshNotifications) {
          window.refreshNotifications();
        }
        // Also refresh driver data to get latest trip status
        fetchDriverData();
      };
      socket.on("refresh-notifications", handleRefreshNotifications);

      // Listen for trip-status-updated event
      const handleTripStatusUpdated = (data) => {
        console.log(
          "Received trip-status-updated event in DashboardPengemudi:",
          data
        );
        // Refresh driver data to get latest trip status
        fetchDriverData();
        // Refresh notifications
        if (window.refreshNotifications) {
          window.refreshNotifications();
        }
      };
      socket.on("trip-status-updated", handleTripStatusUpdated);

      window.addEventListener(
        "open-reimburse-popup",
        openReimburseFromNotification
      );
      window.addEventListener(
        "open-advance-modal",
        openAdvanceFromNotification
      );
      window.addEventListener(
        "open-inspection-popup",
        openInspectionFromNotification
      );

      const pendingInspectionPayload = sessionStorage.getItem(
        "driverInspectionPopup"
      );
      if (pendingInspectionPayload) {
        try {
          const parsedDetail = JSON.parse(pendingInspectionPayload);
          sessionStorage.removeItem("driverInspectionPopup");
          openInspectionFromNotification({ detail: parsedDetail });
        } catch (err) {
          console.warn(
            "Failed to parse stored driver inspection popup payload:",
            err
          );
          sessionStorage.removeItem("driverInspectionPopup");
        }
      }

      return () => {
        socket.off("driver-status-updated", handleDriverStatusUpdate);
        socket.off("request-updated", handleRequestUpdated);
        socket.off("request-rejected", handleRequestRejected);
        socket.off("return-request", handleReturnRequest);
        socket.off("return-approved", handleReturnApproved);
        socket.off("reimburse-updated", handleReimburseUpdate);
        socket.off("wallet-updated", handleWalletUpdated);
        socket.off("advance-updated", handleAdvanceUpdated);
        socket.off("new-notification", handleWalletNotification);
        socket.off("refresh-notifications", handleRefreshNotifications);
        socket.off("trip-status-updated", handleTripStatusUpdated);
        window.removeEventListener(
          "open-reimburse-popup",
          openReimburseFromNotification
        );
        window.removeEventListener(
          "open-advance-modal",
          openAdvanceFromNotification
        );
        window.removeEventListener(
          "open-inspection-popup",
          openInspectionFromNotification
        );
      };
    }
  }, [socket, role, user?.uuid, recentTrips, fetchDriverData]);

  useEffect(() => {
    const isDriver =
      role === "Driver" &&
      hasPermission(permissions, "view drivers dashboard", role);
    const isAdmin =
      (role === "Superadmin" ||
        role === "Human Resource Development" ||
        role === "Administrator") &&
      hasPermission(permissions, "view drivers dashboard", role);
    if (isDriver || isAdmin) {
      fetchDriverData();
      fetchWalletInfo();
      fetchAdvanceRequests();
    }
  }, [
    permissions,
    role,
    fetchDriverData,
    fetchWalletInfo,
    fetchAdvanceRequests,
  ]);

  // Filter and sort recent trips
  const filteredRecentTrips = useMemo(() => {
    let filtered = [...recentTrips];

    // Sort
    if (sortField && sortField !== "no") {
      filtered.sort((a, b) => {
        let aValue = a[sortField];
        let bValue = b[sortField];

        if (sortField === "user") {
          aValue = a.user?.name || "";
          bValue = b.user?.name || "";
        } else if (sortField === "mobil") {
          aValue = a.mobil?.no_polisi || "";
          bValue = b.mobil?.no_polisi || "";
        } else if (sortField === "purpose") {
          aValue = a.purpose || "";
          bValue = b.purpose || "";
        } else if (sortField === "driverName") {
          aValue = a.driverName || "";
          bValue = b.driverName || "";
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

    // Sorting for 'no' column is handled by reversing the array
    if (sortField === "no") {
      if (sortDirection === "desc") {
        filtered = filtered.reverse();
      }
      // For 'asc', keep the original order (no action needed)
    }

    return filtered;
  }, [recentTrips, sortField, sortDirection]);

  const handleSort = (field) => {
    if (sortField === field) {
      setSortDirection(sortDirection === "asc" ? "desc" : "asc");
    } else {
      setSortField(field);
      setSortDirection("asc");
    }
  };

  const inspectionReadyTrip = recentTrips.find((trip) => {
    const status = (trip.status || "").toLowerCase();
    const inspectionStatus = (trip.inspectionStatus || "").toLowerCase();
    if (status !== "approved") return false;
    if (inspectionStatus === "pending" || inspectionStatus === "approved")
      return false;
    return true;
  });

  const inspectionNotificationTrip =
    inspectionNotificationContext?.tripData ||
    (inspectionNotificationContext?.tripId
      ? recentTrips.find(
          (trip) => trip.uuid === inspectionNotificationContext.tripId
        )
      : null);

  const hasInspectionPending = recentTrips.some(
    (trip) => (trip.inspectionStatus || "").toLowerCase() === "pending"
  );

  const hasBorrowedTrip = recentTrips.some(
    (trip) => trip.status?.toLowerCase() === "borrowed"
  );

  const inspectionTripForButton =
    inspectionReadyTrip || inspectionNotificationTrip;

  const inspectionButtonDisabled = hasBorrowedTrip || !inspectionTripForButton;

  const inspectionButtonTitle = hasBorrowedTrip
    ? "Pemeriksaan sudah selesai, OTP sudah diterima employee"
    : inspectionTripForButton
    ? "Lakukan pemeriksaan mobil"
    : hasInspectionPending
    ? "Menunggu review koordinator"
    : "Tidak ada perjalanan yang perlu diperiksa";

  const handleInspectCar = async () => {
    if (!inspectionTripForButton) {
      alert("Tidak ada perjalanan yang siap diperiksa saat ini.");
      return;
    }

    const usingNotificationContext =
      !inspectionReadyTrip && inspectionNotificationContext;

    if (usingNotificationContext) {
      const contextData = inspectionNotificationContext;
      const contextTripId = contextData?.tripId;

      if (!contextTripId) {
        console.warn("Inspection notification context missing tripId");
        return;
      }

      let finalTripData =
        contextData.tripData || inspectionNotificationTrip || null;
      let finalInspectionData = contextData.inspectionData || null;
      let finalReason =
        contextData.rejectionReason ||
        (finalInspectionData ? finalInspectionData.rejection_reason : null) ||
        null;

      if (!contextData.tripData) {
        try {
          const response = await fetch(
            apiUrl(`/permintaan/${contextTripId}`),
            {
              credentials: "include",
            }
          );

          if (response.ok) {
            const tripData = await response.json();
            finalTripData = tripData;
            finalInspectionData =
              contextData.inspectionData ||
              tripData?.inspection_data ||
              tripData?.inspectionData ||
              null;
            finalReason =
              contextData.rejectionReason ||
              (finalInspectionData
                ? finalInspectionData.rejection_reason
                : null) ||
              null;

            setInspectionNotificationContext((prev) => ({
              ...prev,
              tripData,
              inspectionData: finalInspectionData,
              rejectionReason: finalReason,
            }));
          } else {
            console.warn(
              "Failed to refetch trip for inspection context, status:",
              response.status
            );
          }
        } catch (error) {
          console.error(
            "Error fetching trip details for inspection context:",
            error
          );
        }
      }

      if (finalTripData) {
        setCurrentTrip(finalTripData);
      }
      if (finalInspectionData) {
        setPreviousInspectionData(finalInspectionData);
      }
      if (finalReason) {
        setInspectionRejectionReason(finalReason);
      }
      setShowInspectionModal(true);
      return;
    }

    setPendingInspectionNotifUuid(null);
    const tripInspectionData =
      inspectionReadyTrip.rawInspectionData ||
      inspectionReadyTrip.inspectionData ||
      null;
    const tripRejectionReason =
      inspectionReadyTrip.inspectionRejectionReason ||
      (tripInspectionData ? tripInspectionData.rejection_reason : null) ||
      null;

    setInspectionRejectionReason(tripRejectionReason);
    setPreviousInspectionData(tripInspectionData);
    setInspectionNotificationContext(null);

    try {
      const response = await fetch(
        apiUrl(`/permintaan/${inspectionReadyTrip.uuid}`),
        {
          credentials: "include",
        }
      );

      if (response.ok) {
        const tripData = await response.json();
        setCurrentTrip(tripData);
        setShowInspectionModal(true);
      } else {
        setCurrentTrip(inspectionReadyTrip);
        setShowInspectionModal(true);
      }
    } catch (error) {
      console.error("Error fetching trip details:", error);
      setCurrentTrip(inspectionReadyTrip);
      setShowInspectionModal(true);
    }
  };

  // Check if there's an active trip for reimburse
  const hasActiveTrip = recentTrips.some(
    (trip) => trip.status?.toLowerCase() === "borrowed"
  );

  const handleInputReimburse = async () => {
    // Find current borrowed trip for reimburse
    const borrowedTrip = recentTrips.find(
      (trip) => trip.status?.toLowerCase() === "borrowed"
    );
    if (borrowedTrip) {
      try {
        // Reset reimburseInitialData untuk memastikan tidak ada prefill data rejected
        // Data rejected hanya di-fetch saat klik detail dari pesan/notifikasi
        setReimburseInitialData(null);
        
        // Fetch detailed trip data including mobil information
        const response = await fetch(
          apiUrl(`/permintaan/${borrowedTrip.uuid}`),
          {
            credentials: "include",
          }
        );

        if (response.ok) {
          const tripData = await response.json();
          setCurrentTrip(tripData);
          setShowReimbursePopup(true);
        } else {
          // Fallback to basic trip data
          setCurrentTrip(borrowedTrip);
          setShowReimbursePopup(true);
        }
      } catch (error) {
        console.error("Error fetching trip details:", error);
        // Fallback to basic trip data
        setCurrentTrip(borrowedTrip);
        setShowReimbursePopup(true);
      }
    } else {
      alert("Tidak ada perjalanan yang sedang berlangsung untuk reimburse");
    }
  };

  const handleReturnCar = () => {
    navigate("/driver/return-car");
  };

  const handleViewHistory = () => {
    navigate("/driver/history");
  };

  const dismissInspectionNotificationsForTrip = async (tripId) => {
    if (!tripId) return;
    try {
      await fetch(apiUrl(`/notifications/dismiss-by-inspection/${tripId}`), {
        method: "PATCH",
        credentials: "include",
      });
    } catch (error) {
      console.warn(
        "Failed to dismiss inspection notifications for trip:",
        tripId,
        error
      );
    }
  };

  const handleViewTripDetail = (tripId) => {
    navigate(`/permintaan/detail/${tripId}`, {
      state: { from: location.pathname },
    });
  };

  const dismissNotification = async (notificationUuid) => {
    if (!notificationUuid) return;
    try {
      const response = await fetch(
        apiUrl(`/notifications/${notificationUuid}/dismiss`),
        {
          method: "PATCH",
          credentials: "include",
        }
      );

      if (response.ok) {
        console.log("Notification dismissed successfully:", notificationUuid);
        if (window.refreshNotifications) {
          window.refreshNotifications();
        }
      } else {
        console.error("Failed to dismiss notification:", notificationUuid);
      }
    } catch (error) {
      console.error("Error dismissing notification:", error);
    }
  };

  const handleInspectionConfirm = async (inspectionData) => {
    setInspectionLoading(true);
    setInspectionUploadProgress(0);
    try {
      const tripUuid = inspectionData.tripId;
      const formData = new FormData();

      // Add photos
      inspectionData.photos.forEach((photo) => {
        formData.append(`photos`, photo);
      });

      // Add videos
      inspectionData.videos.forEach((video) => {
        formData.append(`videos`, video);
      });

      // Add inspection data
      formData.append("tripId", inspectionData.tripId);
      formData.append(
        "checkedItems",
        JSON.stringify(inspectionData.checkedItems)
      );
      formData.append(
        "mobilBarang",
        JSON.stringify(inspectionData.mobilBarang)
      );
      if (inspectionData.barangQuantities) {
        formData.append(
          "barangQuantities",
          JSON.stringify(inspectionData.barangQuantities)
        );
      }
      if (inspectionData.barangNotes) {
        formData.append(
          "barangNotes",
          JSON.stringify(inspectionData.barangNotes)
        );
      }
      if (inspectionData.barangDataWithHistory) {
        formData.append(
          "barangDataWithHistory",
          JSON.stringify(inspectionData.barangDataWithHistory)
        );
      }
      formData.append("inspectionNotes", inspectionData.inspectionNotes);
      formData.append("driverId", user?.uuid);

      // Use uploadWithProgress untuk tracking upload progress
      const response = await uploadWithProgress(
        apiUrl("/driver/inspection"),
        formData,
        {
          credentials: "include",
          method: "POST",
          onProgress: (percent) => {
            setInspectionUploadProgress(percent);
          },
        }
      );

      if (response.ok) {
        const result = await response.json();
        console.log("Inspection submitted successfully:", result);

        // Refresh data first
        fetchDriverData();
        if (pendingInspectionNotifUuid) {
          try {
            await dismissNotification(pendingInspectionNotifUuid);
          } catch (dismissError) {
            console.warn(
              "Failed to dismiss inspection notification:",
              dismissError
            );
          }
          setPendingInspectionNotifUuid(null);
        }
        setInspectionNotificationContext(null);
        await dismissInspectionNotificationsForTrip(tripUuid);
        if (window.dispatchEvent) {
          window.dispatchEvent(
            new CustomEvent("dismiss-inspection-notification", {
              detail: {
                tripId: tripUuid,
                notificationUuid: pendingInspectionNotifUuid || null,
              },
            })
          );
        }
        // Refresh notifications via WebSocket (will be handled by listener)
        // Don't navigate immediately - let the modal close naturally
        // The data will refresh automatically via WebSocket events
      } else {
        // Try to get error message from response
        let errorMessage = "Terjadi kesalahan";
        try {
          const error = await response.json();
          errorMessage = error.message || error.msg || errorMessage;
        } catch {
          // If response is not JSON, try to get text
          try {
            const errorText = await response.text();
            if (errorText) {
              errorMessage = errorText;
            }
          } catch (textError) {
            console.warn("Could not parse error response:", textError);
          }
        }
        console.error(
          "Inspection submission failed:",
          response.status,
          errorMessage
        );
        throw new Error(errorMessage);
      }
    } catch (error) {
      console.error("Error submitting inspection:", error);

      // Provide more specific error messages
      let errorMessage = "Terjadi kesalahan saat mengirim pemeriksaan";

      if (error.name === "AbortError" || error.message.includes("aborted")) {
        errorMessage =
          "Waktu upload habis. File terlalu besar atau koneksi lambat. Silakan coba lagi dengan file yang lebih kecil atau periksa koneksi internet Anda.";
      } else if (error.message && error.message !== "Terjadi kesalahan") {
        errorMessage = `Gagal mengirim pemeriksaan: ${error.message}`;
      } else if (error.message) {
        errorMessage = `Gagal mengirim pemeriksaan: ${error.message}`;
      }

      alert(errorMessage);
      throw error; // Re-throw so InspectionModal can handle it
    } finally {
      setInspectionLoading(false);
      setInspectionUploadProgress(0);
    }
  };

  const handleReimburseConfirm = async (reimburseData) => {
    setReimburseLoading(false);
    try {
      setShowReimbursePopup(false);
      setCurrentTrip(null);
      fetchDriverData();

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

      if (pendingDismissMessageUuid || reimburseData?.messageUuid) {
        try {
          const targetMessageUuid =
            reimburseData?.messageUuid || pendingDismissMessageUuid;
          if (targetMessageUuid) {
            await fetch(apiUrl(`/messages/${targetMessageUuid}/dismiss`), {
              method: "PATCH",
              credentials: "include",
            });
          } else if (reimburseData?.reimburseId) {
            await fetch(
              apiUrl(
                `/notifications/dismiss-by-reimburse/${reimburseData.reimburseId}`
              ),
              {
                method: "PATCH",
                credentials: "include",
              }
            );
          }
        } catch (e) {
          console.warn("Failed to dismiss rejected message after resubmit:", e);
        }
        setPendingDismissMessageUuid(null);
      }

      if (reimburseData?.reimburseId) {
        try {
          await fetch(
            apiUrl(
              `/notifications/dismiss-by-reimburse/${reimburseData.reimburseId}`
            ),
            {
              method: "PATCH",
              credentials: "include",
            }
          );
        } catch (err) {
          console.warn(
            "Failed to dismiss reimburse notifications after resubmit:",
            err
          );
        }
      }
    } catch (error) {
      console.error("Error in reimburse confirm callback:", error);
    }
  };

  if (loading) {
    return (
      <Layout>
        <div className="bg-white rounded-[8px] min-h-screen flex items-center justify-center">
          <div className="text-center">
            <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-blue-600 mx-auto mb-4"></div>
            <p className="text-gray-600">Memuat dashboard pengemudi...</p>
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
          <h1 className="text-[#9C9C9C] ml-4 mt-1">Dashboard Pengemudi</h1>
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
                <h2 className="text-xl font-semibold mb-2">Status Driver</h2>
                <div className="flex items-center flex-wrap gap-x-3 gap-y-1">
                  <span
                    className={`px-3 py-1 rounded-full text-xs sm:text-sm font-medium ${
                      driverStats.status?.toLowerCase() === "available"
                        ? "bg-[#E2FCF3] border border-[#8ADFC3] text-[#0EA976]"
                        : driverStats.status?.toLowerCase() === "on trip"
                        ? "bg-[#FFE5E6] border border-[#FD8A8A] text-[#FF5656]"
                        : driverStats.status?.toLowerCase() === "busy"
                        ? "bg-[#FFF3E6] border border-[#FFD6AD] text-[#FF8000]"
                        : driverStats.status?.toLowerCase() === "off duty"
                        ? "bg-gray-100 text-gray-800"
                        : "bg-gray-100 text-gray-800"
                    }`}
                  >
                    {getDriverStatusText(driverStats.status)}
                  </span>
                  <span className="text-blue-100 text-xs sm:text-sm whitespace-nowrap leading-tight">
                    Terakhir update: {new Date().toLocaleTimeString()}
                  </span>
                </div>
              </div>
            </div>
            <FaCar className="text-4xl text-blue-200" />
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
                <button
                  onClick={() => navigate("/wallet/expense/new")}
                  className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-white bg-[#2671D9] rounded-lg hover:bg-[#1F5AAD] transition-colors shadow-sm cursor-pointer"
                >
                  <FaPlus className="text-[10px]" />
                  <span>Penggunaan Saldo</span>
                </button>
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
                  {walletLoading
                    ? "..."
                    : new Intl.NumberFormat("id-ID", {
                        style: "currency",
                        currency: "IDR",
                        minimumFractionDigits: 0,
                      }).format(walletInfo.balance)}
                </p>
                <p className="text-[10px] text-blue-600">
                  {walletLoading
                    ? "Memuat saldo..."
                    : walletError
                    ? walletError
                    : walletInfo.allowOverdraft
                    ? `Limit overdraft: Rp ${walletInfo.overdraftLimit.toLocaleString(
                        "id-ID"
                      )}`
                    : "Tidak boleh minus"}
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
                    : new Intl.NumberFormat("id-ID", {
                        style: "currency",
                        currency: "IDR",
                        minimumFractionDigits: 0,
                      }).format(
                        advances
                          .filter((a) => a.status === "approved")
                          .reduce((sum, a) => {
                            const remaining =
                              a.remaining_amount !== null
                                ? Number(a.remaining_amount)
                                : Number(a.approved_amount || 0);
                            return sum + remaining;
                          }, 0)
                      )}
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
                  Total Reimburse
                </p>
                <p className="text-lg font-bold text-gray-900 mb-1">
                  {new Intl.NumberFormat("id-ID", {
                    style: "currency",
                    currency: "IDR",
                    minimumFractionDigits: 0,
                  }).format(driverStats.totalReimburse)}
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
                  {driverStats.pendingReimburse}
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
                <p>Total Perjalanan</p>
                <h1 className="font-bold text-2xl">{driverStats.totalTrips}</h1>
              </div>
              <div className="w-10 h-10 bg-white rounded-[20px] mt-2 flex items-center justify-center">
                <FaRoad className="w-5 h-5 text-[#0686D4]" />
              </div>
            </div>
          </div>

          <div className="flex-1 min-w-[250px] max-w-xs h-[68px] bg-[#5197F9] rounded-[8px] flex">
            <div className="ml-2 flex p-2 w-full">
              <div className="flex-1">
                <p>Perjalanan Aktif</p>
                <h1 className="font-bold text-2xl">
                  {driverStats.activeTrips}
                </h1>
              </div>
              <div className="w-10 h-10 bg-white rounded-[20px] mt-2 flex items-center justify-center">
                <FaClock className="w-5 h-5 text-[#5197F9]" />
              </div>
            </div>
          </div>

          <div className="flex-1 min-w-[250px] max-w-xs h-[68px] bg-[#8C62FF] rounded-[8px] flex">
            <div className="ml-2 flex p-2 w-full">
              <div className="flex-1">
                <p>Total Reimburse</p>
                <h1 className="font-bold text-2xl">
                  Rp {driverStats.totalReimburse.toLocaleString()}
                </h1>
              </div>
              <div className="w-10 h-10 bg-white rounded-[20px] mt-2 flex items-center justify-center">
                <FaMoneyBillWave className="w-5 h-5 text-[#8C62FF]" />
              </div>
            </div>
          </div>

          <div className="flex-1 min-w-[250px] max-w-xs h-[68px] bg-[#0EA976] rounded-[8px] flex">
            <div className="ml-2 flex p-2 w-full">
              <div className="flex-1">
                <p>Pending Reimburse</p>
                <h1 className="font-bold text-2xl">
                  {driverStats.pendingReimburse}
                </h1>
              </div>
              <div className="w-10 h-10 bg-white rounded-[20px] mt-2 flex items-center justify-center">
                <FaExclamationTriangle className="w-5 h-5 text-[#0EA976]" />
              </div>
            </div>
          </div>
        </div>

        {/* Current Trip Card */}
        {currentTrip && (
          <div className="bg-white border border-gray-200 rounded-lg p-6 shadow-sm mb-8 ml-4 mr-4">
            <h3 className="text-lg font-semibold text-gray-800 mb-4">
              Perjalanan Saat Ini
            </h3>
            <div className="bg-blue-50 rounded-lg p-4">
              <div className="flex items-center justify-between mb-4">
                <div>
                  <h4 className="font-medium text-gray-800">
                    {currentTrip.employee}
                  </h4>
                  <p className="text-sm text-gray-600">
                    {currentTrip.destination}
                  </p>
                  <p className="text-sm text-gray-500">{currentTrip.purpose}</p>
                </div>
                <div className="text-right">
                  <p className="text-sm text-gray-600">{currentTrip.car}</p>
                  <p className="text-sm text-gray-500">
                    {currentTrip.startTime} - {currentTrip.estimatedEnd}
                  </p>
                </div>
              </div>
              <div className="mb-2">
                <div className="flex justify-between text-sm text-gray-600 mb-1">
                  <span>Progress Perjalanan</span>
                  <span>{currentTrip.progress}%</span>
                </div>
                <div className="w-full bg-gray-200 rounded-full h-2">
                  <div
                    className="bg-blue-600 h-2 rounded-full transition-all duration-300"
                    style={{ width: `${currentTrip.progress}%` }}
                  ></div>
                </div>
              </div>
              <div className="flex space-x-2 mt-4">
                <button className="flex items-center space-x-1 bg-blue-600 text-white px-2 py-2 rounded text-xs hover:bg-blue-700 cursor-pointer">
                  <FaMapMarkerAlt className="text-xs" />
                  <span>Track GPS</span>
                </button>
              </div>
            </div>
          </div>
        )}

        {/* Recent Trips */}
        <div className="bg-white border border-gray-200 rounded-lg p-6 shadow-sm ml-4 mr-4">
          <div className="mb-4 flex flex-col sm:flex-row sm:items-center space-y-4 sm:space-y-0">
            <div className="flex flex-col sm:flex-row sm:items-center space-y-4 sm:space-y-0 sm:space-x-4">
              <h3 className="text-lg font-semibold text-gray-800">
                Perjalanan Terbaru
              </h3>
            </div>
            <div className="sm:ml-auto">
              <div className="flex gap-1">
                {/* Hide buttons for Admin roles */}
                {role !== "Superadmin" &&
                  role !== "Human Resource Development" &&
                  role !== "Administrator" && (
                    <>
                      <button
                        onClick={handleInspectCar}
                        disabled={inspectionButtonDisabled}
                        className={`flex items-center space-x-1 px-2 py-2 rounded text-xs transition-colors ${
                          !inspectionButtonDisabled
                            ? "bg-blue-100 text-blue-700 hover:bg-blue-200 cursor-pointer"
                            : "bg-gray-100 text-gray-400 cursor-not-allowed"
                        }`}
                        title={inspectionButtonTitle}
                      >
                        <FaCamera className="text-xs" />
                        <span>Pemeriksaan</span>
                      </button>
                      <button
                        onClick={handleViewHistory}
                        className="flex items-center space-x-1 bg-gray-100 text-gray-700 px-2 py-2 rounded text-xs hover:bg-gray-200 transition-colors cursor-pointer"
                      >
                        <FaHistory className="text-xs" />
                        <span>Riwayat</span>
                      </button>
                    </>
                  )}
                {/* Return button - only show if driver has borrowed trip */}
                {driverStats.currentTrip &&
                  driverStats.currentTrip.status === "borrowed" && (
                    <button
                      onClick={handleReturnCar}
                      className="flex items-center space-x-1 bg-orange-100 text-orange-700 px-2 py-2 rounded text-xs hover:bg-orange-200 transition-colors cursor-pointer"
                    >
                      <FaUndo className="text-xs" />
                      <span>Return</span>
                    </button>
                  )}
              </div>
            </div>
          </div>

          <div className="w-full max-w-[1200px]">
            <div className="overflow-x-auto rounded-lg">
              <table className="w-full bg-white border border-gray-200">
                <thead>
                  <tr className="bg-gray-100">
                    <th className="py-3 px-4 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                      <button
                        onClick={() => handleSort("no")}
                        className="flex items-center hover:text-gray-700 cursor-pointer select-none"
                      >
                        NO
                        <FaSort className="ml-1" style={{ color: "#93B8EC" }} />
                      </button>
                    </th>
                    <th className="py-3 px-4 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                      <button
                        onClick={() => handleSort("user")}
                        className="flex items-center hover:text-gray-700 cursor-pointer"
                      >
                        PEMINJAMAN
                        <FaSort className="ml-1" style={{ color: "#93B8EC" }} />
                      </button>
                    </th>
                    {(role === "Superadmin" ||
                      role === "Human Resource Development" ||
                      role === "Administrator") && (
                      <th className="py-3 px-4 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                        <button
                          onClick={() => handleSort("driverName")}
                          className="flex items-center hover:text-gray-700 cursor-pointer"
                        >
                          DRIVER
                          <FaSort
                            className="ml-1"
                            style={{ color: "#93B8EC" }}
                          />
                        </button>
                      </th>
                    )}
                    <th className="py-3 px-4 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                      <button
                        onClick={() => handleSort("mobil")}
                        className="flex items-center hover:text-gray-700 cursor-pointer"
                      >
                        NOMOR POLISI
                        <FaSort className="ml-1" style={{ color: "#93B8EC" }} />
                      </button>
                    </th>
                    <th className="py-3 px-4 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                      <button
                        onClick={() => handleSort("borrowed_at_plan")}
                        className="flex items-center hover:text-gray-700 cursor-pointer"
                      >
                        RENCANA PINJAM
                        <FaSort className="ml-1" style={{ color: "#93B8EC" }} />
                      </button>
                    </th>
                    <th className="py-3 px-4 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                      <button
                        onClick={() => handleSort("returned_at_plan")}
                        className="flex items-center hover:text-gray-700 cursor-pointer"
                      >
                        RENCANA KEMBALI
                        <FaSort className="ml-1" style={{ color: "#93B8EC" }} />
                      </button>
                    </th>
                    <th className="py-3 px-4 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                      <button
                        onClick={() => handleSort("status")}
                        className="flex items-center hover:text-gray-700 cursor-pointer"
                      >
                        STATUS
                        <FaSort className="ml-1" style={{ color: "#93B8EC" }} />
                      </button>
                    </th>
                    <th className="py-3 px-4 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                      AKSI
                    </th>
                  </tr>
                </thead>
                <tbody className="bg-white divide-y divide-gray-200">
                  {filteredRecentTrips.map((item, index) => (
                    <tr
                      key={item.id || `trip-${index}`}
                      className="hover:bg-gray-50"
                    >
                      <td className="py-4 px-4 whitespace-nowrap text-sm text-gray-900">
                        {index + 1}
                      </td>
                      <td className="py-4 px-4 whitespace-nowrap text-sm text-gray-900">
                        {item.user?.name || "-"}
                      </td>
                      {(role === "Superadmin" ||
                        role === "Human Resource Development" ||
                        role === "Administrator") && (
                        <td className="py-4 px-4 whitespace-nowrap text-sm text-gray-900">
                          {item.driverName || item.driver?.name || "-"}
                        </td>
                      )}
                      <td className="py-4 px-4 whitespace-nowrap text-sm text-gray-900">
                        {item.mobil?.no_polisi || "-"}
                      </td>
                      <td className="py-4 px-4 whitespace-nowrap text-sm text-gray-900">
                        {item.borrowed_at_plan
                          ? new Date(item.borrowed_at_plan).toLocaleDateString(
                              "id-ID",
                              {
                                day: "numeric",
                                month: "long",
                                year: "numeric",
                              }
                            ) +
                            " (" +
                            new Date(item.borrowed_at_plan).toLocaleTimeString(
                              "id-ID",
                              {
                                hour: "2-digit",
                                minute: "2-digit",
                              }
                            ) +
                            ")"
                          : "-"}
                      </td>
                      <td className="py-4 px-4 whitespace-nowrap text-sm text-gray-900">
                        {item.returned_at_plan
                          ? new Date(item.returned_at_plan).toLocaleDateString(
                              "id-ID",
                              {
                                day: "numeric",
                                month: "long",
                                year: "numeric",
                              }
                            ) +
                            " (" +
                            new Date(item.returned_at_plan).toLocaleTimeString(
                              "id-ID",
                              {
                                hour: "2-digit",
                                minute: "2-digit",
                              }
                            ) +
                            ")"
                          : "-"}
                      </td>
                      <td className="py-4 px-4 whitespace-nowrap text-sm text-gray-900">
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
                              : item.status?.toLowerCase() === "return_pending"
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
                      <td className="py-4 px-4 whitespace-nowrap text-sm font-medium">
                        <div className="flex space-x-2 items-center">
                          {(hasPermission(
                            permissions,
                            "detail request",
                            role
                          ) ||
                            role === "Driver") && (
                            <button
                              onClick={() => handleViewTripDetail(item.uuid)}
                              className="text-blue-600 hover:text-blue-900 p-1 cursor-pointer"
                              title="Detail"
                            >
                              <FaEye />
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          {filteredRecentTrips.length === 0 && (
            <div className="text-center py-8 text-gray-500">Tidak Ada Data</div>
          )}
        </div>
      </div>

      {/* Inspection Modal */}
      <InspectionModal
        isOpen={showInspectionModal}
        onClose={() => {
          setShowInspectionModal(false);
          setInspectionUploadProgress(0);
        }}
        onConfirm={handleInspectionConfirm}
        currentTrip={currentTrip}
        loading={inspectionLoading}
        rejectionReason={inspectionRejectionReason}
        previousInspectionData={previousInspectionData}
        uploadProgress={inspectionUploadProgress}
      />

      {/* Reimburse Popup */}
      <ReimbursePopup
        isOpen={showReimbursePopup}
        onClose={() => {
          setShowReimbursePopup(false);
          setReimburseInitialData(null); // Reset initial data saat popup ditutup
          setCurrentTrip(null);
        }}
        initialData={reimburseInitialData}
        onConfirm={(result, notificationUuid) => {
          handleReimburseConfirm(result);
          if (notificationUuid) {
            dismissNotification(notificationUuid);
          }
        }}
        currentTrip={currentTrip}
        loading={reimburseLoading}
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
                `[DashboardPengemudi] Dismissed notifications and messages for advance ${advanceId}`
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
                  console.log(
                    "Message dismiss skipped (might already be deleted):",
                    e.message
                  )
                );
            }
          }

          setPendingDismissNotifUuid(null);
          setPendingDismissMessageUuid(null);
        }}
        initialData={advanceInitialData}
        role="Driver"
      />
    </Layout>
  );
};

export default DashboardPengemudi;
