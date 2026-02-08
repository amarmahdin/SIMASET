import multer from 'multer';
import path from 'path';
import fs from 'fs';

// Ensure uploads/returns directory exists
const returnUploadDir = 'uploads/returns';
if (!fs.existsSync(returnUploadDir)) {
  fs.mkdirSync(returnUploadDir, { recursive: true });
}

// Set storage engine for return files
const storage = multer.diskStorage({
  destination: (req, file, cb) => {
    cb(null, returnUploadDir);
  },
  filename: (req, file, cb) => {
    const uniqueSuffix = Date.now() + '-' + Math.round(Math.random() * 1E9);
    
    // Get extension from originalname, or determine from mimetype
    let extension = path.extname(file.originalname).toLowerCase();
    
    // If no extension found, determine from mimetype
    if (!extension || extension === '') {
      if (file.mimetype.startsWith('image/')) {
        // Determine image extension from mimetype
        if (file.mimetype === 'image/jpeg' || file.mimetype === 'image/jpg') {
          extension = '.jpg';
        } else if (file.mimetype === 'image/png') {
          extension = '.png';
        } else if (file.mimetype === 'image/gif') {
          extension = '.gif';
        } else if (file.mimetype === 'image/webp') {
          extension = '.webp';
        } else {
          // Default to jpg for images
          extension = '.jpg';
        }
      } else if (file.mimetype.startsWith('video/')) {
        // Determine video extension from mimetype
        if (file.mimetype === 'video/mp4') {
          extension = '.mp4';
        } else if (file.mimetype === 'video/quicktime') {
          extension = '.mov';
        } else if (file.mimetype === 'video/x-msvideo') {
          extension = '.avi';
        } else {
          // Default to mp4 for videos
          extension = '.mp4';
        }
      } else {
        // Default extension if unknown
        extension = '';
      }
    }
    
    cb(null, file.fieldname + '-' + uniqueSuffix + extension);
  }
});

// Check file type
const fileFilter = (req, file, cb) => {
  if (file.fieldname === 'return_photos') {
    // Photos: images only
    if (file.mimetype.startsWith('image/')) {
      cb(null, true);
    } else {
      cb(new Error('Only image files are allowed for photos'), false);
    }
  } else if (file.fieldname === 'return_videos') {
    // Videos: video files only
    if (file.mimetype.startsWith('video/')) {
      cb(null, true);
    } else {
      cb(new Error('Only video files are allowed for videos'), false);
    }
  } else {
    cb(new Error('Invalid field name'), false);
  }
};

// Init upload for return files
const returnUpload = multer({
  storage: storage,
  limits: {
    fileSize: 500 * 1024 * 1024 // 500MB limit per file (untuk video, akan dikompresi menjadi max 25MB jika kompresi diaktifkan)
  },
  fileFilter: fileFilter
});

// Export multer fields configuration
export const uploadReturnFiles = returnUpload.fields([
  { name: 'return_photos', maxCount: 10 },
  { name: 'return_videos', maxCount: 5 }
]);

export default returnUpload;

