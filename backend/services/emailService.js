import * as brevo from '@getbrevo/brevo';
import dotenv from 'dotenv';
import path from 'path';
import fs from 'fs';
import { fileURLToPath } from 'url';

dotenv.config();

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

// Initialize Brevo only if API key is provided
let brevoApiInstance = null;
let brevoApiKey = null;
if (process.env.BREVO_API_KEY && process.env.BREVO_API_KEY.trim() !== '') {
  brevoApiKey = process.env.BREVO_API_KEY.trim();
  brevoApiInstance = new brevo.TransactionalEmailsApi();
  brevoApiInstance.setApiKey(brevo.TransactionalEmailsApiApiKeys.apiKey, brevoApiKey);
  console.log('✅ [Email] Brevo API initialized successfully');
  console.log('✅ [Email] BREVO_API_KEY length:', brevoApiKey.length, 'characters');
} else {
  console.warn('⚠️ [Email] BREVO_API_KEY not configured in .env file. Email functionality will be disabled.');
  console.warn('⚠️ [Email] To enable email, add BREVO_API_KEY to your .env file');
}

// Base URL untuk link di email (frontend URL)
const BASE_URL = process.env.FRONTEND_URL || process.env.BASE_URL || 'http://localhost:5173';

/**
 * Generate email template dengan branding PT MALAKA UTAMA
 */
const generateEmailTemplate = ({ title, greeting, content, actionText, actionUrl, footerNote }) => {
  return `
<!DOCTYPE html>
<html lang="id">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>${title}</title>
  <style>
    body {
      font-family: Arial, sans-serif;
      line-height: 1.6;
      color: #333;
      margin: 0;
      padding: 0;
      background-color: #f5f5f5;
    }
    .email-container {
      max-width: 600px;
      margin: 0 auto;
      background-color: #ffffff;
    }
    .header {
      background: linear-gradient(135deg, #1B5E20 0%, #2E7D32 100%);
      color: white;
      padding: 30px 20px;
      text-align: center;
    }
    .header h1 {
      margin: 0;
      font-size: 24px;
      font-weight: bold;
    }
    .content {
      padding: 30px 20px;
    }
    .greeting {
      font-size: 16px;
      margin-bottom: 20px;
    }
    .message {
      font-size: 14px;
      color: #555;
      margin-bottom: 20px;
      line-height: 1.8;
    }
    .button-container {
      text-align: center;
      margin: 30px 0;
    }
    .button {
      display: inline-block;
      background-color: #1B5E20;
      color: white !important;
      padding: 12px 30px;
      text-decoration: none;
      border-radius: 5px;
      font-weight: bold;
      font-size: 14px;
    }
    .button:hover {
      background-color: #2E7D32;
    }
    .footer {
      background-color: #f5f5f5;
      padding: 20px;
      text-align: center;
      font-size: 12px;
      color: #666;
      border-top: 1px solid #e0e0e0;
    }
    .footer p {
      margin: 5px 0;
    }
    .info-box {
      background-color: #f9f9f9;
      border-left: 4px solid #1B5E20;
      padding: 15px;
      margin: 20px 0;
      border-radius: 4px;
    }
    .info-box strong {
      color: #1B5E20;
    }
  </style>
</head>
<body>
  <div class="email-container">
    <div class="header">
      <h1>PT MALAKA UTAMA</h1>
    </div>
    <div class="content">
      <div class="greeting">
        ${greeting}
      </div>
      <div class="message">
        ${content}
      </div>
      ${actionUrl && actionText ? `
      <div class="button-container">
        <a href="${actionUrl}" class="button">${actionText}</a>
      </div>
      ` : ''}
      ${footerNote ? `
      <div class="info-box">
        <p><strong>Catatan:</strong> ${footerNote}</p>
      </div>
      ` : ''}
    </div>
    <div class="footer">
      <p><strong>PT MALAKA UTAMA</strong></p>
      <p>Email: info@malakautama.com | Telp: (021) 1234-5678</p>
      <p>Website: www.malakautama.com</p>
      <p>&copy; ${new Date().getFullYear()} PT MALAKA UTAMA. All rights reserved.</p>
    </div>
  </div>
</body>
</html>
  `.trim();
};

/**
 * Send email menggunakan Brevo (Sendinblue)
 */
