import imageCompression from 'browser-image-compression';
import { getCompressionSettings } from './compressionSettings.js';

/**
 * Kompresi foto otomatis dengan target maksimal 2MB
 * @param {File} file - File gambar yang akan dikompresi
 * @param {Object} options - Opsi kompresi tambahan
 * @returns {Promise<File>} File yang sudah dikompresi
 */
export const compressImage = async (file, options = {}) => {
  // Check compression settings first
  const settings = await getCompressionSettings();
  
  // If compression is disabled, return original file
  if (!settings.compress_photo) {
    console.log('📸 [Image Compression] Compression disabled, using original file');
    return file;
  }
  const defaultOptions = {
    maxSizeMB: 2,              // Target maksimal 2MB
    maxWidthOrHeight: 1920,    // Resolusi maksimal 1920px
    useWebWorker: true,        // Gunakan Web Worker (non-blocking)
    fileType: 'image/jpeg',    // Convert ke JPEG (lebih kecil)
    initialQuality: 0.85       // Quality 85%
  };

  const compressionOptions = { ...defaultOptions, ...options };

  try {
    console.log('📸 [Image Compression] Original size:', (file.size / 1024 / 1024).toFixed(2), 'MB');
    
    const compressedFile = await imageCompression(file, compressionOptions);
    
    // Ensure compressed file has correct name with extension
    // Since compression converts to JPEG, always use .jpg extension
    const originalName = file.name || 'image';
    const baseName = originalName.includes('.')
      ? originalName.substring(0, originalName.lastIndexOf('.'))
      : originalName;
    
    // Always use .jpg extension since compression converts to JPEG
    const fileName = baseName + '.jpg';
    
    const finalFile = new File([compressedFile], fileName, {
      type: 'image/jpeg', // Always JPEG after compression
      lastModified: Date.now()
    });
    
    const originalSize = file.size;
    const compressedSize = finalFile.size;
    const compressionRatio = ((1 - compressedSize / originalSize) * 100).toFixed(1);
    
    console.log('✅ [Image Compression] Compressed size:', (compressedSize / 1024 / 1024).toFixed(2), 'MB');
    console.log('📊 [Image Compression] Compression ratio:', compressionRatio, '%');
    console.log('📝 [Image Compression] Final filename:', finalFile.name);
    
    return finalFile;
  } catch (error) {
    console.error('❌ [Image Compression] Error:', error);
    // Fallback: return original file if compression fails
    console.warn('⚠️ [Image Compression] Using original file as fallback');
    return file;
  }
};

/**
 * Validasi ukuran video sebelum kompresi (maksimal 500MB input)
 * Video akan dikompresi di backend menjadi maksimal 40MB
 * @param {File} file - File video yang akan divalidasi
 * @returns {Object} { valid: boolean, error: string }
 */
export const validateVideo = (file) => {
  const maxInputSize = 500 * 1024 * 1024; // 500MB maksimal input (sebelum kompresi)
  
  if (file.size > maxInputSize) {
    return {
      valid: false,
      error: `Video terlalu besar. Maksimal 500MB sebelum kompresi (File: ${(file.size / 1024 / 1024).toFixed(2)}MB)`
    };
  }
  
  if (!file.type.startsWith('video/')) {
    return {
      valid: false,
      error: 'File harus berupa video'
    };
  }
  
  return {
    valid: true,
    error: null
  };
};

/**
 * Validasi ukuran foto sebelum kompresi (maksimal 20MB input)
 * @param {File} file - File gambar yang akan divalidasi
 * @returns {Object} { valid: boolean, error: string }
 */
export const validateImage = (file) => {
  const maxInputSize = 20 * 1024 * 1024; // 20MB maksimal input
  
  if (file.size > maxInputSize) {
    return {
      valid: false,
      error: `Foto terlalu besar. Maksimal 20MB sebelum kompresi (File: ${(file.size / 1024 / 1024).toFixed(2)}MB)`
    };
  }
  
  if (!file.type.startsWith('image/')) {
    return {
      valid: false,
      error: 'File harus berupa gambar'
    };
  }
  
  return {
    valid: true,
    error: null
  };
};

