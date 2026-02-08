import React, { useEffect, useState } from "react";
import { apiUrl, API_BASE } from "../utils/apiBase";
import { useNavigate } from "react-router-dom";
import { FaSave, FaUpload, FaTrash, FaFileAlt, FaImage } from "react-icons/fa";
import Layout from "./Layout";
import { compressImage, validateImage } from "../utils/imageCompression";

const formatCurrency = (value) => {
  if (!value) return "";
  return value.toString().replace(/\B(?=(\d{3})+(?!\d))/g, ".");
};

const WalletForm = () => {
  const navigate = useNavigate();
  const [walletInfo, setWalletInfo] = useState(null);
  const [walletLoading, setWalletLoading] = useState(true);
  const [walletError, setWalletError] = useState(null);

  const [sourceType, setSourceType] = useState("company_wallet");
  const [amountInput, setAmountInput] = useState("");
  const [category, setCategory] = useState("");
  const [description, setDescription] = useState("");
  const [attachments, setAttachments] = useState([]);
  const [notaFiles, setNotaFiles] = useState([]);
  const [submitting, setSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState("");
  const [successMessage, setSuccessMessage] = useState("");
  const [isCompressingAttachments, setIsCompressingAttachments] = useState(false);
  const [isCompressingNota, setIsCompressingNota] = useState(false);

  useEffect(() => {
    const fetchWalletInfo = async () => {
      try {
        setWalletLoading(true);
        setWalletError(null);

        const response = await fetch(apiUrl("/wallet"), {
          credentials: "include",
        });

        if (!response.ok) {
          throw new Error("Gagal mengambil informasi wallet");
        }

        const result = await response.json();
        if (result.success) {
          setWalletInfo(result.data);
        } else {
          throw new Error(result.message || "Gagal mengambil informasi wallet");
        }
      } catch (error) {
        console.error("WalletForm - fetchWalletInfo error:", error);
        setWalletError(error.message);
      } finally {
        setWalletLoading(false);
      }
    };

    fetchWalletInfo();
  }, []);

  const normalizeAmount = (value) => {
    if (!value) return "";
    const cleaned = value.replace(/[^\d]/g, "");
    return cleaned;
  };

  const handleAmountChange = (e) => {
    const cleaned = normalizeAmount(e.target.value);
    setAmountInput(cleaned);
  };

  const formattedAmount = amountInput ? formatCurrency(amountInput) : "";
  const amountNumeric = amountInput ? parseInt(amountInput, 10) : 0;

  const handleAttachmentsUpload = async (e) => {
    const files = Array.from(e.target.files || []);
    if (files.length === 0) return;

    if (files.length > 5) {
      alert("Maksimal 5 file");
      e.target.value = ''; // Reset input
      return;
    }

    setIsCompressingAttachments(true);

    try {
      // Validasi semua file terlebih dahulu
      for (const file of files) {
        const validation = validateImage(file);
        if (!validation.valid) {
          alert(validation.error);
          setIsCompressingAttachments(false);
          e.target.value = ''; // Reset input
          return;
        }
      }

      // Kompresi semua foto secara paralel
      const compressedFiles = await Promise.all(
        files.map(async (file) => await compressImage(file))
      );

      setAttachments(compressedFiles);
    } catch (error) {
      console.error('Error compressing attachments:', error);
      alert('Gagal mengompresi foto. Silakan coba lagi.');
      e.target.value = ''; // Reset input
    } finally {
      setIsCompressingAttachments(false);
    }
  };

  const handleNotaUpload = async (e) => {
    const files = Array.from(e.target.files || []);
    if (files.length === 0) return;

    if (files.length > 5) {
      alert("Maksimal 5 file");
      e.target.value = ''; // Reset input
      return;
    }

    setIsCompressingNota(true);

    try {
      // Validasi semua file terlebih dahulu
      for (const file of files) {
        const validation = validateImage(file);
        if (!validation.valid) {
          alert(validation.error);
          setIsCompressingNota(false);
          e.target.value = ''; // Reset input
          return;
        }
      }

      // Kompresi semua foto secara paralel
      const compressedFiles = await Promise.all(
        files.map(async (file) => await compressImage(file))
      );

      setNotaFiles(compressedFiles);
    } catch (error) {
      console.error('Error compressing nota files:', error);
      alert('Gagal mengompresi foto. Silakan coba lagi.');
      e.target.value = ''; // Reset input
    } finally {
      setIsCompressingNota(false);
    }
  };

  const removeFile = (index, setter) => {
    setter((prev) => prev.filter((_, i) => i !== index));
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setSubmitting(true);
    setErrorMessage("");
    setSuccessMessage("");

    try {
      if (!amountNumeric || amountNumeric <= 0) {
        throw new Error("Jumlah harus lebih besar dari 0");
      }

      const formData = new FormData();
      formData.append("amount", amountNumeric);
      formData.append("sourceType", sourceType);
      if (category) {
        formData.append("category", category);
      }
      if (description) {
        formData.append("description", description);
      }

      attachments.forEach((file) => {
        formData.append("attachments", file);
      });
      notaFiles.forEach((file) => {
        formData.append("notaFiles", file);
      });

      const response = await fetch(apiUrl("/wallet/expense"), {
        method: "POST",
        credentials: "include",
        body: formData,
      });

      if (!response.ok) {
        const resultText = await response.text();
        try {
          const resultJson = JSON.parse(resultText);
          throw new Error(resultJson.message || "Gagal menyimpan pengeluaran");
        } catch {
          throw new Error(resultText || "Gagal menyimpan pengeluaran");
        }
      }

      const result = await response.json();
      if (result.success) {
        setSuccessMessage("Pengeluaran berhasil dicatat");
        setTimeout(() => {
          navigate("/wallet/history", { replace: true });
        }, 1200);
      } else {
        throw new Error(result.message || "Gagal menyimpan pengeluaran");
      }
    } catch (error) {
      console.error("WalletForm - submit error:", error);
      setErrorMessage(error.message);
    } finally {
      setSubmitting(false);
    }
  };

  if (walletLoading) {
    return (
      <Layout>
        <div className="bg-white rounded-[8px] min-h-screen flex items-center justify-center">
          <div className="text-center">
            <div className="inline-block animate-spin rounded-full h-8 w-8 border-b-2 border-[#2671D9]"></div>
            <p className="mt-2 text-gray-600">Memuat informasi wallet...</p>
          </div>
        </div>
      </Layout>
    );
  }

  if (walletError) {
    return (
      <Layout>
        <div className="bg-white rounded-[8px] min-h-screen p-6">
          <div className="bg-red-100 border border-red-400 text-red-700 px-4 py-3 rounded mb-4">
            {walletError}
          </div>
          <button
            onClick={() => navigate("/wallet/history")}
            className="bg-[#2671D9] hover:bg-[#1F5AAD] text-white font-semibold px-4 py-2 rounded"
          >
            Kembali ke Riwayat
          </button>
        </div>
      </Layout>
    );
  }

  return (
    <Layout>
      <div className="bg-white rounded-[8px] min-h-screen">
        <div className="flex items-center">
          <div className="flex">
            <div className="ml-4 mt-5 w-[6px] h-[28px] bg-[#1F5AAD]"></div>
            <h1 className="mt-5 font-bold text-xl text-[#333333] ml-1">
              Penggunaan Saldo Kas / Advance
            </h1>
          </div>
        </div>
        <h1 className="text-[#9C9C9C] ml-4 mt-1">
          Formulir Penggunaan Kas Perusahaan atau Dana Advance
        </h1>

        <div className="p-4 border-t border-gray-200 mt-2">
          {errorMessage && (
            <div className="bg-red-100 border border-red-400 text-red-700 px-4 py-3 rounded mb-4">
              {errorMessage}
            </div>
          )}
          {successMessage && (
            <div className="bg-green-100 border border-green-400 text-green-700 px-4 py-3 rounded mb-4">
              {successMessage}
            </div>
          )}

          <form onSubmit={handleSubmit} className="space-y-6">
            <div>
              <label className="text-sm font-medium text-gray-700 mb-2 flex">
                Sumber Dana<p className="ml-[2px] text-red-500">*</p>
              </label>
              <select
                value={sourceType}
                onChange={(e) => setSourceType(e.target.value)}
                className="w-full px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-[#2671D9] focus:border-transparent cursor-pointer"
                required
              >
                <option value="company_wallet">
                  Kas Perusahaan (Rp {formatCurrency(walletInfo?.balance || 0)})
                </option>
                <option value="advance">
                  Dana Advance (Rp{" "}
                  {formatCurrency(walletInfo?.advanceBalance || 0)})
                </option>
              </select>
            </div>

            <div>
              <label className="text-sm font-medium text-gray-700 mb-2 flex">
                Jumlah Pengeluaran<p className="ml-[2px] text-red-500">*</p>
              </label>
              <div className="relative">
                <span className="absolute left-3 top-1/2 transform -translate-y-1/2 text-gray-500">
                  Rp
                </span>
                <input
                  type="text"
                  value={formattedAmount}
                  onChange={handleAmountChange}
                  onBlur={() =>
                    setAmountInput(formattedAmount.replace(/\./g, ""))
                  }
                  className="w-full pl-10 pr-4 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-[#2671D9] focus:border-transparent"
                  placeholder="Contoh: 100.000"
                  required
                />
              </div>
              {walletInfo &&
                ((sourceType === "company_wallet" &&
                  amountNumeric > walletInfo.balance) ||
                  (sourceType === "advance" &&
                    amountNumeric > (walletInfo.advanceBalance || 0))) && (
                  <p className="text-red-500 text-sm mt-1">
                    {sourceType === "company_wallet"
                      ? "Saldo kas perusahaan"
                      : "Saldo advance"}{" "}
                    tidak mencukupi!
                  </p>
                )}
            </div>

            <div>
              <label className="text-sm font-medium text-gray-700 mb-2 flex">
                Kategori Pengeluaran<p className="ml-[2px] text-red-500">*</p>
              </label>
              <input
                type="text"
                value={category}
                onChange={(e) => setCategory(e.target.value)}
                className="w-full px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-[#2671D9] focus:border-transparent"
                placeholder="Contoh: ATK, Konsumsi, Transportasi"
                required
              />
            </div>

            <div>
              <label className="text-sm font-medium text-gray-700 mb-2 flex">
                Deskripsi<p className="ml-[2px] text-red-500">*</p>
              </label>
              <textarea
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                rows="3"
                className="w-full px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-[#2671D9] focus:border-transparent resize-none"
                placeholder="Contoh: Pembelian ATK untuk kantor"
                required
              />
            </div>

            <div>
              <label className="text-sm font-medium text-gray-700 mb-2 flex">
                Lampiran Bukti<p className="ml-[2px] text-red-500">*</p>
                <span className="text-xs text-gray-500 ml-2">
                  (Maksimal 5 file, Max 2MB setelah kompresi)
                </span>
              </label>
              <div className="border-2 border-dashed border-gray-300 rounded-lg p-4">
                <input
                  type="file"
                  id="attachments-upload"
                  multiple
                  accept="image/*"
                  onChange={handleAttachmentsUpload}
                  className="hidden"
                  required
                  disabled={isCompressingAttachments}
                />
                <label
                  htmlFor="attachments-upload"
                  className={`cursor-pointer flex flex-col items-center ${isCompressingAttachments ? 'opacity-50 cursor-not-allowed' : ''}`}
                >
                  <FaUpload className="w-6 h-6 text-gray-400 mb-2" />
                  <span className="text-sm text-gray-600">
                    {isCompressingAttachments ? 'Mengompresi foto...' : 'Upload Lampiran Bukti'}
                  </span>
                  <span className="text-xs text-gray-400">
                    Format: JPG, PNG (Max 2MB setelah kompresi)
                  </span>
                  {attachments.length > 0 && (
                    <div className="mt-2 text-sm text-green-600 font-medium">
                      {attachments.length} file terupload
                    </div>
                  )}
                </label>
              </div>
              {attachments.length > 0 && (
                <div className="mt-3 space-y-2">
                  {attachments.map((file, index) => (
                    <div
                      key={index}
                      className="flex items-center justify-between bg-gray-50 p-2 rounded text-sm"
                    >
                      <span className="text-gray-700 truncate flex-1">
                        <FaImage className="inline mr-1 text-gray-500" />
                        {file.name}
                      </span>
                      <span className="text-xs text-gray-500 mx-2">
                        {(file.size / 1024 / 1024).toFixed(2)} MB
                      </span>
                      <button
                        type="button"
                        onClick={() => removeFile(index, setAttachments)}
                        className="text-red-500 hover:text-red-700 ml-2"
                      >
                        <FaTrash className="w-4 h-4" />
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div>
              <label className="text-sm font-medium text-gray-700 mb-2 flex">
                Lampiran Nota<p className="ml-[2px] text-red-500">*</p>
                <span className="text-xs text-gray-500 ml-2">
                  (Maksimal 5 file, Max 2MB setelah kompresi)
                </span>
              </label>
              <div className="border-2 border-dashed border-gray-300 rounded-lg p-4">
                <input
                  type="file"
                  id="nota-upload"
                  multiple
                  accept="image/*"
                  onChange={handleNotaUpload}
                  className="hidden"
                  required
                  disabled={isCompressingNota}
                />
                <label
                  htmlFor="nota-upload"
                  className={`cursor-pointer flex flex-col items-center ${isCompressingNota ? 'opacity-50 cursor-not-allowed' : ''}`}
                >
                  <FaUpload className="w-6 h-6 text-gray-400 mb-2" />
                  <span className="text-sm text-gray-600">
                    {isCompressingNota ? 'Mengompresi foto...' : 'Upload Lampiran Nota'}
                  </span>
                  <span className="text-xs text-gray-400">
                    Format: JPG, PNG (Max 2MB setelah kompresi)
                  </span>
                  {notaFiles.length > 0 && (
                    <div className="mt-2 text-sm text-green-600 font-medium">
                      {notaFiles.length} file terupload
                    </div>
                  )}
                </label>
              </div>
              {notaFiles.length > 0 && (
                <div className="mt-3 space-y-2">
                  {notaFiles.map((file, index) => (
                    <div
                      key={index}
                      className="flex items-center justify-between bg-gray-50 p-2 rounded text-sm"
                    >
                      <span className="text-gray-700 truncate flex-1">
                        <FaFileAlt className="inline mr-1 text-gray-500" />
                        {file.name}
                      </span>
                      <span className="text-xs text-gray-500 mx-2">
                        {(file.size / 1024 / 1024).toFixed(2)} MB
                      </span>
                      <button
                        type="button"
                        onClick={() => removeFile(index, setNotaFiles)}
                        className="text-red-500 hover:text-red-700 ml-2"
                      >
                        <FaTrash className="w-4 h-4" />
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div className="flex justify-end space-x-4">
              <button
                type="submit"
                disabled={submitting}
                className="bg-[#2671D9] hover:bg-[#1F5AAD] text-white text-sm font-semibold px-4 py-2 cursor-pointer rounded-lg flex items-center justify-center disabled:bg-gray-400 disabled:cursor-not-allowed"
              >
                <FaSave className="mr-2" />
                {submitting ? "Menyimpan..." : "Simpan"}
              </button>
              <button
                type="button"
                onClick={() => navigate("/wallet/history")}
                className="bg-gray-500 hover:bg-gray-700 text-white text-sm font-semibold px-4 py-2 cursor-pointer rounded-lg flex items-center justify-center"
              >
                Batal
              </button>
            </div>
          </form>
        </div>
      </div>
    </Layout>
  );
};

export default WalletForm;
