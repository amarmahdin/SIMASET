import { createRequire } from 'module';
import { readFileSync } from 'fs';
import { fileURLToPath } from 'url';
import { dirname, join } from 'path';

// Initialize Firebase Admin SDK
// NOTE: Download serviceAccountKey.json dari Firebase Console
// Project Settings → Service Accounts → Generate New Private Key
// Simpan file tersebut di folder backend/config/serviceAccountKey.json

const require = createRequire(import.meta.url);
const admin = require('firebase-admin');

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);

let serviceAccount;
try {
  const serviceAccountPath = join(__dirname, 'serviceAccountKey.json');
  const serviceAccountFile = readFileSync(serviceAccountPath, 'utf8');
  serviceAccount = JSON.parse(serviceAccountFile);
} catch (error) {
  console.warn('⚠️ Firebase Admin SDK: serviceAccountKey.json not found');
  console.warn('⚠️ FCM notifications will not work until serviceAccountKey.json is added');
  console.warn('⚠️ Download from: Firebase Console → Project Settings → Service Accounts');
}

if (serviceAccount) {
  try {
    admin.initializeApp({
      credential: admin.credential.cert(serviceAccount)
    });
    console.log('✅ Firebase Admin SDK initialized');
  } catch (error) {
    console.error('❌ Firebase Admin SDK initialization error:', error.message);
  }
} else {
  // Create a dummy admin object to prevent errors
  admin.messaging = () => ({
    send: async () => {
      console.warn('⚠️ FCM not configured: serviceAccountKey.json missing');
      return null;
    },
    sendEachForMulticast: async () => {
      console.warn('⚠️ FCM not configured: serviceAccountKey.json missing');
      return null;
    }
  });
}

export default admin;

