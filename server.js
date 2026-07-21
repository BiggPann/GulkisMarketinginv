import express from 'express';
import cors from 'cors';
import pg from 'pg';
import path from 'path';
import { fileURLToPath } from 'url';
import fs from 'fs';

const { Pool } = pg;

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const app = express();
const PORT = process.env.PORT || 3000;

app.use(cors());
app.use(express.json({ limit: '10mb' }));

const connectionString = process.env.DATABASE_URL || process.env.POSTGRES_URL;
const isCloud = !!(connectionString || process.env.PGHOST);

let queryDB;

if (isCloud) {
  console.log('Detected cloud database. Using PostgreSQL.');
  
  let poolConfig;
  if (process.env.PGHOST) {
    poolConfig = {
      host: process.env.PGHOST,
      user: process.env.PGUSER || 'postgres',
      password: process.env.PGPASSWORD,
      database: process.env.PGDATABASE || 'postgres',
      port: parseInt(process.env.PGPORT || '5432'),
      ssl: { rejectUnauthorized: false }
    };
  } else {
    poolConfig = {
      connectionString: connectionString,
      ssl: { rejectUnauthorized: false }
    };
  }

  const pool = new Pool(poolConfig);

  queryDB = async (sql, params = []) => {
    let pgSql = sql;
    let i = 1;
    while (pgSql.includes('?')) {
      pgSql = pgSql.replace('?', `$${i}`);
      i++;
    }
    const { rows } = await pool.query(pgSql, params);
    return rows;
  };
} else {
  console.log('No cloud database found. Attempting to fall back to SQLite.');
  try {
    const sqlite3 = (await import('sqlite3')).default;
    const dbPath = path.join(__dirname, 'inventory.sqlite');
    const db = new sqlite3.Database(dbPath, (err) => {
      if (err) console.error('Error opening SQLite DB', err.message);
    });

    queryDB = (sql, params = []) => {
      return new Promise((resolve, reject) => {
        if (sql.trim().toUpperCase().startsWith('SELECT')) {
          db.all(sql, params, (err, rows) => err ? reject(err) : resolve(rows));
        } else {
          db.run(sql, params, function (err) { err ? reject(err) : resolve(this) });
        }
      });
    };
  } catch (err) {
    queryDB = async () => {
      throw new Error("Database not configured! Please set PGHOST or DATABASE_URL in Vercel environment variables.");
    };
  }
}

// Ensure DB schema is created before any request is processed
let isDbInitialized = false;
let dbInitPromise = null;

const ensureDB = async () => {
  if (isDbInitialized) return;
  if (!dbInitPromise) {
    dbInitPromise = (async () => {
      await queryDB(`
        CREATE TABLE IF NOT EXISTS items (
          id TEXT PRIMARY KEY,
          name TEXT,
          category TEXT,
          quantity INTEGER,
          unit TEXT,
          status TEXT,
          expiryDate TEXT,
          image TEXT
        )
      `);

      await queryDB(`
        CREATE TABLE IF NOT EXISTS events (
          id TEXT PRIMARY KEY,
          type TEXT DEFAULT 'Events and Actionables',
          name TEXT,
          fromDate TEXT,
          toDate TEXT,
          holdFromDate TEXT,
          holdToDate TEXT,
          location TEXT,
          deployedItems TEXT,
          consumedItems TEXT
        )
      `);

      await queryDB(`
        CREATE TABLE IF NOT EXISTS users (
          id TEXT PRIMARY KEY,
          username TEXT UNIQUE,
          password TEXT,
          role TEXT
        )
      `);

      const users = await queryDB("SELECT count(*) as count FROM users");
      const count = parseInt(users[0]?.count || 0);
      if (count === 0) {
        try {
          await queryDB("INSERT INTO users (id, username, password, role) VALUES (?, ?, ?, ?)", [Date.now().toString(), 'admin', 'admin', 'admin']);
          await queryDB("INSERT INTO users (id, username, password, role) VALUES (?, ?, ?, ?)", [(Date.now() + 1).toString(), 'viewer', 'viewer', 'viewer']);
        } catch (e) {}
      }

      await queryDB(`
        CREATE TABLE IF NOT EXISTS categories (
          name TEXT PRIMARY KEY
        )
      `);

      const cats = await queryDB("SELECT count(*) as count FROM categories");
      const catCount = parseInt(cats[0]?.count || 0);
      if (catCount === 0) {
        const defaults = ['Event Assets', 'Gifts and Giveaways', 'Point of Sale (POS items)', 'Promotional Merchandise', 'Games and Play Structures'];
        for (const cat of defaults) {
          try {
            await queryDB("INSERT INTO categories (name) VALUES (?)", [cat]);
          } catch (e) {}
        }
      }
      isDbInitialized = true;
      console.log('Database initialized successfully.');
    })();
  }
  await dbInitPromise;
};

