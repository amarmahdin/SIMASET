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
  FaArrowLeft,
  FaEye,
  FaCheckCircle,
  FaClock,
  FaTimes,
  FaHistory,
  FaSearch,
  FaFilter,
  FaSort,
  FaChevronLeft,
  FaChevronRight,
  FaFileExcel,
  FaFilePdf,
  FaWallet,
  FaChevronDown,
} from "react-icons/fa";
import Layout from "./Layout";
import { formatDateIndonesia, formatDateTimeIndonesiaFull } from "../utils/dateFormat";
import { exportReimburseToExcel } from "../utils/exportToExcel";
import { exportToPdf } from "../utils/exportToPdf";
import { apiUrl } from "../utils/apiBase";

const ReimburseHistory = () => {
  const navigate = useNavigate();
  const location = useLocation();
  const { role } = useSelector((state) => state.auth);
  const [reimburses, setReimburses] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [searchQuery, setSearchQuery] = useState("");
  const [statusFilter, setStatusFilter] = useState("Semua");
  const [sourceFilter, setSourceFilter] = useState("Semua");
  const [currentPage, setCurrentPage] = useState(1);
  const [itemsPerPage, setItemsPerPage] = useState(5);
  const [sortField, setSortField] = useState(null);
  const [sortDirection, setSortDirection] = useState("asc");
  const [isDropdownOpen, setIsDropdownOpen] = useState(false);
  const [dropdownDirection, setDropdownDirection] = useState("below");
  const [isFilterDropdownOpen, setIsFilterDropdownOpen] = useState(false);
  const [isSourceDropdownOpen, setIsSourceDropdownOpen] = useState(false);
  const [isExportDropdownOpen, setIsExportDropdownOpen] = useState(false);
  const dropdownRef = useRef(null);
  const filterDropdownRef = useRef(null);
  const sourceDropdownRef = useRef(null);
  const exportDropdownRef = useRef(null);

  useEffect(() => {
    const handleClickOutside = (event) => {
      if (dropdownRef.current && !dropdownRef.current.contains(event.target)) {
        setIsDropdownOpen(false);
      }
      if (
        filterDropdownRef.current &&
        !filterDropdownRef.current.contains(event.target)
      ) {
        setIsFilterDropdownOpen(false);
      }
      if (
        sourceDropdownRef.current &&
        !sourceDropdownRef.current.contains(event.target)
      ) {
        setIsSourceDropdownOpen(false);
      }
      if (
        exportDropdownRef.current &&
        !exportDropdownRef.current.contains(event.target)
      ) {
        setIsExportDropdownOpen(false);
      }
    };

    if (isDropdownOpen || isFilterDropdownOpen || isSourceDropdownOpen || isExportDropdownOpen) {
      document.addEventListener("mousedown", handleClickOutside);
    } else {
      document.removeEventListener("mousedown", handleClickOutside);
    }

    return () => {
      document.removeEventListener("mousedown", handleClickOutside);
    };
  }, [isDropdownOpen, isFilterDropdownOpen, isSourceDropdownOpen, isExportDropdownOpen]);

  useEffect(() => {
    const handleFilterClickOutside = (event) => {
      if (
        filterDropdownRef.current &&
        !filterDropdownRef.current.contains(event.target)
      ) {
        setIsFilterDropdownOpen(false);
      }
    };

    if (isFilterDropdownOpen) {
      document.addEventListener("mousedown", handleFilterClickOutside);
    } else {
      document.removeEventListener("mousedown", handleFilterClickOutside);
    }

    return () => {
      document.removeEventListener("mousedown", handleFilterClickOutside);
    };
  }, [isFilterDropdownOpen]);

  const fetchReimburseHistory = useCallback(async () => {
    try {
      setLoading(true);
      setError(null);

      // Check if role has finance access (Finance, HRD, Superadmin, Administrator)
      const hasFinanceAccess = 
        role === "Finance" || 
        role === "Human Resource Development" || 
        role === "Superadmin" || 
        role === "Administrator";

      // Determine endpoint based on role
      let endpoint;
      if (role === "Driver") {
        endpoint = apiUrl("/driver/reimburses");
      } else if (hasFinanceAccess) {
        endpoint = apiUrl("/finance/reimburses?history=true");
      } else {
        endpoint = apiUrl("/employee/reimburses");
      }

      const response = await fetch(endpoint, {
        credentials: "include",
      });

      if (!response.ok) {
        throw new Error("Gagal mengambil data riwayat reimburse");
      }

      const data = await response.json();
      setReimburses(data.reimburses || data.data?.reimburses || []);
    } catch (err) {
      setError(err.message);
      console.error("Error fetching reimburse history:", err);
    } finally {
      setLoading(false);
    }
  }, [role]);

  useEffect(() => {
    fetchReimburseHistory();
  }, [fetchReimburseHistory]);

  const handleViewDetail = (reimburseUuid) => {
    navigate(`/reimburse/detail/${reimburseUuid}`, {
      state: {
        from: location.pathname,
      },
    });
  };

  const handleSearchChange = (e) => {
    setSearchQuery(e.target.value);
    setCurrentPage(1);
  };

  const handleStatusFilterChange = (value) => {
    setStatusFilter(value);
    setCurrentPage(1);
    setIsFilterDropdownOpen(false);
  };

  const handleToggleSourceDropdown = () => {
    setIsSourceDropdownOpen((prev) => !prev);
  };

  const handleSourceFilterChange = (value) => {
    setSourceFilter(value);
    setCurrentPage(1);
    setIsSourceDropdownOpen(false);
  };

  const handleToggleFilterDropdown = () => {
    setIsFilterDropdownOpen(!isFilterDropdownOpen);
  };

  const handleToggleDropdown = () => {
    if (!isDropdownOpen && dropdownRef.current) {
      const rect = dropdownRef.current.getBoundingClientRect();
      const spaceBelow = window.innerHeight - rect.bottom;
      const estimatedDropdownHeight = 200;
      setDropdownDirection(
        spaceBelow < estimatedDropdownHeight ? "above" : "below"
      );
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

  const handleExportExcel = () => {
    const filename = `reimburse-history-${(
      role || "user"
    ).toLowerCase()}-${new Date().toISOString().slice(0, 10)}.xlsx`;
    exportReimburseToExcel({
      data: filteredReimburses,
      filename,
      worksheetName: "Riwayat Reimburse",
    });
    setIsExportDropdownOpen(false);
  };

  const handleExportPdf = async () => {
    const filename = `reimburse-history-${(
      role || "user"
    ).toLowerCase()}-${new Date().toISOString().slice(0, 10)}.pdf`;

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

    const rows = filteredReimburses.map((item, idx) => {
      const driverName = item.driver_name || (item.trip && item.trip.driver?.name) || (item.driver && item.driver.name) || '-';
      const submitterName = item.submitter_name || driverName;
      const submitterRole = item.submitter_role || '-';
      const submitterDisplay = submitterName !== '-' && submitterRole !== '-' 
        ? `${submitterName} (${submitterRole})`
        : submitterName;
      
      const lokasiPengeluaran = item.fuel_station || item.expense_location || '-';
      
      const amount = parseFloat(item.amount || 0);
      const approvedAmount = parseFloat(item.approved_amount || 0);
      const selisih = item.status === 'approved' && approvedAmount > 0 && approvedAmount !== amount
        ? amount - approvedAmount
        : null;
      
      return {
        __no: idx + 1,
        'Mengajukan': submitterDisplay,
        'Diajukan': formatCurrency(item.amount),
        'Disetujui': item.status === 'approved' && approvedAmount > 0 ? formatCurrency(approvedAmount) : '-',
        'Selisih': selisih !== null ? formatCurrency(selisih) : '-',
        'Alasan': item.partial_approval_reason || '-',
        'Lokasi': lokasiPengeluaran,
      };
    });

    const columns = [
      { label: "No", key: "__no" },
      { label: "Mengajukan", key: "Mengajukan" },
      { label: "Diajukan", key: "Diajukan" },
      { label: "Disetujui", key: "Disetujui" },
      { label: "Selisih", key: "Selisih" },
      { label: "Alasan", key: "Alasan" },
      { label: "Lokasi", key: "Lokasi" },
    ];

    await exportToPdf({
      title: "Riwayat Reimburse",
      columns,
      data: rows,
      filename,
    });
    setIsExportDropdownOpen(false);
  };

  const filteredReimburses = useMemo(() => {
    let searchFiltered = reimburses.filter(
      (reimburse) =>
        reimburse.description
          ?.toLowerCase()
          .includes(searchQuery.toLowerCase()) ||
        reimburse.fuel_station
          ?.toLowerCase()
          .includes(searchQuery.toLowerCase()) ||
        reimburse.amount?.toString().includes(searchQuery)
    );

    if (statusFilter !== "Semua") {
      searchFiltered = searchFiltered.filter(
        (reimburse) =>
          reimburse.status?.toLowerCase() === statusFilter.toLowerCase()
      );
    }

    if (sourceFilter !== "Semua") {
      searchFiltered = searchFiltered.filter((reimburse) => {
        const type = (reimburse.source_type || "personal").toLowerCase();
        if (sourceFilter === "Uang Pribadi") return type === "personal";
        if (sourceFilter === "Kas Perusahaan") return type === "company_wallet";
        if (sourceFilter === "Advance") return type === "advance";
        return true;
      });
    }

    // Apply sorting
    if (sortField && sortField !== "no") {
      searchFiltered = [...searchFiltered].sort((a, b) => {
        let aValue = a[sortField] || "";
        let bValue = b[sortField] || "";

        if (sortField === "amount" || sortField === "approved_amount") {
          aValue = parseFloat(aValue) || 0;
          bValue = parseFloat(bValue) || 0;
        } else if (sortField === "date") {
          aValue = aValue ? new Date(aValue) : new Date(0);
          bValue = bValue ? new Date(bValue) : new Date(0);
        } else if (sortField === "source_type") {
          // Map source_type to sortable values
          const sourceOrder = { personal: 1, company_wallet: 2, advance: 3 };
          aValue = sourceOrder[aValue.toLowerCase()] || 0;
          bValue = sourceOrder[bValue.toLowerCase()] || 0;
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
    } else if (!sortField) {
      // Default: Sort by date DESC (newest first)
      searchFiltered = [...searchFiltered].sort((a, b) => {
        const dateA = new Date(a.date || a.created_at || 0);
        const dateB = new Date(b.date || b.created_at || 0);
        return dateB - dateA;
      });
    }

    if (sortField === "no") {
      if (sortDirection === "desc") {
        searchFiltered = [...searchFiltered].reverse();
      }
    }

    return searchFiltered;
  }, [
    reimburses,
    searchQuery,
    statusFilter,
    sourceFilter,
    sortField,
    sortDirection,
  ]);

  const totalPages = Math.ceil(filteredReimburses.length / itemsPerPage);

  const paginatedReimburses = useMemo(() => {
    const startIndex = (currentPage - 1) * itemsPerPage;
    return filteredReimburses.slice(startIndex, startIndex + itemsPerPage);
  }, [filteredReimburses, currentPage, itemsPerPage]);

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

  const getStatusBadge = (status) => {
    switch (status?.toLowerCase()) {
      case "approved":
        return (
          <span className="px-2 py-1 rounded-full text-xs font-semibold bg-[#E3F2FD] border border-[#90CAF9] text-[#1976D2]">
            Approved
          </span>
        );
      case "pending":
        return (
          <span className="px-2 py-1 rounded-full text-xs font-semibold bg-[#FFF3E6] border border-[#FFD6AD] text-[#FF8000]">
            Pending
          </span>
        );
      case "rejected":
        return (
          <span className="px-2 py-1 rounded-full text-xs font-semibold bg-[#FFE5E6] border border-[#FD8A8A] text-[#FF5656]">
            Rejected
          </span>
        );
      default:
        return (
          <span className="px-2 py-1 rounded-full text-xs font-semibold bg-gray-100 text-gray-800">
            {status || "-"}
          </span>
        );
    }
  };

  if (loading) {
    return (
      <Layout>
        <div className="bg-white rounded-[8px] min-h-screen">
          <div className="text-center py-8">
            <div className="inline-block animate-spin rounded-full h-8 w-8 border-b-2 border-[#2671D9]"></div>
            <p className="mt-2 text-gray-600">Memuat data...</p>
          </div>
        </div>
      </Layout>
    );
  }

  if (error) {
    return (
      <Layout>
        <div className="bg-white rounded-[8px] min-h-screen">
          <div className="bg-red-100 border border-red-400 text-red-700 px-4 py-3 rounded mb-4 m-4">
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
        <div className="flex">
          <div className="ml-4 mt-5 w-[6px] h-[28px] bg-[#1F5AAD]"></div>
          <h1 className="mt-5 font-bold text-xl text-[#333333] ml-1">
            Riwayat Reimburse
          </h1>
        </div>
        <h1 className="text-[#9C9C9C] ml-4 mt-1">
          {role === "Driver"
            ? "Riwayat Reimburse yang Diajukan"
            : "Riwayat Reimburse Perjalanan"}
        </h1>

        <div className="p-2 sm:p-4 mt-2">
          {/* Search and Filter */}
          <div className="mb-4 flex flex-col sm:flex-row sm:items-center sm:justify-between space-y-4 sm:space-y-0 sm:space-x-4">
            <div className="flex flex-col sm:flex-row sm:items-center space-y-4 sm:space-y-0 sm:space-x-4">
              <div className="relative">
                <FaSearch className="absolute left-3 top-1/2 transform -translate-y-1/2 text-gray-400" />
                <input
                  type="text"
                  placeholder="Cari reimburse..."
                  value={searchQuery}
                  onChange={handleSearchChange}
                  className="w-full sm:w-[200px] max-w-md pl-10 pr-4 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-[#2671D9] focus:border-transparent"
                />
              </div>
              <div className="relative" ref={filterDropdownRef}>
                <button
                  onClick={handleToggleFilterDropdown}
                  className="text-sm flex items-center px-3 py-[9px] border cursor-pointer border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-[#2671D9] focus:border-transparent bg-white w-full sm:w-auto"
                >
                  <FaFilter className="mr-1 text-[#2671D9] text-sm" />
                  {statusFilter === "Semua" ? "Status" : statusFilter}
                </button>
                {isFilterDropdownOpen && (
                  <div className="absolute left-0 mt-1 bg-white border border-gray-300 rounded-md shadow-lg z-10 w-full sm:w-auto">
                    {["Semua", "Pending", "Approved", "Rejected"].map(
                      (option) => (
                        <button
                          key={option}
                          onClick={() => handleStatusFilterChange(option)}
                          className={`w-full text-left px-3 py-2 text-sm hover:bg-[#2671D9] hover:text-white ${
                            option === statusFilter
                              ? "bg-[#2671D9] text-white"
                              : "text-gray-700"
                          }`}
                        >
                          {option}
                        </button>
                      )
                    )}
                  </div>
                )}
              </div>
              <div className="relative" ref={sourceDropdownRef}>
                <button
                  onClick={handleToggleSourceDropdown}
                  className="text-sm flex items-center px-3 py-[9px] border cursor-pointer border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-[#2671D9] focus:border-transparent bg-white w-full sm:w-auto"
                >
                  <FaWallet className="mr-1 text-[#2671D9] text-sm" />
                  {sourceFilter === "Semua" ? "Sumber Dana" : sourceFilter}
                </button>
                {isSourceDropdownOpen && (
                  <div className="absolute left-0 mt-1 bg-white border border-gray-300 rounded-md shadow-lg z-10 w-full sm:w-auto">
                    {["Semua", "Uang Pribadi", "Kas Perusahaan", "Advance"].map(
                      (option) => (
                        <button
                          key={option}
                          onClick={() => handleSourceFilterChange(option)}
                          className={`w-full text-left px-3 py-2 text-sm hover:bg-[#2671D9] hover:text-white ${
                            option === sourceFilter
                              ? "bg-[#2671D9] text-white"
                              : "text-gray-700"
                          }`}
                        >
                          {option}
                        </button>
                      )
                    )}
                  </div>
                )}
              </div>
            </div>
            <div className="flex items-center">
            <div className="relative" ref={exportDropdownRef}>
              <button
                onClick={() => setIsExportDropdownOpen(!isExportDropdownOpen)}
                className="flex items-center space-x-1 bg-[#E6F4EA] text-[#1B5E20] px-3 py-2 rounded text-sm font-semibold hover:bg-[#C8E6C9] transition-colors cursor-pointer"
              >
                <FaFileExcel className="text-base" />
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
            </div>
          </div>

          {/* Table */}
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
                        <FaSort className="ml-1" style={{ color: "#93B8EC" }} />
                      </button>
                    </th>
                    <th className="py-2 sm:py-3 px-2 sm:px-4 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                      MENGAJUKAN
                    </th>
                    <th className="py-2 sm:py-3 px-2 sm:px-4 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                      <button
                        onClick={() => handleSort("description")}
                        className="flex items-center hover:text-gray-700 cursor-pointer"
                      >
                        DESKRIPSI
                        <FaSort className="ml-1" style={{ color: "#93B8EC" }} />
                      </button>
                    </th>
                    <th className="py-2 sm:py-3 px-2 sm:px-4 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                      <button
                        onClick={() => handleSort("approved_amount")}
                        className="flex items-center hover:text-gray-700 cursor-pointer"
                      >
                        JUMLAH DISETUJUI
                        <FaSort className="ml-1" style={{ color: "#93B8EC" }} />
                      </button>
                    </th>
                    <th className="py-2 sm:py-3 px-2 sm:px-4 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                      <button
                        onClick={() => handleSort("status")}
                        className="flex items-center hover:text-gray-700 cursor-pointer"
                      >
                        STATUS
                        <FaSort className="ml-1" style={{ color: "#93B8EC" }} />
                      </button>
                    </th>
                    <th className="py-2 sm:py-3 px-2 sm:px-4 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                      <button
                        onClick={() => handleSort("source_type")}
                        className="flex items-center hover:text-gray-700 cursor-pointer"
                      >
                        SUMBER
                        <FaSort className="ml-1" style={{ color: "#93B8EC" }} />
                      </button>
                    </th>
                    <th className="py-2 sm:py-3 px-2 sm:px-4 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                      <button
                        onClick={() => handleSort("date")}
                        className="flex items-center hover:text-gray-700 cursor-pointer"
                      >
                        TANGGAL
                        <FaSort className="ml-1" style={{ color: "#93B8EC" }} />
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
                    paginatedReimburses.map((reimburse, index) => (
                      <tr
                        key={reimburse.uuid || index}
                        className="hover:bg-gray-50"
                      >
                        <td className="py-3 sm:py-4 px-2 sm:px-4 whitespace-nowrap text-xs sm:text-sm text-gray-900">
                          {(currentPage - 1) * itemsPerPage + index + 1}
                        </td>
                        <td className="py-3 sm:py-4 px-2 sm:px-4 whitespace-nowrap text-xs sm:text-sm text-gray-900">
                          {reimburse.submitter_name && reimburse.submitter_role ? (
                            <>
                              <span className="font-semibold">
                                {reimburse.submitter_name}
                              </span>
                              <span className="text-gray-500 text-xs ml-2">
                                ({reimburse.submitter_role})
                              </span>
                            </>
                          ) : (
                            "-"
                          )}
                        </td>
                        <td className="py-3 sm:py-4 px-2 sm:px-4 text-xs sm:text-sm text-gray-900">
                          <div>
                            <div className="font-medium">
                              {reimburse.description || "-"}
                            </div>
                            {reimburse.fuel_station && (
                              <div className="text-xs text-gray-500 mt-1">
                                Lokasi: {reimburse.fuel_station}
                              </div>
                            )}
                            {reimburse.trip?.mobil && (
                              <div className="text-xs text-gray-500 mt-1">
                                Mobil: {reimburse.trip.mobil.no_polisi || "-"}
                              </div>
                            )}
                          </div>
                        </td>
                        <td className="py-3 sm:py-4 px-2 sm:px-4 whitespace-nowrap text-xs sm:text-sm font-bold text-green-600">
                          {reimburse.status === "approved" &&
                          reimburse.approved_amount ? (
                            <>
                              Rp{" "}
                              {parseFloat(
                                reimburse.approved_amount
                              ).toLocaleString("id-ID", {
                                minimumFractionDigits: 0,
                                maximumFractionDigits: 0,
                              })}
                            </>
                          ) : (
                            <span className="text-gray-400">-</span>
                          )}
                        </td>
                        <td className="py-3 sm:py-4 px-2 sm:px-4 whitespace-nowrap">
                          {getStatusBadge(reimburse.status)}
                        </td>
                        <td className="py-3 sm:py-4 px-2 sm:px-4 whitespace-nowrap text-xs">
                          {(() => {
                            const type = (
                              reimburse.source_type || "personal"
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
                        <td className="py-3 sm:py-4 px-2 sm:px-4 whitespace-nowrap text-xs sm:text-sm text-gray-600">
                          {reimburse.date
                            ? formatDateIndonesia(reimburse.date)
                            : "-"}
                        </td>
                        <td className="py-3 sm:py-4 px-2 sm:px-4 whitespace-nowrap text-sm font-medium">
                          <button
                            onClick={() => handleViewDetail(reimburse.uuid)}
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

            {filteredReimburses.length > 0 && (
              <div className="flex items-center justify-between gap-3 mt-4 px-4 py-3 bg-white border-t border-gray-200">
                <div className="flex items-center space-x-2 flex-nowrap">
                  <div className="text-sm text-gray-700 flex items-center space-x-2">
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
                                onClick={() => handlePageChange(i + 1)}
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
                              onClick={() => handlePageChange(totalPages)}
                              className="hidden sm:inline-flex items-center px-3 py-2 text-sm font-medium text-gray-500 hover:bg-gray-50 rounded-r-md cursor-pointer"
                            >
                              {totalPages}
                            </button>
                          </>
                        ) : currentPage >= totalPages - 2 ? (
                          <>
                            <button
                              onClick={() => handlePageChange(1)}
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
                                  onClick={() => handlePageChange(page)}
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
                              onClick={() => handlePageChange(1)}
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
                                  onClick={() => handlePageChange(page)}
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
                              onClick={() => handlePageChange(totalPages)}
                              className="hidden sm:inline-flex items-center px-3 py-2 text-sm font-medium text-gray-500 hover:bg-gray-50 rounded-r-md cursor-pointer"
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
        </div>
      </div>
    </Layout>
  );
};

export default ReimburseHistory;
