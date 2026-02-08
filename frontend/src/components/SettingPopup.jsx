import React, { useState, useEffect, useRef } from "react";
import { FaTimes, FaCog, FaVideo, FaImage } from "react-icons/fa";
import { clearCompressionSettingsCache } from "../utils/compressionSettings.js";
import { apiUrl } from "../utils/apiBase";

const SettingPopup = ({ isOpen, onClose }) => {
  const [compressVideo, setCompressVideo] = useState(true);
  const [compressPhoto, setCompressPhoto] = useState(true);
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");
  const popupRef = useRef(null);

  useEffect(() => {
    if (isOpen) {
      fetchSettings();
    }
  }, [isOpen]);

  // Remove the document-level click outside handler
  // We'll handle it directly on the backdrop div instead

  const fetchSettings = async () => {
    try {
      setLoading(true);
      setError("");
      const response = await fetch(apiUrl("/compression-settings"), {
        credentials: "include",
      });

      if (!response.ok) {
        throw new Error("Gagal mengambil pengaturan");
      }

      const result = await response.json();
      if (result.success && result.data) {
        setCompressVideo(result.data.compress_video ?? true);
        setCompressPhoto(result.data.compress_photo ?? true);
      }
    } catch (err) {
      console.error("Error fetching compression settings:", err);
      setError("Gagal mengambil pengaturan kompresi");
    } finally {
      setLoading(false);
    }
  };

  const handleSave = async () => {
    try {
      setSaving(true);
      setError("");
      setSuccess("");

      const response = await fetch(apiUrl("/compression-settings"), {
        method: "PUT",
        headers: {
          "Content-Type": "application/json",
        },
        credentials: "include",
        body: JSON.stringify({
          compress_video: compressVideo,
          compress_photo: compressPhoto,
        }),
      });

      if (!response.ok) {
        const errorData = await response.json();
        throw new Error(errorData.msg || "Gagal menyimpan pengaturan");
      }

      const result = await response.json();
      setSuccess(result.msg || "Pengaturan berhasil disimpan");
      
      // Clear compression settings cache
      clearCompressionSettingsCache();
      
      // Clear success message after 2 seconds
      setTimeout(() => {
        setSuccess("");
      }, 2000);
    } catch (err) {
      console.error("Error saving compression settings:", err);
      setError(err.message || "Gagal menyimpan pengaturan");
    } finally {
      setSaving(false);
    }
  };

  if (!isOpen) {
    return null;
  }

  return (
    <div
      className="fixed inset-0 flex items-center justify-center z-50"
      style={{ backgroundColor: "rgba(0, 0, 0, 0.1)" }}
      onClick={(e) => {
        // Close only if clicking directly on the backdrop div itself
        // e.target === e.currentTarget means we clicked the backdrop, not a child
        if (e.target === e.currentTarget) {
          onClose();
        }
      }}
    >
      <div
        ref={popupRef}
        className="bg-white rounded-xl p-6 w-96 max-w-sm mx-4 shadow-2xl border border-gray-100 transform transition-all duration-300 ease-in-out"
        onClick={(e) => {
          // Stop all click events from bubbling up to the backdrop
          // This prevents the popup from closing when clicking anywhere inside
          e.stopPropagation();
        }}
        onMouseDown={(e) => {
          // Also stop mousedown events to prevent any issues
          e.stopPropagation();
        }}
      >
        {/* Header */}
        <div className="flex items-center justify-between mb-6">
          <div className="flex items-center space-x-2">
            <FaCog className="w-5 h-5 text-blue-600" />
            <h2 className="text-lg font-semibold text-gray-800">Pengaturan</h2>
          </div>
          <button
            onClick={onClose}
            className="text-gray-400 hover:text-gray-600 transition-colors p-1 rounded-full hover:bg-gray-100"
          >
            <FaTimes className="w-4 h-4" />
          </button>
        </div>

        {loading ? (
          <div className="text-center py-8">
            <div className="inline-block animate-spin rounded-full h-8 w-8 border-b-2 border-blue-600"></div>
            <p className="mt-2 text-gray-600 text-sm">Memuat pengaturan...</p>
          </div>
        ) : (
          <div className="space-y-6">
            {/* Compress Video Toggle */}
            <div className="flex items-center justify-between p-4 bg-gray-50 rounded-lg">
              <div className="flex items-center space-x-3">
                <div className="w-10 h-10 bg-blue-100 rounded-full flex items-center justify-center">
                  <FaVideo className="w-5 h-5 text-blue-600" />
                </div>
                <div>
                  <p className="text-sm font-medium text-gray-800">Kompresi Video</p>
                  <p className="text-xs text-gray-500">Kompres video menjadi maksimal 25MB (jika OFF, kirim file asli)</p>
                </div>
              </div>
              <label className="relative inline-flex items-center cursor-pointer">
                <input
                  type="checkbox"
                  checked={compressVideo}
                  onChange={(e) => setCompressVideo(e.target.checked)}
                  className="sr-only peer"
                />
                <div className="w-11 h-6 bg-gray-200 peer-focus:outline-none peer-focus:ring-4 peer-focus:ring-blue-300 rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-gray-300 after:border after:rounded-full after:h-5 after:w-5 after:transition-all peer-checked:bg-blue-600"></div>
              </label>
            </div>

            {/* Compress Photo Toggle */}
            <div className="flex items-center justify-between p-4 bg-gray-50 rounded-lg">
              <div className="flex items-center space-x-3">
                <div className="w-10 h-10 bg-green-100 rounded-full flex items-center justify-center">
                  <FaImage className="w-5 h-5 text-green-600" />
                </div>
                <div>
                  <p className="text-sm font-medium text-gray-800">Kompresi Foto</p>
                  <p className="text-xs text-gray-500">Kompres foto menjadi maksimal 2MB (jika OFF, kirim file asli)</p>
                </div>
              </div>
              <label className="relative inline-flex items-center cursor-pointer">
                <input
                  type="checkbox"
                  checked={compressPhoto}
                  onChange={(e) => setCompressPhoto(e.target.checked)}
                  className="sr-only peer"
                />
                <div className="w-11 h-6 bg-gray-200 peer-focus:outline-none peer-focus:ring-4 peer-focus:ring-blue-300 rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-gray-300 after:border after:rounded-full after:h-5 after:w-5 after:transition-all peer-checked:bg-blue-600"></div>
              </label>
            </div>

            {/* Error Message */}
            {error && (
              <div className="p-3 bg-red-50 border border-red-200 text-red-700 rounded-lg text-sm">
                {error}
              </div>
            )}

            {/* Success Message */}
            {success && (
              <div className="p-3 bg-green-50 border border-green-200 text-green-700 rounded-lg text-sm">
                {success}
              </div>
            )}

            {/* Action Buttons */}
            <div className="flex space-x-3 pt-4">
              <button
                onClick={onClose}
                className="flex-1 bg-gray-200 text-gray-700 py-2.5 px-4 rounded-lg hover:bg-gray-300 transition-colors font-medium cursor-pointer"
              >
                Batal
              </button>
              <button
                onClick={handleSave}
                disabled={saving}
                className="flex-1 flex items-center justify-center space-x-2 bg-blue-600 text-white py-2.5 px-4 rounded-lg hover:bg-blue-700 transition-colors font-medium cursor-pointer disabled:bg-gray-400 disabled:cursor-not-allowed"
              >
                {saving ? (
                  <>
                    <div className="w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin"></div>
                    <span>Menyimpan...</span>
                  </>
                ) : (
                  <span>Simpan</span>
                )}
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};

export default SettingPopup;