const sendEmail = async ({ to, subject, html, from = null, attachments = null }) => {
  try {
    if (!brevoApiInstance) {
      console.warn('⚠️ [Email] BREVO_API_KEY not configured, skipping email send');
      return { success: false, error: 'BREVO_API_KEY not configured' };
    }

    if (!to || !subject || !html) {
      console.error('❌ [Email] Missing required parameters: to, subject, or html');
      return { success: false, error: 'Missing required parameters' };
    }

    // Use sender from .env or default
    // Brevo requires verified sender email, so use the one from .env or Brevo default
    const defaultSender = process.env.BREVO_SENDER_EMAIL || 'noreply@malakautama.com';
    const defaultSenderName = process.env.BREVO_SENDER_NAME || 'PT MALAKA UTAMA';
    const senderEmailToUse = from || defaultSender;
    
    // Parse sender email and name
    const senderMatch = senderEmailToUse.match(/^(.+?)\s*<(.+)>$/);
    const senderEmail = senderMatch ? senderMatch[2] : senderEmailToUse;
    const senderName = senderMatch ? senderMatch[1].trim() : defaultSenderName;
    
    console.log('📧 [Email] Sender email:', senderEmail);
    console.log('📧 [Email] Sender name:', senderName);

    // Prepare recipients
    const recipients = Array.isArray(to) ? to : [to];
    const sendSmtpEmail = new brevo.SendSmtpEmail();
    sendSmtpEmail.sender = { name: senderName, email: senderEmail };
    sendSmtpEmail.to = recipients.map(email => ({ email }));
    sendSmtpEmail.subject = subject;
    
    // Add attachments if provided (for inline images with CID)
    if (attachments && Array.isArray(attachments) && attachments.length > 0) {
      sendSmtpEmail.attachment = attachments;
      console.log('📧 [Email] Adding', attachments.length, 'attachment(s)');
      attachments.forEach((att, index) => {
        console.log(`📧 [Email] Attachment ${index + 1}:`, {
          name: att.name,
          hasContent: !!att.content,
          contentLength: att.content ? att.content.length : 0,
          contentId: att.contentId || 'N/A'
        });
      });
    }
    
    // Use template ID if available, otherwise use HTML content
    if (process.env.BREVO_TEMPLATE_ID && process.env.BREVO_TEMPLATE_ID.trim() !== '') {
      sendSmtpEmail.templateId = parseInt(process.env.BREVO_TEMPLATE_ID.trim());
      console.log('📧 [Email] Using Brevo template ID:', sendSmtpEmail.templateId);
      // Template parameters (if template uses variables)
      if (process.env.BREVO_TEMPLATE_PARAMS) {
        try {
          sendSmtpEmail.params = JSON.parse(process.env.BREVO_TEMPLATE_PARAMS);
        } catch (e) {
          console.warn('⚠️ [Email] Invalid BREVO_TEMPLATE_PARAMS JSON, ignoring');
        }
      }
    } else {
      sendSmtpEmail.htmlContent = html;
      console.log('📧 [Email] Using HTML content (no template ID configured)');
    }

    const data = await brevoApiInstance.sendTransacEmail(sendSmtpEmail);

    console.log('✅ [Email] Email sent successfully to:', to, 'Message ID:', data.messageId);
    return { success: true, data };
  } catch (error) {
    console.error('❌ [Email] Exception sending email:', error);
    return { success: false, error: error.message || error };
  }
};

/**
 * Email templates untuk berbagai jenis notifikasi
 */

// 1. Reimburse Submitted
export const sendReimburseSubmittedEmail = async (userEmail, userName, data) => {
  const { amount, tripInfo, description, submitterRole } = data;
  const content = `
    Pengajuan reimburse Anda telah berhasil dikirim ke Finance untuk ditinjau.
    <br><br>
    <strong>Detail Pengajuan:</strong><br>
    • Jumlah: Rp ${parseFloat(amount).toLocaleString('id-ID')}<br>
    • Perjalanan: ${tripInfo || 'Tidak ada informasi'}<br>
    • Deskripsi: ${description || 'Tidak ada deskripsi'}
    <br><br>
    Anda akan menerima notifikasi melalui aplikasi setelah Finance meninjau pengajuan Anda.
  `;

  const html = generateEmailTemplate({
    title: 'Pengajuan Reimburse Dikirim',
    greeting: `Halo ${userName},`,
    content: content,
    actionText: 'Lihat Detail',
    actionUrl: `${BASE_URL}/reimburse/history`,
    footerNote: 'Pengajuan Anda sedang dalam proses peninjauan oleh Finance.'
  });

  return await sendEmail({
    to: userEmail,
    subject: 'Pengajuan Reimburse Dikirim - PT MALAKA UTAMA',
    html: html
  });
};

