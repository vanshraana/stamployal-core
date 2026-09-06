require('dotenv').config();
const express = require('express');
const cors = require('cors');
const path = require('path');
const bcrypt = require('bcryptjs');
const supabase = require('./supabaseClient');

const app = express();

// Middlewares
app.use(cors());
app.use(express.json());
app.use(express.static(path.join(__dirname, 'public')));

// Seed Super Admin Account on Startup
async function seedAdmin() {
  const adminEmail = process.env.ADMIN_EMAIL || 'vansh@stamployal.com';
  const adminPassword = process.env.ADMIN_PASSWORD || 'operator_secure_pass_998';

  try {
    const { data: existingAdmin, error: checkError } = await supabase
      .from('admins')
      .select('id')
      .eq('email', adminEmail.toLowerCase())
      .maybeSingle();

    if (checkError) {
      console.error('Database connection error during admin check:', checkError.message);
      return;
    }

    if (!existingAdmin) {
      console.log('Super admin account not found. Seeding to admins table...');
      const passwordHash = await bcrypt.hash(adminPassword, 10);
      const { error: insertError } = await supabase
        .from('admins')
        .insert({
          email: adminEmail.toLowerCase(),
          password_hash: passwordHash
        });

      if (insertError) {
        console.error('Error seeding admin account:', insertError.message);
      } else {
        console.log(`Super admin seeded successfully: ${adminEmail}`);
      }
    } else {
      console.log('Super admin account already verified.');
    }
  } catch (err) {
    console.error('Failed to run admin seeding task:', err);
  }
}

seedAdmin();

// Bind API Routes
app.use('/api/auth', require('./routes/auth'));
app.use('/api/auth/admin', require('./routes/adminAuth'));
app.use('/api/reviews', require('./routes/reviews'));
app.use('/api/settings', require('./routes/settings'));
app.use('/api/admin', require('./routes/admin'));

// Route explicitly to portals & public review widget
app.get('/admin', (req, res) => {
  res.sendFile(path.join(__dirname, 'public', 'admin.html'));
});

app.get('/dashboard', (req, res) => {
  res.sendFile(path.join(__dirname, 'public', 'dashboard.html'));
});

app.get('/review', (req, res) => {
  res.sendFile(path.join(__dirname, 'public', 'review.html'));
});

// Route everything else to the index.html for SPA login
app.get('*', (req, res) => {
  res.sendFile(path.join(__dirname, 'public', 'index.html'));
});

const PORT = process.env.PORT || 3001;
app.listen(PORT, () => {
  console.log(`StampLoyal AI Review Platform running on port ${PORT}`);
});

module.exports = app;
