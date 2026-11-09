import 'dotenv/config';
import express from 'express';
import cors from 'cors';
import { createClient } from '@supabase/supabase-js';
import path from 'path';
import { fileURLToPath } from 'url';
import nodemailer from 'nodemailer';
import crypto from 'crypto';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const app = express();
const PORT = process.env.PORT || 3000;

app.use(cors());
app.use(express.json({ limit: '10mb' }));

// ─── Supabase Client Setup ───────────────────────────────────────────────────
const SUPABASE_URL  = process.env.SUPABASE_URL;
const SUPABASE_KEY  = process.env.SUPABASE_SERVICE_KEY;

if (!SUPABASE_URL || !SUPABASE_KEY) {
  console.error('FATAL: SUPABASE_URL and SUPABASE_SERVICE_KEY env vars must be set!');
}

const supabase = createClient(SUPABASE_URL, SUPABASE_KEY);

function getTransporter() {
  if (process.env.SMTP_HOST && process.env.SMTP_USER) {
    return nodemailer.createTransport({
      host: process.env.SMTP_HOST,
      port: Number(process.env.SMTP_PORT) || 587,
      secure: process.env.SMTP_SECURE === 'true',
      auth: {
        user: process.env.SMTP_USER,
        pass: process.env.SMTP_PASS,
      },
    });
  }
  return null;
}

function parseJSONSafely(val) {
  if (!val) return [];
  if (Array.isArray(val)) return val;
  if (typeof val === 'string') {
    try {
      let parsed = JSON.parse(val);
      if (typeof parsed === 'string') {
        parsed = JSON.parse(parsed);
      }
      return Array.isArray(parsed) ? parsed : [];
    } catch (_) {
      return [];
    }
  }
  return [];
}

// ─── DB Init (runs once on cold start) ───────────────────────────────────────
let dbReady = false;

const ensureDB = async () => {
  if (dbReady) return;

  // Run raw SQL via supabase rpc so we can CREATE TABLE IF NOT EXISTS
  const tables = [
    `CREATE TABLE IF NOT EXISTS items (
      id TEXT PRIMARY KEY,
      name TEXT,
      category TEXT,
      quantity INTEGER,
      unit TEXT,
      status TEXT,
      "expiryDate" TEXT,
      image TEXT
    )`,
    `CREATE TABLE IF NOT EXISTS events (
      id TEXT PRIMARY KEY,
      type TEXT DEFAULT 'Events and Actionables',
      name TEXT,
      "fromDate" TEXT,
      "toDate" TEXT,
      "holdFromDate" TEXT,
      "holdToDate" TEXT,
      location TEXT,
      "deployedItems" TEXT,
      "consumedItems" TEXT
    )`,
    `CREATE TABLE IF NOT EXISTS users (
      id TEXT PRIMARY KEY,
      email TEXT UNIQUE,
      password TEXT,
      role TEXT,
      reset_token TEXT,
      reset_token_expiry TEXT
    )`,
    `CREATE TABLE IF NOT EXISTS categories (
      name TEXT PRIMARY KEY
    )`,
    `ALTER TABLE users ADD COLUMN IF NOT EXISTS email TEXT`,
    `ALTER TABLE users ADD COLUMN IF NOT EXISTS reset_token TEXT`,
    `ALTER TABLE users ADD COLUMN IF NOT EXISTS reset_token_expiry TEXT`,
  ];

  for (const sql of tables) {
    try {
      await supabase.rpc('exec_sql', { query: sql });
    } catch (_) {
      // If rpc not available we rely on tables already existing in Supabase dashboard
    }
  }

  // Seed default users
  const { data: users } = await supabase.from('users').select('id, email, username').limit(2);
  if (!users || users.length === 0) {
    await supabase.from('users').insert([
      { id: Date.now().toString(),       email: 'admin@gulkis.com',  password: 'admin',  role: 'admin'  },
      { id: (Date.now()+1).toString(),   email: 'viewer@gulkis.com', password: 'viewer', role: 'viewer' },
    ]);
  } else {
    // Migrate existing admin/viewer rows if email is null
    for (const u of users) {
      if (!u.email && u.username) {
        const email = u.username.includes('@') ? u.username : `${u.username}@gulkis.com`;
        await supabase.from('users').update({ email }).eq('id', u.id);
      }
    }
  }

  // Seed default categories
  const { data: cats } = await supabase.from('categories').select('name').limit(1);
  if (!cats || cats.length === 0) {
    const defaults = ['Event Assets', 'Gifts and Giveaways', 'Point of Sale (POS items)', 'Promotional Merchandise', 'Games and Play Structures'];
    await supabase.from('categories').insert(defaults.map(n => ({ name: n })));
  }

  dbReady = true;
  console.log('Database ready.');
};

