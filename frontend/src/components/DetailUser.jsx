import React, { useState, useEffect, useCallback } from "react";
import { apiUrl, API_BASE } from "../utils/apiBase";
import { useNavigate, useParams } from "react-router-dom";
import { FaEdit, FaArrowLeft } from "react-icons/fa";
import { useSelector } from "react-redux";
import { hasPermission } from "../utils/permissions";
import { getSimplifiedDriverStatus } from "../utils/driverStatus";
import Layout from "../pages/Layout";

const DetailUser = ({ onClose }) => {
  const { id } = useParams();
  const userId = id;
  const navigate = useNavigate();
  const { permissions, role } = useSelector((state) => state.auth);
  const [userData, setUserData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  const fetchUserData = useCallback(async () => {
    try {
      setLoading(true);
      const response = await fetch(apiUrl(`/users/${userId}`), {
        credentials: "include",
      });
      if (!response.ok) {
        if (response.status === 404) {
          throw new Error("Pengguna tidak ditemukan");
        } else {
          throw new Error("Gagal mengambil data pengguna");
        }
      }
      const data = await response.json();
      setUserData(data);
    } catch (err) {
      setError(err.message);
      console.error("Error fetching user data:", err);
    } finally {
      setLoading(false);
    }
  }, [userId]);

  useEffect(() => {
    fetchUserData();
  }, [fetchUserData]);

  const handleEdit = () => {
    // Navigate to edit user page
    navigate(`/users/edit/${userId}`);
  };

  const handleBack = () => {
    if (onClose) {
      onClose();
    } else {
      navigate("/users");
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

  if (!userData) {
    return (
      <Layout>
        <div className="bg-white rounded-[8px] min-h-screen p-6">
          <div className="text-center py-8 text-gray-500">
            Data pengguna tidak ditemukan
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
                Detail Pengguna
              </h1>
            </div>
            <h1 className="text-[#9C9C9C] mt-1">Detail Pengguna</h1>
          </div>
          <div className="flex space-x-3">
            {hasPermission(permissions, 'edit user', role) && (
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

        <div className="p-4 sm:p-6 flex flex-col lg:flex-row gap-6 lg:gap-8">
          {/* Sidebar with Photo and Tab */}
          <div className="w-full lg:w-[230px] flex flex-col items-center lg:items-start">
            {/* Photo Section */}
            <div className="border border-gray-200 rounded-md p-4 w-full max-w-[300px] lg:max-w-none mb-4">
              <div className="relative w-full max-w-[200px] mx-auto aspect-square">
                {userData.url ? (
                  <img
                    src={userData.url}
                    alt={userData.name}
                    className="w-full h-full object-cover object-center rounded"
                  />
                ) : (
                  <div className="w-full h-full bg-[#5D4E6D] rounded flex items-center justify-center text-white font-bold text-4xl sm:text-5xl">
                    {userData.name
                      ? userData.name.charAt(0).toUpperCase()
                      : "U"}
                  </div>
                )}
              </div>
            </div>

            {/* Tab Menu */}
            <div className="border border-gray-200 rounded-md overflow-hidden w-full">
              <div className="bg-[#2671D9] text-white font-semibold py-3 px-4 cursor-pointer text-center">
                Biodata
              </div>
            </div>
          </div>

          {/* Main Content Area - Biodata */}
          <div className="flex-1 w-full min-w-0">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-x-4 sm:gap-x-8 lg:gap-x-12 gap-y-4 sm:gap-y-6">
              {/* NIK */}
              <div className="flex flex-col sm:flex-row border-b border-gray-300 pb-2 gap-1 sm:gap-0">
                <label className="block text-[#6B7FBD] text-sm font-semibold w-full sm:w-32 lg:w-32 flex-shrink-0">
                  NIK
                </label>
                <p className="text-gray-800 font-medium sm:ml-4 lg:ml-6 break-words flex-1">
                  {userData.nip || "-"}
                </p>
              </div>
              {/* Jalur Pendaftaran (mapped to Role) */}
              <div className="flex flex-col sm:flex-row border-b border-gray-300 pb-2 gap-1 sm:gap-0">
                <label className="block text-[#6B7FBD] text-sm font-semibold w-full sm:w-32 lg:w-32 flex-shrink-0">
                  Jabatan
                </label>
                <p className="text-gray-800 font-medium sm:ml-4 lg:ml-6 break-words flex-1">
                  {userData.role?.name || userData.role || "-"}
                </p>
              </div>

              {/* Nama */}
              <div className="flex flex-col sm:flex-row border-b border-gray-300 pb-2 gap-1 sm:gap-0">
                <label className="block text-[#6B7FBD] text-sm font-semibold w-full sm:w-32 lg:w-32 flex-shrink-0">
                  Nama
                </label>
                <p className="text-gray-800 font-medium sm:ml-4 lg:ml-6 break-words flex-1">
                  {userData.name || "-"}
                </p>
              </div>

              {/* Email */}
              <div className="flex flex-col sm:flex-row border-b border-gray-300 pb-2 gap-1 sm:gap-0">
                <label className="block text-[#6B7FBD] text-sm font-semibold w-full sm:w-32 lg:w-32 flex-shrink-0">
                  Email
                </label>
                <p className="text-gray-800 font-medium sm:ml-4 lg:ml-6 break-words flex-1">
                  {userData.email || "-"}
                </p>
              </div>

              {/* No Telp */}
              <div className="flex flex-col sm:flex-row border-b border-gray-300 pb-2 gap-1 sm:gap-0">
                <label className="block text-[#6B7FBD] text-sm font-semibold w-full sm:w-32 lg:w-32 flex-shrink-0">
                  No Telp
                </label>
                <p className="text-gray-800 font-medium sm:ml-4 lg:ml-6 break-words flex-1">
                  {userData.no_hp || "-"}
                </p>
              </div>

              {/* Alamat */}
              <div className="flex flex-col sm:flex-row border-b border-gray-300 pb-2 gap-1 sm:gap-0">
                <label className="block text-[#6B7FBD] text-sm font-semibold w-full sm:w-32 lg:w-32 flex-shrink-0">
                  Alamat
                </label>
                <p className="text-gray-800 font-medium sm:ml-4 lg:ml-6 break-words flex-1">
                  {userData.alamat || "-"}
                </p>
              </div>

              {/* Status */}
              <div className="flex flex-col sm:flex-row border-b border-gray-300 pb-2 gap-1 sm:gap-0">
                <label className="block text-[#6B7FBD] text-sm font-semibold w-full sm:w-32 lg:w-32 flex-shrink-0">
                  Status
                </label>
                <span className={`px-2 py-1 rounded-full text-xs font-semibold sm:ml-4 lg:ml-6 inline-block w-fit ${
                  userData.status?.toLowerCase() === "available" || userData.status?.toLowerCase() === "active" || userData.status?.toLowerCase() === "aktif"
                    ? "bg-[#E2FCF3] border border-[#8ADFC3] text-[#0EA976]"
                    : userData.status?.toLowerCase() === "on_trip" || userData.status?.toLowerCase() === "on trip"
                    ? "bg-[#FFE5E6] border border-[#FD8A8A] text-[#FF5656]"
                    : userData.status?.toLowerCase() === "busy"
                    ? "bg-[#FFF3E6] border border-[#FFD6AD] text-[#FF8000]"
                    : userData.status?.toLowerCase() === "off_duty" || userData.status?.toLowerCase() === "off duty" || userData.status?.toLowerCase() === "inactive"
                    ? "bg-[#FFE5E6] border border-[#FD8A8A] text-[#FF5656]"
                    : "bg-gray-100 text-gray-800"
                }`}>
                  {(() => {
                    const statusInfo = getSimplifiedDriverStatus(userData.status);
                    return statusInfo.text;
                  })()}
                </span>
              </div>
            </div>
          </div>
        </div>
      </div>
    </Layout>
  );
};

export default DetailUser;
