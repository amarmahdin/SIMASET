import React, { useState, useEffect, useCallback } from "react";
import { useDispatch } from "react-redux";
import { useParams, useNavigate } from "react-router-dom";
import { checkAuth } from "../features/authSlice";
import Layout from "../pages/Layout";
import { FaSave } from "react-icons/fa";
import ConfirmModal from "./ConfirmModal";
import ResponsiveSelect from "./ResponsiveSelect.jsx";
import { apiUrl } from "../utils/apiBase";

const EditUser = ({ onClose }) => {
  const { id } = useParams();
  const userId = id;
  const dispatch = useDispatch();
  const navigate = useNavigate();

  const [formData, setFormData] = useState({
    nip: "",
    nama: "",
    email: "",
    telepon: "",
    alamat: "",
    jabatan: "",
    status: "Active",
    password: "",
    image: "",
    imageFile: null,
  });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  // State untuk ConfirmModal
  const [showEditModal, setShowEditModal] = useState(false);
  const [editLoading, setEditLoading] = useState(false);
  const [showDeletePhotoModal, setShowDeletePhotoModal] = useState(false);
  const [deletePhotoLoading, setDeletePhotoLoading] = useState(false);

  const fetchUserData = useCallback(async () => {
    try {
      setLoading(true);
      const response = await fetch(apiUrl(`/users/${userId}`), {
        credentials: "include",
      });
      if (!response.ok) {
        throw new Error("Failed to fetch user data");
      }
      const userData = await response.json();
      setFormData({
        nip: userData.nip || "",
        nama: userData.name || "",
        email: userData.email || "",
        telepon: userData.no_hp || "",
        alamat: userData.alamat || "",
        jabatan: userData.role?.name || userData.role || "",
        status: userData.status || "Active",
        password: "", // Password field empty for security
        image: userData.url || "",
      });

    } catch (err) {
      setError(err.message);
      console.error("Error fetching user data:", err);
    } finally {
      setLoading(false);
    }
  }, [userId]);

  useEffect(() => {
    fetchUserData();
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [userId]); // Only depend on userId, permissionKeyToName is static

  const handleChange = (e) => {
    const { name, value } = e.target;
    setFormData((prev) => ({
      ...prev,
      [name]: value,
    }));
  };


  const handleDeletePhoto = () => {
    setShowDeletePhotoModal(true);
  };

  const confirmDeletePhoto = async () => {
    setDeletePhotoLoading(true);
    try {
      const response = await fetch(apiUrl(`/users/${userId}`), {
        method: "PATCH",
        credentials: "include",
        headers: {
          'Content-Type': 'application/json'
        },
        body: JSON.stringify({ url: "" }),
      });

      if (!response.ok) {
        let errorMsg = "Failed to delete photo";
        try {
          const errorData = await response.json();
          errorMsg = errorData.msg || errorMsg;
        } catch {
          // Ignore if response is not JSON
        }
        throw new Error(errorMsg);
      }

      // Update local state
      setFormData((prev) => ({
        ...prev,
        image: "",
        imageFile: null,
      }));

      setShowDeletePhotoModal(false);
      // Success - refresh user data
      dispatch(checkAuth());
      console.log("Dispatched checkAuth after photo deletion");
    } catch (err) {
      console.error("Error deleting photo:", err);
      setShowDeletePhotoModal(false);
      // You can add a toast notification here instead of alert
    } finally {
      setDeletePhotoLoading(false);
    }
  };

  const handleSubmit = (e) => {
    e.preventDefault();
    setShowEditModal(true);
  };

  const confirmEdit = async () => {
    setEditLoading(true);
    try {
      // Update user data
      const form = new FormData();
      form.append('nip', formData.nip);
      form.append('name', formData.nama);
      form.append('email', formData.email);
      form.append('no_hp', formData.telepon);
      form.append('alamat', formData.alamat);
      form.append('role', formData.jabatan);
      form.append('status', formData.status);
      if (formData.password) {
        form.append('password', formData.password);
        form.append('confirmPassword', formData.password);
      }
      if (formData.imageFile) {
        form.append('image', formData.imageFile);
      }

      const response = await fetch(apiUrl(`/users/${userId}`), {
        method: "PATCH",
        credentials: "include",
        body: form,
      });

      if (!response.ok) {
        let errorMsg = "Failed to update user";
        try {
          const errorData = await response.json();
          errorMsg = errorData.msg || errorMsg;
        } catch {
          // Ignore if response is not JSON
        }
        throw new Error(errorMsg);
      }

      setShowEditModal(false);
      // Success - refresh user data and navigate
      
      // Refresh user data to update image in Redux state
      dispatch(checkAuth());
      console.log("Dispatched checkAuth after user update");

      if (onClose) onClose();

      // Navigate to users page after successful save
      navigate("/users");
    } catch (err) {
      console.error("Error updating user:", err);
      setShowEditModal(false);
      // You can add a toast notification here instead of alert
    } finally {
      setEditLoading(false);
    }
  };

  if (loading) {
    return (
      <Layout>
        <div className="bg-white rounded-[8px] min-h-screen p-6">
          <div className="text-center py-8">
            <div className="inline-block animate-spin rounded-full h-8 w-8 border-b-2 border-[#2671D9]"></div>
            <p className="mt-2 text-gray-600">Memuat data pengguna...</p>
          </div>
        </div>
      </Layout>
    );
  }

  if (error) {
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

  return (
    <Layout>
      <div className="bg-white rounded-[8px] min-h-screen">
        <div className='flex'>
          <div className='ml-4 mt-5 w-[6px] h-[28px] bg-[#1F5AAD]'></div>
          <h1 className='mt-5 font-bold text-xl text-[#333333] ml-1'>Edit Pengguna</h1>
        </div>
        <h1 className='text-[#9C9C9C] ml-4 mt-1'>Edit Data Pengguna</h1>
        <form onSubmit={handleSubmit}>
        <div className="p-4 sm:p-6 flex flex-col lg:flex-row space-y-6 lg:space-y-0 lg:space-x-8">
          {/* Left section: Photo upload */}
          <div className="w-full sm:w-[200px] mx-auto sm:mx-0 flex flex-col items-center border border-gray-200 rounded-md p-4">
            <div className="relative w-[120px] sm:w-[150px] h-[120px] sm:h-[150px]">
              {formData.image ? (
                <img
                  src={formData.image}
                  alt="Preview"
                  className="w-full h-full object-cover object-center rounded mb-4"
                />
              ) : (
                <div className="w-full h-full bg-purple-700 rounded flex items-center justify-center text-white font-bold text-3xl sm:text-5xl mb-4">
                  {formData.nama ? formData.nama.charAt(0).toUpperCase() : "MA"}
                </div>
              )}
              <label
                htmlFor="image"
                className="absolute top-0 right-0 bg-gray-400 text-gray-800 text-xs px-2 py-1 rounded cursor-pointer"
                title="Ganti Foto (1 MB)"
              >
                Ganti Foto (1 MB)
              </label>
              <input
                type="file"
                id="image"
                name="image"
                accept="image/*"
                onChange={(e) => {
                  const file = e.target.files[0];
                  setFormData((prev) => ({
                    ...prev,
                    image: file ? URL.createObjectURL(file) : "",
                    imageFile: file || null,
                  }));
                }}
                className="hidden"
              />
            </div>
            {formData.image && (
              <button
                type="button"
                onClick={handleDeletePhoto}
                className="bg-red-500 hover:bg-red-700 text-white text-sm font-bold py-1 px-2 mt-3 rounded focus:outline-none focus:shadow-outline cursor-pointer"
                title="Hapus Foto"
              >
                Hapus
              </button>
            )}
          </div>

          {/* Center section: NIK, Nama, Email, No Telp, Alamat */}
          <div className="flex-1 space-y-4 lg:ml-7">
            <div>
              <label htmlFor="nip" className="text-gray-700 text-sm font-bold mb-1 flex">
                NIK <p className="text-red-500 ml-1">*</p>
              </label>
              <input
                type="text"
                id="nip"
                name="nip"
                value={formData.nip}
                onChange={handleChange}
                className="shadow appearance-none border rounded w-full py-2 px-3 text-gray-700 leading-tight focus:outline-none focus:shadow-outline"
                required
              />
            </div>
            <div>
              <label htmlFor="nama" className="text-gray-700 text-sm font-bold mb-1 flex">
                Nama <p className="text-red-500 ml-1">*</p>
              </label>
              <input
                type="text"
                id="nama"
                name="nama"
                value={formData.nama}
                onChange={handleChange}
                className="shadow appearance-none border rounded w-full py-2 px-3 text-gray-700 leading-tight focus:outline-none focus:shadow-outline"
                required
                minLength="3"
                maxLength="100"
              />
            </div>
            <div>
              <label htmlFor="email" className="text-gray-700 text-sm font-bold mb-1 flex">
                Email <p className="text-red-500 ml-1">*</p>
              </label>
              <input
                type="email"
                id="email"
                name="email"
                value={formData.email}
                onChange={handleChange}
                className="shadow appearance-none border rounded w-full py-2 px-3 text-gray-700 leading-tight focus:outline-none focus:shadow-outline"
                required
              />
            </div>
            <div>
              <label htmlFor="telepon" className="text-gray-700 text-sm font-bold mb-1 flex">
                No Telp <p className="text-red-500 ml-1">*</p>
              </label>
              <input
                type="tel"
                id="telepon"
                name="telepon"
                value={formData.telepon}
                onChange={handleChange}
                className="shadow appearance-none border rounded w-full py-2 px-3 text-gray-700 leading-tight focus:outline-none focus:shadow-outline"
                required
              />
            </div>
            <div>
              <label htmlFor="alamat" className="text-gray-700 text-sm font-bold mb-1 flex">
                Alamat <p className="text-red-500 ml-1">*</p>
              </label>
              <textarea
                id="alamat"
                name="alamat"
                value={formData.alamat}
                onChange={handleChange}
                className="shadow appearance-none border rounded w-full py-2 px-3 text-gray-700 leading-tight focus:outline-none focus:shadow-outline"
                required
                minLength="3"
                maxLength="200"
                rows="3"
              />
            </div>
          </div>

          {/* Right section: Jabatan, Status, Password */}
          <div className="flex-1 space-y-4">
            <div>
              <label htmlFor="jabatan" className="text-gray-700 text-sm font-bold mb-1 flex">
                Jabatan <p className="text-red-500 ml-1">*</p>
              </label>
              <ResponsiveSelect
                value={formData.jabatan}
                onChange={(val) => handleChange({ target: { name: 'jabatan', value: val } })}
                options={[
                  'Administrator','Human Resource Development','Finance','Cars Coordinator','Driver','Employee'
                ].map(r => ({ value: r, label: r }))}
                className="w-full"
                placeholder="Pilih Jabatan"
              />
            </div>
            <div>
              <label htmlFor="status" className="text-gray-700 text-sm font-bold mb-1 flex">
                Status <p className="text-red-500 ml-1">*</p>
              </label>
              <ResponsiveSelect
                value={formData.status}
                onChange={(val) => handleChange({ target: { name: 'status', value: val } })}
                options={[{ value: 'Active', label: 'Active' }, { value: 'Inactive', label: 'Inactive' }]}
                className="w-full"
                placeholder="Pilih Status"
              />
            </div>
            <div>
              <label htmlFor="password" className="block text-gray-700 text-sm font-bold mb-1">
                Kata Sandi Baru (Opsional)
              </label>
              <input
                type="password"
                id="password"
                name="password"
                value={formData.password}
                onChange={handleChange}
                className="shadow appearance-none border rounded w-full py-2 px-3 text-gray-700 leading-tight focus:outline-none focus:shadow-outline"
                placeholder="Kosongkan jika tidak ingin mengubah kata sandi"
              />
            </div>
          </div>
        </div>

        {/* Submit Buttons (standardized) */}
        <div className="flex justify-end space-x-4 p-4 sm:p-6 border-t border-gray-200">
          <button
            type="submit"
            className="bg-[#2671D9] hover:bg-[#1F5AAD] text-white text-sm font-semibold px-4 py-2 cursor-pointer rounded-lg flex items-center justify-center"
          >
            <FaSave className="mr-2" />
            Simpan
          </button>
          <button
            type="button"
            onClick={() => navigate('/users')}
            className="bg-gray-500 hover:bg-gray-700 text-white text-sm font-semibold px-4 py-2 cursor-pointer rounded-lg flex items-center justify-center"
          >
            Batal
          </button>
        </div>
        </form>
      </div>

      {/* ConfirmModal untuk Edit User */}
      <ConfirmModal
        isOpen={showEditModal}
        onClose={() => setShowEditModal(false)}
        onConfirm={confirmEdit}
        title="Simpan Perubahan"
        message={`Apakah Anda yakin ingin menyimpan perubahan pada data pengguna "${formData.nama}"?`}
        type="info"
        action="edit"
        confirmText="Simpan"
        cancelText="Batal"
        loading={editLoading}
      />

      {/* ConfirmModal untuk Delete Photo */}
      <ConfirmModal
        isOpen={showDeletePhotoModal}
        onClose={() => setShowDeletePhotoModal(false)}
        onConfirm={confirmDeletePhoto}
        title="Hapus Foto Profil"
        message="Apakah Anda yakin ingin menghapus foto profil? Tindakan ini tidak dapat dibatalkan."
        type="danger"
        action="delete"
        confirmText="Hapus"
        cancelText="Batal"
        loading={deletePhotoLoading}
      />
    </Layout>
  );
};

export default EditUser;