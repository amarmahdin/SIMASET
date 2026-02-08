// Script untuk check status backend
// Jalankan: node check-backend.js

import dotenv from 'dotenv';
import db from './config/Database.js';

dotenv.config();

console.log('🔍 Checking Backend Configuration...\n');

// Check Environment Variables
console.log('📋 Environment Variables:');
console.log('  NODE_ENV:', process.env.NODE_ENV || 'not set');
console.log('  PORT:', process.env.PORT || process.env.APP_PORT || '5000 (default)');
console.log('  DB_HOST:', process.env.DB_HOST || 'localhost (default)');
console.log('  DB_NAME:', process.env.DB_NAME || 'not set');
console.log('  DB_USER:', process.env.DB_USER || 'root (default)');
console.log('  FRONTEND_URL:', process.env.FRONTEND_URL || 'not set');
console.log('  SESSION_SECRET:', process.env.SESSION_SECRET ? '✅ Set' : '❌ Not set');
console.log('');

// Test Database Connection
console.log('🔌 Testing Database Connection...');
try {
  await db.authenticate();
  console.log('  ✅ Database connection successful!');
  
  // Test query
  const [results] = await db.query('SELECT 1 as test');
  console.log('  ✅ Database query test successful!');
} catch (error) {
  console.log('  ❌ Database connection failed!');
  console.log('  Error:', error.message);
  console.log('');
  console.log('💡 Solutions:');
  console.log('  1. Check database credentials in .env file');
  console.log('  2. Ensure database exists');
  console.log('  3. Check database user has proper permissions');
  console.log('  4. Verify database server is running');
}

console.log('');

// Check Required Files
console.log('📁 Checking Required Files:');
const fs = await import('fs');
const path = await import('path');
const { fileURLToPath } = await import('url');
const { dirname } = await import('path');

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);

const requiredFiles = [
  'index.js',
  'package.json',
  'config/Database.js',
  '.env'
];

requiredFiles.forEach(file => {
  const filePath = path.join(__dirname, file);
  if (fs.existsSync(filePath)) {
    console.log(`  ✅ ${file}`);
  } else {
    console.log(`  ❌ ${file} - NOT FOUND`);
  }
});

console.log('');

// Check Dependencies
console.log('📦 Checking Dependencies:');
const nodeModulesPath = path.join(__dirname, 'node_modules');
if (fs.existsSync(nodeModulesPath)) {
  console.log('  ✅ node_modules/ exists');
  
  // Check critical dependencies
  const criticalDeps = ['express', 'sequelize', 'mysql2', 'socket.io'];
  criticalDeps.forEach(dep => {
    const depPath = path.join(nodeModulesPath, dep);
    if (fs.existsSync(depPath)) {
      console.log(`  ✅ ${dep}`);
    } else {
      console.log(`  ❌ ${dep} - NOT INSTALLED`);
    }
  });
} else {
  console.log('  ❌ node_modules/ NOT FOUND');
  console.log('  💡 Run: npm install');
}

console.log('');
console.log('✅ Check complete!');

// Close database connection
await db.close();












