import React, { useState, useEffect, useCallback } from "react";
import { apiUrl, API_BASE } from "../utils/apiBase";
import { useParams, useNavigate } from "react-router-dom";
import { useSelector } from "react-redux";
import { hasPermission } from "../utils/permissions";
import Layout from "./Layout";
import { getDriverStatusStyle, getDriverStatusText } from "../utils/driverStatus";
import { FaArrowLeft, FaEdit } from "react-icons/fa";

const DetailPengemudi = () => {
  const { id } = useParams();
  const navigate = useNavigate();
  const { permissions, role } = useSelector((state) => state.auth);
  const [driverData, setDriverData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);


  const fetchDriverData = useCallback(async () => {
    try {
      setLoading(true);
      const response = await fetch(apiUrl(`/users/${id}`), {
        credentials: "include",
      });
      if (!response.ok) {
        if (response.status === 404) {
          throw new Error("Pengemudi tidak ditemukan");
        } else {
          throw new Error("Gagal mengambil data pengemudi");
        }
      }
      const data = await response.json();
      setDriverData(data);
    } catch (err) {
      setError(err.message);
      console.error("Error fetching driver data:", err);
    } finally {
      setLoading(false);
    }
  }, [id]);

  useEffect(() => {
    if (hasPermission(permissions, 'view drivers', role)) {
      fetchDriverData();
    }
  }, [fetchDriverData, permissions, role]);

  const handleEdit = () => {
    navigate(`/users/edit/${id}`);
  };

  const handleBack = () => {
    // Navigate back based on user role
    if (role === 'Driver' || role === 'Pengemudi') {
      navigate("/pengemudi");
    } else {
      navigate("/dashboardpengemudi");
    }
  };


  if (!hasPermission(permissions, 'view drivers', role)) {
    return (
      <Layout>
        <div className="bg-white rounded-[8px] min-h-screen flex items-center justify-center">
          <div className="text-center">
            <h1 className="text-2xl font-bold text-gray-800 mb-4">Akses Ditolak</h1>
            <p className="text-gray-600">Anda tidak memiliki izin untuk melihat data pengemudi.</p>
          </div>
        </div>
      </Layout>
    );
  }

  if (loading) {
    return (
      <Layout>
        <div className="bg-white rounded-[8px] min-h-screen p-6">
          <div className="text-center py-8">
            <div className="inline-block animate-spin rounded-full h-8 w-8 border-b-2 border-[#2671D9]"></div>
            <p className="mt-2 text-gray-600">Memuat data pengemudi...</p>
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

  if (!driverData) {
    return (
      <Layout>
        <div className="bg-white rounded-[8px] min-h-screen p-6">
          <div className="text-center py-8 text-gray-500">
            Data pengemudi tidak ditemukan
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
                Detail Pengemudi
              </h1>
            </div>
            <h1 className="text-[#9C9C9C] mt-1">Detail Pengemudi</h1>
          </div>
          <div className="flex space-x-3">
            {/* Action buttons - hanya untuk role yang bisa edit, kecuali Kordinator Mobil */}
            {role !== 'Cars Coordinator' && hasPermission(permissions, 'edit user', role) && (
              <button
                onClick={handleEdit}
                className="flex items-center bg-[#FF9800] hover:bg-[#F57C00] text-white font-bold text-xs px-2 rounded focus:outline-none focus:shadow-outline cursor-pointer"
              >
                <FaEdit className="mr-2" />
                Edit
              </button>
            )}
            <button
              onClick={handleBack}
              className="flex items-center bg-[#2671D9] hover:bg-[#1F5AAD] text-white font-bold py-2 px-2 text-xs rounded focus:outline-none focus:shadow-outline cursor-pointer"
            >
              <FaArrowLeft className="mr-2" />
              Kembali
            </button>
          </div>
        </div>

        <div className="p-4 sm:p-6 flex flex-col lg:flex-row lg:space-x-6 space-y-6 lg:space-y-0">
          {/* Sidebar with Photo and Tab */}
          <div className="w-full lg:w-[230px] flex flex-col">
            {/* Photo Section */}
            <div className="border border-gray-200 rounded-md p-4 mb-4">
              <div className="relative w-[120px] h-[120px] sm:w-[150px] sm:h-[150px] mx-auto mb-3">
                {driverData.url ? (
                  <img
                    src={driverData.url}
                    alt={driverData.name}
                    className="w-full h-full object-cover object-center rounded"
                  />
                ) : (
                  <div className="w-full h-full bg-[#5D4E6D] rounded flex items-center justify-center text-white font-bold text-3xl sm:text-5xl">
                    {driverData.name
                      ? driverData.name.charAt(0).toUpperCase()
                      : "P"}
                  </div>
                )}
              </div>
            </div>

            {/* Tab Menu */}
            <div className="border border-gray-200 rounded-md overflow-hidden">
              <div className="bg-[#2671D9] text-white font-semibold py-3 px-4 cursor-pointer">
                Biodata
              </div>
            </div>
          </div>

          {/* Main Content Area - Biodata */}
          <div className="flex-1">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-x-8 lg:gap-x-16 gap-y-4 sm:gap-y-6">
              {/* NIP */}
              <div className="flex border-b border-gray-300 pb-2">
                <label className="block text-[#6B7FBD] text-sm font-semibold">
                  NIP
                </label>
                <p className="text-gray-800 font-medium ml-24">
                  {driverData.nip || "-"}
                </p>
              </div>
              {/* Jabatan */}
              <div className="flex border-b border-gray-300 pb-2">
                <label className="block text-[#6B7FBD] text-sm font-semibold">
                  Jabatan
                </label>
                <p className="text-gray-800 font-medium ml-20">
                  {driverData.role?.name || driverData.role || "-"}
                </p>
              </div>

              {/* Nama */}
              <div className="flex border-b border-gray-300 pb-2">
                <label className="block text-[#6B7FBD] text-sm font-semibold">
                  Nama
                </label>
                <p className="text-gray-800 font-medium ml-20">
                  {driverData.name || "-"}
                </p>
              </div>

              {/* Email */}
              <div className="flex border-b border-gray-300 pb-2">
                <label className="block text-[#6B7FBD] text-sm font-semibold">
                  Email
                </label>
                <p className="text-gray-800 font-medium ml-23">
                  {driverData.email || "-"}
                </p>
              </div>

              {/* No HP */}
              <div className="flex border-b border-gray-300 pb-2">
                <label className="block text-[#6B7FBD] text-sm font-semibold">
                  No HP
                </label>
                <p className="text-gray-800 font-medium ml-20">
                  {driverData.no_hp || "-"}
                </p>
              </div>

              {/* Alamat */}
              <div className="flex border-b border-gray-300 pb-2">
                <label className="block text-[#6B7FBD] text-sm font-semibold">
                  Alamat
                </label>
                <p className="text-gray-800 font-medium ml-20">
                  {driverData.alamat || "-"}
                </p>
              </div>

              {/* Status */}
              <div className="flex border-b border-gray-300 pb-2">
                <label className="block text-[#6B7FBD] text-sm font-semibold">
                  Status
                </label>
                <span className={`px-2 py-1 rounded-full text-xs font-semibold border ml-20 ${getDriverStatusStyle(driverData.status)}`}>
                  {getDriverStatusText(driverData.status)}
                </span>
              </div>
            </div>
          </div>
        </div>
      </div>

    </Layout>
  );
};

export default DetailPengemudi;
