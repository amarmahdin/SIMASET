import React, { useState, useEffect } from "react";
import Layout from "./Layout";
import { useNavigate } from "react-router-dom";
import ConfirmModal from "../components/ConfirmModal";
import ResponsiveSelect from "../components/ResponsiveSelect.jsx";
import { FaSave } from "react-icons/fa";
import { compressImage, validateImage } from "../utils/imageCompression";
import { apiUrl } from "../utils/apiBase";

const AddUser = () => {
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
    confirmPassword: "",
    image: "",
    imageFile: null,
  });

  // State untuk roles/jabatan dari backend
  const [roles, setRoles] = useState([]);
  const [rolesLoading, setRolesLoading] = useState(true);

  // State untuk ConfirmModal
  const [showAddModal, setShowAddModal] = useState(false);
  const [addLoading, setAddLoading] = useState(false);
  const [validationError, setValidationError] = useState(null);
  const [isCompressing, setIsCompressing] = useState(false);

  // Fetch roles dari backend saat component mount
  useEffect(() => {
    const fetchRoles = async () => {
      try {
        setRolesLoading(true);
        const response = await fetch(apiUrl("/roles"), {
          credentials: "include",
        });
        if (!response.ok) {
          throw new Error("Failed to fetch roles");
        }
        const data = await response.json();
        // Filter out Superadmin from the list
        const filteredData = data.filter(role => role.name !== 'Superadmin');
        const order = [
          'Administrator',
          'Human Resource Development',
          'Finance',
          'Cars Coordinator',
          'Driver',
          'Employee',
        ];
        filteredData.sort((a, b) => {
          const ai = order.indexOf(a.name);
          const bi = order.indexOf(b.name);
          return (ai === -1 ? 999 : ai) - (bi === -1 ? 999 : bi);
        });
        setRoles(filteredData);
      } catch (err) {
        console.error("Error fetching roles:", err);
        // Fallback ke hardcoded roles jika fetch gagal (tanpa Superadmin)
        setRoles([
          { name: "Administrator" },
          { name: "Human Resource Development" },
          { name: "Finance" },
          { name: "Cars Coordinator" },
          { name: "Driver" },
          { name: "Employee" },
        ]);
      } finally {
        setRolesLoading(false);
      }
    };

    fetchRoles();
  }, []);

  const handleChange = (e) => {
    const { name, value } = e.target;
    setFormData((prev) => ({
      ...prev,
      [name]: value,
    }));

    // Clear validation error when user starts typing
    if (validationError) {
      setValidationError(null);
    }
  };

  const handleSubmit = (e) => {
    e.preventDefault();
    setValidationError(null); // Clear previous validation errors
    
    if (formData.password !== formData.confirmPassword) {
      setValidationError("Password dan konfirmasi password tidak cocok");
      return;
    }
    setShowAddModal(true);
  };

  const confirmAdd = async () => {
    setAddLoading(true);
    try {
      console.log('🚀 [Frontend] Starting user creation...');
      console.log('🚀 [Frontend] Form data:', {
        email: formData.email,
        name: formData.nama,
        role: formData.jabatan
      });
      
      const form = new FormData();
      form.append("nip", formData.nip);
      form.append("name", formData.nama);
      form.append("email", formData.email);
      form.append("password", formData.password);
      form.append("confirmPassword", formData.confirmPassword);
      form.append("no_hp", formData.telepon);
      form.append("alamat", formData.alamat);
      form.append("status", formData.status);
      form.append("role", formData.jabatan);
      if (formData.imageFile) {
        form.append("image", formData.imageFile);
      }

      console.log('🚀 [Frontend] Sending POST request to', apiUrl("/users"));
      const response = await fetch(apiUrl("/users"), {
        method: "POST",
        credentials: "include",
        body: form,
      });
      
      console.log('🚀 [Frontend] Response status:', response.status);
      console.log('🚀 [Frontend] Response ok:', response.ok);
      if (!response.ok) {
        let errorMessage = "Gagal menambahkan pengguna";
        try {
          const errorData = await response.json();
          errorMessage = errorData.msg || errorMessage;
          console.error('❌ [Frontend] Error response:', errorData);
        } catch (parseError) {
          console.error("❌ [Frontend] Error parsing response:", parseError);
        }
        throw new Error(errorMessage);
      }
      
      const responseData = await response.json();
      console.log('✅ [Frontend] User created successfully:', responseData);
      setShowAddModal(false);
      // Success - navigate to users page
      navigate("/users");
    } catch (error) {
      console.error("❌ [Frontend] Error adding user:", error);
      console.error("❌ [Frontend] Error message:", error.message);
      console.error("❌ [Frontend] Error stack:", error.stack);
      setShowAddModal(false);
      // You can add a toast notification here instead of alert
    } finally {
      setAddLoading(false);
    }
  };

  return (
    <Layout>
      <div className="bg-white rounded-[8px] min-h-screen">
        <div className="flex">
          <div className="ml-4 mt-5 w-[6px] h-[28px] bg-[#1F5AAD]"></div>
          <h1 className="mt-5 font-bold text-xl text-[#333333] ml-1">
            Tambah Pengguna
          </h1>
        </div>
        <h1 className="text-[#9C9C9C] ml-4 mt-1">Tambah Pengguna Baru</h1>
        
        {/* Validation Error Message */}
        {validationError && (
          <div className="bg-red-100 border border-red-400 text-red-700 px-4 py-3 rounded mb-4 mx-6">
            {validationError}
          </div>
        )}
        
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
                className="absolute top-0 right-0 bg-gray-400 text-gray-800 text-xs px-2 py-1 rounded cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
                title="Upload Foto (Max 2MB setelah kompresi)"
              >
                {isCompressing ? 'Mengompresi...' : 'Upload Foto (Max 2MB)'}
              </label>
              <input
                type="file"
                id="image"
                name="image"
                accept="image/*"
                onChange={async (e) => {
                  const file = e.target.files[0];
                  if (!file) return;

                  // Validasi file
                  const validation = validateImage(file);
                  if (!validation.valid) {
                    setValidationError(validation.error);
                    e.target.value = ''; // Reset input
                    return;
                  }

                  setIsCompressing(true);
                  setValidationError(null);

                  try {
                    // Kompresi otomatis
                    const compressedFile = await compressImage(file);
                    
                    setFormData((prev) => ({
                      ...prev,
                      image: URL.createObjectURL(compressedFile),
                      imageFile: compressedFile,
                    }));
                  } catch (error) {
                    console.error('Error compressing image:', error);
                    setValidationError('Gagal mengompresi gambar. Silakan coba lagi.');
                    e.target.value = ''; // Reset input
                  } finally {
                    setIsCompressing(false);
                  }
                }}
                className="hidden"
                disabled={isCompressing}
              />
            </div>
            {formData.image && (
              <button
                type="button"
                onClick={() =>
                  setFormData((prev) => ({
                    ...prev,
                    image: "",
                    imageFile: null,
                  }))
                }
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
              <label
                htmlFor="nip"
                className="text-gray-700 text-sm font-bold mb-1 flex"
              >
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
              <label
                htmlFor="nama"
                className="text-gray-700 text-sm font-bold mb-1 flex"
              >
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
              <label
                htmlFor="email"
                className="text-gray-700 text-sm font-bold mb-1 flex"
              >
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
              <label
                htmlFor="telepon"
                className="text-gray-700 text-sm font-bold mb-1 flex"
              >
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
              <label
                htmlFor="alamat"
                className="text-gray-700 text-sm font-bold mb-1 flex"
              >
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

          {/* Right section: Jabatan, Status, Password, Confirm */}
          <div className="flex-1 space-y-4">
            <div>
              <label
                htmlFor="jabatan"
                className="text-gray-700 text-sm font-bold mb-1 flex"
              >
                Jabatan <p className="text-red-500 ml-1">*</p>
              </label>
              <ResponsiveSelect
                value={formData.jabatan}
                onChange={(val) => handleChange({ target: { name: 'jabatan', value: val } })}
                placeholder={rolesLoading ? 'Memuat jabatan...' : 'Pilih Jabatan'}
                disabled={rolesLoading}
                options={roles.map((role) => ({ value: role.name, label: role.name }))}
                className="w-full"
              />
            </div>
            <div>
              <label
                htmlFor="status"
                className="text-gray-700 text-sm font-bold mb-1 flex"
              >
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
              <label
                htmlFor="password"
                className="text-gray-700 text-sm font-bold mb-1 flex"
              >
                Kata Sandi <p className="text-red-500 ml-1">*</p>
              </label>
              <input
                type="password"
                id="password"
                name="password"
                value={formData.password}
                onChange={handleChange}
                className="shadow appearance-none border rounded w-full py-2 px-3 text-gray-700 leading-tight focus:outline-none focus:shadow-outline mb-4"
                required
              />
              <label
                htmlFor="confirmPassword"
                className="text-gray-700 text-sm font-bold mb-1 flex"
              >
                Konfirmasi Kata Sandi <p className="text-red-500 ml-1">*</p>
              </label>
              <input
                type="password"
                id="confirmPassword"
                name="confirmPassword"
                value={formData.confirmPassword}
                onChange={handleChange}
                className="shadow appearance-none border rounded w-full py-2 px-3 text-gray-700 leading-tight focus:outline-none focus:shadow-outline"
                required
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
            Tambah Pengguna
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

      {/* ConfirmModal untuk Add User */}
      <ConfirmModal
        isOpen={showAddModal}
        onClose={() => setShowAddModal(false)}
        onConfirm={confirmAdd}
        title="Tambah Pengguna"
        message={`Apakah Anda yakin ingin menambahkan pengguna baru dengan nama "${formData.nama}" dan NIK "${formData.nip}"?`}
        type="success"
        action="add"
        confirmText="Tambah"
        cancelText="Batal"
        loading={addLoading}
      />
    </Layout>
  );
};

export default AddUser;
