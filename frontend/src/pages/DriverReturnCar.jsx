import React, { useState, useEffect, useCallback } from "react";
import { apiUrl, API_BASE } from "../utils/apiBase";
import { useNavigate } from "react-router-dom";
import { FaArrowLeft, FaUndo, FaUpload, FaImage, FaTimes, FaCheckCircle } from "react-icons/fa";
import { useSelector } from "react-redux";
import Layout from "./Layout";
import useSocket from "../hooks/useSocket";

const DriverReturnCar = () => {
  const navigate = useNavigate();
  const { role, user } = useSelector((state) => state.auth);
  const [currentTrip, setCurrentTrip] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [returnLoading, setReturnLoading] = useState(false);
  const [showSuccessModal, setShowSuccessModal] = useState(false);
  const [reason, setReason] = useState("");
  const [photo, setPhoto] = useState(null);
  const [photoPreview, setPhotoPreview] = useState(null);
  const [errors, setErrors] = useState({});
  useSocket(role, user?.uuid);

  useEffect(() => {
    fetchCurrentTrip();
  }, [fetchCurrentTrip]);

  const fetchCurrentTrip = useCallback(async () => {
    try {
      setLoading(true);
      const response = await fetch(apiUrl(`/driver/stats/${user?.uuid}`), {
        credentials: 'include',
      });
      
      if (!response.ok) {
        throw new Error("Failed to fetch current trip");
      }
      
      const data = await response.json();
      setCurrentTrip(data.currentTrip);
      
      if (!data.currentTrip || data.currentTrip.status !== 'borrowed') {
        setError("Tidak ada perjalanan aktif yang perlu dikembalikan");
      }
    } catch (err) {
      setError(err.message);
      console.error("Error fetching current trip:", err);
    } finally {
      setLoading(false);
    }
  }, [user?.uuid]);

  const handlePhotoChange = (e) => {
    const file = e.target.files[0];
    if (file) {
      if (file.size > 2 * 1024 * 1024) {
        setErrors({ photo: "Ukuran foto maksimal 2MB" });
        return;
      }
      if (!file.type.startsWith('image/')) {
        setErrors({ photo: "File harus berupa gambar" });
        return;
      }
      setPhoto(file);
      setErrors({ photo: "" });
      
      const reader = new FileReader();
      reader.onload = (e) => {
        setPhotoPreview(e.target.result);
      };
      reader.readAsDataURL(file);
    }
  };

  const handleReturnSubmit = async (e) => {
    e.preventDefault();
    const newErrors = {};

    if (!reason.trim()) {
      newErrors.reason = "Alasan pengembalian harus diisi";
    }

    if (!photo) {
      newErrors.photo = "Foto bukti pengembalian wajib diisi";
    }

    if (Object.keys(newErrors).length > 0) {
      setErrors(newErrors);
      return;
    }

    try {
      setReturnLoading(true);
      const formData = new FormData();
      formData.append('reason', reason);
      formData.append('return_photo', photo);

      const response = await fetch(apiUrl(`/pengajuan/${currentTrip.uuid}/return`), {
        method: 'POST',
        credentials: 'include',
        body: formData,
      });

      if (response.ok) {
        setShowSuccessModal(true);
        // Refresh current trip data
        setTimeout(() => {
          fetchCurrentTrip();
        }, 2000);
      } else {
        const errorData = await response.json();
        setError(errorData.msg || "Gagal mengirim permintaan pengembalian");
      }
    } catch (err) {
      setError("Gagal mengirim permintaan pengembalian");
      console.error("Error submitting return:", err);
    } finally {
      setReturnLoading(false);
    }
  };

  const handleBack = () => {
    navigate('/dashboardpengemudi');
  };

  if (loading) {
    return (
      <Layout>
        <div className="flex justify-center items-center h-64">
          <div className="text-lg">Loading...</div>
        </div>
      </Layout>
    );
  }

  if (error && !currentTrip) {
    return (
      <Layout>
        <div className="bg-white rounded-[8px] min-h-screen">
          <div className="flex">
            <div className="ml-4 mt-5 w-[6px] h-[28px] bg-[#1F5AAD]"></div>
            <h1 className="mt-5 font-bold text-xl text-[#333333] ml-1">
              Return Mobil
            </h1>
          </div>
          <div className="p-6">
            <div className="text-center py-8">
              <div className="text-red-500 mb-4">{error}</div>
              <button
                onClick={handleBack}
                className="flex items-center bg-[#2671D9] hover:bg-[#1F5AAD] text-white font-bold py-2 px-4 text-sm rounded focus:outline-none focus:shadow-outline cursor-pointer mx-auto"
              >
                <FaArrowLeft className="mr-2" />
                Kembali ke Dashboard
              </button>
            </div>
          </div>
        </div>
      </Layout>
    );
  }

  const currentTime = new Date();
  const returnTime = new Date(currentTrip?.returned_at_plan);
  const isLate = currentTime > returnTime;

  return (
    <Layout>
      <div className="bg-white rounded-[8px] min-h-screen">
        <div className="flex">
          <div className="ml-4 mt-5 w-[6px] h-[28px] bg-[#1F5AAD]"></div>
          <h1 className="mt-5 font-bold text-xl text-[#333333] ml-1">
            Return Mobil
          </h1>
        </div>
        <h1 className="text-[#9C9C9C] ml-4 mt-1">
          Pengembalian Mobil
        </h1>

        <div className="p-6">
          {/* Trip Information */}
          <div className="bg-gray-50 rounded-lg p-4 mb-6">
            <h3 className="text-lg font-semibold text-gray-800 mb-3">Informasi Perjalanan</h3>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div>
                <p className="text-sm text-gray-600">Mobil</p>
                <p className="font-medium">{currentTrip?.mobil?.name || '-'} ({currentTrip?.mobil?.license_plate || '-'})</p>
              </div>
              <div>
                <p className="text-sm text-gray-600">Penumpang</p>
                <p className="font-medium">{currentTrip?.user?.name || '-'}</p>
              </div>
              <div>
                <p className="text-sm text-gray-600">Tanggal Pinjam</p>
                <p className="font-medium">
                  {currentTrip?.borrowed_at_plan ? new Date(currentTrip.borrowed_at_plan).toLocaleDateString('id-ID', {
                    day: 'numeric',
                    month: 'long',
                    year: 'numeric',
                    hour: '2-digit',
                    minute: '2-digit'
                  }) : '-'}
                </p>
              </div>
              <div>
                <p className="text-sm text-gray-600">Rencana Kembali</p>
                <p className={`font-medium ${isLate ? 'text-red-600' : ''}`}>
                  {currentTrip?.returned_at_plan ? new Date(currentTrip.returned_at_plan).toLocaleDateString('id-ID', {
                    day: 'numeric',
                    month: 'long',
                    year: 'numeric',
                    hour: '2-digit',
                    minute: '2-digit'
                  }) : '-'}
                  {isLate && <span className="text-red-600 ml-2">(Late)</span>}
                </p>
              </div>
            </div>
          </div>

          {isLate && (
            <div className="mb-6 p-4 bg-red-100 border border-red-300 rounded-lg">
              <p className="text-red-700 text-sm">
                ⚠️ Waktu pengembalian sudah terlambat. Silakan berikan alasan keterlambatan.
              </p>
            </div>
          )}

          {/* Return Form */}
          <form onSubmit={handleReturnSubmit} className="bg-white border border-gray-200 rounded-lg p-6">
            <h3 className="text-lg font-semibold text-gray-800 mb-4">Form Pengembalian</h3>
            
            <div className="mb-4">
              <label className="block text-sm font-medium text-gray-700 mb-2">
                Alasan Pengembalian *
              </label>
              <textarea
                value={reason}
                onChange={(e) => setReason(e.target.value)}
                className={`w-full px-3 py-2 border rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-transparent ${
                  errors.reason ? 'border-red-500' : 'border-gray-300'
                }`}
                rows={4}
                placeholder="Masukkan alasan pengembalian mobil..."
                disabled={returnLoading}
              />
              {errors.reason && (
                <p className="text-red-500 text-sm mt-1">{errors.reason}</p>
              )}
            </div>

            <div className="mb-6">
              <label className="block text-sm font-medium text-gray-700 mb-2">
                Foto Bukti Pengembalian *
              </label>
              <div className={`border-2 border-dashed rounded-lg p-6 text-center transition-colors ${
                errors.photo ? 'border-red-500 bg-red-50' : 'border-gray-300 hover:border-gray-400'
              }`}>
                <input
                  type="file"
                  accept="image/*"
                  onChange={handlePhotoChange}
                  className="hidden"
                  id="photo-upload"
                  disabled={returnLoading}
                />
                <label
                  htmlFor="photo-upload"
                  className="cursor-pointer flex flex-col items-center"
                >
                  {photoPreview ? (
                    <div className="relative">
                      <img
                        src={photoPreview}
                        alt="Preview"
                        className="w-32 h-32 object-cover rounded-lg mb-2"
                      />
                      <button
                        type="button"
                        onClick={(e) => {
                          e.preventDefault();
                          setPhoto(null);
                          setPhotoPreview(null);
                          setErrors({ photo: "" });
                        }}
                        className="absolute -top-2 -right-2 bg-red-500 text-white rounded-full w-6 h-6 flex items-center justify-center text-sm"
                      >
                        <FaTimes />
                      </button>
                    </div>
                  ) : (
                    <>
                      <FaUpload className="text-gray-400 text-2xl mb-2" />
                      <p className={`text-sm ${errors.photo ? 'text-red-600' : 'text-gray-600'}`}>
                        Klik untuk upload foto
                      </p>
                      <p className={`text-xs ${errors.photo ? 'text-red-500' : 'text-gray-500'}`}>
                        Maksimal 2MB, format JPG/PNG
                      </p>
                      {errors.photo && (
                        <p className="text-sm text-red-600 font-medium mt-1">
                          ⚠️ Foto wajib diisi
                        </p>
                      )}
                    </>
                  )}
                </label>
              </div>
              {errors.photo && (
                <p className="text-red-500 text-sm mt-1">{errors.photo}</p>
              )}
            </div>

            <div className="flex space-x-4">
              <button
                type="button"
                onClick={handleBack}
                className="flex-1 px-4 py-2 text-sm font-medium text-gray-700 bg-gray-200 rounded-lg hover:bg-gray-300 focus:outline-none focus:ring-2 focus:ring-gray-500 transition-colors cursor-pointer"
                disabled={returnLoading}
              >
                Batal
              </button>
              <button
                type="submit"
                className={`flex-1 px-4 py-2 text-sm font-medium text-white rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500 transition-colors flex items-center justify-center ${
                  returnLoading || !photo
                    ? 'bg-gray-400 cursor-not-allowed'
                    : 'bg-blue-600 hover:bg-blue-700 cursor-pointer'
                }`}
                disabled={returnLoading || !photo}
                title={!photo ? 'Foto bukti pengembalian wajib diisi' : ''}
              >
                {returnLoading ? (
                  <>
                    <div className="animate-spin rounded-full h-4 w-4 border-b-2 border-white mr-2"></div>
                    Mengirim...
                  </>
                ) : (
                  <>
                    <FaUndo className="mr-2" />
                    Kirim Permintaan Return
                  </>
                )}
              </button>
            </div>
          </form>

          {error && (
            <div className="mt-4 p-4 bg-red-100 border border-red-400 text-red-700 rounded">
              {error}
            </div>
          )}
        </div>

        {/* Success Modal */}
        {showSuccessModal && (
          <div className="fixed inset-0 flex items-center justify-center z-50" style={{backgroundColor: 'rgba(0, 0, 0, 0.5)'}}>
            <div className="bg-white rounded-xl p-6 w-80 max-w-sm mx-4 shadow-2xl border border-gray-100">
              <div className="text-center">
                <div className="mx-auto flex items-center justify-center h-12 w-12 rounded-full bg-green-100 mb-4">
                  <FaCheckCircle className="h-6 w-6 text-green-600" />
                </div>
                <h3 className="text-lg font-medium text-gray-900 mb-2">
                  Permintaan Return Berhasil
                </h3>
                <p className="text-sm text-gray-500 mb-4">
                  Permintaan pengembalian mobil telah dikirim. Menunggu persetujuan dari koordinator.
                </p>
                <button
                  onClick={() => {
                    setShowSuccessModal(false);
                    navigate('/dashboardpengemudi');
                  }}
                  className="w-full px-4 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700 focus:outline-none focus:ring-2 focus:ring-blue-500 cursor-pointer"
                >
                  OK
                </button>
              </div>
            </div>
          </div>
        )}
      </div>
    </Layout>
  );
};

export default DriverReturnCar;
