import React, { useState, useEffect, useRef } from 'react';
import { apiUrl, API_BASE } from "../utils/apiBase";
import { useSelector } from 'react-redux';
import { FaMoneyBillWave, FaUpload, FaTrash, FaWallet } from 'react-icons/fa';
import Layout from './Layout';
import ConfirmModal from '../components/ConfirmModal';
import { compressImage, validateImage } from '../utils/imageCompression';

const FinanceAdvance = () => {
  const { role } = useSelector((state) => state.auth);
  const [employees, setEmployees] = useState([]);
  const [employeesLoading, setEmployeesLoading] = useState(false);
  const [drivers, setDrivers] = useState([]);
  const [driversLoading, setDriversLoading] = useState(false);
  const [userType, setUserType] = useState('Employee'); // 'Employee' or 'Driver'
  
  // Form state for transfer dana (Top Up Saldo)
  const [transferLoading, setTransferLoading] = useState(false);
  const [selectedEmployeeId, setSelectedEmployeeId] = useState('');
  const [transferAmount, setTransferAmount] = useState('');
  const [transferDescription, setTransferDescription] = useState('');
  const [transferDate, setTransferDate] = useState(new Date().toISOString().split('T')[0]);
  const [transferProofFiles, setTransferProofFiles] = useState([]);
  const [showConfirmModal, setShowConfirmModal] = useState(false);
  const [isCompressing, setIsCompressing] = useState(false);
  const transferProofInputRef = useRef(null);

  useEffect(() => {
    if (role === 'Finance') {
      fetchEmployees();
      fetchDrivers();
    }
  }, [role]);

  // Re-fetch drivers when switching to Driver type (if not already loaded)
  useEffect(() => {
    if (role === 'Finance' && userType === 'Driver' && drivers.length === 0 && !driversLoading) {
      console.log('Re-fetching drivers because userType changed to Driver');
      fetchDrivers();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [userType]);
  
  const fetchEmployees = async () => {
    try {
      setEmployeesLoading(true);
      const response = await fetch(apiUrl("/users/employees/for-request"), {
        credentials: 'include'
      });
      if (!response.ok) {
        throw new Error('Gagal mengambil data employee');
      }
      const data = await response.json();
      setEmployees(Array.isArray(data) ? data : []);
    } catch (err) {
      console.error('fetchEmployees error:', err);
    } finally {
      setEmployeesLoading(false);
    }
  };

  const fetchDrivers = async () => {
    try {
      setDriversLoading(true);
      const response = await fetch(apiUrl("/users/drivers/for-request"), {
        credentials: 'include'
      });
      
      if (!response.ok) {
        const errorText = await response.text();
        console.error('fetchDrivers error response:', response.status, errorText);
        throw new Error(`Gagal mengambil data driver: ${response.status}`);
      }
      
      const data = await response.json();
      console.log('Fetched drivers data:', data);
      
      // Handle both array and object response
      let driversArray = [];
      if (Array.isArray(data)) {
        driversArray = data;
      } else if (data && Array.isArray(data.data)) {
        driversArray = data.data;
      } else if (data && typeof data === 'object') {
        // If single object, wrap in array
        driversArray = [data];
      }
      
      console.log('Drivers array after processing:', driversArray);
      console.log('Number of drivers:', driversArray.length);
      
      setDrivers(driversArray);
    } catch (err) {
      console.error('fetchDrivers error:', err);
      setDrivers([]); // Set empty array on error
    } finally {
      setDriversLoading(false);
    }
  };

  const handleTransferProofUpload = async (e) => {
    const files = Array.from(e.target.files);
    if (files.length === 0) return;
    
    if (files.length > 5) {
      alert('Maksimal 5 file');
      e.target.value = ''; // Reset input
      return;
    }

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
    setTransferProofFiles(prev => prev.filter((_, i) => i !== index));
  };

  const handleTransferDana = () => {
    // Validasi
    if (!selectedEmployeeId) {
      alert(`Pilih ${userType === 'Employee' ? 'employee' : 'driver'} terlebih dahulu`);
      return;
    }

    const normalizedAmount = transferAmount.replace(/[^\d]/g, '');
    if (!normalizedAmount) {
      alert('Jumlah dana harus diisi');
      return;
    }

    const numericAmount = Number(normalizedAmount);
    if (Number.isNaN(numericAmount) || numericAmount <= 0) {
      alert('Jumlah dana harus lebih besar dari 0');
      return;
    }

    if (!transferProofFiles || transferProofFiles.length === 0) {
      alert('Bukti transfer wajib diupload');
      return;
    }

    // Show confirm modal
    setShowConfirmModal(true);
  };

  const executeTransferDana = async () => {
    const normalizedAmount = transferAmount.replace(/[^\d]/g, '');

    setTransferLoading(true);
    try {
      const formData = new FormData();
      
      // Append files
      transferProofFiles.forEach((file) => {
        formData.append('transferProof', file);
      });

      // Append form data
      formData.append('userId', selectedEmployeeId);
      formData.append('amount', normalizedAmount);
      formData.append('description', transferDescription.trim());
      formData.append('transferDate', transferDate);

      const response = await fetch(apiUrl("/finance/wallet/transfer"), {
        method: 'POST',
        credentials: 'include',
        body: formData
      });

      if (!response.ok) {
        const text = await response.text();
        let message = 'Gagal transfer dana';
        try {
          const data = JSON.parse(text);
          message = data.message || data.msg || message;
        } catch {
          message = text || message;
        }
        throw new Error(message);
      }

      await response.json();
      
      // Reset input file value first
      if (transferProofInputRef.current) {
        transferProofInputRef.current.value = '';
      }
      
      // Reset form
      resetTransferForm();
      
      // Close modal
      setShowConfirmModal(false);
    } catch (error) {
      // Don't close modal on error so user can retry
      alert(error.message);
    } finally {
      setTransferLoading(false);
    }
  };

  const resetTransferForm = () => {
    setSelectedEmployeeId('');
    setTransferAmount('');
    setTransferDescription('');
    setTransferDate(new Date().toISOString().split('T')[0]);
    setTransferProofFiles([]);
    // Reset input file value
    if (transferProofInputRef.current) {
      transferProofInputRef.current.value = '';
    }
    // Reset userType to Employee
    setUserType('Employee');
  };

  return (
    <Layout>
      <div className="bg-white rounded-[8px] min-h-screen">
        {/* Header */}
        <div className="mb-6">
          <div className="flex">
            <div className="ml-4 mt-5 w-[6px] h-[28px] bg-[#1F5AAD]"></div>
            <h1 className="mt-5 font-bold text-xl text-[#333333] ml-1">
              Top Up Saldo
            </h1>
          </div>
          <h1 className="text-[#9C9C9C] ml-4 mt-1">
            Transfer dana ke saldo kas perusahaan
          </h1>
        </div>

        {/* Form Content */}
        <div className="bg-white border border-gray-200 rounded-lg p-6 shadow-sm ml-4 mr-4 mb-4">
          <div className="mb-6">
            <h3 className="text-lg font-semibold text-gray-800 flex items-center mb-2">
              <FaWallet className="mr-2 text-green-600" />
              Form Top Up Saldo
            </h3>
            <p className="text-sm text-gray-600">
              Lengkapi form di bawah ini untuk melakukan top up saldo kas perusahaan employee atau driver
            </p>
          </div>

          <div className="space-y-4">
            {/* Pilih Tipe User */}
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-2">
                Pilih Tipe User <span className="text-red-500">*</span>
              </label>
              <div className="flex gap-4">
                <label className="flex items-center cursor-pointer">
                  <input
                    type="radio"
                    name="userType"
                    value="Employee"
                    checked={userType === 'Employee'}
                    onChange={(e) => {
                      setUserType(e.target.value);
                      setSelectedEmployeeId(''); // Reset selection when switching
                    }}
                    className="mr-2 cursor-pointer"
                  />
                  <span className="text-sm text-gray-700">Employee</span>
                </label>
                <label className="flex items-center cursor-pointer">
                  <input
                    type="radio"
                    name="userType"
                    value="Driver"
                    checked={userType === 'Driver'}
                    onChange={(e) => {
                      setUserType(e.target.value);
                      setSelectedEmployeeId(''); // Reset selection when switching
                    }}
                    className="mr-2 cursor-pointer"
                  />
                  <span className="text-sm text-gray-700">Driver</span>
                </label>
              </div>
            </div>

            {/* Pilih Employee atau Driver */}
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-2">
                Pilih {userType === 'Employee' ? 'Employee' : 'Driver'} <span className="text-red-500">*</span>
              </label>
              <select
                value={selectedEmployeeId}
                onChange={(e) => {
                  setSelectedEmployeeId(e.target.value);
                }}
                className="w-full border border-gray-300 rounded px-3 py-2 focus:outline-none focus:ring-2 focus:ring-green-500"
                disabled={userType === 'Employee' ? employeesLoading : driversLoading}
              >
                <option value="">-- Pilih {userType === 'Employee' ? 'Employee' : 'Driver'} --</option>
                {userType === 'Employee' ? (
                  employees.length > 0 ? (
                    employees.map((emp) => (
                      <option key={emp.uuid} value={emp.uuid}>
                        {emp.name || 'Unknown'} {emp.nip ? `(${emp.nip})` : ''} - {emp.email || ''}
                      </option>
                    ))
                  ) : (
                    !employeesLoading && <option value="" disabled>Tidak ada employee tersedia</option>
                  )
                ) : (
                  drivers.length > 0 ? (
                    drivers.map((driver) => {
                      console.log('Rendering driver option:', driver);
                      return (
                        <option key={driver.uuid} value={driver.uuid}>
                          {driver.name || 'Unknown'} {driver.nip ? `(${driver.nip})` : ''} - {driver.email || ''}
                        </option>
                      );
                    })
                  ) : (
                    !driversLoading && <option value="" disabled>Tidak ada driver tersedia</option>
                  )
                )}
              </select>
              {(userType === 'Employee' ? employeesLoading : driversLoading) && (
                <p className="text-xs text-gray-500 mt-1">Memuat data {userType === 'Employee' ? 'employee' : 'driver'}...</p>
              )}
              {!employeesLoading && !driversLoading && userType === 'Driver' && drivers.length === 0 && (
                <p className="text-xs text-amber-600 mt-1">Tidak ada driver tersedia.</p>
              )}
              {!employeesLoading && !driversLoading && userType === 'Employee' && employees.length === 0 && (
                <p className="text-xs text-amber-600 mt-1">Tidak ada employee aktif tersedia</p>
              )}
              {/* Debug info - remove in production */}
              {userType === 'Driver' && (
                <p className="text-xs text-gray-400 mt-1">
                  Debug: Drivers count: {drivers.length}, Loading: {driversLoading ? 'Yes' : 'No'}
                </p>
              )}
            </div>

            {/* Jumlah Dana */}
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-2">
                Jumlah Dana (Rp) <span className="text-red-500">*</span>
              </label>
              <input
                type="text"
                value={transferAmount}
                onChange={(e) => {
                  const value = e.target.value.replace(/[^\d]/g, '');
                  const formatted = value.replace(/\B(?=(\d{3})+(?!\d))/g, '.');
                  setTransferAmount(formatted);
                }}
                placeholder="Contoh: 5.000.000"
                className="w-full border border-gray-300 rounded px-3 py-2 focus:outline-none focus:ring-2 focus:ring-green-500"
              />
            </div>

            {/* Tanggal Transfer */}
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-2">
                Tanggal Transfer <span className="text-red-500">*</span>
              </label>
              <input
                type="date"
                value={transferDate}
                onChange={(e) => setTransferDate(e.target.value)}
                max={new Date().toISOString().split('T')[0]}
                className="w-full border border-gray-300 rounded px-3 py-2 focus:outline-none focus:ring-2 focus:ring-green-500"
              />
            </div>

            {/* Keterangan */}
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-2">
                Keterangan
              </label>
              <textarea
                value={transferDescription}
                onChange={(e) => setTransferDescription(e.target.value)}
                placeholder="Jelaskan tujuan top up saldo..."
                rows={3}
                className="w-full border border-gray-300 rounded px-3 py-2 focus:outline-none focus:ring-2 focus:ring-green-500"
              />
            </div>

            {/* Upload Bukti Transfer */}
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-2">
                Bukti Transfer <span className="text-red-500">*</span>
                <span className="text-xs text-gray-500 ml-2">(Wajib, maksimal 5 file, Max 2MB setelah kompresi)</span>
              </label>
              <div className="border-2 border-dashed border-gray-300 rounded-lg p-4">
                <input
                  type="file"
                  id="transfer-proof-upload"
                  ref={transferProofInputRef}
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
                  <span className="text-sm text-gray-600">{isCompressing ? 'Mengompresi foto...' : 'Upload Bukti Transfer'}</span>
                  <span className="text-xs text-gray-400">Format: JPG, PNG (Max 2MB setelah kompresi)</span>
                  {transferProofFiles.length > 0 && (
                    <div className="mt-2 text-sm text-green-600 font-medium">
                      {transferProofFiles.length} file terupload
                    </div>
                  )}
                </label>
              </div>
              
              {transferProofFiles.length > 0 && (
                <div className="mt-3 space-y-2">
                  {transferProofFiles.map((file, index) => (
                    <div key={index} className="flex items-center justify-between bg-gray-50 p-2 rounded text-sm">
                      <span className="text-gray-700 truncate flex-1">{file.name}</span>
                      <span className="text-xs text-gray-500 mx-2">
                        {(file.size / 1024 / 1024).toFixed(2)} MB
                      </span>
                      <button
                        onClick={() => removeTransferProofFile(index)}
                        className="text-red-500 hover:text-red-700 cursor-pointer ml-2"
                        type="button"
                      >
                        <FaTrash className="w-4 h-4" />
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>

          {/* Action Buttons */}
          <div className="flex justify-end space-x-4 mt-6 pt-4 border-t border-gray-200">
            <button
              type="button"
              onClick={handleTransferDana}
              disabled={transferLoading || !selectedEmployeeId || !transferAmount || transferProofFiles.length === 0}
              className="bg-[#2671D9] hover:bg-[#1F5AAD] text-white text-sm font-semibold px-4 py-2 cursor-pointer rounded-lg flex items-center justify-center disabled:opacity-50 disabled:cursor-not-allowed"
            >
              <FaMoneyBillWave className="mr-2" />
              {transferLoading ? 'Memproses...' : 'Top Up Saldo'}
            </button>
            <button
              type="button"
              onClick={resetTransferForm}
              className="bg-gray-500 hover:bg-gray-700 text-white text-sm font-semibold px-4 py-2 cursor-pointer rounded-lg flex items-center justify-center"
            >
              Batal
            </button>
          </div>
        </div>
      </div>

      {/* Confirm Modal for Transfer Dana */}
      <ConfirmModal
        isOpen={showConfirmModal}
        onClose={() => {
          if (!transferLoading) {
            setShowConfirmModal(false);
          }
        }}
        onConfirm={executeTransferDana}
        loading={transferLoading}
        title="Konfirmasi Top Up Saldo"
        message={
          <div className="space-y-3">
            <p className="text-sm text-gray-700">Apakah Anda yakin ingin melakukan top up saldo kas perusahaan untuk {userType === 'Employee' ? 'employee' : 'driver'} berikut?</p>
            <div className="bg-blue-50 border border-blue-200 p-4 rounded-lg space-y-2 text-sm">
              <div className="flex items-start">
                <span className="font-semibold text-gray-800 min-w-[120px]">{userType}:</span>
                <span className="text-gray-700">
                  {userType === 'Employee' 
                    ? (employees.find(e => e.uuid === selectedEmployeeId)?.name || 'Unknown')
                    : (drivers.find(d => d.uuid === selectedEmployeeId)?.name || 'Unknown')
                  }
                </span>
                {(userType === 'Employee' 
                  ? employees.find(e => e.uuid === selectedEmployeeId)?.nip
                  : drivers.find(d => d.uuid === selectedEmployeeId)?.nip
                ) && (
                  <span className="text-gray-500 ml-2">
                    ({userType === 'Employee' 
                      ? employees.find(e => e.uuid === selectedEmployeeId)?.nip
                      : drivers.find(d => d.uuid === selectedEmployeeId)?.nip
                    })
                  </span>
                )}
              </div>
              <div className="flex items-start">
                <span className="font-semibold text-gray-800 min-w-[120px]">Jumlah:</span>
                <span className="text-gray-700 font-semibold">Rp {transferAmount.replace(/[^\d]/g, '').replace(/\B(?=(\d{3})+(?!\d))/g, '.')}</span>
              </div>
              <div className="flex items-start">
                <span className="font-semibold text-gray-800 min-w-[120px]">Tanggal Transfer:</span>
                <span className="text-gray-700">{new Date(transferDate).toLocaleDateString('id-ID', { 
                  weekday: 'long', 
                  year: 'numeric', 
                  month: 'long', 
                  day: 'numeric' 
                })}</span>
              </div>
              {transferDescription && (
                <div className="flex items-start">
                  <span className="font-semibold text-gray-800 min-w-[120px]">Keterangan:</span>
                  <span className="text-gray-700 flex-1">{transferDescription}</span>
                </div>
              )}
              <div className="flex items-start">
                <span className="font-semibold text-gray-800 min-w-[120px]">Bukti Transfer:</span>
                <span className="text-gray-700">{transferProofFiles.length} file terupload</span>
              </div>
            </div>
            <p className="text-xs text-amber-600 bg-amber-50 border border-amber-200 p-2 rounded">
              <strong>Perhatian:</strong> Pastikan semua data sudah benar sebelum melanjutkan. Transaksi tidak dapat dibatalkan setelah dikonfirmasi.
            </p>
          </div>
        }
        type="info"
        action="confirm"
        confirmText="Ya, Top Up Saldo"
        cancelText="Batal"
        confirmDisabled={transferLoading}
      />
    </Layout>
  );
};

export default FinanceAdvance;
