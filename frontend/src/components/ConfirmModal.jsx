import React from 'react';
import { FaCheck, FaTimes, FaExclamationTriangle, FaInfoCircle, FaTrash, FaEdit, FaPlus } from 'react-icons/fa';

const ConfirmModal = ({
  isOpen,
  onClose,
  onConfirm,
  title,
  message,
  type = 'warning', // 'warning', 'danger', 'info', 'success'
  action = 'confirm', // 'delete', 'edit', 'add', 'confirm'
  confirmText = 'Konfirmasi',
  cancelText = 'Batal',
  loading = false,
  icon = null,
  showIcon = true,
  confirmDisabled = false,
}) => {
  // Always calculate helper functions first to ensure consistent execution order
  // Icon berdasarkan type dan action
  const getIcon = () => {
    if (icon) return icon;
    
    if (action === 'delete') return <FaTrash className="w-3 h-3" />;
    if (action === 'edit') return <FaEdit className="w-3 h-3" />;
    if (action === 'add') return <FaPlus className="w-3 h-3" />;
    
    switch (type) {
      case 'danger':
        return <FaExclamationTriangle className="w-3 h-3" />;
      case 'info':
        return <FaInfoCircle className="w-3 h-3" />;
      case 'success':
        return <FaCheck className="w-3 h-3" />;
      default:
        return <FaExclamationTriangle className="w-3 h-3" />;
    }
  };

  // Color scheme berdasarkan type
  const getColorScheme = () => {
    switch (type) {
      case 'danger':
        return {
          bg: 'bg-red-50',
          border: 'border-red-200',
          iconBg: 'bg-red-100',
          iconColor: 'text-red-600',
          button: 'bg-red-600 hover:bg-red-700 disabled:bg-red-400',
          text: 'text-red-800',
          accent: 'bg-red-500',
          overlay: 'bg-black/45',
          shadow: 'shadow-[0_20px_45px_rgba(220,38,38,0.18)]',
          buttonShadow: 'shadow-[0_12px_30px_rgba(220,38,38,0.25)]',
        };
      case 'info':
        return {
          bg: 'bg-blue-50',
          border: 'border-blue-200',
          iconBg: 'bg-blue-100',
          iconColor: 'text-blue-600',
          button: 'bg-blue-600 hover:bg-blue-700 disabled:bg-blue-400',
          text: 'text-blue-800',
          accent: 'bg-gradient-to-r from-blue-500 to-blue-600',
          overlay: 'bg-blue-900/20',
          shadow: 'shadow-[0_20px_50px_rgba(37,99,235,0.20)]',
          buttonShadow: 'shadow-[0_12px_30px_rgba(37,99,235,0.28)]'
        };
      case 'success':
        return {
          bg: 'bg-green-50',
          border: 'border-green-200',
          iconBg: 'bg-green-100',
          iconColor: 'text-green-600',
          button: 'bg-green-600 hover:bg-green-700 disabled:bg-green-400',
          text: 'text-green-800',
          accent: 'bg-gradient-to-r from-green-500 to-green-600',
          overlay: 'bg-emerald-900/20',
          shadow: 'shadow-[0_20px_50px_rgba(22,163,74,0.20)]',
          buttonShadow: 'shadow-[0_12px_30px_rgba(22,163,74,0.25)]'
        };
      default:
        return {
          bg: 'bg-amber-50',
          border: 'border-amber-200',
          iconBg: 'bg-amber-100',
          iconColor: 'text-amber-600',
          button: 'bg-amber-600 hover:bg-amber-700 disabled:bg-amber-400',
          text: 'text-amber-800',
          accent: 'bg-gradient-to-r from-amber-500 to-amber-600',
          overlay: 'bg-black/35',
          shadow: 'shadow-[0_20px_50px_rgba(217,119,6,0.18)]',
          buttonShadow: 'shadow-[0_12px_30px_rgba(217,119,6,0.25)]'
        };
    }
  };

  const colors = getColorScheme();

  // Early return AFTER all helper functions are defined
  if (!isOpen) {
    return null;
  }

  return (
    <div className={`fixed inset-0 z-50 flex items-center justify-center px-4 py-6 ${colors.overlay || 'bg-black/40'} backdrop-blur-sm`}>
      <div className="relative w-full max-w-md">
        <div className={`${colors.accent} h-[5px] rounded-t-2xl`} />
        <div className={`bg-white rounded-2xl ${colors.shadow || 'shadow-2xl'} border ${colors.border} overflow-hidden`}>
          {/* Header */}
          <div className={`flex items-center justify-between px-5 py-4 border-b ${colors.border} ${colors.bg}`}>
            <div className="flex items-center space-x-3">
              {showIcon && (
                <div className={`w-9 h-9 ${colors.iconBg} rounded-full flex items-center justify-center`}>
                  <div className={`${colors.iconColor} text-base`}>
                    {getIcon()}
                  </div>
                </div>
              )}
              <div>
                <h3 className="text-base font-semibold text-gray-900 leading-tight">{title}</h3>
                <p className="text-xs text-gray-500">
                  {type === 'danger'
                    ? 'Pastikan alasan penolakan sudah jelas sebelum melanjutkan.'
                    : 'Pastikan data sudah sesuai sebelum melanjutkan'}
                </p>
              </div>
            </div>
            <button
              onClick={onClose}
              className="text-gray-400 hover:text-gray-600 transition-colors duration-200 p-1.5 rounded-full hover:bg-gray-100"
            >
              <FaTimes className="w-5 h-5" />
            </button>
          </div>
          
          {/* Content */}
          <div className="px-5 py-4 space-y-3">
            <div className={`${colors.text} text-sm leading-relaxed`}>
              {typeof message === 'string' ? (
                <p className="whitespace-pre-wrap">{message}</p>
              ) : (
                message
              )}
            </div>
          </div>

          {/* Footer */}
          <div className="flex flex-col-reverse sm:flex-row sm:justify-end sm:space-x-2 space-y-2 sm:space-y-0 px-5 py-4 bg-gray-50 border-t border-gray-100">
            <button
              onClick={onClose}
            disabled={loading}
              className="w-full sm:w-auto mt-2 sm:mt-0 px-4 py-2 text-sm font-medium text-gray-700 bg-white border border-gray-300 hover:bg-gray-100 disabled:opacity-50 disabled:cursor-not-allowed rounded-lg focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-gray-400 transition-all duration-200"
            >
              {cancelText}
            </button>
            <button
              onClick={onConfirm}
            disabled={loading || confirmDisabled}
              className={`w-full sm:w-auto px-4 py-2 text-sm font-semibold text-white ${colors.button} ${colors.buttonShadow || ''} disabled:cursor-not-allowed rounded-lg focus:outline-none focus:ring-2 focus:ring-offset-2 transition-all duration-200 flex items-center justify-center space-x-2`}
            >
              {loading ? (
                <>
                  <div className="w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin"></div>
                  <span>Memproses...</span>
                </>
              ) : (
                <>
                  {getIcon()}
                  <span>{confirmText}</span>
                </>
              )}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};

export default ConfirmModal;
