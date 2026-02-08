import express from 'express';
import cors from 'cors';
import session from 'express-session';
import SequelizeStore from 'connect-session-sequelize';
import dotenv from 'dotenv';
import { createServer } from 'http';
import { Server } from 'socket.io';
import { fileURLToPath } from 'url';
import { dirname, join } from 'path';
import helmet from 'helmet';
import rateLimit from 'express-rate-limit';
import db from './config/Database.js';
dotenv.config();

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);

import UserRoute from './routes/UserRoute.js';
import UserPermissionRoute from './routes/UserPermissionRoute.js';
import MobilRoute from './routes/MobilRoute.js';
import AuthRoute from './routes/AuthRoute.js';
import JabatanRoute from './routes/JabatanRoute.js';
import RoleRoute from './routes/RoleRoute.js';
import PengajuanRoute from './routes/PengajuanRoute.js';
import UniversalRoute from './routes/UniversalRoute.js';
import DriverStatusRoute from './routes/DriverStatusRoute.js';
import DriverInspectionRoute from './routes/DriverInspectionRoute.js';
import ReimburseRoute from './routes/ReimburseRoute.js';
import WalletRoute from './routes/WalletRoute.js';
import CompressionSettingsRoute from './routes/CompressionSettingsRoute.js';
import LetterheadSettingsRoute from './routes/LetterheadSettingsRoute.js';
import { verifyUser } from './middleware/AuthUser.js';
import './models/associations.js';
const app = express();
const server = createServer(app);
// Environment detection (declare once at top)
const isProduction = process.env.NODE_ENV === 'production';

// Socket.IO CORS configuration dengan environment variables
const frontendUrl = process.env.FRONTEND_URL || 'http://localhost:5173';
const allowedOrigins = frontendUrl.split(',').map(url => url.trim());