// 2. Reimburse Approved
export const sendReimburseApprovedEmail = async (userEmail, userName, data) => {
  const { amount, approvedAmount, isPartial, partialReason, tripInfo } = data;
  const amountText = isPartial 
    ? `Rp ${parseFloat(approvedAmount).toLocaleString('id-ID')} (dari Rp ${parseFloat(amount).toLocaleString('id-ID')})`
    : `Rp ${parseFloat(approvedAmount).toLocaleString('id-ID')}`;
  
  const content = `
    Pengajuan reimburse Anda telah <strong style="color: #1B5E20;">DISETUJUI</strong> oleh Finance.
    <br><br>
    <strong>Detail Persetujuan:</strong><br>
    • Jumlah yang Disetujui: ${amountText}<br>
    • Perjalanan: ${tripInfo || 'Tidak ada informasi'}
    ${isPartial && partialReason ? `<br>• Alasan Pemotongan: ${partialReason}` : ''}
    <br><br>
    ${isPartial ? 'Reimburse Anda disetujui sebagian. Silakan cek detail untuk informasi lebih lanjut.' : 'Dana akan segera ditransfer ke rekening Anda sesuai dengan informasi yang telah Anda berikan.'}
  `;

  const html = generateEmailTemplate({
    title: 'Reimburse Disetujui',
    greeting: `Halo ${userName},`,
    content: content,
    actionText: 'Lihat Detail',
    actionUrl: `${BASE_URL}/reimburse/history`,
    footerNote: isPartial ? 'Reimburse Anda disetujui sebagian. Silakan hubungi Finance jika ada pertanyaan.' : 'Dana akan ditransfer dalam 1-3 hari kerja.'
  });

  return await sendEmail({
    to: userEmail,
    subject: 'Reimburse Disetujui - PT MALAKA UTAMA',
    html: html
  });
};

// 3. Reimburse Rejected
export const sendReimburseRejectedEmail = async (userEmail, userName, data) => {
  const { amount, rejectionReason, tripInfo } = data;
  const content = `
    Pengajuan reimburse Anda telah <strong style="color: #d32f2f;">DITOLAK</strong> oleh Finance.
    <br><br>
    <strong>Detail Pengajuan:</strong><br>
    • Jumlah: Rp ${parseFloat(amount).toLocaleString('id-ID')}<br>
    • Perjalanan: ${tripInfo || 'Tidak ada informasi'}<br>
    • Alasan Penolakan: ${rejectionReason || 'Tidak ada alasan yang diberikan'}
    <br><br>
    Anda dapat mengajukan ulang reimburse dengan memperbaiki data sesuai alasan penolakan di atas.
  `;

  const html = generateEmailTemplate({
    title: 'Reimburse Ditolak',
    greeting: `Halo ${userName},`,
    content: content,
    actionText: 'Ajukan Ulang',
    actionUrl: `${BASE_URL}/reimburse/history`,
    footerNote: 'Silakan perbaiki data pengajuan sesuai alasan penolakan dan ajukan ulang.'
  });

  return await sendEmail({
    to: userEmail,
    subject: 'Reimburse Ditolak - PT MALAKA UTAMA',
    html: html
  });
};

// 4. Advance Submitted
export const sendAdvanceSubmittedEmail = async (userEmail, userName, data) => {
  const { amount, title, description } = data;
  const content = `
    Pengajuan dana advance Anda telah berhasil dikirim ke Finance untuk ditinjau.
    <br><br>
    <strong>Detail Pengajuan:</strong><br>
    • Judul: ${title || 'Tidak ada judul'}<br>
    • Jumlah: Rp ${parseFloat(amount).toLocaleString('id-ID')}<br>
    • Deskripsi: ${description || 'Tidak ada deskripsi'}
    <br><br>
    Anda akan menerima notifikasi melalui aplikasi setelah Finance meninjau pengajuan Anda.
  `;

  const html = generateEmailTemplate({
    title: 'Pengajuan Dana Advance Dikirim',
    greeting: `Halo ${userName},`,
    content: content,
    actionText: 'Lihat Detail',
    actionUrl: `${BASE_URL}/wallet/history`,
    footerNote: 'Pengajuan Anda sedang dalam proses peninjauan oleh Finance.'
  });

  return await sendEmail({
    to: userEmail,
    subject: 'Pengajuan Dana Advance Dikirim - PT MALAKA UTAMA',
    html: html
  });
};

