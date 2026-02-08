import React, { useState, useEffect, useRef } from "react";
import Layout from "./Layout";
import { FaSave, FaUpload } from "react-icons/fa";
import { useSelector } from "react-redux";
import { hasPermission } from "../utils/permissions";
import { apiUrl } from "../utils/apiBase";
import ConfirmModal from "../components/ConfirmModal";

const SettingKopSurat = () => {
  const { permissions, role } = useSelector((state) => state.auth);
  const [settings, setSettings] = useState({
    company_name: "",
    address: "",
    phone: "",
    email: "",
    website: "",
    logo_url: "",
    logoFile: null,
  });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [success, setSuccess] = useState("");
  const [saving, setSaving] = useState(false);
  const [showSaveModal, setShowSaveModal] = useState(false);
  const [validationError, setValidationError] = useState(null);
  const fileInputRef = useRef(null);

  useEffect(() => {
    if (
      hasPermission(permissions, "edit letterhead settings", role) ||
      role === "Superadmin" ||
      role === "Human Resource Development" ||
      role === "Administrator"
    ) {
      fetchSettings();
    }
  }, [permissions, role]);

  const fetchSettings = async () => {
    try {
      setLoading(true);
      setError(null);
      const response = await fetch(apiUrl("/letterhead-settings"), {
        credentials: "include",
      });
      if (!response.ok) {
        throw new Error("Failed to fetch letterhead settings");
      }
      const result = await response.json();
      if (result.success && result.data) {
        setSettings(result.data);
      }
    } catch (err) {
      setError(err.message);
      console.error("Error fetching letterhead settings:", err);
    } finally {
      setLoading(false);
    }
  };

  const handleChange = (e) => {
    const { name, value } = e.target;
    setSettings((prev) => ({
      ...prev,
      [name]: value,
    }));

    // Clear validation error when user starts typing
    if (validationError) {
      setValidationError(null);
    }
  };

  const handleFileChange = async (e) => {
    const file = e.target.files[0];
    if (!file) return;

    // Validate file type
    if (!file.type.startsWith("image/")) {
      setValidationError("File harus berupa gambar");
      e.target.value = '';
      return;
    }

    // Validate file size (max 2MB)
    if (file.size > 2 * 1024 * 1024) {
      setValidationError("Ukuran file maksimal 2MB");
      e.target.value = '';
      return;
    }

    setValidationError(null);

    // Convert to base64 for preview
    const reader = new FileReader();
    reader.onloadend = () => {
      setSettings((prev) => ({
        ...prev,
        logo_url: reader.result,
        logoFile: file, // Store file for upload
      }));
    };
    reader.readAsDataURL(file);
  };

  const handleSubmit = (e) => {
    e.preventDefault();
    setValidationError(null);

    // Validate required fields
    if (!settings.company_name || !settings.address || !settings.phone || !settings.email || !settings.website) {
      setValidationError("Semua field wajib diisi");
      return;
    }

    setShowSaveModal(true);
  };

  const confirmSave = async () => {
    try {
      setSaving(true);
      setError(null);
      setSuccess("");

      // If logo file exists, convert to base64 for JSON
      let logoData = settings.logo_url;
      if (settings.logoFile) {
        // Logo already in base64 from FileReader
        logoData = settings.logo_url;
      }

      const response = await fetch(apiUrl("/letterhead-settings"), {
        method: "PUT",
        headers: {
          "Content-Type": "application/json",
        },
        credentials: "include",
        body: JSON.stringify({
          company_name: settings.company_name,
          address: settings.address,
          phone: settings.phone,
          email: settings.email,
          website: settings.website,
          logo_url: logoData || settings.logo_url,
        }),
      });

      if (!response.ok) {
        const result = await response.json();
        throw new Error(result.msg || "Failed to update letterhead settings");
      }

      const result = await response.json();
      setSuccess(result.msg || "Pengaturan kop surat berhasil diperbarui");
      setShowSaveModal(false);
      
      // Reload settings to get updated data
      await fetchSettings();
      
      // Clear success message after 3 seconds
      setTimeout(() => setSuccess(""), 3000);
    } catch (err) {
      setError(err.message);
      console.error("Error updating letterhead settings:", err);
      setShowSaveModal(false);
    } finally {
      setSaving(false);
    }
  };

  // Check if user has permission
  const canEdit =
    hasPermission(permissions, "edit letterhead settings", role) ||
    role === "Superadmin" ||
    role === "Human Resource Development" ||
    role === "Administrator";

  if (!canEdit) {
    return (
      <Layout>
        <div className="bg-white rounded-[8px] min-h-screen flex items-center justify-center">
          <div className="text-center">
            <h1 className="text-2xl font-bold text-gray-800 mb-4">Akses Ditolak</h1>
            <p className="text-gray-600">Anda tidak memiliki izin untuk mengakses halaman ini.</p>
          </div>
        </div>
      </Layout>
    );
  }

  return (
    <Layout>
      <div className="bg-white rounded-[8px] min-h-screen">
        <div className="flex">
          <div className="ml-4 mt-5 w-[6px] h-[28px] bg-[#1F5AAD]"></div>
          <h1 className="mt-5 font-bold text-xl text-[#333333] ml-1">
            Setting Kop Surat
          </h1>
        </div>
        <h1 className="text-[#9C9C9C] ml-4 mt-1">
          Pengaturan Kop Surat untuk PDF
        </h1>

        {/* Validation Error Message */}
        {validationError && (
          <div className="bg-red-100 border border-red-400 text-red-700 px-4 py-3 rounded mb-4 mx-6">
            {validationError}
          </div>
        )}

        {/* Success Message */}
        {success && (
          <div className="bg-green-100 border border-green-400 text-green-700 px-4 py-3 rounded mb-4 mx-6">
            {success}
          </div>
        )}

        {/* Error Message */}
        {error && (
          <div className="bg-red-100 border border-red-400 text-red-700 px-4 py-3 rounded mb-4 mx-6">
            Error: {error}
          </div>
        )}

        {loading ? (
          <div className="text-center py-8">
            <div className="inline-block animate-spin rounded-full h-8 w-8 border-b-2 border-[#2671D9]"></div>
            <p className="mt-2 text-gray-600">Memuat data...</p>
          </div>
        ) : (
          <form onSubmit={handleSubmit}>
            <div className="p-4 sm:p-6 flex flex-col lg:flex-row space-y-6 lg:space-y-0 lg:space-x-8">
              {/* Left section: Logo upload */}
              <div className="w-full sm:w-[200px] mx-auto sm:mx-0 flex flex-col items-center border border-gray-200 rounded-md p-4">
                <div className="relative w-[120px] sm:w-[150px] h-[120px] sm:h-[150px]">
                  {settings.logo_url ? (
                    <img
                      src={settings.logo_url}
                      alt="Logo Preview"
                      className="w-full h-full object-contain object-center rounded mb-4"
                    />
                  ) : (
                    <div className="w-full h-full bg-gray-200 rounded flex items-center justify-center text-gray-500 font-bold text-sm mb-4">
                      No Logo
                    </div>
                  )}
                  <label
                    htmlFor="logo"
                    className="absolute top-0 right-0 bg-gray-400 text-gray-800 text-xs px-2 py-1 rounded cursor-pointer"
                    title="Upload Logo (Max 2MB)"
                  >
                    Upload Logo (Max 2MB)
                  </label>
                  <input
                    type="file"
                    id="logo"
                    name="logo"
                    accept="image/*"
                    onChange={handleFileChange}
                    ref={fileInputRef}
                    className="hidden"
                  />
                </div>
                {settings.logo_url && (
                  <button
                    type="button"
                    onClick={() =>
                      setSettings((prev) => ({
                        ...prev,
                        logo_url: "",
                        logoFile: null,
                      }))
                    }
                    className="bg-red-500 hover:bg-red-700 text-white text-sm font-bold py-1 px-2 mt-3 rounded focus:outline-none focus:shadow-outline cursor-pointer"
                    title="Hapus Logo"
                  >
                    Hapus
                  </button>
                )}
              </div>

              {/* Center section: Company Name, Address */}
              <div className="flex-1 space-y-4 lg:ml-7">
                <div>
                  <label
                    htmlFor="company_name"
                    className="text-gray-700 text-sm font-bold mb-1 flex"
                  >
                    Nama Perusahaan <p className="text-red-500 ml-1">*</p>
                  </label>
                  <input
                    type="text"
                    id="company_name"
                    name="company_name"
                    value={settings.company_name}
                    onChange={handleChange}
                    className="shadow appearance-none border rounded w-full py-2 px-3 text-gray-700 leading-tight focus:outline-none focus:shadow-outline"
                    required
                    placeholder="Masukkan nama perusahaan"
                  />
                </div>
                <div>
                  <label
                    htmlFor="address"
                    className="text-gray-700 text-sm font-bold mb-1 flex"
                  >
                    Alamat <p className="text-red-500 ml-1">*</p>
                  </label>
                  <textarea
                    id="address"
                    name="address"
                    value={settings.address}
                    onChange={handleChange}
                    className="shadow appearance-none border rounded w-full py-2 px-3 text-gray-700 leading-tight focus:outline-none focus:shadow-outline"
                    required
                    rows="3"
                    placeholder="Masukkan alamat perusahaan"
                  />
                </div>
              </div>

              {/* Right section: Phone, Email, Website */}
              <div className="flex-1 space-y-4">
                <div>
                  <label
                    htmlFor="phone"
                    className="text-gray-700 text-sm font-bold mb-1 flex"
                  >
                    Nomor Telepon <p className="text-red-500 ml-1">*</p>
                  </label>
                  <input
                    type="text"
                    id="phone"
                    name="phone"
                    value={settings.phone}
                    onChange={handleChange}
                    className="shadow appearance-none border rounded w-full py-2 px-3 text-gray-700 leading-tight focus:outline-none focus:shadow-outline"
                    required
                    placeholder="Masukkan nomor telepon"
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
                    value={settings.email}
                    onChange={handleChange}
                    className="shadow appearance-none border rounded w-full py-2 px-3 text-gray-700 leading-tight focus:outline-none focus:shadow-outline"
                    required
                    placeholder="Masukkan email"
                  />
                </div>
                <div>
                  <label
                    htmlFor="website"
                    className="text-gray-700 text-sm font-bold mb-1 flex"
                  >
                    Website <p className="text-red-500 ml-1">*</p>
                  </label>
                  <input
                    type="text"
                    id="website"
                    name="website"
                    value={settings.website}
                    onChange={handleChange}
                    className="shadow appearance-none border rounded w-full py-2 px-3 text-gray-700 leading-tight focus:outline-none focus:shadow-outline"
                    required
                    placeholder="Masukkan website"
                  />
                </div>
              </div>
            </div>

            {/* Submit Buttons */}
            <div className="flex justify-end space-x-4 p-4 sm:p-6 border-t border-gray-200">
              <button
                type="submit"
                className="bg-[#2671D9] hover:bg-[#1F5AAD] text-white text-sm font-semibold px-4 py-2 cursor-pointer rounded-lg flex items-center justify-center"
                disabled={saving}
              >
                {saving ? (
                  <>
                    <div className="inline-block animate-spin rounded-full h-4 w-4 border-b-2 border-white mr-2"></div>
                    Menyimpan...
                  </>
                ) : (
                  <>
                    <FaSave className="mr-2" />
                    Simpan
                  </>
                )}
              </button>
              <button
                type="button"
                onClick={() => fetchSettings()}
                className="bg-gray-500 hover:bg-gray-700 text-white text-sm font-semibold px-4 py-2 cursor-pointer rounded-lg flex items-center justify-center"
                disabled={saving}
              >
                Reset
              </button>
            </div>
          </form>
        )}

        {/* ConfirmModal untuk Save */}
        <ConfirmModal
          isOpen={showSaveModal}
          onClose={() => setShowSaveModal(false)}
          onConfirm={confirmSave}
          title="Simpan Pengaturan"
          message="Apakah Anda yakin ingin menyimpan pengaturan kop surat ini?"
          type="success"
          action="save"
          confirmText="Simpan"
          cancelText="Batal"
          loading={saving}
        />
      </div>
    </Layout>
  );
};

export default SettingKopSurat;
