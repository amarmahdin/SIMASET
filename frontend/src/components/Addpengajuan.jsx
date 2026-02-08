import React, { useState, useEffect } from 'react';
import { apiUrl, API_BASE } from "../utils/apiBase";
import { useNavigate, useLocation } from 'react-router-dom';
import { FaArrowLeft, FaSave, FaTrash } from 'react-icons/fa';
import axios from 'axios';
import Layout from '../pages/Layout';
import ConfirmModal from './ConfirmModal';
import ResponsiveSelect from './ResponsiveSelect.jsx';
import MobileDateInput from './MobileDateInput.jsx';
import TimePicker from './TimePicker.jsx';

// Generate time options per 15 minutes
const buildTimeOptions = () => {
  const opts = []
  for (let h = 0; h < 24; h++) {
    for (let m = 0; m < 60; m += 15) {
      const hh = String(h).padStart(2, '0')
      const mm = String(m).padStart(2, '0')
      opts.push({ value: `${hh}:${mm}`, label: `${hh}:${mm}` })
    }
  }
  return opts
}
const TIME_OPTIONS = buildTimeOptions()

const extractDate = (dt) => (dt && dt.includes('T') ? dt.split('T')[0] : dt || '')
const extractTime = (dt) => {
  if (!dt) return ''
  const t = dt.includes('T') ? dt.split('T')[1] : dt
  return t.substring(0,5)
}
const combineDateTime = (dateStr, timeStr) => (dateStr && timeStr ? `${dateStr}T${timeStr}` : '')
import { useSelector } from 'react-redux';
import { hasPermission } from '../utils/permissions';

