import React, { useState, useEffect } from "react";
import { useParams } from "react-router-dom";
import { apiUrl } from "../utils/apiBase";
import { formatDateIndonesia, formatDateTimeIndonesiaFull } from "../utils/dateFormat";

const VerifyPengajuan = () => {
  const { id } = useParams();
  const [pengajuanData, setPengajuanData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  useEffect(() => {
    const fetchPengajuan = async () => {
      try {
        setLoading(true);
        setError(null);
        
        const response = await fetch(apiUrl(`/verify/pengajuan/${id}`), {
          credentials: "include",
        });

        if (!response.ok) {
          if (response.status === 404) {
            throw new Error("Pengajuan tidak ditemukan");
          }
          throw new Error("Gagal mengambil data pengajuan");
        }

        const result = await response.json();
        if (result.success && result.data) {
          // Ensure passengers is always an array
          const data = {
            ...result.data,
            passengers: Array.isArray(result.data.passengers) 
              ? result.data.passengers 
              : (result.data.passengers ? [result.data.passengers] : [])
          };
          setPengajuanData(data);
        } else {
          throw new Error(result.msg || "Data tidak valid");
        }
      } catch (err) {
        setError(err.message);
        console.error("Error fetching pengajuan:", err);
      } finally {
        setLoading(false);
      }
    };

    if (id) {
      fetchPengajuan();
    }
  }, [id]);

  if (loading) {
    return (
      <div className="min-h-screen bg-gray-100 flex items-center justify-center">
        <div className="text-center">
          <div className="inline-block animate-spin rounded-full h-12 w-12 border-b-2 border-[#39AD1F]"></div>
          <p className="mt-4 text-gray-600">Memverifikasi pengajuan...</p>
        </div>
      </div>
    );
  }

  if (error) {
    return (
      <div className="min-h-screen bg-gray-100 flex items-center justify-center p-4">
        <div className="bg-white rounded-lg shadow-lg p-8 max-w-md w-full text-center">
          <div className="text-red-500 text-5xl mb-4">✕</div>
          <h1 className="text-2xl font-bold text-gray-800 mb-2">Verifikasi Gagal</h1>
          <p className="text-gray-600 mb-6">{error}</p>
          <p className="text-sm text-gray-500">Pastikan QR code atau UUID yang Anda scan valid.</p>
        </div>
      </div>
    );
  }

  if (!pengajuanData) {
    return (
      <div className="min-h-screen bg-gray-100 flex items-center justify-center">
        <div className="text-center text-gray-600">Data pengajuan tidak ditemukan</div>
      </div>
    );
  }

  const getStatusColor = (status) => {
    const colors = {
      pending: "bg-yellow-100 text-yellow-800",
      approved: "bg-green-100 text-green-800",
      rejected: "bg-red-100 text-red-800",
      borrowed: "bg-blue-100 text-blue-800",
      returned: "bg-gray-100 text-gray-800",
    };
    return colors[status] || "bg-gray-100 text-gray-800";
  };

  const getStatusLabel = (status) => {
    const labels = {
      pending: "Menunggu Persetujuan",
      approved: "Disetujui",
      rejected: "Ditolak",
      borrowed: "Sedang Digunakan",
      returned: "Sudah Dikembalikan",
    };
    return labels[status] || status;
  };

  return (
    <div className="min-h-screen bg-gray-100 py-8 px-4">
      <div className="max-w-4xl mx-auto">
        {/* Header */}
        <div className="bg-white rounded-lg shadow-lg p-6 mb-6">
          <div className="flex items-center justify-between">
            <div>
              <h1 className="text-2xl font-bold text-gray-800 mb-2">
                Verifikasi Pengajuan Peminjaman Kendaraan
              </h1>
              <p className="text-gray-600">Detail pengajuan berdasarkan QR code</p>
            </div>
            <div className={`px-4 py-2 rounded-full text-sm font-semibold ${getStatusColor(pengajuanData.status)}`}>
              {getStatusLabel(pengajuanData.status)}
            </div>
          </div>
        </div>

        {/* Content */}
        <div className="bg-white rounded-lg shadow-lg p-6">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            {/* Kolom Kiri */}
            <div className="space-y-4">
              <div>
                <h2 className="text-lg font-semibold text-gray-800 mb-4">Informasi Pengajuan</h2>
                
                <div className="space-y-3">
                  <div>
                    <label className="block text-sm font-medium text-gray-600">UUID</label>
                    <p className="mt-1 text-sm text-gray-800 font-mono">{pengajuanData.uuid}</p>
                  </div>

                  <div>
                    <label className="block text-sm font-medium text-gray-600">Tanggal Pengajuan</label>
                    <p className="mt-1 text-sm text-gray-800">
                      {pengajuanData.created_at
                        ? formatDateIndonesia(pengajuanData.created_at)
                        : "-"}
                    </p>
                  </div>

                  <div>
                    <label className="block text-sm font-medium text-gray-600">Tujuan Perjalanan</label>
                    <p className="mt-1 text-sm text-gray-800">{pengajuanData.destination || "-"}</p>
                  </div>

                  <div>
                    <label className="block text-sm font-medium text-gray-600">Keperluan</label>
                    <p className="mt-1 text-sm text-gray-800">{pengajuanData.purpose || "-"}</p>
                  </div>
                </div>
              </div>
            </div>

            {/* Kolom Kanan */}
            <div className="space-y-4">
              <div>
                <h2 className="text-lg font-semibold text-gray-800 mb-4">Informasi Peminjam</h2>
                
                <div className="space-y-3">
                  {pengajuanData.user && typeof pengajuanData.user === 'object' && (
                    <>
                      <div>
                        <label className="block text-sm font-medium text-gray-600">Nama Peminjam</label>
                        <p className="mt-1 text-sm text-gray-800">{pengajuanData.user?.name || pengajuanData.user?.nama || "-"}</p>
                      </div>
                      <div>
                        <label className="block text-sm font-medium text-gray-600">NIP</label>
                        <p className="mt-1 text-sm text-gray-800">{pengajuanData.user?.nip || "-"}</p>
                      </div>
                      <div>
                        <label className="block text-sm font-medium text-gray-600">Email</label>
                        <p className="mt-1 text-sm text-gray-800">{pengajuanData.user?.email || "-"}</p>
                      </div>
                    </>
                  )}

                  {pengajuanData.driver && typeof pengajuanData.driver === 'object' && (
                    <div>
                      <label className="block text-sm font-medium text-gray-600">Pengendara (Driver)</label>
                      <p className="mt-1 text-sm text-gray-800">{pengajuanData.driver?.name || pengajuanData.driver?.nama || "-"}</p>
                    </div>
                  )}
                </div>
              </div>
            </div>
          </div>

          {/* Informasi Kendaraan */}
          {pengajuanData.mobil && typeof pengajuanData.mobil === 'object' && (
            <div className="mt-6 pt-6 border-t border-gray-200">
              <h2 className="text-lg font-semibold text-gray-800 mb-4">Informasi Kendaraan</h2>
              <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                <div>
                  <label className="block text-sm font-medium text-gray-600">Nama Kendaraan</label>
                  <p className="mt-1 text-sm text-gray-800">{pengajuanData.mobil?.nama || "-"}</p>
                </div>
                <div>
                  <label className="block text-sm font-medium text-gray-600">Merk</label>
                  <p className="mt-1 text-sm text-gray-800">{pengajuanData.mobil?.merk || "-"}</p>
                </div>
                <div>
                  <label className="block text-sm font-medium text-gray-600">Nomor Polisi</label>
                  <p className="mt-1 text-sm text-gray-800 font-semibold">{pengajuanData.mobil?.no_polisi || "-"}</p>
                </div>
              </div>
            </div>
          )}

          {/* Jadwal Penggunaan */}
          <div className="mt-6 pt-6 border-t border-gray-200">
            <h2 className="text-lg font-semibold text-gray-800 mb-4">Jadwal Penggunaan</h2>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div>
                <label className="block text-sm font-medium text-gray-600">Waktu Pengambilan (Rencana)</label>
                <p className="mt-1 text-sm text-gray-800">
                  {pengajuanData.borrowed_at_plan
                    ? formatDateTimeIndonesiaFull(pengajuanData.borrowed_at_plan)
                    : "-"}
                </p>
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-600">Waktu Pengambilan (Aktual)</label>
                <p className="mt-1 text-sm text-gray-800">
                  {pengajuanData.borrowed_at
                    ? formatDateTimeIndonesiaFull(pengajuanData.borrowed_at)
                    : "-"}
                </p>
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-600">Waktu Pengembalian (Rencana)</label>
                <p className="mt-1 text-sm text-gray-800">
                  {pengajuanData.returned_at_plan
                    ? formatDateTimeIndonesiaFull(pengajuanData.returned_at_plan)
                    : "-"}
                </p>
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-600">Waktu Pengembalian (Aktual)</label>
                <p className="mt-1 text-sm text-gray-800">
                  {pengajuanData.returned_at
                    ? formatDateTimeIndonesiaFull(pengajuanData.returned_at)
                    : "-"}
                </p>
              </div>
            </div>
          </div>

          {/* Passengers */}
          {pengajuanData.passengers && Array.isArray(pengajuanData.passengers) && pengajuanData.passengers.length > 0 && (
            <div className="mt-6 pt-6 border-t border-gray-200">
              <h2 className="text-lg font-semibold text-gray-800 mb-4">Penumpang</h2>
              <ul className="list-disc list-inside space-y-1">
                {pengajuanData.passengers.map((passenger, index) => {
                  // Handle if passenger is an object or string
                  const passengerName = typeof passenger === 'string' 
                    ? passenger 
                    : (passenger?.name || passenger?.nama || JSON.stringify(passenger));
                  return (
                    <li key={index} className="text-sm text-gray-800">{passengerName}</li>
                  );
                })}
              </ul>
            </div>
          )}

          {/* Verified Badge */}
          <div className="mt-6 pt-6 border-t border-gray-200 text-center">
            <div className="inline-flex items-center px-4 py-2 bg-green-100 rounded-full">
              <svg className="w-5 h-5 text-green-600 mr-2" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 12l2 2 4-4m6 2a9 9 0 11-18 0 9 9 0 0118 0z" />
              </svg>
              <span className="text-sm font-semibold text-green-800">Dokumen Terverifikasi</span>
            </div>
            <p className="mt-2 text-xs text-gray-500">
              Dokumen ini telah diverifikasi melalui QR code pada {new Date().toLocaleString('id-ID')}
            </p>
          </div>
        </div>
      </div>
    </div>
  );
};

export default VerifyPengajuan;
