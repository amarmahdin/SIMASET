import ffmpeg from 'fluent-ffmpeg';
import fs from 'fs';
import path from 'path';
import { execSync } from 'child_process';
import { getCompressionSettings } from './getCompressionSettings.js';

// Try to find FFmpeg path explicitly
let ffmpegPath = null;
let ffprobePath = null;

// Function to detect FFmpeg paths
function detectFFmpegPaths() {
  try {
    if (process.platform === 'win32') {
      // On Windows, try common locations and also check PATH environment variable
      // Get PATH from environment and search for ffmpeg.exe in all PATH entries
      const pathEntries = (process.env.PATH || '').split(';').filter(Boolean);
      console.log(`🔍 [Video Compression] Checking ${pathEntries.length} PATH entries...`);
      
      // Try to find FFmpeg using where.exe (Windows command)
      let ffmpegFromWhere = null;
      try {
        const whereOutput = execSync('where.exe ffmpeg', { encoding: 'utf8', timeout: 3000, shell: true }).trim();
        if (whereOutput && !whereOutput.includes('Could not find') && !whereOutput.includes('INFO:')) {
          const lines = whereOutput.split('\n').filter(l => l.trim() && !l.includes('INFO:'));
          if (lines.length > 0) {
            ffmpegFromWhere = lines[0].trim();
            console.log(`✅ [Video Compression] Found FFmpeg via where.exe: ${ffmpegFromWhere}`);
          }
        }
      } catch (e) {
        // where.exe failed, try PowerShell Get-Command
        try {
          const psOutput = execSync('powershell -Command "Get-Command ffmpeg -ErrorAction SilentlyContinue | Select-Object -ExpandProperty Source"', { 
            encoding: 'utf8', 
            timeout: 3000, 
            shell: true 
          }).trim();
          if (psOutput && fs.existsSync(psOutput)) {
            ffmpegFromWhere = psOutput;
            console.log(`✅ [Video Compression] Found FFmpeg via PowerShell: ${ffmpegFromWhere}`);
          }
        } catch (e2) {
          // PowerShell also failed, continue with other methods
        }
      }
      
      // Also search in PATH entries - log first few entries for debugging
      console.log(`🔍 [Video Compression] First 5 PATH entries: ${pathEntries.slice(0, 5).join('; ')}`);
      const ffmpegFromPath = pathEntries
        .map(p => {
          const trimmed = p.trim();
          if (!trimmed) return null;
          const fullPath = path.join(trimmed, 'ffmpeg.exe');
          try {
            if (fs.existsSync(fullPath)) {
              console.log(`✅ [Video Compression] Found FFmpeg in PATH entry: ${fullPath}`);
              return fullPath;
            }
          } catch (e) {
            // Ignore errors
          }
          return null;
        })
        .find(p => p !== null);
      
      // Check process.env.FFMPEG_PATH first (highest priority - user explicitly set it)
      const envFfmpegPath = process.env.FFMPEG_PATH;
      console.log(`🔍 [Video Compression] Checking FFMPEG_PATH env: ${envFfmpegPath || 'not set'}`);
      if (envFfmpegPath) {
        if (fs.existsSync(envFfmpegPath)) {
          console.log(`✅ [Video Compression] Found FFmpeg from FFMPEG_PATH env: ${envFfmpegPath}`);
          ffmpegPath = envFfmpegPath;
        } else {
          console.log(`⚠️ [Video Compression] FFMPEG_PATH env set but file not found: ${envFfmpegPath}`);
        }
      }
      
      const possibleFfmpegPaths = [
        envFfmpegPath, // From .env (highest priority if not already set)
        ffmpegFromWhere, // Found via where.exe
        ffmpegFromPath, // Explicitly found in PATH entries
        'ffmpeg.exe', // Try from PATH first
        'ffmpeg', // Try without .exe from PATH
        'C:\\ffmpeg\\bin\\ffmpeg.exe',
        'C:\\Program Files\\ffmpeg\\bin\\ffmpeg.exe',
        'C:\\Program Files (x86)\\ffmpeg\\bin\\ffmpeg.exe',
        'D:\\ffmpeg\\bin\\ffmpeg.exe', // Common alternative drive
        'E:\\ffmpeg\\bin\\ffmpeg.exe', // Common alternative drive
      ].filter(Boolean);
      
      // Try to find FFprobe using where.exe
      let ffprobeFromWhere = null;
      try {
        const whereOutput = execSync('where.exe ffprobe', { encoding: 'utf8', timeout: 3000, shell: true }).trim();
        if (whereOutput && !whereOutput.includes('Could not find') && !whereOutput.includes('INFO:')) {
          const lines = whereOutput.split('\n').filter(l => l.trim() && !l.includes('INFO:'));
          if (lines.length > 0) {
            ffprobeFromWhere = lines[0].trim();
            console.log(`✅ [Video Compression] Found FFprobe via where.exe: ${ffprobeFromWhere}`);
          }
        }
      } catch (e) {
        // where.exe failed, try PowerShell Get-Command
        try {
          const psOutput = execSync('powershell -Command "Get-Command ffprobe -ErrorAction SilentlyContinue | Select-Object -ExpandProperty Source"', { 
            encoding: 'utf8', 
            timeout: 3000, 
            shell: true 
          }).trim();
          if (psOutput && fs.existsSync(psOutput)) {
            ffprobeFromWhere = psOutput;
            console.log(`✅ [Video Compression] Found FFprobe via PowerShell: ${ffprobeFromWhere}`);
          }
        } catch (e2) {
          // PowerShell also failed, continue with other methods
        }
      }
      
      // Also search in PATH entries
      const ffprobeFromPath = pathEntries
        .map(p => {
          const fullPath = path.join(p.trim(), 'ffprobe.exe');
          if (fs.existsSync(fullPath)) {
            console.log(`✅ [Video Compression] Found FFprobe in PATH entry: ${fullPath}`);
            return fullPath;
          }
          return null;
        })
        .find(p => p !== null);
      
      // Check process.env.FFPROBE_PATH first (highest priority - user explicitly set it)
      const envFfprobePath = process.env.FFPROBE_PATH;
      console.log(`🔍 [Video Compression] Checking FFPROBE_PATH env: ${envFfprobePath || 'not set'}`);
      if (envFfprobePath) {
        if (fs.existsSync(envFfprobePath)) {
          console.log(`✅ [Video Compression] Found FFprobe from FFPROBE_PATH env: ${envFfprobePath}`);
          ffprobePath = envFfprobePath;
        } else {
          console.log(`⚠️ [Video Compression] FFPROBE_PATH env set but file not found: ${envFfprobePath}`);
        }
      }
      
      const possibleFfprobePaths = [
        envFfprobePath, // From .env (highest priority if not already set)
        ffprobeFromWhere, // Found via where.exe
        ffprobeFromPath, // Explicitly found in PATH entries
        'ffprobe.exe', // Try from PATH first
        'ffprobe', // Try without .exe from PATH
        'C:\\ffmpeg\\bin\\ffprobe.exe',
        'C:\\Program Files\\ffmpeg\\bin\\ffprobe.exe',
        'C:\\Program Files (x86)\\ffmpeg\\bin\\ffprobe.exe',
        'D:\\ffmpeg\\bin\\ffprobe.exe',
        'E:\\ffmpeg\\bin\\ffprobe.exe',
      ].filter(Boolean);
      
      // Try to find FFmpeg - first try from PATH (most common)
      // Note: Node.js might have different PATH than user shell, so we try multiple methods
      let foundInPath = false;
      try {
        // Method 1: Try with shell: true (uses cmd.exe on Windows)
        execSync('ffmpeg -version', { stdio: 'ignore', timeout: 5000, shell: true });
        ffmpegPath = 'ffmpeg'; // Use from PATH
        console.log(`✅ [Video Compression] Found FFmpeg in PATH (shell: true)`);
        foundInPath = true;
      } catch (e) {
        // Method 2: Try without shell (direct execution)
        try {
          execSync('ffmpeg -version', { stdio: 'ignore', timeout: 5000 });
          ffmpegPath = 'ffmpeg';
          console.log(`✅ [Video Compression] Found FFmpeg in PATH (direct)`);
          foundInPath = true;
        } catch (e2) {
          // Not in PATH, try specific paths
          console.log(`⚠️ [Video Compression] FFmpeg not found in PATH, trying specific paths...`);
        }
      }
      
      // If not found in PATH and not from env, try specific paths
      if (!ffmpegPath) {
        console.log(`🔍 [Video Compression] Trying ${possibleFfmpegPaths.length} possible FFmpeg paths...`);
        for (const possiblePath of possibleFfmpegPaths) {
          try {
            // Skip null/undefined
            if (!possiblePath) {
              continue;
            }
            
            // Skip 'ffmpeg' and 'ffmpeg.exe' if we already tried PATH
            if (possiblePath === 'ffmpeg' || possiblePath === 'ffmpeg.exe') {
              continue;
            }
            
            // Check if file exists first (for absolute paths)
            if (path.isAbsolute(possiblePath) || possiblePath.includes('\\') || possiblePath.includes('/')) {
              if (!fs.existsSync(possiblePath)) {
                console.log(`⚠️ [Video Compression] Path does not exist: ${possiblePath}`);
                continue; // Skip if absolute path doesn't exist
              }
            }
            
            console.log(`🔍 [Video Compression] Testing: ${possiblePath}`);
            execSync(`"${possiblePath}" -version`, { stdio: 'ignore', timeout: 5000, shell: true });
            ffmpegPath = possiblePath;
            console.log(`✅ [Video Compression] Found FFmpeg at: ${ffmpegPath}`);
            break;
          } catch (e) {
            console.log(`⚠️ [Video Compression] Failed to test ${possiblePath}: ${e.message}`);
            // Try next path
          }
        }
      }
      
      // If already found from env, skip PATH check
      if (ffprobePath) {
        console.log(`✅ [Video Compression] Using FFprobe from environment variable: ${ffprobePath}`);
      } else {
        // Try to find FFprobe - first try from PATH (most common)
        let foundProbeInPath = false;
        try {
          // Method 1: Try with shell: true
          execSync('ffprobe -version', { stdio: 'ignore', timeout: 5000, shell: true });
          ffprobePath = 'ffprobe'; // Use from PATH
          console.log(`✅ [Video Compression] Found FFprobe in PATH (shell: true)`);
          foundProbeInPath = true;
        } catch (e) {
          // Method 2: Try without shell
          try {
            execSync('ffprobe -version', { stdio: 'ignore', timeout: 5000 });
            ffprobePath = 'ffprobe';
            console.log(`✅ [Video Compression] Found FFprobe in PATH (direct)`);
            foundProbeInPath = true;
          } catch (e2) {
            // Not in PATH, try specific paths
          }
        }
      }
      
      // If not found in PATH and not from env, try specific paths
      if (!ffprobePath) {
        console.log(`🔍 [Video Compression] Trying ${possibleFfprobePaths.length} possible FFprobe paths...`);
        for (const possiblePath of possibleFfprobePaths) {
          try {
            // Skip 'ffprobe' and 'ffprobe.exe' if we already tried PATH
            if (possiblePath === 'ffprobe' || possiblePath === 'ffprobe.exe') {
              continue;
            }
            
            // Check if file exists first (for absolute paths)
            if (path.isAbsolute(possiblePath) || possiblePath.includes('\\') || possiblePath.includes('/')) {
              if (!fs.existsSync(possiblePath)) {
                console.log(`⚠️ [Video Compression] FFprobe path does not exist: ${possiblePath}`);
                continue; // Skip if absolute path doesn't exist
              }
            }
            
            console.log(`🔍 [Video Compression] Testing FFprobe: ${possiblePath}`);
            execSync(`"${possiblePath}" -version`, { stdio: 'ignore', timeout: 5000, shell: true });
            ffprobePath = possiblePath;
            console.log(`✅ [Video Compression] Found FFprobe at: ${ffprobePath}`);
            break;
          } catch (e) {
            console.log(`⚠️ [Video Compression] Failed to test FFprobe ${possiblePath}: ${e.message}`);
            // Try next path
          }
        }
      }
      
      // If still not found, try using fluent-ffmpeg's auto-detection
      if (!ffmpegPath) {
        try {
          // Let fluent-ffmpeg try to find it
          ffmpeg.getAvailableCodecs((err) => {
            if (!err) {
              // If no error, FFmpeg might be available
              ffmpegPath = 'ffmpeg'; // Try default
              console.log(`✅ [Video Compression] FFmpeg might be available (codecs check passed)`);
            }
          });
        } catch (e) {
          // Ignore
        }
      }
    } else {
      // On Linux/Mac, try to find in PATH
      try {
        execSync('ffmpeg -version', { stdio: 'ignore', timeout: 5000 });
        ffmpegPath = 'ffmpeg';
        console.log(`✅ [Video Compression] FFmpeg found in PATH`);
      } catch (e) {
        // Not found
      }
      
      try {
        execSync('ffprobe -version', { stdio: 'ignore', timeout: 5000 });
        ffprobePath = 'ffprobe';
        console.log(`✅ [Video Compression] FFprobe found in PATH`);
      } catch (e) {
        // Not found
      }
    }
    
    // Set FFmpeg and FFprobe paths if found
    if (ffmpegPath) {
      try {
        ffmpeg.setFfmpegPath(ffmpegPath);
        console.log(`✅ [Video Compression] FFmpeg path set to: ${ffmpegPath}`);
      } catch (e) {
        console.warn(`⚠️ [Video Compression] Could not set FFmpeg path: ${e.message}`);
      }
    } else {
      console.error('❌ [Video Compression] FFmpeg NOT FOUND! Video compression will NOT work.');
      console.error('📝 Please install FFmpeg: https://ffmpeg.org/download.html');
      console.error('📝 For Windows, you can install via: choco install ffmpeg');
      console.error('📝 Or download from: https://www.gyan.dev/ffmpeg/builds/');
      console.error('📝 After installation, restart the server and ensure FFmpeg is in your PATH');
    }
    
    if (ffprobePath) {
      try {
        ffmpeg.setFfprobePath(ffprobePath);
        console.log(`✅ [Video Compression] FFprobe path set to: ${ffprobePath}`);
      } catch (e) {
        console.warn(`⚠️ [Video Compression] Could not set FFprobe path: ${e.message}`);
      }
    } else {
      console.warn('⚠️ [Video Compression] FFprobe not found (optional, but recommended)');
    }
  } catch (error) {
    console.error('❌ [Video Compression] Error detecting FFmpeg:', error.message);
  }
}

