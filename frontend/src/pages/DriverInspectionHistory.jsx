import React, { useEffect, useMemo, useRef, useState } from 'react';
import { apiUrl, API_BASE } from "../utils/apiBase";
import { useNavigate, useLocation } from 'react-router-dom';
import { useSelector } from 'react-redux';
import Layout from './Layout';
import useSocket from '../hooks/useSocket';
import { FaChevronLeft, FaChevronRight, FaEye, FaSearch, FaSort } from 'react-icons/fa';

const getInspectionStatusValue = (inspection) =>
  (inspection?.inspectionData?.inspection_status ||
    inspection?.inspection_status ||
    inspection?.status ||
    '').toLowerCase();

const getInspectionStatus = (inspection) => {
  const status = getInspectionStatusValue(inspection);
  if (status === 'approved') return 'Approved';
  if (status === 'rejected') return 'Rejected';
  if (status === 'pending') return 'Pending';
  return inspection?.inspectionData ? 'Tidak Diketahui' : 'Belum Diperiksa';
};

const getInspectionStatusColor = (inspection) => {
  const status = getInspectionStatusValue(inspection);
  if (status === 'approved') return 'bg-[#E3F2FD] border border-[#90CAF9] text-[#1976D2]';
  if (status === 'rejected') return 'bg-[#FFE5E6] border border-[#FD8A8A] text-[#FF5656]';
  if (status === 'pending') return 'bg-[#FFF7D6] border border-[#FFDB00] text-[#FF9500]';
  return 'bg-gray-100 text-gray-800';
};

