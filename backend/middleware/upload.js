import multer from 'multer';
import path from 'path';
import fs from 'fs';

// Ensure uploads directory exists
if (!fs.existsSync('./uploads')) {
  fs.mkdirSync('./uploads', { recursive: true });
}

// Set storage engine
const storage = multer.diskStorage({
  destination: function (req, file, cb) {
    cb(null, './uploads/'); // Folder to save uploaded files
  },
  filename: function (req, file, cb) {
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
      } else {
        // Default extension if unknown
        extension = '';
      }
    }
    
    cb(null, file.fieldname + '-' + Date.now() + extension);
  }
});

// Check file type
function checkFileType(file, cb) {
  const filetypes = /jpeg|jpg|png|gif/;
  const extname = filetypes.test(path.extname(file.originalname).toLowerCase());
  const mimetype = filetypes.test(file.mimetype);
  if (mimetype && extname) {
    return cb(null, true);
  } else {
    cb('Error: Images Only!');
  }
}

// Init upload
const upload = multer({
  storage: storage,
  limits: { fileSize: 2000000 }, // 2MB limit
  fileFilter: function (req, file, cb) {
    checkFileType(file, cb);
  }
});

export default upload;