// 5. Advance Approved
export const sendAdvanceApprovedEmail = async (userEmail, userName, data) => {
  const { amount, approvedAmount, title } = data;
  const content = `
    Pengajuan dana advance Anda telah <strong style="color: #1B5E20;">DISETUJUI</strong> oleh Finance.
    <br><br>
    <strong>Detail Persetujuan:</strong><br>
    • Judul: ${title || 'Tidak ada judul'}<br>
    • Jumlah yang Disetujui: Rp ${parseFloat(approvedAmount || amount).toLocaleString('id-ID')}
    <br><br>
    Dana advance telah ditambahkan ke saldo Anda dan dapat digunakan untuk keperluan perjalanan.
  `;

  const html = generateEmailTemplate({
    title: 'Dana Advance Disetujui',
    greeting: `Halo ${userName},`,
    content: content,
    actionText: 'Lihat Saldo',
    actionUrl: `${BASE_URL}/wallet/history`,
    footerNote: 'Dana advance telah ditambahkan ke saldo Anda dan siap digunakan.'
  });

  return await sendEmail({
    to: userEmail,
    subject: 'Dana Advance Disetujui - PT MALAKA UTAMA',
    html: html
  });
};

// 6. Advance Rejected
export const sendAdvanceRejectedEmail = async (userEmail, userName, data) => {
  const { amount, rejectionReason, title } = data;
  const content = `
    Pengajuan dana advance Anda telah <strong style="color: #d32f2f;">DITOLAK</strong> oleh Finance.
    <br><br>
    <strong>Detail Pengajuan:</strong><br>
    • Judul: ${title || 'Tidak ada judul'}<br>
    • Jumlah: Rp ${parseFloat(amount).toLocaleString('id-ID')}<br>
    • Alasan Penolakan: ${rejectionReason || 'Tidak ada alasan yang diberikan'}
    <br><br>
    Anda dapat mengajukan ulang dana advance dengan memperbaiki data sesuai alasan penolakan di atas.
  `;

  const html = generateEmailTemplate({
    title: 'Dana Advance Ditolak',
    greeting: `Halo ${userName},`,
    content: content,
    actionText: 'Ajukan Ulang',
    actionUrl: `${BASE_URL}/wallet/history`,
    footerNote: 'Silakan perbaiki data pengajuan sesuai alasan penolakan dan ajukan ulang.'
  });

  return await sendEmail({
    to: userEmail,
    subject: 'Dana Advance Ditolak - PT MALAKA UTAMA',
    html: html
  });
};

// 7. Pengajuan (Car Request) Submitted
export const sendPengajuanSubmittedEmail = async (userEmail, userName, data) => {
  const { purpose, destination, carInfo, borrowDate, returnDate } = data;
  const content = `
    Pengajuan peminjaman kendaraan Anda telah berhasil dikirim ke HRD untuk ditinjau.
    <br><br>
    <strong>Detail Pengajuan:</strong><br>
    • Tujuan: ${destination || 'Tidak ada tujuan'}<br>
    • Keperluan: ${purpose || 'Tidak ada keperluan'}<br>
    • Mobil: ${carInfo || 'Belum dipilih'}<br>
    • Waktu Pinjam: ${borrowDate || 'Tidak ada tanggal'}<br>
    • Waktu Kembali: ${returnDate || 'Tidak ada tanggal'}
    <br><br>
    Anda akan menerima notifikasi melalui aplikasi setelah HRD meninjau dan memilih mobil serta driver untuk pengajuan Anda.
  `;

  const html = generateEmailTemplate({
    title: 'Pengajuan Peminjaman Kendaraan Dikirim',
    greeting: `Halo ${userName},`,
    content: content,
    actionText: 'Lihat Detail',
    actionUrl: `${BASE_URL}/pengajuan`,
    footerNote: 'Pengajuan Anda sedang dalam proses peninjauan oleh HRD.'
  });

  return await sendEmail({
    to: userEmail,
    subject: 'Pengajuan Peminjaman Kendaraan Dikirim - PT MALAKA UTAMA',
    html: html
  });
};