// Don't run detection on module load - wait until dotenv.config() has been called
// Detection will be triggered lazily when compressVideo is first called
let detectionRun = false;

// Function to ensure detection has run (lazy initialization)
function ensureDetection() {
  if (!detectionRun) {
    detectFFmpegPaths();
    detectionRun = true;
  }
}

/**
 * Kompresi video menggunakan FFmpeg
 * Target: maksimal 25MB dengan kualitas yang masih baik
 * @param {string} inputPath - Path file video input
 * @param {string} outputPath - Path file video output
 * @param {Object} options - Opsi kompresi (timeout, dll)
 * @returns {Promise<{success: boolean, outputPath: string, originalSize: number, compressedSize: number, compressionRatio: number}>}
 */
export const compressVideo = async (inputPath, outputPath, options = {}) => {
  // Check compression settings first
  const settings = await getCompressionSettings();
  
  // If compression is disabled, return original file path
  if (!settings.compress_video) {
    console.log('🎬 [Video Compression] Compression disabled, using original file');
    return {
      success: true,
      outputPath: inputPath, // Return original path
      originalSize: fs.existsSync(inputPath) ? fs.statSync(inputPath).size : 0,
      compressedSize: fs.existsSync(inputPath) ? fs.statSync(inputPath).size : 0,
      compressionRatio: 0
    };
  }

  // Ensure detection has run (lazy initialization after dotenv.config())
  ensureDetection();
  
  // Extract options with defaults
  const { timeout = 300000, onProgress = null, taskId = null } = options; // Default 5 minutes (300000ms) instead of 10 minutes
  
  return new Promise((resolve, reject) => {
    // Check if input file exists
    if (!fs.existsSync(inputPath)) {
      reject(new Error(`Input file not found: ${inputPath}`));
      return;
    }

    const originalSize = fs.statSync(inputPath).size;
    const targetSizeMB = 25; // Target maksimal 25MB
    const targetSizeBytes = targetSizeMB * 1024 * 1024;
    
    // Set timeout for compression process
    const timeoutId = setTimeout(() => {
      console.warn(`⚠️ [Video Compression] Compression timeout after ${timeout / 1000}s, using original file`);
      reject(new Error(`Compression timeout after ${timeout / 1000} seconds. File may be too large or complex.`));
    }, timeout);

    // Determine effective FFmpeg path (try detected path first, then auto-detection)
    let effectiveFfmpegPath = ffmpegPath;
    if (!effectiveFfmpegPath) {
      console.warn('⚠️ [Video Compression] FFmpeg path not detected, trying auto-detection...');
      effectiveFfmpegPath = 'ffmpeg'; // Let fluent-ffmpeg try to find it
    }

    console.log(`🎬 [Video Compression] Starting compression...`);
    console.log(`📁 [Video Compression] Input: ${inputPath} (${(originalSize / 1024 / 1024).toFixed(2)}MB)`);
    console.log(`📁 [Video Compression] Output: ${outputPath}`);
    console.log(`🔧 [Video Compression] Using FFmpeg: ${effectiveFfmpegPath}`);

    // Set FFprobe path if we found it
    if (ffprobePath) {
      ffmpeg.setFfprobePath(ffprobePath);
      console.log(`🔧 [Video Compression] Using FFprobe: ${ffprobePath}`);
    } else if (ffmpegPath) {
      // Try to infer FFprobe path from FFmpeg path
      const inferredFfprobePath = ffmpegPath.replace('ffmpeg.exe', 'ffprobe.exe').replace('ffmpeg', 'ffprobe');
      try {
        if (fs.existsSync(inferredFfprobePath) || inferredFfprobePath === 'ffprobe') {
          ffmpeg.setFfprobePath(inferredFfprobePath);
          console.log(`🔧 [Video Compression] Using inferred FFprobe: ${inferredFfprobePath}`);
        }
      } catch (e) {
        // Ignore, will use default
      }
    }
    
    // Try to probe video for metadata
    ffmpeg.ffprobe(inputPath, (err, metadata) => {
      if (err) {
        console.warn('⚠️ [Video Compression] Could not probe video, using default settings');
        // Use default compression settings
        compressWithDefaultSettings(inputPath, outputPath, originalSize, resolve, reject, timeoutId);
        return;
      }

      const duration = metadata.format.duration || 60; // Default 60 seconds if unknown
      const targetBitrate = Math.floor((targetSizeBytes * 8) / duration / 1000); // kbps

      // Ensure minimum quality (at least 500kbps)
      const bitrate = Math.max(500, Math.min(targetBitrate, 2000)); // Between 500-2000 kbps

      console.log(`📊 [Video Compression] Duration: ${duration.toFixed(2)}s, Target bitrate: ${bitrate}kbps`);

      const ffmpegCommand = ffmpeg(inputPath);
      
      // Always set FFmpeg path explicitly if we have one
      if (effectiveFfmpegPath && effectiveFfmpegPath !== 'ffmpeg') {
        try {
          ffmpegCommand.setFfmpegPath(effectiveFfmpegPath);
          console.log(`🚀 [Video Compression] FFmpeg command will use: ${effectiveFfmpegPath}`);
        } catch (e) {
          console.warn(`⚠️ [Video Compression] Could not set FFmpeg path, using auto-detection: ${e.message}`);
        }
      } else {
        console.log(`🚀 [Video Compression] FFmpeg command will use auto-detection`);
      }
      
      ffmpegCommand
        .videoCodec('libx264') // H.264 codec (widely supported)
        .audioCodec('aac') // AAC audio codec
        .videoBitrate(bitrate)
        .audioBitrate('128k')
        .outputOptions([
          '-preset fast', // Changed from 'medium' to 'fast' for faster compression (2-3x faster)
          '-crf 23', // Constant Rate Factor (lower = better quality, 18-28 is good range)
          '-movflags +faststart', // Enable fast start for web playback
          '-pix_fmt yuv420p', // Ensure compatibility
          '-threads 0' // Use all available CPU cores for faster processing
        ])
        .on('start', (commandLine) => {
          console.log(`🚀 [Video Compression] FFmpeg command: ${commandLine}`);
        })
        .on('progress', (progress) => {
          if (progress.percent) {
            const percent = Math.floor(progress.percent);
            // Only log every 10% to reduce log spam
            if (percent % 10 === 0 && percent > 0) {
              console.log(`⏳ [Video Compression] Progress: ${progress.percent.toFixed(1)}%`);
            }
            
            // Call progress callback if provided
            if (onProgress && typeof onProgress === 'function') {
              try {
                onProgress(progress.percent, `Mengompresi video... ${percent}%`);
              } catch (err) {
                console.warn(`⚠️ [Video Compression] Progress callback error: ${err.message}`);
              }
            }
          }
        })
        .on('end', () => {
          clearTimeout(timeoutId); // Clear timeout on success
          try {
            if (fs.existsSync(outputPath)) {
              const compressedSize = fs.statSync(outputPath).size;
              
              // Validate compressed file is not empty or too small (likely corrupt)
              if (compressedSize < 1024) { // Less than 1KB is likely corrupt
                console.error(`❌ [Video Compression] Compressed file is too small (${compressedSize} bytes), likely corrupt`);
                // Delete corrupt file
                try {
                  if (fs.existsSync(outputPath)) {
                    fs.unlinkSync(outputPath);
                    console.log(`🗑️ [Video Compression] Deleted corrupt compressed file: ${outputPath}`);
                  }
                } catch (err) {
                  console.warn(`⚠️ [Video Compression] Could not delete corrupt file: ${err.message}`);
                }
                reject(new Error('Compressed file is corrupt or too small'));
                return;
              }
              
              // Additional validation: check if file can be read (basic integrity check)
              try {
                const testRead = fs.readFileSync(outputPath, { encoding: null, flag: 'r' });
                if (!testRead || testRead.length === 0) {
                  console.error(`❌ [Video Compression] Compressed file is empty or unreadable`);
                  try {
                    if (fs.existsSync(outputPath)) {
                      fs.unlinkSync(outputPath);
                      console.log(`🗑️ [Video Compression] Deleted unreadable compressed file: ${outputPath}`);
                    }
                  } catch (err) {
                    console.warn(`⚠️ [Video Compression] Could not delete unreadable file: ${err.message}`);
                  }
                  reject(new Error('Compressed file is empty or unreadable'));
                  return;
                }
              } catch (readError) {
                console.error(`❌ [Video Compression] Cannot read compressed file: ${readError.message}`);
                try {
                  if (fs.existsSync(outputPath)) {
                    fs.unlinkSync(outputPath);
                    console.log(`🗑️ [Video Compression] Deleted unreadable compressed file: ${outputPath}`);
                  }
                } catch (err) {
                  console.warn(`⚠️ [Video Compression] Could not delete unreadable file: ${err.message}`);
                }
                reject(new Error(`Cannot read compressed file: ${readError.message}`));
                return;
              }
              
              const compressionRatio = ((1 - compressedSize / originalSize) * 100).toFixed(1);

              console.log(`✅ [Video Compression] Compression completed!`);
              console.log(`📊 [Video Compression] Original: ${(originalSize / 1024 / 1024).toFixed(2)}MB`);
              console.log(`📊 [Video Compression] Compressed: ${(compressedSize / 1024 / 1024).toFixed(2)}MB`);
              console.log(`📊 [Video Compression] Compression ratio: ${compressionRatio}%`);

              // If still too large, try more aggressive compression
              if (compressedSize > targetSizeBytes) {
                console.log(`⚠️ [Video Compression] Still too large, trying more aggressive compression...`);
                if (onProgress) {
                  try {
                    onProgress(95, 'Mengompresi video (pass kedua)...');
                  } catch (err) {
                    console.warn(`⚠️ [Video Compression] Progress callback error: ${err.message}`);
                  }
                }
                compressAggressively(inputPath, outputPath, originalSize, resolve, reject, timeoutId, onProgress);
              } else {
                // Call final progress callback
                if (onProgress) {
                  try {
                    onProgress(100, 'Kompresi selesai!');
                  } catch (err) {
                    console.warn(`⚠️ [Video Compression] Progress callback error: ${err.message}`);
                  }
                }
                resolve({
                  success: true,
                  outputPath,
                  originalSize,
                  compressedSize,
                  compressionRatio: parseFloat(compressionRatio)
                });
              }
            } else {
              reject(new Error('Compressed file was not created'));
            }
          } catch (error) {
            reject(error);
          }
        })
        .on('error', (err) => {
          clearTimeout(timeoutId); // Clear timeout on error
          console.error(`❌ [Video Compression] Error:`, err);
          reject(err);
        })
        .save(outputPath);
    });
  });
};