const Addpengajuan = () => {
  const navigate = useNavigate();
  const location = useLocation();
  const redirectPath = location.state?.from === 'dashboardEmployee' ? '/dashboardemployee' : '/pengajuan';
  const { permissions, role } = useSelector((state) => state.auth);
  const [formData, setFormData] = useState({
    borrowed_at_plan: '',
    returned_at_plan: '',
    destination: '',
    purpose: '',
    passengers: []
  });

  const [employees, setEmployees] = useState([]);
  
  const [error, setError] = useState('');

  // State untuk ConfirmModal
  const [showAddModal, setShowAddModal] = useState(false);
  const [addLoading, setAddLoading] = useState(false);

  useEffect(() => {
    fetchEmployees();
    // Initialize dengan 1 penumpang kosong
    setFormData(prev => ({
      ...prev,
      passengers: [{ userId: '', name: '', nip: '' }]
    }));
  }, []);

  const fetchEmployees = async () => {
    try {
      const response = await axios.get(apiUrl("/users/employees/for-request"), { withCredentials: true });
      setEmployees(response.data);
    } catch (err) {
      console.error('Error fetching employees:', err);
      setError('Gagal memuat data karyawan');
    }
  };

  const handleAddPassenger = () => {
    setFormData(prev => ({
      ...prev,
      passengers: [...prev.passengers, { userId: '', name: '', nip: '' }]
    }));
  };

  const handleRemovePassenger = (index) => {
    if (formData.passengers.length > 1) {
      setFormData(prev => ({
        ...prev,
        passengers: prev.passengers.filter((_, i) => i !== index)
    }));
    }
  };

  const handleInputChange = (e) => {
    const { name, value } = e.target;
    setFormData(prev => ({
      ...prev,
      [name]: value
    }));
  };

  const handlePassengerChange = (index, field, value) => {
    const updatedPassengers = [...formData.passengers];
    updatedPassengers[index] = {
      ...updatedPassengers[index],
      [field]: value
    };
    setFormData(prev => ({
      ...prev,
      passengers: updatedPassengers
    }));
  };



  const handlePassengerSelect = (index, value) => {
    const updatedPassengers = [...formData.passengers];
    if (value === 'guest') {
      updatedPassengers[index] = { userId: 'guest', name: '', nip: '' };
    } else {
      const employee = employees.find(e => e.uuid === value);
      updatedPassengers[index] = { userId: value, name: employee.name, nip: employee.nip };
    }
    setFormData(prev => ({
      ...prev,
      passengers: updatedPassengers
    }));
  };

  const handleSubmit = (e) => {
    e.preventDefault();

    // Validation
    if (!formData.borrowed_at_plan) {
      setError('Masukkan waktu pinjam');
      return;
    }
    if (!formData.returned_at_plan) {
      setError('Masukkan waktu kembali');
      return;
    }
    if (new Date(formData.returned_at_plan) <= new Date(formData.borrowed_at_plan)) {
      setError('Waktu kembali harus setelah waktu pinjam');
      return;
    }
    if (!formData.destination.trim()) {
      setError('Masukkan destinasi');
      return;
    }
    if (!formData.purpose.trim()) {
      setError('Masukkan keperluan');
      return;
    }
    // Validate passengers
    let hasPassenger = false;
    for (let i = 0; i < formData.passengers.length; i++) {
      const passenger = formData.passengers[i];
      if (passenger.userId && passenger.userId !== 'guest') {
        hasPassenger = true;
      } else if (passenger.userId === 'guest' && passenger.name.trim()) {
        hasPassenger = true;
      } else if (passenger.userId === 'guest' && passenger.name.trim() === '') {
        setError(`Lengkapi nama untuk penumpang tamu ${i + 1}`);
        return;
      }
    }
    if (!hasPassenger) {
      setError('Tambahkan minimal satu penumpang');
      return;
    }

    setShowAddModal(true);
  };

  const confirmAdd = async () => {
    setAddLoading(true);
    try {
      setError('');

      const submitData = {
        ...formData,
        passengers: formData.passengers.filter(p => p.userId && (p.userId !== 'guest' || p.name.trim())).map(p => ({
          type: p.userId === 'guest' ? 'guest' : 'user',
          userId: p.userId === 'guest' ? null : p.userId,
          name: p.name,
          nip: p.nip
        }))
      };

      console.log('Frontend - submitData:', submitData);
      await axios.post(apiUrl("/pengajuan"), submitData, { withCredentials: true });

      setShowAddModal(false);
      navigate(redirectPath, { replace: true });
    } catch (err) {
      console.error('Error creating pengajuan:', err);
      setError(err.response?.data?.msg || 'Gagal membuat pengajuan');
      setShowAddModal(false);
    } finally {
      setAddLoading(false);
    }
  };

  if (!hasPermission(permissions, 'my create request', role)) {
    return (
      <Layout>
        <div className="bg-white rounded-[8px] min-h-screen flex items-center justify-center">
          <div className="text-center">
            <h1 className="text-2xl font-bold text-gray-800 mb-4">Akses Ditolak</h1>
            <p className="text-gray-600">Anda tidak memiliki izin untuk membuat pengajuan.</p>
          </div>
        </div>
      </Layout>
    );
  }

  return (
    <Layout>
      <div className="bg-white rounded-[8px] min-h-screen">
      {/* Header */}
      <div className="flex items-center">
        <div className="flex">
          <div className="ml-4 mt-5 w-[6px] h-[28px] bg-[#1F5AAD]"></div>
          <h1 className="mt-5 font-bold text-xl text-[#333333] ml-1">
            Tambah Pengajuan
          </h1>
        </div>
      </div>
      <h1 className="text-[#9C9C9C] ml-4 mt-1">
        Formulir Pengajuan Mobil
      </h1>

      {/* Form */}
      <div className="p-4 border-t border-gray-200 mt-2">
        {error && (
          <div className="bg-red-100 border border-red-400 text-red-700 px-4 py-3 rounded mb-4">
            {error}
          </div>
        )}

        <div className="flex flex-col lg:flex-row gap-4 sm:gap-6">
          {/* Form Content */}
          <div className="flex-1 w-full">
            <form onSubmit={handleSubmit} className="space-y-6">

          {/* Waktu Pinjam */}
          <div>
            <label className="flex text-sm font-medium text-gray-700 mb-2 ">
              Waktu Pinjam<p className='ml-[2px] text-red-500'>*</p>
            </label>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              <MobileDateInput
                type="date"
                value={extractDate(formData.borrowed_at_plan)}
                onChange={(dateVal) => {
                  const combined = combineDateTime(dateVal, extractTime(formData.borrowed_at_plan) || '00:00')
                  handleInputChange({ target: { name: 'borrowed_at_plan', value: combined } })
                }}
                placeholder="Pilih tanggal"
                className="w-full"
              />
              <TimePicker
                value={extractTime(formData.borrowed_at_plan)}
                onChange={(timeVal) => {
                  const combined = combineDateTime(extractDate(formData.borrowed_at_plan) || new Date().toISOString().slice(0,10), timeVal)
                  handleInputChange({ target: { name: 'borrowed_at_plan', value: combined } })
                }}
                placeholder="Pilih jam"
                className="w-full"
              />
            </div>
          </div>

          {/* Waktu Kembali */}
          <div>
            <label className=" text-sm font-medium text-gray-700 mb-2 flex">
              Waktu Kembali<p className='ml-[2px] text-red-500'>*</p>
            </label>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              <MobileDateInput
                type="date"
                value={extractDate(formData.returned_at_plan)}
                onChange={(dateVal) => {
                  const combined = combineDateTime(dateVal, extractTime(formData.returned_at_plan) || '00:00')
                  handleInputChange({ target: { name: 'returned_at_plan', value: combined } })
                }}
                className="w-full"
                placeholder="Pilih tanggal"
              />
              <TimePicker
                value={extractTime(formData.returned_at_plan)}
                onChange={(timeVal) => {
                  const combined = combineDateTime(extractDate(formData.returned_at_plan) || extractDate(formData.borrowed_at_plan) || new Date().toISOString().slice(0,10), timeVal)
                  handleInputChange({ target: { name: 'returned_at_plan', value: combined } })
                }}
                className="w-full"
                placeholder="Pilih jam"
              />
            </div>
          </div>

          {/* Destinasi */}
          <div>
            <label className="text-sm font-medium text-gray-700 mb-2 flex">
              Destinasi<p className='ml-[2px] text-red-500'>*</p>
            </label>
            <input
              type="text"
              name="destination"
              value={formData.destination}
              onChange={handleInputChange}
              className="w-full px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-[#2671D9] focus:border-transparent"
              placeholder="Masukkan destinasi perjalanan..."
              required
            />
          </div>

          {/* Keperluan */}
          <div>
            <label className=" text-sm font-medium text-gray-700 mb-2 flex">
              Keperluan<p className='ml-[2px] text-red-500'>*</p>
            </label>
            <textarea
              name="purpose"
              value={formData.purpose}
              onChange={handleInputChange}
              rows={3}
              className="w-full px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-[#2671D9] focus:border-transparent"
              placeholder="Jelaskan keperluan penggunaan mobil..."
              required
            />
          </div>

          {/* Penumpang */}
            <div>
            <div className="flex justify-between items-center mb-2">
              <label className="text-sm font-medium text-gray-700 flex">
                Penumpang<p className='ml-[2px] text-red-500'>*</p>
              </label>
              <button
                type="button"
                onClick={handleAddPassenger}
                className="text-sm text-[#2671D9] hover:text-[#1F5AAD] font-medium"
              >
                + Tambah Penumpang
              </button>
            </div>

              {formData.passengers.map((passenger, index) => (
                <div key={index} className="border border-gray-200 rounded-md p-4 mb-4">
                <div className="flex justify-between items-center mb-2">
                  <h4 className="font-medium">Penumpang {index + 1}</h4>
                  {formData.passengers.length > 1 && (
                    <button
                      type="button"
                      onClick={() => handleRemovePassenger(index)}
                      className="text-red-600 hover:text-red-800 p-1 cursor-pointer transition-colors"
                      title="Hapus penumpang"
                    >
                      <FaTrash className="w-4 h-4" />
                    </button>
                  )}
                </div>

                  <div className="mb-1">
                    <select
                      value={passenger.userId}
                      onChange={(e) => handlePassengerSelect(index, e.target.value)}
                      className="w-full px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-[#2671D9] focus:border-transparent cursor-pointer"
                    >
                      <option value="">Pilih Penumpang</option>
                      {employees.map(employee => (
                        <option key={employee.uuid} value={employee.uuid}>
                          {employee.nip} - {employee.name}
                        </option>
                      ))}
                      <option value="guest">Guest</option>
                    </select>
                  </div>

                  {passenger.userId === 'guest' && (
                    <div>
                      <label className="block text-sm font-medium text-gray-700 mb-1">
                        Nama
                      </label>
                      <input
                        type="text"
                        value={passenger.name}
                        onChange={(e) => handlePassengerChange(index, 'name', e.target.value)}
                        className="w-full px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-[#2671D9] focus:border-transparent"
                        placeholder="Masukkan nama"
                      />
                    </div>
                  )}
                </div>
              ))}
            </div>

          {/* Submit Button */}
          <div className="flex justify-end space-x-4">
            <button
              type="submit"
              className="bg-[#2671D9] hover:bg-[#1F5AAD] text-white text-sm font-semibold px-4 py-2 cursor-pointer rounded-lg flex items-center justify-center"
            >
              <FaSave className="mr-2" />
              Simpan
            </button>
            <button
              type="button"
              onClick={() => navigate(redirectPath, { replace: true })}
              className="bg-gray-500 hover:bg-gray-700 text-white text-sm font-semibold px-4 py-2 cursor-pointer rounded-lg flex items-center justify-center"
            >
              Batal
            </button>
          </div>
            </form>
          </div>
        </div>
      </div>
    </div>

      {/* ConfirmModal untuk Add Pengajuan */}
      <ConfirmModal
        isOpen={showAddModal}
        onClose={() => setShowAddModal(false)}
        onConfirm={confirmAdd}
        title="Tambah Pengajuan"
        message="Apakah Anda yakin ingin menambahkan pengajuan peminjaman mobil ini?"
        type="success"
        action="add"
        confirmText="Tambah"
        cancelText="Batal"
        loading={addLoading}
      />
    </Layout>
  );
};

export default Addpengajuan;