// ─── Middleware ───────────────────────────────────────────────────────────────
app.use('/api', async (req, res, next) => {
  try { await ensureDB(); next(); }
  catch (err) { res.status(500).json({ error: 'DB init failed: ' + err.message }); }
});

// ─── AUTH ─────────────────────────────────────────────────────────────────────
app.post('/api/login', async (req, res) => {
  const { email, password } = req.body;
  if (!email || !password) {
    return res.status(400).json({ error: 'Email and password are required' });
  }
  const cleanEmail = email.trim().toLowerCase();
  const { data, error } = await supabase
    .from('users')
    .select('id, email, role')
    .ilike('email', cleanEmail)
    .eq('password', password)
    .single();
  if (error || !data) return res.status(401).json({ error: 'Invalid email or password' });
  res.json({ success: true, user: data });
});

app.post('/api/forgot-password', async (req, res) => {
  const { email } = req.body;
  if (!email) {
    return res.status(400).json({ error: 'Email is required' });
  }
  const cleanEmail = email.trim().toLowerCase();

  const { data: user, error } = await supabase
    .from('users')
    .select('id, email')
    .ilike('email', cleanEmail)
    .single();

  if (error || !user) {
    return res.json({ success: true, message: 'If an account with that email exists, a password reset link has been sent.' });
  }

  const token = crypto.randomBytes(32).toString('hex');
  const expiry = new Date(Date.now() + 3600000).toISOString();

  const { error: updateError } = await supabase
    .from('users')
    .update({ reset_token: token, reset_token_expiry: expiry })
    .eq('id', user.id);

  if (updateError) {
    return res.status(500).json({ error: 'Failed to create password reset token' });
  }

  const origin = req.headers.origin || req.headers.referer || `http://localhost:${PORT}`;
  const resetUrl = `${origin.replace(/\/$/, '')}/reset-password?token=${token}`;

  const transporter = getTransporter();
  let emailSent = false;
  if (transporter) {
    try {
      await transporter.sendMail({
        from: process.env.SMTP_FROM || '"Gulkis Marketing System" <no-reply@gulkis.com>',
        to: user.email,
        subject: 'Password Reset Request',
        html: `
          <div style="font-family: Arial, sans-serif; max-width: 500px; margin: 0 auto; padding: 20px; border: 1px solid #e2e8f0; border-radius: 8px;">
            <h2 style="color: #1e293b; margin-top: 0;">Password Reset</h2>
            <p style="color: #475569;">You requested a password reset for your account (${user.email}).</p>
            <p style="color: #475569;">Click the button below to reset your password. This link expires in 1 hour.</p>
            <a href="${resetUrl}" style="display: inline-block; background-color: #3b82f6; color: #ffffff; text-decoration: none; padding: 12px 24px; border-radius: 6px; font-weight: bold; margin: 16px 0;">Reset Password</a>
            <p style="color: #94a3b8; font-size: 12px;">If you didn't request this, you can safely ignore this email.</p>
          </div>
        `
      });
      emailSent = true;
    } catch (mailErr) {
      console.error('Failed to send email via SMTP:', mailErr.message);
    }
  }

  console.log(`[PASSWORD RESET LINK for ${user.email}]: ${resetUrl}`);

  res.json({
    success: true,
    message: 'If an account with that email exists, a password reset link has been sent.',
    resetUrl: !emailSent ? resetUrl : undefined
  });
});

