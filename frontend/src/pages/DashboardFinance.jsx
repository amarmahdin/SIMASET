import React, {
  useState,
  useEffect,
  useMemo,
  useRef,
  useCallback,
} from "react";
import { useNavigate, useLocation } from "react-router-dom";
import { useSelector } from "react-redux";
import {
  FaMoneyBillWave,
  FaCheckCircle,
  FaClock,
  FaExclamationTriangle,
  FaEye,
  FaUser,
  FaCar,
  FaReceipt,
  FaHistory,
  FaSort,
  FaUpload,
  FaTrash,
  FaTimes,
  FaChevronLeft,
  FaChevronRight,
  FaFileExcel,
  FaWallet,
  FaBalanceScale,
  FaFilePdf,
  FaChevronDown,
} from "react-icons/fa";
import Layout from "./Layout";
import { compressImage, validateImage } from "../utils/imageCompression";
import useSocket from "../hooks/useSocket";
import ConfirmModal from "../components/ConfirmModal";
import {
  formatDateIndonesia,
  formatDateTimeIndonesiaFull,
} from "../utils/dateFormat";
import { exportReimburseToExcel } from "../utils/exportToExcel";
import { exportToPdf } from "../utils/exportToPdf";
import { apiUrl } from "../utils/apiBase";

