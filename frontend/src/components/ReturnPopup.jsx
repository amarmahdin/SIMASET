import React, { useState, useEffect } from "react";
import {
  FaTimes,
  FaUpload,
  FaCamera,
  FaVideo,
  FaTrash,
  FaCheck,
} from "react-icons/fa";
import { compressImage, validateImage, validateVideo } from "../utils/imageCompression";
import useSocket from "../hooks/useSocket";
import { useSelector } from "react-redux";

const ReturnPopup = ({
  isOpen,
  onClose,
  onConfirm,
  pengajuanData,
  loading,
  uploadProgress = 0,
}) => {
  const [reason, setReason] = useState("");
  const [returnNotes, setReturnNotes] = useState("");
  const [photos, setPhotos] = useState([]);
  const [videos, setVideos] = useState([]);
  const [checkedItems, setCheckedItems] = useState({});
  const [mobilBarang, setMobilBarang] = useState([]);
  const [barangQuantities, setBarangQuantities] = useState({}); // Jumlah yang di-edit per barang
  const [barangNotes, setBarangNotes] = useState({}); // Catatan per barang
  const [errors, setErrors] = useState({});
  const [isCompressing, setIsCompressing] = useState(false);
  const [compressionProgress, setCompressionProgress] = useState({ percent: 0, message: '', isActive: false });
  
  const user = useSelector((state) => state.auth.user);
  const { socket } = useSocket(user?.role, user?.uuid);

  // Listen for video compression progress
  useEffect(() => {
    if (!socket) return;
    
    const handleProgress = (data) => {
      console.log('📊 [ReturnPopup] Compression progress:', data);
      setCompressionProgress({
        percent: data.percent || 0,
        message: data.message || 'Mengompresi video...',
        isActive: true
      });
      
      // If progress is 100%, keep it active for a moment then fade out
      if (data.percent >= 100) {
        setTimeout(() => {
          setCompressionProgress(prev => ({ ...prev, isActive: false }));
        }, 2000);
      }
    };
    
    socket.on('video-compression-progress', handleProgress);
    
    return () => {
      socket.off('video-compression-progress', handleProgress);
    };
  }, [socket]);

  // Load mobil barang when modal opens
  useEffect(() => {
    if (isOpen && pengajuanData?.mobil?.barang) {
      let barangData = [];
      try {
        if (typeof pengajuanData.mobil.barang === "string") {
          const parsed = JSON.parse(pengajuanData.mobil.barang);
          // Ensure parsed result is an array
          barangData = Array.isArray(parsed) ? parsed : [];
        } else if (Array.isArray(pengajuanData.mobil.barang)) {
          barangData = pengajuanData.mobil.barang;
        } else {
          // If it's an object or other type, default to empty array
          barangData = [];
        }
      } catch {
        barangData = [];
      }
      
      // Final safety check: ensure barangData is always an array
      if (!Array.isArray(barangData)) {
        barangData = [];
      }
      
      setMobilBarang(barangData);

      // Initialize checked items, quantities, and notes
      const initialChecked = {};
      const initialQuantities = {};
      const initialNotes = {};
      barangData.forEach((item, index) => {
        initialChecked[index] = false;
        initialQuantities[index] = item.jumlah || ''; // Default ke jumlah dari data mobil
        initialNotes[index] = '';
      });
      setCheckedItems(initialChecked);
      setBarangQuantities(initialQuantities);
      setBarangNotes(initialNotes);
    } else {
      // Reset when modal closes or no data
      setMobilBarang([]);
      setCheckedItems({});
      setBarangQuantities({});
      setBarangNotes({});
    }
  }, [isOpen, pengajuanData]);

  const handlePhotoUpload = async (e) => {
    const files = Array.from(e.target.files);
    if (files.length === 0) return;

    setIsCompressing(true);
    setErrors((prev) => ({ ...prev, photo: "" }));

    try {
      // Validasi semua file terlebih dahulu
      for (const file of files) {
        const validation = validateImage(file);
        if (!validation.valid) {
          setErrors((prev) => ({
            ...prev,
            photo: validation.error,
          }));
          setIsCompressing(false);
          e.target.value = ''; // Reset input
          return;
        }
      }

      // Kompresi semua foto secara paralel
      const compressedPhotos = await Promise.all(
        files.map(async (file) => {
          const compressedFile = await compressImage(file);
          return {
            file: compressedFile,
            preview: URL.createObjectURL(compressedFile),
            id: Date.now() + Math.random(),
          };
        })
      );

      setPhotos((prev) => [...prev, ...compressedPhotos]);
    } catch (error) {
      console.error('Error compressing photos:', error);
      setErrors((prev) => ({
        ...prev,
        photo: 'Gagal mengompresi foto. Silakan coba lagi.',
      }));
      e.target.value = ''; // Reset input
    } finally {
      setIsCompressing(false);
    }
  };

  const handleVideoUpload = (e) => {
    const files = Array.from(e.target.files);
    if (files.length === 0) return;

    setErrors((prev) => ({ ...prev, video: "" }));

    // Validasi semua video
    const validVideos = [];
    for (const file of files) {
      const validation = validateVideo(file);
      if (!validation.valid) {
        setErrors((prev) => ({
          ...prev,
          video: validation.error,
        }));
        e.target.value = ''; // Reset input
        return;
      }
      validVideos.push({
        file,
        preview: URL.createObjectURL(file),
        id: Date.now() + Math.random(),
      });
    }

    setVideos((prev) => [...prev, ...validVideos]);
  };

  const removePhoto = (id) => {
    setPhotos((prev) => {
      const photo = prev.find((p) => p.id === id);
      if (photo) {
        URL.revokeObjectURL(photo.preview);
      }
      return prev.filter((p) => p.id !== id);
    });
  };

  const removeVideo = (id) => {
    setVideos((prev) => {
      const video = prev.find((v) => v.id === id);
      if (video) {
        URL.revokeObjectURL(video.preview);
      }
      return prev.filter((v) => v.id !== id);
    });
  };

  const handleItemCheck = (index) => {
    setCheckedItems((prev) => ({
      ...prev,
      [index]: !prev[index],
    }));
  };

  const handleQuantityChange = (index, value) => {
    setBarangQuantities((prev) => ({
      ...prev,
      [index]: value
    }));
  };

  const handleNoteChange = (index, value) => {
    setBarangNotes((prev) => ({
      ...prev,
      [index]: value
    }));
  };

  const handleSubmit = (e) => {
    e.preventDefault();
    const newErrors = {};

    if (!reason.trim()) {
      newErrors.reason = "Alasan pengembalian harus diisi";
    }

    if (photos.length === 0) {
      newErrors.photo = "Minimal 1 foto kondisi mobil harus diupload";
    }

    if (videos.length === 0) {
      newErrors.video = "Minimal 1 video kondisi mobil harus diupload";
    }

    // Validasi ukuran total file
    // Perhitungan realistis: 
    // - 5 video x 500MB = 2.5GB (maksimal)
    // - 10 foto x 2MB = 20MB (setelah kompresi)
    // - Total maksimal realistis: 2.5GB, tapi untuk safety kita set 2GB
    // - Jika nginx limit lebih kecil, akan error 413 (perlu disesuaikan di server)
    const MAX_TOTAL_SIZE = 2 * 1024 * 1024 * 1024; // 2GB (untuk mengakomodasi multiple video besar)
    let totalSize = 0;
    
    photos.forEach((photo) => {
      totalSize += photo.file.size;
    });
    
    videos.forEach((video) => {
      totalSize += video.file.size;
    });
    
    if (totalSize > MAX_TOTAL_SIZE) {
      const totalSizeMB = (totalSize / (1024 * 1024)).toFixed(2);
      const maxSizeMB = (MAX_TOTAL_SIZE / (1024 * 1024)).toFixed(0);
      newErrors.fileSize = `Ukuran total file terlalu besar (${totalSizeMB}MB). Maksimal ${maxSizeMB}MB. Silakan kurangi jumlah atau ukuran video.`;
    }

    if (Object.keys(newErrors).length > 0) {
      setErrors(newErrors);
      return;
    }

    // Prepare barang data with edited quantities, notes, and checklist status
    // Jika checkbox dicentang (sesuai), gunakan jumlah asli
    // Jika checkbox tidak dicentang (tidak sesuai), gunakan jumlah yang di-edit
    const barangDataWithHistory = mobilBarang.map((item, index) => {
      const isChecked = checkedItems[index] || false;
      const editedQuantity = barangQuantities[index] || item.jumlah;
      return {
        ...item,
        originalJumlah: item.jumlah, // Jumlah dari data mobil
        editedJumlah: isChecked ? item.jumlah : editedQuantity, // Jika dicentang, gunakan jumlah asli; jika tidak, gunakan jumlah yang di-edit
        note: barangNotes[index] || '', // Catatan
        isChecked: isChecked, // Status checklist
        checkedAt: isChecked ? new Date().toISOString() : null
      };
    });
    
    // Update barangQuantities untuk dikirim ke backend
    // Hanya kirim jumlah yang di-edit jika checkbox tidak dicentang
    const quantitiesToSend = {};
    mobilBarang.forEach((item, index) => {
      const isChecked = checkedItems[index] || false;
      if (!isChecked && barangQuantities[index] !== undefined && barangQuantities[index] !== null && barangQuantities[index] !== '') {
        // Hanya kirim jika checkbox tidak dicentang dan ada jumlah yang di-edit
        quantitiesToSend[index] = barangQuantities[index];
      }
    });

    const formData = new FormData();
    formData.append("reason", reason);
    if (returnNotes) {
      formData.append("returnNotes", returnNotes);
    }
    if (mobilBarang.length > 0) {
      formData.append("checklistItems", JSON.stringify(checkedItems));
      formData.append("barangQuantities", JSON.stringify(quantitiesToSend)); // Hanya kirim jumlah yang di-edit untuk barang yang tidak sesuai
      formData.append("barangNotes", JSON.stringify(barangNotes));
      formData.append("barangDataWithHistory", JSON.stringify(barangDataWithHistory));
    }

    // Append photos
    photos.forEach((photo) => {
      formData.append("return_photos", photo.file);
    });

    // Append videos
    videos.forEach((video) => {
      formData.append("return_videos", video.file);
    });

    // Langsung kirim tanpa konfirmasi
    onConfirm(formData);
  };

  const handleClose = () => {
    // Clean up object URLs
    photos.forEach((photo) => URL.revokeObjectURL(photo.preview));
    videos.forEach((video) => URL.revokeObjectURL(video.preview));

    setReason("");
    setReturnNotes("");
    setPhotos([]);
    setVideos([]);
    setCheckedItems({});
    setMobilBarang([]);
    setBarangQuantities({});
    setBarangNotes({});
    setErrors({});
    onClose();
  };

  // Always render - use conditional rendering in JSX instead of early return
  // This ensures hooks are always called with the same number every render
  if (!isOpen) {
    return null;
  }

  const currentTime = new Date();
  const returnTime = new Date(pengajuanData?.returned_at_plan);
  const isLate = currentTime > returnTime;

  return (
    <div
      className="fixed inset-0 flex items-center justify-center z-50"
      style={{ backgroundColor: "rgba(0, 0, 0, 0.1)" }}
    >
      <div className="bg-white rounded-xl p-5 w-full max-w-4xl mx-4 shadow-2xl border border-gray-100 max-h-[90vh] flex flex-col">
        <div className="flex justify-between items-center mb-3">
          <h2 className="text-base font-semibold text-gray-800">
            {isLate ? "Late Return" : "Car Return"}
          </h2>
          <button
            onClick={handleClose}
            className="text-gray-400 hover:text-gray-600 transition-colors p-1 rounded-full hover:bg-gray-100 cursor-pointer"
            disabled={loading}
          >
            <FaTimes className="w-4 h-4" />
          </button>
        </div>

        {isLate && (
          <div className="mb-3 p-2 bg-red-100 border border-red-300 rounded-lg">
            <p className="text-red-700 text-xs">
              ⚠️ Waktu pengembalian sudah terlambat. Silakan berikan alasan
              keterlambatan.
            </p>
          </div>
        )}
        
        {/* Compression Progress Indicator */}
        {compressionProgress.isActive && (
          <div className="mb-3 p-3 bg-blue-50 border border-blue-200 rounded-lg">
            <div className="flex items-center justify-between mb-2">
              <span className="text-xs font-medium text-blue-800">{compressionProgress.message}</span>
              <span className="text-xs font-semibold text-blue-600">{compressionProgress.percent}%</span>
            </div>
            <div className="w-full bg-blue-200 rounded-full h-2">
              <div 
                className="bg-blue-600 h-2 rounded-full transition-all duration-300"
                style={{ width: `${compressionProgress.percent}%` }}
              ></div>
            </div>
          </div>
        )}

        {/* Upload Progress Indicator - Hanya muncul jika ada file yang diupload */}
        {loading && uploadProgress > 0 && uploadProgress < 100 && (photos.length > 0 || videos.length > 0) && (
          <div className="mb-3 p-3 bg-green-50 border border-green-200 rounded-lg">
            <div className="flex items-center justify-between mb-2">
              <span className="text-xs font-medium text-green-800">Mengupload file ke server...</span>
              <span className="text-xs font-semibold text-green-600">{uploadProgress}%</span>
            </div>
            <div className="w-full bg-green-200 rounded-full h-2">
              <div 
                className="bg-green-600 h-2 rounded-full transition-all duration-300"
                style={{ width: `${uploadProgress}%` }}
              ></div>
            </div>
            <p className="text-xs text-green-700 mt-1">
              {photos.length > 0 && `${photos.length} foto`}
              {photos.length > 0 && videos.length > 0 && ' + '}
              {videos.length > 0 && `${videos.length} video`}
            </p>
          </div>
        )}

        <div className="flex-1 overflow-y-auto pr-1">
          <form onSubmit={handleSubmit} className="space-y-4">
            <div className="grid md:grid-cols-2 gap-4">
              <div className="space-y-3">
                <div>
                  <label className="block text-xs font-medium text-gray-700 mb-1">
                    Alasan Pengembalian *
                  </label>
                  <textarea
                    value={reason}
                    onChange={(e) => setReason(e.target.value)}
                    className={`w-full px-3 py-2 border rounded-lg focus:outline-none focus:ring-2 focus:ring-[#39AD1F] focus:border-[#39AD1F] text-sm ${
                      errors.reason ? "border-red-500" : "border-gray-300"
                    }`}
                    rows={3}
                    placeholder="Masukkan alasan pengembalian mobil..."
                    disabled={loading}
                  />
                  {errors.reason && (
                    <p className="text-red-500 text-xs mt-1">{errors.reason}</p>
                  )}
                </div>

                <div>
                  <label className="block text-xs font-medium text-gray-700 mb-1">
                    Catatan Pengembalian (Opsional)
                  </label>
                  <textarea
                    value={returnNotes}
                    onChange={(e) => setReturnNotes(e.target.value)}
                    className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#39AD1F] focus:border-[#39AD1F] text-sm"
                    rows={2}
                    placeholder="Tambahkan catatan tentang kondisi mobil..."
                    disabled={loading}
                  />
                </div>

                {mobilBarang.length > 0 && (
                  <div>
                    <label className="block text-xs font-medium text-gray-700 mb-2 flex items-center">
                      <FaCheck className="mr-2 text-green-600 w-3 h-3" />
                      Checklist Barang di Mobil (Opsional)
                    </label>
                    <div className="space-y-3 max-h-96 overflow-y-auto border border-gray-200 rounded-lg p-3">
                      {mobilBarang.map((item, index) => (
                        <div
                          key={index}
                          className="border-b border-gray-100 pb-3 last:border-b-0 last:pb-0"
                        >
                          {/* Checklist di bagian atas */}
                          <div className="flex items-center justify-between mb-2">
                            <div className="flex items-center gap-2">
                              <span className="font-medium text-gray-700 text-xs">
                              {item.nama}
                            </span>
                            {item.jumlah && (
                                <span className="text-gray-500 text-xs">
                                  (Jumlah Data: {item.jumlah})
                              </span>
                            )}
                            </div>
                            
                            {/* Checklist */}
                            <div className="flex items-center">
                              {checkedItems[index] && (
                                <FaCheck className="text-green-600 w-3 h-3 mr-1" />
                              )}
                          <input
                            type="checkbox"
                            checked={checkedItems[index] || false}
                            onChange={() => handleItemCheck(index)}
                            className="w-4 h-4 text-blue-600 rounded cursor-pointer"
                                title="Ceklis jika sesuai"
                          />
                            </div>
                          </div>

                          {/* Form Edit Jumlah dan Catatan - hanya muncul jika checkbox tidak dicentang */}
                          {!checkedItems[index] && (
                            <div className="mt-2 space-y-2 pl-2 border-l-2 border-orange-200 bg-orange-50 p-2 rounded">
                              {/* Edit Jumlah */}
                              <div>
                                <label className="block text-xs text-gray-600 mb-1">Edit Jumlah:</label>
                                <input
                                  type="number"
                                  min="0"
                                  value={barangQuantities[index] || ''}
                                  onChange={(e) => handleQuantityChange(index, e.target.value)}
                                  placeholder="Jumlah aktual"
                                  className="w-full px-2 py-1 text-xs border border-gray-300 rounded focus:outline-none focus:ring-2 focus:ring-[#39AD1F]"
                                />
                              </div>

                              {/* Catatan */}
                              <div>
                                <label className="block text-xs text-gray-600 mb-1">Catatan:</label>
                                <textarea
                                  value={barangNotes[index] || ''}
                                  onChange={(e) => handleNoteChange(index, e.target.value)}
                                  placeholder="Tambahkan catatan jika ada ketidaksesuaian..."
                                  rows="2"
                                  className="w-full px-2 py-1 text-xs border border-gray-300 rounded focus:outline-none focus:ring-2 focus:ring-[#39AD1F] resize-none"
                                />
                              </div>
                            </div>
                          )}
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </div>

              <div className="space-y-3">
                <div>
                  <label className="block text-xs font-medium text-gray-700 mb-1 flex items-center">
                    <FaCamera className="mr-2 text-blue-600 w-3 h-3" />
                    Foto Kondisi Mobil *
                  </label>
                  <div
                    tabIndex={0}
                    className={`border-2 border-dashed rounded-lg p-2 text-center transition-colors focus-within:border-[#39AD1F] focus-within:ring-2 focus-within:ring-[#39AD1F] ${
                      errors.photo
                        ? "border-red-500 bg-red-50"
                        : photos.length > 0
                        ? "border-[#39AD1F]"
                        : "border-gray-300 hover:border-gray-400"
                    }`}
                  >
                    <input
                      type="file"
                      accept="image/*"
                      multiple
                      onChange={handlePhotoUpload}
                      className="hidden"
                      id="photo-upload"
                      disabled={loading || isCompressing}
                    />
                    <label
                      htmlFor="photo-upload"
                      className={`cursor-pointer flex flex-col items-center ${(loading || isCompressing) ? 'opacity-50 cursor-not-allowed' : ''}`}
                    >
                      <FaUpload className="text-gray-400 text-sm mb-1" />
                      <p
                        className={`text-xs ${
                          errors.photo ? "text-red-600" : "text-gray-600"
                        }`}
                      >
                        {isCompressing ? 'Mengompresi foto...' : 'Upload Foto (Minimal 1 foto)'}
                      </p>
                      <p
                        className={`text-xs ${
                          errors.photo ? "text-red-500" : "text-gray-500"
                        }`}
                      >
                        Max 2MB setelah kompresi
                      </p>
                      {photos.length > 0 && (
                        <p className="text-xs text-blue-600 mt-1">
                          {photos.length} foto terupload
                        </p>
                      )}
                    </label>
                  </div>
                  {photos.length > 0 && (
                    <div className="mt-2 grid grid-cols-2 sm:grid-cols-3 gap-2">
                      {photos.map((photo) => (
                        <div key={photo.id} className="relative">
                          <img
                            src={photo.preview}
                            alt="Preview"
                            className="w-full h-20 object-cover rounded-lg"
                          />
                          <button
                            type="button"
                            onClick={() => removePhoto(photo.id)}
                            className="absolute -top-1 -right-1 bg-red-500 text-white rounded-full w-5 h-5 flex items-center justify-center text-xs"
                          >
                            <FaTimes />
                          </button>
                        </div>
                      ))}
                    </div>
                  )}
                  {errors.photo && (
                    <p className="text-red-500 text-xs mt-1">{errors.photo}</p>
                  )}
                </div>

                <div>
                  <label className="block text-xs font-medium text-gray-700 mb-1 flex items-center">
                    <FaVideo className="mr-2 text-red-600 w-3 h-3" />
                    Video Kondisi Mobil *
                  </label>
                  <div
                    tabIndex={0}
                    className={`border-2 border-dashed rounded-lg p-2 text-center transition-colors focus-within:border-[#39AD1F] focus-within:ring-2 focus-within:ring-[#39AD1F] ${
                      errors.video
                        ? "border-red-500 bg-red-50"
                        : videos.length > 0
                        ? "border-[#39AD1F]"
                        : "border-gray-300 hover:border-gray-400"
                    }`}
                  >
                    <input
                      type="file"
                      accept="video/*"
                      multiple
                      onChange={handleVideoUpload}
                      className="hidden"
                      id="video-upload"
                      disabled={loading}
                    />
                    <label
                      htmlFor="video-upload"
                      className="cursor-pointer flex flex-col items-center"
                    >
                      <FaUpload className="text-gray-400 text-sm mb-1" />
                      <p
                        className={`text-xs ${
                          errors.video ? "text-red-600" : "text-gray-600"
                        }`}
                      >
                        Upload Video (Minimal 1 video)
                      </p>
                      <p
                        className={`text-xs ${
                          errors.video ? "text-red-500" : "text-gray-500"
                        }`}
                      >
                        Max 500MB per file (akan dikompresi di server menjadi max 40MB)
                      </p>
                      {videos.length > 0 && (
                        <p className="text-xs text-blue-600 mt-1">
                          {videos.length} video terupload
                        </p>
                      )}
                    </label>
                  </div>
                  {videos.length > 0 && (
                    <div className="mt-2 space-y-1">
                      {videos.map((video) => (
                        <div
                          key={video.id}
                          className="flex items-center justify-between bg-gray-50 p-2 rounded text-xs"
                        >
                          <span className="text-gray-700 truncate">
                            {video.file.name}
                          </span>
                          <button
                            type="button"
                            onClick={() => removeVideo(video.id)}
                            className="text-red-500 hover:text-red-700 ml-2"
                          >
                            <FaTrash className="w-3 h-3" />
                          </button>
                        </div>
                      ))}
                    </div>
                  )}
                  {errors.video && (
                    <p className="text-red-500 text-xs mt-1">{errors.video}</p>
                  )}
                </div>
              </div>
            </div>
            
            {/* Error untuk ukuran total file */}
            {errors.fileSize && (
              <div className="bg-red-50 border border-red-200 rounded-lg p-3">
                <p className="text-red-700 text-xs font-medium">{errors.fileSize}</p>
              </div>
            )}

            <div className="flex flex-col sm:flex-row sm:justify-end gap-2">
              <button
                type="button"
                onClick={handleClose}
                className="px-3 py-2 text-xs font-medium text-gray-700 bg-gray-200 rounded-lg hover:bg-gray-300 focus:outline-none focus:ring-2 focus:ring-gray-500 transition-colors cursor-pointer"
                disabled={loading}
              >
                Batal
              </button>
              <button
                type="submit"
                className={`px-3 py-2 text-xs font-medium text-white rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500 transition-colors ${
                  loading || compressionProgress.isActive || photos.length === 0 || videos.length === 0
                    ? "bg-gray-400 cursor-not-allowed"
                    : "bg-blue-600 hover:bg-blue-700 cursor-pointer"
                }`}
                disabled={loading || compressionProgress.isActive || photos.length === 0 || videos.length === 0}
                title={
                  photos.length === 0 || videos.length === 0
                    ? "Minimal 1 foto dan 1 video harus diupload"
                    : ""
                }
              >
                {compressionProgress.isActive ? (
                  <span className="flex items-center gap-2">
                    <svg className="animate-spin h-4 w-4 text-white" xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24">
                      <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4"></circle>
                      <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"></path>
                    </svg>
                    {compressionProgress.percent}%
                  </span>
                ) : loading ? (
                  "Mengirim..."
                ) : (
                  "Kirim Permintaan"
                )}
              </button>
            </div>
          </form>
        </div>
      </div>
    </div>
  );
};

export default ReturnPopup;
