import React, { useState, useEffect, useCallback } from "react";
import { useNavigate, useParams } from "react-router-dom";
import { FaEdit, FaArrowLeft } from "react-icons/fa";
import Layout from "../pages/Layout";
import { apiUrl } from "../utils/apiBase.js";

const DetailMobil = ({ onClose }) => {
  const { id } = useParams();
  const mobilId = id;
  const navigate = useNavigate();
  const [mobilData, setMobilData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  const fetchMobilData = useCallback(async () => {
    try {
      setLoading(true);
      const response = await fetch(apiUrl(`/mobils/${mobilId}`), {
        credentials: "include",
      });
      if (!response.ok) {
        throw new Error("Failed to fetch mobil data");
      }
      const data = await response.json();
      
      console.log('📦 [DetailMobil] Raw data.barang:', data.barang);
      console.log('📦 [DetailMobil] Type of data.barang:', typeof data.barang);
      console.log('📦 [DetailMobil] Is array?', Array.isArray(data.barang));
      
      // Parse and validate barang data
      // Backend should now always return barang as array, but handle edge cases
      let parsedBarang = [];
      if (data.barang) {
        try {
          if (Array.isArray(data.barang)) {
            // Backend should return as array, use directly
            parsedBarang = data.barang;
          } else if (typeof data.barang === 'string') {
            // Fallback: if backend still returns string, parse it
            if (data.barang.trim() !== '' && data.barang !== 'null' && data.barang !== 'undefined') {
              parsedBarang = JSON.parse(data.barang);
            }
          } else if (typeof data.barang === 'object' && data.barang !== null) {
            // If it's a single object, wrap it in array
            parsedBarang = [data.barang];
          }
        } catch (error) {
          console.error('❌ [DetailMobil] Error parsing barang data:', error);
          console.error('❌ [DetailMobil] Raw barang value:', data.barang);
          parsedBarang = [];
        }
      }
      
      // Ensure parsedBarang is an array
      if (!Array.isArray(parsedBarang)) {
        console.warn('⚠️ [DetailMobil] parsedBarang is not an array, converting...');
        parsedBarang = [];
      }
      
      console.log('📦 [DetailMobil] Parsed barang (before normalization):', parsedBarang);
      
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
        // Fallback
        return { nama: "", jumlah: "" };
      }).filter(item => item.nama); // Only filter out items without nama (jumlah can be empty/0)
      
      console.log('📦 [DetailMobil] Final parsed barang:', parsedBarang);
      
      // Set mobilData with parsed barang
      setMobilData({
        ...data,
        barang: parsedBarang
      });
    } catch (err) {
      setError(err.message);
      console.error("Error fetching mobil data:", err);
    } finally {
      setLoading(false);
    }
  }, [mobilId]);

  useEffect(() => {
    fetchMobilData();
  }, [fetchMobilData]);

  const handleEdit = () => {
    navigate(`/mobils/edit/${mobilId}`);
  };

  const handleBack = () => {
    if (onClose) {
      onClose();
    } else {
      navigate("/mobils");
    }
  };

  // Format tanggal Indonesia: "25 Oktober 2025"
  const formatDateIndonesia = (dateString) => {
    if (!dateString) return "-";
    const date = new Date(dateString);
    const months = [
      'Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni',
      'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember'
    ];
    const day = date.getDate();
    const month = months[date.getMonth()];
    const year = date.getFullYear();
    return `${day} ${month} ${year}`;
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

  if (!mobilData) {
    return (
      <Layout>
        <div className="bg-white rounded-[8px] min-h-screen p-6">
          <div className="text-center py-8 text-gray-500">
            Data mobil tidak ditemukan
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
              <h1 className="font-bold text-xl text-[#333333] ml-2">Detail Mobil</h1>
            </div>
            <h1 className="text-[#9C9C9C] mt-1">Detail Mobil</h1>
          </div>
          <div className="flex space-x-3">
            <button
              onClick={handleEdit}
              className="flex items-center bg-[#FF9800] hover:bg-[#F57C00] text-white font-bold text-xs px-2 rounded focus:outline-none focus:shadow-outline cursor-pointer"
            >
              <FaEdit className="mr-2" />
              Edit
            </button>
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
          {/* Sidebar with Photo */}
          <div className="w-full lg:w-[230px] flex flex-col items-center lg:items-start">
            <div className="border border-gray-200 rounded-md p-4 w-full max-w-[300px] lg:max-w-none">
              <div className="relative w-full mx-auto">
                {mobilData.url ? (
                  <img
                    src={mobilData.url}
                    alt={mobilData.nama}
                    className="w-full h-auto object-contain rounded max-h-[300px] lg:max-h-none"
                  />
                ) : (
                  <div className="w-full max-w-[200px] mx-auto aspect-square bg-[#5D4E6D] rounded flex items-center justify-center text-white font-bold text-4xl sm:text-5xl">
                    {mobilData.nama ? mobilData.nama.charAt(0).toUpperCase() : "M"}
                  </div>
                )}
              </div>
            </div>
          </div>

          {/* Main Content Area - Details */}
          <div className="flex-1 w-full min-w-0">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-x-4 sm:gap-x-8 lg:gap-x-12 gap-y-4 sm:gap-y-6">
              <div className="flex flex-col sm:flex-row border-b border-gray-300 pb-2 gap-1 sm:gap-0">
                <label className="block text-[#6B7FBD] text-sm font-semibold w-full sm:w-44 lg:w-44 flex-shrink-0">Nama</label>
                <p className="text-gray-800 font-medium sm:ml-4 lg:ml-6 break-words flex-1">{mobilData.nama || "-"}</p>
              </div>
              <div className="flex flex-col sm:flex-row border-b border-gray-300 pb-2 gap-1 sm:gap-0">
                <label className="block text-[#6B7FBD] text-sm font-semibold w-full sm:w-44 lg:w-44 flex-shrink-0">Merk</label>
                <p className="text-gray-800 font-medium sm:ml-4 lg:ml-6 break-words flex-1">{mobilData.merk || "-"}</p>
              </div>
              <div className="flex flex-col sm:flex-row border-b border-gray-300 pb-2 gap-1 sm:gap-0">
                <label className="block text-[#6B7FBD] text-sm font-semibold w-full sm:w-44 lg:w-44 flex-shrink-0">Tipe</label>
                <p className="text-gray-800 font-medium sm:ml-4 lg:ml-6 break-words flex-1">{mobilData.tipe || "-"}</p>
              </div>
              <div className="flex flex-col sm:flex-row border-b border-gray-300 pb-2 gap-1 sm:gap-0">
                <label className="block text-[#6B7FBD] text-sm font-semibold w-full sm:w-44 lg:w-44 flex-shrink-0">Nomor Polisi</label>
                <p className="text-gray-800 font-medium sm:ml-4 lg:ml-6 break-words flex-1">{mobilData.no_polisi || "-"}</p>
              </div>
              <div className="flex flex-col sm:flex-row border-b border-gray-300 pb-2 gap-1 sm:gap-0">
                <label className="block text-[#6B7FBD] text-sm font-semibold w-full sm:w-44 lg:w-44 flex-shrink-0">Tahun</label>
                <p className="text-gray-800 font-medium sm:ml-4 lg:ml-6 break-words flex-1">{mobilData.tahun || "-"}</p>
              </div>
              <div className="flex flex-col sm:flex-row border-b border-gray-300 pb-2 gap-1 sm:gap-0">
                <label className="block text-[#6B7FBD] text-sm font-semibold w-full sm:w-44 lg:w-44 flex-shrink-0">Warna</label>
                <p className="text-gray-800 font-medium sm:ml-4 lg:ml-6 break-words flex-1">{mobilData.warna || "-"}</p>
              </div>
              <div className="flex flex-col sm:flex-row border-b border-gray-300 pb-2 gap-1 sm:gap-0">
                <label className="block text-[#6B7FBD] text-sm font-semibold w-full sm:w-44 lg:w-44 flex-shrink-0">Kapasitas Kursi</label>
                <p className="text-gray-800 font-medium sm:ml-4 lg:ml-6 flex break-words flex-1">{mobilData.kapasitas_kursi || "-"} <span className="ml-2">Orang</span></p>
              </div>
              <div className="flex flex-col sm:flex-row border-b border-gray-300 pb-2 gap-1 sm:gap-0">
                <label className="block text-[#6B7FBD] text-sm font-semibold w-full sm:w-44 lg:w-44 flex-shrink-0">Status</label>
                <span className={`px-2 py-1 rounded-full text-xs font-semibold sm:ml-4 lg:ml-6 inline-block w-fit ${mobilData.status === "Available" ? "bg-[#E2FCF3] border border-[#8ADFC3] text-[#0EA976]" : mobilData.status === "In Use" ? "bg-orange-100 text-orange-800" : mobilData.status === "Maintenance" ? "bg-red-100 text-red-800" : "bg-gray-100 text-gray-800"}`}>
                  {mobilData.status || "-"}
                </span>
              </div>
              <div className="flex flex-col sm:flex-row border-b border-gray-300 pb-2 gap-1 sm:gap-0">
                <label className="block text-[#6B7FBD] text-sm font-semibold w-full sm:w-44 lg:w-44 flex-shrink-0">Masa Berlaku Asuransi</label>
                <p className="text-gray-800 font-medium sm:ml-4 lg:ml-6 break-words flex-1">{formatDateIndonesia(mobilData.masa_berlaku_asuransi)}</p>
              </div>
              <div className="flex flex-col sm:flex-row border-b border-gray-300 pb-2 gap-1 sm:gap-0">
                <label className="block text-[#6B7FBD] text-sm font-semibold w-full sm:w-44 lg:w-44 flex-shrink-0">Masa Berlaku STNK</label>
                <p className="text-gray-800 font-medium sm:ml-4 lg:ml-6 break-words flex-1">{formatDateIndonesia(mobilData.masa_berlaku_stnk)}</p>
              </div>
              <div className="flex flex-col sm:flex-row border-b border-gray-300 pb-2 gap-1 sm:gap-0 col-span-1 sm:col-span-2">
                <label className="block text-[#6B7FBD] text-sm font-semibold w-full sm:w-44 lg:w-44 flex-shrink-0">Deskripsi</label>
                <p className="text-gray-800 font-medium sm:ml-4 lg:ml-6 break-words flex-1">{mobilData.deskripsi || "-"}</p>
              </div>
              <div className="flex flex-col sm:flex-row border-b border-gray-300 pb-2 gap-1 sm:gap-0 col-span-1 sm:col-span-2">
                <label className="block text-[#6B7FBD] text-sm font-semibold w-full sm:w-44 lg:w-44 flex-shrink-0">Barang</label>
                <div className="sm:ml-4 lg:ml-6 flex-1">
                  <ul className="list-disc list-inside text-gray-800 font-medium">
                    {mobilData.barang && Array.isArray(mobilData.barang) && mobilData.barang.length > 0 ? (
                      mobilData.barang.map((item, index) => {
                        const nama = item?.nama || "";
                        const jumlah = item?.jumlah !== undefined && item?.jumlah !== null ? String(item.jumlah) : "";
                        return (
                          <li key={index} className="break-words">
                            {nama ? `${nama}${jumlah !== "" ? ` - ${jumlah}` : ' - (kosong)'}` : '-'}
                          </li>
                        );
                      })
                    ) : (
                      <li>-</li>
                    )}
                  </ul>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </Layout>
  );
};

export default DetailMobil;
