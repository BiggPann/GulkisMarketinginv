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
const SUPABASE_URL  = process.env.SUPABASE_URL;
const SUPABASE_KEY  = process.env.SUPABASE_SERVICE_KEY;

if (!SUPABASE_URL || !SUPABASE_KEY) {
  console.error('FATAL: SUPABASE_URL and SUPABASE_SERVICE_KEY env vars must be set!');
}

const supabase = createClient(SUPABASE_URL, SUPABASE_KEY);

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
      username TEXT UNIQUE,
      password TEXT,
      role TEXT
    )`,
    `CREATE TABLE IF NOT EXISTS categories (
      name TEXT PRIMARY KEY
    )`,
  ];

  for (const sql of tables) {
    const { error } = await supabase.rpc('exec_sql', { query: sql }).catch(() => ({ error: 'rpc not available' }));
    // If rpc not available we rely on tables already existing in Supabase dashboard
  }

  // Seed default users
  const { data: users } = await supabase.from('users').select('id').limit(1);
  if (!users || users.length === 0) {
    await supabase.from('users').insert([
      { id: Date.now().toString(),       username: 'admin',  password: 'admin',  role: 'admin'  },
      { id: (Date.now()+1).toString(),   username: 'viewer', password: 'viewer', role: 'viewer' },
    ]);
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
  const { username, password } = req.body;
  const { data, error } = await supabase
    .from('users')
    .select('id, username, role')
    .eq('username', username)
    .eq('password', password)
    .single();
  if (error || !data) return res.status(401).json({ error: 'Invalid username or password' });
  res.json({ success: true, user: data });
});

// ─── USERS ────────────────────────────────────────────────────────────────────
app.get('/api/users', async (req, res) => {
  const { data, error } = await supabase.from('users').select('id, username, role');
  if (error) return res.status(500).json({ error: error.message });
  res.json(data);
});

app.post('/api/users', async (req, res) => {
  const { username, password, role } = req.body;
  const id = Date.now().toString();
  const { data, error } = await supabase.from('users').insert([{ id, username, password, role }]).select('id, username, role').single();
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
