import React, { useState, useEffect, useCallback } from "react";
import { apiUrl, API_BASE } from "../utils/apiBase";
import Layout from "../pages/Layout";
import { useNavigate, useParams } from "react-router-dom";
import { FaSave } from "react-icons/fa";
import ConfirmModal from "./ConfirmModal";
import MobileDateInput from "./MobileDateInput.jsx";
import ResponsiveSelect from "./ResponsiveSelect.jsx";

const EditMobil = () => {
  const { id } = useParams();
  const navigate = useNavigate();
  const [formData, setFormData] = useState({
    nama: "",
    merk: "",
    tipe: "",
    no_polisi: "",
    tahun: "",
    warna: "",
    kapasitas_kursi: "",
    status: "Available",
    masa_berlaku_asuransi: "",
    masa_berlaku_stnk: "",
    deskripsi: "",
    barang: [],
    image: "",
    imageFile: null,
  });
  const [barangList, setBarangList] = useState([{ nama: "", jumlah: "" }]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  // State untuk ConfirmModal
  const [showEditModal, setShowEditModal] = useState(false);
  const [editLoading, setEditLoading] = useState(false);

  const fetchMobilData = useCallback(async () => {
    try {
      const response = await fetch(apiUrl(`/mobils/${id}`), {
        credentials: "include",
      });
      if (!response.ok) {
        throw new Error("Failed to fetch mobil data");
      }
      const data = await response.json();
      
      console.log('📦 [EditMobil] Raw data.barang:', data.barang);
      console.log('📦 [EditMobil] Type of data.barang:', typeof data.barang);
      
      // Parse and validate barang data
      let parsedBarang = [];
      if (data.barang) {
        try {
          if (typeof data.barang === "string") {
            // Try to parse JSON string
            if (data.barang.trim() !== '' && data.barang !== 'null' && data.barang !== 'undefined') {
              parsedBarang = JSON.parse(data.barang);
            }
          } else if (Array.isArray(data.barang)) {
            // Already an array, use directly
            parsedBarang = data.barang;
          } else if (typeof data.barang === 'object' && data.barang !== null) {
            // If it's a single object, wrap it in array
            parsedBarang = [data.barang];
          }
        } catch (e) {
          console.error("❌ [EditMobil] Error parsing barang data:", e);
          console.error("❌ [EditMobil] Raw barang value:", data.barang);
          parsedBarang = [];
        }
      }
      
      // Ensure parsedBarang is an array and each item has nama and jumlah
      if (!Array.isArray(parsedBarang)) {
        console.warn('⚠️ [EditMobil] parsedBarang is not an array, converting...');
        parsedBarang = [];
      }
      
      console.log('📦 [EditMobil] Parsed barang (before normalization):', parsedBarang);
      
      // Normalize barang data to ensure each item has nama and jumlah
      parsedBarang = parsedBarang.map(item => {
        if (typeof item === 'string') {
          // If item is a string, convert to object
          return { nama: item, jumlah: "" };
        }
        if (typeof item === 'object' && item !== null) {
          return {
            nama: item?.nama || "",
            jumlah: item?.jumlah !== undefined && item?.jumlah !== null ? String(item.jumlah) : ""
          };
        }
        // Fallback for any other type
        return { nama: "", jumlah: "" };
      }).filter(item => item.nama); // Only filter out items without nama (jumlah can be empty/0)
      
      console.log('📦 [EditMobil] Final parsed barang:', parsedBarang);
      
      setFormData({
        nama: data.nama || "",
        merk: data.merk || "",
        tipe: data.tipe || "",
        no_polisi: data.no_polisi || "",
        tahun: data.tahun || "",
        warna: data.warna || "",
        kapasitas_kursi: data.kapasitas_kursi || "",
        status: data.status || "Available",
        masa_berlaku_asuransi: data.masa_berlaku_asuransi
          ? data.masa_berlaku_asuransi.split("T")[0]
          : "",
        masa_berlaku_stnk: data.masa_berlaku_stnk
          ? data.masa_berlaku_stnk.split("T")[0]
          : "",
        deskripsi: data.deskripsi || "",
        barang: parsedBarang,
        image: data.url || "",
        imageFile: null,
      });
      
      // Set barangList - ensure it's always an array with at least one item
      setBarangList(
        parsedBarang.length > 0
          ? parsedBarang
          : [{ nama: "", jumlah: "" }]
      );
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }, [id]);

  useEffect(() => {
    fetchMobilData();
  }, [fetchMobilData]);

  const handleChange = (e) => {
    const { name, value } = e.target;
    setFormData((prev) => ({
      ...prev,
      [name]: value,
    }));
  };

  const handleBarangChange = (index, field, value) => {
    if (!Array.isArray(barangList) || index < 0 || index >= barangList.length) {
      return;
    }
    const newBarangList = [...barangList];
    if (!newBarangList[index]) {
      newBarangList[index] = { nama: "", jumlah: "" };
    }
    newBarangList[index][field] = value;
    setBarangList(newBarangList);
    setFormData((prev) => ({
      ...prev,
      barang: newBarangList.filter((item) => item && item.nama), // Only filter by nama, jumlah can be empty
    }));
  };

  const addBarang = () => {
    const currentList = Array.isArray(barangList) ? barangList : [];
    setBarangList([...currentList, { nama: "", jumlah: "" }]);
  };

  const removeBarang = (index) => {
    if (!Array.isArray(barangList) || index < 0 || index >= barangList.length) {
      return;
    }
    const newBarangList = barangList.filter((_, i) => i !== index);
    // Ensure at least one empty item remains
    const finalBarangList = newBarangList.length > 0 
      ? newBarangList 
      : [{ nama: "", jumlah: "" }];
    setBarangList(finalBarangList);
    setFormData((prev) => ({
      ...prev,
      barang: finalBarangList.filter((item) => item && item.nama), // Only filter by nama, jumlah can be empty
    }));
  };

  const handleSubmit = (e) => {
    e.preventDefault();
    setShowEditModal(true);
  };

  const confirmEdit = async () => {
    setEditLoading(true);
    try {
      const form = new FormData();
      form.append("nama", formData.nama);
      form.append("merk", formData.merk);
      form.append("tipe", formData.tipe);
      form.append("no_polisi", formData.no_polisi);
      form.append("tahun", formData.tahun);
      form.append("warna", formData.warna);
      form.append("kapasitas_kursi", formData.kapasitas_kursi);
      form.append("status", formData.status);
      form.append("masa_berlaku_asuransi", formData.masa_berlaku_asuransi);
      form.append("masa_berlaku_stnk", formData.masa_berlaku_stnk);
      form.append("deskripsi", formData.deskripsi);
      form.append("barang", JSON.stringify(formData.barang));

      if (formData.imageFile) {
        form.append("image", formData.imageFile);
      }

      const response = await fetch(apiUrl(`/mobils/${id}`), {
        method: "PATCH",
        credentials: "include",
        body: form,
      });
      const result = await response.json();
      if (!response.ok) {
        console.error("Update mobil error:", result.msg);
        throw new Error(result.msg || "Gagal memperbarui mobil");
      }
      setShowEditModal(false);
      navigate("/mobils");
    } catch (error) {
      console.error("Error updating mobil:", error);
      setShowEditModal(false);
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
            <p className="mt-2 text-gray-600">Memuat data mobil...</p>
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
        <div className="flex">
          <div className="ml-4 mt-5 w-[6px] h-[28px] bg-[#1F5AAD]"></div>
          <h1 className="mt-5 font-bold text-xl text-[#333333] ml-1">
            Edit Mobil
          </h1>
        </div>
        <h1 className="text-[#9C9C9C] ml-4 mt-1">Edit Data Mobil</h1>
        <form onSubmit={handleSubmit}>
          <div className="p-4 sm:p-6 flex flex-col lg:flex-row space-y-6 lg:space-y-0 lg:space-x-8">
            {/* Left section: Photo upload */}
            <div className="w-full sm:w-[250px] mx-auto sm:mx-0 flex flex-col items-center border border-gray-200 rounded-md p-4">
              <div className="relative w-full sm:w-auto">
                {formData.image ? (
                  <img
                    src={formData.image}
                    alt="Preview"
                    className="w-full h-auto object-contain rounded mb-4"
                  />
                ) : (
                  <div className="w-[150px] h-[150px] bg-purple-700 rounded flex items-center justify-center text-white font-bold text-5xl mb-4">
                    M
                  </div>
                )}
                <label
                  htmlFor="image"
                  className={`absolute top-0 right-0 text-xs px-2 py-1 rounded ${
                    formData.status === "In Use"
                      ? "bg-gray-300 text-gray-500 cursor-not-allowed"
                      : "bg-gray-400 text-gray-800 cursor-pointer"
                  }`}
                  title={
                    formData.status === "In Use"
                      ? "Upload tidak tersedia saat mobil sedang digunakan"
                      : "Upload Foto Mobil (1 MB)"
                  }
                >
                  Upload Foto (1 MB)
                </label>
                <input
                  type="file"
                  id="image"
                  name="image"
                  accept="image/*"
                  disabled={formData.status === "In Use"}
                  onChange={(e) => {
                    const file = e.target.files[0];
                    setFormData((prev) => ({
                      ...prev,
                      image: file ? URL.createObjectURL(file) : formData.image,
                      imageFile: file || null,
                    }));
                  }}
                  className="hidden"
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
                  disabled={formData.status === "In Use"}
                  className={`text-sm font-bold py-1 px-2 mt-3 rounded focus:outline-none focus:shadow-outline ${
                    formData.status === "In Use"
                      ? "bg-gray-400 text-gray-600 cursor-not-allowed"
                      : "bg-red-500 hover:bg-red-700 text-white cursor-pointer"
                  }`}
                  title={
                    formData.status === "In Use"
                      ? "Hapus foto tidak tersedia saat mobil sedang digunakan"
                      : "Hapus Foto"
                  }
                >
                  Hapus
                </button>
              )}
            </div>

            {/* Center section: Main fields */}
            <div className="flex-1 space-y-4 lg:ml-7">
              <div>
                <label
                  htmlFor="nama"
                  className="text-gray-700 text-sm font-bold mb-1 flex"
                >
                  Nama Mobil <p className="text-red-500 ml-1">*</p>
                </label>
                <input
                  type="text"
                  id="nama"
                  name="nama"
                  value={formData.nama}
                  onChange={handleChange}
                  disabled={formData.status === "In Use"}
                  className={`shadow appearance-none border rounded w-full py-2 px-3 text-gray-700 leading-tight focus:outline-none focus:shadow-outline ${
                    formData.status === "In Use"
                      ? "bg-gray-100 cursor-not-allowed"
                      : "cursor-pointer"
                  }`}
                  required
                  minLength="3"
                  maxLength="100"
                />
              </div>
              <div>
                <label
                  htmlFor="merk"
                  className="text-gray-700 text-sm font-bold mb-1 flex"
                >
                  Merk <p className="text-red-500 ml-1">*</p>
                </label>
                <input
                  type="text"
                  id="merk"
                  name="merk"
                  value={formData.merk}
                  onChange={handleChange}
                  disabled={formData.status === "In Use"}
                  className={`shadow appearance-none border rounded w-full py-2 px-3 text-gray-700 leading-tight focus:outline-none focus:shadow-outline ${
                    formData.status === "In Use"
                      ? "bg-gray-100 cursor-not-allowed"
                      : "cursor-pointer"
                  }`}
                  required
                  minLength="3"
                  maxLength="100"
                />
              </div>
              <div>
                <label
                  htmlFor="tipe"
                  className="text-gray-700 text-sm font-bold mb-1 flex"
                >
                  Tipe <p className="text-red-500 ml-1">*</p>
                </label>
                <input
                  type="text"
                  id="tipe"
                  name="tipe"
                  value={formData.tipe}
                  onChange={handleChange}
                  disabled={formData.status === "In Use"}
                  className={`shadow appearance-none border rounded w-full py-2 px-3 text-gray-700 leading-tight focus:outline-none focus:shadow-outline ${
                    formData.status === "In Use"
                      ? "bg-gray-100 cursor-not-allowed"
                      : "cursor-pointer"
                  }`}
                  required
                  minLength="3"
                  maxLength="100"
                />
              </div>
              <div>
                <label
                  htmlFor="no_polisi"
                  className="text-gray-700 text-sm font-bold mb-1 flex"
                >
                  Nomor Polisi <p className="text-red-500 ml-1">*</p>
                </label>
                <input
                  type="text"
                  id="no_polisi"
                  name="no_polisi"
                  value={formData.no_polisi}
                  onChange={handleChange}
                  disabled={formData.status === "In Use"}
                  className={`shadow appearance-none border rounded w-full py-2 px-3 text-gray-700 leading-tight focus:outline-none focus:shadow-outline ${
                    formData.status === "In Use"
                      ? "bg-gray-100 cursor-not-allowed"
                      : "cursor-pointer"
                  }`}
                  required
                />
              </div>
              <div>
                <label
                  htmlFor="tahun"
                  className="text-gray-700 text-sm font-bold mb-1 flex"
                >
                  Tahun <p className="text-red-500 ml-1">*</p>
                </label>
                <input
                  type="text"
                  id="tahun"
                  name="tahun"
                  value={formData.tahun}
                  onChange={handleChange}
                  disabled={formData.status === "In Use"}
                  className={`shadow appearance-none border rounded w-full py-2 px-3 text-gray-700 leading-tight focus:outline-none focus:shadow-outline ${
                    formData.status === "In Use"
                      ? "bg-gray-100 cursor-not-allowed"
                      : "cursor-pointer"
                  }`}
                  required
                />
              </div>
              <div>
                <label
                  htmlFor="warna"
                  className="text-gray-700 text-sm font-bold mb-1 flex"
                >
                  Warna <p className="text-red-500 ml-1">*</p>
                </label>
                <input
                  type="text"
                  id="warna"
                  name="warna"
                  value={formData.warna}
                  onChange={handleChange}
                  disabled={formData.status === "In Use"}
                  className={`shadow appearance-none border rounded w-full py-2 px-3 text-gray-700 leading-tight focus:outline-none focus:shadow-outline ${
                    formData.status === "In Use"
                      ? "bg-gray-100 cursor-not-allowed"
                      : "cursor-pointer"
                  }`}
                  required
                  minLength="3"
                  maxLength="50"
                />
              </div>
              <div>
                <label
                  htmlFor="kapasitas_kursi"
                  className="text-gray-700 text-sm font-bold mb-1 flex"
                >
                  Kapasitas Kursi <p className="text-red-500 ml-1">*</p>
                </label>
                <input
                  type="number"
                  id="kapasitas_kursi"
                  name="kapasitas_kursi"
                  value={formData.kapasitas_kursi}
                  onChange={handleChange}
                  disabled={formData.status === "In Use"}
                  className={`shadow appearance-none border rounded w-full py-2 px-3 text-gray-700 leading-tight focus:outline-none focus:shadow-outline ${
                    formData.status === "In Use"
                      ? "bg-gray-100 cursor-not-allowed"
                      : "cursor-pointer"
                  }`}
                  required
                  min="1"
                />
              </div>
              <div>
                <label
                  htmlFor="masa_berlaku_asuransi"
                  className="text-gray-700 text-sm font-bold mb-1 flex"
                >
                  Masa Berlaku Asuransi <p className="text-red-500 ml-1">*</p>
                </label>
                <MobileDateInput
                  type="date"
                  value={formData.masa_berlaku_asuransi}
                  onChange={(val) =>
                    handleChange({
                      target: { name: "masa_berlaku_asuransi", value: val },
                    })
                  }
                  disabled={formData.status === "In Use"}
                  className="w-full"
                  placeholder="Pilih tanggal asuransi"
                />
              </div>
              <div>
                <label
                  htmlFor="masa_berlaku_stnk"
                  className="text-gray-700 text-sm font-bold mb-1 flex"
                >
                  Masa Berlaku STNK <p className="text-red-500 ml-1">*</p>
                </label>
                <MobileDateInput
                  type="date"
                  value={formData.masa_berlaku_stnk}
                  onChange={(val) =>
                    handleChange({
                      target: { name: "masa_berlaku_stnk", value: val },
                    })
                  }
                  disabled={formData.status === "In Use"}
                  className="w-full"
                  placeholder="Pilih tanggal STNK"
                />
              </div>
            </div>

            {/* Right section: Deskripsi, Status, Barang */}
            <div className="flex-1 space-y-4">
              <div>
                <label
                  htmlFor="deskripsi"
                  className="text-gray-700 text-sm font-bold mb-1 flex"
                >
                  Deskripsi
                </label>
                <textarea
                  id="deskripsi"
                  name="deskripsi"
                  value={formData.deskripsi}
                  onChange={handleChange}
                  disabled={formData.status === "In Use"}
                  className={`shadow appearance-none border rounded w-full py-2 px-3 text-gray-700 leading-tight focus:outline-none focus:shadow-outline ${
                    formData.status === "In Use"
                      ? "bg-gray-100 cursor-not-allowed"
                      : "cursor-pointer"
                  }`}
                  rows="3"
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
                  onChange={(val) =>
                    handleChange({ target: { name: "status", value: val } })
                  }
                  disabled={formData.status === "In Use"}
                  options={[
                    { value: "Available", label: "Available" },
                    { value: "In Use", label: "In Use" },
                    { value: "Maintenance", label: "Maintenance" },
                  ]}
                  className="w-full"
                  placeholder="Pilih Status"
                />
              </div>

              {/* Barang Section */}
              <div>
                <label className="text-gray-700 text-sm font-bold mb-1 flex">
                  Barang-barang di dalam mobil
                </label>
                {Array.isArray(barangList) && barangList.length > 0 ? barangList.map((barang, index) => (
                  <div
                    key={index}
                    className="flex flex-col sm:flex-row gap-2 mb-2"
                  >
                    <input
                      type="text"
                      placeholder="Nama barang"
                      value={barang?.nama || ""}
                      onChange={(e) =>
                        handleBarangChange(index, "nama", e.target.value)
                      }
                      disabled={formData.status === "In Use"}
                      className={`shadow appearance-none border rounded w-full sm:flex-1 py-2 px-3 text-gray-700 leading-tight focus:outline-none focus:shadow-outline ${
                        formData.status === "In Use"
                          ? "bg-gray-100 cursor-not-allowed"
                          : "cursor-pointer"
                      }`}
                    />
                    <input
                      type="number"
                      placeholder="Jumlah"
                      value={barang?.jumlah || ""}
                      onChange={(e) =>
                        handleBarangChange(index, "jumlah", e.target.value)
                      }
                      disabled={formData.status === "In Use"}
                      className={`shadow appearance-none border rounded w-full sm:w-20 py-2 px-3 text-gray-700 leading-tight focus:outline-none focus:shadow-outline ${
                        formData.status === "In Use"
                          ? "bg-gray-100 cursor-not-allowed"
                          : "cursor-pointer"
                      }`}
                      min="1"
                    />
                    <button
                      type="button"
                      onClick={() => removeBarang(index)}
                      disabled={formData.status === "In Use"}
                      className={`px-2 py-1 rounded text-sm self-start sm:self-auto ${
                        formData.status === "In Use"
                          ? "bg-gray-400 text-gray-600 cursor-not-allowed"
                          : "bg-red-500 hover:bg-red-700 text-white cursor-pointer"
                      }`}
                    >
                      Hapus
                    </button>
                  </div>
                )) : (
                  <div className="text-gray-500 text-sm italic mb-2">
                    Belum ada barang yang ditambahkan
                  </div>
                )}
                <button
                  type="button"
                  onClick={addBarang}
                  disabled={formData.status === "In Use"}
                  className={`text-sm px-3 py-1 rounded mt-2 ${
                    formData.status === "In Use"
                      ? "bg-gray-400 text-gray-600 cursor-not-allowed"
                      : "bg-green-500 hover:bg-green-700 text-white cursor-pointer"
                  }`}
                >
                  Tambah Barang
                </button>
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
              onClick={() => navigate("/mobils")}
              className="bg-gray-500 hover:bg-gray-700 text-white text-sm font-semibold px-4 py-2 cursor-pointer rounded-lg flex items-center justify-center"
            >
              Batal
            </button>
          </div>
        </form>
      </div>

      {/* ConfirmModal untuk Edit Mobil */}
      <ConfirmModal
        isOpen={showEditModal}
        onClose={() => setShowEditModal(false)}
        onConfirm={confirmEdit}
        title="Simpan Perubahan"
        message={`Apakah Anda yakin ingin menyimpan perubahan pada data mobil "${formData.nama}"?`}
        type="info"
        action="edit"
        confirmText="Simpan"
        cancelText="Batal"
        loading={editLoading}
      />
    </Layout>
  );
};

export default EditMobil;
