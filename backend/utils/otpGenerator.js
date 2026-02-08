// Generate 6-digit OTP
export const generateOTP = () => {
    return Math.floor(100000 + Math.random() * 900000).toString();
};

// Generate OTP expiry time (30 minutes from now)
export const generateOTPExpiry = () => {
    const now = new Date();
    const expiry = new Date(now.getTime() + (30 * 60 * 1000)); // 30 minutes
    return expiry;
};

// Check if OTP is expired
export const isOTPExpired = (expiryDate) => {
    if (!expiryDate) return true;
    const now = new Date();
    return now > new Date(expiryDate);
};

// Format OTP expiry for display
export const formatOTPExpiry = (expiryDate) => {
    if (!expiryDate) return null;
    return new Date(expiryDate).toLocaleString('id-ID', {
        weekday: 'long',
        year: 'numeric',
        month: 'long',
        day: 'numeric',
        hour: '2-digit',
        minute: '2-digit',
        second: '2-digit',
        timeZone: 'Asia/Jakarta'
    }) + ' WIB';
};
