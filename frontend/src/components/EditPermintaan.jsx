import React, { useState, useEffect, useCallback } from "react";
import { apiUrl, API_BASE } from "../utils/apiBase";
import { useNavigate, useParams } from "react-router-dom";
import { FaEdit, FaArrowLeft, FaCheck, FaTimes } from "react-icons/fa";
import Layout from "../pages/Layout";
import ResponsiveSelect from "./ResponsiveSelect.jsx";
import MobileDateInput from "./MobileDateInput.jsx";
import TimePicker from "./TimePicker.jsx";
import { formatDateIndonesia, formatDateTimeIndonesiaFull } from "../utils/dateFormat";
import useSocket from "../hooks/useSocket";
import { useSelector } from "react-redux";
import ConfirmModal from "./ConfirmModal";

const EditPermintaan = ({ onClose }) => {
  const { uuid } = useParams();
  const navigate = useNavigate();
  const { role, user } = useSelector((state) => state.auth);
  const [permintaanData, setPermintaanData] = useState(null);
  const [mobils, setMobils] = useState([]);
  const [users, setUsers] = useState([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState(null);
  const [validationError, setValidationError] = useState(null);
  const [successMessage, setSuccessMessage] = useState("");
  const [showRejectModal, setShowRejectModal] = useState(false);
  const [rejectFeedback, setRejectFeedback] = useState("");
  const [showDataReturnedNotification, setShowDataReturnedNotification] =
    useState(false);
  const [showAcceptNotification, setShowAcceptNotification] = useState(false);

  // State untuk ConfirmModal Accept
  const [showAcceptModal, setShowAcceptModal] = useState(false);

  // WebSocket setup
  const userRole = role || "Human Resource Development";
  const userId = user?.uuid;
  const { socket } = useSocket(userRole, userId);

  const [formData, setFormData] = useState({
    car_id: "",
    driver_id: "",
    borrowed_at_plan: "",
    borrowed_time: "",
    returned_at_plan: "",
    returned_time: "",
    destination: "",
    purpose: "",
    passengers: [],
  });

  const toLocalDateString = useCallback((isoString) => {
    if (!isoString) return "";
    try {
      return new Intl.DateTimeFormat("en-CA", {
        timeZone: "Asia/Jakarta",
      }).format(new Date(isoString));
    } catch {
      const date = new Date(isoString);
      if (Number.isNaN(date.getTime())) return "";
      const tzOffsetMs = date.getTimezoneOffset() * 60000;
      const local = new Date(date.getTime() - tzOffsetMs);
      return local.toISOString().slice(0, 10);
    }
  }, []);

  const toLocalTimeString = useCallback((isoString) => {
    if (!isoString) return "";
    try {
      return new Intl.DateTimeFormat("en-GB", {
        timeZone: "Asia/Jakarta",
        hour: "2-digit",
        minute: "2-digit",
        hour12: false,
      }).format(new Date(isoString));
    } catch {
      const date = new Date(isoString);
      if (Number.isNaN(date.getTime())) return "";
      const tzOffsetMs = date.getTimezoneOffset() * 60000;
      const local = new Date(date.getTime() - tzOffsetMs);
      return local.toISOString().slice(11, 16);
    }
  }, []);

  const fetchPermintaanData = useCallback(async () => {
    try {
      setLoading(true);
      const response = await fetch(apiUrl(`/permintaan/${uuid}`), {
        credentials: "include",
      });
      if (!response.ok) {
        if (response.status === 404) {
          throw new Error("Permintaan tidak ditemukan");
        } else {
          throw new Error("Gagal mengambil data permintaan");
        }
      }
      const data = await response.json();
      if (data.passengers && typeof data.passengers === "string") {
        data.passengers = JSON.parse(data.passengers);
      }
      setPermintaanData(data);

      // Set form data
      setFormData({
        car_id: data.car_id || "",
        driver_id: data.driver_id || "",
        borrowed_at_plan: toLocalDateString(data.borrowed_at_plan),
        borrowed_time: toLocalTimeString(data.borrowed_at_plan),
        returned_at_plan: toLocalDateString(data.returned_at_plan),
        returned_time: toLocalTimeString(data.returned_at_plan),
        destination: data.destination || "",
        purpose: data.purpose || "",
        passengers: data.passengers || [],
      });
    } catch (err) {
      setError(err.message);
      console.error("Error fetching permintaan data:", err);
    } finally {
      setLoading(false);
    }
  }, [uuid, toLocalDateString, toLocalTimeString]);

  const fetchMobils = async () => {
    try {
      const response = await fetch(apiUrl("/mobils/available"), {
        credentials: "include",
      });
      if (response.ok) {
        const data = await response.json();
        setMobils(data);
      }
    } catch (err) {
      console.error("Error fetching mobils:", err);
    }
  };

  const fetchUsers = async () => {
    try {
      const response = await fetch(
        apiUrl("/users/drivers/for-request"),
        {
          credentials: "include",
        }
      );
      if (response.ok) {
        const data = await response.json();
        console.log("EditPermintaan - fetched drivers:", data);
        // Filter out drivers with status "Inactive"
        const activeDrivers = data.filter(
          (driver) => driver.status?.toLowerCase() !== "inactive"
        );
        setUsers(activeDrivers);
      } else {
        console.error("Error response:", response.status, response.statusText);
      }
    } catch (err) {
      console.error("Error fetching users:", err);
    }
  };

  useEffect(() => {
    fetchPermintaanData();
    fetchMobils();
    fetchUsers();
  }, [fetchPermintaanData]);

  // Clear success message when status changes to non-pending
  useEffect(() => {
    if (
      permintaanData &&
      permintaanData.status?.toLowerCase() !== "pending" &&
      successMessage
    ) {
      setSuccessMessage("");
    }
  }, [permintaanData, successMessage]);

  // Show "Data dikembalikan" notification when status changes to rejected
  useEffect(() => {
    if (permintaanData && permintaanData.status?.toLowerCase() === "rejected") {
      setShowDataReturnedNotification(true);
      // Hide notification after 5 seconds
      setTimeout(() => setShowDataReturnedNotification(false), 5000);
    }
  }, [permintaanData]);

  // WebSocket listeners for real-time updates
  useEffect(() => {
    if (!socket) return;

    const handleRequestUpdated = (data) => {
      console.log("Request updated received:", data);
      // Refresh data when request is updated
      if (data.pengajuan_id === uuid) {
        fetchPermintaanData();
      }
    };

    const handleNewRequest = (data) => {
      console.log("New request received:", data);
      // Refresh data when new request is created
      fetchPermintaanData();
    };

    const handlePendingRequestUpdate = (data) => {
      console.log("Pending request update received:", data);
      // Refresh data when pending count changes
      fetchPermintaanData();
    };

    const handleOTPUpdated = (data) => {
      console.log("OTP updated received:", data);
      // Refresh data when OTP is updated
      if (data.pengajuan_id === uuid) {
        fetchPermintaanData();
      }
    };

    socket.on("request-updated", handleRequestUpdated);
    socket.on("new-request", handleNewRequest);
    socket.on("pendingRequestUpdate", handlePendingRequestUpdate);
    socket.on("otp-updated", handleOTPUpdated);

    return () => {
      socket.off("request-updated", handleRequestUpdated);
      socket.off("new-request", handleNewRequest);
      socket.off("pendingRequestUpdate", handlePendingRequestUpdate);
      socket.off("otp-updated", handleOTPUpdated);
    };
  }, [socket, uuid, fetchPermintaanData]);

  const handleInputChange = (e) => {
    const { name, value } = e.target;
    setFormData((prev) => ({
      ...prev,
      [name]: value,
    }));

    // Clear validation error when user starts typing
    if (validationError) {
      setValidationError(null);
    }

    if (name === "car_id") {
      // Tidak mengubah daftar penumpang saat mobil berubah
    }
  };

  const removePassenger = (index) => {
    setFormData((prev) => ({
      ...prev,
      passengers: prev.passengers.filter((_, i) => i !== index),
    }));
  };

  // Fungsi untuk mendapatkan data mobil yang dipilih
  const getSelectedMobil = () => {
    if (formData.car_id) {
      const foundMobil = mobils.find((mobil) => mobil.uuid === formData.car_id);
      // Return found mobil, or if not found, return original mobil
      if (foundMobil) {
        return foundMobil;
      } else {
        return permintaanData?.mobil;
      }
    }
    return permintaanData?.mobil;
  };

  const selectedMobil = getSelectedMobil();

  const handleAcceptClick = () => {
    // Validasi mobil dan driver harus dipilih
    if (!formData.car_id) {
      setValidationError("Mobil harus dipilih terlebih dahulu");
      return;
    }
    if (!formData.driver_id) {
      setValidationError("Pengemudi harus dipilih terlebih dahulu");
      return;
    }
    setShowAcceptModal(true);
  };

  const handleAcceptConfirm = async () => {
    try {
      // Clear previous validation errors
      setValidationError(null);

      setSaving(true);
      setShowAcceptModal(false);

      const response = await fetch(
        apiUrl(`/permintaan/${uuid}/approve`),
        {
          method: "PATCH",
          credentials: "include",
          headers: {
            "Content-Type": "application/json",
          },
          body: JSON.stringify({
            mobilId: formData.car_id,
            driverId: formData.driver_id,
          }),
        }
      );

      if (!response.ok) {
        const errorData = await response.json();
        throw new Error(errorData.msg || "Gagal menyetujui permintaan");
      }

      // Show accept notification
      setShowAcceptNotification(true);

      // Refresh data setelah approve
      await fetchPermintaanData();

      // Keep accept notification visible for 8 seconds after data refresh
      setTimeout(() => setShowAcceptNotification(false), 8000);
    } catch (err) {
      setError(err.message);
    } finally {
      setSaving(false);
    }
  };

  const handleReject = () => {
    setShowRejectModal(true);
  };

  const handleRejectConfirm = async () => {
    // Clear previous validation errors
    setValidationError(null);

    if (!rejectFeedback.trim()) {
      setValidationError("Feedback penolakan harus diisi");
      return;
    }

    try {
      setSaving(true);
      const response = await fetch(
        apiUrl(`/permintaan/${uuid}/reject`),
        {
          method: "PATCH",
          credentials: "include",
          headers: {
            "Content-Type": "application/json",
          },
          body: JSON.stringify({ feedback: rejectFeedback }),
        }
      );

      if (!response.ok) {
        throw new Error("Gagal menolak permintaan");
      }

      setSuccessMessage("Permintaan berhasil ditolak dengan feedback");
      setShowRejectModal(false);
      setRejectFeedback("");

      // Refresh data setelah reject
      await fetchPermintaanData();

      // Keep success message visible for 8 seconds after data refresh
      setTimeout(() => setSuccessMessage(""), 8000);
    } catch (err) {
      setError(err.message);
    } finally {
      setSaving(false);
    }
  };

  const handleRejectCancel = () => {
    setShowRejectModal(false);
    setRejectFeedback("");
    setValidationError(null);
  };

  const handleBack = () => {
    if (onClose) {
      onClose();
    } else {
      navigate("/permintaan");
    }
  };

  if (loading) {
    return (
      <Layout>
        <div className="bg-white rounded-[8px] min-h-screen p-6">
          <div className="text-center py-8">
            <div className="inline-block animate-spin rounded-full h-8 w-8 border-b-2 border-[#2671D9]"></div>
            <p className="mt-2 text-gray-600">Memuat data permintaan...</p>
          </div>
        </div>
      </Layout>
    );
  }

  if (error && !permintaanData) {
    return (
      <Layout>
        <div className="bg-white rounded-[8px] min-h-screen p-6">
          <div className="bg-red-100 border border-red-400 text-red-700 px-4 py-3 rounded mb-4">
            Error: {error}
          </div>
        </div>
      </Layout>
    );
  }

  if (!permintaanData) {
    return (
      <Layout>
        <div className="bg-white rounded-[8px] min-h-screen p-6">
          <div className="text-center py-8 text-gray-500">
            Data permintaan tidak ditemukan
          </div>
        </div>
      </Layout>
    );
  }

  return (
    <Layout>
      <div className="bg-white rounded-[8px] min-h-screen">
        {/* Header with Action Buttons */}
        <div className="flex justify-between items-center p-4 border-b border-[#E5E7E9] border-w-[10px]">
          <div className="">
            <div className="flex">
              <div className="w-[6px] h-[28px] bg-[#1F5AAD]"></div>
              <h1 className="font-bold text-xl text-[#333333] ml-2">
                Edit Permintaan
              </h1>
            </div>
            <h1 className="text-[#9C9C9C] mt-1">Edit Permintaan Mobil</h1>
          </div>
          <div className="flex space-x-3">
            <button
              onClick={handleBack}
              className="flex items-center bg-[#2671D9] hover:bg-[#1F5AAD] text-white font-bold py-2 px-2 text-xs rounded focus:outline-none focus:shadow-outline cursor-pointer"
            >
              <FaArrowLeft className="mr-2" />
              Kembali
            </button>
          </div>
        </div>

        {/* Success Message */}
        {successMessage && (
          <div className="bg-green-100 border border-green-400 text-green-700 px-4 py-3 rounded mb-4 mx-6">
            {successMessage}
          </div>
        )}

        {/* Error Message */}
        {error && (
          <div className="bg-red-100 border border-red-400 text-red-700 px-4 py-3 rounded mb-4 mx-6">
            {error}
          </div>
        )}

        {/* Validation Error Message */}
        {validationError && (
          <div className="bg-red-100 border border-red-400 text-red-700 px-4 py-3 rounded mb-4 mx-6">
            {validationError}
          </div>
        )}

        {/* Data Returned Notification */}
        {showDataReturnedNotification && (
          <div className="bg-red-100 border border-red-400 text-red-700 px-4 py-3 rounded mb-4 mx-6">
            <div className="flex items-center">
              <div className="w-4 h-4 bg-red-500 rounded-full animate-pulse mr-2"></div>
              <span className="font-medium">Data dikembalikan ke User</span>
            </div>
          </div>
        )}

        {/* Accept Notification */}
        {showAcceptNotification && (
          <div className="bg-green-100 border border-green-400 text-green-700 px-4 py-3 rounded mb-4 mx-6">
            <div className="flex items-center">
              <div className="w-4 h-4 bg-green-500 rounded-full animate-pulse mr-2"></div>
              <span className="font-medium">
                Peminjaman Disetujui & OTP Terkirim
              </span>
            </div>
          </div>
        )}

        {/* Main Content Layout */}
        <div className="p-6">
          {/* Top Row: 3 Columns */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4 sm:gap-6 mb-6 sm:mb-8">
            {/* Left: Mobil Photo */}
            <div className="flex flex-col">
              <div className="border border-gray-200 rounded-md p-4">
                <div className="relative w-full mx-auto mb-3">
                  {selectedMobil?.url ? (
                    <img
                      src={selectedMobil.url}
                      alt={selectedMobil.tipe}
                      className="w-full h-auto object-contain rounded"
                    />
                  ) : (
                    <div className="w-[250px] h-[250px] bg-[#5D4E6D] rounded flex items-center justify-center text-white font-bold text-6xl">
                      {selectedMobil?.tipe
                        ? selectedMobil.tipe.charAt(0).toUpperCase()
                        : "M"}
                    </div>
                  )}
                </div>
              </div>
            </div>

            {/* Center: Detail Mobil */}
            <div className="flex-1">
              <h3 className="text-lg font-semibold text-[#1F5AAD] mb-4">
                Detail Mobil
              </h3>
              <div className="space-y-4">
                <div className="flex border-b border-gray-300 pb-2">
                  <label className="block text-[#6B7FBD] text-sm font-semibold w-45">
                    Nama Mobil
                  </label>
                  <p className="text-gray-800 font-medium">
                    {selectedMobil?.nama || "-"}
                  </p>
                </div>
                <div className="flex border-b border-gray-300 pb-2">
                  <label className="block text-[#6B7FBD] text-sm font-semibold w-45">
                    Merek
                  </label>
                  <p className="text-gray-800 font-medium">
                    {selectedMobil?.merk || "-"}
                  </p>
                </div>
                <div className="flex border-b border-gray-300 pb-2">
                  <label className="block text-[#6B7FBD] text-sm font-semibold w-45">
                    Tipe
                  </label>
                  <p className="text-gray-800 font-medium">
                    {selectedMobil?.tipe || "-"}
                  </p>
                </div>
                <div className="flex border-b border-gray-300 pb-2">
                  <label className="block text-[#6B7FBD] text-sm font-semibold w-45">
                    Nomor Polisi
                  </label>
                  <p className="text-gray-800 font-medium">
                    {selectedMobil?.no_polisi || "-"}
                  </p>
                </div>
                <div className="flex border-b border-gray-300 pb-2">
                  <label className="block text-[#6B7FBD] text-sm font-semibold w-45">
                    Tahun
                  </label>
                  <p className="text-gray-800 font-medium">
                    {selectedMobil?.tahun || "-"}
                  </p>
                </div>
                <div className="flex border-b border-gray-300 pb-2">
                  <label className="block text-[#6B7FBD] text-sm font-semibold w-45">
                    Warna
                  </label>
                  <p className="text-gray-800 font-medium">
                    {formData.car_id
                      ? selectedMobil?.warna || "-"
                      : permintaanData?.mobil?.warna || "-"}
                  </p>
                </div>
                <div className="flex border-b border-gray-300 pb-2">
                  <label className="block text-[#6B7FBD] text-sm font-semibold w-45">
                    Kapasitas Kursi
                  </label>
                  <p className="text-gray-800 font-medium">
                    {selectedMobil?.kapasitas_kursi || "-"} kursi
                  </p>
                </div>
                <div className="flex border-b border-gray-300 pb-2">
                  <label className="block text-[#6B7FBD] text-sm font-semibold w-45">
                    Status
                  </label>
                  <span
                    className={`px-2 py-1 rounded-full text-xs font-semibold ${
                      selectedMobil?.status === "Available"
                        ? "bg-[#E2FCF3] border border-[#8ADFC3] text-[#0EA976]"
                        : selectedMobil?.status === "In Use"
                        ? "bg-orange-100 text-orange-800"
                        : selectedMobil?.status === "Maintenance"
                        ? "bg-red-100 text-red-800"
                        : "bg-gray-100 text-gray-800"
                    }`}
                  >
                    {selectedMobil?.status || "-"}
                  </span>
                </div>
                <div className="flex border-b border-gray-300 pb-2">
                  <label className="block text-[#6B7FBD] text-sm font-semibold w-45">
                    Masa Berlaku Asuransi
                  </label>
                  <p className="text-gray-800 font-medium">
                    {(() => {
                      const dateValue = formData.car_id
                        ? selectedMobil?.masa_berlaku_asuransi
                        : permintaanData?.mobil?.masa_berlaku_asuransi;
                      if (dateValue) {
                        return formatDateIndonesia(dateValue);
                      }
                      return "-";
                    })()}
                  </p>
                </div>
                <div className="flex border-b border-gray-300 pb-2">
                  <label className="block text-[#6B7FBD] text-sm font-semibold w-45">
                    Masa Berlaku STNK
                  </label>
                  <p className="text-gray-800 font-medium">
                    {(() => {
                      const dateValue = formData.car_id
                        ? selectedMobil?.masa_berlaku_stnk
                        : permintaanData?.mobil?.masa_berlaku_stnk;
                      if (dateValue) {
                        return formatDateIndonesia(dateValue);
                      }
                      return "-";
                    })()}
                  </p>
                </div>
                <div className="flex border-b border-gray-300 pb-2">
                  <label className="block text-[#6B7FBD] text-sm font-semibold w-45">
                    Deskripsi
                  </label>
                  <p className="text-gray-800 font-medium">
                    {formData.car_id
                      ? selectedMobil?.deskripsi || "-"
                      : permintaanData?.mobil?.deskripsi || "-"}
                  </p>
                </div>
              </div>
            </div>

            {/* Right: Detail Peminjaman - Editable Form */}
            <div className="flex-1">
              <h3 className="text-lg font-semibold text-[#1F5AAD] mb-4">
                Detail Peminjaman
              </h3>
              <div className="space-y-4">
                <div className="flex flex-col sm:flex-row border-b border-gray-300 pb-2 gap-2 sm:gap-0">
                  <label className="block text-[#6B7FBD] text-sm font-semibold w-full sm:w-28 flex-shrink-0">
                    Pilih Mobil
                  </label>
                  <div className="w-full">
                    <ResponsiveSelect
                      value={formData.car_id}
                      onChange={(val) =>
                        handleInputChange({
                          target: { name: "car_id", value: val },
                        })
                      }
                      placeholder="Pilih Mobil"
                      disabled={
                        permintaanData.status?.toLowerCase() !== "pending" ||
                        (role !== "Superadmin" && role !== "Administrator" && role !== "Human Resource Development")
                      }
                      options={mobils.map((mobil) => ({
                        value: mobil.uuid,
                        label: `${mobil.tipe} - ${mobil.no_polisi} - ${mobil.kapasitas_kursi} Seat`,
                      }))}
                    />
                  </div>
                </div>
                <div className="flex flex-col sm:flex-row border-b border-gray-300 pb-2 gap-2 sm:gap-0">
                  <label className="block text-[#6B7FBD] text-sm font-semibold w-full sm:w-28 flex-shrink-0">
                    Pilih Pengemudi
                  </label>
                  <div className="w-full">
                    <ResponsiveSelect
                      value={formData.driver_id}
                      onChange={(val) =>
                        handleInputChange({
                          target: { name: "driver_id", value: val },
                        })
                      }
                      placeholder="Pilih Pengemudi"
                      disabled={
                        permintaanData.status?.toLowerCase() !== "pending" ||
                        (role !== "Superadmin" && role !== "Administrator" && role !== "Human Resource Development")
                      }
                      options={users.map((user) => ({
                        value: user.uuid,
                        label: `${user.name} - ${user.nip}`,
                      }))}
                    />
                  </div>
                </div>
                <div className="flex flex-col sm:flex-row border-b border-gray-300 pb-2 gap-2 sm:gap-0">
                  <label className="block text-[#6B7FBD] text-sm font-semibold w-full sm:w-28 flex-shrink-0">
                    Tujuan
                  </label>
                  <p className="text-gray-800 font-medium">
                    {formData.destination || permintaanData?.destination || "-"}
                  </p>
                </div>
                <div className="flex flex-col sm:flex-row border-b border-gray-300 pb-2 gap-2 sm:gap-0">
                  <label className="block text-[#6B7FBD] text-sm font-semibold w-full sm:w-28 flex-shrink-0">
                    Keperluan
                  </label>
                  <p className="text-gray-800 font-medium">
                    {formData.purpose || permintaanData?.purpose || "-"}
                  </p>
                </div>
                <div className="flex flex-col sm:flex-row border-b border-gray-300 pb-2 gap-2 sm:gap-0">
                  <label className="block text-[#6B7FBD] text-sm font-semibold w-full sm:w-28 flex-shrink-0">
                    Waktu Pinjam
                  </label>
                  <p className="text-gray-800 font-medium">
                    {permintaanData.borrowed_at_plan
                      ? formatDateTimeIndonesiaFull(permintaanData.borrowed_at_plan)
                      : "-"}
                  </p>
                  </div>
                <div className="flex flex-col sm:flex-row border-b border-gray-300 pb-2 gap-2 sm:gap-0">
                  <label className="block text-[#6B7FBD] text-sm font-semibold w-full sm:w-28 flex-shrink-0">
                    Waktu Kembali
                  </label>
                  <p className="text-gray-800 font-medium">
                    {permintaanData.returned_at_plan
                      ? formatDateTimeIndonesiaFull(permintaanData.returned_at_plan)
                      : "-"}
                  </p>
                </div>
                <div className="flex border-b border-gray-300 pb-2">
                  <label className="block text-[#6B7FBD] text-sm font-semibold w-28">
                    Status
                  </label>
                  <span
                    className={`px-2 py-1 rounded-full text-xs font-semibold ${
                      permintaanData.status?.toLowerCase() === "pending"
                        ? "bg-[#FFF3E6] border border-[#FFD6AD] text-[#FF8000]"
                        : permintaanData.status?.toLowerCase() === "borrowed"
                        ? "bg-[#FFE5E6] border border-[#FD8A8A] text-[#FF5656]"
                        : permintaanData.status?.toLowerCase() === "returned"
                        ? "bg-[#E2FCF3] border border-[#8ADFC3] text-[#0EA976]"
                        : permintaanData.status?.toLowerCase() === "approved"
                        ? "bg-[#E3F2FD] border border-[#90CAF9] text-[#1976D2]"
                        : permintaanData.status?.toLowerCase() ===
                          "return_pending"
                        ? "bg-[#FFF7D6] border border-[#FFDB00] text-[#FF9500]"
                        : permintaanData.status?.toLowerCase() === "rejected"
                        ? "bg-[#FFE5E6] border border-[#FD8A8A] text-[#FF5656]"
                        : "bg-gray-100 text-gray-800"
                    }`}
                  >
                    {permintaanData.status?.toLowerCase() === "pending"
                      ? "Pending"
                      : permintaanData.status?.toLowerCase() === "borrowed"
                      ? "Borrowed"
                      : permintaanData.status?.toLowerCase() === "returned"
                      ? "Returned"
                      : permintaanData.status?.toLowerCase() === "approved"
                      ? "Approved"
                      : permintaanData.status?.toLowerCase() ===
                        "return_pending"
                      ? "Returned Pending"
                      : permintaanData.status?.toLowerCase() === "rejected"
                      ? "Rejected"
                      : permintaanData.status || "-"}
                  </span>
                </div>
                <div className="flex border-b border-gray-300 pb-2">
                  <label className="block text-[#6B7FBD] text-sm font-semibold w-28">
                    Kode OTP
                  </label>
                  {role !== "Driver" && (
                    <div className="flex-1">
                      {permintaanData.otp_code ? (
                        <span className="text-gray-800 font-medium font-mono bg-blue-100 px-2 py-1 rounded">
                          {permintaanData.otp_code}
                        </span>
                      ) : (
                        <span className="text-gray-800 font-medium">-</span>
                      )}
                    </div>
                  )}
                </div>
                <div className="flex border-b border-gray-300 pb-2">
                  <label className="block text-[#6B7FBD] text-sm font-semibold w-28">
                    OTP Expired
                  </label>
                  {role !== "Driver" && (
                    <div className="flex-1">
                      {permintaanData.otp_expired_at ? (
                        <span className="text-gray-800 font-medium">
                          {new Date(permintaanData.otp_expired_at).toLocaleString(
                            "id-ID",
                            {
                              weekday: "long",
                              year: "numeric",
                              month: "long",
                              day: "numeric",
                              hour: "2-digit",
                              minute: "2-digit",
                              second: "2-digit",
                              timeZone: "Asia/Jakarta",
                            }
                          )}{" "}
                          WIB
                        </span>
                      ) : (
                        <span className="text-gray-800 font-medium">-</span>
                      )}
                    </div>
                  )}
                </div>
                {permintaanData.status?.toLowerCase() === "pending" && (
                  <div className="flex space-x-2 mt-3 pt-3 border-gray-200">
                    <button
                      onClick={handleAcceptClick}
                      disabled={saving}
                      className="flex items-center justify-center bg-green-500 hover:bg-green-700 disabled:bg-green-400 text-white font-bold py-2 px-3 text-xs rounded focus:outline-none focus:shadow-outline cursor-pointer disabled:cursor-not-allowed"
                    >
                      <FaCheck className="mr-1 text-xs" />
                      {saving ? "Loading..." : "Accept"}
                    </button>
                    <button
                      onClick={handleReject}
                      disabled={saving}
                      className="flex items-center justify-center bg-red-500 hover:bg-red-700 disabled:bg-red-400 text-white font-bold py-2 px-3 text-xs rounded focus:outline-none focus:shadow-outline cursor-pointer disabled:cursor-not-allowed"
                    >
                      <FaTimes className="mr-1 text-xs" />
                      {saving ? "Loading..." : "Reject"}
                    </button>
                  </div>
                )}
              </div>
            </div>
          </div>
          {/* Bottom: Data Penumpang */}

          {/* Bottom: Data Penumpang */}
          <div className="mt-8">
            <h3 className="text-lg font-semibold text-[#1F5AAD] mb-4">
              Data Penumpang
            </h3>

            {/* Daftar Penumpang */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {formData.passengers &&
              Array.isArray(formData.passengers) &&
              formData.passengers.length > 0 ? (
                formData.passengers.map((passenger, index) => (
                  <div
                    key={index}
                    className="bg-gray-50 border border-gray-200 rounded-md p-3"
                  >
                    {/* Header dengan nomor penumpang dan badge */}
                    <div className="flex items-center justify-between mb-3">
                      <div className="flex items-center space-x-2">
                        <div className="w-6 h-6 bg-blue-500 text-white rounded-full flex items-center justify-center text-xs font-bold">
                          {index + 1}
                        </div>
                        <span className="text-sm font-medium text-gray-700">
                          Penumpang {index + 1}
                        </span>
                      </div>
                      <div className="flex items-center space-x-2">
                        <span
                          className={`px-2 py-1 rounded-full text-xs font-medium ${
                            passenger.type === "employee" ||
                            passenger.type === "user"
                              ? "bg-blue-100 text-blue-800"
                              : "bg-green-100 text-green-800"
                          }`}
                        >
                          {passenger.type === "employee" ||
                          passenger.type === "user"
                            ? "Employee"
                            : "Guest"}
                        </span>
                        <button
                          onClick={() => removePassenger(index)}
                          disabled={
                            permintaanData.status?.toLowerCase() === "borrowed"
                          }
                          className={`text-xs p-1 rounded-full transition-colors ${
                            permintaanData.status?.toLowerCase() === "borrowed"
                              ? "text-gray-400 cursor-not-allowed"
                              : "text-red-600 hover:text-red-800 hover:bg-red-50 cursor-pointer"
                          }`}
                        >
                          <FaTimes />
                        </button>
                      </div>
                    </div>

                    {/* Form fields dalam 2 baris */}
                    <div className="space-y-3">
                      {/* Baris 1: Tipe dan Nama */}
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                        <div>
                          <label className="block text-xs font-medium text-gray-600 mb-1">
                            Type
                          </label>
                          <select
                            value={
                              passenger.type === "user"
                                ? "employee"
                                : passenger.type
                            }
                            onChange={(e) => {
                              const updatedPassengers = [
                                ...formData.passengers,
                              ];
                              updatedPassengers[index] = {
                                ...updatedPassengers[index],
                                type: e.target.value,
                                ...(e.target.value === "guest" && {
                                  nip: undefined,
                                }),
                              };
                              setFormData((prev) => ({
                                ...prev,
                                passengers: updatedPassengers,
                              }));
                            }}
                            disabled={
                              permintaanData.status?.toLowerCase() ===
                              "borrowed"
                            }
                            className={`w-full px-2 py-1 border border-gray-300 rounded text-xs focus:outline-none focus:ring-1 focus:ring-blue-500 focus:border-blue-500 ${
                              permintaanData.status?.toLowerCase() ===
                              "borrowed"
                                ? "bg-gray-100 cursor-not-allowed"
                                : "bg-white cursor-pointer"
                            }`}
                          >
                            <option value="employee">Employee</option>
                            <option value="guest">Guest</option>
                          </select>
                        </div>

                        <div>
                          <label className="block text-xs font-medium text-gray-600 mb-1">
                            Name
                          </label>
                          <input
                            type="text"
                            value={passenger.name}
                            onChange={(e) => {
                              const updatedPassengers = [
                                ...formData.passengers,
                              ];
                              updatedPassengers[index] = {
                                ...updatedPassengers[index],
                                name: e.target.value,
                              };
                              setFormData((prev) => ({
                                ...prev,
                                passengers: updatedPassengers,
                              }));
                            }}
                            disabled={
                              permintaanData.status?.toLowerCase() ===
                              "borrowed"
                            }
                            className={`w-full px-2 py-1 border border-gray-300 rounded text-xs focus:outline-none focus:ring-1 focus:ring-blue-500 focus:border-blue-500 ${
                              permintaanData.status?.toLowerCase() ===
                              "borrowed"
                                ? "bg-gray-100 cursor-not-allowed"
                                : "cursor-pointer"
                            }`}
                            placeholder="Enter name"
                          />
                        </div>
                      </div>

                      {/* Baris 2: NIP (hanya untuk employee) */}
                      {(passenger.type === "employee" ||
                        passenger.type === "user") && (
                        <div>
                          <label className="block text-xs font-medium text-gray-600 mb-1">
                            NIP
                          </label>
                          <input
                            type="text"
                            value={passenger.nip || ""}
                            onChange={(e) => {
                              const updatedPassengers = [
                                ...formData.passengers,
                              ];
                              updatedPassengers[index] = {
                                ...updatedPassengers[index],
                                nip: e.target.value,
                              };
                              setFormData((prev) => ({
                                ...prev,
                                passengers: updatedPassengers,
                              }));
                            }}
                            disabled={
                              permintaanData.status?.toLowerCase() ===
                              "borrowed"
                            }
                            className={`w-full px-2 py-1 border border-gray-300 rounded text-xs focus:outline-none focus:ring-1 focus:ring-blue-500 focus:border-blue-500 ${
                              permintaanData.status?.toLowerCase() ===
                              "borrowed"
                                ? "bg-gray-100 cursor-not-allowed"
                                : "cursor-pointer"
                            }`}
                            placeholder="Enter NIP"
                          />
                        </div>
                      )}

                      {/* Baris 2 untuk guest: placeholder kosong */}
                      {passenger.type === "guest" && (
                        <div className="h-6 flex items-center justify-center">
                          <span className="text-xs text-gray-400 italic">
                            No NIP required
                          </span>
                        </div>
                      )}
                    </div>
                  </div>
                ))
              ) : (
                <div className="col-span-2 text-center py-8 text-gray-500">
                  <div className="w-12 h-12 mx-auto mb-3 bg-gray-100 rounded-full flex items-center justify-center">
                    <span className="text-lg">👥</span>
                  </div>
                  <p className="text-sm font-medium">No passenger data</p>
                  <p className="text-xs">
                    Passenger data will appear after selecting a car
                  </p>
                </div>
              )}
            </div>
          </div>
        </div>
      </div>

      {/* ConfirmModal untuk Accept */}
      <ConfirmModal
        isOpen={showAcceptModal}
        onClose={() => setShowAcceptModal(false)}
        onConfirm={handleAcceptConfirm}
        title="Konfirmasi Persetujuan"
        message={`Apakah Anda yakin ingin menyetujui permintaan peminjaman mobil ${permintaanData?.mobil?.merk} - ${permintaanData?.mobil?.no_polisi}?`}
        type="success"
        action="confirm"
        confirmText="Setujui"
        cancelText="Batal"
        loading={saving}
        showIcon={true}
      />

      {/* ConfirmModal untuk Reject */}
      <ConfirmModal
        isOpen={showRejectModal}
        onClose={handleRejectCancel}
        onConfirm={handleRejectConfirm}
        title="Tolak Permintaan"
        type="danger"
        confirmText="Tolak"
        cancelText="Batal"
        loading={saving}
        confirmDisabled={!rejectFeedback.trim()}
        showIcon={true}
        message={
          <div className="space-y-4">
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-2">
                Alasan Penolakan <span className="text-red-500">*</span>
              </label>
              <textarea
                value={rejectFeedback}
                onChange={(e) => {
                  if (e.target.value.length <= 500) {
                    setRejectFeedback(e.target.value);
                    setValidationError(null);
                  }
                }}
                placeholder="Contoh: Mobil tidak tersedia pada tanggal yang diminta..."
                className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-red-500 focus:border-transparent resize-none transition-all duration-200 placeholder-gray-400 cursor-pointer"
                rows={3}
                maxLength={500}
                required
              />
              <div className="mt-1 flex items-center justify-between text-xs text-gray-500">
                <span>{rejectFeedback.length}/500 karakter</span>
                {!rejectFeedback.trim() && (
                  <span className="text-red-500 font-medium">Wajib diisi</span>
                )}
              </div>
              {validationError && (
                <p className="mt-2 text-xs text-red-600">{validationError}</p>
              )}
            </div>

            <div className="bg-amber-50 border border-amber-200 rounded-lg p-3">
              <div className="flex items-start space-x-2">
                <div className="w-5 h-5 bg-amber-100 rounded-full flex items-center justify-center flex-shrink-0 mt-0.5">
                  <span className="text-amber-600 text-xs font-bold">!</span>
                </div>
                <div>
                  <p className="text-xs font-semibold text-amber-800">
                    Informasi Penting
                  </p>
                  <p className="text-xs text-amber-700 mt-1 leading-relaxed">
                    Alasan penolakan akan dikirim ke pemohon melalui notifikasi
                    dan akan tersimpan pada riwayat.
                  </p>
                </div>
              </div>
            </div>
          </div>
        }
      />
    </Layout>
  );
};

export default EditPermintaan;