// 8. Pengajuan Approved (with car and driver assigned)
export const sendPengajuanApprovedEmail = async (userEmail, userName, data) => {
  const { purpose, destination, carInfo, driverName, borrowDate, returnDate } = data;
  const content = `
    Pengajuan peminjaman kendaraan Anda telah <strong style="color: #1B5E20;">DISETUJUI</strong> oleh HRD.
    <br><br>
    <strong>Detail Persetujuan:</strong><br>
    • Tujuan: ${destination || 'Tidak ada tujuan'}<br>
    • Keperluan: ${purpose || 'Tidak ada keperluan'}<br>
    • Mobil: ${carInfo || 'Tidak ada mobil'}<br>
    • Driver: ${driverName || 'Belum ditentukan'}<br>
    • Waktu Pinjam: ${borrowDate || 'Tidak ada tanggal'}<br>
    • Waktu Kembali: ${returnDate || 'Tidak ada tanggal'}
    <br><br>
    Silakan koordinasi dengan driver yang ditentukan untuk persiapan perjalanan.
  `;

  const html = generateEmailTemplate({
    title: 'Pengajuan Peminjaman Kendaraan Disetujui',
    greeting: `Halo ${userName},`,
    content: content,
    actionText: 'Lihat Detail',
    actionUrl: `${BASE_URL}/pengajuan`,
    footerNote: 'Pastikan untuk melakukan inspeksi mobil sebelum berangkat dan return setelah kembali.'
  });

  return await sendEmail({
    to: userEmail,
    subject: 'Pengajuan Peminjaman Kendaraan Disetujui - PT MALAKA UTAMA',
    html: html
  });
};

// 9. Pengajuan Rejected
export const sendPengajuanRejectedEmail = async (userEmail, userName, data) => {
  const { purpose, destination, rejectionReason } = data;
  const content = `
    Pengajuan peminjaman kendaraan Anda telah <strong style="color: #d32f2f;">DITOLAK</strong> oleh HRD.
    <br><br>
    <strong>Detail Pengajuan:</strong><br>
    • Tujuan: ${destination || 'Tidak ada tujuan'}<br>
    • Keperluan: ${purpose || 'Tidak ada keperluan'}<br>
    • Alasan Penolakan: ${rejectionReason || 'Tidak ada alasan yang diberikan'}
    <br><br>
    Anda dapat mengajukan ulang peminjaman kendaraan dengan memperbaiki data sesuai alasan penolakan di atas.
  `;

  const html = generateEmailTemplate({
    title: 'Pengajuan Peminjaman Kendaraan Ditolak',
    greeting: `Halo ${userName},`,
    content: content,
    actionText: 'Ajukan Ulang',
    actionUrl: `${BASE_URL}/pengajuan`,
    footerNote: 'Silakan perbaiki data pengajuan sesuai alasan penolakan dan ajukan ulang.'
  });

  return await sendEmail({
    to: userEmail,
    subject: 'Pengajuan Peminjaman Kendaraan Ditolak - PT MALAKA UTAMA',
    html: html
  });
};

// 10. Return Approved (Pengembalian Mobil Disetujui)
export const sendReturnApprovedEmail = async (userEmail, userName, data) => {
  const { carInfo, returnDate, approverName } = data;
  const content = `
    Pengembalian mobil Anda telah <strong style="color: #1B5E20;">DISETUJUI</strong> oleh ${approverName || 'Cars Coordinator'}.
    <br><br>
    <strong>Detail Pengembalian:</strong><br>
    • Mobil: ${carInfo || 'Tidak ada informasi'}<br>
    • Tanggal Pengembalian: ${returnDate || 'Tidak ada tanggal'}
    <br><br>
    Terima kasih telah menggunakan kendaraan perusahaan dengan baik. Perjalanan Anda telah selesai.
  `;

  const html = generateEmailTemplate({
    title: 'Pengembalian Mobil Disetujui',
    greeting: `Halo ${userName},`,
    content: content,
    actionText: 'Lihat Detail',
    actionUrl: `${BASE_URL}/pengajuan`,
    footerNote: 'Perjalanan Anda telah selesai. Terima kasih!'
  });

  return await sendEmail({
    to: userEmail,
    subject: 'Pengembalian Mobil Disetujui - PT MALAKA UTAMA',
    html: html
  });
};

// 11. Inspection Required (Driver perlu inspeksi)
export const sendInspectionRequiredEmail = async (userEmail, userName, data) => {
  const { carInfo, tripInfo } = data;
  const content = `
    Anda diminta untuk melakukan inspeksi mobil sebelum perjalanan.
    <br><br>
    <strong>Detail Inspeksi:</strong><br>
    • Mobil: ${carInfo || 'Tidak ada informasi'}<br>
    • Perjalanan: ${tripInfo || 'Tidak ada informasi'}
    <br><br>
    Silakan lakukan inspeksi mobil sesuai dengan checklist yang tersedia di aplikasi sebelum berangkat.
  `;

  const html = generateEmailTemplate({
    title: 'Inspeksi Mobil Diperlukan',
    greeting: `Halo ${userName},`,
    content: content,
    actionText: 'Lakukan Inspeksi',
    actionUrl: `${BASE_URL}/permintaan`,
    footerNote: 'Pastikan untuk melakukan inspeksi dengan teliti sebelum memulai perjalanan.'
  });

  return await sendEmail({
    to: userEmail,
    subject: 'Inspeksi Mobil Diperlukan - PT MALAKA UTAMA',
    html: html
  });
};