const io = new Server(server, {
    cors: {
        origin: (origin, callback) => {
            // Development: allow localhost dan 127.0.0.1
            if (!origin || origin.includes('localhost') || origin.includes('127.0.0.1')) {
                return callback(null, true);
            }
            // Production: check allowed origins
            if (allowedOrigins.some(allowed => origin.includes(allowed.replace(/^https?:\/\//, '')))) {
                return callback(null, true);
            }
            // Fallback: check exact match
            if (allowedOrigins.includes(origin)) {
                return callback(null, true);
            }
            callback(new Error('Not allowed by CORS'));
        },
        methods: ["GET", "POST", "PUT", "DELETE"],
        credentials: true
    },
    // Optimasi performa
    pingTimeout: 60000,        // 60 detik timeout
    pingInterval: 25000,       // Ping setiap 25 detik
    maxHttpBufferSize: 1e6,    // 1MB buffer
    transports: ['websocket', 'polling'] // Fallback transport
});

const sessionStore = SequelizeStore(session.Store);
const store = new sessionStore({
    db: db,
    tableName: 'sessions' // Explicitly set table name to lowercase
});

// Make sequelize instance available to controllers
app.set('sequelize', db);

// Make io instance available to controllers
app.set('io', io);

app.set('trust proxy', 1);
console.log('✅ Trust proxy enabled (for Nginx reverse proxy, trust 1 hop)');

if (process.env.ENABLE_HELMET !== 'false') {
    app.use(helmet({
        contentSecurityPolicy: process.env.NODE_ENV === 'production' ? undefined : false, // Disable CSP di development untuk memudahkan debugging
        crossOriginEmbedderPolicy: false, // Allow embedding (untuk Socket.IO, dll)
        crossOriginResourcePolicy: { policy: "cross-origin" } // Allow cross-origin resources
    }));
    console.log('✅ Helmet security middleware enabled');
}

// Rate limiting - lebih ketat di production
const rateLimitEnabled = process.env.ENABLE_RATE_LIMIT !== 'false';

if (rateLimitEnabled) {
    // General rate limiter
    // trustProxy: 1 = hanya trust 1 proxy hop (Nginx), lebih aman dari trust proxy: true
    const generalLimiter = rateLimit({
        windowMs: isProduction ? 15 * 60 * 1000 : 60 * 1000, // 15 menit di production, 1 menit di development
        max: isProduction ? 100 : 1000, // 100 requests per window di production, 1000 di development
        message: 'Too many requests from this IP, please try again later.',
        standardHeaders: true,
        legacyHeaders: false,
        trustProxy: 1, // Hanya trust 1 proxy hop (Nginx), fix ERR_ERL_PERMISSIVE_TRUST_PROXY
        skip: (req) => {
            // Skip rate limiting for /api/permintaan/:id and /api/pengajuan/:id to ensure they're always accessible
            if (req.path === '/api/permintaan/:id' || req.path.match(/^\/api\/permintaan\/[^/]+$/) ||
                req.path === '/api/pengajuan/:id' || req.path.match(/^\/api\/pengajuan\/[^/]+$/)) {
                console.log('⏭️ [RATE LIMITER] Skipping rate limit for /api/permintaan/:id or /api/pengajuan/:id');
                return true;
            }
            return false;
        }
    });
    
    // Strict rate limiter untuk auth endpoints
    const authLimiter = rateLimit({
        windowMs: 15 * 60 * 1000, // 15 menit
        max: isProduction ? 5 : 20, // 5 attempts di production, 20 di development
        message: 'Too many login attempts, please try again after 15 minutes.',
        skipSuccessfulRequests: true, // Jangan hitung request yang berhasil
        trustProxy: 1, // Hanya trust 1 proxy hop (Nginx), fix ERR_ERL_PERMISSIVE_TRUST_PROXY
    });
    
    // Apply general limiter to all routes
    app.use('/api/', generalLimiter);
    
    // Apply strict limiter to auth routes
    app.use('/auth/login', authLimiter);
    app.use('/auth/register', authLimiter);
    app.use('/auth/verify-email', authLimiter);
    
    console.log('✅ Rate limiting enabled');
}

// Request logging middleware (before routes)
app.use((req, res, next) => {
  // Log ALL PUT requests
  if (req.method === 'PUT') {
    console.log('🌐 ========== PUT REQUEST DETECTED ==========');
    console.log('🌐 Method:', req.method);
    console.log('🌐 URL:', req.url);
    console.log('🌐 Path:', req.path);
    console.log('🌐 Original URL:', req.originalUrl);
    console.log('🌐 Content-Type:', req.headers['content-type']);
    console.log('🌐 User-Agent:', req.headers['user-agent']);
    
    // Special logging for approve endpoint
    if (req.url.includes('/finance/reimburse/') && req.url.includes('/approve')) {
      console.log('🌐 ========== APPROVE ENDPOINT DETECTED ==========');
      console.log('🌐 Full URL:', req.originalUrl || req.url);
      console.log('🌐 Query params:', req.query);
      console.log('🌐 Route params will be:', req.params);
      console.log('🌐 Request body (before parsing):', req.body);
    }
  }
  next();
});

// Session configuration dengan environment variables
const sessionSecret = process.env.SESSION_SECRET || 'your-secret-key-here-change-in-production';

if (!process.env.SESSION_SECRET && isProduction) {
    console.warn('⚠️ WARNING: SESSION_SECRET not set in production! Using default (INSECURE)');
}

// Session cookie configuration
// Untuk HTTP (tanpa SSL), secure harus false agar cookie bisa dikirim
// Untuk HTTPS, secure harus true
const useSecureCookie = process.env.USE_SECURE_COOKIE === 'true' || (isProduction && process.env.FRONTEND_URL?.startsWith('https://'));

app.use(session({
    secret: sessionSecret,
    store: store,
    resave: false,
    saveUninitialized: false, // Changed to false for security (only create session when needed)
    name: 'simaset.sid', // Custom session name
    cookie: { 
        secure: useSecureCookie, // true hanya jika HTTPS, false untuk HTTP
        httpOnly: true, // Prevent XSS attacks
        maxAge: 24 * 60 * 60 * 1000, // 24 hours
        sameSite: useSecureCookie ? 'strict' : 'lax', // 'lax' untuk HTTP, 'strict' untuk HTTPS
        domain: process.env.COOKIE_DOMAIN || undefined // Set domain jika perlu (misalnya .example.com)
    }
}));

console.log(`✅ Session configured: secure=${useSecureCookie}, sameSite=${useSecureCookie ? 'strict' : 'lax'}`);

// CORS configuration dengan environment variables dan fallback
const corsOptions = {
    credentials: true,
    origin: (origin, callback) => {
        // Development: allow localhost dan 127.0.0.1 (tanpa origin check untuk Postman, dll)
        if (!origin || origin.includes('localhost') || origin.includes('127.0.0.1')) {
            return callback(null, true);
        }
        
        // Production: check allowed origins
        const allowed = allowedOrigins;
        
        // Normalize origin (remove protocol and www)
        const normalizeDomain = (url) => {
            return url.replace(/^https?:\/\//, '').replace(/^www\./, '').toLowerCase();
        };
        
        const normalizedOrigin = normalizeDomain(origin);
        
        // Check if origin matches any allowed origin
        const isAllowed = allowed.some(allowedOrigin => {
            const normalizedAllowed = normalizeDomain(allowedOrigin);
            const exactMatch = origin === allowedOrigin || normalizedOrigin === normalizedAllowed;
            
            // Also check without www prefix
            const originWithoutWww = normalizedOrigin.replace(/^www\./, '');
            const allowedWithoutWww = normalizedAllowed.replace(/^www\./, '');
            const matchWithoutWww = originWithoutWww === allowedWithoutWww;
            
            return exactMatch || matchWithoutWww;
        });
        
        if (isAllowed) {
            return callback(null, true);
        }
        
        // Log for debugging
        console.log('❌ CORS blocked:', {
            origin,
            normalizedOrigin,
            allowedOrigins: allowed,
            normalizedAllowed: allowed.map(normalizeDomain)
        });
        
        callback(new Error('Not allowed by CORS'));
    },
    methods: ['GET', 'POST', 'PUT', 'DELETE', 'PATCH', 'OPTIONS'],
    allowedHeaders: ['Content-Type', 'Authorization', 'X-Requested-With'],
    exposedHeaders: ['Content-Range', 'X-Content-Range']
};

app.use(cors(corsOptions));

// CRITICAL: Log ALL incoming requests at the very beginning to see if requests reach the server
app.use((req, res, next) => {
    // Log ALL requests that might be /api/permintaan/:id or /api/pengajuan/:id
    if (req.method === 'GET' && (req.url.includes('/permintaan/') || req.originalUrl.includes('/permintaan/') ||
                                  req.url.includes('/pengajuan/') || req.originalUrl.includes('/pengajuan/'))) {
        console.log('🔥🔥🔥 [VERY FIRST MIDDLEWARE] Request received:', {
            method: req.method,
            url: req.url,
            originalUrl: req.originalUrl,
            path: req.path,
            baseUrl: req.baseUrl,
            query: req.query,
            params: req.params,
            headers: {
                host: req.headers.host,
                'user-agent': req.headers['user-agent'],
                referer: req.headers.referer
            }
        });
    }
    next();
});

// IMPORTANT: urlencoded must come BEFORE routes that use multer
// Multer will handle FormData, but urlencoded helps with other form submissions
app.use(express.urlencoded({ extended: true, limit: '100mb' })); // Increase limit for large file uploads
app.use(express.json({ limit: '100mb' })); // Increase limit for large JSON payloads
// Use absolute path for static files to ensure correct file serving
app.use('/uploads', express.static(join(__dirname, 'uploads')));
// Serve public assets (logo, etc.)
app.use('/assets', express.static(join(__dirname, 'public', 'assets')));

// CRITICAL: Register explicit route handlers BEFORE rate limiter and other middleware
// This ensures /api/permintaan/:id is matched FIRST, before rate limiter or other routes
// Express matches app.get() before app.use(), but we place it here for extra safety

// Handler for /api/permintaan/:id (with /api prefix)
// IMPORTANT: This route MUST be registered before app.use() routes to ensure it's matched first
app.get('/api/permintaan/:id', (req, res, next) => {
    console.log('🚨🚨🚨 [EXPLICIT APP ROUTE] /api/permintaan/:id MATCHED FIRST!', {
        id: req.params.id,
        path: req.path,
        url: req.url,
        originalUrl: req.originalUrl,
        baseUrl: req.baseUrl,
        method: req.method,
        headers: {
            'user-agent': req.headers['user-agent'],
            'referer': req.headers['referer']
        }
    });
    // Call verifyUser middleware manually
    verifyUser(req, res, async (err) => {
        if (err) {
            console.error('❌ [EXPLICIT APP ROUTE] verifyUser failed:', err);
            return res.status(401).json({ msg: 'Unauthorized' });
        }
        // Continue to controller
        try {
            const { getPermintaanById } = await import('./controller/Pengajuan.js');
            return await getPermintaanById(req, res, next);
            } catch (error) {
                console.error('❌ [EXPLICIT APP ROUTE] Error in /api/permintaan/:id:', error);
                if (!res.headersSent) {
                    return res.status(500).json({ msg: error?.message || String(error) || 'Internal server error' });
                }
            }
    });
});

// Handler for /permintaan/:id (without /api prefix, for Nginx rewrite)
app.get('/permintaan/:id', (req, res, next) => {
    console.log('🚨🚨🚨 [EXPLICIT APP ROUTE] /permintaan/:id MATCHED FIRST!', {
        id: req.params.id,
        path: req.path,
        url: req.url,
        originalUrl: req.originalUrl,
        baseUrl: req.baseUrl,
        method: req.method,
        headers: {
            'user-agent': req.headers['user-agent'],
            'referer': req.headers['referer']
        }
    });
    // Call verifyUser middleware manually
    verifyUser(req, res, async (err) => {
        if (err) {
            console.error('❌ [EXPLICIT APP ROUTE] verifyUser failed:', err);
            return res.status(401).json({ msg: 'Unauthorized' });
        }
        // Continue to controller
        try {
            const { getPermintaanById } = await import('./controller/Pengajuan.js');
            return await getPermintaanById(req, res, next);
            } catch (error) {
                console.error('❌ [EXPLICIT APP ROUTE] Error in /permintaan/:id:', error);
                if (!res.headersSent) {
                    return res.status(500).json({ msg: error?.message || String(error) || 'Internal server error' });
                }
            }
    });
});

// Handler for /api/pengajuan/:id (with /api prefix) - for Employee role
// IMPORTANT: This route MUST be registered before app.use() routes to ensure it's matched first
app.get('/api/pengajuan/:id', (req, res, next) => {
    console.log('🚨🚨🚨 [EXPLICIT APP ROUTE] /api/pengajuan/:id MATCHED FIRST!', {
        id: req.params.id,
        path: req.path,
        url: req.url,
        originalUrl: req.originalUrl,
        baseUrl: req.baseUrl,
        method: req.method,
        headers: {
            'user-agent': req.headers['user-agent'],
            'referer': req.headers['referer']
        }
    });
    // Call verifyUser middleware manually
    verifyUser(req, res, async (err) => {
        if (err) {
            console.error('❌ [EXPLICIT APP ROUTE] verifyUser failed:', err);
            return res.status(401).json({ msg: 'Unauthorized' });
        }
        // Continue to controller
        try {
            const { getPermintaanById } = await import('./controller/Pengajuan.js');
            return await getPermintaanById(req, res, next);
            } catch (error) {
                console.error('❌ [EXPLICIT APP ROUTE] Error in /api/pengajuan/:id:', error);
                if (!res.headersSent) {
                    return res.status(500).json({ msg: error?.message || String(error) || 'Internal server error' });
                }
            }
    });
});

// Handler for /pengajuan/:id (without /api prefix, for Nginx rewrite) - for Employee role
app.get('/pengajuan/:id', (req, res, next) => {
    console.log('🚨🚨🚨 [EXPLICIT APP ROUTE] /pengajuan/:id MATCHED FIRST!', {
        id: req.params.id,
        path: req.path,
        url: req.url,
        originalUrl: req.originalUrl,
        baseUrl: req.baseUrl,
        method: req.method,
        headers: {
            'user-agent': req.headers['user-agent'],
            'referer': req.headers['referer']
        }
    });
    // Call verifyUser middleware manually
    verifyUser(req, res, async (err) => {
        if (err) {
            console.error('❌ [EXPLICIT APP ROUTE] verifyUser failed:', err);
            return res.status(401).json({ msg: 'Unauthorized' });
        }
        // Continue to controller
        try {
            const { getPermintaanById } = await import('./controller/Pengajuan.js');
            return await getPermintaanById(req, res, next);
            } catch (error) {
                console.error('❌ [EXPLICIT APP ROUTE] Error in /pengajuan/:id:', error);
                if (!res.headersSent) {
                    return res.status(500).json({ msg: error?.message || String(error) || 'Internal server error' });
                }
            }
    });
});

// Global request logger for debugging (after explicit routes, before other routes)
app.use((req, res, next) => {
    if (req.path.includes('permintaan') || req.originalUrl.includes('permintaan') ||
        req.path.includes('pengajuan') || req.originalUrl.includes('pengajuan')) {
        console.log('🌐 [GLOBAL REQUEST] Incoming request:', {
            method: req.method,
            path: req.path,
            url: req.url,
            originalUrl: req.originalUrl,
            baseUrl: req.baseUrl,
            query: req.query,
            params: req.params
        });
    }
    next();
});

app.use(UserRoute);
app.use('/api', UserRoute); // Fallback for production
app.use(UserPermissionRoute);
app.use('/api', UserPermissionRoute); // Fallback for production
app.use(MobilRoute);
app.use('/api', MobilRoute); // Fallback for production
app.use(AuthRoute); // AuthRoute handles its own paths (login, register, me, logout, verify-email)
app.use('/api', AuthRoute); // Fallback for production
app.use(JabatanRoute);
app.use('/api', JabatanRoute); // Fallback for production
app.use(RoleRoute);
app.use('/api', RoleRoute); // Fallback for production
// Register PengajuanRoute with logging
app.use((req, res, next) => {
    if (req.path.includes('/permintaan/') || req.path.includes('/pengajuan/') ||
        req.originalUrl.includes('/permintaan/') || req.originalUrl.includes('/pengajuan/')) {
        console.log('🛣️ [ROUTE REGISTRATION] Request to PengajuanRoute:', {
            method: req.method,
            path: req.path,
            url: req.url,
            originalUrl: req.originalUrl,
            baseUrl: req.baseUrl
        });
    }
    next();
});
// Public route for verify pengajuan (no auth required) - MUST be before PengajuanRoute
app.get('/verify/pengajuan/:id', async (req, res) => {
    try {
        const { verifyPengajuan } = await import('./controller/Pengajuan.js');
        await verifyPengajuan(req, res);
    } catch (error) {
        console.error('❌ [VERIFY PENGAJUAN] Error:', error);
        if (!res.headersSent) {
            res.status(500).json({ success: false, msg: error?.message || 'Internal server error' });
        }
    }
});
app.get('/api/verify/pengajuan/:id', async (req, res) => {
    try {
        const { verifyPengajuan } = await import('./controller/Pengajuan.js');
        await verifyPengajuan(req, res);
    } catch (error) {
        console.error('❌ [VERIFY PENGAJUAN] Error:', error);
        if (!res.headersSent) {
            res.status(500).json({ success: false, msg: error?.message || 'Internal server error' });
        }
    }
});

app.use(PengajuanRoute);
app.use('/api', PengajuanRoute); // Fallback for production - register with /api prefix

// Log registered routes for debugging
console.log('✅ Routes registered:');
console.log('   - GET /api/permintaan/:id (explicit handler)');
console.log('   - GET /permintaan/:id (explicit handler)');
console.log('   - GET /api/pengajuan/:id (explicit handler for Employee)');
console.log('   - GET /pengajuan/:id (explicit handler for Employee)');
console.log('   - PengajuanRoute (with and without /api prefix)');

// Debug: Log all incoming requests to see what's happening
app.use((req, res, next) => {
    if (req.path.includes('/permintaan/') || req.originalUrl.includes('/permintaan/') ||
        req.path.includes('/pengajuan/') || req.originalUrl.includes('/pengajuan/')) {
        console.log('🔍 [DEBUG] All requests filter - permintaan/pengajuan:', {
            method: req.method,
            path: req.path,
            url: req.url,
            originalUrl: req.originalUrl,
            baseUrl: req.baseUrl,
            route: req.route?.path
        });
    }
    next();
});

app.use(UniversalRoute);
app.use('/api', UniversalRoute); // Fallback for production
app.use(DriverStatusRoute);
app.use('/api', DriverStatusRoute); // Fallback for production
app.use('/driver', DriverInspectionRoute);
app.use('/api/driver', DriverInspectionRoute); // Fallback for production
app.use('/', ReimburseRoute);
app.use('/api', ReimburseRoute); // Fallback for production
app.use('/', WalletRoute);
app.use('/api', WalletRoute); // Fallback for production
app.use('/', CompressionSettingsRoute);
app.use('/api', CompressionSettingsRoute); // Fallback for production
app.use('/', LetterheadSettingsRoute);
app.use('/api', LetterheadSettingsRoute); // Fallback for production


// 404 handler - catch all unmatched routes for debugging
app.use((req, res, next) => {
    if (req.path.includes('/permintaan/') || req.originalUrl.includes('/permintaan/')) {
        console.log('❌ [404 HANDLER] Unmatched route for permintaan:', {
            method: req.method,
            path: req.path,
            url: req.url,
            originalUrl: req.originalUrl,
            baseUrl: req.baseUrl,
            route: req.route?.path,
            params: req.params,
            query: req.query
        });
    }
    res.status(404).json({ 
        msg: "Route tidak ditemukan",
        path: req.path,
        url: req.url,
        originalUrl: req.originalUrl,
        method: req.method
    });
});

// Health check endpoint untuk monitoring
app.get('/health', async (req, res) => {
    try {
        await db.authenticate();
        res.json({ 
            status: 'ok', 
            database: 'connected',
            timestamp: new Date().toISOString()
        });
    } catch (error) {
        res.status(503).json({ 
            status: 'error', 
            database: 'disconnected',
            error: process.env.NODE_ENV === 'production' ? 'Database connection failed' : (error?.message || String(error) || 'Unknown error'),
            timestamp: new Date().toISOString()
        });
    }
});

// Error handling middleware dengan security untuk production
app.use((err, req, res, next) => {
    const isProduction = process.env.NODE_ENV === 'production';
    
    // Log error (selalu log untuk debugging)
    console.error('❌ Global error handler triggered');
    console.error('❌ Error:', err);
    console.error('❌ Error message:', err?.message || String(err) || 'Unknown error');
    if (!isProduction && err?.stack) {
        // Hanya log stack trace di development jika ada
        console.error('❌ Error stack:', err.stack);
    }
    console.error('❌ Request URL:', req.url);
    console.error('❌ Request method:', req.method);
    
    // Determine error message
    let message = 'Internal server error';
    let statusCode = 500;
    
    if (err && typeof err === 'object' && err.message) {
        message = err.message;
        // Don't expose internal errors in production
        if (isProduction && message.includes('password') || message.includes('secret')) {
            message = 'Internal server error';
        }
    } else if (typeof err === 'string') {
        message = err;
    }
    
    // Handle specific error types
    if (message.includes('Images Only')) {
        return res.status(400).json({ msg: 'Hanya file gambar yang diperbolehkan (JPEG, JPG, PNG, GIF)' });
    }
    if (err && err.code === 'LIMIT_FILE_SIZE') {
        return res.status(400).json({ msg: 'Ukuran file terlalu besar (maksimal 1MB)' });
    }
    if (err && err.name === 'ValidationError') {
        statusCode = 400;
    }
    if (err && err.name === 'UnauthorizedError') {
        statusCode = 401;
        message = 'Unauthorized';
    }
    
    // Response: jangan expose stack trace di production
    res.status(statusCode).json({ 
        msg: message,
        ...(isProduction || !err?.stack ? {} : { stack: err.stack }) // Hanya kirim stack di development jika ada
    });
});

// store.sync();

// WebSocket connection handling dengan optimasi
io.on('connection', (socket) => {
    console.log('User connected:', socket.id);
    
    // Join user to their role-based room and user-specific room
    socket.on('join-room', (data) => {
        console.log('Join-room event received:', data);
        if (typeof data === 'string') {
            // Backward compatibility: if only role is passed
            socket.join(data);
            console.log(`User ${socket.id} joined room: ${data}`);
        } else if (data.role && data.userId) {
            // Normalize role to match backend room names (capitalized)
            // Backend uses capitalized role names: 'Finance', 'Employee', 'Driver', etc.
            let normalizedRole = data.role;
            if (typeof normalizedRole === 'string') {
                // Capitalize first letter and keep rest as-is
                normalizedRole = normalizedRole.charAt(0).toUpperCase() + normalizedRole.slice(1).toLowerCase();
            }
            
            // New format: join both role and user-specific rooms
            socket.join(normalizedRole);
            socket.join(`user-${data.userId}`);
            console.log(`User ${socket.id} joined rooms: ${normalizedRole} (from ${data.role}) and user-${data.userId}`);
            
            // Debug: Check if the role matches expected values
            if (normalizedRole === 'Superadmin' || normalizedRole === 'Administrator' || normalizedRole === 'Human Resource Development') {
                console.log(`✅ Admin role detected: ${normalizedRole} for user ${data.userId}`);
            } else if (normalizedRole === 'Employee') {
                console.log(`✅ Employee role detected: ${normalizedRole} for user ${data.userId}`);
            } else if (normalizedRole === 'Finance') {
                console.log(`✅ Finance role detected: ${normalizedRole} for user ${data.userId}`);
            } else {
                console.log(`⚠️ Other role: ${normalizedRole} for user ${data.userId}`);
            }
        }
        
        // List all rooms this socket is in
        console.log(`User ${socket.id} is now in rooms:`, Array.from(socket.rooms));
        
        // Debug: Check room sizes
        if (data.role) {
            let normalizedRole = data.role;
            if (typeof normalizedRole === 'string') {
                normalizedRole = normalizedRole.charAt(0).toUpperCase() + normalizedRole.slice(1).toLowerCase();
            }
            const roomSize = io.sockets.adapter.rooms.get(normalizedRole)?.size || 0;
            console.log(`Room ${normalizedRole} now has ${roomSize} clients`);
        }
        if (data.userId) {
            const userRoomSize = io.sockets.adapter.rooms.get(`user-${data.userId}`)?.size || 0;
            console.log(`Room user-${data.userId} now has ${userRoomSize} clients`);
        }
    });
    
    // Handle disconnection dengan cleanup
    socket.on('disconnect', (reason) => {
        console.log(`User ${socket.id} disconnected:`, reason);
        // Socket.io otomatis cleanup room membership
    });
    
    // Handle connection errors
    socket.on('error', (error) => {
        console.error(`Socket error for ${socket.id}:`, error);
    });
    
    // Handle client errors
    socket.on('client_error', (error) => {
        console.error(`Client error from ${socket.id}:`, error);
    });
});

// Handle connection errors at server level
io.on('connect_error', (error) => {
    console.error('Server connection error:', error);
});

// Make io available globally
app.set('io', io);
global.io = io;

// Server startup dengan environment variables
const PORT = process.env.APP_PORT || process.env.PORT || 5000;
const NODE_ENV = process.env.NODE_ENV || 'development';

// Test database connection sebelum start server
const startServer = async () => {
    try {
        // Test database connection
        await db.authenticate();
        console.log('✅ Database connection established successfully');
        
        // Log registered routes for debugging
        console.log('\n📋 Registered Routes Summary:');
        console.log('   ✅ GET /api/permintaan/:id (explicit handler)');
        console.log('   ✅ GET /permintaan/:id (explicit handler)');
        console.log('   ✅ PengajuanRoute registered (with and without /api prefix)');
        console.log('   ✅ All other routes registered\n');
        
        // Start server
server.listen(PORT, () => {
    console.log('========================================');
    console.log('🚀 Server up and running with WebSocket support');
    console.log(`📡 Environment: ${NODE_ENV}`);
    console.log(`🌐 Port: ${PORT}`);
    console.log(`🔗 Frontend URL: ${frontendUrl}`);
    console.log(`🔒 Secure cookies: ${isProduction ? 'Yes (HTTPS required)' : 'No (HTTP allowed)'}`);
    console.log('========================================');
});
    } catch (error) {
        console.error('❌ Failed to start server:');
        
        // Safe error handling - handle all possible error types
        let errorMessage = 'Unknown error';
        let errorType = 'Unknown';
        let errorStack = null;
        
        if (error === null || error === undefined) {
            errorMessage = 'Error is null or undefined';
            errorType = 'Null/Undefined';
        } else if (error instanceof Error) {
            errorType = error.constructor?.name || 'Error';
            errorMessage = error.message || String(error);
            errorStack = error.stack;
        } else if (typeof error === 'string') {
            errorMessage = error;
            errorType = 'String';
        } else if (typeof error === 'object') {
            errorType = error.constructor?.name || 'Object';
            errorMessage = error.message || error.toString() || JSON.stringify(error);
            errorStack = error.stack;
        } else {
            errorMessage = String(error);
            errorType = typeof error;
        }
        
        console.error('❌ Error type:', errorType);
        console.error('❌ Error message:', errorMessage);
        if (errorStack) {
            console.error('❌ Error stack:', errorStack);
        }
        console.error('❌ Full error object:', error);
        console.error('❌ Please check your database configuration in .env file');
        console.error('❌ Make sure database server is running and credentials are correct');
        process.exit(1);
    }
};

startServer();
