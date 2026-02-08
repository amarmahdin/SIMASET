import React, { useState, useEffect, useMemo, useRef } from "react";
import { apiUrl, API_BASE } from "../utils/apiBase";
import Layout from "./Layout";
import { FaEdit, FaEye, FaTrash, FaPlus, FaChevronLeft, FaChevronRight, FaSearch, FaFilter, FaSort } from "react-icons/fa";
import { useNavigate } from "react-router-dom";
import { useSelector } from "react-redux";
import { hasPermission } from "../utils/permissions";
import ConfirmModal from "../components/ConfirmModal";
import useSocket from "../hooks/useSocket";
import { getDriverStatusStyle, getDriverStatusText } from "../utils/driverStatus";


const Pengemudi = () => {
  const navigate = useNavigate();
  const { permissions, role, user } = useSelector((state) => state.auth);
  const { socket } = useSocket(role, user?.uuid);
  const [drivers, setDrivers] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [currentPage, setCurrentPage] = useState(1);
  const [itemsPerPage, setItemsPerPage] = useState(5);
  const [isDropdownOpen, setIsDropdownOpen] = useState(false);
  const [dropdownDirection, setDropdownDirection] = useState('below');
  const dropdownRef = useRef(null);

  const [statusFilter, setStatusFilter] = useState('Semua');
  const [isFilterDropdownOpen, setIsFilterDropdownOpen] = useState(false);
  const filterDropdownRef = useRef(null);

  // State untuk ConfirmModal
  const [showDeleteModal, setShowDeleteModal] = useState(false);
  const [selectedDriver, setSelectedDriver] = useState(null);
  const [deleteLoading, setDeleteLoading] = useState(false);



  const [sortField, setSortField] = useState(null);
  const [sortDirection, setSortDirection] = useState('asc');

  useEffect(() => {
    if (hasPermission(permissions, 'view drivers', role)) {
      fetchDrivers();
    }
  }, [permissions, role]);

  // WebSocket listener for real-time driver status updates
  useEffect(() => {
    if (socket && (role === 'Human Resource Development' || role === 'Administrator' || role === 'Superadmin')) {
      const handleDriverStatusUpdate = (data) => {
        console.log('Received driver status update in Pengemudi:', data);
        setDrivers(prev => prev.map(driver => {
          if (driver.uuid === data.userId) {
            return {
              ...driver,
              status: data.status,
              lastUpdate: data.timestamp
            };
          }
          return driver;
        }));
      };

      socket.on('driver-status-updated', handleDriverStatusUpdate);

      return () => {
        socket.off('driver-status-updated', handleDriverStatusUpdate);
      };
    }
  }, [socket, role]);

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
    };

    if (isFilterDropdownOpen) {
      document.addEventListener('mousedown', handleFilterClickOutside);
    } else {
      document.removeEventListener('mousedown', handleFilterClickOutside);
    }

    return () => {
      document.removeEventListener('mousedown', handleFilterClickOutside);
    };
  }, [isFilterDropdownOpen]);

  // Use utility function for permission checking

  const fetchDrivers = async () => {
    try {
      setLoading(true);
      
      // Use the same endpoint for all roles - backend will handle the logic
      const apiEndpoint = apiUrl("/users/drivers");
      
      const response = await fetch(apiEndpoint, {
        credentials: "include",
      });
      
      if (!response.ok) {
        throw new Error("Failed to fetch drivers");
      }
      
      const data = await response.json();
      
      // Ensure data is always an array
      if (Array.isArray(data)) {
        setDrivers(data);
      } else {
        // If single object returned, wrap it in array
        setDrivers([data]);
      }
    } catch (err) {
      setError(err.message);
      console.error("Error fetching drivers:", err);
    } finally {
      setLoading(false);
    }
  };

  const filteredDrivers = useMemo(() => {
    let searchFiltered = drivers.filter(driver =>
      driver.name?.toLowerCase().includes(searchQuery.toLowerCase()) ||
      driver.nip?.toLowerCase().includes(searchQuery.toLowerCase()) ||
      driver.email?.toLowerCase().includes(searchQuery.toLowerCase())
    );

    if (statusFilter === 'Semua') {
      // No additional filtering
    } else if (statusFilter === 'Active') {
      searchFiltered = searchFiltered.filter(driver =>
        driver.status?.toLowerCase() === 'active' || driver.status?.toLowerCase() === 'aktif'
      );
    } else if (statusFilter === 'Inactive') {
      searchFiltered = searchFiltered.filter(driver =>
        driver.status?.toLowerCase() === 'inactive'
      );
    }

    // Apply sorting
    if (sortField && sortField !== 'no') {
      searchFiltered = [...searchFiltered].sort((a, b) => {
        let aValue = a[sortField] || '';
        let bValue = b[sortField] || '';

        // Handle different data types
        if (sortField === 'nip') {
          // Numeric sort for NIP
          aValue = parseInt(aValue) || 0;
          bValue = parseInt(bValue) || 0;
        } else {
          // String sort for name, no_hp, status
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
  }, [drivers, searchQuery, statusFilter, sortField, sortDirection]);

  const totalPages = Math.ceil(filteredDrivers.length / itemsPerPage);

  const paginatedDrivers = useMemo(() => {
    const startIndex = (currentPage - 1) * itemsPerPage;
    return filteredDrivers.slice(startIndex, startIndex + itemsPerPage);
  }, [filteredDrivers, currentPage, itemsPerPage]);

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

  const handleEdit = (driverUuid) => {
    navigate(`/users/edit/${driverUuid}`);
  };

  const handleDetail = (driverUuid) => {
    navigate(`/pengemudi/detail/${driverUuid}`);
  };

  const handleDelete = (driverUuid) => {
    const driver = drivers.find(d => d.uuid === driverUuid);
    setSelectedDriver(driver);
    setShowDeleteModal(true);
  };

  const confirmDelete = async () => {
    if (!selectedDriver) return;
    
    setDeleteLoading(true);
    try {
      const response = await fetch(apiUrl(`/users/${selectedDriver.uuid}`), {
        method: "DELETE",
        credentials: "include",
      });
      if (!response.ok) {
        throw new Error("Failed to delete driver");
      }
      setShowDeleteModal(false);
      setSelectedDriver(null);
      fetchDrivers();
    } catch (err) {
      console.error("Error deleting driver:", err);
      setShowDeleteModal(false);
      setSelectedDriver(null);
      // You can add a toast notification here instead of alert
    } finally {
      setDeleteLoading(false);
    }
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

  // Check if user can view drivers
  const canViewDrivers = hasPermission(permissions, 'view drivers', role);
  const isDriver = role === 'Driver' || role === 'Pengemudi';
  const isAdmin = role === 'Superadmin' || role === 'Human Resource Development' || role === 'Administrator' || role === 'Cars Coordinator';

  if (!canViewDrivers) {
    return (
      <Layout>
        <div className="bg-white rounded-[8px] min-h-screen flex items-center justify-center">
          <div className="text-center">
            <h1 className="text-2xl font-bold text-gray-800 mb-4">Akses Ditolak</h1>
            <p className="text-gray-600">Anda tidak memiliki izin untuk melihat data pengemudi.</p>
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
            Data Pengemudi
          </h1>
        </div>
        <h1 className="text-[#9C9C9C] ml-4 mt-1">
          {isDriver ? 'Data Pengemudi Saya' : 'Data Pengemudi Sistem'}
        </h1>

        <div className="p-4 mt-2">
          <div className="mb-4 flex flex-col sm:flex-row sm:items-center space-y-4 sm:space-y-0 sm:space-x-4">
            <div className="relative">
              <FaSearch className="absolute left-3 top-1/2 transform -translate-y-1/2 text-gray-400" />
              <input
                type="text"
                placeholder={isDriver ? "Cari data saya..." : "Cari pengemudi..."}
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
                  {['Semua', 'Active', 'Inactive'].map((option) => (
                    <button
                      key={option}
                      onClick={() => handleStatusFilterChange(option)}
                      className={`w-full text-left px-3 py-2 text-sm hover:bg-[#2671D9] hover:text-white ${option === statusFilter ? 'bg-[#2671D9] text-white' : 'text-gray-700'}`}
                    >
                      {option}
                    </button>
                  ))}
                </div>
              )}
            </div>
            <div className="ml-auto mr-4 sm:ml-auto sm:mr-4">
              {isAdmin && hasPermission(permissions, 'create user', role) && (
                <button
                  onClick={() => navigate("/users/add")}
                  className="bg-[#2671D9] hover:bg-[#1F5AAD] text-white text-sm font-semibold px-4 py-2 cursor-pointer rounded-lg flex items-center justify-center w-full sm:w-auto"
                >
                  <strong className="mr-1 font-bold text-base">+</strong>
                  Tambah
                </button>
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
                          No
                          <FaSort className="ml-1" style={{ color: '#93B8EC' }} />
                        </button>
                      </th>
                      <th className="py-2 sm:py-3 px-2 sm:px-4 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                        <button
                          onClick={() => handleSort('nip')}
                          className="flex items-center hover:text-gray-700 cursor-pointer"
                        >
                          NIP
                          <FaSort className="ml-1" style={{ color: '#93B8EC' }} />
                        </button>
                      </th>
                      <th className="py-2 sm:py-3 px-2 sm:px-4 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                        <button
                          onClick={() => handleSort('name')}
                          className="flex items-center hover:text-gray-700 cursor-pointer"
                        >
                          NAMA
                          <FaSort className="ml-1" style={{ color: '#93B8EC' }} />
                        </button>
                      </th>
                      <th className="py-2 sm:py-3 px-2 sm:px-4 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                        <button
                          onClick={() => handleSort('no_hp')}
                          className="flex items-center hover:text-gray-700 cursor-pointer"
                        >
                          NO HP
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
                    {paginatedDrivers.map((driver, index) => (
                      <tr
                        key={driver.uuid || `driver-${index}`}
                        className="hover:bg-gray-50"
                      >
                        <td className="py-3 sm:py-4 px-2 sm:px-4 whitespace-nowrap text-xs sm:text-sm text-gray-900">
                          {(currentPage - 1) * itemsPerPage + index + 1}
                        </td>
                        <td className="py-3 sm:py-4 px-2 sm:px-4 whitespace-nowrap text-xs sm:text-sm text-gray-900">
                          {driver.nip || "-"}
                        </td>
                        <td className="py-3 sm:py-4 px-2 sm:px-4 whitespace-nowrap text-xs sm:text-sm text-gray-900">
                          {driver.name || "-"}
                        </td>
                        <td className="py-3 sm:py-4 px-2 sm:px-4 whitespace-nowrap text-xs sm:text-sm text-gray-900">
                          {driver.no_hp || "-"}
                        </td>
                        <td className="py-3 sm:py-4 px-2 sm:px-4 whitespace-nowrap text-xs sm:text-sm text-gray-900">
                          <span className={`px-2 py-1 rounded-full text-xs font-semibold border ${getDriverStatusStyle(driver.status)}`}>
                            {getDriverStatusText(driver.status)}
                          </span>
                        </td>
                        <td className="py-3 sm:py-4 px-2 sm:px-4 whitespace-nowrap text-sm font-medium">
                          <div className="flex space-x-2 items-center">
                            {hasPermission(permissions, 'view drivers', role) && (
                              <button
                                onClick={() => handleDetail(driver.uuid)}
                                className="text-blue-600 hover:text-blue-900 p-1 cursor-pointer"
                                title="Detail"
                              >
                                <FaEye />
                              </button>
                            )}
                            {isAdmin && hasPermission(permissions, 'edit user', role) && (
                              <button
                                onClick={() => handleEdit(driver.uuid)}
                                className="text-green-600 hover:text-green-900 p-1 cursor-pointer"
                                title="Edit"
                              >
                                <FaEdit />
                              </button>
                            )}
                            {isDriver && hasPermission(permissions, 'view drivers', role) && (
                              <button
                                disabled={true}
                                className="text-gray-400 p-1 cursor-not-allowed opacity-50"
                                title="Edit tidak tersedia untuk pengemudi"
                              >
                                <FaEdit />
                              </button>
                            )}
                            {isAdmin && hasPermission(permissions, 'delete user', role) && (
                              <button
                                onClick={() => handleDelete(driver.uuid)}
                                className="text-red-600 hover:text-red-900 p-1 cursor-pointer"
                                title="Hapus"
                              >
                                <FaTrash />
                              </button>
                            )}
                            {isDriver && (
                              <>
                                <button
                                  disabled={true}
                                  className="text-gray-400 p-1 cursor-not-allowed opacity-50"
                                  title="Hapus tidak tersedia untuk pengemudi"
                                >
                                  <FaTrash />
                                </button>
                              </>
                            )}
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              {filteredDrivers.length > 0 && (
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
                      dari <div className="font-bold mr-1 ml-1">{filteredDrivers.length}</div> Data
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
                            <span className="relative inline-flex items-center px-3 py-2 text-sm font-medium text-gray-500">...</span>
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
                            <span className="relative inline-flex items-center px-3 py-2 text-sm font-medium text-gray-500">...</span>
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
                            <span className="relative inline-flex items-center px-3 py-2 text-sm font-medium text-gray-500">...</span>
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
                            <span className="relative inline-flex items-center px-3 py-2 text-sm font-medium text-gray-500">...</span>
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

          {!loading && !error && filteredDrivers.length === 0 && (
            <div className="text-center py-8 text-gray-500">
              Tidak Ada Data
            </div>
          )}
        </div>
      </div>

      {/* ConfirmModal untuk Delete Driver */}
      <ConfirmModal
        isOpen={showDeleteModal}
        onClose={() => {
          setShowDeleteModal(false);
          setSelectedDriver(null);
        }}
        onConfirm={confirmDelete}
        title="Hapus Pengemudi"
        message={`Apakah Anda yakin ingin menghapus pengemudi "${selectedDriver?.name || 'Unknown'}"? Tindakan ini tidak dapat dibatalkan dan akan menghapus semua data terkait pengemudi ini.`}
        type="danger"
        action="delete"
        confirmText="Hapus"
        cancelText="Batal"
        loading={deleteLoading}
      />
    </Layout>
  );
};

export default Pengemudi;