/**
 * Compress with default settings (when video probe fails)
 */
const compressWithDefaultSettings = (inputPath, outputPath, originalSize, resolve, reject, timeoutId) => {
  const effectiveFfmpegPath = ffmpegPath || 'ffmpeg'; // Try default if not set
  
  const ffmpegCommand = ffmpeg(inputPath);
  
  // Always set FFmpeg path explicitly if we have one
  if (effectiveFfmpegPath && effectiveFfmpegPath !== 'ffmpeg') {
    try {
      ffmpegCommand.setFfmpegPath(effectiveFfmpegPath);
      console.log(`🚀 [Video Compression] Using default settings with FFmpeg: ${effectiveFfmpegPath}`);
    } catch (e) {
      console.warn(`⚠️ [Video Compression] Could not set FFmpeg path, using auto-detection: ${e.message}`);
    }
  } else {
    console.log(`🚀 [Video Compression] Using default settings with FFmpeg auto-detection`);
  }
  
      ffmpegCommand
        .videoCodec('libx264')
        .audioCodec('aac')
        .videoBitrate('1000k')
        .audioBitrate('128k')
        .outputOptions([
          '-preset fast', // Changed from 'medium' to 'fast' for faster compression
          '-crf 23',
          '-movflags +faststart',
          '-pix_fmt yuv420p',
          '-threads 0' // Use all available CPU cores
        ])
    .on('end', () => {
      try {
        if (fs.existsSync(outputPath)) {
          const compressedSize = fs.statSync(outputPath).size;
          
          // Validate compressed file is not empty or too small (likely corrupt)
          if (compressedSize < 1024) { // Less than 1KB is likely corrupt
            console.error(`❌ [Video Compression] Compressed file is too small (${compressedSize} bytes), likely corrupt`);
            // Delete corrupt file
            try {
              if (fs.existsSync(outputPath)) {
                fs.unlinkSync(outputPath);
                console.log(`🗑️ [Video Compression] Deleted corrupt compressed file: ${outputPath}`);
              }
            } catch (err) {
              console.warn(`⚠️ [Video Compression] Could not delete corrupt file: ${err.message}`);
            }
            reject(new Error('Compressed file is corrupt or too small'));
            return;
          }
          
          // Additional validation: check if file can be read
          try {
            const testRead = fs.readFileSync(outputPath, { encoding: null, flag: 'r' });
            if (!testRead || testRead.length === 0) {
              console.error(`❌ [Video Compression] Compressed file is empty or unreadable`);
              try {
                if (fs.existsSync(outputPath)) {
                  fs.unlinkSync(outputPath);
                  console.log(`🗑️ [Video Compression] Deleted unreadable compressed file: ${outputPath}`);
                }
              } catch (err) {
                console.warn(`⚠️ [Video Compression] Could not delete unreadable file: ${err.message}`);
              }
              reject(new Error('Compressed file is empty or unreadable'));
              return;
            }
          } catch (readError) {
            console.error(`❌ [Video Compression] Cannot read compressed file: ${readError.message}`);
            try {
              if (fs.existsSync(outputPath)) {
                fs.unlinkSync(outputPath);
                console.log(`🗑️ [Video Compression] Deleted unreadable compressed file: ${outputPath}`);
              }
            } catch (err) {
              console.warn(`⚠️ [Video Compression] Could not delete unreadable file: ${err.message}`);
            }
            reject(new Error(`Cannot read compressed file: ${readError.message}`));
            return;
          }
          
          const compressionRatio = ((1 - compressedSize / originalSize) * 100).toFixed(1);
          resolve({
            success: true,
            outputPath,
            originalSize,
            compressedSize,
            compressionRatio: parseFloat(compressionRatio)
          });
        } else {
          reject(new Error('Compressed file was not created'));
        }
      } catch (error) {
        reject(error);
      }
    })
    .on('error', reject)
    .save(outputPath);
};

