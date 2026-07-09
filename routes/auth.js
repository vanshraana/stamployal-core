/**
 * StampLoyal — Authentication Router
 *
 * POST /api/auth/register       — Validate fields, save pending shop, send OTP via Gmail
 * POST /api/auth/verify-otp     — Verify OTP from our own table, create shop, issue JWT
 * POST /api/auth/resend-otp     — Regenerate OTP and resend email
 * POST /api/auth/login          — Password login, issue JWT
 */

const express = require('express');
const router = express.Router();
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const crypto = require('crypto');
const nodemailer = require('nodemailer');
const { Resend } = require('resend');
const supabase = require('../supabaseClient'); // service role — DB only

const JWT_SECRET = process.env.JWT_SECRET || 'jwt_super_secret_stamployal_2026';

// Resend SDK setup (if key is set in environment parameters)
const resend = process.env.RESEND_API_KEY ? new Resend(process.env.RESEND_API_KEY) : null;

// Gmail SMTP transporter — switched to port 587 (STARTTLS) and forced IPv4 for resilient cloud deployment (Render)
const transporter = nodemailer.createTransport({
  host: 'smtp.gmail.com',
  port: 587,
  secure: false, // Use STARTTLS on port 587
  family: 4, // Force IPv4 to prevent ENETUNREACH errors due to Render's lack of IPv6 outbound routing
  auth: {
    user: process.env.GMAIL_USER,
    pass: process.env.GMAIL_APP_PASSWORD,
  },
  tls: {
    rejectUnauthorized: false // Avoid self-signed certificate/SSL handshake failures on cloud proxies
  }
});

// Resend / Gmail SMTP hybrid dispatcher
async function sendPlatformEmail({ to, subject, html, text }) {
  if (resend) {
    try {
      console.log('[Email Service] Attempting to send via Resend HTTP API...');
      const fromEmail = process.env.SENDER_EMAIL || 'StampLoyal <onboarding@resend.dev>';
      const response = await resend.emails.send({
        from: fromEmail,
        to: to,
        subject: subject,
        html: html || text,
      });
      if (response.error) {
        throw new Error(response.error.message);
      }
      console.log('[Email Service] Email sent successfully via Resend API. ID:', response.data?.id);
      return { success: true, service: 'resend', id: response.data?.id };
    } catch (resendErr) {
      console.error('[Email Service] Resend API failed, falling back to Gmail SMTP:', resendErr.message);
    }
  }

  // Fallback to Gmail SMTP on Port 587
  console.log('[Email Service] Attempting to send via Gmail SMTP...');
  const info = await transporter.sendMail({
    from: `"StampLoyal" <${process.env.GMAIL_USER}>`,
    to: to,
    subject: subject,
    text: text,
    html: html
  });
  console.log('[Email Service] Email sent successfully via Gmail SMTP. ID:', info.messageId);
  return { success: true, service: 'gmail', id: info.messageId };
}

// OTP valid for 15 minutes
const OTP_EXPIRY_MINUTES = 15;

// ─── Helpers ──────────────────────────────────────────────────────────────────

function issueToken(shop) {
  const payload = { shopId: shop.id, shopName: shop.name, email: shop.email };
  return jwt.sign(payload, JWT_SECRET, { expiresIn: '24h' });
}

function generateOtp() {
  // Cryptographically secure 6-digit OTP
  return String(crypto.randomInt(100000, 999999));
}

