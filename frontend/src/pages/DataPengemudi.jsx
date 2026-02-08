import React, { useState, useEffect, useMemo, useRef } from "react";
import Layout from "./Layout";
import { FaEye, FaChevronLeft, FaChevronRight, FaSearch, FaFilter, FaSort, FaWhatsapp } from "react-icons/fa";
import { useNavigate } from "react-router-dom";
import { useSelector } from "react-redux";
import { getSimplifiedDriverStatus } from "../utils/driverStatus";
import { apiUrl } from "../utils/apiBase";


const DataPengemudi = () => {
  const navigate = useNavigate();
  const { role } = useSelector((state) => state.auth);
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

  const [sortField, setSortField] = useState(null);
  const [sortDirection, setSortDirection] = useState('asc');

  useEffect(() => {
    // Check if user is Admin
    const isAdmin = role === "Superadmin" || role === "Human Resource Development" || role === "Administrator";
    if (isAdmin) {
      fetchDrivers();
    }
  }, [role]);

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

  const fetchDrivers = async () => {
    try {
      setLoading(true);
      const response = await fetch(apiUrl("/users/drivers?includeTripCount=true"), {
        credentials: "include",
      });
      if (!response.ok) {
        throw new Error("Failed to fetch drivers");
      }
      const data = await response.json();
      setDrivers(data);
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
      // Active = Driver tersedia (available, active, aktif)
      searchFiltered = searchFiltered.filter(driver =>
        driver.status?.toLowerCase() === 'available' || 
        driver.status?.toLowerCase() === 'active' || 
        driver.status?.toLowerCase() === 'aktif'
      );
    } else if (statusFilter === 'Inactive') {
      // Inactive = Driver sedang bertugas (busy, on_trip, off_duty, inactive)
      searchFiltered = searchFiltered.filter(driver =>
        driver.status?.toLowerCase() === 'busy' ||
        driver.status?.toLowerCase() === 'on_trip' ||
        driver.status?.toLowerCase() === 'on trip' ||
        driver.status?.toLowerCase() === 'off_duty' ||
        driver.status?.toLowerCase() === 'off duty' ||
        driver.status?.toLowerCase() === 'inactive'
      );
    }

    // Apply sorting
    if (sortField && sortField !== 'no') {
      searchFiltered = [...searchFiltered].sort((a, b) => {
        let aValue = a[sortField] || '';
        let bValue = b[sortField] || '';

        // Handle different data types
        if (sortField === 'nip' || sortField === 'tripCount') {
          // Numeric sort for NIP and tripCount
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
    } else if (!sortField) {
      // Default: Sort by createdAt DESC (newest first) or UUID DESC as fallback
      searchFiltered = [...searchFiltered].sort((a, b) => {
        if (a.createdAt && b.createdAt) {
          // Sort by createdAt descending (newest first)
          return new Date(b.createdAt) - new Date(a.createdAt);
        } else if (a.uuid && b.uuid) {
          // Fallback: Sort by UUID descending (newer UUIDs are typically larger)
          return b.uuid.localeCompare(a.uuid);
        }
        return 0;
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

  const handleDetail = (driverUuid) => {
    navigate(`/pengemudi/data/detail/${driverUuid}`);
  };

  const handleWhatsApp = (noHp) => {
    if (!noHp) {
      alert("Nomor HP tidak tersedia");
      return;
    }
    // Bersihkan nomor HP dari karakter non-numeric kecuali tanda +
    let phoneNumber = noHp.replace(/[^\d+]/g, '');
    
    // Jika nomor dimulai dengan +, hilangkan + untuk format wa.me
    if (phoneNumber.startsWith('+')) {
      phoneNumber = phoneNumber.substring(1);
    }
    
    // Pastikan nomor dimulai dengan 62 untuk Indonesia
    if (!phoneNumber.startsWith('62')) {
      // Jika nomor dimulai dengan 0, ganti dengan 62
      if (phoneNumber.startsWith('0')) {
        phoneNumber = '62' + phoneNumber.substring(1);
      } else {
        phoneNumber = '62' + phoneNumber;
      }
    }
    
    // Buka WhatsApp
    window.open(`https://wa.me/${phoneNumber}`, '_blank');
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

  // Check if user is Admin
  const isAdmin = role === "Superadmin" || role === "Human Resource Development" || role === "Administrator";
  
  if (!isAdmin) {
    return (
      <Layout>
        <div className="bg-white rounded-[8px] min-h-screen flex items-center justify-center">
          <div className="text-center">
            <h1 className="text-2xl font-bold text-gray-800 mb-4">Akses Ditolak</h1>
            <p className="text-gray-600">Halaman ini hanya dapat diakses oleh Admin.</p>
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
            Perjalanan
          </h1>
        </div>
        <h1 className="text-[#9C9C9C] ml-4 mt-1">
          Data Perjalanan Pengemudi
        </h1>

        <div className="p-2 sm:p-4 mt-2">
          <div className="mb-4 flex flex-col sm:flex-row sm:items-center space-y-4 sm:space-y-0 sm:space-x-4">
            <div className="relative">
              <FaSearch className="absolute left-3 top-1/2 transform -translate-y-1/2 text-gray-400" />
              <input
                type="text"
                placeholder="Cari pengemudi..."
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
                          onClick={() => handleSort('nip')}
                          className="flex items-center hover:text-gray-700 cursor-pointer"
                        >
                          NIK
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
                        <button
                          onClick={() => handleSort('tripCount')}
                          className="flex items-center hover:text-gray-700 cursor-pointer"
                        >
                          JUMLAH PERJALANAN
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
                          {(() => {
                            const statusInfo = getSimplifiedDriverStatus(driver.status);
                            return (
                              <span className={`px-2 py-1 rounded-full text-xs font-semibold ${
                                driver.status?.toLowerCase() === "available" || driver.status?.toLowerCase() === "active" || driver.status?.toLowerCase() === "aktif"
                                  ? "bg-[#E2FCF3] border border-[#8ADFC3] text-[#0EA976]"
                                  : driver.status?.toLowerCase() === "on_trip" || driver.status?.toLowerCase() === "on trip"
                                  ? "bg-[#FFE5E6] border border-[#FD8A8A] text-[#FF5656]"
                                  : driver.status?.toLowerCase() === "busy"
                                  ? "bg-[#FFF3E6] border border-[#FFD6AD] text-[#FF8000]"
                                  : driver.status?.toLowerCase() === "off_duty" || driver.status?.toLowerCase() === "off duty" || driver.status?.toLowerCase() === "inactive"
                                  ? "bg-[#FFE5E6] border border-[#FD8A8A] text-[#FF5656]"
                                  : "bg-gray-100 text-gray-800"
                              }`}>
                                {statusInfo.text}
                              </span>
                            );
                          })()}
                        </td>
                        <td className="py-3 sm:py-4 px-2 sm:px-4 whitespace-nowrap text-xs sm:text-sm text-gray-900">
                          {driver.tripCount || 0}
                        </td>
                        <td className="py-3 sm:py-4 px-2 sm:px-4 whitespace-nowrap text-sm font-medium">
                          <div className="flex space-x-2 items-center">
                            <button
                              onClick={() => handleDetail(driver.uuid)}
                              className="text-blue-600 hover:text-blue-900 p-1 cursor-pointer"
                              title="Detail"
                            >
                              <FaEye />
                            </button>
                            {driver.no_hp && (
                              <button
                                onClick={() => handleWhatsApp(driver.no_hp)}
                                className="text-[#25D366] hover:text-[#128C7E] p-1 cursor-pointer"
                                title="WhatsApp"
                              >
                                <FaWhatsapp />
                              </button>
                            )}
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              {filteredDrivers.length > 0 && (
                <div className="flex items-center justify-between gap-3 mt-4 px-4 py-3 bg-white border-t border-gray-200">
                  <div className="flex items-center space-x-2 flex-nowrap">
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
    </Layout>
  );
};

export default DataPengemudi;