app.post('/api/reset-password', async (req, res) => {
  const { token, newPassword } = req.body;
  if (!token || !newPassword) {
    return res.status(400).json({ error: 'Token and new password are required' });
  }

  const { data: user, error } = await supabase
    .from('users')
    .select('id, email, reset_token_expiry')
    .eq('reset_token', token)
    .single();

  if (error || !user) {
    return res.status(400).json({ error: 'Invalid or expired password reset token' });
  }

  if (new Date(user.reset_token_expiry) < new Date()) {
    return res.status(400).json({ error: 'Password reset token has expired. Please request a new one.' });
  }

  const { error: updateError } = await supabase
    .from('users')
    .update({ password: newPassword, reset_token: null, reset_token_expiry: null })
    .eq('id', user.id);

  if (updateError) {
    return res.status(500).json({ error: 'Failed to reset password' });
  }

  res.json({ success: true, message: 'Password reset successfully! You can now log in with your new password.' });
});

// ─── USERS ────────────────────────────────────────────────────────────────────
app.get('/api/users', async (req, res) => {
  const { data, error } = await supabase.from('users').select('id, email, role');
  if (error) return res.status(500).json({ error: error.message });
  res.json(data);
});

app.post('/api/users', async (req, res) => {
  const { email, password, role } = req.body;
  if (!email || !password) {
    return res.status(400).json({ error: 'Email and password are required' });
  }
  const cleanEmail = email.trim().toLowerCase();
  const id = Date.now().toString();
  const { data, error } = await supabase.from('users').insert([{ id, email: cleanEmail, password, role: role || 'viewer' }]).select('id, email, role').single();
  if (error) return res.status(500).json({ error: error.message });
  res.json(data);
});

app.delete('/api/users/:id', async (req, res) => {
  const { error } = await supabase.from('users').delete().eq('id', req.params.id);
  if (error) return res.status(500).json({ error: error.message });
  res.json({ message: 'User deleted successfully' });
});

// ─── ITEMS ────────────────────────────────────────────────────────────────────
app.get('/api/items', async (req, res) => {
  const { data, error } = await supabase.from('items').select('*');
  if (error) return res.status(500).json({ error: error.message });
  res.json(data);
});

app.post('/api/items', async (req, res) => {
  const { id, name, category, quantity, unit, status, expiryDate, image } = req.body;
  const newId = id || Date.now().toString();
  const { data, error } = await supabase
    .from('items')
    .insert([{ id: newId, name, category, quantity, unit, status, expiryDate: expiryDate || '', image: image || '' }])
    .select()
    .single();
  if (error) return res.status(500).json({ error: error.message });
  res.json(data);
});

app.put('/api/items/:id', async (req, res) => {
  const { name, category, quantity, unit, status, expiryDate, image } = req.body;
  const { data, error } = await supabase
    .from('items')
    .update({ name, category, quantity, unit, status, expiryDate: expiryDate || '', image: image || '' })
    .eq('id', req.params.id)
    .select()
    .single();
  if (error) return res.status(500).json({ error: error.message });
  res.json(data);
});

app.delete('/api/items/:id', async (req, res) => {
  const { error } = await supabase.from('items').delete().eq('id', req.params.id);
  if (error) return res.status(500).json({ error: error.message });
  res.json({ deleted: req.params.id });
});