async function sendOtpEmail(email, otp, shopName) {
  await sendPlatformEmail({
    to: email,
    subject: `${otp} is your StampLoyal verification code`,
    html: `
<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>Verify your StampLoyal account</title>
</head>
<body style="margin:0;padding:0;background-color:#0a0a0a;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,sans-serif;">
  <table width="100%" cellpadding="0" cellspacing="0" style="background-color:#0a0a0a;padding:40px 20px;">
    <tr>
      <td align="center">
        <table width="520" cellpadding="0" cellspacing="0" style="background-color:#141414;border:1px solid #2a2a2a;border-radius:16px;overflow:hidden;">
          
          <!-- Header -->
          <tr>
            <td style="background:linear-gradient(135deg,#1a1a2e,#16213e);padding:36px 40px;text-align:center;">
              <table cellpadding="0" cellspacing="0" style="margin:0 auto 16px;">
                <tr>
                  <td style="background:#0071e3;border-radius:12px;padding:12px 16px;">
                    <span style="color:#ffffff;font-size:22px;font-weight:700;letter-spacing:-0.5px;">⬡ StampLoyal</span>
                  </td>
                </tr>
              </table>
              <p style="color:#8a8a9a;font-size:14px;margin:0;">Merchant Portal Verification</p>
            </td>
          </tr>

          <!-- Body -->
          <tr>
            <td style="padding:40px 40px 32px;">
              <h1 style="color:#f5f5f7;font-size:22px;font-weight:600;margin:0 0 12px;letter-spacing:-0.3px;">
                Verify your email address
              </h1>
              <p style="color:#86868b;font-size:15px;line-height:1.6;margin:0 0 32px;">
                Hey ${shopName ? shopName : 'there'}! Use the code below to complete your StampLoyal shop registration. This code expires in <strong style="color:#f5f5f7;">${OTP_EXPIRY_MINUTES} minutes</strong>.
              </p>

              <!-- OTP Box -->
              <table width="100%" cellpadding="0" cellspacing="0" style="margin-bottom:32px;">
                <tr>
                  <td align="center" style="background:#1c1c1e;border:1px solid #2a2a2a;border-radius:12px;padding:28px 20px;">
                    <p style="color:#86868b;font-size:12px;font-weight:600;letter-spacing:0.08em;text-transform:uppercase;margin:0 0 12px;">Your verification code</p>
                    <p style="color:#f5f5f7;font-size:44px;font-weight:700;letter-spacing:0.18em;margin:0;font-variant-numeric:tabular-nums;">${otp}</p>
                  </td>
                </tr>
              </table>

              <p style="color:#58585f;font-size:13px;line-height:1.6;margin:0;">
                If you didn't request this, you can safely ignore this email.
              </p>
            </td>
          </tr>

          <!-- Footer -->
          <tr>
            <td style="border-top:1px solid #1e1e1e;padding:20px 40px;text-align:center;">
              <p style="color:#3a3a3a;font-size:12px;margin:0;">
                &copy; ${new Date().getFullYear()} StampLoyal &middot; B2B Loyalty Platform
              </p>
            </td>
          </tr>

        </table>
      </td>
    </tr>
  </table>
</body>
</html>`,
  });
}

// ─────────────────────────────────────────────────────────────────────────────
// POST /api/auth/register
// ─────────────────────────────────────────────────────────────────────────────
router.post('/register', async (req, res) => {
  const { email, password, shop_name, reward_threshold, reward_description } = req.body;

  if (!email || !password || !shop_name) {
    return res.status(400).json({ message: 'Please fill in all required fields.' });
  }
  if (password.length < 6) {
    return res.status(400).json({ message: 'Password must be at least 6 characters.' });
  }

  const cleanEmail = email.toLowerCase().trim();

  try {
    // Block already-registered shops
    const { data: existingShop } = await supabase
      .from('shops')
      .select('id')
      .eq('email', cleanEmail)
      .maybeSingle();

    if (existingShop) {
      return res.status(400).json({ message: 'An account with this email already exists.' });
    }

    // Hash password
    const passwordHash = await bcrypt.hash(password, 10);

    // Generate OTP and expiry
    const otp = generateOtp();
    const otpExpiresAt = new Date(Date.now() + OTP_EXPIRY_MINUTES * 60 * 1000).toISOString();

    // Upsert into pending_shops (supports resend without duplicates)
    const { error: pendingError } = await supabase
      .from('pending_shops')
      .upsert(
        {
          email: cleanEmail,
          password_hash: passwordHash,
          shop_name: shop_name.trim(),
          reward_threshold: reward_threshold ? Number(reward_threshold) : 5,
          reward_description: reward_description ? reward_description.trim() : 'Free item on us!',
          otp_code: otp,
          otp_expires_at: otpExpiresAt,
        },
        { onConflict: 'email' }
      );

    if (pendingError) {
      console.error('[register] Upsert error:', pendingError.message);
      return res.status(500).json({ message: 'Failed to initiate registration. Please try again.' });
    }

    // Send OTP email via Gmail (in background to eliminate latency and UI lag)
    sendOtpEmail(cleanEmail, otp, shop_name.trim()).catch(err => {
      console.error('[Background Email Error]', err);
    });

    return res.status(200).json({
      message: `Verification code sent to ${cleanEmail}. Please check your inbox.`,
      email: cleanEmail,
      requiresOtp: true,
    });
  } catch (err) {
    console.error('[register] Error:', err.message);
    return res.status(500).json({ message: 'Failed to send verification email. Please try again.' });
  }
});

