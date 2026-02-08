import React, { useState, useEffect } from "react";
import {
  FaCamera,
  FaVideo,
  FaCheck,
  FaTimes,
  FaUpload,
  FaTrash,
} from "react-icons/fa";
import ConfirmModal from "./ConfirmModal";
import {
  compressImage,
  validateImage,
  validateVideo,
} from "../utils/imageCompression";
import useSocket from "../hooks/useSocket";
import { useSelector } from "react-redux";

const InspectionModal = ({
  isOpen,
  onClose,
  onConfirm,
  currentTrip,
  loading,
  rejectionReason,
  previousInspectionData,
  uploadProgress = 0,
}) => {
  const [photos, setPhotos] = useState([]);
  const [videos, setVideos] = useState([]);
  const [checkedItems, setCheckedItems] = useState({});
  const [mobilBarang, setMobilBarang] = useState([]);
  const [inspectionNotes, setInspectionNotes] = useState("");
  const [barangQuantities, setBarangQuantities] = useState({}); // Jumlah yang di-edit per barang
  const [barangNotes, setBarangNotes] = useState({}); // Catatan per barang

  // State untuk success modal
  const [showSuccessModal, setShowSuccessModal] = useState(false);
  const [successMessage, setSuccessMessage] = useState("");
  const [hideMainModal, setHideMainModal] = useState(false);
  const [isCompressing, setIsCompressing] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false); // Track submission state
  const [compressionProgress, setCompressionProgress] = useState({
    percent: 0,
    message: "",
    isActive: false,
  });
  const [compressionError, setCompressionError] = useState(null);

  const user = useSelector((state) => state.auth.user);
  const { socket } = useSocket(user?.role, user?.uuid);

  // Listen for video compression progress
  useEffect(() => {
    if (!socket) return;

    const handleProgress = (data) => {
      console.log("📊 [InspectionModal] Compression progress:", data);
      setCompressionProgress({
        percent: data.percent || 0,
        message: data.message || "Mengompresi video...",
        isActive: true,
      });

      // If progress is 100%, keep it active for a moment then fade out
      if (data.percent >= 100) {
        setTimeout(() => {
          setCompressionProgress((prev) => ({ ...prev, isActive: false }));
        }, 2000);
      }
    };

    socket.on("video-compression-progress", handleProgress);

    return () => {
      socket.off("video-compression-progress", handleProgress);
    };
  }, [socket]);

  useEffect(() => {
    if (isOpen && currentTrip) {
      // Parse barang data from mobil
      let barangData = [];

      if (currentTrip.mobil?.barang) {
        try {
          if (typeof currentTrip.mobil.barang === "string") {
            barangData = JSON.parse(currentTrip.mobil.barang);
          } else if (Array.isArray(currentTrip.mobil.barang)) {
            barangData = currentTrip.mobil.barang;
          }
        } catch (error) {
          console.error("Error parsing barang data:", error);
          barangData = [];
        }
      }

      // Ensure barangData is always an array
      const safeBarangData = Array.isArray(barangData) ? barangData : [];

      setMobilBarang(safeBarangData);
      if (previousInspectionData?.inspectionNotes) {
        setInspectionNotes(previousInspectionData.inspectionNotes);
      } else {
        setInspectionNotes("");
      }

      // Initialize checked items, quantities, and notes
      const initialChecked = {};
      const initialQuantities = {};
      const initialNotes = {};
      safeBarangData.forEach((item, index) => {
        initialChecked[index] = false;
        initialQuantities[index] = item.jumlah || ""; // Default ke jumlah dari data mobil
        initialNotes[index] = "";
      });
      setCheckedItems(initialChecked);
      setBarangQuantities(initialQuantities);
      setBarangNotes(initialNotes);
    }
  }, [isOpen, currentTrip, previousInspectionData]);

  const handlePhotoUpload = async (e) => {
    const files = Array.from(e.target.files);
    if (files.length === 0) return;

    setIsCompressing(true);
    setCompressionError(null);

    try {
      // Validasi semua file terlebih dahulu
      for (const file of files) {
        const validation = validateImage(file);
        if (!validation.valid) {
          setCompressionError(validation.error);
          setIsCompressing(false);
          e.target.value = ""; // Reset input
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
      console.error("Error compressing photos:", error);
      setCompressionError("Gagal mengompresi foto. Silakan coba lagi.");
      e.target.value = ""; // Reset input
    } finally {
      setIsCompressing(false);
    }
  };

  const handleVideoUpload = (e) => {
    const files = Array.from(e.target.files);
    if (files.length === 0) return;

    setCompressionError(null);

    // Validasi semua video
    const validVideos = [];
    for (const file of files) {
      const validation = validateVideo(file);
      if (!validation.valid) {
        setCompressionError(validation.error);
        e.target.value = ""; // Reset input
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
      [index]: value,
    }));
  };

  const handleNoteChange = (index, value) => {
    setBarangNotes((prev) => ({
      ...prev,
      [index]: value,
    }));
  };

  const handleConfirm = () => {
    // Sembunyikan modal utama
    setHideMainModal(true);

    // Set success message dan tampilkan ConfirmModal
    // Note: Actual submission happens when user clicks "Oke" in success modal
    setSuccessMessage(
      'Pemeriksaan berhasil dikirim! Status perjalanan telah diubah menjadi "Borrowed".\n\nCatatan: Jika ada video besar, proses kompresi dan upload mungkin memakan waktu beberapa menit. Mohon tunggu hingga proses selesai.'
    );
    setShowSuccessModal(true);
  };

  const handleClose = () => {
    // Clean up object URLs
    photos.forEach((photo) => URL.revokeObjectURL(photo.preview));
    videos.forEach((video) => URL.revokeObjectURL(video.preview));

    // Reset state
    setPhotos([]);
    setVideos([]);
    setCheckedItems({});
    setMobilBarang([]);
    setInspectionNotes("");
    setBarangQuantities({});
    setBarangNotes({});
    setHideMainModal(false);

    onClose();
  };

  const handleSuccessModalClose = () => {
    // Just close the success modal, don't reset everything yet
    // The actual cleanup will happen in onConfirm callback
    setShowSuccessModal(false);
  };

  // Always render - use conditional rendering in JSX instead of early return
  // This ensures hooks are always called with the same number every render
  if (!isOpen) {
    return null;
  }

  return (
    <div
      className="fixed inset-0 flex items-center justify-center z-50 p-4"
      style={{ backgroundColor: "rgba(0, 0, 0, 0.1)" }}
    >
      {!hideMainModal && (
        <div className="bg-white rounded-xl max-w-2xl w-full max-h-[90vh] overflow-y-auto shadow-2xl border border-gray-100">
          <div className="p-4">
            {/* Header */}
            <div className="flex justify-between items-center mb-3">
              <h2 className="text-lg font-semibold text-gray-800">
                Pemeriksaan Mobil Sebelum Berangkat
              </h2>
              <button
                onClick={handleClose}
                className="text-gray-400 hover:text-gray-600 transition-colors p-1 rounded-full hover:bg-gray-100 cursor-pointer"
              >
                <FaTimes className="w-4 h-4" />
              </button>
            </div>

            {/* Compression Progress Indicator */}
            {compressionProgress.isActive && (
              <div className="mb-3 p-3 bg-blue-50 border border-blue-200 rounded-lg">
                <div className="flex items-center justify-between mb-2">
                  <span className="text-xs font-medium text-blue-800">
                    {compressionProgress.message}
                  </span>
                  <span className="text-xs font-semibold text-blue-600">
                    {compressionProgress.percent}%
                  </span>
                </div>
                <div className="w-full bg-blue-200 rounded-full h-2">
                  <div
                    className="bg-blue-600 h-2 rounded-full transition-all duration-300"
                    style={{ width: `${compressionProgress.percent}%` }}
                  ></div>
                </div>
              </div>
            )}

            {compressionError && (
              <div className="mb-3 p-3 bg-red-50 border border-red-200 rounded-lg text-xs text-red-700">
                {compressionError}
              </div>
            )}

            {/* Trip Info */}
            {currentTrip && (
              <div className="bg-blue-50 rounded-lg p-3 mb-3">
                {rejectionReason && (
                  <div className="mb-3 p-3 border border-red-200 rounded-lg bg-red-50">
                    <p className="text-xs text-red-700 font-semibold mb-1">
                      Catatan Perbaikan
                    </p>
                    <p className="text-xs text-gray-700">{rejectionReason}</p>
                  </div>
                )}
                <h3 className="text-sm font-semibold text-blue-800 mb-2">
                  Informasi Perjalanan
                </h3>
                <div className="grid grid-cols-2 gap-3 text-xs">
                  <div>
                    <span className="font-medium text-gray-700">Peminjam:</span>
                    <span className="ml-1 text-gray-600">
                      {currentTrip.user?.name || "-"}
                    </span>
                  </div>
                  <div>
                    <span className="font-medium text-gray-700">Mobil:</span>
                    <span className="ml-1 text-gray-600">
                      {currentTrip.mobil?.nama || "-"} -{" "}
                      {currentTrip.mobil?.no_polisi || "-"}
                    </span>
                  </div>
                  <div>
                    <span className="font-medium text-gray-700">Tujuan:</span>
                    <span className="ml-1 text-gray-600">
                      {currentTrip.purpose || currentTrip.destination || "-"}
                    </span>
                  </div>
                  <div>
                    <span className="font-medium text-gray-700">Waktu:</span>
                    <span className="ml-1 text-gray-600">
                      {currentTrip.borrowed_at_plan
                        ? new Date(currentTrip.borrowed_at_plan).toLocaleString(
                            "id-ID"
                          )
                        : "-"}
                    </span>
                  </div>
                </div>
              </div>
            )}

            {/* Checklist Barang */}
            <div className="mb-3">
              <h3 className="text-sm font-semibold text-gray-800 mb-2 flex items-center">
                <FaCheck className="mr-2 text-green-600 w-3 h-3" />
                Checklist Barang di Mobil
              </h3>
              {Array.isArray(mobilBarang) && mobilBarang.length > 0 ? (
                <div className="space-y-3 border border-gray-200 rounded-lg p-3">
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
                          <span className="text-gray-500 text-xs">
                            (Jumlah Data: {item.jumlah})
                          </span>
                        </div>

                        {/* Checklist */}
                        <div className="flex items-center">
                          {checkedItems[index] && (
                            <FaCheck className="text-green-600 w-3 h-3 mr-1" />
                          )}
                          <input
                            type="checkbox"
                            id={`item-${index}`}
                            checked={checkedItems[index] || false}
                            onChange={() => handleItemCheck(index)}
                            className="w-4 h-4 text-blue-600 rounded-full cursor-pointer focus:ring-blue-500 focus:ring-2"
                            title="Ceklis jika sesuai"
                          />
                        </div>
                      </div>

                      {/* Form Edit Jumlah dan Catatan - hanya muncul jika checkbox tidak dicentang */}
                      {!checkedItems[index] && (
                        <div className="mt-2 space-y-2 pl-2 border-l-2 border-orange-200 bg-orange-50 p-2 rounded">
                          {/* Edit Jumlah */}
                          <div>
                            <label className="block text-xs text-gray-600 mb-1">
                              Edit Jumlah:
                            </label>
                            <input
                              type="number"
                              min="0"
                              value={barangQuantities[index] || ""}
                              onChange={(e) =>
                                handleQuantityChange(index, e.target.value)
                              }
                              placeholder="Jumlah aktual"
                              className="w-full px-2 py-1 text-xs border border-gray-300 rounded focus:outline-none focus:ring-2 focus:ring-blue-500"
                            />
                          </div>

                          {/* Catatan */}
                          <div>
                            <label className="block text-xs text-gray-600 mb-1">
                              Catatan:
                            </label>
                            <textarea
                              value={barangNotes[index] || ""}
                              onChange={(e) =>
                                handleNoteChange(index, e.target.value)
                              }
                              placeholder="Tambahkan catatan jika ada ketidaksesuaian..."
                              rows="2"
                              className="w-full px-2 py-1 text-xs border border-gray-300 rounded focus:outline-none focus:ring-2 focus:ring-blue-500 resize-none"
                            />
                          </div>
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              ) : (
                <div className="text-gray-500 italic text-xs">
                  Tidak ada barang yang perlu dicek
                </div>
              )}
            </div>

            {/* Photo Upload */}
            <div className="mb-3">
              <h3 className="text-sm font-semibold text-gray-800 mb-2 flex items-center">
                <FaCamera className="mr-2 text-blue-600 w-3 h-3" />
                Foto Kondisi Mobil
              </h3>
              <div className="border-2 border-dashed border-gray-300 rounded-lg p-3 text-center hover:border-gray-400 transition-colors">
                <input
                  type="file"
                  id="photo-upload"
                  multiple
                  accept="image/*"
                  onChange={handlePhotoUpload}
                  className="hidden"
                  disabled={isCompressing}
                />
                <label
                  htmlFor="photo-upload"
                  className="cursor-pointer flex flex-col items-center disabled:opacity-50 disabled:cursor-not-allowed"
                >
                  <FaUpload className="w-6 h-6 text-gray-400 mb-1" />
                  <span className="text-xs text-gray-600">
                    {isCompressing
                      ? "Mengompresi foto..."
                      : "Upload Foto Kondisi Mobil"}
                  </span>
                  <span className="text-xs text-gray-400">
                    (Minimal 1 foto, Max 2MB setelah kompresi)
                  </span>
                  {photos.length > 0 && (
                    <div className="mt-2 text-xs text-blue-600">
                      {photos.length} foto terupload
                    </div>
                  )}
                </label>
              </div>

              {photos.length > 0 && (
                <div className="mt-2 space-y-1">
                  {photos.map((photo) => (
                    <div
                      key={photo.id}
                      className="flex items-center justify-between bg-gray-50 p-2 rounded text-xs"
                    >
                      <span className="text-gray-700 truncate">
                        {photo.file.name}
                      </span>
                      <button
                        onClick={() => removePhoto(photo.id)}
                        className="text-red-500 hover:text-red-700 cursor-pointer ml-2"
                      >
                        <FaTrash className="w-3 h-3" />
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* Video Upload */}
            <div className="mb-3">
              <h3 className="text-sm font-semibold text-gray-800 mb-2 flex items-center">
                <FaVideo className="mr-2 text-red-600 w-3 h-3" />
                Video Kondisi Mobil
              </h3>
              <div className="border-2 border-dashed border-gray-300 rounded-lg p-3 text-center hover:border-gray-400 transition-colors">
                <input
                  type="file"
                  id="video-upload"
                  multiple
                  accept="video/*"
                  onChange={handleVideoUpload}
                  className="hidden"
                />
                <label
                  htmlFor="video-upload"
                  className="cursor-pointer flex flex-col items-center"
                >
                  <FaUpload className="w-6 h-6 text-gray-400 mb-1" />
                  <span className="text-xs text-gray-600">
                    Upload Video Kondisi Mobil
                  </span>
                  <span className="text-xs text-gray-400">
                    (Minimal 1 video, Max 500MB - akan dikompresi menjadi max
                    40MB)
                  </span>
                  {videos.length > 0 && (
                    <div className="mt-2 text-xs text-blue-600">
                      {videos.length} video terupload
                    </div>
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
                        onClick={() => removeVideo(video.id)}
                        className="text-red-500 hover:text-red-700 cursor-pointer ml-2"
                      >
                        <FaTrash className="w-3 h-3" />
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* Inspection Notes */}
            <div className="mb-3">
              <h3 className="text-sm font-semibold text-gray-800 mb-2">
                Catatan Pemeriksaan
              </h3>
              <textarea
                value={inspectionNotes}
                onChange={(e) => setInspectionNotes(e.target.value)}
                placeholder="Tambahkan catatan khusus tentang kondisi mobil..."
                className="w-full p-2 border rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500 cursor-pointer text-xs"
                rows="2"
              />
            </div>

            {/* Action Buttons */}
            <div className="flex justify-end space-x-2">
              <button
                onClick={handleClose}
                className="px-4 py-2 border border-gray-300 rounded-lg text-gray-700 hover:bg-gray-50 cursor-pointer text-xs font-medium transition-colors"
              >
                Batal
              </button>
              <button
                onClick={handleConfirm}
                disabled={loading || compressionProgress.isActive}
                className={`px-4 py-2 rounded-lg text-white font-semibold cursor-pointer text-xs transition-colors relative ${
                  !loading && !compressionProgress.isActive
                    ? "bg-green-600 hover:bg-green-700"
                    : "bg-gray-400 cursor-not-allowed"
                }`}
              >
                {compressionProgress.isActive ? (
                  <span className="flex items-center gap-2">
                    <svg
                      className="animate-spin h-4 w-4 text-white"
                      xmlns="http://www.w3.org/2000/svg"
                      fill="none"
                      viewBox="0 0 24 24"
                    >
                      <circle
                        className="opacity-25"
                        cx="12"
                        cy="12"
                        r="10"
                        stroke="currentColor"
                        strokeWidth="4"
                      ></circle>
                      <path
                        className="opacity-75"
                        fill="currentColor"
                        d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"
                      ></path>
                    </svg>
                    {compressionProgress.percent}%
                  </span>
                ) : loading ? (
                  "Mengirim..."
                ) : (
                  "Konfirmasi"
                )}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Success Modal */}
      <ConfirmModal
        isOpen={showSuccessModal}
        onClose={handleSuccessModalClose}
        onConfirm={async () => {
          // Prevent double submission
          if (isSubmitting) {
            console.log("Already submitting, ignoring duplicate click");
            return;
          }

          setIsSubmitting(true);

          try {
            // Panggil onConfirm setelah user klik "Oke"
            // Prepare barang data with edited quantities, notes, and checklist status
            // Jika checkbox dicentang (sesuai), gunakan jumlah asli
            // Jika checkbox tidak dicentang (tidak sesuai), gunakan jumlah yang di-edit
            const safeMobilBarang = Array.isArray(mobilBarang)
              ? mobilBarang
              : [];
            const barangDataWithHistory = safeMobilBarang.map((item, index) => {
              const isChecked = checkedItems[index] || false;
              const editedQuantity = barangQuantities[index] || item.jumlah;
              return {
                ...item,
                originalJumlah: item.jumlah, // Jumlah dari data mobil
                editedJumlah: isChecked ? item.jumlah : editedQuantity, // Jika dicentang, gunakan jumlah asli; jika tidak, gunakan jumlah yang di-edit
                note: barangNotes[index] || "", // Catatan
                isChecked: isChecked, // Status checklist
                checkedAt: isChecked ? new Date().toISOString() : null,
              };
            });

            // Update barangQuantities untuk dikirim ke backend
            // Hanya kirim jumlah yang di-edit jika checkbox tidak dicentang
            const quantitiesToSend = {};
            safeMobilBarang.forEach((item, index) => {
              const isChecked = checkedItems[index] || false;
              if (
                !isChecked &&
                barangQuantities[index] !== undefined &&
                barangQuantities[index] !== null &&
                barangQuantities[index] !== ""
              ) {
                // Hanya kirim jika checkbox tidak dicentang dan ada jumlah yang di-edit
                quantitiesToSend[index] = barangQuantities[index];
              }
            });

            const inspectionData = {
              photos: photos.map((p) => p.file),
              videos: videos.map((v) => v.file),
              checkedItems,
              mobilBarang: barangDataWithHistory,
              barangQuantities: quantitiesToSend, // Hanya kirim jumlah yang di-edit untuk barang yang tidak sesuai
              barangNotes,
              inspectionNotes,
              tripId: currentTrip?.uuid,
              inspectedAt: new Date().toISOString(),
            };

            await onConfirm(inspectionData);
            // Close success modal first
            setShowSuccessModal(false);
            // Wait a bit for WebSocket events to propagate
            setTimeout(() => {
              // Close main modal after a short delay
              setHideMainModal(false);
              onClose();
            }, 300);
          } catch (error) {
            console.error("Error in onConfirm:", error);
            setIsSubmitting(false); // Reset on error so user can try again
            // Close success modal on error so user can see the main modal and try again
            setShowSuccessModal(false);
            setHideMainModal(false);
            // The error will be shown via alert in handleInspectionConfirm
            throw error;
          }
        }}
        title="Berhasil"
        message={successMessage}
        type="success"
        action="success"
        confirmText="Oke"
        showIcon={true}
        loading={isSubmitting}
        confirmDisabled={isSubmitting}
      />
    </div>
  );
};

export default InspectionModal;
