import React, { useState, useEffect } from "react";
import ResponsiveSelect from "./ResponsiveSelect.jsx";
import MobileDateInput from "./MobileDateInput.jsx";
import TimePicker from "./TimePicker.jsx";
import { useNavigate, useParams } from "react-router-dom";
import { FaArrowLeft, FaSave, FaTrash } from "react-icons/fa";
import axios from "axios";
import Layout from "../pages/Layout";
import ConfirmModal from "./ConfirmModal";
import useSocket from "../hooks/useSocket";
import { useSelector } from "react-redux";
import { hasPermission } from "../utils/permissions";
import { apiUrl } from "../utils/apiBase.js";

const extractDate = (dt) =>
  dt && dt.includes("T") ? dt.split("T")[0] : dt || "";
const extractTime = (dt) => {
  if (!dt) return "";
  if (dt.includes("T")) {
    const timePart = dt.split("T")[1];
    return timePart ? timePart.slice(0, 5) : "";
  }
  return "";
};
const combineDateTime = (dateStr, timeStr) =>
  dateStr && timeStr ? `${dateStr}T${timeStr}` : "";

const Editpengajuan = () => {
  const navigate = useNavigate();
  const { uuid } = useParams();
  const { role, user, permissions } = useSelector((state) => state.auth);
  const [formData, setFormData] = useState({
    borrowed_at_plan: "",
    returned_at_plan: "",
    destination: "",
    purpose: "",
    passengers: [],
  });

  const [users, setUsers] = useState([]);

  const [fetchLoading, setFetchLoading] = useState(true);
  const [error, setError] = useState("");
  const [successMessage, setSuccessMessage] = useState("");
  const [pengajuanData, setPengajuanData] = useState(null);
  const [isFormDisabled, setIsFormDisabled] = useState(false);

  // State untuk ConfirmModal
  const [showEditModal, setShowEditModal] = useState(false);
  const [editLoading, setEditLoading] = useState(false);

  // WebSocket setup
  const userRole = role || "Employee";
  const userId = user?.uuid;
  const { socket } = useSocket(userRole, userId);

  const fetchPengajuan = React.useCallback(async () => {
    try {
      setFetchLoading(true);
      const response = await axios.get(apiUrl(`/pengajuan/${uuid}`), {
        withCredentials: true,
      });
      const pengajuan = response.data;

      const formatDateTimeLocal = (dateString) => {
        if (!dateString) return "";
        const date = new Date(dateString);
        const year = date.getFullYear();
        const month = String(date.getMonth() + 1).padStart(2, "0");
        const day = String(date.getDate()).padStart(2, "0");
        const hours = String(date.getHours()).padStart(2, "0");
        const minutes = String(date.getMinutes()).padStart(2, "0");
        return `${year}-${month}-${day}T${hours}:${minutes}`;
      };

      const borrowed_at_plan = formatDateTimeLocal(pengajuan.borrowed_at_plan);
      const returned_at_plan = formatDateTimeLocal(pengajuan.returned_at_plan);

      let passengers = [];
      if (
        pengajuan.passengers &&
        Array.isArray(pengajuan.passengers) &&
        pengajuan.passengers.length > 0
      ) {
        passengers = pengajuan.passengers.map((passenger) => ({
          userId: passenger.type === "guest" ? "guest" : passenger.userId || "",
          name: passenger.name || "",
          nip: passenger.nip || "",
        }));
      } else {
        passengers = [{ userId: "", name: "", nip: "" }];
      }

      setPengajuanData(pengajuan);
      setFormData({
        borrowed_at_plan,
        returned_at_plan,
        destination: pengajuan.destination || "",
        purpose: pengajuan.purpose || "",
        passengers,
      });
    } catch (err) {
      console.error("Error fetching pengajuan:", err);
      setError("Gagal memuat data pengajuan");
    } finally {
      setFetchLoading(false);
    }
  }, [uuid]);

  useEffect(() => {
    fetchUsers();
    fetchPengajuan();
  }, [uuid, fetchPengajuan]);

  // Check if form should be disabled based on pengajuan status
  useEffect(() => {
    if (pengajuanData) {
      // Disable form if status is pending (after being resubmitted) or returned
      // Enable form if status is rejected (HRD rejected and sent feedback)
      const shouldDisable =
        pengajuanData.status === "pending" ||
        pengajuanData.status === "returned";
      setIsFormDisabled(shouldDisable);

      // Clear success message when form is enabled (status changed from pending to rejected)
      if (
        !shouldDisable &&
        successMessage &&
        successMessage.includes("dikembalikan ke HRD")
      ) {
        setSuccessMessage("");
      }
    }
  }, [pengajuanData, successMessage]);

  // WebSocket listeners for real-time updates
  useEffect(() => {
    if (!socket) return;

    const handleRequestUpdated = (data) => {
      console.log("Request updated received in Editpengajuan:", data);
      // Refresh data when request is updated
      if (data.pengajuan_id === uuid) {
        fetchPengajuan();
      }
    };

    const handleMessageReceived = (data) => {
      console.log("Message received in Editpengajuan:", data);
      // If it's a reject feedback message, refresh data to enable form
      if (data.type === "reject_feedback" && data.data?.pengajuan_id === uuid) {
        fetchPengajuan();
      }
    };

    const handleMessageDeleted = (data) => {
      console.log("Message deleted in Editpengajuan:", data);
      // Refresh data when reject feedback is deleted
      fetchPengajuan();
    };

    socket.on("request-updated", handleRequestUpdated);
    socket.on("message-received", handleMessageReceived);
    socket.on("message-deleted", handleMessageDeleted);

    return () => {
      socket.off("request-updated", handleRequestUpdated);
      socket.off("message-received", handleMessageReceived);
      socket.off("message-deleted", handleMessageDeleted);
    };
  }, [socket, uuid, fetchPengajuan]);

  const fetchUsers = async () => {
    try {
      const response = await axios.get(
        apiUrl("/users/employees/for-request"),
        { withCredentials: true }
      );
      setUsers(response.data);
    } catch (err) {
      console.error("Error fetching users:", err);
      setError("Gagal memuat data pengguna");
    }
  };

  const handleAddPassenger = () => {
    setFormData((prev) => ({
      ...prev,
      passengers: [...prev.passengers, { userId: "", name: "", nip: "" }],
    }));
  };

  const handleRemovePassenger = (index) => {
    if (formData.passengers.length > 1) {
      setFormData((prev) => ({
        ...prev,
        passengers: prev.passengers.filter((_, i) => i !== index),
      }));
    }
  };

  const handleInputChange = (e) => {
    const { name, value } = e.target;
    setFormData((prev) => ({
      ...prev,
      [name]: value,
    }));
  };

  const handlePassengerChange = (index, field, value) => {
    const updatedPassengers = [...formData.passengers];
    updatedPassengers[index] = {
      ...updatedPassengers[index],
      [field]: value,
    };
    setFormData((prev) => ({
      ...prev,
      passengers: updatedPassengers,
    }));
  };

  const handlePassengerSelect = (index, value) => {
    const updatedPassengers = [...formData.passengers];
    if (value === "guest") {
      updatedPassengers[index] = { userId: "guest", name: "", nip: "" };
    } else {
      const user = users.find((u) => u.uuid === value);
      updatedPassengers[index] = {
        userId: value,
        name: user.name,
        nip: user.nip,
      };
    }
    setFormData((prev) => ({
      ...prev,
      passengers: updatedPassengers,
    }));
  };

  const handleSubmit = (e) => {
    e.preventDefault();

    // Validation
    if (!formData.borrowed_at_plan) {
      setError("Masukkan waktu pinjam");
      return;
    }
    if (!formData.returned_at_plan) {
      setError("Masukkan waktu kembali");
      return;
    }
    if (
      new Date(formData.returned_at_plan) <= new Date(formData.borrowed_at_plan)
    ) {
      setError("Waktu kembali harus setelah waktu pinjam");
      return;
    }
    if (!formData.destination || !formData.destination.trim()) {
      setError("Masukkan destinasi");
      return;
    }
    if (!formData.purpose.trim()) {
      setError("Masukkan keperluan");
      return;
    }
    // Validate passengers
    let hasPassenger = false;
    for (let i = 0; i < formData.passengers.length; i++) {
      const passenger = formData.passengers[i];
      if (passenger.userId && passenger.userId !== "guest") {
        hasPassenger = true;
      } else if (passenger.userId === "guest" && passenger.name.trim()) {
        hasPassenger = true;
      }
    }
    if (!hasPassenger) {
      setError("Tambahkan minimal satu penumpang");
      return;
    }

    setShowEditModal(true);
  };

  const confirmEdit = async () => {
    setEditLoading(true);
    try {
      setError("");

      const submitData = {
        borrowed_at_plan: formData.borrowed_at_plan,
        returned_at_plan: formData.returned_at_plan,
        destination: formData.destination,
        purpose: formData.purpose,
        passengers: formData.passengers
          .filter((p) => p.userId && (p.userId !== "guest" || p.name.trim()))
          .map((p) => ({
            type: p.userId === "guest" ? "guest" : "user",
            userId: p.userId === "guest" ? null : p.userId,
            name: p.name,
            nip: p.nip,
          })),
      };

      const response = await axios.put(
        apiUrl(`/pengajuan/${uuid}`),
        submitData,
        { withCredentials: true }
      );

      setShowEditModal(false);
      // Check if status was changed from rejected to pending
      if (
        pengajuanData?.status === "rejected" &&
        response.data.msg?.includes("dikembalikan ke status pending")
      ) {
        setSuccessMessage(
          "Permintaan berhasil diupdate dan dikembalikan ke HRD untuk review ulang"
        );
        setIsFormDisabled(true); // Disable form after successful resubmission
        // Update pengajuanData status to pending
        setPengajuanData((prev) => ({ ...prev, status: "pending" }));
        // Navigate to pengajuan list after showing success message
        setTimeout(() => {
          if (role === "Employee") {
            navigate("/dashboardemployee", { replace: true });
          } else {
            navigate("/pengajuan");
          }
        }, 2000);
      } else {
        // Redirect back to pengajuan list for normal updates
        if (role === "Employee") {
          navigate("/dashboardemployee", { replace: true });
        } else {
          navigate("/pengajuan");
        }
      }
    } catch (err) {
      console.error("Error updating pengajuan:", err);
      setError(err.response?.data?.msg || "Gagal mengupdate pengajuan");
      setShowEditModal(false);
    } finally {
      setEditLoading(false);
    }
  };

  if (fetchLoading) {
    return (
      <Layout>
        <div className="bg-white rounded-[8px] min-h-screen flex items-center justify-center">
          <div className="inline-block animate-spin rounded-full h-8 w-8 border-b-2 border-[#2671D9]"></div>
          <p className="ml-2 text-gray-600">Memuat data...</p>
        </div>
      </Layout>
    );
  }

  if (!hasPermission(permissions, "my edit request", role)) {
    return (
      <Layout>
        <div className="bg-white rounded-[8px] min-h-screen flex items-center justify-center">
          <div className="text-center">
            <h1 className="text-2xl font-bold text-gray-800 mb-4">
              Akses Ditolak
            </h1>
            <p className="text-gray-600">
              Anda tidak memiliki izin untuk mengedit pengajuan.
            </p>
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
              Edit Pengajuan
            </h1>
          </div>
        </div>
        <h1 className="text-[#9C9C9C] ml-4 mt-1">
          Formulir Edit Pengajuan Mobil
        </h1>

        {/* Form */}
        <div className="p-4 border-t border-gray-200 mt-2">
          {error && (
            <div className="bg-red-100 border border-red-400 text-red-700 px-4 py-3 rounded mb-4">
              {error}
            </div>
          )}

          {successMessage && (
            <div className="bg-green-100 border border-green-400 text-green-700 px-4 py-3 rounded mb-4">
              {successMessage}
            </div>
          )}

          {isFormDisabled &&
            !(
              role === "Superadmin" ||
              role === "Human Resource Development" ||
              role === "Administrator"
            ) &&
            pengajuanData?.status !== "returned" && (
              <div className="bg-yellow-100 border border-yellow-400 text-yellow-700 px-4 py-3 rounded mb-4">
                <div className="flex items-center">
                  <svg
                    className="w-5 h-5 mr-2"
                    fill="currentColor"
                    viewBox="0 0 20 20"
                  >
                    <path
                      fillRule="evenodd"
                      d="M8.257 3.099c.765-1.36 2.722-1.36 3.486 0l5.58 9.92c.75 1.334-.213 2.98-1.742 2.98H4.42c-1.53 0-2.493-1.646-1.743-2.98l5.58-9.92zM11 13a1 1 0 11-2 0 1 1 0 012 0zm-1-8a1 1 0 00-1 1v3a1 1 0 002 0V6a1 1 0 00-1-1z"
                      clipRule="evenodd"
                    />
                  </svg>
                  <div>
                    <p className="font-semibold">Form Sedang Dikunci</p>
                    <p className="text-sm">
                      Pengajuan telah dikirim ke HRD untuk review. Form akan
                      terbuka kembali jika HRD menolak pengajuan.
                    </p>
                  </div>
                </div>
              </div>
            )}

          <div className="flex flex-col md:flex-row gap-6">
            {/* Form Content */}
            <div className="flex-1">
              <form onSubmit={handleSubmit} className="space-y-6">
                {/* Waktu Pinjam */}
                <div>
                  <label className="flex text-sm font-medium text-gray-700 mb-2 ">
                    Waktu Pinjam<p className="ml-[2px] text-red-500">*</p>
                  </label>
                  <div className="grid grid-cols-1 sm:grid-cols-[2fr_1fr] items-center gap-3">
                    <MobileDateInput
                      type="date"
                      value={extractDate(formData.borrowed_at_plan)}
                      onChange={(dateVal) => {
                        const combined = combineDateTime(
                          dateVal,
                          extractTime(formData.borrowed_at_plan) || "00:00"
                        );
                        handleInputChange({
                          target: { name: "borrowed_at_plan", value: combined },
                        });
                      }}
                      disabled={isFormDisabled}
                      className="w-full"
                      placeholder="Pilih tanggal"
                      showActions={false}
                    />
                    <TimePicker
                      value={extractTime(formData.borrowed_at_plan)}
                      onChange={(timeVal) => {
                        const combined = combineDateTime(
                          extractDate(formData.borrowed_at_plan) ||
                            new Date().toISOString().slice(0, 10),
                          timeVal
                        );
                        handleInputChange({
                          target: { name: "borrowed_at_plan", value: combined },
                        });
                      }}
                      className="w-full"
                      placeholder="Pilih jam"
                    />
                  </div>
                </div>

                {/* Waktu Kembali */}
                <div>
                  <label className=" text-sm font-medium text-gray-700 mb-2 flex">
                    Waktu Kembali<p className="ml-[2px] text-red-500">*</p>
                  </label>
                  <div className="grid grid-cols-1 sm:grid-cols-[2fr_1fr] items-center gap-3">
                    <MobileDateInput
                      type="date"
                      value={extractDate(formData.returned_at_plan)}
                      onChange={(dateVal) => {
                        const combined = combineDateTime(
                          dateVal,
                          extractTime(formData.returned_at_plan) || "00:00"
                        );
                        handleInputChange({
                          target: { name: "returned_at_plan", value: combined },
                        });
                      }}
                      disabled={isFormDisabled}
                      className="w-full"
                      placeholder="Pilih tanggal"
                      showActions={false}
                    />
                    <TimePicker
                      value={extractTime(formData.returned_at_plan)}
                      onChange={(timeVal) => {
                        const combined = combineDateTime(
                          extractDate(formData.returned_at_plan) ||
                            extractDate(formData.borrowed_at_plan) ||
                            new Date().toISOString().slice(0, 10),
                          timeVal
                        );
                        handleInputChange({
                          target: { name: "returned_at_plan", value: combined },
                        });
                      }}
                      className="w-full"
                      placeholder="Pilih jam"
                    />
                  </div>
                </div>

                {/* Destinasi */}
                <div>
                  <label className="text-sm font-medium text-gray-700 mb-2 flex">
                    Tujuan<p className="ml-[2px] text-red-500">*</p>
                  </label>
                  <input
                    type="text"
                    name="destination"
                    value={formData.destination}
                    onChange={handleInputChange}
                    disabled={isFormDisabled}
                    className={`w-full px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-[#2671D9] focus:border-transparent ${
                      isFormDisabled ? "bg-gray-100 cursor-not-allowed" : ""
                    }`}
                    placeholder="Masukkan destinasi perjalanan"
                    required
                  />
                </div>

                {/* Keperluan */}
                <div>
                  <label className="text-sm font-medium text-gray-700 mb-2 flex">
                    Keperluan<p className="ml-[2px] text-red-500">*</p>
                  </label>
                  <textarea
                    name="purpose"
                    value={formData.purpose}
                    onChange={handleInputChange}
                    rows={3}
                    disabled={isFormDisabled}
                    className={`w-full px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-[#2671D9] focus:border-transparent ${
                      isFormDisabled ? "bg-gray-100 cursor-not-allowed" : ""
                    }`}
                    placeholder="Jelaskan keperluan penggunaan mobil..."
                    required
                  />
                </div>

                {/* Penumpang */}
                <div>
                  <div className="flex items-center justify-between mb-2">
                    <label className="flex text-sm font-medium text-gray-700">
                      Penumpang<p className="ml-[2px] text-red-500">*</p>
                    </label>
                    <button
                      type="button"
                      onClick={handleAddPassenger}
                      disabled={isFormDisabled}
                      className={`text-sm text-[#2671D9] hover:text-[#1F5AAD] font-medium ${
                        isFormDisabled
                          ? "cursor-not-allowed opacity-50"
                          : "cursor-pointer"
                      }`}
                    >
                      + Tambah Penumpang
                    </button>
                  </div>

                  {formData.passengers.map((passenger, index) => (
                    <div
                      key={index}
                      className="border border-gray-200 rounded-md p-4 mb-4 relative"
                    >
                      <div className="flex items-center justify-between mb-2">
                        <h4 className="font-medium">Penumpang {index + 1}</h4>
                        {formData.passengers.length > 1 && (
                          <button
                            type="button"
                            onClick={() => handleRemovePassenger(index)}
                            disabled={isFormDisabled}
                            className={`text-red-500 hover:text-red-700 ${
                              isFormDisabled
                                ? "cursor-not-allowed opacity-50"
                                : "cursor-pointer"
                            }`}
                          >
                            <FaTrash />
                          </button>
                        )}
                      </div>

                      <div className="mb-1">
                        <select
                          value={passenger.userId}
                          onChange={(e) =>
                            handlePassengerSelect(index, e.target.value)
                          }
                          disabled={isFormDisabled}
                          className={`w-full px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-[#2671D9] focus:border-transparent ${
                            isFormDisabled
                              ? "bg-gray-100 cursor-not-allowed"
                              : ""
                          }`}
                        >
                          <option value="">Pilih Penumpang</option>
                          {users.map((user) => (
                            <option key={user.uuid} value={user.uuid}>
                              {user.nip} - {user.name}
                            </option>
                          ))}
                          <option value="guest">Guest</option>
                        </select>
                      </div>

                      {passenger.userId === "guest" && (
                        <div>
                          <label className="block text-sm font-medium text-gray-700 mb-1">
                            Nama
                          </label>
                          <input
                            type="text"
                            value={passenger.name}
                            onChange={(e) =>
                              handlePassengerChange(
                                index,
                                "name",
                                e.target.value
                              )
                            }
                            disabled={isFormDisabled}
                            className={`w-full px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-[#2671D9] focus:border-transparent ${
                              isFormDisabled
                                ? "bg-gray-100 cursor-not-allowed"
                                : ""
                            }`}
                            placeholder="Masukkan nama"
                          />
                        </div>
                      )}
                    </div>
                  ))}
                </div>

                {/* Submit Button */}
                <div className="flex flex-col sm:flex-row justify-end sm:space-x-4 gap-3">
                  <button
                    type="submit"
                    disabled={isFormDisabled}
                    className={`text-sm font-semibold px-4 py-2 rounded-lg flex items-center justify-center ${
                      isFormDisabled
                        ? "bg-gray-400 cursor-not-allowed text-white"
                        : "bg-[#2671D9] hover:bg-[#1F5AAD] text-white cursor-pointer"
                    }`}
                  >
                    <FaSave className="mr-2" />
                    {isFormDisabled ? "Menunggu Review HRD" : "Simpan"}
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      if (role === "Employee") {
                        navigate("/dashboardemployee", { replace: true });
                      } else {
                        navigate("/pengajuan");
                      }
                    }}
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

      {/* ConfirmModal untuk Edit Pengajuan */}
      <ConfirmModal
        isOpen={showEditModal}
        onClose={() => setShowEditModal(false)}
        onConfirm={confirmEdit}
        title="Simpan Perubahan"
        message="Apakah Anda yakin ingin menyimpan perubahan pada pengajuan ini?"
        type="info"
        action="edit"
        confirmText="Simpan"
        cancelText="Batal"
        loading={editLoading}
      />
    </Layout>
  );
};

export default Editpengajuan;
