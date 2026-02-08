import React, { useState, useEffect, useCallback } from "react";
import { apiUrl } from "../utils/apiBase";
import { useNavigate, useParams } from "react-router-dom";
import { FaArrowLeft } from "react-icons/fa";
import { useSelector } from "react-redux";
import Layout from "./Layout";

const DetailPerjalanan = ({ onClose }) => {
  const { id } = useParams();
  const driverId = id;
  const navigate = useNavigate();
  const { role } = useSelector((state) => state.auth);
  const [driverData, setDriverData] = useState(null);
  const [trips, setTrips] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  const fetchDriverData = useCallback(async () => {
    try {
      setLoading(true);
      const response = await fetch(apiUrl(`/users/drivers/${driverId}`), {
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
  }, [driverId]);

  const fetchTrips = useCallback(async () => {
    try {
      const response = await fetch(apiUrl(`/users/drivers/${driverId}/trips`), {
        credentials: "include",
      });
      if (!response.ok) {
        throw new Error("Gagal mengambil data perjalanan");
      }
      const data = await response.json();
      setTrips(data || []);
    } catch (err) {
      console.error("Error fetching trips:", err);
      setTrips([]);
    }
  }, [driverId]);

  useEffect(() => {
    // Check if user is Admin
    const isAdmin = role === "Superadmin" || role === "Human Resource Development" || role === "Administrator";
    if (isAdmin) {
      fetchDriverData();
      fetchTrips();
    }
  }, [role, fetchDriverData, fetchTrips]);

  const handleBack = () => {
    if (onClose) {
      onClose();
    } else {
      navigate("/pengemudi/data");
    }
  };

  const formatDate = (dateString) => {
    if (!dateString) return "-";
    try {
      const date = new Date(dateString);
      return date.toLocaleDateString("id-ID", {
        day: "numeric",
        month: "long",
        year: "numeric",
      }) + " (" + date.toLocaleTimeString("id-ID", {
        hour: "2-digit",
        minute: "2-digit",
      }) + ")";
    } catch (e) {
      return dateString;
    }
  };

  // Check if user is Admin
  const isAdmin = role === "Superadmin" || role === "Human Resource Development" || role === "Administrator";

  if (!isAdmin) {
    return (
      <Layout>
        <div className="bg-white rounded-[8px] min-h-screen flex items-center justify-center">
          <div className="text-center">
            <h1 className="text-2xl font-bold text-gray-800 mb-4">Akses Ditolak</h1>
            <p className="text-gray-600">Halaman ini hanya dapat diakses oleh Admin.</p>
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
            <p className="mt-2 text-gray-600">Memuat data perjalanan...</p>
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
                Detail Perjalanan
              </h1>
            </div>
            <h1 className="text-[#9C9C9C] mt-1">Rekap Perjalanan Pengemudi</h1>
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

        <div className="p-4 sm:p-6">
          {/* Main Content Area - Driver Info and Trips List */}
          <div className="w-full min-w-0">
            {/* Driver Info */}
            <div className="mb-6">
              <h2 className="text-lg font-semibold text-gray-800 mb-4">Informasi Pengemudi</h2>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-x-4 sm:gap-x-8 lg:gap-x-12 gap-y-4 sm:gap-y-6">
                {/* NIK */}
                <div className="flex flex-col sm:flex-row border-b border-gray-300 pb-2 gap-1 sm:gap-0">
                  <label className="block text-[#6B7FBD] text-sm font-semibold w-full sm:w-32 lg:w-32 flex-shrink-0">
                    NIK
                  </label>
                  <p className="text-gray-800 font-medium sm:ml-4 lg:ml-6 break-words flex-1">
                    {driverData.nip || "-"}
                  </p>
                </div>
                {/* Nama */}
                <div className="flex flex-col sm:flex-row border-b border-gray-300 pb-2 gap-1 sm:gap-0">
                  <label className="block text-[#6B7FBD] text-sm font-semibold w-full sm:w-32 lg:w-32 flex-shrink-0">
                    Nama
                  </label>
                  <p className="text-gray-800 font-medium sm:ml-4 lg:ml-6 break-words flex-1">
                    {driverData.name || "-"}
                  </p>
                </div>
                {/* Email */}
                <div className="flex flex-col sm:flex-row border-b border-gray-300 pb-2 gap-1 sm:gap-0">
                  <label className="block text-[#6B7FBD] text-sm font-semibold w-full sm:w-32 lg:w-32 flex-shrink-0">
                    Email
                  </label>
                  <p className="text-gray-800 font-medium sm:ml-4 lg:ml-6 break-words flex-1">
                    {driverData.email || "-"}
                  </p>
                </div>
                {/* No Telp */}
                <div className="flex flex-col sm:flex-row border-b border-gray-300 pb-2 gap-1 sm:gap-0">
                  <label className="block text-[#6B7FBD] text-sm font-semibold w-full sm:w-32 lg:w-32 flex-shrink-0">
                    No Telp
                  </label>
                  <p className="text-gray-800 font-medium sm:ml-4 lg:ml-6 break-words flex-1">
                    {driverData.no_hp || "-"}
                  </p>
                </div>
              </div>
            </div>

            {/* Trips List */}
            <div>
              <h2 className="text-lg font-semibold text-gray-800 mb-4">
                Rekap Perjalanan ({trips.length} perjalanan)
              </h2>
              {trips.length === 0 ? (
                <div className="text-center py-8 text-gray-500 border border-gray-200 rounded-md">
                  Belum ada perjalanan
                </div>
              ) : (
                <div className="overflow-x-auto rounded-lg border border-gray-200">
                  <table className="w-full bg-white">
                    <thead>
                      <tr className="bg-gray-100">
                        <th className="py-3 px-4 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                          NO
                        </th>
                        <th className="py-3 px-4 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                          TUJUAN
                        </th>
                        <th className="py-3 px-4 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                          KEPERLUAN
                        </th>
                        <th className="py-3 px-4 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                          TANGGAL PINJAM
                        </th>
                        <th className="py-3 px-4 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                          TANGGAL KEMBALI
                        </th>
                      </tr>
                    </thead>
                    <tbody className="bg-white divide-y divide-gray-200">
                      {trips.map((trip, index) => (
                        <tr key={trip.uuid || index} className="hover:bg-gray-50">
                          <td className="py-3 px-4 whitespace-nowrap text-sm text-gray-900">
                            {index + 1}
                          </td>
                          <td className="py-3 px-4 text-sm text-gray-900">
                            {trip.destination || "-"}
                          </td>
                          <td className="py-3 px-4 text-sm text-gray-900">
                            {trip.purpose || "-"}
                          </td>
                          <td className="py-3 px-4 whitespace-nowrap text-sm text-gray-900">
                            {trip.borrowed_at
                              ? formatDate(trip.borrowed_at)
                              : trip.borrowed_at_plan
                              ? formatDate(trip.borrowed_at_plan)
                              : "-"}
                          </td>
                          <td className="py-3 px-4 whitespace-nowrap text-sm text-gray-900">
                            {trip.returned_at
                              ? formatDate(trip.returned_at)
                              : trip.returned_at_plan
                              ? formatDate(trip.returned_at_plan)
                              : "-"}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          </div>
        </div>
      </div>
    </Layout>
  );
};

export default DetailPerjalanan;