// 12. Inspection Rejected
export const sendInspectionRejectedEmail = async (userEmail, userName, data) => {
  const { carInfo, rejectionReason } = data;
  const content = `
    Hasil inspeksi mobil Anda telah <strong style="color: #d32f2f;">DITOLAK</strong> oleh Cars Coordinator.
    <br><br>
    <strong>Detail Inspeksi:</strong><br>
    • Mobil: ${carInfo || 'Tidak ada informasi'}<br>
    • Alasan Penolakan: ${rejectionReason || 'Tidak ada alasan yang diberikan'}
    <br><br>
    Silakan lakukan inspeksi ulang dengan memperbaiki item yang ditolak sesuai alasan di atas.
  `;

  const html = generateEmailTemplate({
    title: 'Inspeksi Mobil Ditolak',
    greeting: `Halo ${userName},`,
    content: content,
    actionText: 'Inspeksi Ulang',
    actionUrl: `${BASE_URL}/permintaan`,
    footerNote: 'Silakan perbaiki item inspeksi yang ditolak dan lakukan inspeksi ulang.'
  });

  return await sendEmail({
    to: userEmail,
    subject: 'Inspeksi Mobil Ditolak - PT MALAKA UTAMA',
    html: html
  });
};

// 13. Wallet Top-up (Kas Perusahaan ditambahkan)
export const sendWalletTopupEmail = async (userEmail, userName, data) => {
  const { amount, balanceAfter } = data;
  const content = `
    Saldo Kas Perusahaan Anda telah ditambahkan oleh Finance.
    <br><br>
    <strong>Detail Top-up:</strong><br>
    • Jumlah: Rp ${parseFloat(amount).toLocaleString('id-ID')}<br>
    • Saldo Setelah Top-up: Rp ${parseFloat(balanceAfter).toLocaleString('id-ID')}
    <br><br>
    Saldo Kas Perusahaan Anda telah diperbarui dan siap digunakan untuk keperluan perjalanan.
  `;

  const html = generateEmailTemplate({
    title: 'Saldo Kas Perusahaan Ditambahkan',
    greeting: `Halo ${userName},`,
    content: content,
    actionText: 'Lihat Saldo',
    actionUrl: `${BASE_URL}/wallet/history`,
    footerNote: 'Saldo Kas Perusahaan Anda telah diperbarui dan siap digunakan.'
  });

  return await sendEmail({
    to: userEmail,
    subject: 'Saldo Kas Perusahaan Ditambahkan - PT MALAKA UTAMA',
    html: html
  });
};