/**
 * More aggressive compression (if first attempt still too large)
 */
const compressAggressively = (inputPath, outputPath, originalSize, resolve, reject, timeoutId, onProgress = null) => {
  const effectiveFfmpegPath = ffmpegPath || 'ffmpeg'; // Try default if not set
  
  const ffmpegCommand = ffmpeg(inputPath);
  
  // Always set FFmpeg path explicitly if we have one
  if (effectiveFfmpegPath && effectiveFfmpegPath !== 'ffmpeg') {
    try {
      ffmpegCommand.setFfmpegPath(effectiveFfmpegPath);
      console.log(`🚀 [Video Compression] Using aggressive compression with FFmpeg: ${effectiveFfmpegPath}`);
    } catch (e) {
      console.warn(`⚠️ [Video Compression] Could not set FFmpeg path, using auto-detection: ${e.message}`);
    }
  } else {
    console.log(`🚀 [Video Compression] Using aggressive compression with FFmpeg auto-detection`);
  }
  
      ffmpegCommand
        .videoCodec('libx264')
        .audioCodec('aac')
        .videoBitrate('500k')
        .audioBitrate('96k')
        .outputOptions([
          '-preset ultrafast', // Use ultrafast for aggressive compression (fastest)
          '-crf 28', // Lower quality for smaller size
          '-movflags +faststart',
          '-pix_fmt yuv420p',
          '-vf scale=1280:720', // Scale down to 720p if needed
          '-threads 0' // Use all available CPU cores
        ])
        .on('progress', (progress) => {
          if (progress.percent && onProgress) {
            const percent = Math.min(95, Math.max(90, Math.floor(progress.percent * 0.1 + 90))); // Scale from 90-95%
            try {
              onProgress(percent, `Kompresi agresif... ${Math.floor(percent)}%`);
            } catch (err) {
              console.warn(`⚠️ [Video Compression] Progress callback error: ${err.message}`);
            }
          }
        })
    .on('end', () => {
      if (timeoutId) clearTimeout(timeoutId); // Clear timeout on success
      try {
        if (fs.existsSync(outputPath)) {
          const compressedSize = fs.statSync(outputPath).size;
          
          // Validate compressed file is not empty or too small (likely corrupt)
          if (compressedSize < 1024) { // Less than 1KB is likely corrupt
            console.error(`❌ [Video Compression] Aggressively compressed file is too small (${compressedSize} bytes), likely corrupt`);
            // Delete corrupt file
            try {
              if (fs.existsSync(outputPath)) {
                fs.unlinkSync(outputPath);
                console.log(`🗑️ [Video Compression] Deleted corrupt compressed file: ${outputPath}`);
              }
            } catch (err) {
              console.warn(`⚠️ [Video Compression] Could not delete corrupt file: ${err.message}`);
            }
            reject(new Error('Compressed file is corrupt or too small'));
            return;
          }
          
          // Additional validation: check if file can be read
          try {
            const testRead = fs.readFileSync(outputPath, { encoding: null, flag: 'r' });
            if (!testRead || testRead.length === 0) {
              console.error(`❌ [Video Compression] Aggressively compressed file is empty or unreadable`);
              try {
                if (fs.existsSync(outputPath)) {
                  fs.unlinkSync(outputPath);
                  console.log(`🗑️ [Video Compression] Deleted unreadable compressed file: ${outputPath}`);
                }
              } catch (err) {
                console.warn(`⚠️ [Video Compression] Could not delete unreadable file: ${err.message}`);
              }
              reject(new Error('Compressed file is empty or unreadable'));
              return;
            }
          } catch (readError) {
            console.error(`❌ [Video Compression] Cannot read aggressively compressed file: ${readError.message}`);
            try {
              if (fs.existsSync(outputPath)) {
                fs.unlinkSync(outputPath);
                console.log(`🗑️ [Video Compression] Deleted unreadable compressed file: ${outputPath}`);
              }
            } catch (err) {
              console.warn(`⚠️ [Video Compression] Could not delete unreadable file: ${err.message}`);
            }
            reject(new Error(`Cannot read compressed file: ${readError.message}`));
            return;
          }
          
          const compressionRatio = ((1 - compressedSize / originalSize) * 100).toFixed(1);
          console.log(`✅ [Video Compression] Aggressive compression completed!`);
          console.log(`📊 [Video Compression] Final size: ${(compressedSize / 1024 / 1024).toFixed(2)}MB`);
          
          // Call final progress callback
          if (onProgress) {
            try {
              onProgress(100, 'Kompresi selesai!');
            } catch (err) {
              console.warn(`⚠️ [Video Compression] Progress callback error: ${err.message}`);
            }
          }
          
          resolve({
            success: true,
            outputPath,
            originalSize,
            compressedSize,
            compressionRatio: parseFloat(compressionRatio)
          });
        } else {
          reject(new Error('Compressed file was not created'));
        }
      } catch (error) {
        reject(error);
      }
    })
    .on('error', (err) => {
      if (timeoutId) clearTimeout(timeoutId); // Clear timeout on error
      reject(err);
    })
    .save(outputPath);
};

