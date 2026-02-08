import React, { useEffect, useState } from "react";
import { apiUrl, API_BASE } from "../utils/apiBase";
import { useLocation, useNavigate, useParams } from "react-router-dom";
import { useSelector } from "react-redux";
import {
  FaArrowLeft,
  FaImage,
  FaFileAlt,
  FaDownload,
  FaEye,
  FaWallet,
  FaMoneyBillWave,
  FaUser,
} from "react-icons/fa";
import Layout from "./Layout";
import { formatDateTimeIndonesiaFull } from "../utils/dateFormat";

const DetailWalletPengeluaran = () => {
  const { uuid } = useParams();
  const location = useLocation();
  const navigate = useNavigate();
  const { role } = useSelector((state) => state.auth);

  const [expense, setExpense] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  useEffect(() => {
    const fetchDetail = async () => {
      try {
        setLoading(true);
        setError(null);

        const response = await fetch(
          apiUrl(`/wallet/expense/${uuid}`),
          {
            credentials: "include",
          }
        );

        if (!response.ok) {
          throw new Error("Gagal mengambil detail pengeluaran umum.");
        }

        const result = await response.json();
        if (!result.success) {
          throw new Error(
            result.message || "Gagal mengambil detail pengeluaran umum."
          );
        }

        setExpense(result.data);
      } catch (err) {
        setError(
          err.message || "Terjadi kesalahan saat mengambil detail pengeluaran."
        );
      } finally {
        setLoading(false);
      }
    };

    fetchDetail();
  }, [uuid]);

  const handleBack = () => {
    if (location.state?.from) {
      navigate(location.state.from);
    } else {
      navigate("/wallet/history");
    }
  };

  const formatCurrency = (value) =>
    new Intl.NumberFormat("id-ID", {
      style: "currency",
      currency: "IDR",
      minimumFractionDigits: 0,
    }).format(Number(value || 0));

  const parseFileList = (value) => {
    if (!value) return [];
    if (Array.isArray(value)) return value;
    try {
      const parsed = typeof value === "string" ? JSON.parse(value) : value;
      return Array.isArray(parsed) ? parsed : [];
    } catch {
      return [];
    }
  };

  const attachments = expense?.attachments || {};
  const parsedGeneralA = parseFileList(expense?.attachments_general);
  const parsedGeneralB = parseFileList(attachments.general);
  const generalFiles =
    Array.isArray(parsedGeneralA) && parsedGeneralA.length > 0
      ? parsedGeneralA
      : parsedGeneralB;
  const parsedNotaA = parseFileList(expense?.nota_files);
  const parsedNotaB = parseFileList(attachments.nota);
  const notaFiles =
    Array.isArray(parsedNotaA) && parsedNotaA.length > 0
      ? parsedNotaA
      : parsedNotaB;

  const renderFileCardList = (files, emptyMessage, kind) => {
    if (!files || files.length === 0) {
      return (
        <div className="text-center py-8 text-gray-500 bg-gray-50 rounded-lg">
          <FaEye className="text-3xl mx-auto mb-2 text-gray-400" />
          <p>{emptyMessage}</p>
        </div>
      );
    }

    return (
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        {files.map((file, index) => {
          const isString = typeof file === "string";
          const filename = isString
            ? file
            : file.filename || file.originalname || "";
          const base = API_BASE;
          let fileUrl =
            file.url ||
            (file.path
              ? `${base}${file.path}`
              : `${base}/uploads/wallet/${filename}`);
          const altUrls =
            kind === "nota"
              ? [
                  `${base}/uploads/reimburse/${filename}`,
                  `${base}/uploads/reimburse/nota/${filename}`,
                ]
              : [`${base}/uploads/wallet/${filename}`];
          return (
            <div
              key={fileUrl || `${file.filename}-${index}`}
              className="border border-gray-200 rounded-lg overflow-hidden hover:shadow-md transition-shadow"
            >
              <div className="relative">
                <img
                  src={fileUrl}
                  alt={`lampiran-${index + 1}`}
                  className="w-full h-48 sm:h-40 object-cover cursor-pointer hover:opacity-90 transition-opacity"
                  onClick={() => window.open(fileUrl, "_blank")}
                  onError={(e) => {
                    const retry = Number(e.target.dataset.retry || "0");
                    if (filename && retry < altUrls.length) {
                      e.target.dataset.retry = String(retry + 1);
                      e.target.src = altUrls[retry];
                      return;
                    }
                    e.target.style.display = "none";
                    if (e.target.nextSibling) {
                      e.target.nextSibling.style.display = "flex";
                    }
                  }}
                  loading="lazy"
                />
                <div
                  className="absolute inset-0 bg-gray-100 flex items-center justify-center hidden"
                  style={{ display: "none" }}
                >
                  <div className="text-center">
                    <FaDownload className="text-2xl text-gray-400 mx-auto mb-2" />
                    <p className="text-sm text-gray-500">Klik untuk melihat</p>
                  </div>
                </div>
              </div>
              <div className="p-3 bg-gray-50 flex items-center justify-between">
                <div className="flex items-center space-x-2 flex-1 min-w-0">
                  <FaFileAlt className="text-blue-500 flex-shrink-0" />
                  <span className="text-sm text-gray-600 truncate">
                    {isString ? filename : file.originalname || file.filename}
                  </span>
                </div>
                <button
                  onClick={() => window.open(fileUrl, "_blank")}
                  className="text-blue-500 hover:text-blue-700 p-1 flex-shrink-0 ml-2"
                  title="Buka di tab baru"
                >
                  <FaDownload className="text-sm" />
                </button>
              </div>
            </div>
          );
        })}
      </div>
    );
  };

  const sourceLabel =
    expense?.source_type === "advance"
      ? "Dana Advance"
      : expense?.source_type === "company_wallet"
      ? "Kas Perusahaan"
      : "Uang Pribadi";

  if (loading) {
    return (
      <Layout>
        <div className="bg-white rounded-[8px] min-h-screen p-6 flex items-center justify-center">
          <div className="text-center">
            <div className="inline-block animate-spin rounded-full h-8 w-8 border-b-2 border-[#2671D9]" />
            <p className="mt-2 text-gray-600">Memuat detail pengeluaran...</p>
          </div>
        </div>
      </Layout>
    );
  }

  if (error) {
    return (
      <Layout>
        <div className="bg-white rounded-[8px] min-h-screen p-6 flex flex-col items-center justify-center space-y-4">
          <div className="bg-red-100 border border-red-400 text-red-700 px-4 py-3 rounded text-center max-w-md">
            <h2 className="font-bold text-lg mb-2">Terjadi Kesalahan</h2>
            <p className="text-sm">{error}</p>
          </div>
          <button
            onClick={handleBack}
            className="flex items-center bg-[#2671D9] hover:bg-[#1F5AAD] text-white font-bold py-2 px-4 text-sm rounded focus:outline-none focus:shadow-outline cursor-pointer transition-colors"
          >
            <FaArrowLeft className="mr-2" />
            Kembali
          </button>
        </div>
      </Layout>
    );
  }

  if (!expense) {
    return null;
  }

  return (
    <Layout>
      <div className="bg-white rounded-[8px] min-h-screen">
        <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center p-4 border-b border-[#E5E7E9] gap-4">
          <div className="flex-1">
            <div className="flex">
              <div className="w-[6px] h-[28px] bg-[#1F5AAD]" />
              <h1 className="font-bold text-xl text-[#333333] ml-2">
                Detail Pengeluaran Saldo
              </h1>
            </div>
            <h1 className="text-[#9C9C9C] mt-1">
              Detail Penggunaan Kas Perusahaan / Dana Advance
            </h1>
          </div>
          <button
            onClick={handleBack}
            className="flex items-center bg-[#2671D9] hover:bg-[#1F5AAD] text-white font-bold py-2 px-3 text-xs rounded focus:outline-none focus:shadow-outline cursor-pointer transition-colors"
          >
            <FaArrowLeft className="mr-2" />
            Kembali
          </button>
        </div>

        <div className="p-6">
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 lg:gap-6 mb-6 lg:mb-8">
            <div className="flex flex-col space-y-6">
              <div className="bg-white rounded-lg border border-gray-200 p-4 shadow-sm">
                <h3 className="text-lg font-semibold text-[#1F5AAD] mb-4 flex items-center">
                  <FaImage className="mr-2 text-blue-600" />
                  Lampiran Bukti
                </h3>
                {renderFileCardList(
                  generalFiles,
                  "Tidak ada lampiran bukti",
                  "general"
                )}
              </div>
              <div className="bg-white rounded-lg border border-gray-200 p-4 shadow-sm">
                <h3 className="text-lg font-semibold text-[#1F5AAD] mb-4 flex items-center">
                  <FaFileAlt className="mr-2 text-amber-600" />
                  Lampiran Nota
                </h3>
                {renderFileCardList(
                  notaFiles,
                  "Tidak ada lampiran nota",
                  "nota"
                )}
              </div>
            </div>

            <div className="flex-1">
              <div className="bg-white rounded-lg border border-gray-200 p-4 sm:p-6 shadow-sm">
                <h3 className="text-lg font-semibold text-[#1F5AAD] mb-4 flex items-center">
                  <svg
                    className="w-5 h-5 mr-2"
                    fill="none"
                    stroke="currentColor"
                    viewBox="0 0 24 24"
                  >
                    <path
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      strokeWidth={2}
                      d="M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z"
                    />
                  </svg>
                  Detail Pengeluaran Umum
                </h3>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 mb-4">
                  <div className="bg-blue-50 border border-blue-200 rounded-lg p-4">
                    <div className="flex items-center gap-2 mb-1 text-blue-700 text-sm font-semibold">
                      <FaMoneyBillWave />
                      Jumlah Pengeluaran
                    </div>
                    <p className="text-2xl font-bold text-gray-900">
                      {formatCurrency(expense.amount)}
                    </p>
                  </div>
                  <div className="bg-amber-50 border border-amber-200 rounded-lg p-4">
                    <div className="flex items-center gap-2 mb-1 text-amber-700 text-sm font-semibold">
                      <FaWallet />
                      Sumber Dana
                    </div>
                    <p className="text-base font-semibold text-gray-800">
                      {sourceLabel}
                    </p>
                  </div>
                </div>

                <div className="space-y-4">
                  {role === "Finance" && expense.user && (
                    <div className="flex flex-col sm:flex-row sm:items-center border-b border-gray-200 pb-3 gap-2">
                      <label className="block text-[#6B7FBD] text-sm font-semibold w-full sm:w-40 flex-shrink-0 flex items-center">
                        <FaUser className="mr-2" />
                        User
                      </label>
                      <div className="text-gray-800 font-medium flex-1">
                        <p>
                          {expense.user.name}
                          {expense.user.nip && (
                            <span className="text-gray-500 text-xs ml-2">
                              ({expense.user.nip})
                            </span>
                          )}
                        </p>
                        {(expense.user.role || expense.user.Role?.name) && (
                          <p className="text-gray-500 text-xs mt-1">
                            ({expense.user.role || expense.user.Role?.name})
                          </p>
                        )}
                      </div>
                    </div>
                  )}
                  <div className="flex flex-col sm:flex-row sm:items-center border-b border-gray-200 pb-3 gap-2">
                    <label className="block text-[#6B7FBD] text-sm font-semibold w-full sm:w-40 flex-shrink-0">
                      Kategori
                    </label>
                    <p className="text-gray-800 font-medium flex-1">
                      {expense.category || "-"}
                    </p>
                  </div>
                  <div className="flex flex-col sm:flex-row sm:items-center border-b border-gray-200 pb-3 gap-2">
                    <label className="block text-[#6B7FBD] text-sm font-semibold w-full sm:w-40 flex-shrink-0">
                      Tanggal Pengeluaran
                    </label>
                    <p className="text-gray-800 font-medium flex-1">
                      {expense.created_at
                        ? formatDateTimeIndonesiaFull(expense.created_at)
                        : "-"}
                    </p>
                  </div>
                  <div className="flex flex-col sm:flex-row sm:items-start border-b border-gray-200 pb-3 gap-2">
                    <label className="block text-[#6B7FBD] text-sm font-semibold w-full sm:w-40 flex-shrink-0">
                      Deskripsi
                    </label>
                    <p className="text-gray-800 text-sm flex-1">
                      {expense.description || "-"}
                    </p>
                  </div>
                  {expense.source_type === "advance" && (
                    <div className="flex flex-col sm:flex-row sm:items-center border-b border-gray-200 pb-3 gap-2">
                      <label className="block text-[#6B7FBD] text-sm font-semibold w-full sm:w-40 flex-shrink-0">
                        Advance Terkait
                      </label>
                      <p className="text-gray-800 font-medium flex-1">
                        {expense.advance?.title || "Advance"}
                        <span className="text-xs text-gray-500 ml-2">
                          Sisa:{" "}
                          {formatCurrency(
                            expense.advance?.remaining_amount ||
                              expense.metadata?.advance_balance ||
                              0
                          )}
                        </span>
                      </p>
                    </div>
                  )}
                </div>
              </div>
              <div className="mt-4 border border-gray-200 rounded-lg p-4 shadow-sm">
                <h3 className="text-sm font-semibold text-gray-700 mb-2">
                  Catatan Tambahan
                </h3>
                <p className="text-gray-800 text-sm">
                  {expense.metadata?.notes || "Tidak ada catatan tambahan."}
                </p>
              </div>
            </div>
          </div>
        </div>
      </div>
    </Layout>
  );
};

export default DetailWalletPengeluaran;