// 14. Email Verification (Verifikasi Email) - Template khusus sesuai gambar
export const sendEmailVerification = async (userEmail, userName, data) => {
  console.log('📧 [Email Verification] ============================================');
  console.log('📧 [Email Verification] Function called');
  console.log('📧 [Email Verification] User email:', userEmail);
  console.log('📧 [Email Verification] User name:', userName);
  console.log('📧 [Email Verification] Data:', { userId: data?.userId, hasToken: !!data?.token });
  
  try {
    const { userId, token } = data;
    
    if (!userId || !token) {
      console.error('❌ [Email Verification] Missing userId or token');
      return { success: false, error: 'Missing userId or token' };
    }
    
    // Verification link mengarah ke backend API
    // Prioritas: BACKEND_URL > APP_PORT > default localhost:5000
    // JANGAN gunakan BASE_URL karena itu untuk frontend
    let BACKEND_URL = process.env.BACKEND_URL;
    if (!BACKEND_URL && process.env.APP_PORT) {
      BACKEND_URL = `http://localhost:${process.env.APP_PORT}`;
    }
    if (!BACKEND_URL) {
      BACKEND_URL = 'http://localhost:5000'; // Default backend port
    }
    
    const verificationUrl = `${BACKEND_URL}/auth/verify-email/${userId}/${token}`;
    
    console.log('📧 [Email Verification] BACKEND_URL:', BACKEND_URL);
    console.log('📧 [Email Verification] APP_PORT:', process.env.APP_PORT);
    console.log('📧 [Email Verification] Verification URL:', verificationUrl);
    console.log('📧 [Email Verification] Generating email for:', userEmail);
    console.log('📧 [Email Verification] Brevo API initialized:', !!brevoApiInstance);
    
    // Load logo as attachment with CID (Content-ID) for inline image
    // This is the most reliable method for email clients
    const getLogoAttachment = () => {
      try {
        // Path relative to backend directory - coba beberapa kemungkinan path
        const possiblePaths = [
          path.join(__dirname, '..', 'public', 'assets', 'logo.jpg'), // Dari services directory (PALING AKURAT)
          path.join(process.cwd(), 'public', 'assets', 'logo.jpg'), // Dari backend directory
          path.join(process.cwd(), 'backend', 'public', 'assets', 'logo.jpg'), // Jika cwd di root
          path.resolve(__dirname, '../public/assets/logo.jpg'),
          path.resolve(process.cwd(), 'public/assets/logo.jpg'),
        ];
        
        console.log('🔍 [Email Verification] Looking for logo...');
        console.log('🔍 [Email Verification] __dirname:', __dirname);
        console.log('🔍 [Email Verification] process.cwd():', process.cwd());
        
        for (const logoPath of possiblePaths) {
          const normalizedPath = path.normalize(logoPath);
          console.log('🔍 [Email Verification] Trying path:', normalizedPath);
          if (fs.existsSync(normalizedPath)) {
            console.log('✅ [Email Verification] Logo found at:', normalizedPath);
            const logoBuffer = fs.readFileSync(normalizedPath);
            const base64 = logoBuffer.toString('base64');
            console.log('✅ [Email Verification] Logo file size:', logoBuffer.length, 'bytes');
            console.log('✅ [Email Verification] Logo base64 length:', base64.length, 'chars');
            
            // Return attachment object for Brevo with CID
            // Format: { name, content (base64), contentId }
            const attachment = {
              name: 'logo.jpg',
              content: base64,
              contentId: 'logo@malakautama' // CID untuk referensi di HTML dengan cid:logo@malakautama
            };
            console.log('✅ [Email Verification] Attachment created with CID:', attachment.contentId);
            return attachment;
          }
        }
        
        console.warn('⚠️ [Email Verification] Logo not found. Tried paths:', possiblePaths);
      } catch (error) {
        console.error('❌ [Email Verification] Error loading logo:', error.message);
        console.error('❌ [Email Verification] Error stack:', error.stack);
      }
      return null;
    };

    const logoAttachment = getLogoAttachment();
    console.log('📧 [Email Verification] Logo attachment loaded:', logoAttachment ? 'Yes' : 'No');
    if (logoAttachment) {
      console.log('📧 [Email Verification] Logo will be attached with CID:', logoAttachment.contentId);
      console.log('📧 [Email Verification] Use in HTML: <img src="cid:' + logoAttachment.contentId + '" />');
    } else {
      console.warn('⚠️ [Email Verification] Logo will NOT appear in email');
    }
  
  const html = `
<!DOCTYPE html>
<html lang="id">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>Verifikasi Email Anda</title>
  <style>
    body {
      font-family: Arial, sans-serif;
      line-height: 1.6;
      color: #333;
      margin: 0;
      padding: 0;
      background-color: #f5f5f5;
    }
    .email-container {
      max-width: 600px;
      margin: 0 auto;
      background-color: #ffffff;
    }
    .header {
      background: linear-gradient(135deg, #0d4f14 0%, #1B5E20 100%);
      color: white;
      padding: 30px 20px;
      text-align: center;
    }
    .header img {
      max-width: 80px;
      margin-bottom: 10px;
    }
    .header h1 {
      margin: 0;
      font-size: 24px;
      font-weight: bold;
    }
    .verification-banner {
      background: linear-gradient(135deg, #1976D2 0%, #1565C0 100%);
      color: white;
      padding: 20px;
      text-align: center;
      font-size: 18px;
      font-weight: bold;
      margin: 0;
    }
    .content {
      padding: 30px 20px;
    }
    .greeting {
      font-size: 16px;
      margin-bottom: 20px;
      color: #333;
    }
    .message {
      font-size: 14px;
      color: #555;
      margin-bottom: 30px;
      line-height: 1.8;
    }
    .button-container {
      text-align: center;
      margin: 30px 0;
    }
    .button {
      display: inline-block;
      background: linear-gradient(135deg, #1976D2 0%, #1565C0 100%);
      color: white !important;
      padding: 14px 40px;
      text-decoration: none;
      border-radius: 8px;
      font-weight: bold;
      font-size: 16px;
      box-shadow: 0 4px 6px rgba(0, 0, 0, 0.1);
    }
    .button:hover {
      background: linear-gradient(135deg, #1565C0 0%, #0D47A1 100%);
    }
    .link-box {
      background-color: #f9f9f9;
      border: 1px solid #e0e0e0;
      border-radius: 5px;
      padding: 15px;
      margin: 20px 0;
      word-break: break-all;
    }
    .link-box a {
      color: #1976D2 !important;
      text-decoration: underline !important;
      font-size: 12px;
      display: block;
      word-break: break-all;
    }
    .link-box a:hover {
      color: #1565C0 !important;
      text-decoration: underline !important;
    }
    .footer {
      background-color: #f5f5f5;
      padding: 20px;
      text-align: center;
      font-size: 12px;
      color: #666;
      border-top: 1px solid #e0e0e0;
    }
    .footer p {
      margin: 5px 0;
    }
    .closing {
      margin-top: 30px;
      font-size: 14px;
      color: #333;
    }
  </style>
</head>
<body>
  <div class="email-container">
    <div class="header">
      ${logoAttachment ? `<img src="cid:${logoAttachment.contentId}" alt="PT MALAKA UTAMA Logo" style="max-width: 80px; height: auto; margin-bottom: 10px; display: block; margin-left: auto; margin-right: auto; border: none; width: 80px;" width="80" height="auto" />
      <!-- Fallback text jika gambar tidak muncul -->
      <div style="text-align: center; margin-bottom: 10px; font-size: 18px; font-weight: bold; color: white;">PT MALAKA UTAMA</div>` : '<div style="text-align: center; margin-bottom: 10px; font-size: 18px; font-weight: bold; color: white;">PT MALAKA UTAMA</div>'}
      <h1>PT MALAKA UTAMA</h1>
    </div>
    <div class="verification-banner">
      Verifikasi Email Anda
    </div>
    <div class="content">
      <div class="greeting">
        Halo ${userName},
      </div>
      <div class="message">
        Akun Anda telah dibuat oleh Admin. Silakan verifikasi email Anda untuk mengaktifkan akun.
      </div>
      <div class="button-container">
        <a href="${verificationUrl}" class="button" style="color: white !important; text-decoration: none; display: inline-block;">Verifikasi Email</a>
      </div>
      <div class="message" style="font-size: 12px; color: #666;">
        Jika tombol di atas tidak berfungsi, salin dan tempel tautan berikut ke browser Anda:
      </div>
      <div class="link-box">
        <a href="${verificationUrl}" style="color: #1976D2; text-decoration: underline; word-break: break-all; display: block;">${verificationUrl}</a>
      </div>
      <div class="message" style="font-size: 12px; color: #666; margin-top: 20px;">
        Jika Anda tidak merasa mendaftar, Anda dapat mengabaikan email ini.
      </div>
      <div class="closing">
        Terima kasih,<br>
        <strong>PT MALAKA UTAMA</strong>
      </div>
    </div>
    <div class="footer">
      <p><strong>PT MALAKA UTAMA</strong></p>
      <p>Email: info@malakautama.com | Telp: (021) 1234-5678</p>
      <p>Website: www.malakautama.com</p>
      <p style="font-size: 11px; color: #999; margin-top: 15px;">
        Email ini dikirim otomatis oleh sistem. Mohon tidak membalas email ini.
      </p>
      <p>&copy; ${new Date().getFullYear()} PT MALAKA UTAMA. All rights reserved.</p>
    </div>
  </div>
</body>
</html>
  `.trim();

    console.log('📧 [Email Verification] Calling sendEmail function...');
    const attachments = logoAttachment ? [logoAttachment] : null;
    const result = await sendEmail({
      to: userEmail,
      subject: 'Verifikasi Email Anda - PT MALAKA UTAMA',
      html: html,
      attachments: attachments
    });
    
    console.log('📧 [Email Verification] sendEmail result:', {
      success: result?.success,
      error: result?.error,
      messageId: result?.data?.body?.messageId
    });
    console.log('📧 [Email Verification] ============================================');
    
    return result;
  } catch (error) {
    console.error('❌ [Email Verification] Error in sendEmailVerification:', error);
    return { success: false, error: error.message || error };
  }
};

export default {
  sendEmail,
  sendReimburseSubmittedEmail,
  sendReimburseApprovedEmail,
  sendReimburseRejectedEmail,
  sendAdvanceSubmittedEmail,
  sendAdvanceApprovedEmail,
  sendAdvanceRejectedEmail,
  sendPengajuanSubmittedEmail,
  sendPengajuanApprovedEmail,
  sendPengajuanRejectedEmail,
  sendReturnApprovedEmail,
  sendInspectionRequiredEmail,
  sendInspectionRejectedEmail,
  sendWalletTopupEmail,
  sendEmailVerification
};