const DriverInspectionHistory = () => {
  const navigate = useNavigate();
  const location = useLocation();
  const { role, user } = useSelector((state) => state.auth);
  const [inspections, setInspections] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [sortField, setSortField] = useState(null);
  const [sortDirection, setSortDirection] = useState('asc');
  const [currentPage, setCurrentPage] = useState(1);
  const [itemsPerPage, setItemsPerPage] = useState(5);
  const [isDropdownOpen, setIsDropdownOpen] = useState(false);
  const [dropdownDirection, setDropdownDirection] = useState('below');
  const dropdownRef = useRef(null);

  const userRole = role || 'Driver';
  const userId = user?.uuid;
  const { socket } = useSocket(userRole, userId);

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

  const fetchInspections = async () => {
    try {
      setLoading(true);
      const response = await fetch(apiUrl("/driver/inspections/history"), {
        credentials: 'include'
      });
      if (!response.ok) {
        throw new Error('Gagal mengambil riwayat inspeksi');
      }
      const result = await response.json();
      const data = result?.data || result;
      setInspections(Array.isArray(data) ? data : []);
    } catch (err) {
      console.error('Error fetching driver inspection history:', err);
      setError(err.message || 'Gagal mengambil riwayat inspeksi');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (role === 'Driver' || role === 'Cars Coordinator' || role === 'Superadmin' || role === 'Human Resource Development' || role === 'Administrator') {
      fetchInspections();
    }
  }, [role]);

  useEffect(() => {
    if (!socket) return;

    const refreshInspections = () => {
      fetchInspections();
    };

    const handleNewNotification = (notification) => {
      if (notification?.type === 'inspection_rejected' || notification?.type === 'inspection_pending') {
        fetchInspections();
      }
    };

    socket.on('inspection-updated', refreshInspections);
    socket.on('new-notification', handleNewNotification);

    return () => {
      socket.off('inspection-updated', refreshInspections);
      socket.off('new-notification', handleNewNotification);
    };
  }, [socket]);

  const filteredInspections = useMemo(() => {
    let filtered = inspections.map((item) => {
      let inspectionData = item.inspectionData;
      if (!inspectionData && item.inspection_data) {
        try {
          inspectionData = JSON.parse(item.inspection_data);
        } catch {
          inspectionData = null;
        }
      }
      return {
        ...item,
        inspectionData
      };
    });

    if (searchQuery) {
      const query = searchQuery.toLowerCase();
      filtered = filtered.filter((item) => {
        const borrower = item.user?.name?.toLowerCase() || '';
        const mobilInfo = `${item.mobil?.merk || ''} ${item.mobil?.no_polisi || ''}`.toLowerCase();
        const purpose = item.purpose?.toLowerCase() || '';
        return borrower.includes(query) || mobilInfo.includes(query) || purpose.includes(query);
      });
    }

    if (sortField) {
      filtered = [...filtered].sort((a, b) => {
        let aValue;
        let bValue;
        switch (sortField) {
          case 'index':
            aValue = inspections.indexOf(a);
            bValue = inspections.indexOf(b);
            break;
          case 'name':
            aValue = (a.user?.name || '').toLowerCase();
            bValue = (b.user?.name || '').toLowerCase();
            break;
          case 'mobil':
            aValue = `${a.mobil?.merk || ''} ${a.mobil?.no_polisi || ''}`.toLowerCase();
            bValue = `${b.mobil?.merk || ''} ${b.mobil?.no_polisi || ''}`.toLowerCase();
            break;
          case 'borrowed_at_plan':
            aValue = new Date(a.borrowed_at_plan || 0).getTime();
            bValue = new Date(b.borrowed_at_plan || 0).getTime();
            break;
          case 'returned_at_plan':
            aValue = new Date(a.returned_at_plan || 0).getTime();
            bValue = new Date(b.returned_at_plan || 0).getTime();
            break;
          case 'status':
            aValue = getInspectionStatusValue(a);
            bValue = getInspectionStatusValue(b);
            break;
          default:
            aValue = 0;
            bValue = 0;
        }

        if (aValue < bValue) return sortDirection === 'asc' ? -1 : 1;
        if (aValue > bValue) return sortDirection === 'asc' ? 1 : -1;
        return 0;
      });
    }

    return filtered;
  }, [inspections, searchQuery, sortField, sortDirection]);

  const totalPages = Math.max(1, Math.ceil(filteredInspections.length / itemsPerPage));

  const paginatedInspections = useMemo(() => {
    const startIndex = (currentPage - 1) * itemsPerPage;
    return filteredInspections.slice(startIndex, startIndex + itemsPerPage);
  }, [filteredInspections, currentPage, itemsPerPage]);

  const handleSort = (field) => {
    if (sortField === field) {
      setSortDirection(sortDirection === 'asc' ? 'desc' : 'asc');
    } else {
      setSortField(field);
      setSortDirection('asc');
    }
  };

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

  const handleToggleDropdown = () => {
    if (!isDropdownOpen && dropdownRef.current) {
      const rect = dropdownRef.current.getBoundingClientRect();
      const spaceBelow = window.innerHeight - rect.bottom;
      const estimatedDropdownHeight = 200;
      if (spaceBelow < estimatedDropdownHeight) {
        setDropdownDirection('above');
      } else {
        setDropdownDirection('below');
      }
    }
    setIsDropdownOpen((prev) => !prev);
  };

  const handleItemsPerPageChange = (value) => {
    setItemsPerPage(Number(value));
    setCurrentPage(1);
    setIsDropdownOpen(false);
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

  if (!(role === 'Driver' || role === 'Cars Coordinator' || role === 'Superadmin' || role === 'Human Resource Development' || role === 'Administrator')) {
    return (
      <Layout>
        <div className="bg-white rounded-[8px] min-h-screen flex items-center justify-center">
          <div className="text-center">
            <h1 className="text-2xl font-bold text-gray-800 mb-4">Akses Ditolak</h1>
            <p className="text-gray-600">Anda tidak memiliki izin untuk melihat riwayat inspeksi.</p>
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
            Riwayat Inspeksi
          </h1>
        </div>
        <h1 className="text-[#9C9C9C] ml-4 mt-1">
          Data Riwayat Inspeksi Mobil
        </h1>

        <div className="p-4 mt-2">
          <div className="mb-4 flex flex-col sm:flex-row sm:items-center sm:justify-between space-y-4 sm:space-y-0">
            <div className="relative">
              <FaSearch className="absolute left-3 top-1/2 transform -translate-y-1/2 text-gray-400" />
              <input
                type="text"
                placeholder="Cari inspeksi..."
                value={searchQuery}
                onChange={(e) => {
                  setSearchQuery(e.target.value);
                  setCurrentPage(1);
                }}
                className="w-full sm:w-[220px] max-w-md pl-10 pr-4 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-[#2671D9] focus:border-transparent"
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
                          onClick={() => handleSort('index')}
                          className="flex items-center hover:text-gray-700 cursor-pointer select-none"
                        >
                          No
                          <FaSort className="ml-1" style={{ color: '#93B8EC' }} />
                        </button>
                      </th>
                      <th className="py-2 sm:py-3 px-2 sm:px-4 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                        <button
                          onClick={() => handleSort('name')}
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
                    {paginatedInspections.map((item, index) => (
                      <tr key={item.uuid || `inspection-${index}`} className="hover:bg-gray-50">
                        <td className="py-3 sm:py-4 px-2 sm:px-4 whitespace-nowrap text-xs sm:text-sm text-gray-900">
                          {(currentPage - 1) * itemsPerPage + index + 1}
                        </td>
                        <td className="py-3 sm:py-4 px-2 sm:px-4 whitespace-nowrap text-xs sm:text-sm text-gray-900">
                          {item.user?.name || '-'}
                        </td>
                        <td className="py-3 sm:py-4 px-2 sm:px-4 whitespace-nowrap text-xs sm:text-sm text-gray-900">
                          {item.mobil ? `${item.mobil.merk || ''} ${item.mobil.no_polisi || ''}`.trim() : '-'}
                        </td>
                        <td className="py-3 sm:py-4 px-2 sm:px-4 whitespace-nowrap text-xs sm:text-sm text-gray-900">
                          {formatDate(item.borrowed_at_plan)}
                        </td>
                        <td className="py-3 sm:py-4 px-2 sm:px-4 whitespace-nowrap text-xs sm:text-sm text-gray-900">
                          {formatDate(item.returned_at_plan)}
                        </td>
                        <td className="py-3 sm:py-4 px-2 sm:px-4 whitespace-nowrap text-xs sm:text-sm text-gray-900">
                          <span className={`px-2 py-1 rounded-full text-xs font-semibold ${getInspectionStatusColor(item)}`}>
                            {getInspectionStatus(item)}
                          </span>
                        </td>
                        <td className="py-3 sm:py-4 px-2 sm:px-4 whitespace-nowrap text-sm font-medium">
                          <button
                            onClick={() => navigate(`/inspection/detail/${item.uuid}`, {
                              state: {
                                from: `${location.pathname}${location.search}`
                              }
                            })}
                            className="text-blue-600 hover:text-blue-900 p-1 sm:p-2 cursor-pointer"
                            title="Detail"
                          >
                            <FaEye className="text-[12px] sm:text-[14px]" />
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              {filteredInspections.length > 0 && (
                <div className="flex items-center justify-between gap-3 mt-4 px-4 py-3 bg-white border-t border-gray-200">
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
                          className={`w-3 h-4 ml-1 transition-transform duration-200 ${isDropdownOpen ? 'rotate-180' : ''}`}
                          fill="none"
                          stroke="currentColor"
                          viewBox="0 0 24 24"
                        >
                          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 9l-7 7-7-7" />
                        </svg>
                      </button>
                      {isDropdownOpen && (
                        <div
                          className={`absolute left-0 bg-white border border-[#E5E7E9] rounded-b-lg shadow-lg z-10 min-w-[45px] ${
                            dropdownDirection === 'below' ? 'top-full mt-1' : 'bottom-full mb-1'
                          }`}
                        >
                          {[5, 7, 10].map((option) => (
                            <button
                              key={option}
                              type="button"
                              onClick={() => handleItemsPerPageChange(option)}
                              className={`w-full px-3 py-2 text-sm text-gray-700 hover:bg-[#2671D9] hover:text-white border-b border-[#E5E7E9] last:border-b-0 ${
                                option === itemsPerPage ? 'bg-[#2671D9] text-white' : ''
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
                      <div className="font-bold mr-1 ml-1">{filteredInspections.length}</div>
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
                            currentPage === i + 1 ? 'z-10 rounded-md bg-[#2671D9] text-white' : 'text-gray-500 hover:bg-gray-50'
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
                                  currentPage === i + 1 ? 'z-10 bg-[#2671D9] text-white' : 'text-gray-500 hover:bg-gray-50'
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
                                    currentPage === page ? 'z-10 bg-[#2671D9] text-white' : 'text-gray-500 hover:bg-gray-50'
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

              {!loading && !error && filteredInspections.length === 0 && (
                <div className="text-center py-8 text-gray-500">
                  Tidak Ada Data
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </Layout>
  );
};

export default DriverInspectionHistory;