const router = express.Router();

// Router Middleware
router.use(async (req, res, next) => {
  try {
    await ensureDB();
    next();
  } catch (err) {
    console.error("DB Initialization Middleware Error:", err);
    res.status(500).json({ error: "Database error: " + err.message });
  }
});

// --- USERS API ---
router.post('/login', async (req, res) => {
  const { username, password } = req.body;
  try {
    const rows = await queryDB("SELECT id, username, role FROM users WHERE username = ? AND password = ?", [username, password]);
    if (rows && rows.length > 0) {
      res.json({ success: true, user: rows[0] });
    } else {
      res.status(401).json({ error: 'Invalid username or password' });
    }
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

router.get('/users', async (req, res) => {
  try {
    const rows = await queryDB("SELECT id, username, role FROM users");
    res.json(rows);
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

router.post('/users', async (req, res) => {
  const { username, password, role } = req.body;
  const id = Date.now().toString();
  try {
    await queryDB("INSERT INTO users (id, username, password, role) VALUES (?, ?, ?, ?)", [id, username, password, role]);
    const rows = await queryDB("SELECT id, username, role FROM users WHERE id = ?", [id]);
    res.json(rows[0]);
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

router.delete('/users/:id', async (req, res) => {
  const { id } = req.params;
  try {
    await queryDB("DELETE FROM users WHERE id = ?", [id]);
    res.json({ message: 'User deleted successfully' });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// --- ITEMS API ---
router.get('/items', async (req, res) => {
  try {
    const rows = await queryDB("SELECT * FROM items");
    res.json(rows);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

router.post('/items', async (req, res) => {
  const { id, name, category, quantity, unit, status, expiryDate, image } = req.body;
  const newId = id || Date.now().toString();
  try {
    await queryDB(`INSERT INTO items (id, name, category, quantity, unit, status, expiryDate, image) VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
      [newId, name, category, quantity, unit, status, expiryDate || '', image || '']);
    res.json({ id: newId, name, category, quantity, unit, status, expiryDate, image });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

router.put('/items/:id', async (req, res) => {
  const { name, category, quantity, unit, status, expiryDate, image } = req.body;
  try {
    await queryDB(`UPDATE items SET name = ?, category = ?, quantity = ?, unit = ?, status = ?, expiryDate = ?, image = ? WHERE id = ?`,
      [name, category, quantity, unit, status, expiryDate || '', image || '', req.params.id]);
    res.json({ id: req.params.id, name, category, quantity, unit, status, expiryDate, image });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

router.delete('/items/:id', async (req, res) => {
  try {
    await queryDB(`DELETE FROM items WHERE id = ?`, [req.params.id]);
    res.json({ deleted: req.params.id });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// --- EVENTS API ---
router.get('/events', async (req, res) => {
  try {
    const today = new Date().toISOString().split('T')[0];
    const rawEvents = await queryDB("SELECT * FROM events");
    
    for (const event of rawEvents) {
      let shouldDeduct = false;
      const hDate = event.holdtodate || event.holdToDate;
      const tDate = event.todate || event.toDate;

      if (event.type === 'Sales' && hDate && hDate < today) {
        shouldDeduct = true;
      } else if (event.type !== 'Sales' && tDate && tDate < today) {
        shouldDeduct = true;
      }
      
      const dItemsRaw = event.deployeditems || event.deployedItems;
      const cItemsRaw = event.consumeditems || event.consumedItems;

      if (shouldDeduct) {
        let deployed = dItemsRaw ? JSON.parse(dItemsRaw) : [];
        let consumed = cItemsRaw ? JSON.parse(cItemsRaw) : [];
        let hasChanges = false;
        
        let newDeployed = [];
        for (const di of deployed) {
          const items = await queryDB("SELECT category FROM items WHERE id = ?", [di.itemId]);
          if (items && items.length > 0 && (items[0].category === 'Gifts and Giveaways' || items[0].category === 'Promotional Merchandise')) {
            if (isCloud) {
              await queryDB("UPDATE items SET quantity = GREATEST(0, quantity - ?) WHERE id = ?", [di.quantity, di.itemId]);
            } else {
              await queryDB("UPDATE items SET quantity = MAX(0, quantity - ?) WHERE id = ?", [di.quantity, di.itemId]);
            }
            consumed.push({ ...di, consumedDate: today });
            hasChanges = true;
          } else {
            newDeployed.push(di);
          }
        }
        
        if (hasChanges) {
          await queryDB("UPDATE events SET deployedItems = ?, consumedItems = ? WHERE id = ?", 
            [JSON.stringify(newDeployed), JSON.stringify(consumed), event.id]);
          event.deployeditems = JSON.stringify(newDeployed);
          event.consumeditems = JSON.stringify(consumed);
        }
      }
    }
    
    const events = rawEvents.map(r => ({
      ...r,
      fromDate: r.fromdate || r.fromDate,
      toDate: r.todate || r.toDate,
      holdFromDate: r.holdfromdate || r.holdFromDate,
      holdToDate: r.holdtodate || r.holdToDate,
      deployedItems: (r.deployeditems || r.deployedItems) ? JSON.parse(r.deployeditems || r.deployedItems) : [],
      consumedItems: (r.consumeditems || r.consumedItems) ? JSON.parse(r.consumeditems || r.consumedItems) : []
    }));
    res.json(events);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

router.post('/events', async (req, res) => {
  const { id, type, name, fromDate, toDate, holdFromDate, holdToDate, location, deployedItems, consumedItems } = req.body;
  const newId = id || 'e' + Date.now().toString();
  const eventType = type || 'Events and Actionables';
  const deployedItemsStr = JSON.stringify(deployedItems || []);
  const consumedItemsStr = JSON.stringify(consumedItems || []);
  
  try {
    await queryDB(`INSERT INTO events (id, type, name, fromDate, toDate, holdFromDate, holdToDate, location, deployedItems, consumedItems) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [newId, eventType, name, fromDate, toDate, holdFromDate, holdToDate, location, deployedItemsStr, consumedItemsStr]);
    res.json({ id: newId, type: eventType, name, fromDate, toDate, holdFromDate, holdToDate, location, deployedItems: deployedItems || [], consumedItems: consumedItems || [] });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

router.put('/events/:id', async (req, res) => {
  const { type, name, fromDate, toDate, holdFromDate, holdToDate, location, deployedItems, consumedItems } = req.body;
  const eventType = type || 'Events and Actionables';
  const deployedItemsStr = JSON.stringify(deployedItems || []);
  const consumedItemsStr = JSON.stringify(consumedItems || []);
  
  try {
    await queryDB(`UPDATE events SET type = ?, name = ?, fromDate = ?, toDate = ?, holdFromDate = ?, holdToDate = ?, location = ?, deployedItems = ?, consumedItems = ? WHERE id = ?`,
      [eventType, name, fromDate, toDate, holdFromDate, holdToDate, location, deployedItemsStr, consumedItemsStr, req.params.id]);
    res.json({ id: req.params.id, type: eventType, name, fromDate, toDate, holdFromDate, holdToDate, location, deployedItems: deployedItems || [], consumedItems: consumedItems || [] });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

router.delete('/events/:id', async (req, res) => {
  try {
    await queryDB(`DELETE FROM events WHERE id = ?`, [req.params.id]);
    res.json({ deleted: req.params.id });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// --- CATEGORIES API ---
router.get('/categories', async (req, res) => {
  try {
    const rows = await queryDB("SELECT name FROM categories ORDER BY name");
    res.json(rows.map(r => r.name));
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

router.post('/categories', async (req, res) => {
  const { name } = req.body;
  if (!name) return res.status(400).json({ error: 'Name is required' });
  try {
    await queryDB("INSERT INTO categories (name) VALUES (?)", [name]);
    res.json({ name });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

router.delete('/categories/:name', async (req, res) => {
  try {
    await queryDB("DELETE FROM categories WHERE name = ?", [req.params.name]);
    res.json({ message: 'Category deleted' });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Mount Router on both '/api' and '/' to ensure Vercel serverless routing works under all path conditions
app.use('/api', router);
app.use('/', router);

// Error handling middleware
app.use((err, req, res, next) => {
  console.error("Unhandled API Error:", err);
  res.status(500).json({ error: err.message || "Internal Server Error" });
});

// Local listening support
if (process.env.NODE_ENV !== 'production' && !process.env.VERCEL) {
  const distPath = path.join(__dirname, 'dist');
  if (fs.existsSync(distPath)) {
    app.use(express.static(distPath));
    app.use((req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }
  app.listen(PORT, () => {
    console.log(`Server running on port ${PORT}`);
  });
}

export default app;