// ─────────────────────────────────────────────────────────────────────────────
// POST /api/auth/verify-otp
// ─────────────────────────────────────────────────────────────────────────────
router.post('/verify-otp', async (req, res) => {
  const { email, otp } = req.body;

  if (!email || !otp) {
    return res.status(400).json({ message: 'Email and OTP are required.' });
  }

  const cleanEmail = email.toLowerCase().trim();
  const cleanOtp   = String(otp).trim();

  try {
    // Fetch pending row
    const { data: pending, error: fetchError } = await supabase
      .from('pending_shops')
      .select('*')
      .eq('email', cleanEmail)
      .maybeSingle();

    if (fetchError || !pending) {
      return res.status(404).json({
        message: 'No pending registration found. Please start the sign-up process again.',
      });
    }

    // Check expiry
    if (new Date() > new Date(pending.otp_expires_at)) {
      return res.status(401).json({
        message: 'This code has expired. Please request a new one.',
      });
    }

    // Validate OTP
    if (pending.otp_code !== cleanOtp) {
      return res.status(401).json({
        message: 'Incorrect code. Please check your email and try again.',
      });
    }

    // Guard: already promoted (duplicate submit)
    const { data: alreadyExists } = await supabase
      .from('shops')
      .select('id, name, email, reward_threshold, reward_description, subscription_status')
      .eq('email', cleanEmail)
      .maybeSingle();

    if (alreadyExists) {
      await supabase.from('pending_shops').delete().eq('email', cleanEmail);
      return res.status(200).json({ token: issueToken(alreadyExists), shop: alreadyExists });
    }

    // Promote pending → shops
    const { data: newShop, error: insertError } = await supabase
      .from('shops')
      .insert({
        name: pending.shop_name,
        email: pending.email,
        password_hash: pending.password_hash,
        reward_threshold: pending.reward_threshold,
        reward_description: pending.reward_description,
        subscription_status: 'trial',
        mrr_fee: 0.0,
        is_active: true,
      })
      .select('id, name, email, reward_threshold, reward_description, subscription_status')
      .single();

    if (insertError) {
      console.error('[verify-otp] Shop insert error:', insertError.message);
      return res.status(500).json({ message: 'Failed to create shop. Please contact support.' });
    }

    // Clean up pending row
    await supabase.from('pending_shops').delete().eq('email', cleanEmail);

    return res.status(201).json({ token: issueToken(newShop), shop: newShop });
  } catch (err) {
    console.error('[verify-otp] Error:', err.message);
    return res.status(500).json({ message: 'Server error. Please try again.' });
  }
});

