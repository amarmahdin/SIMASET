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
  FaEye,
  FaWallet,
  FaSearch,
  FaFilter,
  FaSort,
  FaChevronLeft,
  FaChevronRight,
  FaFileExcel,
  FaFilePdf,
  FaChevronDown,
  FaArrowUp,
  FaArrowDown,
  FaMinus,
} from "react-icons/fa";
import Layout from "./Layout";
import {
  formatDateIndonesia,
  formatDateTimeIndonesiaFull,
} from "../utils/dateFormat";
import { exportToPdf } from "../utils/exportToPdf";
import { apiUrl } from "../utils/apiBase";

const WalletHistory = () => {
  const navigate = useNavigate();
  const location = useLocation();
  const { role } = useSelector((state) => state.auth);
  const [transactions, setTransactions] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [searchQuery, setSearchQuery] = useState("");
  const [typeFilter, setTypeFilter] = useState("Semua");
  const [currentPage, setCurrentPage] = useState(1);
  const [itemsPerPage, setItemsPerPage] = useState(5);
  const [sortField, setSortField] = useState(null);
  const [sortDirection, setSortDirection] = useState("asc");
  const [isDropdownOpen, setIsDropdownOpen] = useState(false);
  const [dropdownDirection, setDropdownDirection] = useState("below");
  const [isFilterDropdownOpen, setIsFilterDropdownOpen] = useState(false);
  const [isExportDropdownOpen, setIsExportDropdownOpen] = useState(false);
  const dropdownRef = useRef(null);
  const filterDropdownRef = useRef(null);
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
        exportDropdownRef.current &&
        !exportDropdownRef.current.contains(event.target)
      ) {
        setIsExportDropdownOpen(false);
      }
    };

    if (isDropdownOpen || isFilterDropdownOpen || isExportDropdownOpen) {
      document.addEventListener("mousedown", handleClickOutside);
    } else {
      document.removeEventListener("mousedown", handleClickOutside);
    }

    return () => {
      document.removeEventListener("mousedown", handleClickOutside);
    };
  }, [isDropdownOpen, isFilterDropdownOpen, isExportDropdownOpen]);

  const fetchWalletHistory = useCallback(async () => {
    try {
      setLoading(true);
      setError(null);

      // Check if role has finance access (Finance, HRD, Superadmin, Administrator)
      const hasFinanceAccess = 
        role === "Finance" || 
        role === "Human Resource Development" || 
        role === "Superadmin" || 
        role === "Administrator";

      // Use different endpoint for Finance/Admin and others
      const endpoint = hasFinanceAccess
        ? apiUrl("/finance/wallet/transactions")
        : apiUrl("/wallet");

      const response = await fetch(endpoint, {
        credentials: "include",
      });

      if (!response.ok) {
        throw new Error("Gagal mengambil data riwayat wallet");
      }

      const data = await response.json();
      if (data.success) {
        if (hasFinanceAccess) {
          setTransactions(data.data || []);
        } else {
          setTransactions(data.data?.transactions || []);
        }
      } else {
        throw new Error(data.message || "Gagal mengambil data riwayat wallet");
      }
    } catch (err) {
      setError(err.message);
      console.error("Error fetching wallet history:", err);
    } finally {
      setLoading(false);
    }
  }, [role]);

  useEffect(() => {
    fetchWalletHistory();
  }, [fetchWalletHistory]);

  const formatCurrency = (amount) => {
    return new Intl.NumberFormat("id-ID", {
      style: "currency",
      currency: "IDR",
      minimumFractionDigits: 0,
    }).format(amount);
  };

  const getTransactionTypeLabel = (type) => {
    const labels = {
      topup: "Top Up",
      spend: "Penggunaan",
      adjustment: "Penyesuaian",
      advance_release: "Advance",
      advance_settlement: "Penyelesaian Advance",
    };
    return labels[type] || type;
  };

  const getTransactionTypeColor = (type) => {
    const colors = {
      topup: "text-[#1976D2] bg-[#E3F2FD] border border-[#90CAF9]",
      spend: "text-red-600 bg-red-50 border border-red-200",
      adjustment: "text-blue-600 bg-blue-50 border border-blue-200",
      advance_release: "text-[#FF8000] bg-[#FFF3E6] border border-[#FFD6AD]",
      advance_settlement:
        "text-orange-600 bg-orange-50 border border-orange-200",
    };
    return colors[type] || "text-gray-600 bg-gray-50 border border-gray-200";
  };

  const handleSearchChange = (e) => {
    setSearchQuery(e.target.value);
    setCurrentPage(1);
  };

  const handleTypeFilterChange = (value) => {
    setTypeFilter(value);
    setCurrentPage(1);
    setIsFilterDropdownOpen(false);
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

  const handleViewDetail = (transactionId) => {
    // Show detail for topup transactions
    const transaction = transactions.find((t) => t.id === transactionId);
    if (transaction && transaction.transaction_type === "topup") {
      navigate(`/wallet/topup/detail/${transactionId}`, {
        state: {
          from: location.pathname,
        },
      });
    }
  };

  const handleViewAdvanceDetail = (referenceId) => {
    // Navigate to advance detail page
    if (referenceId) {
      navigate(`/advance/detail/${referenceId}`, {
        state: {
          from: location.pathname,
        },
      });
    }
  };

  const handleViewGeneralExpenseDetail = (expenseUuid) => {
    if (expenseUuid) {
      navigate(`/wallet/expense/detail/${expenseUuid}`, {
        state: {
          from: location.pathname,
        },
      });
    }
  };

  const handleExportExcel = () => {
    // Simple export to CSV for now
    const headers = [
      "Tanggal",
      "Tipe",
      "Jumlah",
      "Saldo Setelah",
      "Keterangan",
    ];
    const rows = filteredTransactions.map((t) => [
      formatDateTimeIndonesiaFull(t.created_at),
      getTransactionTypeLabel(t.transaction_type),
      formatCurrency(t.amount),
      formatCurrency(t.balance_after),
      t.description || "-",
    ]);

    const csvContent = [
      headers.join(","),
      ...rows.map((row) => row.map((cell) => `"${cell}"`).join(",")),
    ].join("\n");

    const blob = new Blob(["\ufeff" + csvContent], {
      type: "text/csv;charset=utf-8;",
    });
    const link = document.createElement("a");
    const url = URL.createObjectURL(blob);
    link.setAttribute("href", url);
    link.setAttribute(
      "download",
      `riwayat-wallet-${new Date().toISOString().slice(0, 10)}.csv`
    );
    link.style.visibility = "hidden";
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  const handleExportPdf = async () => {
    const rows = filteredTransactions.map((t, idx) => ({
      __no: idx + 1,
      date: formatDateTimeIndonesiaFull(t.created_at),
      type: getTransactionTypeLabel(t.transaction_type),
      amount: formatCurrency(t.amount),
      balance_after: formatCurrency(t.balance_after),
      description: t.description || "-",
      employee:
        (role === "Finance" || 
         role === "Human Resource Development" || 
         role === "Superadmin" || 
         role === "Administrator") &&
        t.wallet?.user?.name
          ? t.wallet.user.name
          : "-",
    }));

    const columns = [
      { label: "No", key: "__no" },
      { label: "Tanggal", key: "date" },
      { label: "Tipe", key: "type" },
      { label: "Jumlah", key: "amount" },
      { label: "Saldo Setelah", key: "balance_after" },
      { label: "Keterangan", key: "description" },
      { label: "Mengajukan", key: "employee" },
    ];

    await exportToPdf({
      title: "Riwayat Wallet",
      columns,
      data: rows,
      filename: `riwayat-wallet-${new Date().toISOString().slice(0, 10)}.pdf`,
    });
    setIsExportDropdownOpen(false);
  };

  const filteredTransactions = useMemo(() => {
    let filtered = [...transactions];

    // Search filter
    if (searchQuery) {
      const query = searchQuery.toLowerCase();
      filtered = filtered.filter((t) => {
        const description = (t.description || "").toLowerCase();
        const type = getTransactionTypeLabel(t.transaction_type).toLowerCase();
        const amount = formatCurrency(t.amount).toLowerCase();
        // For Finance/Admin, also search by employee name
        const hasFinanceAccess = 
          role === "Finance" || 
          role === "Human Resource Development" || 
          role === "Superadmin" || 
          role === "Administrator";
        const employeeName =
          hasFinanceAccess && t.wallet?.user?.name
            ? t.wallet.user.name.toLowerCase()
            : "";
        const employeeNip =
          hasFinanceAccess && t.wallet?.user?.nip
            ? t.wallet.user.nip.toLowerCase()
            : "";
        return (
          description.includes(query) ||
          type.includes(query) ||
          amount.includes(query) ||
          employeeName.includes(query) ||
          employeeNip.includes(query)
        );
      });
    }

    // Type filter
    if (typeFilter !== "Semua") {
      filtered = filtered.filter((t) => {
        if (typeFilter === "Top Up") return t.transaction_type === "topup";
        if (typeFilter === "Advance")
          return (
            t.transaction_type === "advance_release" ||
            t.transaction_type === "advance_settlement"
          );
        if (typeFilter === "Pengeluaran Umum")
          return t.reference_type === "general_expense";
        return true;
      });
    }

    // Apply sorting
    if (sortField && sortField !== "no") {
      filtered = [...filtered].sort((a, b) => {
        let aValue = a[sortField] || "";
        let bValue = b[sortField] || "";

        if (sortField === "amount" || sortField === "balance_after") {
          aValue = parseFloat(aValue) || 0;
          bValue = parseFloat(bValue) || 0;
        } else if (sortField === "created_at") {
          aValue = aValue ? new Date(aValue) : new Date(0);
          bValue = bValue ? new Date(bValue) : new Date(0);
        } else if (sortField === "transaction_type") {
          aValue = getTransactionTypeLabel(aValue || "").toLowerCase();
          bValue = getTransactionTypeLabel(bValue || "").toLowerCase();
        } else if (sortField === "employee") {
          aValue = (a.wallet?.user?.name || "").toLowerCase();
          bValue = (b.wallet?.user?.name || "").toLowerCase();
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
      // Default: Sort by created_at DESC (newest first)
      filtered = [...filtered].sort((a, b) => {
        const dateA = new Date(a.created_at || 0);
        const dateB = new Date(b.created_at || 0);
        return dateB - dateA;
      });
    }

    if (sortField === "no") {
      if (sortDirection === "desc") {
        filtered = [...filtered].reverse();
      }
    }

    return filtered;
  }, [transactions, searchQuery, typeFilter, sortField, sortDirection, role]);

  const totalPages = Math.ceil(filteredTransactions.length / itemsPerPage);

  const paginatedTransactions = useMemo(() => {
    const startIndex = (currentPage - 1) * itemsPerPage;
    return filteredTransactions.slice(startIndex, startIndex + itemsPerPage);
  }, [filteredTransactions, currentPage, itemsPerPage]);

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
        <div className="flex items-center justify-between">
          <div className="flex">
            <div className="ml-4 mt-5 w-[6px] h-[28px] bg-[#1F5AAD]"></div>
            <h1 className="mt-5 font-bold text-xl text-[#333333] ml-1">
              Riwayat Transaksi Wallet
            </h1>
          </div>
        </div>
        <h1 className="text-[#9C9C9C] ml-4 mt-1">Riwayat Transaksi</h1>

        <div className="p-2 sm:p-4 mt-2">
          {/* Search and Filter */}
          <div className="mb-4 flex flex-col sm:flex-row sm:items-center sm:justify-between space-y-4 sm:space-y-0 sm:space-x-4">
            <div className="flex flex-col sm:flex-row sm:items-center space-y-4 sm:space-y-0 sm:space-x-4">
              <div className="relative">
                <FaSearch className="absolute left-3 top-1/2 transform -translate-y-1/2 text-gray-400" />
                <input
                  type="text"
                  placeholder="Cari transaksi..."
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
                  {typeFilter === "Semua" ? "Tipe Transaksi" : typeFilter}
                </button>
                {isFilterDropdownOpen && (
                  <div className="absolute left-0 mt-1 bg-white border border-gray-300 rounded-md shadow-lg z-10 w-full sm:w-auto">
                    {["Semua", "Top Up", "Advance", "Pengeluaran Umum"].map(
                      (option) => (
                        <button
                          key={option}
                          onClick={() => handleTypeFilterChange(option)}
                          className={`w-full text-left px-3 py-2 text-sm hover:bg-[#2671D9] hover:text-white ${
                            option === typeFilter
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
            <div className="flex items-center gap-2">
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
                      <button
                        onClick={() => handleSort("created_at")}
                        className="flex items-center hover:text-gray-700 cursor-pointer"
                      >
                        TANGGAL
                        <FaSort className="ml-1" style={{ color: "#93B8EC" }} />
                      </button>
                    </th>
                    {(role === "Finance" || 
                      role === "Human Resource Development" || 
                      role === "Superadmin" || 
                      role === "Administrator") && (
                      <th className="py-2 sm:py-3 px-2 sm:px-4 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                        <button
                          onClick={() => handleSort("employee")}
                          className="flex items-center hover:text-gray-700 cursor-pointer"
                        >
                          USER
                          <FaSort
                            className="ml-1"
                            style={{ color: "#93B8EC" }}
                          />
                        </button>
                      </th>
                    )}
                    <th className="py-2 sm:py-3 px-2 sm:px-4 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                      <button
                        onClick={() => handleSort("transaction_type")}
                        className="flex items-center hover:text-gray-700 cursor-pointer"
                      >
                        TIPE
                        <FaSort className="ml-1" style={{ color: "#93B8EC" }} />
                      </button>
                    </th>
                    <th className="py-2 sm:py-3 px-2 sm:px-4 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                      <button
                        onClick={() => handleSort("amount")}
                        className="flex items-center hover:text-gray-700 cursor-pointer"
                      >
                        JUMLAH
                        <FaSort className="ml-1" style={{ color: "#93B8EC" }} />
                      </button>
                    </th>
                    <th className="py-2 sm:py-3 px-2 sm:px-4 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                      <button
                        onClick={() => handleSort("balance_after")}
                        className="flex items-center hover:text-gray-700 cursor-pointer"
                      >
                        SALDO SETELAH
                        <FaSort className="ml-1" style={{ color: "#93B8EC" }} />
                      </button>
                    </th>
                    <th className="py-2 sm:py-3 px-2 sm:px-4 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                      <button
                        onClick={() => handleSort("description")}
                        className="flex items-center hover:text-gray-700 cursor-pointer"
                      >
                        KETERANGAN
                        <FaSort className="ml-1" style={{ color: "#93B8EC" }} />
                      </button>
                    </th>
                    <th className="py-2 sm:py-3 px-2 sm:px-4 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                      AKSI
                    </th>
                  </tr>
                </thead>
                <tbody className="bg-white divide-y divide-gray-200">
                  {paginatedTransactions.length === 0 ? (
                    <tr>
                      <td
                        colSpan={(role === "Finance" || 
                                  role === "Human Resource Development" || 
                                  role === "Superadmin" || 
                                  role === "Administrator") ? 8 : 7}
                        className="py-8 text-center text-gray-500"
                      >
                        Tidak Ada Data
                      </td>
                    </tr>
                  ) : (
                    paginatedTransactions.map((transaction, index) => {
                      const isGeneralExpense =
                        transaction.reference_type === "general_expense";
                      // Transaksi yang menambah saldo: topup dan advance_release
                      const isTopUp =
                        transaction.transaction_type === "topup" ||
                        transaction.transaction_type === "advance_release";
                      // Transaksi yang mengurangi saldo: spend, advance_settlement
                      const isSpend =
                        transaction.transaction_type === "spend" ||
                        transaction.transaction_type === "advance_settlement";
                      const typeLabel = isGeneralExpense
                        ? "Pengeluaran Umum"
                        : getTransactionTypeLabel(transaction.transaction_type);
                      const typeColor = isGeneralExpense
                        ? "text-[#FF5656] bg-[#FFE5E6] border border-[#FD8A8A]"
                        : getTransactionTypeColor(transaction.transaction_type);

                      // Get sourceType from metadata or generalExpense
                      const sourceType = isGeneralExpense
                        ? transaction.metadata?.sourceType ||
                          transaction.generalExpense?.source_type
                        : null;
                      return (
                        <tr
                          key={transaction.id || index}
                          className="hover:bg-gray-50"
                        >
                          <td className="py-3 sm:py-4 px-2 sm:px-4 whitespace-nowrap text-xs sm:text-sm text-gray-900">
                            {(currentPage - 1) * itemsPerPage + index + 1}
                          </td>
                          <td className="py-3 sm:py-4 px-2 sm:px-4 whitespace-nowrap text-xs sm:text-sm text-gray-600">
                            {transaction.created_at
                              ? formatDateIndonesia(transaction.created_at)
                              : "-"}
                          </td>
                          {(role === "Finance" || 
                            role === "Human Resource Development" || 
                            role === "Superadmin" || 
                            role === "Administrator") && (
                            <td className="py-3 sm:py-4 px-2 sm:px-4 whitespace-nowrap text-xs sm:text-sm text-gray-800">
                              <div>
                                <div className="font-medium">
                                  {transaction.wallet?.user?.name || "-"}
                                </div>
                                {transaction.wallet?.user?.nip && (
                                  <div className="text-xs text-gray-500">
                                    ({transaction.wallet.user.nip})
                                  </div>
                                )}
                              </div>
                            </td>
                          )}
                          <td className="py-3 sm:py-4 px-2 sm:px-4 whitespace-nowrap">
                            <span
                              className={`inline-block px-2 py-1 rounded-full text-xs font-medium ${typeColor}`}
                            >
                              {typeLabel}
                            </span>
                          </td>
                          <td className="py-3 sm:py-4 px-2 sm:px-4 whitespace-nowrap text-xs sm:text-sm font-semibold">
                            <div className="flex items-center gap-2">
                              {isTopUp && (
                                <FaArrowUp className="text-green-600" />
                              )}
                              {isSpend && (
                                <FaArrowDown className="text-red-600" />
                              )}
                              {!isTopUp && !isSpend && (
                                <FaMinus className="text-gray-400" />
                              )}
                              <span
                                className={
                                  isTopUp
                                    ? "text-green-600"
                                    : isSpend
                                    ? "text-red-600"
                                    : "text-gray-600"
                                }
                              >
                                {isTopUp ? "+" : isSpend ? "-" : ""}Rp{" "}
                                {parseFloat(
                                  transaction.amount || 0
                                ).toLocaleString("id-ID", {
                                  minimumFractionDigits: 0,
                                  maximumFractionDigits: 0,
                                })}
                              </span>
                            </div>
                          </td>
                          <td className="py-3 sm:py-4 px-2 sm:px-4 whitespace-nowrap text-xs sm:text-sm font-bold text-gray-800">
                            {transaction.transaction_type ===
                              "advance_release" ||
                            transaction.transaction_type ===
                              "advance_settlement" ||
                            (isGeneralExpense && sourceType === "advance")
                              ? // Untuk advance_release, advance_settlement, dan general_expense dengan advance, tampilkan saldo advance dari metadata
                                transaction.metadata?.advance_balance !==
                                undefined
                                ? `Rp ${parseFloat(
                                    transaction.metadata.advance_balance || 0
                                  ).toLocaleString("id-ID", {
                                    minimumFractionDigits: 0,
                                    maximumFractionDigits: 0,
                                  })}`
                                : "-"
                              : // Untuk transaksi lain, tampilkan saldo kas perusahaan
                                `Rp ${parseFloat(
                                  transaction.balance_after || 0
                                ).toLocaleString("id-ID", {
                                  minimumFractionDigits: 0,
                                  maximumFractionDigits: 0,
                                })}`}
                          </td>
                          <td className="py-3 sm:py-4 px-2 sm:px-4 text-xs sm:text-sm text-gray-600">
                            {isGeneralExpense ? (
                              <div className="space-y-1">
                                <p className="font-semibold text-[#1F5AAD]">
                                  {transaction.metadata?.category ||
                                    "Pengeluaran Umum"}
                                </p>
                                <p>
                                  {transaction.metadata?.description ||
                                    transaction.description ||
                                    "-"}
                                </p>
                                {sourceType && (
                                  <p className="text-xs font-medium text-gray-700">
                                    Dari:{" "}
                                    {sourceType === "company_wallet"
                                      ? "Kas Perusahaan"
                                      : "Dana Advance"}
                                  </p>
                                )}
                                {transaction.metadata?.notaNumber && (
                                  <p className="text-xs text-gray-500">
                                    No. Nota: {transaction.metadata.notaNumber}
                                  </p>
                                )}
                              </div>
                            ) : (
                              <>
                                {transaction.description
                                  ? transaction.description.replace(
                                      /^Advance disetujui:\s*/i,
                                      ""
                                    )
                                  : "-"}
                              </>
                            )}
                          </td>
                          <td className="py-3 sm:py-4 px-2 sm:px-4 whitespace-nowrap text-sm font-medium">
                            {transaction.transaction_type === "topup" ? (
                              <button
                                onClick={() => handleViewDetail(transaction.id)}
                                className="text-blue-600 hover:text-blue-900 p-1 cursor-pointer"
                                title="Detail Top Up"
                              >
                                <FaEye />
                              </button>
                            ) : transaction.transaction_type ===
                                "advance_release" &&
                              transaction.reference_id ? (
                              <button
                                onClick={() =>
                                  handleViewAdvanceDetail(
                                    transaction.reference_id
                                  )
                                }
                                className="text-blue-600 hover:text-blue-900 p-1 cursor-pointer"
                                title="Detail Advance"
                              >
                                <FaEye />
                              </button>
                            ) : isGeneralExpense &&
                              transaction.generalExpense?.uuid ? (
                              <button
                                onClick={() =>
                                  handleViewGeneralExpenseDetail(
                                    transaction.generalExpense.uuid
                                  )
                                }
                                className="text-blue-600 hover:text-blue-900 p-1 cursor-pointer"
                                title="Detail Pengeluaran"
                              >
                                <FaEye />
                              </button>
                            ) : (
                              <span className="text-gray-400">-</span>
                            )}
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>

            {filteredTransactions.length > 0 && (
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
                        {filteredTransactions.length}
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

export default WalletHistory;
