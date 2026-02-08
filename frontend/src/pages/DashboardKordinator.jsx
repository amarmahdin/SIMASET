import React, { useState, useEffect, useMemo, useRef } from "react";
import { apiUrl, API_BASE } from "../utils/apiBase";
import { useNavigate, useLocation } from "react-router-dom";
import {
  FaEye,
  FaChevronLeft,
  FaChevronRight,
  FaSearch,
  FaSort,
  FaEdit,
  FaTrash,
  FaCar,
  FaCheckCircle,
  FaClock,
  FaExclamationTriangle,
  FaUser,
  FaClipboardCheck,
} from "react-icons/fa";
import Layout from "./Layout";
import useSocket from "../hooks/useSocket";
import { useSelector } from "react-redux";
import ConfirmModal from "../components/ConfirmModal";

const getInspectionStatusValue = (inspection) =>
  (
    inspection?.inspectionData?.inspection_status ||
    inspection?.inspection_status ||
    inspection?.status ||
    ""
  ).toLowerCase();

const getInspectionStatus = (inspection) => {
  const status = getInspectionStatusValue(inspection);
  if (status === "approved") return "Approved";
  if (status === "rejected") return "Rejected";
  if (status === "pending") return "Pending";
  return "Tidak Diketahui";
};

const getInspectionStatusStyle = (inspection) => {
  const status = getInspectionStatusValue(inspection);
  if (status === "approved")
    return "bg-[#E2FCF3] border border-[#8ADFC3] text-[#0EA976]";
  if (status === "rejected")
    return "bg-[#FFE5E6] border border-[#FD8A8A] text-[#FF5656]";
  if (status === "pending")
    return "bg-[#FFF7D6] border border-[#FFDB00] text-[#FF9500]";
  return "bg-gray-100 text-gray-800";
};

