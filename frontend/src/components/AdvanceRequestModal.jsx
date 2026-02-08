import React, { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { FaTimes, FaPaperPlane } from 'react-icons/fa';
import ConfirmModal from './ConfirmModal';
import { apiUrl } from '../utils/apiBase';

const AdvanceRequestModal = ({ isOpen, onClose, onSuccess, initialData, role }) => {
  const navigate = useNavigate();
  const [title, setTitle] = useState('');
  const [amount, setAmount] = useState('');
  const [description, setDescription] = useState('');
  const [accountNumber, setAccountNumber] = useState('');
  const [bankName, setBankName] = useState('');
  const [accountOwnerName, setAccountOwnerName] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);
  const [showSuccessModal, setShowSuccessModal] = useState(false);
  const [showConfirmModal, setShowConfirmModal] = useState(false);
  const [hideMainModal, setHideMainModal] = useState(false);

  // Separate useEffect for initialData changes (only update form, don't reset modals)
  useEffect(() => {
    if (isOpen && initialData) {
        setTitle(initialData.title || '');
        // Format amount: remove decimals if present, then format with dots
        if (initialData.amount) {
          const numericAmount = typeof initialData.amount === 'number' 
            ? Math.floor(initialData.amount) 
            : Math.floor(parseFloat(String(initialData.amount).replace(/[^\d.]/g, '')) || 0);
          setAmount(String(numericAmount).replace(/\B(?=(\d{3})+(?!\d))/g, '.'));
        } else {
          setAmount('');
        }
        setDescription(initialData.description || '');
        setAccountNumber(initialData.account_number || '');
        setBankName(initialData.bank_name || '');
        setAccountOwnerName(initialData.account_owner_name || '');
    }
  }, [isOpen, initialData]);

  // Separate useEffect for modal open/close (reset states only when modal opens/closes)
  useEffect(() => {
    if (isOpen) {
      // Reset form only if no initialData (new request)
      if (!initialData) {
        setTitle('');
        setAmount('');
        setDescription('');
        setAccountNumber('');
        setBankName('');
        setAccountOwnerName('');
      }
      setError(null);
      setLoading(false);
      // Only reset modals when modal is first opened (not if they're already showing)
      // Don't reset if success modal is showing (let user close it first)
      if (!showSuccessModal) {
        setShowConfirmModal(false);
        setHideMainModal(false);
      }
    } else {
      // Reset all states when modal is closed (but only if success modal is not showing)
      // If success modal is showing, don't reset it yet - let it close naturally
      if (!showSuccessModal) {
      setShowConfirmModal(false);
        setHideMainModal(false);
      }
    }
  }, [isOpen, showSuccessModal]);

  const handleConfirmSubmit = async () => {
    if (!title.trim()) {
      setError('Judul pengajuan harus diisi.');
      return;
    }

    const normalizedAmount = String(amount || '').replace(/[^\d]/g, '');
    if (!normalizedAmount) {
      setError('Jumlah dana harus diisi.');
      return;
    }

    const numericAmount = parseInt(normalizedAmount, 10);
    if (Number.isNaN(numericAmount) || numericAmount <= 0) {
      setError('Jumlah dana harus lebih dari 0.');
      return;
    }

    setLoading(true);
    setError(null);

    try {
      // If resubmit from rejected, use PUT to update existing advance
      const isResubmit = initialData?.advance_id || initialData?.advance_uuid;
      const url = isResubmit 
        ? apiUrl(`/advance/${initialData.advance_id || initialData.advance_uuid}/resubmit`)
        : apiUrl('/advance');
      const method = isResubmit ? 'PUT' : 'POST';
      
      const requestBody = {
        title: title.trim(),
        amount: numericAmount,
        description: description.trim(),
        account_number: accountNumber?.trim() || null,
        bank_name: bankName?.trim() || null,
        account_owner_name: accountOwnerName?.trim() || null
      };

      console.log('[AdvanceRequestModal] Submitting data:', requestBody);
      console.log('[AdvanceRequestModal] Form values:', {
        accountNumber,
        bankName,
        accountOwnerName
      });
      
      const response = await fetch(url, {
        method: method,
        credentials: 'include',
        headers: {
          'Content-Type': 'application/json'
        },
        body: JSON.stringify(requestBody)
      });

      if (!response.ok) {
        const text = await response.text();
        let message = 'Gagal mengajukan advance';
        try {
          const data = JSON.parse(text);
          message = data.message || data.msg || message;
        } catch {
          message = text || message;
        }
        throw new Error(message);
      }

      // Close confirm modal first
      setShowConfirmModal(false);
      
      // Hide main modal (form modal) before showing success modal
      setHideMainModal(true);
      
      // Show success modal (don't close AdvanceRequestModal yet, let success modal handle it)
      // Don't call onSuccess here - wait for user to click "Oke" in success modal (like ReimbursePopup)
      setShowSuccessModal(true);
    } catch (err) {
      console.error('AdvanceRequestModal submit error:', err);
      setError(err.message);
      setShowConfirmModal(false); // Close confirm modal on error
    } finally {
      setLoading(false);
    }
  };

  const handleSubmit = () => {
    // Validate form first
    if (!title.trim()) {
      setError('Judul pengajuan harus diisi.');
      return;
    }

    const normalizedAmount = String(amount || '').replace(/[^\d]/g, '');
    if (!normalizedAmount) {
      setError('Jumlah dana harus diisi.');
      return;
    }

    const numericAmount = parseInt(normalizedAmount, 10);
    if (Number.isNaN(numericAmount) || numericAmount <= 0) {
      setError('Jumlah dana harus lebih dari 0.');
      return;
    }

    // Clear any previous errors
    setError(null);
    
    // Show confirm modal before submitting
    setShowConfirmModal(true);
  };

  const handleClose = () => {
    setTitle('');
    setAmount('');
    setDescription('');
    setAccountNumber('');
    setBankName('');
    setAccountOwnerName('');
    setError(null);
    setLoading(false);
    setShowSuccessModal(false);
    setShowConfirmModal(false);
    setHideMainModal(false);
    if (onClose) onClose();
  };

  // Don't render form modal if showing success modal or if hideMainModal is true
  // Form modal should be visible behind confirm modal (when showConfirmModal is true)
  const shouldShowFormModal = isOpen && !showSuccessModal && !hideMainModal;

  return (
    <>
      {/* Advance Request Form Modal - Only show if not showing success modal */}
      {shouldShowFormModal && (
      <div
        className={`fixed inset-0 flex items-center justify-center p-4 ${
          showConfirmModal ? 'z-40 pointer-events-none' : 'z-50'
        }`}
        style={{ backgroundColor: showConfirmModal ? 'rgba(0, 0, 0, 0.3)' : 'rgba(0, 0, 0, 0.1)' }}
        onClick={(e) => {
          if (e.target === e.currentTarget && !showConfirmModal) handleClose();
        }}
        data-autofill-ignore="true"
      >
        <div 
          className={`bg-white rounded-xl max-w-lg w-full shadow-2xl border border-gray-100 ${
            showConfirmModal ? 'pointer-events-auto' : ''
          }`}
          onClick={(e) => e.stopPropagation()} 
          data-lpignore="true" 
          data-form-type="other"
          data-autofill="off"
          data-1p-ignore="true"
        >
          <div className="flex items-center justify-between px-4 py-3 border-b border-gray-100">
            <h2 className="text-lg font-semibold text-gray-800">
              {initialData?.advance_id || initialData?.advance_uuid ? 'Ajukan Ulang Dana Advance' : 'Pengajuan Dana Advance'}
            </h2>
            <button
              onClick={handleClose}
              className="text-gray-400 hover:text-gray-600 transition-colors p-1 rounded-full hover:bg-gray-100 cursor-pointer"
            >
              <FaTimes className="w-4 h-4" />
            </button>
          </div>

          <form autoComplete="off" onSubmit={(e) => e.preventDefault()}>
          <div className="px-4 py-3 space-y-3">
            {error && (
              <div className="border border-red-200 bg-red-50 text-red-600 px-3 py-2 rounded text-xs">
                {error}
              </div>
            )}

            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">Judul Pengajuan</label>
              <input
                type="text"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="Contoh: Belanja operasional, pembelian peralatan"
                autoComplete="off"
                className="w-full p-2 border rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500 text-sm"
              />
            </div>

            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">Jumlah Dana (Rp)</label>
              <input
                type="text"
                value={amount}
                onChange={(e) => {
                  const value = e.target.value.replace(/[^\d]/g, '');
                  const formatted = value.replace(/\B(?=(\d{3})+(?!\d))/g, '.');
                  setAmount(formatted);
                }}
                placeholder="Contoh: 1.500.000"
                autoComplete="off"
                className="w-full p-2 border rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500 text-sm"
              />
            </div>

            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">Deskripsi / Rencana Penggunaan</label>
              <textarea
                rows="3"
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="Jelaskan detail penggunaan dana advance"
                autoComplete="off"
                className="w-full p-2 border rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500 text-sm"
              />
            </div>

            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">Nomor Rekening</label>
              <input
                type="text"
                value={accountNumber}
                onChange={(e) => setAccountNumber(e.target.value)}
                placeholder="Contoh: 1234567890"
                autoComplete="off"
                className="w-full p-2 border rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500 text-sm"
              />
            </div>

            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">Nama Bank</label>
              <input
                type="text"
                value={bankName}
                onChange={(e) => setBankName(e.target.value)}
                placeholder="Contoh: Bank BCA, Bank Mandiri"
                autoComplete="off"
                className="w-full p-2 border rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500 text-sm"
              />
            </div>

            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">Nama Pemilik Rekening</label>
              <input
                type="text"
                value={accountOwnerName}
                onChange={(e) => setAccountOwnerName(e.target.value)}
                placeholder="Nama sesuai rekening"
                autoComplete="off"
                className="w-full p-2 border rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500 text-sm"
              />
            </div>
          </div>
          </form>

          <div className="flex justify-end gap-2 px-4 py-3 border-t border-gray-100 bg-gray-50">
            <button
              onClick={handleClose}
              className="px-4 py-2 border border-gray-300 rounded-lg text-gray-700 hover:bg-gray-100 text-sm font-medium transition-colors"
            >
              Batal
            </button>
            <button
              onClick={handleSubmit}
              disabled={loading}
              className={`px-4 py-2 rounded-lg text-white text-sm font-semibold transition-colors flex items-center gap-2 ${
                loading ? 'bg-gray-400 cursor-not-allowed' : 'bg-blue-600 hover:bg-blue-700'
              }`}
            >
              <FaPaperPlane className="w-3 h-3" />
              {loading ? 'Mengirim...' : (initialData?.advance_id || initialData?.advance_uuid ? 'Ajukan Ulang' : 'Ajukan Advance')}
            </button>
          </div>
        </div>
      </div>
      )}

      {/* Confirm Modal before submitting - Higher z-index to appear above form modal */}
      {showConfirmModal && (
        <div className="fixed inset-0 z-[60]">
          <ConfirmModal
            isOpen={showConfirmModal}
            onClose={() => {
              setShowConfirmModal(false);
            }}
            onConfirm={() => {
              setShowConfirmModal(false);
              handleConfirmSubmit();
            }}
        loading={loading}
        title={initialData?.advance_id || initialData?.advance_uuid ? "Konfirmasi Ajukan Ulang" : "Konfirmasi Pengajuan"}
        message={
          <div className="space-y-4">
            <p>
              {initialData?.advance_id || initialData?.advance_uuid 
                ? "Apakah Anda yakin ingin mengajukan ulang dana advance ini?"
                : "Apakah Anda yakin ingin mengajukan dana advance ini?"}
            </p>
            <div className="bg-gray-50 p-3 rounded-lg space-y-1 text-sm">
              <p><span className="font-semibold">Judul:</span> {title || '-'}</p>
              <p><span className="font-semibold">Jumlah:</span> Rp {amount.replace(/\./g, '.') || '0'}</p>
              {description && (
                <p><span className="font-semibold">Deskripsi:</span> {description}</p>
              )}
              {accountNumber && (
                <p><span className="font-semibold">Nomor Rekening:</span> {accountNumber}</p>
              )}
              {bankName && (
                <p><span className="font-semibold">Nama Bank:</span> {bankName}</p>
              )}
              {accountOwnerName && (
                <p><span className="font-semibold">Nama Pemilik Rekening:</span> {accountOwnerName}</p>
              )}
            </div>
            <p className="text-xs text-gray-600 mt-2">Pastikan semua data sudah benar sebelum melanjutkan.</p>
          </div>
        }
        type={initialData?.advance_id || initialData?.advance_uuid ? "warning" : "info"}
        action="confirm"
        confirmText={initialData?.advance_id || initialData?.advance_uuid ? "Ajukan Ulang" : "Ajukan Advance"}
        confirmDisabled={loading || !title.trim() || !amount.replace(/[^\d]/g, '')}
        showIcon={true}
          />
        </div>
      )}

      {/* Success Modal after submitting */}
      {showSuccessModal && (
        <div className="fixed inset-0 z-[60]">
      <ConfirmModal
        isOpen={showSuccessModal}
        onClose={() => {
          // Close success modal first
          setShowSuccessModal(false);
          
          // Call onSuccess and close form modal after a short delay to prevent race condition
          setTimeout(() => {
            if (onSuccess) {
              onSuccess();
            }
            // Close the form modal (this will call onClose from parent)
            if (onClose) {
              onClose();
            }
            // Only navigate for Driver (Employee already on dashboard, no need to navigate)
            if (role === 'Driver') {
              setTimeout(() => {
                navigate('/dashboardpengemudi', { replace: true });
              }, 100);
            }
          }, 100);
        }}
        onConfirm={() => {
          // Close success modal first
          setShowSuccessModal(false);
          
          // Call onSuccess and close form modal after a short delay to prevent race condition
          setTimeout(() => {
            if (onSuccess) {
              onSuccess();
            }
            // Close the form modal (this will call onClose from parent)
            if (onClose) {
              onClose();
            }
            // Only navigate for Driver (Employee already on dashboard, no need to navigate)
            if (role === 'Driver') {
              setTimeout(() => {
                navigate('/dashboardpengemudi', { replace: true });
              }, 100);
            }
          }, 100);
        }}
        title={initialData?.advance_id || initialData?.advance_uuid ? "Pengajuan Ulang Terkirim" : "Pengajuan Terkirim"}
        message={initialData?.advance_id || initialData?.advance_uuid 
          ? "Dana advance berhasil diajukan ulang. Finance akan meninjau pengajuan Anda."
          : "Dana advance berhasil diajukan. Finance akan meninjau pengajuan Anda."}
        type="success"
        action="success"
        confirmText="Oke"
        showIcon={true}
      />
        </div>
      )}
    </>
  );
};

export default AdvanceRequestModal;