// ─────────────────────────────────────────────────────────────────────────────
// POST /api/auth/resend-otp
// ─────────────────────────────────────────────────────────────────────────────
router.post('/resend-otp', async (req, res) => {
  const { email } = req.body;
  if (!email) return res.status(400).json({ message: 'Email is required.' });

  const cleanEmail = email.toLowerCase().trim();

  try {
    const { data: pending } = await supabase
      .from('pending_shops')
      .select('shop_name')
      .eq('email', cleanEmail)
      .maybeSingle();

    if (!pending) {
      return res.status(404).json({ message: 'No pending registration found for this email.' });
    }

    // Generate fresh OTP and expiry
    const otp          = generateOtp();
    const otpExpiresAt = new Date(Date.now() + OTP_EXPIRY_MINUTES * 60 * 1000).toISOString();

    await supabase
      .from('pending_shops')
      .update({ otp_code: otp, otp_expires_at: otpExpiresAt })
      .eq('email', cleanEmail);

    // Send OTP email in background to eliminate latency and UI lag
    sendOtpEmail(cleanEmail, otp, pending.shop_name).catch(err => {
      console.error('[Background Email Error]', err);
    });

    return res.status(200).json({ message: 'A new verification code has been sent to your inbox.' });
  } catch (err) {
    console.error('[resend-otp] Error:', err.message);
    return res.status(500).json({ message: 'Failed to resend code. Please try again.' });
  }
});

// ─────────────────────────────────────────────────────────────────────────────
// POST /api/auth/login
// ─────────────────────────────────────────────────────────────────────────────
router.post('/login', async (req, res) => {
  const { email, password } = req.body;

  if (!email || !password) {
    return res.status(400).json({ message: 'Please enter your email and password.' });
  }

  const cleanEmail = email.toLowerCase().trim();

  try {
    const { data: shop, error } = await supabase
      .from('shops')
      .select('*')
      .eq('email', cleanEmail)
      .maybeSingle();

    if (error || !shop) {
      return res.status(401).json({ message: 'Invalid email or password.' });
    }

    const isMatch = await bcrypt.compare(password, shop.password_hash);
    if (!isMatch) {
      return res.status(401).json({ message: 'Invalid email or password.' });
    }

    if (shop.subscription_status === 'suspended') {
      return res.status(403).json({
        message: 'Your shop has been suspended. Please contact support.',
        isSuspended: true,
      });
    }

    return res.json({
      token: issueToken(shop),
      shop: {
        id: shop.id,
        name: shop.name,
        email: shop.email,
        reward_threshold: shop.reward_threshold,
        reward_description: shop.reward_description,
        subscription_status: shop.subscription_status,
      },
    });
  } catch (err) {
    console.error('[login] Error:', err.message);
    return res.status(500).json({ message: 'Server error. Please try again.' });
  }
});

