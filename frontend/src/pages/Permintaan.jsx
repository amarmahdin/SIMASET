import React, { useState, useEffect, useMemo, useRef } from "react";
import { apiUrl, API_BASE } from "../utils/apiBase";
import { useNavigate } from "react-router-dom";
import Layout from "./Layout";
import { FaEye, FaChevronLeft, FaChevronRight, FaSearch, FaFilter, FaSort, FaEdit, FaTrash, FaFileExcel, FaFilePdf, FaChevronDown } from "react-icons/fa";
import { useSelector } from "react-redux";
import { hasPermission } from "../utils/permissions";
import useSocket from "../hooks/useSocket";
import ConfirmModal from "../components/ConfirmModal";
import { exportPermintaanToExcel } from "../utils/exportToExcel";
import { exportToPdf } from "../utils/exportToPdf";

const Permintaan = () => {
  const navigate = useNavigate();
  const { permissions, role, user } = useSelector((state) => state.auth);
  const [permintaan, setPermintaan] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  
  // WebSocket setup
  const userRole = role || 'Human Resource Development';
  const userId = user?.uuid;
  const { socket } = useSocket(userRole, userId);
  const [searchQuery, setSearchQuery] = useState('');
  const [currentPage, setCurrentPage] = useState(1);
  const [itemsPerPage, setItemsPerPage] = useState(5);
  const [isDropdownOpen, setIsDropdownOpen] = useState(false);
  const [dropdownDirection, setDropdownDirection] = useState('below');
  const dropdownRef = useRef(null);

  const [statusFilter, setStatusFilter] = useState('Semua');
  const [isFilterDropdownOpen, setIsFilterDropdownOpen] = useState(false);
  const filterDropdownRef = useRef(null);

  const [sortField, setSortField] = useState(null);
  const [sortDirection, setSortDirection] = useState('asc');

  // State untuk filter tanggal dan export
  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');
  const [showDateFilter, setShowDateFilter] = useState(false);
  const [isExportDropdownOpen, setIsExportDropdownOpen] = useState(false);
  const exportDropdownRef = useRef(null);

  // State untuk ConfirmModal
  const [showDeleteModal, setShowDeleteModal] = useState(false);
  const [selectedPermintaan, setSelectedPermintaan] = useState(null);
  const [deleteLoading, setDeleteLoading] = useState(false);

  useEffect(() => {
    if (role === 'Superadmin' || hasPermission(permissions, 'view request', role)) {
      fetchPermintaan();
    }
  }, [role, permissions, socket]);

  // WebSocket event listeners for real-time updates
  useEffect(() => {
    if (socket) {
      const handleNewRequest = () => {
        console.log('Received new-request event in Permintaan');
        fetchPermintaan();
      };

      const handleRequestUpdated = (data) => {
        console.log('Received request-updated event in Permintaan:', data);
        fetchPermintaan();
      };

      const handleRequestDeleted = () => {
        console.log('Received request-deleted event in Permintaan');
        fetchPermintaan();
      };

      const handleRequestRejected = (data) => {
        console.log('Received request-rejected event in Permintaan:', data);
        fetchPermintaan();
      };

      const handleReturnRequest = (data) => {
        console.log('Received return-request event in Permintaan:', data);
        fetchPermintaan();
      };

      const handleReturnApproved = (data) => {
        console.log('Received return-approved event in Permintaan:', data);
        fetchPermintaan();
      };

      socket.on('new-request', handleNewRequest);
      socket.on('request-updated', handleRequestUpdated);
      socket.on('request-deleted', handleRequestDeleted);
      socket.on('request-rejected', handleRequestRejected);
      socket.on('return-request', handleReturnRequest);
      socket.on('return-approved', handleReturnApproved);

      return () => {
        if (socket) {
          socket.off('new-request', handleNewRequest);
          socket.off('request-updated', handleRequestUpdated);
          socket.off('request-deleted', handleRequestDeleted);
          socket.off('request-rejected', handleRequestRejected);
          socket.off('return-request', handleReturnRequest);
          socket.off('return-approved', handleReturnApproved);
        }
      };
    }
  }, [socket]);

  useEffect(() => {
    const handleClickOutside = (event) => {
      if (dropdownRef.current && !dropdownRef.current.contains(event.target)) {
        setIsDropdownOpen(false);
      }
    };

    if (isDropdownOpen) {
      document.addEventListener('mousedown', handleClickOutside);
    } else {
      document.removeEventListener('mousedown', handleClickOutside);
    }

    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
    };
  }, [isDropdownOpen]);

  useEffect(() => {
    const handleFilterClickOutside = (event) => {
      if (filterDropdownRef.current && !filterDropdownRef.current.contains(event.target)) {
        setIsFilterDropdownOpen(false);
      }
      if (exportDropdownRef.current && !exportDropdownRef.current.contains(event.target)) {
        setIsExportDropdownOpen(false);
      }
    };

    if (isFilterDropdownOpen || isExportDropdownOpen) {
      document.addEventListener('mousedown', handleFilterClickOutside);
    } else {
      document.removeEventListener('mousedown', handleFilterClickOutside);
    }

    return () => {
      document.removeEventListener('mousedown', handleFilterClickOutside);
    };
  }, [isFilterDropdownOpen, isExportDropdownOpen]);


  const fetchPermintaan = async () => {
    try {
      setLoading(true);
      const response = await fetch(apiUrl("/permintaan"), {
        credentials: "include",
      });
      if (!response.ok) {
        throw new Error("Failed to fetch permintaan");
      }
      const data = await response.json();
      setPermintaan(data);
    } catch (err) {
      setError(err.message);
      console.error("Error fetching permintaan:", err);
    } finally {
      setLoading(false);
    }
  };

  const filteredPermintaan = useMemo(() => {
    let searchFiltered = permintaan.filter(item =>
      item.user?.name?.toLowerCase().includes(searchQuery.toLowerCase()) ||
      item.mobil?.no_polisi?.toLowerCase().includes(searchQuery.toLowerCase()) ||
      item.status?.toLowerCase().includes(searchQuery.toLowerCase()) ||
      item.purpose?.toLowerCase().includes(searchQuery.toLowerCase())
    );

    if (statusFilter === 'Semua') {
      // No additional filtering
    } else if (statusFilter === 'Pending') {
      searchFiltered = searchFiltered.filter(item =>
        item.status?.toLowerCase() === 'pending'
      );
    } else if (statusFilter === 'Borrowed') {
      searchFiltered = searchFiltered.filter(item =>
        item.status?.toLowerCase() === 'borrowed'
      );
    } else if (statusFilter === 'Returned') {
      searchFiltered = searchFiltered.filter(item =>
        item.status?.toLowerCase() === 'returned'
      );
    }

    // Filter berdasarkan tanggal (created_at atau borrowed_at_plan)
    if (startDate) {
      const start = new Date(startDate);
      start.setHours(0, 0, 0, 0);
      searchFiltered = searchFiltered.filter(item => {
        const itemDate = new Date(item.created_at || item.borrowed_at_plan);
        return itemDate >= start;
      });
    }

    if (endDate) {
      const end = new Date(endDate);
      end.setHours(23, 59, 59, 999);
      searchFiltered = searchFiltered.filter(item => {
        const itemDate = new Date(item.created_at || item.borrowed_at_plan);
        return itemDate <= end;
      });
    }

    // Apply sorting
    if (sortField && sortField !== 'no') {
      searchFiltered = [...searchFiltered].sort((a, b) => {
        let aValue = a[sortField] || '';
        let bValue = b[sortField] || '';

        // Handle different data types
        if (sortField === 'borrowed_at_plan' || sortField === 'returned_at_plan') {
          aValue = new Date(aValue);
          bValue = new Date(bValue);
        } else {
          aValue = aValue.toString().toLowerCase();
          bValue = bValue.toString().toLowerCase();
        }

        if (sortDirection === 'asc') {
          return aValue > bValue ? 1 : aValue < bValue ? -1 : 0;
        } else {
          return aValue < bValue ? 1 : aValue > bValue ? -1 : 0;
        }
      });
    }

    // Sorting for 'no' column is handled by reversing the array
    if (sortField === 'no') {
      if (sortDirection === 'desc') {
        searchFiltered = [...searchFiltered].reverse();
      }
      // For 'asc', keep the original order (no action needed)
    }

    return searchFiltered;
  }, [permintaan, searchQuery, statusFilter, sortField, sortDirection, startDate, endDate]);

  const totalPages = Math.ceil(filteredPermintaan.length / itemsPerPage);

  const paginatedPermintaan = useMemo(() => {
    const startIndex = (currentPage - 1) * itemsPerPage;
    return filteredPermintaan.slice(startIndex, startIndex + itemsPerPage);
  }, [filteredPermintaan, currentPage, itemsPerPage]);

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
        setDropdownDirection('above');
      } else {
        setDropdownDirection('below');
      }
    }
    setIsDropdownOpen(!isDropdownOpen);
  };

  const handleItemsPerPageChange = (value) => {
    setItemsPerPage(Number(value));
    setCurrentPage(1);
    setIsDropdownOpen(false);
  };

  const handleStatusFilterChange = (value) => {
    setStatusFilter(value);
    setCurrentPage(1);
    setIsFilterDropdownOpen(false);
  };

  const handleToggleFilterDropdown = () => {
    setIsFilterDropdownOpen(!isFilterDropdownOpen);
  };

  const handleDetail = (uuid) => {
    navigate(`/permintaan/detail/${uuid}`);
  };

  const handleSort = (field) => {
    if (sortField === field) {
      setSortDirection(sortDirection === 'asc' ? 'desc' : 'asc');
    } else {
      setSortField(field);
      setSortDirection('asc');
    }
    setCurrentPage(1);
  };

  const handleDelete = (uuid) => {
    const permintaanItem = permintaan.find(p => p.uuid === uuid);
    setSelectedPermintaan(permintaanItem);
    setShowDeleteModal(true);
  };

  const confirmDelete = async () => {
    if (!selectedPermintaan) return;
    
    setDeleteLoading(true);
    try {
      const response = await fetch(apiUrl(`/permintaan/${selectedPermintaan.uuid}`), {
        method: 'DELETE',
        credentials: 'include',
      });
      
      if (!response.ok) {
        const errorData = await response.json();
        throw new Error(errorData.msg || 'Failed to delete permintaan');
      }
      
      setShowDeleteModal(false);
      setSelectedPermintaan(null);
      // Refresh the list
      fetchPermintaan();
    } catch (err) {
      console.error('Error deleting permintaan:', err);
      setError(err.message || 'Gagal menghapus permintaan');
      setShowDeleteModal(false);
      setSelectedPermintaan(null);
    } finally {
      setDeleteLoading(false);
    }
  };

  // Format date untuk export
  const formatDateForExport = (dateString) => {
    if (!dateString) return '-';
    const date = new Date(dateString);
    if (Number.isNaN(date.getTime())) return '-';
    return date.toLocaleString('id-ID', {
      day: '2-digit',
      month: 'long',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    });
  };

  const formatStatusForExport = (status) => {
    if (!status) return '-';
    const statusLower = status.toLowerCase();
    if (statusLower === 'pending') return 'Pending';
    if (statusLower === 'approved') return 'Approved';
    if (statusLower === 'borrowed') return 'Borrowed';
    if (statusLower === 'returned') return 'Returned';
    if (statusLower === 'return_pending') return 'Return Pending';
    if (statusLower === 'rejected') return 'Rejected';
    return status.toUpperCase();
  };

  const handleExportExcel = () => {
    const filename = `permintaan-${new Date().toISOString().slice(0, 10)}.xlsx`;
    exportPermintaanToExcel({
      data: filteredPermintaan,
      filename,
      worksheetName: 'Permintaan',
    });
    setIsExportDropdownOpen(false);
  };

  const handleExportPdf = async () => {
    const filename = `permintaan-${new Date().toISOString().slice(0, 10)}.pdf`;

    const rows = filteredPermintaan.map((item) => ({
      __no: item.uuid, // placeholder untuk nomor
      peminjam: item.user?.name || '-',
      nomor_polisi: item.mobil?.no_polisi || '-',
      rencana_pinjam: formatDateForExport(item.borrowed_at_plan),
      rencana_kembali: formatDateForExport(item.returned_at_plan),
      status: formatStatusForExport(item.status),
    }));

    const columns = [
      { label: 'No', key: '__no' },
      { label: 'Peminjam', key: 'peminjam' },
      { label: 'Nomor Polisi', key: 'nomor_polisi' },
      { label: 'Rencana Pinjam', key: 'rencana_pinjam' },
      { label: 'Rencana Kembali', key: 'rencana_kembali' },
      { label: 'Status', key: 'status' },
    ];

    await exportToPdf({
      title: 'Laporan Permintaan',
      columns,
      data: rows,
      filename,
    });
    setIsExportDropdownOpen(false);
  };

  if (!(role === 'Superadmin' || hasPermission(permissions, 'view request', role))) {
    return (
      <Layout>
        <div className="bg-white rounded-[8px] min-h-screen flex items-center justify-center">
          <div className="text-center">
            <h1 className="text-2xl font-bold text-gray-800 mb-4">Akses Ditolak</h1>
            <p className="text-gray-600">Anda tidak memiliki izin untuk melihat data permintaan.</p>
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
            Semua Permintaan
          </h1>
        </div>
        <h1 className="text-[#9C9C9C] ml-4 mt-1">
          Data Semua Permintaan
        </h1>

        <div className="p-4 mt-2">
          <div className="mb-4 flex flex-col sm:flex-row sm:items-center space-y-4 sm:space-y-0">
            <div className="flex flex-col sm:flex-row sm:items-center space-y-4 sm:space-y-0 sm:space-x-4 flex-1">
              <div className="relative">
                <FaSearch className="absolute left-3 top-1/2 transform -translate-y-1/2 text-gray-400" />
                <input
                  type="text"
                  placeholder="Cari permintaan..."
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
                  {statusFilter === 'Semua' ? 'Filter' : statusFilter}
                </button>
                {isFilterDropdownOpen && (
                  <div className="absolute left-0 mt-1 bg-white border border-gray-300 rounded-md shadow-lg z-10 w-full sm:w-auto">
                    {['Semua', 'Pending', 'Borrowed', 'Returned'].map((option) => (
                      <button
                        key={option}
                        onClick={() => handleStatusFilterChange(option)}
                        className={`w-full text-left px-2 py-2 text-sm hover:bg-[#2671D9] hover:text-white ${option === statusFilter ? 'bg-[#2671D9] text-white' : 'text-gray-700'}`}
                      >
                        {option}
                      </button>
                    ))}
                    <div className="border-t border-gray-200 my-1"></div>
                    <button
                      onClick={() => {
                        setShowDateFilter(!showDateFilter);
                        setIsFilterDropdownOpen(false);
                      }}
                      className="w-full text-left px-2 py-2 text-sm hover:bg-[#2671D9] hover:text-white text-gray-700"
                    >
                      Filter Tanggal
                    </button>
                  </div>
                )}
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
                        setStartDate('');
                        setEndDate('');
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
                          onClick={() => handleSort('no')}
                          className="flex items-center hover:text-gray-700 cursor-pointer select-none"
                        >
                          NO
                          <FaSort className="ml-1" style={{ color: '#93B8EC' }} />
                        </button>
                      </th>
                      <th className="py-2 sm:py-3 px-2 sm:px-4 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                        <button
                          onClick={() => handleSort('peminjam')}
                          className="flex items-center hover:text-gray-700 cursor-pointer"
                        >
                          PEMINJAMAN
                          <FaSort className="ml-1" style={{ color: '#93B8EC' }} />
                        </button>
                      </th>
                      <th className="py-2 sm:py-3 px-2 sm:px-4 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                        <button
                          onClick={() => handleSort('no_polisi')}
                          className="flex items-center hover:text-gray-700 cursor-pointer"
                        >
                          NOMOR POLISI
                          <FaSort className="ml-1" style={{ color: '#93B8EC' }} />
                        </button>
                      </th>
                      <th className="py-2 sm:py-3 px-2 sm:px-4 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                        <button
                          onClick={() => handleSort('borrowed_at_plan')}
                          className="flex items-center hover:text-gray-700 cursor-pointer"
                        >
                          RENCANA PINJAM
                          <FaSort className="ml-1" style={{ color: '#93B8EC' }} />
                        </button>
                      </th>
                      <th className="py-2 sm:py-3 px-2 sm:px-4 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                        <button
                          onClick={() => handleSort('returned_at_plan')}
                          className="flex items-center hover:text-gray-700 cursor-pointer"
                        >
                          RENCANA KEMBALI
                          <FaSort className="ml-1" style={{ color: '#93B8EC' }} />
                        </button>
                      </th>
                      <th className="py-2 sm:py-3 px-2 sm:px-4 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                        <button
                          onClick={() => handleSort('status')}
                          className="flex items-center hover:text-gray-700 cursor-pointer"
                        >
                          STATUS
                          <FaSort className="ml-1" style={{ color: '#93B8EC' }} />
                        </button>
                      </th>
                      <th className="py-2 sm:py-3 px-2 sm:px-4 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                        AKSI
                      </th>
                    </tr>
                  </thead>
                  <tbody className="bg-white divide-y divide-gray-200">
                    {paginatedPermintaan.map((item, index) => (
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
                          {item.borrowed_at_plan ? new Date(item.borrowed_at_plan).toLocaleDateString('id-ID', {
                            day: 'numeric',
                            month: 'long',
                            year: 'numeric'
                          }) + ' (' + new Date(item.borrowed_at_plan).toLocaleTimeString('id-ID', {
                            hour: '2-digit',
                            minute: '2-digit'
                          }) + ')' : "-"}
                        </td>
                        <td className="py-3 sm:py-4 px-2 sm:px-4 whitespace-nowrap text-xs sm:text-sm text-gray-900">
                          {item.returned_at_plan ? new Date(item.returned_at_plan).toLocaleDateString('id-ID', {
                            day: 'numeric',
                            month: 'long',
                            year: 'numeric'
                          }) + ' (' + new Date(item.returned_at_plan).toLocaleTimeString('id-ID', {
                            hour: '2-digit',
                            minute: '2-digit'
                          }) + ')' : "-"}
                        </td>
                        <td className="py-3 sm:py-4 px-2 sm:px-4 whitespace-nowrap text-xs sm:text-sm text-gray-900">
                          <span
                            className={`px-2 py-1 rounded-full text-xs font-semibold ${
                              item.status?.toLowerCase() === "pending"
                                ? "bg-[#FFF3E6] border border-[#FFD6AD] text-[#FF8000]"
                                : item.status?.toLowerCase() === "approved"
                                ? "bg-[#E3F2FD] border border-[#90CAF9] text-[#1976D2]"
                                : item.status?.toLowerCase() === "borrowed"
                                ? "bg-[#FFE5E6] border border-[#FD8A8A] text-[#FF5656]"
                                : item.status?.toLowerCase() === "returned"
                                ? "bg-[#E2FCF3] border border-[#8ADFC3] text-[#0EA976]"
                                : item.status?.toLowerCase() === "return_pending"
                                ? "bg-[#FFF7D6] border border-[#FFDB00] text-[#FF9500]"
                                : item.status?.toLowerCase() === "rejected"
                                ? "bg-[#FFE5E6] border border-[#FD8A8A] text-[#FF5656]"
                                : "bg-gray-100 text-gray-800"
                            }`}
                          >
                            {item.status?.toLowerCase() === "pending"
                              ? "Pending"
                              : item.status?.toLowerCase() === "approved"
                              ? "Approved"
                              : item.status?.toLowerCase() === "borrowed"
                              ? "Borrowed"
                              : item.status?.toLowerCase() === "returned"
                              ? "Returned"
                              : item.status?.toLowerCase() === "return_pending"
                              ? "Returned Pending"
                              : item.status?.toLowerCase() === "rejected"
                              ? "Rejected"
                              : item.status || "-"}
                          </span>
                        </td>
                        <td className="py-3 sm:py-4 px-2 sm:px-4 whitespace-nowrap text-sm font-medium">
                          <div className="flex space-x-2 items-center">
                            {hasPermission(permissions, 'detail request', role) && (
                              <button
                                onClick={() => handleDetail(item.uuid)}
                                className="text-blue-600 hover:text-blue-900 p-1 sm:p-2 cursor-pointer"
                                title="Detail"
                              >
                                <FaEye className="text-[12px] sm:text-[14px]" />
                              </button>
                            )}
                            {hasPermission(permissions, 'edit request', role) && (
                              <button
                                onClick={() => navigate(`/permintaan/edit/${item.uuid}`)}
                                className={`p-1 sm:p-2 ${
                                  item.status?.toLowerCase() === 'borrowed'
                                    ? 'text-gray-400 cursor-not-allowed opacity-50'
                                    : 'text-green-600 hover:text-green-900 cursor-pointer'
                                }`}
                                title="Edit"
                                disabled={item.status?.toLowerCase() === 'borrowed'}
                              >
                                <FaEdit className="text-[12px] sm:text-[14px]" />
                              </button>
                            )}
                            {hasPermission(permissions, 'delete request', role) && (
                              <button
                                onClick={() => handleDelete(item.uuid)}
                                className={`p-1 sm:p-2 ${
                                  item.status?.toLowerCase() === 'borrowed'
                                    ? 'text-gray-400 cursor-not-allowed opacity-50'
                                    : 'text-red-600 hover:text-red-900 cursor-pointer'
                                }`}
                                title="Hapus"
                                disabled={item.status?.toLowerCase() === 'borrowed'}
                              >
                                <FaTrash className="text-[12px] sm:text-[14px]" />
                              </button>
                            )}
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              {filteredPermintaan.length > 0 && (
                <div className="flex items-center justify-between mt-4 px-4 py-3 bg-white border-t border-gray-200">
                  <div className="flex items-center space-x-2">
                    <div className="text-sm text-gray-700">
                      Menampilkan
                    </div>
                    <div className="relative inline-block" ref={dropdownRef}>
                      <button
                        type="button"
                        onClick={handleToggleDropdown}
                        className="cursor-pointer px-2 py-1 border border-[#E5E7E9] rounded-md text-sm focus:outline-none focus:ring-2 focus:ring-[#2671D9] bg-white flex items-center justify-between min-w-[10px]"
                      >
                        {itemsPerPage}
                        <svg className={`w-3 h-4 ml-1 transition-transform duration-200 ${isDropdownOpen ? 'rotate-180' : ''}`} fill="none" stroke="currentColor" viewBox="0 0 24 24">
                          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 9l-7 7-7-7" />
                        </svg>
                      </button>
                      {isDropdownOpen && (
                        <div className={`absolute left-0 bg-white border border-[#E5E7E9] rounded-b-lg shadow-lg z-10 min-w-[45px] ${dropdownDirection === 'below' ? 'top-full mt-1' : 'bottom-full mb-1'}`}>
                          {[5, 7, 10].map((option) => (
                            <button
                              key={option}
                              type="button"
                              onClick={() => handleItemsPerPageChange(option)}
                              className={`w-full px-3 py-2 text-sm text-gray-700 hover:bg-[#2671D9] hover:text-white border-b border-[#E5E7E9] last:border-b-0 ${option === itemsPerPage ? 'bg-[#2671D9] text-white' : ''}`}
                            >
                              {option}
                            </button>
                          ))}
                        </div>
                      )}
                    </div>
                    <div className="text-sm text-gray-700 flex">
                      dari <div className="font-bold mr-1 ml-1">{filteredPermintaan.length}</div> Data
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
                            <span className="hidden sm:inline-flex items-center px-3 py-2 text-sm font-medium text-gray-500">...</span>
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
                            <span className="hidden sm:inline-flex items-center px-3 py-2 text-sm font-medium text-gray-500">...</span>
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
                            <span className="hidden sm:inline-flex items-center px-3 py-2 text-sm font-medium text-gray-500">...</span>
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
                            <span className="hidden sm:inline-flex items-center px-3 py-2 text-sm font-medium text-gray-500">...</span>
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
                      className="relative inline-flex items-center px-3 py-2 text-sm font-medium rounded-r-md text-gray-500 hover:bg-gray-50 disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer"
                    >
                      <span className="sr-only">Next</span>
                      <FaChevronRight className="h-4 w-4" />
                    </button>
                  </nav>
                </div>
              )}
            </div>
          )}

          {!loading && !error && filteredPermintaan.length === 0 && (
            <div className="text-center py-8 text-gray-500">
              Tidak Ada Data
            </div>
          )}
        </div>
      </div>

      {/* ConfirmModal untuk Delete Permintaan */}
      <ConfirmModal
        isOpen={showDeleteModal}
        onClose={() => {
          setShowDeleteModal(false);
          setSelectedPermintaan(null);
        }}
        onConfirm={confirmDelete}
        title="Hapus Permintaan"
        message={`Apakah Anda yakin ingin menghapus permintaan dari "${selectedPermintaan?.user?.name || 'Unknown'}"? Tindakan ini tidak dapat dibatalkan.`}
        type="danger"
        action="delete"
        confirmText="Hapus"
        cancelText="Batal"
        loading={deleteLoading}
      />
    </Layout>
  );
};

export default Permintaan;
