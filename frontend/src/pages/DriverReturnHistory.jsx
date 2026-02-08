import React, { useState, useEffect, useMemo, useRef } from 'react';
import { apiUrl, API_BASE } from "../utils/apiBase";
import { FaEye, FaChevronLeft, FaChevronRight, FaSearch, FaSort } from 'react-icons/fa';
import Layout from './Layout';
import { useNavigate, useLocation } from 'react-router-dom';
import { useSelector } from 'react-redux';
import useSocket from '../hooks/useSocket';

const DriverReturnHistory = () => {
  const [returnData, setReturnData] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [currentPage, setCurrentPage] = useState(1);
  const [itemsPerPage, setItemsPerPage] = useState(5);
  const [isDropdownOpen, setIsDropdownOpen] = useState(false);
  const [dropdownDirection, setDropdownDirection] = useState('below');
  const dropdownRef = useRef(null);
  const [sortField, setSortField] = useState(null);
  const [sortDirection, setSortDirection] = useState('asc');
  const navigate = useNavigate();
  const location = useLocation();
  const { role, user } = useSelector((state) => state.auth);
  const { socket } = useSocket(role, user?.uuid);

  const fetchReturnData = async () => {
    try {
      setLoading(true);
      const response = await fetch(apiUrl(`/driver/history/${user?.uuid}`), {
        credentials: 'include',
      });

      if (!response.ok) {
        throw new Error('Gagal mengambil data return');
      }

      const data = await response.json();
      // Hanya tampilkan data Returned dan Late (milik driver sendiri)
      const filteredData = data.filter(item => {
        const status = item.status?.toLowerCase();
        const isReturned = status === 'returned';
        const isLate = item.is_late_return === true;
        return isReturned || isLate;
      });
      setReturnData(filteredData);
    } catch (err) {
      console.error('Error fetching return data:', err);
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (role === 'Driver' && user?.uuid) {
      fetchReturnData();
    }
  }, [role, user?.uuid]);

  useEffect(() => {
    if (!socket) return;

    const handleReturnApproved = () => {
      fetchReturnData();
    };

    const handleRequestUpdated = () => {
      fetchReturnData();
    };

    socket.on('return-approved', handleReturnApproved);
    socket.on('request-updated', handleRequestUpdated);

    return () => {
      socket.off('return-approved', handleReturnApproved);
      socket.off('request-updated', handleRequestUpdated);
    };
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

  const handleViewDetail = (returnItem) => {
    if (!returnItem?.uuid) return;
    navigate(`/return-pending/detail/${returnItem.uuid}`, {
      state: {
        from: `${location.pathname}${location.search}`
      }
    });
  };

  const handlePreviousPage = () => {
    if (currentPage > 1) {
      setCurrentPage(currentPage - 1);
    }
  };

  const handleNextPage = () => {
    if (currentPage < totalPages) {
      setCurrentPage(currentPage + 1);
    }
  };

  const handlePageChange = (page) => {
    if (page >= 1 && page <= totalPages) {
      setCurrentPage(page);
    }
  };

  const handleSearchChange = (e) => {
    setSearchQuery(e.target.value);
    setCurrentPage(1);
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

  const formatDate = (dateString) => {
    if (!dateString) return '-';
    const date = new Date(dateString);
    return date.toLocaleString('id-ID', {
      weekday: 'long',
      year: 'numeric',
      month: 'long',
      day: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
      timeZone: 'Asia/Jakarta'
    });
  };

  const getReturnStatus = (item) => {
    if (item.status?.toLowerCase() === 'returned') {
      return 'Returned';
    } else if (item.is_late_return) {
      return 'Late';
    } else if (item.status?.toLowerCase() === 'return_pending') {
      return 'Return Pending';
    }
    return 'Unknown';
  };

  const getReturnStatusColor = (item) => {
    if (item.status?.toLowerCase() === 'returned') {
      return 'bg-[#E2FCF3] border border-[#8ADFC3] text-[#0EA976]';
    } else if (item.is_late_return) {
      return 'bg-red-100 border border-red-300 text-red-800';
    } else if (item.status?.toLowerCase() === 'return_pending') {
      return 'bg-[#FFF7D6] border border-[#FFDB00] text-[#FF9500]';
    }
    return 'bg-gray-100 text-gray-800';
  };

  const handleToggleDropdown = () => {
    if (!isDropdownOpen && dropdownRef.current) {
      const rect = dropdownRef.current.getBoundingClientRect();
      const spaceBelow = window.innerHeight - rect.bottom;
      const estimatedDropdownHeight = 200;
      setDropdownDirection(spaceBelow < estimatedDropdownHeight ? 'above' : 'below');
    }
    setIsDropdownOpen(!isDropdownOpen);
  };

  const handleItemsPerPageChange = (value) => {
    setItemsPerPage(Number(value));
    setCurrentPage(1);
    setIsDropdownOpen(false);
  };

  // Filter and search
  const filteredData = useMemo(() => {
    let filtered = [...returnData];

    // Search filter
    if (searchQuery) {
      const query = searchQuery.toLowerCase();
      filtered = filtered.filter(item => {
        const userName = item.user?.name?.toLowerCase() || '';
        const mobilInfo = `${item.mobil?.merk || ''} ${item.mobil?.no_polisi || ''}`.toLowerCase();
        const purpose = item.purpose?.toLowerCase() || '';
        return userName.includes(query) || 
               mobilInfo.includes(query) || 
               purpose.includes(query);
      });
    }

    // Sort
    if (sortField) {
      filtered.sort((a, b) => {
        let aValue, bValue;
        
        switch (sortField) {
          case 'no':
            return 0;
          case 'user':
            aValue = a.user?.name || '';
            bValue = b.user?.name || '';
            break;
          case 'mobil':
            aValue = `${a.mobil?.merk || ''} ${a.mobil?.no_polisi || ''}`;
            bValue = `${b.mobil?.merk || ''} ${b.mobil?.no_polisi || ''}`;
            break;
          case 'borrowed_at_plan':
            aValue = new Date(a.borrowed_at_plan);
            bValue = new Date(b.borrowed_at_plan);
            break;
          case 'returned_at_plan':
            aValue = new Date(a.returned_at_plan);
            bValue = new Date(b.returned_at_plan);
            break;
          case 'status':
            aValue = getReturnStatus(a);
            bValue = getReturnStatus(b);
            break;
          default:
            return 0;
        }

        if (aValue < bValue) return sortDirection === 'asc' ? -1 : 1;
        if (aValue > bValue) return sortDirection === 'asc' ? 1 : -1;
        return 0;
      });
    }

    return filtered;
  }, [returnData, searchQuery, sortField, sortDirection]);

  const totalPages = Math.ceil(filteredData.length / itemsPerPage);
  const paginatedData = useMemo(() => {
    const startIndex = (currentPage - 1) * itemsPerPage;
    return filteredData.slice(startIndex, startIndex + itemsPerPage);
  }, [filteredData, currentPage, itemsPerPage]);

  if (role !== 'Driver') {
    return (
      <Layout>
        <div className="bg-white rounded-[8px] min-h-screen flex items-center justify-center">
          <div className="text-center">
            <h1 className="text-2xl font-bold text-gray-800 mb-4">Akses Ditolak</h1>
            <p className="text-gray-600">Anda tidak memiliki izin untuk melihat halaman ini.</p>
          </div>
        </div>
      </Layout>
    );
  }

  if (loading) {
    return (
      <Layout>
        <div className="bg-white rounded-[8px] min-h-screen flex items-center justify-center">
          <div className="text-center">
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
        <div className="bg-white rounded-[8px] min-h-screen flex items-center justify-center">
          <div className="text-center">
            <p className="text-red-600">{error}</p>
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
            Riwayat Return
          </h1>
        </div>
        <h2 className="text-[#9C9C9C] ml-4 mt-1">
          Data Return Mobil
        </h2>

        <div className="p-2 sm:p-4 mt-2">
          <div className="mb-4 flex flex-col sm:flex-row sm:items-center space-y-4 sm:space-y-0 sm:space-x-4">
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
              <p className="mt-2 text-gray-600">Memuat data return...</p>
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
                          onClick={() => handleSort('user')}
                          className="flex items-center hover:text-gray-700 cursor-pointer"
                        >
                          PEMINJAM
                          <FaSort className="ml-1" style={{ color: '#93B8EC' }} />
                        </button>
                      </th>
                      <th className="py-2 sm:py-3 px-2 sm:px-4 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                        <button
                          onClick={() => handleSort('mobil')}
                          className="flex items-center hover:text-gray-700 cursor-pointer"
                        >
                          MOBIL
                          <FaSort className="ml-1" style={{ color: '#93B8EC' }} />
                        </button>
                      </th>
                      <th className="py-2 sm:py-3 px-2 sm:px-4 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                        <button
                          onClick={() => handleSort('borrowed_at_plan')}
                          className="flex items-center hover:text-gray-700 cursor-pointer"
                        >
                          WAKTU PINJAM
                          <FaSort className="ml-1" style={{ color: '#93B8EC' }} />
                        </button>
                      </th>
                      <th className="py-2 sm:py-3 px-2 sm:px-4 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                        <button
                          onClick={() => handleSort('returned_at_plan')}
                          className="flex items-center hover:text-gray-700 cursor-pointer"
                        >
                          WAKTU KEMBALI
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
                    {paginatedData.length === 0 ? (
                      <tr>
                        <td colSpan="7" className="py-8 text-center text-gray-500">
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
                            {item.mobil ? `${item.mobil.merk} - ${item.mobil.no_polisi}` : "-"}
                          </td>
                          <td className="py-2 sm:py-3 px-2 sm:px-4 whitespace-nowrap text-xs sm:text-sm text-gray-900">
                            {formatDate(item.borrowed_at_plan)}
                          </td>
                          <td className="py-2 sm:py-3 px-2 sm:px-4 whitespace-nowrap text-xs sm:text-sm text-gray-900">
                            {formatDate(item.returned_at_plan)}
                          </td>
                          <td className="py-2 sm:py-3 px-2 sm:px-4 whitespace-nowrap text-xs sm:text-sm text-gray-900">
                            <span
                              className={`px-2 py-1 rounded-full text-xs font-semibold ${getReturnStatusColor(item)}`}
                            >
                              {getReturnStatus(item)}
                            </span>
                          </td>
                          <td className="py-2 sm:py-3 px-2 sm:px-4 whitespace-nowrap text-sm font-medium">
                            <div className="flex space-x-2 items-center">
                              <button
                                onClick={() => handleViewDetail(item)}
                                className="text-blue-600 hover:text-blue-900 p-1 cursor-pointer"
                                title="Lihat Detail"
                              >
                                <FaEye className="w-4 h-4" />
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
          )}

              {filteredData.length > 0 && (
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
                      <span>
                        dari <span className="font-bold">{filteredData.length}</span> Data
                      </span>
                    </div>
                  </div>
                  <div className="max-w-full overflow-x-auto flex-shrink-0">
                    <nav className="relative z-0 inline-flex rounded-md space-x-1 text-[14px]">
                      <button
                        onClick={handlePreviousPage}
                        disabled={currentPage === 1 || totalPages === 0}
                        className="relative inline-flex items-center px-3 py-2 text-sm font-medium text-gray-500 hover:bg-gray-50 disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer"
                      >
                        <span className="sr-only">Previous</span>
                        <FaChevronLeft className="h-4 w-4" />
                      </button>
                      {totalPages <= 5
                        ? Array.from({ length: totalPages || 1 }, (_, i) => (
                            <button
                              key={i + 1}
                              onClick={() => handlePageChange(i + 1)}
                              disabled={totalPages === 0}
                              className={`hidden sm:inline-flex items-center px-2 py-1 text-sm font-medium cursor-pointer ${
                                currentPage === i + 1 ? 'z-10 rounded-md bg-[#2671D9] text-white' : 'text-gray-500 hover:bg-gray-50'
                              } ${totalPages === 0 ? 'opacity-50 cursor-not-allowed' : ''}`}
                            >
                              {i + 1}
                            </button>
                          ))
                        : (
                            <>
                              {currentPage <= 3 ? (
                                <>
                                  {Array.from({ length: 5 }, (_, i) => (
                                    <button
                                      key={i + 1}
                                      onClick={() => handlePageChange(i + 1)}
                                      className={`hidden sm:inline-flex items-center px-2 py-1 text-sm font-medium cursor-pointer ${
                                        currentPage === i + 1 ? 'z-10 bg-[#2671D9] text-white' : 'text-gray-500 hover:bg-gray-50'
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
                                          currentPage === page ? 'z-10 bg-[#2671D9] text-white' : 'text-gray-500 hover:bg-gray-50'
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
                                          currentPage === page ? 'z-10 bg-[#2671D9] text-white' : 'text-gray-500 hover:bg-gray-50'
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
                        disabled={currentPage === totalPages || totalPages === 0}
                        className="relative inline-flex items-center px-3 py-2 text-sm font-medium text-gray-500 hover:bg-gray-50 disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer"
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
    </Layout>
  );
};

export default DriverReturnHistory;

