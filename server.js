import express from 'express';
import cors from 'cors';
import { createClient } from '@supabase/supabase-js';
import path from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const app = express();
const PORT = process.env.PORT || 3000;

app.use(cors());
app.use(express.json({ limit: '10mb' }));

// ─── Supabase Client Setup ───────────────────────────────────────────────────
const SUPABASE_URL = process.env.SUPABASE_URL || process.env.NEXT_PUBLIC_SUPABASE_URL || process.env.VITE_SUPABASE_URL;
const SUPABASE_KEY = process.env.SUPABASE_SERVICE_KEY || process.env.SUPABASE_SERVICE_ROLE_KEY || process.env.SUPABASE_KEY || process.env.SUPABASE_ANON_KEY;

let supabase = null;
if (SUPABASE_URL && SUPABASE_KEY) {
  try {
    supabase = createClient(SUPABASE_URL, SUPABASE_KEY);
  } catch (err) {
    console.error('Supabase client init error:', err.message);
  }
} else {
  console.warn('SUPABASE_URL or SUPABASE_SERVICE_KEY env vars not set. Operating with fallback memory store.');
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

// Default fallback users
const defaultSeedUsers = [
  { id: '1', username: 'arpanmitra4405@gmail.com', email: 'arpanmitra4405@gmail.com', password: 'admin', role: 'admin' },
  { id: '2', username: 'admin@gulkis.com',         email: 'admin@gulkis.com',         password: 'admin', role: 'admin' },
  { id: '3', username: 'viewer@gulkis.com',        email: 'viewer@gulkis.com',        password: 'viewer', role: 'viewer' },
];

// ─── DB Init (runs once on cold start) ───────────────────────────────────────
let dbReady = false;
let dbInitPromise = null;

const ensureDB = async () => {
  if (dbReady) return;
  if (dbInitPromise) return dbInitPromise;

  dbInitPromise = (async () => {
    if (!supabase) {
      dbReady = true;
      return;
    }

    try {
      const timeout = new Promise(resolve => setTimeout(() => resolve('timeout'), 3000));
      const initTask = (async () => {
        const tables = [
          `CREATE TABLE IF NOT EXISTS items (id TEXT PRIMARY KEY, name TEXT, category TEXT, quantity INTEGER, unit TEXT, status TEXT, "expiryDate" TEXT, image TEXT)`,
          `CREATE TABLE IF NOT EXISTS events (id TEXT PRIMARY KEY, type TEXT DEFAULT 'Events and Actionables', name TEXT, "fromDate" TEXT, "toDate" TEXT, "holdFromDate" TEXT, "holdToDate" TEXT, location TEXT, "deployedItems" TEXT, "consumedItems" TEXT)`,
          `CREATE TABLE IF NOT EXISTS users (id TEXT PRIMARY KEY, username TEXT, email TEXT, password TEXT, role TEXT)`,
          `CREATE TABLE IF NOT EXISTS categories (name TEXT PRIMARY KEY)`
        ];

        for (const sql of tables) {
          await supabase.rpc('exec_sql', { query: sql }).catch(() => {});
        }

        const { data: users } = await supabase.from('users').select('id, email, username').catch(() => ({ data: null }));
        const hasArpan = (users || []).some(u => u.email === 'arpanmitra4405@gmail.com' || u.username === 'arpanmitra4405@gmail.com');

        if (!users || users.length === 0) {
          await supabase.from('users').insert(defaultSeedUsers).catch(() => {});
        } else if (!hasArpan) {
          await supabase.from('users').insert([{ id: Date.now().toString(), username: 'arpanmitra4405@gmail.com', email: 'arpanmitra4405@gmail.com', password: 'admin', role: 'admin' }]).catch(() => {});
        }

        const { data: cats } = await supabase.from('categories').select('name').limit(1).catch(() => ({ data: null }));
        if (!cats || cats.length === 0) {
          const defaults = ['Event Assets', 'Gifts and Giveaways', 'Point of Sale (POS items)', 'Promotional Merchandise', 'Games and Play Structures'];
          await supabase.from('categories').insert(defaults.map(n => ({ name: n }))).catch(() => {});
        }
      })();

      await Promise.race([initTask, timeout]);
    } catch (e) {
      console.warn('ensureDB error:', e.message);
    } finally {
      dbReady = true;
    }
  })();

  return dbInitPromise;
};

// In-memory store for password reset tokens (token -> { email, expiresAt })
const resetTokens = new Map();

// ─── Middleware ───────────────────────────────────────────────────────────────
app.use('/api', async (req, res, next) => {
  try { await ensureDB(); } catch (_) {}
  next();
});

// ─── AUTH ─────────────────────────────────────────────────────────────────────
app.post('/api/login', async (req, res) => {
  const { email, username, password } = req.body;
  const userEmail = (email || username || '').trim().toLowerCase();
  if (!userEmail || !password) {
    return res.status(400).json({ error: 'Email and password are required' });
async function fetchUsersSafe() {
  if (supabase) {
    try {
      const fetchPromise = supabase.from('users').select('*');
      const timeoutPromise = new Promise(resolve => setTimeout(() => resolve({ data: null }), 2500));
      const res = await Promise.race([fetchPromise, timeoutPromise]);
      if (res && res.data && Array.isArray(res.data) && res.data.length > 0) {
        return res.data.map(u => ({
          ...u,
          email: u.email || u.username,
          username: u.username || u.email
        }));
      }
    } catch (_) {}
  }
  return defaultSeedUsers;
}

// ─── AUTH ─────────────────────────────────────────────────────────────────────
app.post('/api/login', async (req, res) => {
  const { email, username, password } = req.body;
  const userEmail = (email || username || '').trim().toLowerCase();
  if (!userEmail || !password) {
    return res.status(400).json({ error: 'Email and password are required' });
  }

  const allUsers = await fetchUsersSafe();

  const matchedUser = allUsers.find(u => 
    ((u.email && u.email.toLowerCase() === userEmail) || (u.username && u.username.toLowerCase() === userEmail)) && 
    u.password === password
  );

  if (!matchedUser) {
    return res.status(401).json({ error: 'Invalid email or password' });
  }

  return res.json({
    success: true,
    user: {
      id: matchedUser.id,
      email: matchedUser.email || matchedUser.username,
      username: matchedUser.email || matchedUser.username,
      role: matchedUser.role
    }
  });
});

app.post('/api/forgot-password', async (req, res) => {
  const { email } = req.body;
  const targetEmail = (email || '').trim().toLowerCase();
  if (!targetEmail) {
    return res.status(400).json({ error: 'Email address is required' });
  }

  const allUsers = await fetchUsersSafe();

  const matchedUser = allUsers.find(u => 
    (u.email && u.email.toLowerCase() === targetEmail) || 
    (u.username && u.username.toLowerCase() === targetEmail)
  );

  if (!matchedUser) {
    return res.status(404).json({ error: 'No account found with this email address' });
  }

  const userEmail = matchedUser.email || matchedUser.username || targetEmail;
  const token = 'rst_' + Math.random().toString(36).substring(2, 10) + Date.now().toString(36);
  const expiresAt = Date.now() + 30 * 60 * 1000; // 30 minutes

  resetTokens.set(token, { email: userEmail.toLowerCase(), expiresAt });

  const resetLink = `/reset-password?token=${token}&email=${encodeURIComponent(userEmail)}`;

  return res.json({
    success: true,
    message: `Password reset email sent to ${userEmail}`,
    email: userEmail,
    token,
    resetLink
  });
});

app.post('/api/reset-password', async (req, res) => {
  const { token, email, newPassword } = req.body;
  const targetEmail = (email || '').trim().toLowerCase();

  if (!newPassword || newPassword.length < 4) {
    return res.status(400).json({ error: 'Password must be at least 4 characters long' });
  }

  if (token) {
    const record = resetTokens.get(token);
    if (!record || record.expiresAt < Date.now()) {
      return res.status(400).json({ error: 'Invalid or expired reset token. Please request a new link.' });
    }
  }

  const allUsers = await fetchUsersSafe();

  const targetUser = allUsers.find(u => 
    (u.email && u.email.toLowerCase() === targetEmail) || 
    (u.username && u.username.toLowerCase() === targetEmail)
  );

  if (!targetUser) {
    return res.status(404).json({ error: 'User not found' });
  }

  targetUser.password = newPassword;

  if (supabase) {
    await supabase.from('users').update({ password: newPassword }).eq('id', targetUser.id).catch(() => {});
  }

  if (token) resetTokens.delete(token);

  return res.json({ success: true, message: 'Password has been updated successfully' });
});

// ─── USERS ────────────────────────────────────────────────────────────────────
app.get('/api/users', async (req, res) => {
  const allUsers = await fetchUsersSafe();
  const formatted = allUsers.map(u => ({
    id: u.id,
    email: u.email || u.username,
    username: u.email || u.username,
    role: u.role
  }));
  return res.json(formatted);
});

app.post('/api/users', async (req, res) => {
  const { email, username, password, role } = req.body;
  const userEmail = (email || username || '').trim();
  const newId = Date.now().toString();

  const newUser = { id: newId, username: userEmail, email: userEmail, password, role };
  defaultSeedUsers.push(newUser);

  if (supabase) {
    await supabase.from('users').insert([newUser]).catch(() => {});
  }

  return res.json({ id: newId, email: userEmail, username: userEmail, role });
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
      let shouldDeduct =
        (event.type === 'Sales' && hDate && hDate < today) ||
        (event.type !== 'Sales' && tDate && tDate < today);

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

// ─── Static frontend ────────────────────────────────────────────────────────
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

app.use((err, req, res, next) => {
  console.error(err);
  res.status(500).json({ error: err.message });
});

if (!process.env.VERCEL) {
  app.listen(PORT, () => console.log(`Server running on port ${PORT}`));
}

export default app;
