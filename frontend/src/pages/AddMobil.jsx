import React, { useState } from 'react'
import { apiUrl, API_BASE } from "../utils/apiBase";
import Layout from './Layout'
import { useNavigate } from 'react-router-dom'
import ConfirmModal from '../components/ConfirmModal'
import { FaSave } from 'react-icons/fa'
import MobileDateInput from '../components/MobileDateInput.jsx'
import ResponsiveSelect from '../components/ResponsiveSelect.jsx'
import { compressImage, validateImage } from '../utils/imageCompression'

const AddMobil = () => {
  const navigate = useNavigate()
  const [formData, setFormData] = useState({
    nama: '',
    merk: '',
    tipe: '',
    no_polisi: '',
    tahun: '',
    warna: '',
    kapasitas_kursi: '',
    status: 'Available',
    masa_berlaku_asuransi: '',
    masa_berlaku_stnk: '',
    deskripsi: '',
    barang: [],
  })
  const [barangList, setBarangList] = useState([{ nama: '', jumlah: '' }])

  // State untuk ConfirmModal
  const [showAddModal, setShowAddModal] = useState(false);
  const [addLoading, setAddLoading] = useState(false);
  const [isCompressing, setIsCompressing] = useState(false);
  const [compressionError, setCompressionError] = useState(null);


  const handleChange = (e) => {
    const { name, value } = e.target
    setFormData(prev => ({
      ...prev,
      [name]: value
    }))
  }

  const handleBarangChange = (index, field, value) => {
    const newBarangList = [...barangList]
    newBarangList[index][field] = value
    setBarangList(newBarangList)
    setFormData(prev => ({
      ...prev,
      barang: newBarangList.filter(item => item.nama && item.jumlah)
    }))
  }

  const addBarang = () => {
    setBarangList([...barangList, { nama: '', jumlah: '' }])
  }

  const removeBarang = (index) => {
    const newBarangList = barangList.filter((_, i) => i !== index)
    setBarangList(newBarangList)
    setFormData(prev => ({
      ...prev,
      barang: newBarangList.filter(item => item.nama && item.jumlah)
    }))
  }

  const handleSubmit = (e) => {
    e.preventDefault()
    setShowAddModal(true)
  }

  const confirmAdd = async () => {
    setAddLoading(true)
    try {
      const form = new FormData()
      form.append('nama', formData.nama)
      form.append('merk', formData.merk)
      form.append('tipe', formData.tipe)
      form.append('no_polisi', formData.no_polisi)
      form.append('tahun', formData.tahun)
      form.append('warna', formData.warna)
      form.append('kapasitas_kursi', formData.kapasitas_kursi)
      form.append('status', formData.status)
      form.append('masa_berlaku_asuransi', formData.masa_berlaku_asuransi)
      form.append('masa_berlaku_stnk', formData.masa_berlaku_stnk)
      form.append('deskripsi', formData.deskripsi)
      form.append('barang', JSON.stringify(formData.barang))

      if (formData.imageFile) {
        form.append('image', formData.imageFile)
      }

      const response = await fetch(apiUrl("/mobils"), {
        method: 'POST',
        credentials: 'include',
        body: form
      })
      
      if (!response.ok) {
        const errorData = await response.json().catch(() => ({ msg: 'Gagal menambahkan mobil' }));
        throw new Error(errorData.msg || 'Gagal menambahkan mobil')
      }
      setShowAddModal(false)
      navigate('/mobils')
    } catch (error) {
      console.error("Error adding mobil:", error);
      setShowAddModal(false);
    } finally {
      setAddLoading(false);
    }
  }

  return (
    <Layout>
      <div className="bg-white rounded-[8px] min-h-screen">
        <div className='flex'>
          <div className='ml-4 mt-5 w-[6px] h-[28px] bg-[#1F5AAD]'></div>
          <h1 className='mt-5 font-bold text-xl text-[#333333] ml-1'>Tambah Mobil</h1>
        </div>
        <h1 className='text-[#9C9C9C] ml-4 mt-1'>Tambah Mobil Baru</h1>
        {compressionError && (
          <div className="bg-red-100 border border-red-400 text-red-700 px-4 py-3 rounded mb-4 mx-6">
            {compressionError}
          </div>
        )}
        <form onSubmit={handleSubmit}>
        <div className="p-4 sm:p-6 flex flex-col lg:flex-row space-y-6 lg:space-y-0 lg:space-x-8">
          {/* Left section: Photo upload */}
          <div className="w-full sm:w-[200px] mx-auto sm:mx-0 flex flex-col items-center border border-gray-200 rounded-md p-4">
            <div className="relative w-[150px] h-[150px]">
              {formData.image ? (
                <img
                  src={formData.image}
                  alt="Preview"
                  className="w-[150px] h-[150px] object-contain object-center rounded mb-4"
                />
              ) : (
                <div className="w-[150px] h-[150px] bg-purple-700 rounded flex items-center justify-center text-white font-bold text-5xl mb-4">
                  M
                </div>
              )}
              <label
                htmlFor="image"
                className="absolute top-0 right-0 bg-gray-400 text-gray-800 text-xs px-2 py-1 rounded cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
                title="Upload Foto Mobil (Max 2MB setelah kompresi)"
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
                    setCompressionError(validation.error);
                    e.target.value = ''; // Reset input
                    return;
                  }

                  setIsCompressing(true);
                  setCompressionError(null);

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
                    setCompressionError('Gagal mengompresi gambar. Silakan coba lagi.');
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
                onClick={() => setFormData(prev => ({ ...prev, image: '', imageFile: null }))}
                className="bg-red-500 hover:bg-red-700 text-white text-sm font-bold py-1 px-2 mt-3 rounded focus:outline-none focus:shadow-outline cursor-pointer"
                title="Hapus Foto"
              >
                Hapus
              </button>
            )}
          </div>

          {/* Center section: Main fields */}
          <div className="flex-1 space-y-4 lg:ml-7">
            <div>
              <label htmlFor="nama" className="text-gray-700 text-sm font-bold mb-1 flex">
                Nama Mobil <p className="text-red-500 ml-1">*</p>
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
              <label htmlFor="merk" className="text-gray-700 text-sm font-bold mb-1 flex">
                Merk <p className="text-red-500 ml-1">*</p>
              </label>
              <input
                type="text"
                id="merk"
                name="merk"
                value={formData.merk}
                onChange={handleChange}
                className="shadow appearance-none border rounded w-full py-2 px-3 text-gray-700 leading-tight focus:outline-none focus:shadow-outline"
                required
                minLength="3"
                maxLength="100"
              />
            </div>
            <div>
              <label htmlFor="tipe" className="text-gray-700 text-sm font-bold mb-1 flex">
                Tipe <p className="text-red-500 ml-1">*</p>
              </label>
              <input
                type="text"
                id="tipe"
                name="tipe"
                value={formData.tipe}
                onChange={handleChange}
                className="shadow appearance-none border rounded w-full py-2 px-3 text-gray-700 leading-tight focus:outline-none focus:shadow-outline"
                required
                minLength="3"
                maxLength="100"
              />
            </div>
            <div>
              <label htmlFor="no_polisi" className="text-gray-700 text-sm font-bold mb-1 flex">
                Nomor Polisi <p className="text-red-500 ml-1">*</p>
              </label>
              <input
                type="text"
                id="no_polisi"
                name="no_polisi"
                value={formData.no_polisi}
                onChange={handleChange}
                className="shadow appearance-none border rounded w-full py-2 px-3 text-gray-700 leading-tight focus:outline-none focus:shadow-outline"
                required
              />
            </div>
            <div>
              <label htmlFor="tahun" className="text-gray-700 text-sm font-bold mb-1 flex">
                Tahun <p className="text-red-500 ml-1">*</p>
              </label>
              <input
                type="text"
                id="tahun"
                name="tahun"
                value={formData.tahun}
                onChange={handleChange}
                className="shadow appearance-none border rounded w-full py-2 px-3 text-gray-700 leading-tight focus:outline-none focus:shadow-outline"
                required
              />
            </div>
            <div>
              <label htmlFor="warna" className="text-gray-700 text-sm font-bold mb-1 flex">
                Warna <p className="text-red-500 ml-1">*</p>
              </label>
              <input
                type="text"
                id="warna"
                name="warna"
                value={formData.warna}
                onChange={handleChange}
                className="shadow appearance-none border rounded w-full py-2 px-3 text-gray-700 leading-tight focus:outline-none focus:shadow-outline"
                required
                minLength="3"
                maxLength="50"
              />
            </div>
            <div>
              <label htmlFor="kapasitas_kursi" className="text-gray-700 text-sm font-bold mb-1 flex">
                Kapasitas Kursi <p className="text-red-500 ml-1">*</p>
              </label>
              <input
                type="number"
                id="kapasitas_kursi"
                name="kapasitas_kursi"
                value={formData.kapasitas_kursi}
                onChange={handleChange}
                className="shadow appearance-none border rounded w-full py-2 px-3 text-gray-700 leading-tight focus:outline-none focus:shadow-outline"
                required
                min="1"
              />
            </div>
            <div>
              <label htmlFor="masa_berlaku_asuransi" className="text-gray-700 text-sm font-bold mb-1 flex">
                Masa Berlaku Asuransi <p className="text-red-500 ml-1">*</p>
              </label>
              <MobileDateInput
                type="date"
                value={formData.masa_berlaku_asuransi}
                onChange={(val) => handleChange({ target: { name: 'masa_berlaku_asuransi', value: val } })}
                className="w-full"
                placeholder="Pilih tanggal asuransi"
              />
            </div>
            <div>
              <label htmlFor="masa_berlaku_stnk" className="text-gray-700 text-sm font-bold mb-1 flex">
                Masa Berlaku STNK <p className="text-red-500 ml-1">*</p>
              </label>
              <MobileDateInput
                type="date"
                value={formData.masa_berlaku_stnk}
                onChange={(val) => handleChange({ target: { name: 'masa_berlaku_stnk', value: val } })}
                className="w-full"
                placeholder="Pilih tanggal STNK"
              />
            </div>
          </div>

          {/* Right section: Deskripsi, Status, Barang */}
          <div className="flex-1 space-y-4">
            <div>
              <label htmlFor="deskripsi" className="text-gray-700 text-sm font-bold mb-1 flex">
                Deskripsi
              </label>
              <textarea
                id="deskripsi"
                name="deskripsi"
                value={formData.deskripsi}
                onChange={handleChange}
                className="shadow appearance-none border rounded w-full py-2 px-3 text-gray-700 leading-tight focus:outline-none focus:shadow-outline"
                rows="3"
              />
            </div>
            <div>
              <label htmlFor="status" className="text-gray-700 text-sm font-bold mb-1 flex">
                Status <p className="text-red-500 ml-1">*</p>
              </label>
              <ResponsiveSelect
                value={formData.status}
                onChange={(val) => handleChange({ target: { name: 'status', value: val } })}
                options={[
                  { value: 'Available', label: 'Available' },
                  { value: 'In Use', label: 'In Use' },
                  { value: 'Maintenance', label: 'Maintenance' },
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
              {barangList.map((barang, index) => (
                <div key={index} className="flex flex-col sm:flex-row gap-2 mb-2">
                  <input
                    type="text"
                    placeholder="Nama barang"
                    value={barang.nama}
                    onChange={(e) => handleBarangChange(index, 'nama', e.target.value)}
                    className="shadow appearance-none border rounded w-full sm:flex-1 py-2 px-3 text-gray-700 leading-tight focus:outline-none focus:shadow-outline"
                  />
                  <div className="flex sm:block">
                    <input
                      type="number"
                      placeholder="Jumlah"
                      value={barang.jumlah}
                      onChange={(e) => handleBarangChange(index, 'jumlah', e.target.value)}
                      className="shadow appearance-none border rounded w-full sm:w-24 py-2 px-3 text-gray-700 leading-tight focus:outline-none focus:shadow-outline"
                      min="1"
                    />
                  </div>
                  <button
                    type="button"
                    onClick={() => removeBarang(index)}
                    className="bg-red-500 hover:bg-red-700 text-white px-2 py-1 rounded text-sm cursor-pointer self-start sm:self-auto"
                  >
                    Hapus
                  </button>
                </div>
              ))}
              <button
                type="button"
                onClick={addBarang}
                className="bg-green-500 hover:bg-green-700 text-white text-sm px-3 py-1 rounded mt-2 cursor-pointer"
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
            Tambah Mobil
          </button>
          <button
            type="button"
            onClick={() => navigate('/mobils')}
            className="bg-gray-500 hover:bg-gray-700 text-white text-sm font-semibold px-4 py-2 cursor-pointer rounded-lg flex items-center justify-center"
          >
            Batal
          </button>
        </div>
        </form>
      </div>

      {/* ConfirmModal untuk Add Mobil */}
      <ConfirmModal
        isOpen={showAddModal}
        onClose={() => setShowAddModal(false)}
        onConfirm={confirmAdd}
        title="Tambah Mobil"
        message={`Apakah Anda yakin ingin menambahkan mobil baru "${formData.nama}" dengan nomor polisi "${formData.no_polisi}"?`}
        type="success"
        action="add"
        confirmText="Tambah"
        cancelText="Batal"
        loading={addLoading}
      />
    </Layout>
  )
}

export default AddMobil