/**
 * Check if FFmpeg is available
 * @returns {Promise<boolean>}
 */
export const checkFFmpegAvailable = () => {
  // Ensure detection has run (lazy initialization after dotenv.config())
  ensureDetection();
  
  return new Promise((resolve) => {
    // Try multiple methods to check FFmpeg availability
    ffmpeg.getAvailableCodecs((err, codecs) => {
      if (err) {
        console.warn('⚠️ [Video Compression] FFmpeg codecs check failed:', err.message);
        // Try alternative method: check FFmpeg version
        ffmpeg.ffprobe('', (probeErr) => {
          // If we get an error that's not "file not found", FFmpeg might be available
          // If we get "ENOENT" or "spawn ffmpeg ENOENT", FFmpeg is not installed
          if (probeErr && (probeErr.message.includes('ENOENT') || probeErr.message.includes('spawn'))) {
            console.warn('⚠️ [Video Compression] FFmpeg not found in PATH');
            resolve(false);
          } else {
            // FFmpeg might be available, but we can't be 100% sure
            console.log('✅ [Video Compression] FFmpeg appears to be available (probe check)');
            resolve(true);
          }
        });
      } else {
        console.log('✅ [Video Compression] FFmpeg is available (codecs check)');
        resolve(true);
      }
    });
  });
};