const DashboardKordinator = () => {
  const navigate = useNavigate();
  const location = useLocation();
  const { role, user } = useSelector((state) => state.auth);
  const [permintaanData, setPermintaanData] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  // Removed unused actionLoading state to satisfy lint
  const [searchQuery, setSearchQuery] = useState("");
  const [inspectionSearchQuery, setInspectionSearchQuery] = useState("");
  const [currentPage, setCurrentPage] = useState(1);
  const [itemsPerPage, setItemsPerPage] = useState(5);
  const [isDropdownOpen, setIsDropdownOpen] = useState(false);
  const [dropdownDirection, setDropdownDirection] = useState("below");
  const dropdownRef = useRef(null);
  const [sortField, setSortField] = useState(null);
  const [sortDirection, setSortDirection] = useState("asc");
  // Inspection data state
  const [inspectionData, setInspectionData] = useState([]);
  const [inspectionLoading, setInspectionLoading] = useState(false);
  const [inspectionSortField, setInspectionSortField] = useState(null);
  const [inspectionSortDirection, setInspectionSortDirection] = useState("asc");
  const [inspectionCurrentPage, setInspectionCurrentPage] = useState(1);
  const [inspectionItemsPerPage, setInspectionItemsPerPage] = useState(5);
  const [inspectionIsDropdownOpen, setInspectionIsDropdownOpen] =
    useState(false);
  const [inspectionDropdownDirection, setInspectionDropdownDirection] =
    useState("below");
  const inspectionDropdownRef = useRef(null);

  // Statistics state
  const [stats, setStats] = useState({
    totalReturned: 0,
    totalReturnPending: 0,
    totalOnTime: 0,
    totalInspectionPending: 0,
    totalInspection: 0,
  });

  // State untuk success modal
  const [showSuccessModal, setShowSuccessModal] = useState(false);
  const [successMessage] = useState("");

  // WebSocket setup
  const userRole = role || "Cars Coordinator";
  const userId = user?.uuid;
  useSocket(userRole, userId);

  const handleViewReturnDetail = (returnItem) => {
    if (!returnItem?.uuid) return;
    navigate(`/return-pending/detail/${returnItem.uuid}`, {
      state: {
        from: `${location.pathname}${location.search}`,
      },
    });
  };

  const fetchReturnPendingData = async () => {
    try {
      console.log("🔄 Fetching return pending data...");
      setLoading(true);
      const response = await fetch(apiUrl("/permintaan"), {
        credentials: "include",
      });

      if (!response.ok) {
        throw new Error("Gagal mengambil data return pending");
      }

      const data = await response.json();
      console.log("🔄 Raw data received:", data.length, "items");

      // Filter data hanya return_pending untuk dashboard
      const returnData = data.filter(
        (item) => item.status?.toLowerCase() === "return_pending"
      );

      console.log("🔄 Filtered return data:", returnData.length, "items");
      console.log(
        "🔄 Return data statuses:",
        returnData.map((item) => ({ uuid: item.uuid, status: item.status }))
      );

      setPermintaanData(returnData);

      // Calculate statistics
      const totalReturned = data.filter(
        (item) => item.status?.toLowerCase() === "returned"
      ).length;
      const totalReturnPending = returnData.length;
      const totalOnTime = data.filter(
        (item) =>
          item.status?.toLowerCase() === "returned" && !item.is_late_return
      ).length;

      setStats((prev) => ({
        ...prev,
        totalReturned,
        totalReturnPending,
        totalOnTime,
      }));
    } catch (err) {
      console.error("🔄 Error fetching return pending data:", err);
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  const fetchInspectionPending = async () => {
    try {
      setInspectionLoading(true);

      const [pendingRes, allRes] = await Promise.all([
        fetch(apiUrl("/driver/coordinator/inspections/pending"), {
          credentials: "include",
        }),
        fetch(apiUrl("/driver/coordinator/inspections/all"), {
          credentials: "include",
        }),
      ]);

      if (!pendingRes.ok) {
        throw new Error("Gagal mengambil data inspeksi pending");
      }

      const pendingResult = await pendingRes.json();
      const pendingList =
        pendingResult.success && Array.isArray(pendingResult.data)
          ? pendingResult.data
          : [];

      let allList = [];
      if (allRes.ok) {
        const allResult = await allRes.json();
        if (allResult.success && Array.isArray(allResult.data)) {
          allList = allResult.data;
        }
      }

      const combinedMap = new Map();
      const combinedFallback = [];
      const pushToMap = (item) => {
        const key = item?.uuid || item?.trip_id || item?.trip?.uuid || item?.id;
        if (key) {
          combinedMap.set(key, item);
        } else if (item) {
          combinedFallback.push(item);
        }
      };

      [...allList, ...pendingList].forEach(pushToMap);
      const combinedList = [
        ...combinedFallback,
        ...Array.from(combinedMap.values()),
      ];

      const totalPendingCount = combinedList.filter(
        (item) => getInspectionStatusValue(item) === "pending"
      ).length;

      const totalRelevantCount = combinedList.length;

      setInspectionData(combinedList);
      setStats((prev) => ({
        ...prev,
        totalInspectionPending: totalPendingCount,
        totalInspection: totalRelevantCount,
      }));
    } catch (err) {
      console.error("Error fetching inspection data:", err);
    } finally {
      setInspectionLoading(false);
    }
  };

  useEffect(() => {
    fetchReturnPendingData();
    fetchInspectionPending();

    // Refresh notifications when component mounts
    if (window.refreshNotifications) {
      window.refreshNotifications();
    }

    // Smart polling - only when tab is active
    const interval = setInterval(() => {
      if (!document.hidden) {
        fetchReturnPendingData();
        fetchInspectionPending();
        // Also refresh notifications during polling
        if (window.refreshNotifications) {
          window.refreshNotifications();
        }
      }
    }, 30000); // 30 seconds

    // Fallback polling for when WebSocket fails
    const fallbackInterval = setInterval(() => {
      if (!document.hidden) {
        fetchReturnPendingData();
        if (window.refreshNotifications) {
          window.refreshNotifications();
        }
      }
    }, 10000); // 10 seconds fallback

    return () => {
      clearInterval(interval);
      clearInterval(fallbackInterval);
    };
  }, []);

  useEffect(() => {
    const handleClickOutside = (event) => {
      if (dropdownRef.current && !dropdownRef.current.contains(event.target)) {
        setIsDropdownOpen(false);
      }
    };

    if (isDropdownOpen) {
      document.addEventListener("mousedown", handleClickOutside);
    } else {
      document.removeEventListener("mousedown", handleClickOutside);
    }

    return () => {
      document.removeEventListener("mousedown", handleClickOutside);
    };
  }, [isDropdownOpen]);

  useEffect(() => {
    const handleClickOutsideInspectionDropdown = (event) => {
      if (
        inspectionDropdownRef.current &&
        !inspectionDropdownRef.current.contains(event.target)
      ) {
        setInspectionIsDropdownOpen(false);
      }
    };

    if (inspectionIsDropdownOpen) {
      document.addEventListener(
        "mousedown",
        handleClickOutsideInspectionDropdown
      );
    } else {
      document.removeEventListener(
        "mousedown",
        handleClickOutsideInspectionDropdown
      );
    }

    return () => {
      document.removeEventListener(
        "mousedown",
        handleClickOutsideInspectionDropdown
      );
    };
  }, [inspectionIsDropdownOpen]);

  const filteredInspections = useMemo(() => {
    let filtered = inspectionData.filter((item) => {
      const status = getInspectionStatusValue(item);
      return status === "pending" || status === "rejected";
    });

    if (inspectionSearchQuery) {
      const query = inspectionSearchQuery.toLowerCase();
      filtered = filtered.filter((item) => {
        const driverName = item.driver?.name?.toLowerCase() || "";
        const userName = item.user?.name?.toLowerCase() || "";
        const mobilInfo = `${item.mobil?.merk || ""} ${
          item.mobil?.no_polisi || ""
        }`.toLowerCase();
        const purpose = item.purpose?.toLowerCase() || "";
        return (
          driverName.includes(query) ||
          userName.includes(query) ||
          mobilInfo.includes(query) ||
          purpose.includes(query)
        );
      });
    }

    if (inspectionSortField === "no") {
      if (inspectionSortDirection === "desc") {
        filtered = [...filtered].reverse();
      }
    } else if (inspectionSortField) {
      filtered.sort((a, b) => {
        let aValue;
        let bValue;

        switch (inspectionSortField) {
          case "name":
            aValue = (a.driver?.name || a.user?.name || "").toLowerCase();
            bValue = (b.driver?.name || b.user?.name || "").toLowerCase();
            break;
          case "mobil":
            aValue = `${a.mobil?.merk || ""} ${
              a.mobil?.no_polisi || ""
            }`.toLowerCase();
            bValue = `${b.mobil?.merk || ""} ${
              b.mobil?.no_polisi || ""
            }`.toLowerCase();
            break;
          case "borrowed_at_plan":
            aValue = new Date(a.borrowed_at_plan || 0).getTime();
            bValue = new Date(b.borrowed_at_plan || 0).getTime();
            break;
          case "returned_at_plan":
            aValue = new Date(a.returned_at_plan || 0).getTime();
            bValue = new Date(b.returned_at_plan || 0).getTime();
            break;
          case "status":
            aValue = getInspectionStatusValue(a);
            bValue = getInspectionStatusValue(b);
            break;
          default:
            aValue = 0;
            bValue = 0;
        }

        if (aValue < bValue) return inspectionSortDirection === "asc" ? -1 : 1;
        if (aValue > bValue) return inspectionSortDirection === "asc" ? 1 : -1;
        return 0;
      });
    }

    return filtered;
  }, [
    inspectionData,
    inspectionSearchQuery,
    inspectionSortField,
    inspectionSortDirection,
  ]);

  const inspectionTotalPages =
    Math.ceil(filteredInspections.length / inspectionItemsPerPage) || 0;

  const inspectionPaginatedData = useMemo(() => {
    const startIndex = (inspectionCurrentPage - 1) * inspectionItemsPerPage;
    return filteredInspections.slice(
      startIndex,
      startIndex + inspectionItemsPerPage
    );
  }, [filteredInspections, inspectionCurrentPage, inspectionItemsPerPage]);

  useEffect(() => {
    if (
      inspectionCurrentPage > inspectionTotalPages &&
      inspectionTotalPages > 0
    ) {
      setInspectionCurrentPage(inspectionTotalPages);
    } else if (inspectionTotalPages === 0 && inspectionCurrentPage !== 1) {
      setInspectionCurrentPage(1);
    }
  }, [inspectionTotalPages, inspectionCurrentPage]);

  const handleInspectionPageChange = (page) => {
    setInspectionCurrentPage(page);
  };

  const handleInspectionPrevPage = () => {
    if (inspectionCurrentPage > 1) {
      setInspectionCurrentPage(inspectionCurrentPage - 1);
    }
  };

  const handleInspectionNextPage = () => {
    if (inspectionCurrentPage < inspectionTotalPages) {
      setInspectionCurrentPage(inspectionCurrentPage + 1);
    }
  };

  const handleInspectionToggleDropdown = () => {
    if (!inspectionIsDropdownOpen && inspectionDropdownRef.current) {
      const rect = inspectionDropdownRef.current.getBoundingClientRect();
      const spaceBelow = window.innerHeight - rect.bottom;
      const estimatedDropdownHeight = 200;
      if (spaceBelow < estimatedDropdownHeight) {
        setInspectionDropdownDirection("above");
      } else {
        setInspectionDropdownDirection("below");
      }
    }
    setInspectionIsDropdownOpen((prev) => !prev);
  };

  const handleInspectionItemsPerPageChange = (value) => {
    setInspectionItemsPerPage(Number(value));
    setInspectionCurrentPage(1);
    setInspectionIsDropdownOpen(false);
  };

  const filteredData = useMemo(() => {
    let searchFiltered = permintaanData.filter(
      (item) =>
        item.user?.name?.toLowerCase().includes(searchQuery.toLowerCase()) ||
        item.mobil?.merk?.toLowerCase().includes(searchQuery.toLowerCase()) ||
        item.mobil?.no_polisi?.toLowerCase().includes(searchQuery.toLowerCase())
    );

    // Apply sorting
    if (sortField && sortField !== "no") {
      searchFiltered = [...searchFiltered].sort((a, b) => {
        let aValue = a[sortField] || "";
        let bValue = b[sortField] || "";

        // Handle different data types
        if (sortField === "user") {
          aValue = a.user?.name || "";
          bValue = b.user?.name || "";
        } else if (sortField === "mobil") {
          aValue = a.mobil?.merk || "";
          bValue = b.mobil?.merk || "";
        } else if (
          sortField === "borrowed_at_plan" ||
          sortField === "returned_at_plan"
        ) {
          aValue = new Date(aValue);
          bValue = new Date(bValue);
        } else if (sortField === "status") {
          aValue = a.status?.toLowerCase() || "";
          bValue = b.status?.toLowerCase() || "";
        }

        // String comparison for status
        if (sortField === "status") {
          if (sortDirection === "asc") {
            return aValue > bValue ? 1 : aValue < bValue ? -1 : 0;
          } else {
            return aValue < bValue ? 1 : aValue > bValue ? -1 : 0;
          }
        }

        // Date comparison
        if (
          sortField === "borrowed_at_plan" ||
          sortField === "returned_at_plan"
        ) {
          if (sortDirection === "asc") {
            return aValue > bValue ? 1 : aValue < bValue ? -1 : 0;
          } else {
            return aValue < bValue ? 1 : aValue > bValue ? -1 : 0;
          }
        }

        // String comparison for others
        aValue = aValue.toString().toLowerCase();
        bValue = bValue.toString().toLowerCase();

        if (sortDirection === "asc") {
          return aValue > bValue ? 1 : aValue < bValue ? -1 : 0;
        } else {
          return aValue < bValue ? 1 : aValue > bValue ? -1 : 0;
        }
      });
    }

    // Sorting for 'no' column is handled by reversing the array
    if (sortField === "no") {
      if (sortDirection === "desc") {
        searchFiltered = [...searchFiltered].reverse();
      }
    }

    return searchFiltered;
  }, [permintaanData, searchQuery, sortField, sortDirection]);

  const totalPages = Math.ceil(filteredData.length / itemsPerPage);

  const paginatedData = useMemo(() => {
    const startIndex = (currentPage - 1) * itemsPerPage;
    return filteredData.slice(startIndex, startIndex + itemsPerPage);
  }, [filteredData, currentPage, itemsPerPage]);

  const handlePageChange = (page) => {
    setCurrentPage(page);
  };

  const handlePrevPage = () => {
    if (currentPage > 1) {
      setCurrentPage(currentPage - 1);
    }
  };

  const handleNextPage = () => {
    if (currentPage < totalPages) {
      setCurrentPage(currentPage + 1);
    }
  };

  const handleSearchChange = (e) => {
    setSearchQuery(e.target.value);
    setCurrentPage(1);
  };

  const handleToggleDropdown = () => {
    if (!isDropdownOpen) {
      const rect = dropdownRef.current.getBoundingClientRect();
      const spaceBelow = window.innerHeight - rect.bottom;
      const estimatedDropdownHeight = 200;

      if (spaceBelow < estimatedDropdownHeight) {
        setDropdownDirection("above");
      } else {
        setDropdownDirection("below");
      }
    }
    setIsDropdownOpen(!isDropdownOpen);
  };

  const handleItemsPerPageChange = (value) => {
    setItemsPerPage(Number(value));
    setCurrentPage(1);
    setIsDropdownOpen(false);
  };

  const handleSort = (field) => {
    if (sortField === field) {
      setSortDirection(sortDirection === "asc" ? "desc" : "asc");
    } else {
      setSortField(field);
      setSortDirection("asc");
    }
    setCurrentPage(1);
  };

  const handleInspectionSort = (field) => {
    if (inspectionSortField === field) {
      setInspectionSortDirection(
        inspectionSortDirection === "asc" ? "desc" : "asc"
      );
    } else {
      setInspectionSortField(field);
      setInspectionSortDirection("asc");
    }
    setInspectionCurrentPage(1);
  };

  const handleInspectionSearchChange = (e) => {
    setInspectionSearchQuery(e.target.value);
    setInspectionCurrentPage(1);
  };

  // Removed unused inspection pagination handlers to satisfy lint

  const formatDate = (dateString) => {
    if (!dateString) return "-";
    const date = new Date(dateString);
    return date.toLocaleString("id-ID", {
      weekday: "long",
      year: "numeric",
      month: "long",
      day: "numeric",
      hour: "2-digit",
      minute: "2-digit",
      timeZone: "Asia/Jakarta",
    });
  };

  if (loading) {
    return (
      <Layout>
        <div className="bg-white rounded-[8px] min-h-screen p-6">
          <div className="text-center py-8">
            <div className="inline-block animate-spin rounded-full h-8 w-8 border-b-2 border-[#2671D9]"></div>
            <p className="mt-2 text-gray-600">Memuat data return pending...</p>
          </div>
        </div>
      </Layout>
    );
  }

  if (error) {
    return (
      <Layout>
        <div className="bg-white rounded-[8px] min-h-screen p-6">
          <div className="bg-red-100 border border-red-400 text-red-700 px-4 py-3 rounded mb-4">
            Error: {error}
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
          <h1 className="text-[#9C9C9C] ml-4 mt-1">
            Dashboard Cars Coordinator
          </h1>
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
                <h2 className="text-xl font-semibold mb-2">Kordinator Mobil</h2>
                <span className="text-blue-100 text-xs sm:text-sm whitespace-nowrap leading-tight">
                  Terakhir update: {new Date().toLocaleTimeString()}
                </span>
              </div>
            </div>
            <FaCar className="text-4xl text-blue-200" />
          </div>
        </div>

        {/* Statistics Cards */}
        <div className="flex flex-wrap p-4 gap-4 text-white text-sm justify-center">
          <div className="flex-1 min-w-[250px] max-w-xs h-[68px] bg-[#0686D4] rounded-[8px] flex">
            <div className="ml-2 flex p-2 w-full">
              <div className="flex-1">
                <p>Total Returned</p>
                <h1 className="font-bold text-2xl">{stats.totalReturned}</h1>
              </div>
              <div className="w-10 h-10 bg-white rounded-[20px] mt-2 flex items-center justify-center">
                <FaCheckCircle className="w-5 h-5 text-[#0686D4]" />
              </div>
            </div>
          </div>

          <div className="flex-1 min-w-[250px] max-w-xs h-[68px] bg-[#FF8000] rounded-[8px] flex">
            <div className="ml-2 flex p-2 w-full">
              <div className="flex-1">
                <p>Return Pending</p>
                <h1 className="font-bold text-2xl">
                  {stats.totalReturnPending}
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
                <p>Inspeksi Pending</p>
                <h1 className="font-bold text-2xl">
                  {stats.totalInspectionPending ?? 0}
                </h1>
              </div>
              <div className="w-10 h-10 bg-white rounded-[20px] mt-2 flex items-center justify-center">
                <FaClock className="w-5 h-5 text-[#0EA976]" />
              </div>
            </div>
          </div>

          <div className="flex-1 min-w-[250px] max-w-xs h-[68px] bg-[#8C62FF] rounded-[8px] flex">
            <div className="ml-2 flex p-2 w-full">
              <div className="flex-1">
                <p>Total Inspeksi</p>
                <h1 className="font-bold text-2xl">
                  {stats.totalInspection ?? 0}
                </h1>
              </div>
              <div className="w-10 h-10 bg-white rounded-[20px] mt-2 flex items-center justify-center">
                <FaClipboardCheck className="w-5 h-5 text-[#8C62FF]" />
              </div>
            </div>
          </div>
        </div>

        {/* Data Inspeksi Section */}
        <div className="bg-white border border-gray-200 rounded-lg p-6 shadow-sm ml-4 mr-4 mb-4">
          <div className="mb-4 flex flex-row items-center justify-between">
            <h3 className="text-lg font-semibold text-gray-800">
              Data Inspeksi
            </h3>
          </div>

          <div className="mb-4">
            <div className="relative">
              <FaSearch className="absolute left-3 top-1/2 transform -translate-y-1/2 text-gray-400" />
              <input
                type="text"
                placeholder="Cari inspeksi..."
                value={inspectionSearchQuery}
                onChange={handleInspectionSearchChange}
                className="w-full sm:w-[200px] max-w-md pl-10 pr-4 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-[#2671D9] focus:border-transparent"
              />
            </div>
          </div>

          {inspectionLoading && (
            <div className="text-center py-8">
              <div className="inline-block animate-spin rounded-full h-8 w-8 border-b-2 border-[#2671D9]"></div>
              <p className="mt-2 text-gray-600">Memuat data...</p>
            </div>
          )}

          {!inspectionLoading && (
            <div className="w-full max-w-[1200px]">
              <div className="overflow-x-auto rounded-lg">
                <table className="w-full bg-white border border-gray-200">
                  <thead>
                    <tr className="bg-gray-100">
                      <th className="py-2 sm:py-3 px-2 sm:px-4 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                        <button
                          onClick={() => handleInspectionSort("no")}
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
                          onClick={() => handleInspectionSort("name")}
                          className="flex items-center hover:text-gray-700 cursor-pointer"
                        >
                          NAMA
                          <FaSort
                            className="ml-1"
                            style={{ color: "#93B8EC" }}
                          />
                        </button>
                      </th>
                      <th className="py-2 sm:py-3 px-2 sm:px-4 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                        <button
                          onClick={() => handleInspectionSort("mobil")}
                          className="flex items-center hover:text-gray-700 cursor-pointer"
                        >
                          MOBIL
                          <FaSort
                            className="ml-1"
                            style={{ color: "#93B8EC" }}
                          />
                        </button>
                      </th>
                      <th className="py-2 sm:py-3 px-2 sm:px-4 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                        <button
                          onClick={() =>
                            handleInspectionSort("borrowed_at_plan")
                          }
                          className="flex items-center hover:text-gray-700 cursor-pointer"
                        >
                          WAKTU PINJAM
                          <FaSort
                            className="ml-1"
                            style={{ color: "#93B8EC" }}
                          />
                        </button>
                      </th>
                      <th className="py-2 sm:py-3 px-2 sm:px-4 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                        <button
                          onClick={() =>
                            handleInspectionSort("returned_at_plan")
                          }
                          className="flex items-center hover:text-gray-700 cursor-pointer"
                        >
                          WAKTU KEMBALI
                          <FaSort
                            className="ml-1"
                            style={{ color: "#93B8EC" }}
                          />
                        </button>
                      </th>
                      <th className="py-2 sm:py-3 px-2 sm:px-4 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                        <button
                          onClick={() => handleInspectionSort("status")}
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
                    {inspectionPaginatedData.length === 0 ? (
                      <tr>
                        <td
                          colSpan="7"
                          className="py-8 text-center text-gray-500"
                        >
                          Tidak Ada Data
                        </td>
                      </tr>
                    ) : (
                      inspectionPaginatedData.map((inspection, index) => (
                        <tr key={inspection.uuid} className="hover:bg-gray-50">
                          <td className="py-2 sm:py-3 px-2 sm:px-4 whitespace-nowrap text-xs sm:text-sm text-gray-900">
                            {(inspectionCurrentPage - 1) *
                              inspectionItemsPerPage +
                              index +
                              1}
                          </td>
                          <td className="py-2 sm:py-3 px-2 sm:px-4 whitespace-nowrap text-xs sm:text-sm text-gray-900">
                            {inspection.driver?.name ||
                              inspection.user?.name ||
                              "-"}
                          </td>
                          <td className="py-2 sm:py-3 px-2 sm:px-4 whitespace-nowrap text-xs sm:text-sm text-gray-900">
                            {inspection.mobil
                              ? `${inspection.mobil.merk} - ${inspection.mobil.no_polisi}`
                              : "-"}
                          </td>
                          <td className="py-2 sm:py-3 px-2 sm:px-4 whitespace-nowrap text-xs sm:text-sm text-gray-900">
                            {formatDate(inspection.borrowed_at_plan)}
                          </td>
                          <td className="py-2 sm:py-3 px-2 sm:px-4 whitespace-nowrap text-xs sm:text-sm text-gray-900">
                            {formatDate(inspection.returned_at_plan)}
                          </td>
                          <td className="py-2 sm:py-3 px-2 sm:px-4 whitespace-nowrap text-xs sm:text-sm text-gray-900">
                            <span
                              className={`px-2 py-1 rounded-full text-xs font-semibold ${getInspectionStatusStyle(
                                inspection
                              )}`}
                            >
                              {getInspectionStatus(inspection)}
                            </span>
                          </td>
                          <td className="py-2 sm:py-3 px-2 sm:px-4 whitespace-nowrap text-sm font-medium">
                            <button
                              onClick={() =>
                                navigate(
                                  `/inspection/detail/${inspection.uuid}`,
                                  {
                                    state: {
                                      from: `${location.pathname}${location.search}`,
                                    },
                                  }
                                )
                              }
                              className="text-blue-600 hover:text-blue-900 p-1 cursor-pointer"
                              title="Detail"
                            >
                              <FaEye />
                            </button>
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
              {filteredInspections.length > 0 && (
                <div className="flex items-center justify-between mt-4 px-4 py-3 bg-white border-t border-gray-200">
                  <div className="flex items-center space-x-2">
                    <div className="text-sm text-gray-700">Menampilkan</div>
                    <div
                      className="relative inline-block"
                      ref={inspectionDropdownRef}
                    >
                      <button
                        type="button"
                        onClick={handleInspectionToggleDropdown}
                        className="cursor-pointer px-2 py-1 border border-[#E5E7E9] rounded-md text-sm focus:outline-none focus:ring-2 focus:ring-[#2671D9] bg-white flex items-center justify-between min-w-[10px]"
                      >
                        {inspectionItemsPerPage}
                        <svg
                          className={`w-3 h-4 ml-1 transition-transform duration-200 ${
                            inspectionIsDropdownOpen ? "rotate-180" : ""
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
                      {inspectionIsDropdownOpen && (
                        <div
                          className={`absolute left-0 bg-white border border-[#E5E7E9] rounded-b-lg shadow-lg z-10 min-w-[45px] ${
                            inspectionDropdownDirection === "below"
                              ? "top-full mt-1"
                              : "bottom-full mb-1"
                          }`}
                        >
                          {[5, 7, 10].map((option) => (
                            <button
                              key={option}
                              type="button"
                              onClick={() =>
                                handleInspectionItemsPerPageChange(option)
                              }
                              className={`w-full px-3 py-2 text-sm text-gray-700 hover:bg-[#2671D9] hover:text-white border-b border-[#E5E7E9] last:border-b-0 ${
                                option === inspectionItemsPerPage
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
                    <div className="text-sm text-gray-700 flex">
                      dari
                      <div className="font-bold mr-1 ml-1">
                        {filteredInspections.length}
                      </div>
                      Data
                    </div>
                  </div>
                  <nav className="relative z-0 inline-flex rounded-md space-x-1 text-[14px]">
                    <button
                      onClick={handleInspectionPrevPage}
                      disabled={inspectionCurrentPage === 1}
                      className="relative inline-flex items-center px-3 py-2 text-sm font-medium text-gray-500 hover:bg-gray-50 disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer"
                    >
                      <span className="sr-only">Previous</span>
                      <FaChevronLeft className="h-4 w-4" />
                    </button>
                    {inspectionTotalPages <= 5 ? (
                      Array.from({ length: inspectionTotalPages }, (_, i) => (
                        <button
                          key={i + 1}
                          onClick={() => handleInspectionPageChange(i + 1)}
                          className={`relative inline-flex items-center px-2 py-1 text-sm font-medium cursor-pointer ${
                            inspectionCurrentPage === i + 1
                              ? "z-10 rounded-md bg-[#2671D9] text-white"
                              : "text-gray-500 hover:bg-gray-50"
                          }`}
                        >
                          {i + 1}
                        </button>
                      ))
                    ) : (
                      <>
                        {inspectionCurrentPage <= 3 ? (
                          <>
                            {Array.from({ length: 5 }, (_, i) => (
                              <button
                                key={i + 1}
                                onClick={() =>
                                  handleInspectionPageChange(i + 1)
                                }
                                className={`relative inline-flex items-center px-3 py-2 text-sm font-medium cursor-pointer ${
                                  inspectionCurrentPage === i + 1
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
                                handleInspectionPageChange(inspectionTotalPages)
                              }
                              className="relative inline-flex items-center px-3 py-2 text-sm font-medium text-gray-500 hover:bg-gray-50 rounded-r-md cursor-pointer"
                            >
                              {inspectionTotalPages}
                            </button>
                          </>
                        ) : inspectionCurrentPage >=
                          inspectionTotalPages - 2 ? (
                          <>
                            <button
                              onClick={() => handleInspectionPageChange(1)}
                              className="relative inline-flex items-center px-3 py-2 text-sm font-medium text-gray-500 hover:bg-gray-50 rounded-l-md cursor-pointer"
                            >
                              1
                            </button>
                            <span className="relative inline-flex items-center px-3 py-2 text-sm font-medium text-gray-500">
                              ...
                            </span>
                            {Array.from({ length: 5 }, (_, i) => {
                              const page = inspectionTotalPages - 4 + i;
                              return (
                                <button
                                  key={page}
                                  onClick={() =>
                                    handleInspectionPageChange(page)
                                  }
                                  className={`relative inline-flex items-center px-3 py-2 text-sm font-medium cursor-pointer ${
                                    inspectionCurrentPage === page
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
                              onClick={() => handleInspectionPageChange(1)}
                              className="relative inline-flex items-center px-3 py-2 text-sm font-medium text-gray-500 hover:bg-gray-50 rounded-l-md cursor-pointer"
                            >
                              1
                            </button>
                            <span className="relative inline-flex items-center px-3 py-2 text-sm font-medium text-gray-500">
                              ...
                            </span>
                            {Array.from({ length: 3 }, (_, i) => {
                              const page = inspectionCurrentPage - 1 + i;
                              return (
                                <button
                                  key={page}
                                  onClick={() =>
                                    handleInspectionPageChange(page)
                                  }
                                  className={`relative inline-flex items-center px-3 py-2 text-sm font-medium cursor-pointer ${
                                    inspectionCurrentPage === page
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
                                handleInspectionPageChange(inspectionTotalPages)
                              }
                              className="relative inline-flex items-center px-3 py-2 text-sm font-medium text-gray-500 hover:bg-gray-50 rounded-r-md cursor-pointer"
                            >
                              {inspectionTotalPages}
                            </button>
                          </>
                        )}
                      </>
                    )}
                    <button
                      onClick={handleInspectionNextPage}
                      disabled={inspectionCurrentPage === inspectionTotalPages}
                      className="relative inline-flex items-center px-3 py-2 rounded-r-md text-sm font-medium text-gray-500 hover:bg-gray-50 disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer"
                    >
                      <span className="sr-only">Next</span>
                      <FaChevronRight className="h-4 w-4" />
                    </button>
                  </nav>
                </div>
              )}
            </div>
          )}
        </div>

        {/* Data Return Section */}
        <div className="bg-white border border-gray-200 rounded-lg p-6 shadow-sm ml-4 mr-4 mb-4">
          <div className="mb-4 flex flex-row items-center justify-between">
            <h3 className="text-lg font-semibold text-gray-800">Data Return</h3>
          </div>

          {/* Search */}
          <div className="mb-4">
            <div className="relative">
              <FaSearch className="absolute left-3 top-1/2 transform -translate-y-1/2 text-gray-400" />
              <input
                type="text"
                placeholder="Cari data..."
                value={searchQuery}
                onChange={handleSearchChange}
                className="w-full sm:w-[200px] max-w-md pl-10 pr-4 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-[#2671D9] focus:border-transparent"
              />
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
                          onClick={() => handleSort("user")}
                          className="flex items-center hover:text-gray-700 cursor-pointer"
                        >
                          NAMA
                          <FaSort
                            className="ml-1"
                            style={{ color: "#93B8EC" }}
                          />
                        </button>
                      </th>
                      <th className="py-2 sm:py-3 px-2 sm:px-4 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                        <button
                          onClick={() => handleSort("mobil")}
                          className="flex items-center hover:text-gray-700 cursor-pointer"
                        >
                          MOBIL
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
                          WAKTU PINJAM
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
                          WAKTU KEMBALI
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
                    {paginatedData.length === 0 ? (
                      <tr>
                        <td
                          colSpan="7"
                          className="py-8 text-center text-gray-500"
                        >
                          Tidak Ada Data
                        </td>
                      </tr>
                    ) : (
                      paginatedData.map((item, index) => (
                        <tr
                          key={item.uuid || `item-${index}`}
                          className="hover:bg-gray-50"
                        >
                          <td className="py-2 sm:py-3 px-2 sm:px-4 whitespace-nowrap text-xs sm:text-sm text-gray-900">
                            {(currentPage - 1) * itemsPerPage + index + 1}
                          </td>
                          <td className="py-2 sm:py-3 px-2 sm:px-4 whitespace-nowrap text-xs sm:text-sm text-gray-900">
                            {item.user?.name || "-"}
                          </td>
                          <td className="py-2 sm:py-3 px-2 sm:px-4 whitespace-nowrap text-xs sm:text-sm text-gray-900">
                            {item.mobil
                              ? `${item.mobil.merk} - ${item.mobil.no_polisi}`
                              : "-"}
                          </td>
                          <td className="py-2 sm:py-3 px-2 sm:px-4 whitespace-nowrap text-xs sm:text-sm text-gray-900">
                            {formatDate(item.borrowed_at_plan)}
                          </td>
                          <td className="py-2 sm:py-3 px-2 sm:px-4 whitespace-nowrap text-xs sm:text-sm text-gray-900">
                            {formatDate(item.returned_at_plan)}
                          </td>
                          <td className="py-2 sm:py-3 px-2 sm:px-4 whitespace-nowrap text-xs sm:text-sm text-gray-900">
                            <span
                              className={`px-2 py-1 rounded-full text-xs font-semibold ${
                                item.status?.toLowerCase() === "returned"
                                  ? "bg-[#E2FCF3] border border-[#8ADFC3] text-[#0EA976]"
                                  : item.is_late_return
                                  ? "bg-red-100 text-red-800"
                                  : "bg-[#FFF7D6] border border-[#FFDB00] text-[#FF9500]"
                              }`}
                            >
                              {item.status?.toLowerCase() === "returned"
                                ? "Returned"
                                : item.is_late_return
                                ? "Late"
                                : "Returned Pending"}
                            </span>
                          </td>
                          <td className="py-2 sm:py-3 px-2 sm:px-4 whitespace-nowrap text-sm font-medium">
                            <div className="flex space-x-2 items-center">
                              <button
                                onClick={() => handleViewReturnDetail(item)}
                                className="text-blue-600 hover:text-blue-900 p-1 cursor-pointer"
                                title="Detail"
                              >
                                <FaEye />
                              </button>
                              <button
                                disabled={true}
                                className="text-gray-400 p-1 cursor-not-allowed opacity-50"
                                title="Edit tidak tersedia untuk status ini"
                              >
                                <FaEdit />
                              </button>
                              <button
                                disabled={true}
                                className="text-gray-400 p-1 cursor-not-allowed opacity-50"
                                title="Hapus tidak tersedia untuk status ini"
                              >
                                <FaTrash />
                              </button>
                            </div>
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>

              {filteredData.length > 0 && (
                <div className="flex items-center justify-between mt-4 px-4 py-3 bg-white border-t border-gray-200">
                  <div className="flex items-center space-x-2">
                    <div className="text-sm text-gray-700">Menampilkan</div>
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
                    <div className="text-sm text-gray-700 flex">
                      dari{" "}
                      <div className="font-bold mr-1 ml-1">
                        {filteredData.length}
                      </div>{" "}
                      Data
                    </div>
                  </div>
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
                                className={`relative inline-flex items-center px-3 py-2 text-sm font-medium cursor-pointer ${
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
                                  className={`relative inline-flex items-center px-3 py-2 text-sm font-medium cursor-pointer ${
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
                                  className={`relative inline-flex items-center px-3 py-2 text-sm font-medium cursor-pointer ${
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
              )}
            </div>
          )}
        </div>
      </div>

      {/* Success Modal */}
      <ConfirmModal
        isOpen={showSuccessModal}
        onClose={() => setShowSuccessModal(false)}
        onConfirm={() => setShowSuccessModal(false)}
        title="Berhasil"
        message={successMessage}
        type="success"
        action="success"
        confirmText="Oke"
        showIcon={true}
      />
    </Layout>
  );
};

export default DashboardKordinator;