// ─────────────────────────────────────────────────────────────────────────────
// POST /api/auth/forgot-password
// ─────────────────────────────────────────────────────────────────────────────
router.post('/forgot-password', async (req, res) => {
  const { email } = req.body;
  if (!email) {
    return res.status(400).json({ message: 'Please enter your email address.' });
  }

  const cleanEmail = email.toLowerCase().trim();

  try {
    // 1. Verify shop exists
    const { data: shop, error: fetchError } = await supabase
      .from('shops')
      .select('id, name')
      .eq('email', cleanEmail)
      .maybeSingle();

    if (fetchError || !shop) {
      return res.status(404).json({ message: 'No account found with this email address.' });
    }

    // 2. Generate reset OTP and expiry
    const otp = generateOtp();
    const otpExpiresAt = new Date(Date.now() + OTP_EXPIRY_MINUTES * 60 * 1000).toISOString();

    // 3. Update shop with OTP
    const { error: updateError } = await supabase
      .from('shops')
      .update({
        reset_otp_code: otp,
        reset_otp_expires_at: otpExpiresAt
      })
      .eq('email', cleanEmail);

    if (updateError) {
      console.error('[forgot-password] Update error:', updateError.message);
      return res.status(500).json({ message: 'Failed to initiate recovery. Please try again.' });
    }

    // 4. Send email
    // Send recovery email in background to eliminate latency and UI lag
    sendPlatformEmail({
      to: cleanEmail,
      subject: `${otp} is your StampLoyal password recovery code`,
      html: `
<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>Reset your StampLoyal password</title>
</head>
<body style="margin:0;padding:0;background-color:#0a0a0a;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,sans-serif;">
  <table width="100%" cellpadding="0" cellspacing="0" style="background-color:#0a0a0a;padding:40px 20px;">
    <tr>
      <td align="center">
        <table width="520" cellpadding="0" cellspacing="0" style="background-color:#141414;border:1px solid #2a2a2a;border-radius:16px;overflow:hidden;">
          
          <!-- Header -->
          <tr>
            <td style="background:linear-gradient(135deg,#1a1a2e,#16213e);padding:36px 40px;text-align:center;">
              <table cellpadding="0" cellspacing="0" style="margin:0 auto 16px;">
                <tr>
                  <td style="background:#0071e3;border-radius:12px;padding:12px 16px;">
                    <span style="color:#ffffff;font-size:22px;font-weight:700;letter-spacing:-0.5px;">&#11043; StampLoyal</span>
                  </td>
                </tr>
              </table>
              <p style="color:#8a8a9a;font-size:14px;margin:0;">Merchant Password Recovery</p>
            </td>
          </tr>

          <!-- Body -->
          <tr>
            <td style="padding:40px 40px 32px;">
              <h1 style="color:#f5f5f7;font-size:22px;font-weight:600;margin:0 0 12px;letter-spacing:-0.3px;">
                Reset your password
              </h1>
              <p style="color:#86868b;font-size:15px;line-height:1.6;margin:0 0 32px;">
                Hey ${shop.name}! We received a request to reset the password for your StampLoyal account. Use the verification code below to proceed. This code will expire in <strong style="color:#f5f5f7;">${OTP_EXPIRY_MINUTES} minutes</strong>.
              </p>

              <!-- OTP Box -->
              <table width="100%" cellpadding="0" cellspacing="0" style="margin-bottom:32px;">
                <tr>
                  <td align="center" style="background:#1c1c1e;border:1px solid #2a2a2a;border-radius:12px;padding:28px 20px;">
                    <p style="color:#86868b;font-size:12px;font-weight:600;letter-spacing:0.08em;text-transform:uppercase;margin:0 0 12px;">Your recovery code</p>
                    <p style="color:#f5f5f7;font-size:44px;font-weight:700;letter-spacing:0.18em;margin:0;font-variant-numeric:tabular-nums;">${otp}</p>
                  </td>
                </tr>
              </table>

              <p style="color:#58585f;font-size:13px;line-height:1.6;margin:0;">
                If you did not request a password reset, you can safely ignore this email. Your password will remain unchanged.
              </p>
            </td>
          </tr>

          <!-- Footer -->
          <tr>
            <td style="border-top:1px solid #1e1e1e;padding:20px 40px;text-align:center;">
              <p style="color:#3a3a3a;font-size:12px;margin:0;">
                &copy; ${new Date().getFullYear()} StampLoyal &middot; B2B Loyalty Platform
              </p>
            </td>
          </tr>

        </table>
      </td>
    </tr>
  </table>
</body>
</html>
      `,
    }).catch(err => {
      console.error('[Background Email Error]', err);
    });

    return res.status(200).json({
      message: 'Password reset code sent. Please check your email.',
      email: cleanEmail,
    });
  } catch (err) {
    console.error('[forgot-password] Error:', err.message);
    return res.status(500).json({ message: 'Failed to send recovery email. Please try again.' });
  }
});

