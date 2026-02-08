import React, {
  useState,
  useEffect,
  useMemo,
  useRef,
  useCallback,
} from "react";
import { apiUrl, API_BASE } from "../utils/apiBase";
import { useNavigate, useLocation } from "react-router-dom";
import Layout from "./Layout";
import {
  FaEye,
  FaChevronLeft,
  FaChevronRight,
  FaSearch,
  FaFilter,
  FaSort,
  FaPlus,
  FaEdit,
  FaTrash,
  FaFileExcel,
  FaFilePdf,
  FaChevronDown,
} from "react-icons/fa";
import { useSelector } from "react-redux";
import { hasPermission } from "../utils/permissions";
import useSocket from "../hooks/useSocket";
import { exportDriverHistoryToExcel } from "../utils/exportToExcel";
import { exportToPdf } from "../utils/exportToPdf";

const RiwayatDriver = () => {
  const navigate = useNavigate();
  const location = useLocation();
  const { permissions, role, user } = useSelector((state) => state.auth);
  const [permintaans, setPermintaans] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  // WebSocket setup
  const userRole = role || "Driver";
  const userId = user?.uuid;
  const { socket } = useSocket(userRole, userId);
  const [searchQuery, setSearchQuery] = useState("");
  const [currentPage, setCurrentPage] = useState(1);
  const [itemsPerPage, setItemsPerPage] = useState(5);
  const [isDropdownOpen, setIsDropdownOpen] = useState(false);
  const [dropdownDirection, setDropdownDirection] = useState("below");
  const dropdownRef = useRef(null);

  const [sortField, setSortField] = useState(null);
  const [sortDirection, setSortDirection] = useState("asc");

  // State untuk filter tanggal dan export
  const [startDate, setStartDate] = useState("");
  const [endDate, setEndDate] = useState("");
  const [showDateFilter, setShowDateFilter] = useState(false);
  const [isExportDropdownOpen, setIsExportDropdownOpen] = useState(false);
  const exportDropdownRef = useRef(null);

  const fetchDriverHistory = useCallback(async () => {
    try {
      setLoading(true);
      const response = await fetch(
        apiUrl(`/driver/history/${userId}`),
        {
          credentials: "include",
        }
      );
      if (!response.ok) {
        throw new Error("Failed to fetch driver history");
      }
      const data = await response.json();
      const completedTrips = data.filter((item) =>
        ["returned", "completed", "finished"].includes(
          item.status?.toLowerCase()
        )
      );
      setPermintaans(completedTrips);
    } catch (err) {
      setError(err.message);
      console.error("Error fetching driver history:", err);
    } finally {
      setLoading(false);
    }
  }, [userId]);

  useEffect(() => {
    if (role === "Driver" && hasPermission(permissions, "view drivers", role)) {
      fetchDriverHistory();
    }
  }, [role, permissions, socket, fetchDriverHistory]);

  // WebSocket event listeners for real-time updates
  useEffect(() => {
    if (socket) {
      const handleNewRequest = () => {
        console.log("Received new-request event in RiwayatDriver");
        fetchDriverHistory();
      };

      const handleRequestUpdated = (data) => {
        console.log("Received request-updated event in RiwayatDriver:", data);
        fetchDriverHistory();
      };

      const handleRequestDeleted = () => {
        console.log("Received request-deleted event in RiwayatDriver");
        fetchDriverHistory();
      };

      const handleRequestRejected = (data) => {
        console.log("Received request-rejected event in RiwayatDriver:", data);
        fetchDriverHistory();
      };

      const handleReturnRequest = (data) => {
        console.log("Received return-request event in RiwayatDriver:", data);
        fetchDriverHistory();
      };

      const handleReturnApproved = (data) => {
        console.log("Received return-approved event in RiwayatDriver:", data);
        fetchDriverHistory();
      };

      socket.on("new-request", handleNewRequest);
      socket.on("request-updated", handleRequestUpdated);
      socket.on("request-deleted", handleRequestDeleted);
      socket.on("request-rejected", handleRequestRejected);
      socket.on("return-request", handleReturnRequest);
      socket.on("return-approved", handleReturnApproved);

      return () => {
        if (socket) {
          socket.off("new-request", handleNewRequest);
          socket.off("request-updated", handleRequestUpdated);
          socket.off("request-deleted", handleRequestDeleted);
          socket.off("request-rejected", handleRequestRejected);
          socket.off("return-request", handleReturnRequest);
          socket.off("return-approved", handleReturnApproved);
        }
      };
    }
  }, [socket, fetchDriverHistory]);

  useEffect(() => {
    const handleClickOutside = (event) => {
      if (dropdownRef.current && !dropdownRef.current.contains(event.target)) {
        setIsDropdownOpen(false);
      }
      if (exportDropdownRef.current && !exportDropdownRef.current.contains(event.target)) {
        setIsExportDropdownOpen(false);
      }
    };

    if (isDropdownOpen || isExportDropdownOpen) {
      document.addEventListener("mousedown", handleClickOutside);
    } else {
      document.removeEventListener("mousedown", handleClickOutside);
    }

    return () => {
      document.removeEventListener("mousedown", handleClickOutside);
    };
  }, [isDropdownOpen, isExportDropdownOpen]);

  const filteredPermintaans = useMemo(() => {
    let searchFiltered = permintaans.filter(
      (item) =>
        item.user?.name?.toLowerCase().includes(searchQuery.toLowerCase()) ||
        item.mobil?.no_polisi
          ?.toLowerCase()
          .includes(searchQuery.toLowerCase()) ||
        item.status?.toLowerCase().includes(searchQuery.toLowerCase()) ||
        item.purpose?.toLowerCase().includes(searchQuery.toLowerCase()) ||
        item.destination?.toLowerCase().includes(searchQuery.toLowerCase())
    );

    // Filter berdasarkan tanggal (borrowed_at atau created_at)
    if (startDate) {
      const start = new Date(startDate);
      start.setHours(0, 0, 0, 0);
      searchFiltered = searchFiltered.filter((item) => {
        const itemDate = new Date(item.borrowed_at || item.created_at);
        return itemDate >= start;
      });
    }

    if (endDate) {
      const end = new Date(endDate);
      end.setHours(23, 59, 59, 999);
      searchFiltered = searchFiltered.filter((item) => {
        const itemDate = new Date(item.borrowed_at || item.created_at);
        return itemDate <= end;
      });
    }

    // Apply sorting
    if (sortField && sortField !== "no") {
      searchFiltered = [...searchFiltered].sort((a, b) => {
        let aValue = a[sortField] || "";
        let bValue = b[sortField] || "";

        // Handle different data types
        if (
          sortField === "borrowed_at_plan" ||
          sortField === "returned_at_plan" ||
          sortField === "borrowed_at" ||
          sortField === "returned_at"
        ) {
          aValue = new Date(aValue);
          bValue = new Date(bValue);
        } else {
          aValue = aValue.toString().toLowerCase();
          bValue = bValue.toString().toLowerCase();
        }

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
  }, [permintaans, searchQuery, sortField, sortDirection, startDate, endDate]);

  const totalPages = Math.ceil(filteredPermintaans.length / itemsPerPage);

  const paginatedPermintaans = useMemo(() => {
    const startIndex = (currentPage - 1) * itemsPerPage;
    return filteredPermintaans.slice(startIndex, startIndex + itemsPerPage);
  }, [filteredPermintaans, currentPage, itemsPerPage]);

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

  const handleDetail = (uuid) => {
    navigate(`/permintaan/detail/${uuid}`, {
      state: { from: location.pathname },
    });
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

  // Format date untuk export
  const formatDateForExport = (dateString) => {
    if (!dateString) return "-";
    const date = new Date(dateString);
    if (Number.isNaN(date.getTime())) return "-";
    return date.toLocaleString("id-ID", {
      day: "2-digit",
      month: "long",
      year: "numeric",
      hour: "2-digit",
      minute: "2-digit",
    });
  };

  const formatStatusForExport = (status) => {
    if (!status) return "-";
    const statusLower = status.toLowerCase();
    if (statusLower === "pending") return "Pending";
    if (statusLower === "approved") return "Approved";
    if (statusLower === "borrowed") return "Borrowed";
    if (statusLower === "returned") return "Returned";
    if (statusLower === "return_pending") return "Return Pending";
    if (statusLower === "rejected") return "Rejected";
    return status.toUpperCase();
  };

  const handleExportExcel = () => {
    const filename = `riwayat-driver-${new Date().toISOString().slice(0, 10)}.xlsx`;
    exportDriverHistoryToExcel({
      data: filteredPermintaans,
      filename,
      worksheetName: "Riwayat Driver",
    });
    setIsExportDropdownOpen(false);
  };

  const handleExportPdf = async () => {
    const filename = `riwayat-driver-${new Date().toISOString().slice(0, 10)}.pdf`;

    const rows = filteredPermintaans.map((item) => ({
      __no: item.uuid, // placeholder untuk nomor
      peminjam: item.user?.name || "-",
      nomor_polisi: item.mobil?.no_polisi || "-",
      tujuan: item.destination || item.purpose || "-",
      tanggal_pinjam: formatDateForExport(item.borrowed_at),
      tanggal_kembali: formatDateForExport(item.returned_at),
      status: formatStatusForExport(item.status),
    }));

    const columns = [
      { label: "No", key: "__no" },
      { label: "Peminjam", key: "peminjam" },
      { label: "Nomor Polisi", key: "nomor_polisi" },
      { label: "Tujuan", key: "tujuan" },
      { label: "Tanggal Pinjam", key: "tanggal_pinjam" },
      { label: "Tanggal Kembali", key: "tanggal_kembali" },
      { label: "Status", key: "status" },
    ];

    await exportToPdf({
      title: "Laporan Riwayat Driver",
      columns,
      data: rows,
      filename,
    });
    setIsExportDropdownOpen(false);
  };

  if (
    !(role === "Driver" && hasPermission(permissions, "view drivers", role))
  ) {
    return (
      <Layout>
        <div className="bg-white rounded-[8px] min-h-screen flex items-center justify-center">
          <div className="text-center">
            <h1 className="text-2xl font-bold text-gray-800 mb-4">
              Akses Ditolak
            </h1>
            <p className="text-gray-600">
              Anda tidak memiliki izin untuk melihat riwayat perjalanan.
            </p>
          </div>
        </div>
      </Layout>
    );
  }

  return (
    <Layout>
      <div className="bg-white rounded-[8px] min-h-screen">
        <div className="flex">
          <div className="ml-4 mt-5 w-[6px] h-[28px] bg-[#1F5AAD]"></div>
          <h1 className="mt-5 font-bold text-xl text-[#333333] ml-1">
            Riwayat Driver
          </h1>
        </div>
        <h1 className="text-[#9C9C9C] ml-4 mt-1">
          Riwayat Perjalanan yang Pernah Dikemudikan
        </h1>

        <div className="p-4 mt-2">
          <div className="mb-4 flex flex-col sm:flex-row sm:items-center space-y-4 sm:space-y-0">
            <div className="flex flex-col sm:flex-row sm:items-center space-y-4 sm:space-y-0 sm:space-x-4 flex-1">
              <div className="relative">
                <FaSearch className="absolute left-3 top-1/2 transform -translate-y-1/2 text-gray-400" />
                <input
                  type="text"
                  placeholder="Cari riwayat perjalanan..."
                  value={searchQuery}
                  onChange={handleSearchChange}
                  className="w-full sm:w-[200px] max-w-md pl-10 pr-4 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-[#2671D9] focus:border-transparent"
                />
              </div>
              <div className="relative">
                <button
                  onClick={() => setShowDateFilter(!showDateFilter)}
                  className="text-sm flex items-center px-3 py-[9px] border cursor-pointer border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-[#2671D9] focus:border-transparent bg-white w-full sm:w-auto"
                >
                  <FaFilter className="mr-1 text-[#2671D9] text-sm" />
                  Filter Tanggal
                </button>
              </div>
              {showDateFilter && (
                <div className="flex flex-col sm:flex-row sm:items-center space-y-2 sm:space-y-0 sm:space-x-2">
                  <input
                    type="date"
                    value={startDate}
                    onChange={(e) => setStartDate(e.target.value)}
                    className="text-sm px-3 py-[9px] border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-[#2671D9] focus:border-transparent bg-white w-full sm:w-auto"
                    placeholder="Dari Tanggal"
                  />
                  <span className="text-gray-500 hidden sm:inline">-</span>
                  <input
                    type="date"
                    value={endDate}
                    onChange={(e) => setEndDate(e.target.value)}
                    className="text-sm px-3 py-[9px] border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-[#2671D9] focus:border-transparent bg-white w-full sm:w-auto"
                    placeholder="Sampai Tanggal"
                  />
                  {(startDate || endDate) && (
                    <button
                      onClick={() => {
                        setStartDate("");
                        setEndDate("");
                      }}
                      className="text-sm px-3 py-[9px] text-red-600 hover:text-red-800 cursor-pointer"
                      title="Hapus Filter Tanggal"
                    >
                      ✕
                    </button>
                  )}
                </div>
              )}
            </div>
            <div className="relative" ref={exportDropdownRef}>
              <button
                onClick={() => setIsExportDropdownOpen(!isExportDropdownOpen)}
                className="bg-[#2671D9] hover:bg-[#1F5AAD] text-white text-sm font-semibold px-4 py-2 rounded-lg flex items-center justify-center cursor-pointer"
              >
                <FaFileExcel className="mr-2" />
                Export
                <FaChevronDown className="ml-2 text-xs" />
              </button>
              {isExportDropdownOpen && (
                <div className="absolute right-0 mt-1 bg-white border border-gray-300 rounded-md shadow-lg z-20 min-w-[150px]">
                  <button
                    onClick={handleExportExcel}
                    className="w-full text-left px-4 py-2 text-sm text-gray-700 hover:bg-gray-100 flex items-center"
                  >
                    <FaFileExcel className="mr-2 text-green-600" />
                    Export Excel
                  </button>
                  <button
                    onClick={handleExportPdf}
                    className="w-full text-left px-4 py-2 text-sm text-gray-700 hover:bg-gray-100 flex items-center"
                  >
                    <FaFilePdf className="mr-2 text-red-600" />
                    Export PDF
                  </button>
                </div>
              )}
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
                          onClick={() => handleSort("peminjam")}
                          className="flex items-center hover:text-gray-700 cursor-pointer"
                        >
                          PEMINJAM
                          <FaSort
                            className="ml-1"
                            style={{ color: "#93B8EC" }}
                          />
                        </button>
                      </th>
                      <th className="py-2 sm:py-3 px-2 sm:px-4 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                        <button
                          onClick={() => handleSort("no_polisi")}
                          className="flex items-center hover:text-gray-700 cursor-pointer"
                        >
                          NOMOR POLISI
                          <FaSort
                            className="ml-1"
                            style={{ color: "#93B8EC" }}
                          />
                        </button>
                      </th>
                      <th className="py-2 sm:py-3 px-2 sm:px-4 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                        <button
                          onClick={() => handleSort("destination")}
                          className="flex items-center hover:text-gray-700 cursor-pointer"
                        >
                          TUJUAN
                          <FaSort
                            className="ml-1"
                            style={{ color: "#93B8EC" }}
                          />
                        </button>
                      </th>
                      <th className="py-2 sm:py-3 px-2 sm:px-4 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                        <button
                          onClick={() => handleSort("borrowed_at")}
                          className="flex items-center hover:text-gray-700 cursor-pointer"
                        >
                          TANGGAL PINJAM
                          <FaSort
                            className="ml-1"
                            style={{ color: "#93B8EC" }}
                          />
                        </button>
                      </th>
                      <th className="py-2 sm:py-3 px-2 sm:px-4 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                        <button
                          onClick={() => handleSort("returned_at")}
                          className="flex items-center hover:text-gray-700 cursor-pointer"
                        >
                          TANGGAL KEMBALI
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
                    {paginatedPermintaans.map((item, index) => (
                      <tr
                        key={item.id || `permintaan-${index}`}
                        className="hover:bg-gray-50"
                      >
                        <td className="py-3 sm:py-4 px-2 sm:px-4 whitespace-nowrap text-xs sm:text-sm text-gray-900">
                          {(currentPage - 1) * itemsPerPage + index + 1}
                        </td>
                        <td className="py-3 sm:py-4 px-2 sm:px-4 whitespace-nowrap text-xs sm:text-sm text-gray-900">
                          {item.user?.name || "-"}
                        </td>
                        <td className="py-3 sm:py-4 px-2 sm:px-4 whitespace-nowrap text-xs sm:text-sm text-gray-900">
                          {item.mobil?.no_polisi || "-"}
                        </td>
                        <td className="py-3 sm:py-4 px-2 sm:px-4 whitespace-nowrap text-xs sm:text-sm text-gray-900">
                          {item.destination || item.purpose || "-"}
                        </td>
                        <td className="py-3 sm:py-4 px-2 sm:px-4 whitespace-nowrap text-xs sm:text-sm text-gray-900">
                          {item.borrowed_at
                            ? new Date(item.borrowed_at).toLocaleDateString(
                                "id-ID",
                                {
                                  day: "numeric",
                                  month: "long",
                                  year: "numeric",
                                }
                              ) +
                              " (" +
                              new Date(item.borrowed_at).toLocaleTimeString(
                                "id-ID",
                                {
                                  hour: "2-digit",
                                  minute: "2-digit",
                                }
                              ) +
                              ")"
                            : item.borrowed_at_plan
                            ? new Date(
                                item.borrowed_at_plan
                              ).toLocaleDateString("id-ID", {
                                day: "numeric",
                                month: "long",
                                year: "numeric",
                              }) +
                              " (" +
                              new Date(
                                item.borrowed_at_plan
                              ).toLocaleTimeString("id-ID", {
                                hour: "2-digit",
                                minute: "2-digit",
                              }) +
                              ")"
                            : "-"}
                        </td>
                        <td className="py-3 sm:py-4 px-2 sm:px-4 whitespace-nowrap text-xs sm:text-sm text-gray-900">
                          {item.returned_at
                            ? new Date(item.returned_at).toLocaleDateString(
                                "id-ID",
                                {
                                  day: "numeric",
                                  month: "long",
                                  year: "numeric",
                                }
                              ) +
                              " (" +
                              new Date(item.returned_at).toLocaleTimeString(
                                "id-ID",
                                {
                                  hour: "2-digit",
                                  minute: "2-digit",
                                }
                              ) +
                              ")"
                            : item.returned_at_plan
                            ? new Date(
                                item.returned_at_plan
                              ).toLocaleDateString("id-ID", {
                                day: "numeric",
                                month: "long",
                                year: "numeric",
                              }) +
                              " (" +
                              new Date(
                                item.returned_at_plan
                              ).toLocaleTimeString("id-ID", {
                                hour: "2-digit",
                                minute: "2-digit",
                              }) +
                              ")"
                            : "-"}
                        </td>
                        <td className="py-3 sm:py-4 px-2 sm:px-4 whitespace-nowrap text-xs sm:text-sm text-gray-900">
                          <span
                            className={`px-2 py-1 rounded-full text-xs font-semibold ${
                              item.status?.toLowerCase() === "returned"
                                ? "bg-[#E2FCF3] border border-[#8ADFC3] text-[#0EA976]"
                                : item.status?.toLowerCase() === "completed"
                                ? "bg-[#E2FCF3] border border-[#8ADFC3] text-[#0EA976]"
                                : item.status?.toLowerCase() === "finished"
                                ? "bg-[#E2FCF3] border border-[#8ADFC3] text-[#0EA976]"
                                : "bg-gray-100 text-gray-800"
                            }`}
                          >
                            {item.status?.toLowerCase() === "returned"
                              ? "Returned"
                              : item.status?.toLowerCase() === "completed"
                              ? "Completed"
                              : item.status?.toLowerCase() === "finished"
                              ? "Finished"
                              : item.status || "-"}
                          </span>
                        </td>
                        <td className="py-3 sm:py-4 px-2 sm:px-4 whitespace-nowrap text-xs sm:text-sm text-gray-900">
                          {(hasPermission(
                            permissions,
                            "detail request",
                            role
                          ) ||
                            role === "Driver") && (
                            <button
                              onClick={() => handleDetail(item.uuid)}
                              className="text-blue-600 hover:text-blue-900 p-1 cursor-pointer"
                              title="Detail"
                            >
                              <FaEye />
                            </button>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              {filteredPermintaans.length > 0 && (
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
                        {filteredPermintaans.length}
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

          {!loading && !error && filteredPermintaans.length === 0 && (
            <div className="text-center py-8 text-gray-500">
              {searchQuery
                ? "Tidak ada riwayat perjalanan yang cocok dengan pencarian"
                : "Tidak ada riwayat perjalanan"}
            </div>
          )}
        </div>
      </div>
    </Layout>
  );
};

export default RiwayatDriver;