// ─── EVENTS ───────────────────────────────────────────────────────────────────
app.get('/api/events', async (req, res) => {
  try {
    const today = new Date().toISOString().split('T')[0];
    const { data: rawEvents, error } = await supabase.from('events').select('*');
    if (error) return res.status(500).json({ error: error.message });

    for (const event of rawEvents) {
      const hDate = event.holdToDate;
      const tDate = event.toDate;
      const isSales = event.type === 'Sales Promotion' || event.type === 'Sales';
      let shouldDeduct =
        (isSales && hDate && hDate < today) ||
        (!isSales && tDate && tDate < today);

      if (shouldDeduct) {
        let deployed = parseJSONSafely(event.deployedItems);
        let consumed = parseJSONSafely(event.consumedItems);
        let changed  = false;
        let newDeployed = [];

        for (const di of deployed) {
          const { data: itemData } = await supabase.from('items').select('category').eq('id', di.itemId).single();
          if (itemData && (itemData.category === 'Gifts and Giveaways' || itemData.category === 'Promotional Merchandise')) {
            const { data: cur } = await supabase.from('items').select('quantity').eq('id', di.itemId).single();
            const newQty = Math.max(0, (cur?.quantity || 0) - di.quantity);
            await supabase.from('items').update({ quantity: newQty }).eq('id', di.itemId);
            consumed.push({ ...di, consumedDate: today });
            changed = true;
          } else {
            newDeployed.push(di);
          }
        }

        if (changed) {
          await supabase.from('events').update({
            deployedItems: JSON.stringify(newDeployed),
            consumedItems: JSON.stringify(consumed),
          }).eq('id', event.id);
          event.deployedItems = JSON.stringify(newDeployed);
          event.consumedItems = JSON.stringify(consumed);
        }
      }
    }

    const events = rawEvents.map(r => ({
      ...r,
      deployedItems: parseJSONSafely(r.deployedItems),
      consumedItems: parseJSONSafely(r.consumedItems),
    }));
    res.json(events);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.post('/api/events', async (req, res) => {
  const { id, type, name, fromDate, toDate, holdFromDate, holdToDate, location, deployedItems, consumedItems } = req.body;
  const row = {
    id: id || 'e' + Date.now().toString(),
    type: type || 'Events and Actionables',
    name, fromDate, toDate, holdFromDate, holdToDate, location,
    deployedItems: JSON.stringify(deployedItems || []),
    consumedItems:  JSON.stringify(consumedItems  || []),
  };
  const { data, error } = await supabase.from('events').insert([row]).select().single();
  if (error) return res.status(500).json({ error: error.message });
  res.json({ ...data, deployedItems: deployedItems || [], consumedItems: consumedItems || [] });
});

app.put('/api/events/:id', async (req, res) => {
  const { type, name, fromDate, toDate, holdFromDate, holdToDate, location, deployedItems, consumedItems } = req.body;
  const updates = {
    type: type || 'Events and Actionables',
    name, fromDate, toDate, holdFromDate, holdToDate, location,
    deployedItems: JSON.stringify(deployedItems || []),
    consumedItems:  JSON.stringify(consumedItems  || []),
  };
  const { data, error } = await supabase.from('events').update(updates).eq('id', req.params.id).select().single();
  if (error) return res.status(500).json({ error: error.message });
  res.json({ ...data, deployedItems: deployedItems || [], consumedItems: consumedItems || [] });
});

app.delete('/api/events/:id', async (req, res) => {
  const { error } = await supabase.from('events').delete().eq('id', req.params.id);
  if (error) return res.status(500).json({ error: error.message });
  res.json({ deleted: req.params.id });
});

// ─── CATEGORIES ───────────────────────────────────────────────────────────────
app.get('/api/categories', async (req, res) => {
  const { data, error } = await supabase.from('categories').select('name').order('name');
  if (error) return res.status(500).json({ error: error.message });
  res.json(data.map(r => r.name));
});

app.post('/api/categories', async (req, res) => {
  const { name } = req.body;
  if (!name) return res.status(400).json({ error: 'Name is required' });
  const { data, error } = await supabase.from('categories').insert([{ name }]).select().single();
  if (error) return res.status(500).json({ error: error.message });
  res.json(data);
});

app.delete('/api/categories/:name', async (req, res) => {
  const { error } = await supabase.from('categories').delete().eq('name', req.params.name);
  if (error) return res.status(500).json({ error: error.message });
  res.json({ message: 'Category deleted' });
});

// ─── Static frontend (local dev only) ────────────────────────────────────────
if (process.env.NODE_ENV !== 'production') {
  try {
    const { default: fs } = await import('fs');
    const distPath = path.join(__dirname, 'dist');
    if (fs.existsSync(distPath)) {
      app.use(express.static(distPath));
      app.get('*', (req, res, next) => {
        if (req.path.startsWith('/api')) return next();
        res.sendFile(path.join(distPath, 'index.html'));
      });
    }
  } catch (_) { /* not available in serverless */ }
}

app.use((err, req, res, next) => {
  console.error(err);
  res.status(500).json({ error: err.message });
});

if (!process.env.VERCEL) {
  app.listen(PORT, () => console.log(`Server running on port ${PORT}`));
}

export default app;