// ─────────────────────────────────────────────────────────────────────────────
// POST /api/auth/reset-password
// ─────────────────────────────────────────────────────────────────────────────
router.post('/reset-password', async (req, res) => {
  const { email, otp, new_password } = req.body;

  if (!email || !otp || !new_password) {
    return res.status(400).json({ message: 'All fields are required.' });
  }

  if (new_password.length < 6) {
    return res.status(400).json({ message: 'Password must be at least 6 characters.' });
  }

  const cleanEmail = email.toLowerCase().trim();
  const cleanOtp   = String(otp).trim();

  try {
    // 1. Fetch shop details
    const { data: shop, error: fetchError } = await supabase
      .from('shops')
      .select('*')
      .eq('email', cleanEmail)
      .maybeSingle();

    if (fetchError || !shop) {
      return res.status(404).json({ message: 'Account not found.' });
    }

    // 2. Check reset OTP and expiry
    if (!shop.reset_otp_code || shop.reset_otp_code !== cleanOtp) {
      return res.status(401).json({ message: 'Incorrect recovery code. Please try again.' });
    }

    if (new Date() > new Date(shop.reset_otp_expires_at)) {
      return res.status(401).json({ message: 'Recovery code has expired. Please request a new one.' });
    }

    // 3. Hash new password & update
    const passwordHash = await bcrypt.hash(new_password, 10);
    const { error: updateError } = await supabase
      .from('shops')
      .update({
        password_hash: passwordHash,
        reset_otp_code: null,
        reset_otp_expires_at: null
      })
      .eq('email', cleanEmail);

    if (updateError) {
      console.error('[reset-password] Update error:', updateError.message);
      return res.status(500).json({ message: 'Failed to reset password. Please try again.' });
    }

    // 4. Automatically log them in (generate token)
    const token = issueToken(shop);

    return res.status(200).json({
      message: 'Password reset successful! Logging you in...',
      token,
      shop: {
        id: shop.id,
        name: shop.name,
        email: shop.email,
        reward_threshold: shop.reward_threshold,
        reward_description: shop.reward_description,
        subscription_status: shop.subscription_status
      }
    });
  } catch (err) {
    console.error('[reset-password] Error:', err.message);
    return res.status(500).json({ message: 'Server error. Please try again.' });
  }
});

// Test endpoint to debug Resend API and Gmail SMTP on Render
router.get('/test-email', async (req, res) => {
  const reports = {};
  
  // Test 1: Resend HTTP API
  if (resend) {
    try {
      console.log('[Test Email] Initiating Resend API test...');
      const fromEmail = process.env.SENDER_EMAIL || 'StampLoyal <onboarding@resend.dev>';
      const response = await resend.emails.send({
        from: fromEmail,
        to: process.env.GMAIL_USER,
        subject: "StampLoyal Resend API Test",
        html: "<h3>Resend API Test</h3><p>If you received this, Resend HTTP API is working perfectly!</p>"
      });
      if (response.error) {
        throw new Error(response.error.message);
      }
      reports.resend = {
        success: true,
        message: "Resend email sent successfully!",
        id: response.data?.id
      };
    } catch (err) {
      reports.resend = {
        success: false,
        error: err.message
      };
    }
  } else {
    reports.resend = {
      success: false,
      message: "RESEND_API_KEY environment variable is not defined."
    };
  }

  // Test 2: Gmail SMTP on Port 587
  try {
    console.log('[Test Email] Initiating Gmail SMTP (Port 587) verification...');
    await transporter.verify();
    
    const info = await transporter.sendMail({
      from: `"StampLoyal Debugger" <${process.env.GMAIL_USER}>`,
      to: process.env.GMAIL_USER,
      subject: "StampLoyal Gmail SMTP Test (Port 587)",
      html: "<h3>Gmail SMTP Test</h3><p>If you received this, Gmail SMTP on Port 587 is working perfectly!</p>"
    });
    
    reports.gmail_smtp = {
      success: true,
      message: "Gmail SMTP email sent successfully!",
      messageId: info.messageId
    };
  } catch (err) {
    reports.gmail_smtp = {
      success: false,
      error: err.message,
      code: err.code,
      command: err.command
    };
  }

  res.json({
    message: "Email routing test results compiled.",
    reports
  });
});

module.exports = router;