const DashboardFinance = () => {
  const navigate = useNavigate();
  const location = useLocation();
  const { permissions, role, user } = useSelector((state) => state.auth);
  const [loading, setLoading] = useState(true);
  const { socket } = useSocket(role, user?.uuid);

  const [financeStats, setFinanceStats] = useState({
    totalReimburse: 0,
    pendingReimburse: 0,
    approvedReimburse: 0,
    totalAmount: 0,
  });

  const [recentReimburses, setRecentReimburses] = useState([]);
  const [approvedReimburses, setApprovedReimburses] = useState([]);
  const [showHistory, setShowHistory] = useState(false);
  const [selectedReimburse, setSelectedReimburse] = useState(null);
  const [showDetailModal, setShowDetailModal] = useState(false);
  const [actionLoading, setActionLoading] = useState(false);
  const [showConfirmModal, setShowConfirmModal] = useState(false);
  const [confirmAction, setConfirmAction] = useState(null);
  const [rejectReason, setRejectReason] = useState("");
  const [transferProofFiles, setTransferProofFiles] = useState([]);
  const [approvedAmount, setApprovedAmount] = useState("");
  const [partialApprovalReason, setPartialApprovalReason] = useState("");
  const [isCompressing, setIsCompressing] = useState(false);
  const dropdownRef = useRef(null);

  const [currentPage, setCurrentPage] = useState(1);
  const [itemsPerPage, setItemsPerPage] = useState(5);
  const [isDropdownOpen, setIsDropdownOpen] = useState(false);
  const [dropdownDirection, setDropdownDirection] = useState("below");
  const [isExportDropdownOpen, setIsExportDropdownOpen] = useState(false);
  const exportDropdownRef = useRef(null);

  // Advance pagination state
  const [advanceCurrentPage, setAdvanceCurrentPage] = useState(1);
  const [advanceItemsPerPage, setAdvanceItemsPerPage] = useState(5);
  const [advanceSortField, setAdvanceSortField] = useState(null);
  const [advanceSortDirection, setAdvanceSortDirection] = useState("asc");
  const [isAdvanceDropdownOpen, setIsAdvanceDropdownOpen] = useState(false);
  const [advanceDropdownDirection, setAdvanceDropdownDirection] =
    useState("below");
  const advanceDropdownRef = useRef(null);

  // Sort state
  const [sortField, setSortField] = useState(null);
  const [sortDirection, setSortDirection] = useState("asc");

  // Wallet state
  const [, setWallets] = useState([]);
  const [, setWalletLoading] = useState(true);
  const [, setWalletError] = useState(null);
  const [walletModalOpen, setWalletModalOpen] = useState(false);
  const [walletModalType] = useState(null);
  const [selectedWallet] = useState(null);
  const [walletModalAmount, setWalletModalAmount] = useState("");
  const [walletModalDescription, setWalletModalDescription] = useState("");
  const [walletModalAllow, setWalletModalAllow] = useState(false);
  const [walletModalLimit, setWalletModalLimit] = useState("");
  const [walletModalLoading, setWalletModalLoading] = useState(false);

  // Advance state
  const [advances, setAdvances] = useState([]);
  const [advanceLoading, setAdvanceLoading] = useState(true);
  const [, setAdvanceError] = useState(null);
  const [advanceModalOpen, setAdvanceModalOpen] = useState(false);
  const [advanceModalType] = useState(null);
  const [selectedAdvance] = useState(null);
  const [advanceModalAmount, setAdvanceModalAmount] = useState("");
  const [advanceModalNote, setAdvanceModalNote] = useState("");
  const [advanceModalLoading, setAdvanceModalLoading] = useState(false);

  // Define fetchFinanceData BEFORE useEffect hooks to ensure hooks consistency
  // Use empty dependency array to ensure fetchFinanceData is stable across renders
  const fetchFinanceData = useCallback(async () => {
    try {
      console.log("DashboardFinance - Starting fetchFinanceData...");
      setLoading(true);

      // Set timeout untuk mencegah loading terlalu lama
      const timeoutPromise = new Promise((_, reject) =>
        setTimeout(() => reject(new Error("Request timeout")), 3000)
      );

      console.log("DashboardFinance - Fetching stats...");
      // Fetch reimburse statistics dengan timeout
      const statsPromise = fetch(
        apiUrl('/finance/reimburse-stats'),
        {
          credentials: "include",
          headers: {
            "Content-Type": "application/json",
          },
        }
      );

      try {
        const statsResponse = await Promise.race([
          statsPromise,
          timeoutPromise,
        ]);
        console.log(
          "DashboardFinance - Stats response status:",
          statsResponse.status
        );

        if (statsResponse.ok) {
          const statsData = await statsResponse.json();
          console.log("DashboardFinance - Stats data:", statsData);
          setFinanceStats(statsData.data || statsData);
        } else {
          console.warn(
            "DashboardFinance - Failed to fetch finance stats, using mock data"
          );
          const mockStats = {
            totalReimburse: 0,
            pendingReimburse: 0,
            approvedReimburse: 0,
            totalAmount: 0,
          };
          setFinanceStats(mockStats);
        }
      } catch {
        console.warn(
          "DashboardFinance - Finance stats request timeout, using mock data"
        );
        const mockStats = {
          totalReimburse: 0,
          pendingReimburse: 0,
          approvedReimburse: 0,
          totalAmount: 0,
        };
        setFinanceStats(mockStats);
      }

      console.log("DashboardFinance - Fetching reimburses...");
      // Fetch recent reimburses (all statuses) dengan timeout
      const reimbursesPromise = fetch(
        apiUrl('/finance/reimburses?history=false'),
        {
          credentials: "include",
          headers: {
            "Content-Type": "application/json",
          },
        }
      );

      try {
        const reimbursesResponse = await Promise.race([
          reimbursesPromise,
          timeoutPromise,
        ]);
        console.log(
          "DashboardFinance - Reimburses response status:",
          reimbursesResponse.status
        );

        if (reimbursesResponse.ok) {
          const reimbursesData = await reimbursesResponse.json();
          console.log("DashboardFinance - Reimburses data:", reimbursesData);

          // Get all reimburses (all statuses for recent view)
          const allReimburses =
            reimbursesData.reimburses || reimbursesData.data?.reimburses || [];
          // Filter: show pending and rejected in recent view (approved will be in history)
          const filteredReimburses = allReimburses.filter(
            (reimburse) => reimburse.status?.toLowerCase() !== "approved"
          );

          setRecentReimburses(filteredReimburses);
        } else {
          console.warn(
            "DashboardFinance - Failed to fetch reimburses, status:",
            reimbursesResponse.status
          );
          const errorText = await reimbursesResponse.text();
          console.warn("DashboardFinance - Error response:", errorText);
          setRecentReimburses([]);
        }
      } catch {
        console.warn(
          "DashboardFinance - Reimburses request timeout, using empty data"
        );
        setRecentReimburses([]);
      }
    } catch (error) {
      console.error("DashboardFinance - Error fetching finance data:", error);
      // Fallback to empty data on error
      const emptyStats = {
        totalReimburse: 0,
        pendingReimburse: 0,
        approvedReimburse: 0,
        totalAmount: 0,
      };
      setFinanceStats(emptyStats);
      setRecentReimburses([]);
    } finally {
      console.log("DashboardFinance - Setting loading to false");
      setLoading(false);
    }
  }, []); // Empty dependency array - use refs for latest values

  const fetchFinanceWallets = useCallback(async () => {
    try {
      setWalletLoading(true);
      setWalletError(null);
      const response = await fetch(apiUrl("/finance/wallets"), {
        credentials: "include",
      });
      if (!response.ok) {
        throw new Error("Gagal mengambil saldo kas employee");
      }
      const result = await response.json();
      if (result.success) {
        setWallets(result.data || []);
      } else {
        throw new Error(result.message || "Gagal mengambil saldo kas employee");
      }
    } catch (error) {
      console.error("fetchFinanceWallets error:", error);
      setWalletError(error.message);
    } finally {
      setWalletLoading(false);
    }
  }, []);

  const fetchAdvanceRequests = useCallback(async () => {
    try {
      setAdvanceLoading(true);
      setAdvanceError(null);
      console.log("DashboardFinance - Fetching advance requests...");
      const response = await fetch(apiUrl("/finance/advances"), {
        credentials: "include",
      });
      if (!response.ok) {
        throw new Error("Gagal mengambil pengajuan advance");
      }
      const result = await response.json();
      console.log("DashboardFinance - Advance requests response:", result);
      if (result.success) {
        const advancesData = result.data || [];
        console.log(
          "DashboardFinance - Setting advances:",
          advancesData.length,
          "items"
        );
        setAdvances(advancesData);
      } else {
        throw new Error(result.message || "Gagal mengambil pengajuan advance");
      }
    } catch (error) {
      console.error("fetchAdvanceRequests error:", error);
      setAdvanceError(error.message);
    } finally {
      setAdvanceLoading(false);
    }
  }, []);

  // Hook 17: useMemo
  const filteredReimburses = useMemo(() => {
    const dataToFilter = showHistory ? approvedReimburses : recentReimburses;
    let filtered = [...dataToFilter];

    // Sort
    if (sortField && sortField !== "no") {
      filtered.sort((a, b) => {
        let aValue = a[sortField];
        let bValue = b[sortField];

        if (sortField === "amount") {
          aValue = parseFloat(aValue) || 0;
          bValue = parseFloat(bValue) || 0;
        } else if (sortField === "driver_name") {
          aValue = (aValue || "").toLowerCase();
          bValue = (bValue || "").toLowerCase();
        } else if (sortField === "source_type") {
          // Map source_type to sortable values (Personal -> Company Wallet -> Advance)
          const sourceOrder = { personal: 1, company_wallet: 2, advance: 3 };
          aValue = sourceOrder[(aValue || "personal").toLowerCase()] || 0;
          bValue = sourceOrder[(bValue || "personal").toLowerCase()] || 0;
        } else {
          if (typeof aValue === "string") {
            aValue = aValue.toLowerCase();
            bValue = bValue.toLowerCase();
          }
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
    }

    return filtered;
  }, [
    showHistory,
    approvedReimburses,
    recentReimburses,
    sortField,
    sortDirection,
  ]);

  const totalPages = Math.ceil(filteredReimburses.length / itemsPerPage) || 1;

  const paginatedReimburses = useMemo(() => {
    const startIndex = (currentPage - 1) * itemsPerPage;
    return filteredReimburses.slice(startIndex, startIndex + itemsPerPage);
  }, [filteredReimburses, currentPage, itemsPerPage]);

  useEffect(() => {
    if (currentPage > totalPages) {
      setCurrentPage(totalPages);
    }
  }, [totalPages, currentPage]);

  useEffect(() => {
    const handleClickOutside = (event) => {
      if (dropdownRef.current && !dropdownRef.current.contains(event.target)) {
        setIsDropdownOpen(false);
      }
      if (
        advanceDropdownRef.current &&
        !advanceDropdownRef.current.contains(event.target)
      ) {
        setIsAdvanceDropdownOpen(false);
      }
      if (
        exportDropdownRef.current &&
        !exportDropdownRef.current.contains(event.target)
      ) {
        setIsExportDropdownOpen(false);
      }
    };

    if (isDropdownOpen || isAdvanceDropdownOpen || isExportDropdownOpen) {
      document.addEventListener("mousedown", handleClickOutside);
    } else {
      document.removeEventListener("mousedown", handleClickOutside);
    }

    return () => {
      document.removeEventListener("mousedown", handleClickOutside);
    };
  }, [isDropdownOpen, isAdvanceDropdownOpen, isExportDropdownOpen]);

  // Hook 18: useEffect (initial data fetch)
  useEffect(() => {
    // Allow both Finance role and Admin roles to access finance dashboard
    const isFinance = role === "Finance";
    const isAdmin =
      role === "Superadmin" ||
      role === "Human Resource Development" ||
      role === "Administrator";

    console.log("DashboardFinance - Role:", role);
    console.log("DashboardFinance - Is Finance:", isFinance);
    console.log("DashboardFinance - Is Admin:", isAdmin);
    console.log("DashboardFinance - Permissions:", permissions);

    if (isFinance || isAdmin) {
      console.log("DashboardFinance - Fetching data...");
      fetchFinanceData();
      fetchFinanceWallets();
      fetchAdvanceRequests();
    } else {
      console.log("DashboardFinance - No access, setting loading to false");
      setLoading(false);
      setWalletLoading(false);
      setAdvanceLoading(false);
    }
  }, [
    role,
    permissions,
    fetchFinanceData,
    fetchFinanceWallets,
    fetchAdvanceRequests,
    location.pathname,
  ]);

  // WebSocket listener for real-time updates - ALWAYS return cleanup function
  useEffect(() => {
    const isFinance = role === "Finance";
    const isAdmin =
      role === "Superadmin" ||
      role === "Human Resource Development" ||
      role === "Administrator";

    // Always return cleanup function, even if socket is not available
    let cleanup = () => {
      // Empty cleanup if socket not available
    };

    if (socket && (isFinance || isAdmin)) {
      const handleReimburseUpdate = (data) => {
        console.log("Received reimburse update:", data);
        fetchFinanceData();
        fetchFinanceWallets();
        fetchAdvanceRequests();
      };

      const handleNewReimburse = (data) => {
        console.log("Received new reimburse:", data);
        fetchFinanceData();
        fetchFinanceWallets();
        fetchAdvanceRequests();
      };

      const handleNewNotification = (data) => {
        console.log("Received new notification in DashboardFinance:", data);
        const t = data?.type || "";
        if (
          t === "reimburse_submitted" ||
          t === "advance_submitted" ||
          t === "advance_approved" ||
          t === "advance_rejected" ||
          t === "wallet_topup"
        ) {
          fetchFinanceData();
          fetchFinanceWallets();
          fetchAdvanceRequests();
        }
      };

      socket.on("reimburse-updated", handleReimburseUpdate);
      socket.on("new-reimburse", handleNewReimburse);
      socket.on("new-notification", handleNewNotification);

      cleanup = () => {
        socket.off("reimburse-updated", handleReimburseUpdate);
        socket.off("new-reimburse", handleNewReimburse);
        socket.off("new-notification", handleNewNotification);
      };
    }

    // Always return cleanup function to ensure hooks consistency
    return cleanup;
  }, [
    socket,
    role,
    fetchFinanceData,
    fetchFinanceWallets,
    fetchAdvanceRequests,
  ]);

  const fetchApprovedReimburses = useCallback(async () => {
    try {
      console.log("DashboardFinance - Fetching approved reimburses...");

      // Use query parameter to get only approved reimburses
      const response = await fetch(
        apiUrl('/finance/reimburses?history=true'),
        {
          credentials: "include",
        }
      );

      if (response.ok) {
        const data = await response.json();
        console.log("DashboardFinance - Approved reimburses data:", data);
        setApprovedReimburses(data.reimburses || data.data?.reimburses || []);
      } else {
        console.warn("DashboardFinance - Failed to fetch approved reimburses");
        setApprovedReimburses([]);
      }
    } catch (error) {
      console.error(
        "DashboardFinance - Error fetching approved reimburses:",
        error
      );
      setApprovedReimburses([]);
    }
  }, []);

  const handleSort = (field) => {
    if (sortField === field) {
      setSortDirection(sortDirection === "asc" ? "desc" : "asc");
    } else {
      setSortField(field);
      setSortDirection("asc");
    }
    setCurrentPage(1);
  };

  const handleConfirmWalletModal = async () => {
    if (!selectedWallet) return;
    const walletUserId =
      selectedWallet.userId || selectedWallet.user_id || selectedWallet.uuid;
    if (!walletUserId) {
      alert("ID employee tidak ditemukan.");
      return;
    }
    setWalletModalLoading(true);
    try {
      if (walletModalType === "adjust") {
        const normalizedAmount = walletModalAmount.replace(/[^\d-]/g, "");
        if (!normalizedAmount)
          throw new Error("Jumlah penyesuaian harus diisi");
        const numericAmount = Number(normalizedAmount);
        if (Number.isNaN(numericAmount))
          throw new Error("Jumlah penyesuaian tidak valid");
        const response = await fetch(
          apiUrl("/finance/wallet/adjust"),
          {
            method: "POST",
            credentials: "include",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              userId: walletUserId,
              amount: numericAmount,
              description: walletModalDescription,
            }),
          }
        );
        if (!response.ok) {
          const text = await response.text();
          let message = "Gagal menyesuaikan saldo kas";
          try {
            const data = JSON.parse(text);
            message = data.message || data.msg || message;
          } catch {
            message = text || message;
          }
          throw new Error(message);
        }
      } else if (walletModalType === "settings") {
        const normalizedLimit = walletModalLimit.replace(/[^\d]/g, "");
        const numericLimit = normalizedLimit ? Number(normalizedLimit) : 0;
        if (Number.isNaN(numericLimit))
          throw new Error("Limit overdraft tidak valid");
        const response = await fetch(
          apiUrl("/finance/wallet/settings"),
          {
            method: "PUT",
            credentials: "include",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              userId: walletUserId,
              allowOverdraft: walletModalAllow,
              overdraftLimit: walletModalAllow ? numericLimit : 0,
            }),
          }
        );
        if (!response.ok) {
          const text = await response.text();
          let message = "Gagal mengubah pengaturan kas";
          try {
            const data = JSON.parse(text);
            message = data.message || data.msg || message;
          } catch {
            message = text || message;
          }
          throw new Error(message);
        }
      }
      setWalletModalOpen(false);
      fetchFinanceWallets();
    } catch (error) {
      alert(error.message);
    } finally {
      setWalletModalLoading(false);
    }
  };

  // Filtered and sorted advances - Show only pending and rejected (like Reimburse Terbaru)
  const filteredAdvances = useMemo(() => {
    // Filter: only show pending and rejected advances
    let filtered = advances.filter((advance) => {
      const status = (advance.status || "").toLowerCase();
      return status === "pending" || status === "rejected";
    });

    // Sort
    if (advanceSortField && advanceSortField !== "no") {
      filtered.sort((a, b) => {
        let aValue = a[advanceSortField];
        let bValue = b[advanceSortField];

        if (
          advanceSortField === "amount" ||
          advanceSortField === "requested_amount"
        ) {
          aValue = parseFloat(aValue || a.requested_amount || 0);
          bValue = parseFloat(bValue || b.requested_amount || 0);
        } else if (
          advanceSortField === "employee" ||
          advanceSortField === "requester"
        ) {
          aValue = (a.requester?.name || "").toLowerCase();
          bValue = (b.requester?.name || "").toLowerCase();
        } else if (
          advanceSortField === "date" ||
          advanceSortField === "created_at"
        ) {
          aValue = new Date(a.created_at || a.date || 0);
          bValue = new Date(b.created_at || b.date || 0);
        } else {
          if (typeof aValue === "string") {
            aValue = aValue.toLowerCase();
            bValue = bValue.toLowerCase();
          }
        }

        if (advanceSortDirection === "asc") {
          return aValue > bValue ? 1 : -1;
        } else {
          return aValue < bValue ? 1 : -1;
        }
      });
    }

    return filtered;
  }, [advances, advanceSortField, advanceSortDirection]);

  const advanceTotalPages =
    Math.ceil(filteredAdvances.length / advanceItemsPerPage) || 1;

  const paginatedAdvances = useMemo(() => {
    const startIndex = (advanceCurrentPage - 1) * advanceItemsPerPage;
    return filteredAdvances.slice(startIndex, startIndex + advanceItemsPerPage);
  }, [filteredAdvances, advanceCurrentPage, advanceItemsPerPage]);

  const handleAdvanceSort = (field) => {
    if (advanceSortField === field) {
      setAdvanceSortDirection(advanceSortDirection === "asc" ? "desc" : "asc");
    } else {
      setAdvanceSortField(field);
      setAdvanceSortDirection("asc");
    }
  };

  const handleAdvancePageChange = (page) => {
    if (page >= 1 && page <= advanceTotalPages) {
      setAdvanceCurrentPage(page);
    }
  };

  const handleAdvancePrevPage = () => {
    if (advanceCurrentPage > 1) {
      setAdvanceCurrentPage((prev) => prev - 1);
    }
  };

  const handleAdvanceNextPage = () => {
    if (advanceCurrentPage < advanceTotalPages) {
      setAdvanceCurrentPage((prev) => prev + 1);
    }
  };

  const handleAdvanceToggleDropdown = () => {
    if (!isAdvanceDropdownOpen && advanceDropdownRef.current) {
      const rect = advanceDropdownRef.current.getBoundingClientRect();
      const spaceBelow = window.innerHeight - rect.bottom;
      const spaceAbove = rect.top;
      setAdvanceDropdownDirection(
        spaceBelow < 150 && spaceAbove > spaceBelow ? "above" : "below"
      );
    }
    setIsAdvanceDropdownOpen((prev) => !prev);
  };

  const handleAdvanceItemsPerPageChange = (value) => {
    setAdvanceItemsPerPage(value);
    setAdvanceCurrentPage(1);
    setIsAdvanceDropdownOpen(false);
  };

  const handleConfirmAdvanceModal = async () => {
    if (!selectedAdvance) return;
    setAdvanceModalLoading(true);
    try {
      if (advanceModalType === "approve") {
        const normalizedAmount = advanceModalAmount.replace(/[^\d]/g, "");
        const numericAmount = Number(normalizedAmount || 0);
        if (Number.isNaN(numericAmount) || numericAmount <= 0) {
          throw new Error("Jumlah approval tidak valid");
        }
        const response = await fetch(
          apiUrl(`/finance/advance/${selectedAdvance.uuid}/approve`),
          {
            method: "PUT",
            credentials: "include",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              approvedAmount: numericAmount,
              note: advanceModalNote,
            }),
          }
        );
        if (!response.ok) {
          const text = await response.text();
          let message = "Gagal menyetujui advance";
          try {
            const data = JSON.parse(text);
            message = data.message || data.msg || message;
          } catch {
            message = text || message;
          }
          throw new Error(message);
        }
      } else if (advanceModalType === "reject") {
        if (!advanceModalNote.trim()) {
          throw new Error("Alasan penolakan harus diisi");
        }
        const response = await fetch(
          apiUrl(`/finance/advance/${selectedAdvance.uuid}/reject`),
          {
            method: "PUT",
            credentials: "include",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              reason: advanceModalNote,
            }),
          }
        );
        if (!response.ok) {
          const text = await response.text();
          let message = "Gagal menolak advance";
          try {
            const data = JSON.parse(text);
            message = data.message || data.msg || message;
          } catch {
            message = text || message;
          }
          throw new Error(message);
        }
      }
      setAdvanceModalOpen(false);
      fetchAdvanceRequests();
      fetchFinanceWallets();
    } catch (error) {
      alert(error.message);
    } finally {
      setAdvanceModalLoading(false);
    }
  };

  const handleExportExcel = () => {
    const scope = showHistory ? "riwayat" : "terbaru";
    const filename = `finance-reimburse-${scope}-${new Date()
      .toISOString()
      .slice(0, 10)}.xlsx`;
    exportReimburseToExcel({
      data: filteredReimburses,
      filename,
      worksheetName: showHistory ? "Riwayat Finance" : "Reimburse Terbaru",
    });
    setIsExportDropdownOpen(false);
  };

  const handleExportPdf = async () => {
    const scope = showHistory ? "Riwayat" : "Terbaru";
    const filename = `finance-reimburse-${showHistory ? "riwayat" : "terbaru"}-${new Date()
      .toISOString()
      .slice(0, 10)}.pdf`;
    // Format currency helper
    const formatCurrency = (value) => {
      if (value === null || value === undefined || value === '') return '-';
      const number = Number(value);
      if (Number.isNaN(number)) return value;
      const rounded = Math.round(number);
      const formatted = rounded.toString().replace(/\B(?=(\d{3})+(?!\d))/g, '.');
      return `RP. ${formatted}`;
    };

    // Get source type label
    const getSourceTypeLabel = (sourceType) => {
      const type = (sourceType || "personal").toLowerCase();
      if (type === "company_wallet") return "Kas Perusahaan";
      if (type === "advance") return "Dana Advance";
      return "Uang Pribadi";
    };

    const rows = filteredReimburses.map((r, idx) => {
      const driverName = r.driver_name || (r.trip && r.trip.driver?.name) || (r.driver && r.driver.name) || '-';
      const submitterName = r.submitter_name || driverName;
      const submitterRole = r.submitter_role || '-';
      const submitterDisplay = submitterName !== '-' && submitterRole !== '-' 
        ? `${submitterName} (${submitterRole})`
        : submitterName;
      
      const employeeName = r.employee_name ||
        r.borrower_name ||
        r.user_name ||
        (r.user && r.user.name) ||
        '-';
      
      const mobilDisplay = r.trip?.mobil
        ? `${r.trip.mobil.tipe || r.trip.mobil.nama || '-'} - ${r.trip.mobil.no_polisi || '-'}`
        : (r.mobil 
          ? `${r.mobil.tipe || r.mobil.nama || '-'} - ${r.mobil.no_polisi || '-'}`
          : (r.car_plate || r.no_polisi || '-'));
      
      const tujuan = r.trip?.destination || r.destination || r.trip?.purpose || r.purpose || '-';
      const tanggalPerjalanan = r.trip?.borrowed_at_plan || r.borrowed_at_plan || r.trip?.borrowed_at || '';
      const tanggalPengeluaran = r.date || r.created_at || r.updated_at || '';
      const lokasiPengeluaran = r.fuel_station || r.expense_location || '-';
      
      const amount = parseFloat(r.amount || 0);
      const approvedAmount = parseFloat(r.approved_amount || 0);
      const selisih = r.status === 'approved' && approvedAmount > 0 && approvedAmount !== amount
        ? amount - approvedAmount
        : null;
      
      const isPersonalSource = (r.source_type || "personal").toLowerCase() === "personal";
      
      return {
        __no: idx + 1,
        'Pengemudi': driverName,
        'Yang Mengajukan': submitterDisplay,
        'Employee (Peminjam)': employeeName,
        'Mobil': mobilDisplay,
        'Tujuan': tujuan,
        'Tanggal Perjalanan': tanggalPerjalanan ? formatDateTimeIndonesiaFull(tanggalPerjalanan) : '-',
        'Tanggal Pengeluaran': tanggalPengeluaran ? formatDateTimeIndonesiaFull(tanggalPengeluaran) : '-',
        'Lokasi Pengeluaran': lokasiPengeluaran,
        'Deskripsi': r.description || '-',
        'Jumlah Diajukan': formatCurrency(r.amount),
        'Jumlah yang Disetujui': r.status === 'approved' && approvedAmount > 0 ? formatCurrency(approvedAmount) : '-',
        'Selisih': selisih !== null ? formatCurrency(selisih) : '-',
        'Alasan Pemotongan': r.partial_approval_reason || '-',
        'Sumber Dana': getSourceTypeLabel(r.source_type),
        'Nomor Rekening': isPersonalSource ? (r.account_number || '-') : '-',
        'Nama Bank': isPersonalSource ? (r.bank_name || '-') : '-',
        'Nama Pemilik Rekening': isPersonalSource ? (r.account_owner_name || '-') : '-',
        'Status': (r.status || '-').toUpperCase(),
        'Alasan Penolakan': r.rejection_reason || '-',
        'Tanggal Upload Bukti Transfer': r.transfer_proof_uploaded_at ? formatDateTimeIndonesiaFull(r.transfer_proof_uploaded_at) : '-',
      };
    });
    const columns = [
      { label: "No", key: "__no" },
      { label: "Pengemudi", key: "Pengemudi" },
      { label: "Yang Mengajukan", key: "Yang Mengajukan" },
      { label: "Employee (Peminjam)", key: "Employee (Peminjam)" },
      { label: "Mobil", key: "Mobil" },
      { label: "Tujuan", key: "Tujuan" },
      { label: "Tanggal Perjalanan", key: "Tanggal Perjalanan" },
      { label: "Tanggal Pengeluaran", key: "Tanggal Pengeluaran" },
      { label: "Lokasi Pengeluaran", key: "Lokasi Pengeluaran" },
      { label: "Deskripsi", key: "Deskripsi" },
      { label: "Jumlah Diajukan", key: "Jumlah Diajukan" },
      { label: "Jumlah yang Disetujui", key: "Jumlah yang Disetujui" },
      { label: "Selisih", key: "Selisih" },
      { label: "Alasan Pemotongan", key: "Alasan Pemotongan" },
      { label: "Sumber Dana", key: "Sumber Dana" },
      { label: "Nomor Rekening", key: "Nomor Rekening" },
      { label: "Nama Bank", key: "Nama Bank" },
      { label: "Nama Pemilik Rekening", key: "Nama Pemilik Rekening" },
      { label: "Status", key: "Status" },
      { label: "Alasan Penolakan", key: "Alasan Penolakan" },
      { label: "Tanggal Upload Bukti Transfer", key: "Tanggal Upload Bukti Transfer" },
    ];
    await exportToPdf({
      title: `Reimburse ${scope}`,
      columns,
      data: rows,
      filename,
    });
    setIsExportDropdownOpen(false);
  };

  const handleViewDetail = (reimburseUuid) => {
    // Navigate to detail reimburse page instead of opening modal
    navigate(`/reimburse/detail/${reimburseUuid}`, {
      state: {
        from: location.pathname,
        financeView: showHistory ? "history" : "recent",
      },
    });
  };

  const handleViewHistory = () => {
    setShowHistory(true);
    setCurrentPage(1);
    setItemsPerPage(5);
    fetchApprovedReimburses();
  };

  const handleBackToRecent = () => {
    setShowHistory(false);
    setCurrentPage(1);
    setItemsPerPage(5);
    setApprovedReimburses([]);
  };

  const handleToggleDropdown = () => {
    if (!isDropdownOpen && dropdownRef.current) {
      const rect = dropdownRef.current.getBoundingClientRect();
      const spaceBelow = window.innerHeight - rect.bottom;
      const estimatedDropdownHeight = 160;
      setDropdownDirection(
        spaceBelow < estimatedDropdownHeight ? "above" : "below"
      );
    }
    setIsDropdownOpen((prev) => !prev);
  };

  const handleItemsPerPageChange = (value) => {
    setItemsPerPage(Number(value));
    setCurrentPage(1);
    setIsDropdownOpen(false);
  };

  const handlePageChange = (page) => {
    if (page >= 1 && page <= totalPages) {
      setCurrentPage(page);
    }
  };

  const handlePrevPage = () => {
    if (currentPage > 1) {
      setCurrentPage((prev) => prev - 1);
    }
  };

  const handleNextPage = () => {
    if (currentPage < totalPages) {
      setCurrentPage((prev) => prev + 1);
    }
  };

  useEffect(() => {
    if (location.state?.financeView === "history") {
      if (!showHistory) {
        setShowHistory(true);
        setCurrentPage(1);
        setItemsPerPage(5);
        fetchApprovedReimburses();
      }
      navigate(location.pathname, { replace: true, state: {} });
    } else if (location.state?.financeView === "recent") {
      if (showHistory) {
        setShowHistory(false);
        setCurrentPage(1);
        setItemsPerPage(5);
        setApprovedReimburses([]);
      }
      navigate(location.pathname, { replace: true, state: {} });
    }
  }, [
    location.state,
    navigate,
    location.pathname,
    showHistory,
    fetchApprovedReimburses,
  ]);

  const handleApproveReimburse = (reimburseId) => {
    setConfirmAction({ type: "approve", id: reimburseId });
    setShowConfirmModal(true);
  };

  const executeApproveReimburse = async (reimburseId) => {
    const sourceType = String(
      selectedReimburse?.source_type || ""
    ).toLowerCase();
    const isPersonalSource = sourceType === "personal";
    // Validate transfer proof only for personal source
    if (
      isPersonalSource &&
      (!transferProofFiles || transferProofFiles.length === 0)
    ) {
      alert(
        "Bukti transfer wajib diupload saat approve reimburse (uang pribadi)"
      );
      return;
    }

    // Get original amount from selectedReimburse
    const originalAmount = parseFloat(selectedReimburse?.amount || 0);
    const approvedAmountValue = approvedAmount
      ? parseFloat(approvedAmount.replace(/\./g, ""))
      : originalAmount;
    const isPartialApproval = approvedAmountValue !== originalAmount;

    // Validate approved amount
    if (isNaN(approvedAmountValue) || approvedAmountValue < 0) {
      alert("Jumlah yang disetujui tidak valid");
      return;
    }

    // If partial approval, validate reason is provided
    if (
      isPartialApproval &&
      (!partialApprovalReason || partialApprovalReason.trim() === "")
    ) {
      alert(
        "Alasan wajib diisi jika jumlah yang disetujui berbeda dari yang diajukan"
      );
      return;
    }

    setActionLoading(true);
    try {
      const formData = new FormData();

      // Append transfer proof files only for personal source
      if (isPersonalSource) {
        transferProofFiles.forEach((file) => {
          formData.append("transferProof", file);
        });
      } else {
        const base64 =
          "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+7qmkAAAAASUVORK5CYII=";
        const bin = atob(base64);
        const len = bin.length;
        const bytes = new Uint8Array(len);
        for (let i = 0; i < len; i++) bytes[i] = bin.charCodeAt(i);
        const blob = new Blob([bytes], { type: "image/png" });
        const file = new File([blob], "no-transfer-proof.png", {
          type: "image/png",
        });
        formData.append("transferProof", file);
      }

      // Append approved amount and partial approval reason
      // Normalize approved amount using computed value to avoid empty payload
      const originalAmount = parseFloat(selectedReimburse?.amount || 0);
      const approvedAmountValue = approvedAmount
        ? parseFloat(approvedAmount.replace(/\./g, ""))
        : originalAmount;
      const normalizedApprovedAmount = String(approvedAmountValue);
      formData.append("approved_amount", normalizedApprovedAmount);
      console.log(
        "📤 DashboardFinance - Sending approved_amount:",
        normalizedApprovedAmount,
        "(original:",
        approvedAmount,
        ")"
      );

      if (isPartialApproval && partialApprovalReason.trim()) {
        formData.append(
          "partial_approval_reason",
          partialApprovalReason.trim()
        );
        console.log(
          "📤 DashboardFinance - Sending partial_approval_reason:",
          partialApprovalReason.trim()
        );
      } else {
        console.log(
          "📤 DashboardFinance - No partial approval reason (full approval)"
        );
      }

      // Append sourceType for backend context (compat with submission payload)
      if (selectedReimburse?.source_type) {
        formData.append("sourceType", String(selectedReimburse.source_type));
        formData.append("source_type", String(selectedReimburse.source_type));
      }
      // Explicitly inform backend when transfer proof is not applicable
      if (!isPersonalSource) {
        formData.append("no_transfer_proof", "true");
        formData.append("skipTransferProof", "true");
        formData.append("isNonPersonal", "true");
        formData.append("transferProofOptional", "true");
      }

      const response = await fetch(
        apiUrl(`/finance/reimburse/${reimburseId}/approve`),
        {
          method: "PUT",
          credentials: "include",
          body: formData,
        }
      );

      if (response.ok) {
        const result = await response.json();
        console.log("Reimburse approved successfully:", result);

        // Reset transfer proof files and form fields
        setTransferProofFiles([]);
        setApprovedAmount("");
        setPartialApprovalReason("");

        // Close modal and refresh data
        setShowDetailModal(false);
        setSelectedReimburse(null);
        fetchFinanceData();
        fetchFinanceWallets();
        fetchAdvanceRequests();

        // Dismiss submit notification (if any) related to this reimburse so it disappears after action
        try {
          await fetch(
            apiUrl(`/notifications/dismiss-by-reimburse/${reimburseId}`),
            {
              method: "PATCH",
              credentials: "include",
            }
          );
          if (window.refreshNotifications) {
            window.refreshNotifications();
          }
        } catch (e) {
          console.warn(
            "Failed to dismiss submit notification after approve:",
            e
          );
        }
      } else {
        const error = await response.json();
        console.error("Failed to approve reimburse:", error);
        alert(
          "Gagal menyetujui reimburse: " +
            (error.message || "Terjadi kesalahan")
        );
      }
    } catch (error) {
      console.error("Error approving reimburse:", error);
      alert("Terjadi kesalahan saat menyetujui reimburse");
    } finally {
      setActionLoading(false);
    }
  };

  const handleRejectReimburse = (reimburseId) => {
    setConfirmAction({ type: "reject", id: reimburseId });
    setShowConfirmModal(true);
  };

  const executeRejectReimburse = async (reimburseId, reason) => {
    setActionLoading(true);
    try {
      const response = await fetch(
        apiUrl(`/finance/reimburse/${reimburseId}/reject`),
        {
          method: "PUT",
          headers: {
            "Content-Type": "application/json",
          },
          credentials: "include",
          body: JSON.stringify({ rejectionReason: reason }),
        }
      );

      if (response.ok) {
        const result = await response.json();
        console.log("Reimburse rejected successfully:", result);

        // Close modal and refresh data
        setShowDetailModal(false);
        setSelectedReimburse(null);
        fetchFinanceData();
        fetchFinanceWallets();
        fetchAdvanceRequests();

        // Dismiss submit notification (if any) related to this reimburse
        try {
          await fetch(
            apiUrl(`/notifications/dismiss-by-reimburse/${reimburseId}`),
            {
              method: "PATCH",
              credentials: "include",
            }
          );
          if (window.refreshNotifications) {
            window.refreshNotifications();
          }
        } catch (e) {
          console.warn(
            "Failed to dismiss submit notification after reject:",
            e
          );
        }
      } else {
        const error = await response.json();
        console.error("Failed to reject reimburse:", error);
        alert(
          "Gagal menolak reimburse: " + (error.message || "Terjadi kesalahan")
        );
      }
    } catch (error) {
      console.error("Error rejecting reimburse:", error);
      alert("Terjadi kesalahan saat menolak reimburse");
    } finally {
      setActionLoading(false);
    }
  };

  const getStatusStyle = (status) => {
    switch (status?.toLowerCase()) {
      case "pending":
        return "bg-[#FFF3E6] border border-[#FFD6AD] text-[#FF8000]";
      case "approved":
        return "bg-[#E3F2FD] border border-[#90CAF9] text-[#1976D2]";
      case "rejected":
        return "bg-[#FFE5E6] border border-[#FD8A8A] text-[#FF5656]";
      default:
        return "bg-gray-100 text-gray-800";
    }
  };

  const getStatusText = (status) => {
    switch (status?.toLowerCase()) {
      case "pending":
        return "Pending";
      case "approved":
        return "Approved";
      case "rejected":
        return "Rejected";
      default:
        return status || "-";
    }
  };

  const handleTransferProofUpload = async (e) => {
    const files = Array.from(e.target.files);
    if (files.length === 0) return;

    setIsCompressing(true);

    try {
      // Validasi semua file terlebih dahulu
      for (const file of files) {
        const validation = validateImage(file);
        if (!validation.valid) {
          alert(validation.error);
          setIsCompressing(false);
          e.target.value = ''; // Reset input
          return;
        }
      }

      // Kompresi semua foto secara paralel
      const compressedFiles = await Promise.all(
        files.map(async (file) => await compressImage(file))
      );

      setTransferProofFiles(compressedFiles);
    } catch (error) {
      console.error('Error compressing transfer proof:', error);
      alert('Gagal mengompresi foto. Silakan coba lagi.');
      e.target.value = ''; // Reset input
    } finally {
      setIsCompressing(false);
    }
  };

  const removeTransferProofFile = (index) => {
    setTransferProofFiles((prev) => prev.filter((_, i) => i !== index));
  };

  const handleConfirmAction = async () => {
    if (!confirmAction) return;

    if (confirmAction.type === "approve") {
      await executeApproveReimburse(confirmAction.id);
    } else if (confirmAction.type === "reject") {
      if (!rejectReason.trim()) {
        alert("Mohon isi alasan penolakan");
        return;
      }
      await executeRejectReimburse(confirmAction.id, rejectReason);
    }

    setShowConfirmModal(false);
    setConfirmAction(null);
    setRejectReason("");
    setTransferProofFiles([]);
  };

  const getConfirmModalProps = () => {
    if (!confirmAction) return {};

    if (confirmAction.type === "approve") {
      const sourceType = String(
        selectedReimburse?.source_type || ""
      ).toLowerCase();
      const isPersonalSource = sourceType === "personal";
      return {
        title: "Konfirmasi Persetujuan",
        message: isPersonalSource
          ? "Apakah Anda yakin ingin menyetujui reimburse ini? Pastikan bukti transfer sudah diupload."
          : "Apakah Anda yakin ingin menyetujui reimburse ini?",
        type: "success",
        action: "confirm",
        confirmText: "Setujui",
      };
    } else if (confirmAction.type === "reject") {
      return {
        title: "Konfirmasi Penolakan",
        message: "Apakah Anda yakin ingin menolak reimburse ini?",
        type: "danger",
        action: "delete",
        confirmText: "Tolak",
      };
    }
    return {};
  };

  // Always render - use conditional rendering in JSX instead of early return
  // This ensures hooks are always called with the same number every render
  return (
    <Layout>
      {loading ? (
        <div className="bg-white rounded-[8px] min-h-screen flex items-center justify-center">
          <div className="text-center">
            <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-blue-600 mx-auto mb-4"></div>
            <p className="text-gray-600">Memuat dashboard finance...</p>
          </div>
        </div>
      ) : (
        <div className="bg-white rounded-[8px] min-h-screen">
          {/* Header */}
          <div className="mb-6">
            <div className="flex">
              <div className="ml-4 mt-5 w-[6px] h-[28px] bg-[#1F5AAD]"></div>
              <h1 className="mt-5 font-bold text-xl text-[#333333] ml-1">
                Dashboard
              </h1>
            </div>
            <h1 className="text-[#9C9C9C] ml-4 mt-1">Dashboard Finance</h1>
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
                  <h2 className="text-xl font-semibold mb-2">Kelola Finance</h2>
                  <span className="text-blue-100 text-xs sm:text-sm whitespace-nowrap leading-tight">
                    Terakhir update: {new Date().toLocaleTimeString()}
                  </span>
                </div>
              </div>
              <FaMoneyBillWave className="text-4xl text-blue-200" />
            </div>
          </div>

          {/* Statistics Cards */}
          <div className="flex flex-wrap p-4 gap-4 text-white text-sm justify-center">
            <div className="flex-1 min-w-[250px] max-w-xs h-[68px] bg-[#0686D4] rounded-[8px] flex">
              <div className="ml-2 flex p-2 w-full">
                <div className="flex-1">
                  <p>Total Reimburse</p>
                  <h1 className="font-bold text-2xl">
                    {financeStats.totalReimburse}
                  </h1>
                </div>
                <div className="w-10 h-10 bg-white rounded-[20px] mt-2 flex items-center justify-center">
                  <FaReceipt className="w-5 h-5 text-[#0686D4]" />
                </div>
              </div>
            </div>

            <div className="flex-1 min-w-[250px] max-w-xs h-[68px] bg-[#FF8000] rounded-[8px] flex">
              <div className="ml-2 flex p-2 w-full">
                <div className="flex-1">
                  <p>Pending Review</p>
                  <h1 className="font-bold text-2xl">
                    {financeStats.pendingReimburse}
                  </h1>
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
                    {financeStats.approvedReimburse}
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
                  <p>Total Amount</p>
                  <h1 className="font-bold text-2xl">
                    Rp {financeStats.totalAmount?.toLocaleString() || "0"}
                  </h1>
                </div>
                <div className="w-10 h-10 bg-white rounded-[20px] mt-2 flex items-center justify-center">
                  <FaMoneyBillWave className="w-5 h-5 text-[#8C62FF]" />
                </div>
              </div>
            </div>
          </div>

          {/* Recent Reimburses */}
          <div className="bg-white border border-gray-200 rounded-lg p-6 shadow-sm ml-4 mr-4">
            <div className="mb-4 flex flex-col sm:flex-row sm:items-center space-y-4 sm:space-y-0">
              <div className="flex flex-col sm:flex-row sm:items-center space-y-4 sm:space-y-0 sm:space-x-4">
                <h3 className="text-lg font-semibold text-gray-800">
                  {showHistory ? "Riwayat Reimburse" : "Reimburse Terbaru"}
                </h3>
              </div>
              <div className="sm:ml-auto flex flex-col sm:flex-row sm:items-center gap-2">
                {showHistory && (
                  <div className="relative" ref={exportDropdownRef}>
                    <button
                      onClick={() =>
                        setIsExportDropdownOpen(!isExportDropdownOpen)
                      }
                      className="flex items-center space-x-1 bg-[#E6F4EA] text-[#1B5E20] px-3 py-2 rounded text-xs sm:text-sm font-semibold hover:bg-[#C8E6C9] transition-colors cursor-pointer"
                    >
                      <FaFileExcel className="text-sm" />
                      <span>Export</span>
                      <FaChevronDown className="text-xs" />
                    </button>
                    {isExportDropdownOpen && (
                      <div className="absolute right-0 mt-1 bg-white border border-gray-200 rounded shadow-md z-10 w-36">
                        <button
                          onClick={handleExportExcel}
                          className="w-full flex items-center px-3 py-2 text-sm hover:bg-gray-100"
                        >
                          <FaFileExcel className="mr-2 text-green-700" />
                          Excel
                        </button>
                        <button
                          onClick={handleExportPdf}
                          className="w-full flex items-center px-3 py-2 text-sm hover:bg-gray-100"
                        >
                          <FaFilePdf className="mr-2 text-red-600" />
                          PDF
                        </button>
                      </div>
                    )}
                  </div>
                )}
                <div className="flex gap-1">
                  {showHistory ? (
                    <button
                      onClick={handleBackToRecent}
                      className="flex items-center space-x-1 bg-gray-100 text-gray-700 px-2 py-2 rounded text-xs hover:bg-gray-200 transition-colors cursor-pointer"
                    >
                      <FaHistory className="text-xs" />
                      <span>Kembali</span>
                    </button>
                  ) : (
                    <button
                      onClick={handleViewHistory}
                      className="flex items-center space-x-1 bg-gray-100 text-gray-700 px-2 py-2 rounded text-xs hover:bg-gray-200 transition-colors cursor-pointer"
                    >
                      <FaHistory className="text-xs" />
                      <span>Riwayat</span>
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
                          onClick={() => handleSort("driver_name")}
                          className="flex items-center hover:text-gray-700 cursor-pointer"
                        >
                          MENGAJUKAN
                          <FaSort
                            className="ml-1"
                            style={{ color: "#93B8EC" }}
                          />
                        </button>
                      </th>
                      <th className="py-2 sm:py-3 px-2 sm:px-4 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                        <button
                          onClick={() => handleSort("description")}
                          className="flex items-center hover:text-gray-700 cursor-pointer"
                        >
                          TRIP INFO
                          <FaSort
                            className="ml-1"
                            style={{ color: "#93B8EC" }}
                          />
                        </button>
                      </th>
                      <th className="py-2 sm:py-3 px-2 sm:px-4 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                        <button
                          onClick={() => handleSort("amount")}
                          className="flex items-center hover:text-gray-700 cursor-pointer"
                        >
                          AMOUNT
                          <FaSort
                            className="ml-1"
                            style={{ color: "#93B8EC" }}
                          />
                        </button>
                      </th>
                      <th className="py-2 sm:py-3 px-2 sm:px-4 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                        <button
                          onClick={() => handleSort("date")}
                          className="flex items-center hover:text-gray-700 cursor-pointer"
                        >
                          DATE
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
                        <button
                          onClick={() => handleSort("source_type")}
                          className="flex items-center hover:text-gray-700 cursor-pointer"
                        >
                          SUMBER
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
                    {paginatedReimburses.length === 0 ? (
                      <tr>
                        <td
                          colSpan="8"
                          className="py-8 text-center text-gray-500"
                        >
                          Tidak Ada Data
                        </td>
                      </tr>
                    ) : (
                      paginatedReimburses.map((item, index) => (
                        <tr
                          key={item.id || `reimburse-${index}`}
                          className="hover:bg-gray-50"
                        >
                          <td className="py-2 sm:py-3 px-2 sm:px-4 whitespace-nowrap text-xs sm:text-sm text-gray-900">
                            {(currentPage - 1) * itemsPerPage + index + 1}
                          </td>
                          <td className="py-2 sm:py-3 px-2 sm:px-4 whitespace-nowrap text-xs sm:text-sm text-gray-900">
                            {item.submitter_name && item.submitter_role ? (
                              <div className="flex flex-col">
                                <span className="font-semibold">
                                  {item.submitter_name}
                                </span>
                                <span className="text-gray-500 text-xs">
                                  ({item.submitter_role})
                                </span>
                              </div>
                            ) : (
                            <div className="flex flex-col">
                              <span className="font-medium">
                                {item.driver_name || "Unknown Driver"}
                              </span>
                              {item.employee_name && (
                                <span className="text-xs text-gray-500">
                                  Employee: {item.employee_name}
                                </span>
                              )}
                            </div>
                            )}
                          </td>
                          <td className="py-2 sm:py-3 px-2 sm:px-4 whitespace-nowrap text-xs sm:text-sm text-gray-900">
                            <div>
                              <div className="font-medium">
                                {item.description || "-"}
                              </div>
                              <div className="text-gray-500 text-xs">
                                <FaCar className="w-3 h-3 inline mr-1" />
                                Trip ID: {item.trip_id?.substring(0, 8) || "-"}
                              </div>
                            </div>
                          </td>
                          <td className="py-2 sm:py-3 px-2 sm:px-4 whitespace-nowrap text-xs sm:text-sm text-gray-900">
                            <div className="flex flex-col">
                              {item.approved_amount &&
                              parseFloat(item.approved_amount) !==
                                parseFloat(item.amount || 0) ? (
                                <>
                                  <span className="font-semibold text-green-600">
                                    Rp{" "}
                                    {parseFloat(
                                      item.approved_amount || 0
                                    ).toLocaleString("id-ID", {
                                      minimumFractionDigits: 0,
                                      maximumFractionDigits: 0,
                                    })}
                                  </span>
                                  <span className="text-xs text-gray-500 line-through">
                                    (Diajukan: Rp{" "}
                                    {parseFloat(
                                      item.amount || 0
                                    ).toLocaleString("id-ID", {
                                      minimumFractionDigits: 0,
                                      maximumFractionDigits: 0,
                                    })}
                                    )
                                  </span>
                                  {item.partial_approval_reason && (
                                    <span className="text-xs text-orange-600 mt-1">
                                      Alasan: {item.partial_approval_reason}
                                    </span>
                                  )}
                                </>
                              ) : (
                                <span className="font-semibold text-green-600">
                                  Rp{" "}
                                  {parseFloat(
                                    item.approved_amount || item.amount || 0
                                  ).toLocaleString("id-ID", {
                                    minimumFractionDigits: 0,
                                    maximumFractionDigits: 0,
                                  })}
                                </span>
                              )}
                            </div>
                          </td>
                          <td className="py-2 sm:py-3 px-2 sm:px-4 whitespace-nowrap text-xs sm:text-sm text-gray-900">
                            {formatDateIndonesia(item.date)}
                          </td>
                          <td className="py-2 sm:py-3 px-2 sm:px-4 whitespace-nowrap text-xs sm:text-sm text-gray-900">
                            <span
                              className={`px-2 py-1 rounded-full text-xs font-semibold ${getStatusStyle(
                                item.status
                              )}`}
                            >
                              {getStatusText(item.status)}
                            </span>
                          </td>
                          <td className="py-2 sm:py-3 px-2 sm:px-4 whitespace-nowrap text-xs">
                            {(() => {
                              const type = (
                                item.source_type || "personal"
                              ).toLowerCase();
                              if (type === "company_wallet") {
                                return (
                                  <span className="px-2 py-1 rounded-full font-medium bg-blue-50/60 border border-blue-200 text-blue-600">
                                    Kas Perusahaan
                                  </span>
                                );
                              }
                              if (type === "advance") {
                                return (
                                  <span className="px-2 py-1 rounded-full font-medium bg-amber-50/60 border border-amber-200 text-amber-600">
                                    Dana Advance
                                  </span>
                                );
                              }
                              return (
                                <span className="px-2 py-1 rounded-full font-medium bg-yellow-50/60 border border-yellow-200 text-yellow-600">
                                  Uang Pribadi
                                </span>
                              );
                            })()}
                          </td>
                          <td className="py-2 sm:py-3 px-2 sm:px-4 whitespace-nowrap text-sm font-medium">
                            <div className="flex space-x-2 items-center">
                              <button
                                onClick={() => handleViewDetail(item.uuid)}
                                className="text-blue-600 hover:text-blue-900 p-1 cursor-pointer"
                                title="Detail"
                              >
                                <FaEye />
                              </button>
                            </div>
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            </div>

            {filteredReimburses.length > 0 && (
              <div className="flex items-center justify-between gap-3 mt-4 px-4 py-3 bg-white border-t border-gray-200">
                <div className="flex items-center space-x-2 flex-nowrap text-sm text-gray-700">
                  <span>Menampilkan</span>
                  <div className="relative inline-block" ref={dropdownRef}>
                    <button
                      type="button"
                      onClick={handleToggleDropdown}
                      className="cursor-pointer px-2 py-1 border border-[#E5E7E9] rounded-md text-sm focus:outline-none focus:ring-2 focus:ring-[#2671D9] bg-white flex items-center justify-between min-w-[10px]"
                    >
                      {itemsPerPage}
                      <svg
                        className={`w-3 h-4 ml-1 transition-transform duration-200 ${
                          isDropdownOpen ? "rotate-180" : ""
                        }`}
                        fill="none"
                        stroke="currentColor"
                        viewBox="0 0 24 24"
                      >
                        <path
                          strokeLinecap="round"
                          strokeLinejoin="round"
                          strokeWidth={2}
                          d="M19 9l-7 7-7-7"
                        />
                      </svg>
                    </button>
                    {isDropdownOpen && (
                      <div
                        className={`absolute left-0 bg-white border border-[#E5E7E9] rounded-b-lg shadow-lg z-10 min-w-[45px] ${
                          dropdownDirection === "below"
                            ? "top-full mt-1"
                            : "bottom-full mb-1"
                        }`}
                      >
                        {[5, 7, 10].map((option) => (
                          <button
                            key={option}
                            type="button"
                            onClick={() => handleItemsPerPageChange(option)}
                            className={`w-full px-3 py-2 text-sm text-gray-700 hover:bg-[#2671D9] hover:text-white border-b border-[#E5E7E9] last:border-b-0 ${
                              option === itemsPerPage
                                ? "bg-[#2671D9] text-white"
                                : ""
                            }`}
                          >
                            {option}
                          </button>
                        ))}
                      </div>
                    )}
                  </div>
                  <span>
                    dari{" "}
                    <span className="font-bold">
                      {filteredReimburses.length}
                    </span>{" "}
                    Data
                  </span>
                </div>
                <div className="max-w-full overflow-x-auto flex-shrink-0">
                  <nav className="relative z-0 inline-flex rounded-md space-x-1 text-[14px]">
                    <button
                      onClick={handlePrevPage}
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
                          onClick={() => handlePageChange(i + 1)}
                          className={`relative inline-flex items-center px-2 py-1 text-sm font-medium cursor-pointer ${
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
                                onClick={() => handlePageChange(i + 1)}
                                className={`relative inline-flex items-center px-2 py-1 text-sm font-medium cursor-pointer ${
                                  currentPage === i + 1
                                    ? "z-10 bg-[#2671D9] text-white"
                                    : "text-gray-500 hover:bg-gray-50"
                                }`}
                              >
                                {i + 1}
                              </button>
                            ))}
                            <span className="relative inline-flex items-center px-3 py-2 text-sm font-medium text-gray-500">
                              ...
                            </span>
                            <button
                              onClick={() => handlePageChange(totalPages)}
                              className="relative inline-flex items-center px-3 py-2 text-sm font-medium text-gray-500 hover:bg-gray-50 rounded-r-md cursor-pointer"
                            >
                              {totalPages}
                            </button>
                          </>
                        ) : currentPage >= totalPages - 2 ? (
                          <>
                            <button
                              onClick={() => handlePageChange(1)}
                              className="relative inline-flex items-center px-3 py-2 text-sm font-medium text-gray-500 hover:bg-gray-50 rounded-l-md cursor-pointer"
                            >
                              1
                            </button>
                            <span className="relative inline-flex items-center px-3 py-2 text-sm font-medium text-gray-500">
                              ...
                            </span>
                            {Array.from({ length: 5 }, (_, i) => {
                              const page = totalPages - 4 + i;
                              return (
                                <button
                                  key={page}
                                  onClick={() => handlePageChange(page)}
                                  className={`relative inline-flex items-center px-2 py-1 text-sm font-medium cursor-pointer ${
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
                              onClick={() => handlePageChange(1)}
                              className="relative inline-flex items-center px-3 py-2 text-sm font-medium text-gray-500 hover:bg-gray-50 rounded-l-md cursor-pointer"
                            >
                              1
                            </button>
                            <span className="relative inline-flex items-center px-3 py-2 text-sm font-medium text-gray-500">
                              ...
                            </span>
                            {Array.from({ length: 3 }, (_, i) => {
                              const page = currentPage - 1 + i;
                              return (
                                <button
                                  key={page}
                                  onClick={() => handlePageChange(page)}
                                  className={`relative inline-flex items-center px-2 py-1 text-sm font-medium cursor-pointer ${
                                    currentPage === page
                                      ? "z-10 bg-[#2671D9] text-white"
                                      : "text-gray-500 hover:bg-gray-50"
                                  }`}
                                >
                                  {page}
                                </button>
                              );
                            })}
                            <span className="relative inline-flex items-center px-3 py-2 text-sm font-medium text-gray-500">
                              ...
                            </span>
                            <button
                              onClick={() => handlePageChange(totalPages)}
                              className="relative inline-flex items-center px-3 py-2 text-sm font-medium text-gray-500 hover:bg-gray-50 rounded-r-md cursor-pointer"
                            >
                              {totalPages}
                            </button>
                          </>
                        )}
                      </>
                    )}
                    <button
                      onClick={handleNextPage}
                      disabled={currentPage === totalPages}
                      className="relative inline-flex items-center px-3 py-2 rounded-r-md text-sm font-medium text-gray-500 hover:bg-gray-50 disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer"
                    >
                      <span className="sr-only">Next</span>
                      <FaChevronRight className="h-4 w-4" />
                    </button>
                  </nav>
                </div>
              </div>
            )}
          </div>

          {/* Advance Requests Section - Always show like Reimburse Terbaru */}
          <div className="bg-white border border-gray-200 rounded-lg p-6 shadow-sm ml-4 mr-4 mt-6">
            <div className="mb-4 flex flex-col sm:flex-row sm:items-center space-y-4 sm:space-y-0">
              <div className="flex flex-col sm:flex-row sm:items-center space-y-4 sm:space-y-0 sm:space-x-4">
                <h3 className="text-lg font-semibold text-gray-800">
                  Advance Terbaru
                </h3>
              </div>
            </div>

            <div className="w-full max-w-[1200px]">
              {advanceLoading ? (
                <div className="text-center py-8">
                  <div className="inline-block animate-spin rounded-full h-8 w-8 border-b-2 border-[#2671D9]"></div>
                  <p className="mt-2 text-gray-600">Memuat data advance...</p>
                </div>
              ) : (
                <div className="overflow-x-auto rounded-lg">
                  <table className="w-full bg-white border border-gray-200">
                    <thead>
                      <tr className="bg-gray-100">
                        <th className="py-2 sm:py-3 px-2 sm:px-4 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                          <button
                            onClick={() => handleAdvanceSort("no")}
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
                            onClick={() => handleAdvanceSort("requester")}
                            className="flex items-center hover:text-gray-700 cursor-pointer"
                          >
                            EMPLOYEE
                            <FaSort
                              className="ml-1"
                              style={{ color: "#93B8EC" }}
                            />
                          </button>
                        </th>
                        <th className="py-2 sm:py-3 px-2 sm:px-4 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                          <button
                            onClick={() => handleAdvanceSort("title")}
                            className="flex items-center hover:text-gray-700 cursor-pointer"
                          >
                            JUDUL
                            <FaSort
                              className="ml-1"
                              style={{ color: "#93B8EC" }}
                            />
                          </button>
                        </th>
                        <th className="py-2 sm:py-3 px-2 sm:px-4 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                          <button
                            onClick={() =>
                              handleAdvanceSort("requested_amount")
                            }
                            className="flex items-center hover:text-gray-700 cursor-pointer"
                          >
                            JUMLAH
                            <FaSort
                              className="ml-1"
                              style={{ color: "#93B8EC" }}
                            />
                          </button>
                        </th>
                        <th className="py-2 sm:py-3 px-2 sm:px-4 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                          <button
                            onClick={() => handleAdvanceSort("created_at")}
                            className="flex items-center hover:text-gray-700 cursor-pointer"
                          >
                            TANGGAL
                            <FaSort
                              className="ml-1"
                              style={{ color: "#93B8EC" }}
                            />
                          </button>
                        </th>
                        <th className="py-2 sm:py-3 px-2 sm:px-4 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                          <button
                            onClick={() => handleAdvanceSort("status")}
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
                      {paginatedAdvances.length === 0 ? (
                        <tr>
                          <td
                            colSpan="7"
                            className="py-8 text-center text-gray-500"
                          >
                            Tidak Ada Data
                          </td>
                        </tr>
                      ) : (
                        paginatedAdvances.map((advance, index) => (
                          <tr
                            key={advance.uuid || index}
                            className="hover:bg-gray-50"
                          >
                            <td className="py-2 sm:py-3 px-2 sm:px-4 whitespace-nowrap text-xs sm:text-sm text-gray-900">
                              {(advanceCurrentPage - 1) * advanceItemsPerPage +
                                index +
                                1}
                            </td>
                            <td className="py-2 sm:py-3 px-2 sm:px-4 whitespace-nowrap text-xs sm:text-sm text-gray-900">
                              <div className="flex flex-col">
                                <span className="font-medium">
                                  {advance.requester?.name || "-"}
                                </span>
                                {advance.requester?.nip && (
                                  <span className="text-xs text-gray-500">
                                    ({advance.requester.nip})
                                  </span>
                                )}
                              </div>
                            </td>
                            <td className="py-2 sm:py-3 px-2 sm:px-4 whitespace-nowrap text-xs sm:text-sm text-gray-900">
                              <div className="font-medium">
                                {advance.title || "-"}
                              </div>
                              {advance.description && (
                                <div className="text-gray-500 text-xs mt-1 truncate max-w-xs">
                                  {advance.description}
                                </div>
                              )}
                            </td>
                            <td className="py-2 sm:py-3 px-2 sm:px-4 whitespace-nowrap text-xs sm:text-sm text-gray-900">
                              <span className="font-semibold text-green-600">
                                Rp{" "}
                                {Number(
                                  advance.requested_amount || 0
                                ).toLocaleString("id-ID")}
                              </span>
                            </td>
                            <td className="py-2 sm:py-3 px-2 sm:px-4 whitespace-nowrap text-xs sm:text-sm text-gray-900">
                              {advance.created_at
                                ? formatDateIndonesia(advance.created_at)
                                : "-"}
                            </td>
                            <td className="py-2 sm:py-3 px-2 sm:px-4 whitespace-nowrap text-xs sm:text-sm text-gray-900">
                              <span
                                className={`px-2 py-1 rounded-full text-xs font-semibold ${getStatusStyle(
                                  advance.status
                                )}`}
                              >
                                {getStatusText(advance.status)}
                              </span>
                            </td>
                            <td className="py-2 sm:py-3 px-2 sm:px-4 whitespace-nowrap text-sm font-medium">
                              <div className="flex space-x-2 items-center">
                                <button
                                  onClick={() =>
                                    navigate(
                                      `/advance/detail/${advance.uuid}`,
                                      {
                                        state: { from: "/dashboardfinance" },
                                      }
                                    )
                                  }
                                  className="text-blue-600 hover:text-blue-900 p-1 cursor-pointer"
                                  title="Detail"
                                >
                                  <FaEye />
                                </button>
                              </div>
                            </td>
                          </tr>
                        ))
                      )}
                    </tbody>
                  </table>
                </div>
              )}
            </div>

            {/* Pagination for Advance Requests - Show if there are advances */}
            {filteredAdvances.length > 0 && (
              <div className="flex items-center justify-between gap-3 mt-4 px-4 py-3 bg-white border-t border-gray-200">
                <div className="flex items-center space-x-2 flex-nowrap text-sm text-gray-700">
                  <span>Menampilkan</span>
                  <div
                    className="relative inline-block"
                    ref={advanceDropdownRef}
                  >
                    <button
                      type="button"
                      onClick={handleAdvanceToggleDropdown}
                      className="cursor-pointer px-2 py-1 border border-[#E5E7E9] rounded-md text-sm focus:outline-none focus:ring-2 focus:ring-[#2671D9] bg-white flex items-center justify-between min-w-[10px]"
                    >
                      {advanceItemsPerPage}
                      <svg
                        className={`w-3 h-4 ml-1 transition-transform duration-200 ${
                          isAdvanceDropdownOpen ? "rotate-180" : ""
                        }`}
                        fill="none"
                        stroke="currentColor"
                        viewBox="0 0 24 24"
                      >
                        <path
                          strokeLinecap="round"
                          strokeLinejoin="round"
                          strokeWidth={2}
                          d="M19 9l-7 7-7-7"
                        />
                      </svg>
                    </button>
                    {isAdvanceDropdownOpen && (
                      <div
                        className={`absolute left-0 bg-white border border-[#E5E7E9] rounded-b-lg shadow-lg z-10 min-w-[45px] ${
                          advanceDropdownDirection === "below"
                            ? "top-full mt-1"
                            : "bottom-full mb-1"
                        }`}
                      >
                        {[5, 7, 10].map((option) => (
                          <button
                            key={option}
                            type="button"
                            onClick={() =>
                              handleAdvanceItemsPerPageChange(option)
                            }
                            className={`w-full px-3 py-2 text-sm text-gray-700 hover:bg-[#2671D9] hover:text-white border-b border-[#E5E7E9] last:border-b-0 ${
                              option === advanceItemsPerPage
                                ? "bg-[#2671D9] text-white"
                                : ""
                            }`}
                          >
                            {option}
                          </button>
                        ))}
                      </div>
                    )}
                  </div>
                  <span>
                    dari{" "}
                    <span className="font-bold">{filteredAdvances.length}</span>{" "}
                    Data
                  </span>
                </div>
                <div className="max-w-full overflow-x-auto flex-shrink-0">
                  <nav className="relative z-0 inline-flex rounded-md space-x-1 text-[14px]">
                    <button
                      onClick={handleAdvancePrevPage}
                      disabled={advanceCurrentPage === 1}
                      className="relative inline-flex items-center px-3 py-2 text-sm font-medium text-gray-500 hover:bg-gray-50 disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer"
                    >
                      <span className="sr-only">Previous</span>
                      <FaChevronLeft className="h-4 w-4" />
                    </button>
                    {advanceTotalPages <= 5 ? (
                      Array.from({ length: advanceTotalPages }, (_, i) => (
                        <button
                          key={i + 1}
                          onClick={() => handleAdvancePageChange(i + 1)}
                          className={`relative inline-flex items-center px-2 py-1 text-sm font-medium cursor-pointer ${
                            advanceCurrentPage === i + 1
                              ? "z-10 rounded-md bg-[#2671D9] text-white"
                              : "text-gray-500 hover:bg-gray-50"
                          }`}
                        >
                          {i + 1}
                        </button>
                      ))
                    ) : (
                      <>
                        {advanceCurrentPage <= 3 ? (
                          <>
                            {Array.from({ length: 5 }, (_, i) => (
                              <button
                                key={i + 1}
                                onClick={() => handleAdvancePageChange(i + 1)}
                                className={`relative inline-flex items-center px-2 py-1 text-sm font-medium cursor-pointer ${
                                  advanceCurrentPage === i + 1
                                    ? "z-10 bg-[#2671D9] text-white"
                                    : "text-gray-500 hover:bg-gray-50"
                                }`}
                              >
                                {i + 1}
                              </button>
                            ))}
                            <span className="relative inline-flex items-center px-3 py-2 text-sm font-medium text-gray-500">
                              ...
                            </span>
                            <button
                              onClick={() =>
                                handleAdvancePageChange(advanceTotalPages)
                              }
                              className="relative inline-flex items-center px-3 py-2 text-sm font-medium text-gray-500 hover:bg-gray-50 rounded-r-md cursor-pointer"
                            >
                              {advanceTotalPages}
                            </button>
                          </>
                        ) : advanceCurrentPage >= advanceTotalPages - 2 ? (
                          <>
                            <button
                              onClick={() => handleAdvancePageChange(1)}
                              className="relative inline-flex items-center px-3 py-2 text-sm font-medium text-gray-500 hover:bg-gray-50 rounded-l-md cursor-pointer"
                            >
                              1
                            </button>
                            <span className="relative inline-flex items-center px-3 py-2 text-sm font-medium text-gray-500">
                              ...
                            </span>
                            {Array.from({ length: 5 }, (_, i) => {
                              const page = advanceTotalPages - 4 + i;
                              return (
                                <button
                                  key={page}
                                  onClick={() => handleAdvancePageChange(page)}
                                  className={`relative inline-flex items-center px-2 py-1 text-sm font-medium cursor-pointer ${
                                    advanceCurrentPage === page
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
                              onClick={() => handleAdvancePageChange(1)}
                              className="relative inline-flex items-center px-3 py-2 text-sm font-medium text-gray-500 hover:bg-gray-50 rounded-l-md cursor-pointer"
                            >
                              1
                            </button>
                            <span className="relative inline-flex items-center px-3 py-2 text-sm font-medium text-gray-500">
                              ...
                            </span>
                            {Array.from({ length: 3 }, (_, i) => {
                              const page = advanceCurrentPage - 1 + i;
                              return (
                                <button
                                  key={page}
                                  onClick={() => handleAdvancePageChange(page)}
                                  className={`relative inline-flex items-center px-2 py-1 text-sm font-medium cursor-pointer ${
                                    advanceCurrentPage === page
                                      ? "z-10 bg-[#2671D9] text-white"
                                      : "text-gray-500 hover:bg-gray-50"
                                  }`}
                                >
                                  {page}
                                </button>
                              );
                            })}
                            <span className="relative inline-flex items-center px-3 py-2 text-sm font-medium text-gray-500">
                              ...
                            </span>
                            <button
                              onClick={() =>
                                handleAdvancePageChange(advanceTotalPages)
                              }
                              className="relative inline-flex items-center px-3 py-2 text-sm font-medium text-gray-500 hover:bg-gray-50 rounded-r-md cursor-pointer"
                            >
                              {advanceTotalPages}
                            </button>
                          </>
                        )}
                      </>
                    )}
                    <button
                      onClick={handleAdvanceNextPage}
                      disabled={advanceCurrentPage === advanceTotalPages}
                      className="relative inline-flex items-center px-3 py-2 rounded-r-md text-sm font-medium text-gray-500 hover:bg-gray-50 disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer"
                    >
                      <span className="sr-only">Next</span>
                      <FaChevronRight className="h-4 w-4" />
                    </button>
                  </nav>
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {/* Detail Modal */}
      {showDetailModal && selectedReimburse && (
        <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50 p-4">
          <div className="bg-white rounded-xl max-w-4xl w-full max-h-[90vh] overflow-y-auto shadow-2xl">
            <div className="p-6">
              {/* Header */}
              <div className="flex justify-between items-center mb-4">
                <h2 className="text-xl font-semibold text-gray-800">
                  Detail Reimburse
                </h2>
                <button
                  onClick={() => {
                    setShowDetailModal(false);
                    // Reset form fields when closing modal
                    setApprovedAmount("");
                    setPartialApprovalReason("");
                    setTransferProofFiles([]);
                  }}
                  className="text-gray-400 hover:text-gray-600 transition-colors p-1 rounded-full hover:bg-gray-100 cursor-pointer"
                >
                  <FaTimes className="w-5 h-5" />
                </button>
              </div>

              {/* Reimburse Details */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-6 mb-6">
                <div className="space-y-4">
                  <div>
                    <label className="block text-sm font-medium text-gray-700">
                      Pengemudi
                    </label>
                    <p className="text-sm text-gray-900">
                      {selectedReimburse.driver?.name ||
                        selectedReimburse.driver_name ||
                        "-"}
                    </p>
                  </div>
                  <div>
                    <label className="block text-sm font-medium text-gray-700">
                      Employee (Peminjam)
                    </label>
                    <p className="text-sm text-gray-900">
                      {selectedReimburse.trip?.user?.name ||
                        selectedReimburse.employee_name ||
                        "-"}
                    </p>
                  </div>
                  <div>
                    <label className="block text-sm font-medium text-gray-700">
                      Mobil
                    </label>
                    <p className="text-sm text-gray-900">
                      {selectedReimburse.trip?.mobil
                        ? `${
                            selectedReimburse.trip.mobil.tipe ||
                            selectedReimburse.trip.mobil.nama ||
                            "-"
                          } - ${selectedReimburse.trip.mobil.no_polisi || "-"}`
                        : "-"}
                    </p>
                  </div>
                  <div>
                    <label className="block text-sm font-medium text-gray-700">
                      Jumlah
                    </label>
                    <p className="text-lg font-semibold text-green-600">
                      Rp{" "}
                      {parseFloat(selectedReimburse.amount || 0).toLocaleString(
                        "id-ID",
                        {
                          minimumFractionDigits: 0,
                          maximumFractionDigits: 0,
                        }
                      )}
                    </p>
                  </div>
                  <div>
                    <label className="block text-sm font-medium text-gray-700">
                      Tanggal Pengisian
                    </label>
                    <p className="text-sm text-gray-900">
                      {formatDateIndonesia(selectedReimburse.date)}
                    </p>
                  </div>
                  <div>
                    <label className="block text-sm font-medium text-gray-700">
                      Nama SPBU
                    </label>
                    <p className="text-sm text-gray-900">
                      {selectedReimburse.fuelStation ||
                        selectedReimburse.fuel_station ||
                        "-"}
                    </p>
                  </div>
                </div>
                <div className="space-y-4">
                  <div>
                    <label className="block text-sm font-medium text-gray-700">
                      Status
                    </label>
                    <span
                      className={`px-3 py-1 rounded-full text-sm font-semibold ${getStatusStyle(
                        selectedReimburse.status
                      )}`}
                    >
                      {getStatusText(selectedReimburse.status)}
                    </span>
                  </div>
                  <div>
                    <label className="block text-sm font-medium text-gray-700">
                      Keterangan
                    </label>
                    <p className="text-sm text-gray-900">
                      {selectedReimburse.description || "-"}
                    </p>
                  </div>
                  <div>
                    <label className="block text-sm font-medium text-gray-700">
                      Tanggal Pengajuan
                    </label>
                    <p className="text-sm text-gray-900">
                      {formatDateTimeIndonesiaFull(
                        selectedReimburse.createdAt ||
                          selectedReimburse.created_at
                      )}
                    </p>
                  </div>
                </div>
              </div>

              {/* Photos */}
              <div className="mb-6">
                <h3 className="text-lg font-semibold text-gray-800 mb-4">
                  Bukti Foto
                </h3>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div>
                    <h4 className="text-sm font-medium text-gray-700 mb-2">
                      Bukti Nota Bensin
                    </h4>
                    <div className="space-y-2">
                      {selectedReimburse.receiptPhotos?.map((photo, index) => (
                        <div key={index} className="border rounded-lg p-2">
                          <img
                            src={photo.url || photo}
                            alt={`Receipt ${index + 1}`}
                            className="w-full h-32 object-cover rounded"
                          />
                        </div>
                      ))}
                    </div>
                  </div>
                  <div>
                    <h4 className="text-sm font-medium text-gray-700 mb-2">
                      Bukti Foto di SPBU
                    </h4>
                    <div className="space-y-2">
                      {selectedReimburse.fuelPhotos?.map((photo, index) => (
                        <div key={index} className="border rounded-lg p-2">
                          <img
                            src={photo.url || photo}
                            alt={`Fuel Station ${index + 1}`}
                            className="w-full h-32 object-cover rounded"
                          />
                        </div>
                      ))}
                    </div>
                  </div>
                </div>
              </div>

              {/* Approved Amount and Partial Approval Reason Section (only show when pending) */}
              {selectedReimburse.status?.toLowerCase() === "pending" && (
                <div className="mb-6">
                  <h3 className="text-lg font-semibold text-gray-800 mb-3">
                    Pengaturan Persetujuan
                  </h3>

                  {/* Approved Amount Input */}
                  <div className="mb-4">
                    <label className="block text-sm font-medium text-gray-700 mb-2">
                      Jumlah yang Disetujui{" "}
                      <span className="text-red-500">*</span>
                    </label>
                    <div className="flex items-center space-x-2">
                      <span className="text-gray-600">Rp</span>
                      <input
                        type="text"
                        value={
                          approvedAmount ||
                          (selectedReimburse?.amount
                            ? parseFloat(
                                selectedReimburse.amount
                              ).toLocaleString("id-ID")
                            : "")
                        }
                        onChange={(e) => {
                          // Remove non-numeric characters except dots
                          const value = e.target.value.replace(/[^\d.]/g, "");
                          // Format with thousands separator
                          const numericValue = value.replace(/\./g, "");
                          if (numericValue === "" || !isNaN(numericValue)) {
                            setApprovedAmount(value);
                          }
                        }}
                        onBlur={(e) => {
                          // Format with thousands separator on blur
                          const numericValue =
                            parseFloat(e.target.value.replace(/\./g, "")) || 0;
                          setApprovedAmount(
                            numericValue.toLocaleString("id-ID")
                          );
                        }}
                        placeholder={
                          selectedReimburse?.amount
                            ? parseFloat(
                                selectedReimburse.amount
                              ).toLocaleString("id-ID")
                            : "0"
                        }
                        className="flex-1 border border-gray-300 rounded px-3 py-2 focus:outline-none focus:ring-2 focus:ring-blue-500"
                      />
                    </div>
                    <p className="text-xs text-gray-500 mt-1">
                      Jumlah yang diajukan: Rp{" "}
                      {selectedReimburse?.amount
                        ? parseFloat(selectedReimburse.amount).toLocaleString(
                            "id-ID"
                          )
                        : "0"}
                    </p>
                    {approvedAmount &&
                      parseFloat(approvedAmount.replace(/\./g, "")) !==
                        parseFloat(selectedReimburse?.amount || 0) && (
                        <p className="text-xs text-orange-600 mt-1">
                          Selisih: Rp{" "}
                          {(
                            parseFloat(approvedAmount.replace(/\./g, "")) -
                            parseFloat(selectedReimburse?.amount || 0)
                          ).toLocaleString("id-ID")}
                        </p>
                      )}
                  </div>

                  {/* Partial Approval Reason Input */}
                  {approvedAmount &&
                    parseFloat(approvedAmount.replace(/\./g, "")) !==
                      parseFloat(selectedReimburse?.amount || 0) && (
                      <div className="mb-4">
                        <label className="block text-sm font-medium text-gray-700 mb-2">
                          Alasan Pemotongan{" "}
                          <span className="text-red-500">*</span>
                        </label>
                        <textarea
                          value={partialApprovalReason}
                          onChange={(e) =>
                            setPartialApprovalReason(e.target.value)
                          }
                          placeholder="Masukkan alasan mengapa jumlah yang disetujui berbeda dari yang diajukan"
                          rows={3}
                          className="w-full border border-gray-300 rounded px-3 py-2 focus:outline-none focus:ring-2 focus:ring-blue-500"
                        />
                      </div>
                    )}
                </div>
              )}

              {/* Transfer Proof Upload Section (only show when pending) */}
              {selectedReimburse.status?.toLowerCase() === "pending" && (
                <div className="mb-6">
                  <h3 className="text-lg font-semibold text-gray-800 mb-3">
                    Upload Bukti Transfer
                  </h3>
                  <div className="border-2 border-dashed border-gray-300 rounded-lg p-4">
                    <input
                      type="file"
                      id="transfer-proof-upload"
                      multiple
                      accept="image/*"
                      onChange={handleTransferProofUpload}
                      className="hidden"
                      disabled={isCompressing}
                    />
                    <label
                      htmlFor="transfer-proof-upload"
                      className={`cursor-pointer flex flex-col items-center ${isCompressing ? 'opacity-50 cursor-not-allowed' : ''}`}
                    >
                      <FaUpload className="w-6 h-6 text-gray-400 mb-2" />
                      <span className="text-sm text-gray-600">
                        {isCompressing ? 'Mengompresi foto...' : 'Upload Bukti Transfer'}
                      </span>
                      <span className="text-xs text-gray-400">
                        (Wajib, minimal 1 foto, Max 2MB setelah kompresi)
                      </span>
                      {transferProofFiles.length > 0 && (
                        <div className="mt-2 text-sm text-blue-600">
                          {transferProofFiles.length} file terupload
                        </div>
                      )}
                    </label>
                  </div>

                  {transferProofFiles.length > 0 && (
                    <div className="mt-3 space-y-2">
                      {transferProofFiles.map((file, index) => (
                        <div
                          key={index}
                          className="flex items-center justify-between bg-gray-50 p-2 rounded text-sm"
                        >
                          <span className="text-gray-700 truncate">
                            {file.name}
                          </span>
                          <button
                            onClick={() => removeTransferProofFile(index)}
                            className="text-red-500 hover:text-red-700 cursor-pointer ml-2"
                          >
                            <FaTrash className="w-4 h-4" />
                          </button>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              )}

              {/* Transfer Proof Display (if approved) */}
              {selectedReimburse.status?.toLowerCase() === "approved" &&
                selectedReimburse.transfer_proof && (
                  <div className="mb-6">
                    <h3 className="text-lg font-semibold text-gray-800 mb-3">
                      Bukti Transfer
                    </h3>
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                      {selectedReimburse.transfer_proof.map((proof, index) => (
                        <div key={index} className="border rounded-lg p-2">
                          <img
                            src={proof.url || proof}
                            alt={`Transfer Proof ${index + 1}`}
                            className="w-full h-32 object-cover rounded"
                          />
                        </div>
                      ))}
                    </div>
                    {selectedReimburse.transfer_proof_uploaded_at && (
                      <p className="text-xs text-gray-500 mt-2">
                        Diupload pada:{" "}
                        {new Date(
                          selectedReimburse.transfer_proof_uploaded_at
                        ).toLocaleString("id-ID")}
                      </p>
                    )}
                  </div>
                )}

              {/* Action Buttons */}
              {selectedReimburse.status?.toLowerCase() === "pending" && (
                <div className="flex justify-end space-x-3">
                  <button
                    onClick={() => handleRejectReimburse(selectedReimburse.id)}
                    disabled={actionLoading}
                    className="px-4 py-2 bg-red-600 text-white rounded-lg hover:bg-red-700 disabled:opacity-50 cursor-pointer text-sm font-medium transition-colors"
                  >
                    {actionLoading ? "Memproses..." : "Tolak"}
                  </button>
                  <button
                    onClick={() => handleApproveReimburse(selectedReimburse.id)}
                    disabled={
                      actionLoading ||
                      (String(
                        selectedReimburse?.source_type || ""
                      ).toLowerCase() === "personal" &&
                        transferProofFiles.length === 0)
                    }
                    className="px-4 py-2 bg-green-600 text-white rounded-lg hover:bg-green-700 disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer text-sm font-medium transition-colors"
                  >
                    {actionLoading ? "Memproses..." : "Setujui"}
                  </button>
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Confirm Modal */}
      <ConfirmModal
        isOpen={showConfirmModal}
        onClose={() => {
          setShowConfirmModal(false);
          setConfirmAction(null);
          setRejectReason("");
        }}
        onConfirm={handleConfirmAction}
        loading={actionLoading}
        {...getConfirmModalProps()}
      />

      <ConfirmModal
        isOpen={walletModalOpen}
        onClose={() => setWalletModalOpen(false)}
        onConfirm={handleConfirmWalletModal}
        loading={walletModalLoading}
        title={
          walletModalType === "adjust"
            ? "Penyesuaian Saldo Kas"
            : "Pengaturan Overdraft"
        }
        confirmText="Simpan"
        cancelText="Batal"
        type={walletModalType === "adjust" ? "info" : "warning"}
        confirmDisabled={
          walletModalType === "adjust"
            ? !walletModalAmount.replace(/[^\d-]/g, "")
            : walletModalType === "settings" && walletModalAllow
            ? !walletModalLimit.replace(/[^\d]/g, "")
            : false
        }
        message={
          walletModalType === "adjust" ? (
            <div className="space-y-3">
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">
                  Jumlah Penyesuaian (Rp)
                </label>
                <input
                  type="text"
                  value={walletModalAmount}
                  onChange={(e) => {
                    const value = e.target.value.replace(/[^\d-]/g, "");
                    const formatted = value.replace(
                      /\B(?=(\d{3})+(?!\d))/g,
                      "."
                    );
                    setWalletModalAmount(formatted);
                  }}
                  placeholder="Contoh: 500000 atau -250000"
                  className="w-full p-2 border rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500 text-sm"
                />
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">
                  Catatan
                </label>
                <textarea
                  rows="3"
                  value={walletModalDescription}
                  onChange={(e) => setWalletModalDescription(e.target.value)}
                  placeholder="Catatan penyesuaian saldo (opsional)"
                  className="w-full p-2 border rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500 text-sm"
                />
              </div>
              <p className="text-xs text-gray-500">
                Gunakan tanda minus (-) di depan nilai untuk mengurangi saldo.
              </p>
            </div>
          ) : (
            <div className="space-y-3">
              <label className="flex items-center space-x-2 text-sm text-gray-700">
                <input
                  type="checkbox"
                  checked={walletModalAllow}
                  onChange={(e) => setWalletModalAllow(e.target.checked)}
                />
                <span>Izinkan saldo kas negatif (overdraft)</span>
              </label>
              {walletModalAllow && (
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">
                    Limit Overdraft (Rp)
                  </label>
                  <input
                    type="text"
                    value={walletModalLimit}
                    onChange={(e) => {
                      const value = e.target.value.replace(/[^\d]/g, "");
                      const formatted = value.replace(
                        /\B(?=(\d{3})+(?!\d))/g,
                        "."
                      );
                      setWalletModalLimit(formatted);
                    }}
                    placeholder="Contoh: 1500000"
                    className="w-full p-2 border rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500 text-sm"
                  />
                </div>
              )}
              <p className="text-xs text-gray-500">
                Aktifkan overdraft untuk memberikan batas saldo negatif saat
                diperlukan.
              </p>
            </div>
          )
        }
      />

      <ConfirmModal
        isOpen={advanceModalOpen}
        onClose={() => setAdvanceModalOpen(false)}
        onConfirm={handleConfirmAdvanceModal}
        loading={advanceModalLoading}
        title={
          advanceModalType === "approve"
            ? "Setujui Pengajuan Advance"
            : "Tolak Pengajuan Advance"
        }
        confirmText={advanceModalType === "approve" ? "Setujui" : "Tolak"}
        cancelText="Batal"
        type={advanceModalType === "approve" ? "info" : "danger"}
        confirmDisabled={
          advanceModalType === "approve"
            ? !advanceModalAmount.replace(/[^\d]/g, "")
            : !advanceModalNote.trim()
        }
        message={
          advanceModalType === "approve" ? (
            <div className="space-y-3">
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">
                  Jumlah Disetujui (Rp)
                </label>
                <input
                  type="text"
                  value={advanceModalAmount}
                  onChange={(e) => {
                    const value = e.target.value.replace(/[^\d]/g, "");
                    const formatted = value.replace(
                      /\B(?=(\d{3})+(?!\d))/g,
                      "."
                    );
                    setAdvanceModalAmount(formatted);
                  }}
                  placeholder="Contoh: 1500000"
                  className="w-full p-2 border rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500 text-sm"
                />
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">
                  Catatan (opsional)
                </label>
                <textarea
                  rows="3"
                  value={advanceModalNote}
                  onChange={(e) => setAdvanceModalNote(e.target.value)}
                  placeholder="Masukkan catatan untuk employee (opsional)"
                  className="w-full p-2 border rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500 text-sm"
                />
              </div>
            </div>
          ) : (
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">
                Alasan penolakan
              </label>
              <textarea
                rows="3"
                value={advanceModalNote}
                onChange={(e) => setAdvanceModalNote(e.target.value)}
                placeholder="Masukkan alasan penolakan advance"
                className="w-full p-2 border rounded-lg focus:outline-none focus:ring-2 focus:ring-red-500 text-sm"
              />
            </div>
          )
        }
      />

      {/* Reject Reason Input Modal */}
      {showConfirmModal && confirmAction?.type === "reject" && (
        <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50 p-4">
          <div className="bg-white rounded-xl shadow-2xl w-full max-w-md mx-4">
            <div className="p-6">
              <h3 className="text-lg font-semibold text-gray-900 mb-4">
                Alasan Penolakan
              </h3>
              <textarea
                value={rejectReason}
                onChange={(e) => setRejectReason(e.target.value)}
                placeholder="Masukkan alasan penolakan reimburse..."
                className="w-full h-24 p-3 border border-gray-300 rounded-lg resize-none focus:ring-2 focus:ring-red-500 focus:border-red-500"
                required
              />
              <div className="flex justify-end space-x-2 mt-4">
                <button
                  onClick={() => {
                    setShowConfirmModal(false);
                    setConfirmAction(null);
                    setRejectReason("");
                  }}
                  className="px-4 py-2 text-sm font-medium text-gray-700 bg-white border border-gray-300 rounded-lg hover:bg-gray-50"
                >
                  Batal
                </button>
                <button
                  onClick={handleConfirmAction}
                  disabled={!rejectReason.trim() || actionLoading}
                  className="px-4 py-2 text-sm font-medium text-white bg-red-600 rounded-lg hover:bg-red-700 disabled:bg-red-400 disabled:cursor-not-allowed"
                >
                  {actionLoading ? "Memproses..." : "Tolak"}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </Layout>
  );
};

export default DashboardFinance;
