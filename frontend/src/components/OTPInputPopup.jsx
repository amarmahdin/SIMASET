import React, { useState } from 'react';
import { apiUrl, API_BASE } from "../utils/apiBase";
import { FaTimes, FaCheck } from 'react-icons/fa';
import ConfirmModal from './ConfirmModal';

const OTPInputPopup = ({ isOpen, onClose, permintaanData, onSuccess }) => {
  const [otpCode, setOtpCode] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [resendLoading, setResendLoading] = useState(false);
  const [resendSuccess, setResendSuccess] = useState('');
  const [showSuccessModal, setShowSuccessModal] = useState(false);
  const [hideMainModal, setHideMainModal] = useState(false);

  const handleSubmit = async (e) => {
    e.preventDefault();
    
    if (!otpCode || otpCode.length !== 6) {
      setError('OTP harus 6 digit');
      return;
    }

    if (!permintaanData?.pengajuan_id) {
      setError('Data permintaan tidak valid');
      return;
    }

    try {
      setLoading(true);
      setError('');

      const response = await fetch(apiUrl(`/permintaan/${permintaanData.pengajuan_id}/verify-otp`), {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        credentials: 'include',
        body: JSON.stringify({
          otp_code: otpCode
        })
      });
      
      if (!response.ok) {
        const errorData = await response.json();
        throw new Error(errorData.msg || 'OTP tidak valid');
      }

      // Success - message OTP akan otomatis di-dismiss via WebSocket event 'message-deleted'
      // Tunggu sebentar untuk memastikan WebSocket event diterima
      await new Promise(resolve => setTimeout(resolve, 300));
      
      // Tampilkan success modal dulu, baru tutup popup
      setHideMainModal(true);
      setShowSuccessModal(true);
      setLoading(false);
      
    } catch (err) {
      setError(err.message);
      setLoading(false);
    }
  };

  const handleResendOTP = async () => {
    try {
      setResendLoading(true);
      setError('');
      setResendSuccess('');

      const response = await fetch(apiUrl(`/permintaan/${permintaanData.pengajuan_id}/resend-otp`), {
        method: 'POST',
        credentials: 'include',
        headers: {
          'Content-Type': 'application/json',
        },
      });

      if (!response.ok) {
        const errorData = await response.json();
        throw new Error(errorData.msg || 'Gagal mengirim ulang OTP');
      }

      setResendSuccess('OTP berhasil dikirim ulang');
      // Clear success message after 3 seconds
      setTimeout(() => setResendSuccess(''), 3000);
    } catch (err) {
      setError(err.message);
    } finally {
      setResendLoading(false);
    }
  };

  const handleClose = () => {
    setOtpCode('');
    setError('');
    setResendSuccess('');
    onClose();
  };

  const handleSuccessModalClose = () => {
    // Tutup success modal dan popup OTP
    setShowSuccessModal(false);
    setHideMainModal(false);
    setOtpCode('');
    setError('');
    setResendSuccess('');
    onSuccess();
    onClose();
  };

  // Always render - use conditional rendering in JSX instead of early return
  // This ensures hooks are always called with the same number every render
  if (!isOpen) {
    return null;
  }

  return (
    <>
      {!hideMainModal && (
    <div className="fixed inset-0 flex items-center justify-center z-50" style={{backgroundColor: 'rgba(0, 0, 0, 0.05)'}}>
      <div className="bg-white rounded-xl p-5 w-80 max-w-sm mx-4 shadow-2xl border border-gray-100">
        <div className="flex items-center justify-between mb-3">
          <h2 className="text-base font-semibold text-gray-800">Masukkan OTP</h2>
          <button
            onClick={handleClose}
            className="text-gray-400 hover:text-gray-600 transition-colors"
          >
            <FaTimes className="w-4 h-4" />
          </button>
        </div>

        <div className="mb-3">
          <p className="text-xs text-gray-600 mb-1">
            Masukkan kode OTP untuk permintaan mobil:
          </p>
          <p className="text-xs font-medium text-gray-800">
            {permintaanData.mobil?.nama} - {permintaanData.mobil?.merk} {permintaanData.mobil?.tipe}
          </p>
        </div>

        <form onSubmit={handleSubmit}>
          <div className="mb-3">
            <label className="block text-xs font-medium text-gray-700 mb-1">
              Kode OTP (6 digit)
            </label>
            <input
              type="text"
              value={otpCode}
              onChange={(e) => {
                const value = e.target.value.replace(/\D/g, '').slice(0, 6);
                setOtpCode(value);
                setError('');
              }}
              className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-transparent text-center text-base font-mono tracking-widest"
              placeholder="000000"
              maxLength="6"
              required
            />
          </div>

          {error && (
            <div className="mb-3 p-2 bg-red-50 border border-red-200 text-red-700 rounded-lg text-xs">
              {error}
            </div>
          )}

          {resendSuccess && (
            <div className="mb-3 p-2 bg-green-50 border border-green-200 text-green-700 rounded-lg text-xs">
              {resendSuccess}
            </div>
          )}

          <div className="flex space-x-2">
            <button
              type="button"
              onClick={handleClose}
              className="flex-1 px-3 py-2 border border-gray-300 text-gray-700 rounded-lg hover:bg-gray-50 focus:outline-none focus:ring-2 focus:ring-gray-500 text-sm transition-colors"
            >
              Batal
            </button>
            <button
              type="submit"
              disabled={loading || otpCode.length !== 6}
              className="flex-1 px-3 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700 focus:outline-none focus:ring-2 focus:ring-blue-500 disabled:bg-gray-400 disabled:cursor-not-allowed flex items-center justify-center text-sm transition-colors"
            >
              {loading ? (
                <div className="w-3 h-3 border-2 border-white border-t-transparent rounded-full animate-spin"></div>
              ) : (
                <>
                  <FaCheck className="w-3 h-3 mr-1" />
                  {otpCode.length === 6 ? 'Verifikasi' : `${otpCode.length}/6`}
                </>
              )}
            </button>
          </div>
        </form>

        {/* Tombol Minta Kembali OTP */}
        {permintaanData?.otp_expired_at && new Date(permintaanData.otp_expired_at) < new Date() && (
          <div className="mt-3">
            <button
              onClick={handleResendOTP}
              disabled={resendLoading}
              className="w-full px-3 py-2 bg-orange-500 hover:bg-orange-600 disabled:bg-orange-400 text-white text-sm rounded-lg focus:outline-none focus:ring-2 focus:ring-orange-500 transition-colors"
            >
              {resendLoading ? (
                <div className="flex items-center justify-center">
                  <div className="w-3 h-3 border-2 border-white border-t-transparent rounded-full animate-spin mr-2"></div>
                  Mengirim...
                </div>
              ) : (
                'Minta Kembali OTP'
              )}
            </button>
          </div>
        )}

        <div className="mt-3 p-2 bg-blue-50 border border-blue-200 rounded-lg">
          <p className="text-xs text-blue-800">
            <strong>Info:</strong> OTP berlaku 30 menit. Status akan berubah ke "Borrowed" setelah verifikasi.
          </p>
        </div>
      </div>
    </div>
      )}

      {/* Success Modal */}
      <ConfirmModal
        isOpen={showSuccessModal}
        onClose={handleSuccessModalClose}
        onConfirm={handleSuccessModalClose}
        title="Berhasil"
        message="OTP berhasil dimasukkan. Mobil sudah jalan!"
        type="success"
        action="success"
        confirmText="Oke"
        showIcon={true}
      />
    </>
  );
};

export default OTPInputPopup;
