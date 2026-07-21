import express from 'express';
import cors from 'cors';
import sqlite3 from 'sqlite3';
import fs from 'fs';
import os from 'os';
import path from 'path';

// For ES Modules __dirname equivalent
import { fileURLToPath, pathToFileURL } from 'url';
const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const app = express();
const PORT = process.env.PORT || 3000;

app.use(cors());
app.use(express.json({ limit: '10mb' }));

const isCloud = !!(process.env.POSTGRES_URL || process.env.DATABASE_URL);

let queryDB; 

if (isCloud) {
  console.log('Detected POSTGRES_URL/DATABASE_URL. Using PostgreSQL (Cloud Mode).');
  const pool = new Pool({
    connectionString: process.env.POSTGRES_URL || process.env.DATABASE_URL,
    ssl: process.env.NODE_ENV === 'production' ? { rejectUnauthorized: false } : false
  });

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
  console.log('No POSTGRES_URL found. Attempting to fall back to SQLite (Local Mode).');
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
      throw new Error("Database not configured! Please set the POSTGRES_URL environment variable.");
    };
  }
}

const initDB = async () => {
  try {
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
      )`, () => {
        // Safe alteration for existing tables
        db.run(`ALTER TABLE items ADD COLUMN image TEXT`, (err) => { });
      });

      // Create Events Table
      db.run(`CREATE TABLE IF NOT EXISTS events (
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
      )`);

      // Create Users Table
      db.run(`CREATE TABLE IF NOT EXISTS users (
        id TEXT PRIMARY KEY,
        username TEXT UNIQUE,
        password TEXT,
        role TEXT
      )`, () => {
        db.get("SELECT count(*) as count FROM users", (err, row) => {
          if (row && row.count === 0) {
            db.run("INSERT INTO users (id, username, password, role) VALUES (?, ?, ?, ?)", [Date.now().toString(), 'admin', 'admin', 'admin']);
            db.run("INSERT INTO users (id, username, password, role) VALUES (?, ?, ?, ?)", [(Date.now() + 1).toString(), 'viewer', 'viewer', 'viewer']);
          }
        });
      });

      // Create Categories Table
      db.run(`CREATE TABLE IF NOT EXISTS categories (
        name TEXT PRIMARY KEY
      )`, () => {
        db.get("SELECT count(*) as count FROM categories", (err, row) => {
          if (row && row.count === 0) {
            const defaults = ['Event Assets', 'Gifts and Giveaways', 'Point of Sale (POS Assets)', 'Marketing Material', 'Play Structures'];
            defaults.forEach(cat => {
              db.run("INSERT INTO categories (name) VALUES (?)", [cat]);
            });
          }
        });
      });
    });
  }
});

// Promisify DB calls for easier async processing
const dbRun = (query, params) => new Promise((resolve, reject) => db.run(query, params, function (err) { err ? reject(err) : resolve(this) }));
const dbGet = (query, params) => new Promise((resolve, reject) => db.get(query, params, (err, row) => err ? reject(err) : resolve(row)));
const dbAll = (query, params) => new Promise((resolve, reject) => db.all(query, params, (err, rows) => err ? reject(err) : resolve(rows)));

// --- USERS API ---
app.post('/api/login', async (req, res) => {
  const { username, password } = req.body;
  try {
    const user = await dbGet("SELECT id, username, role FROM users WHERE username = ? AND password = ?", [username, password]);
    if (user) {
      res.json({ success: true, user });
    } else {
      res.status(401).json({ error: 'Invalid username or password' });
    }
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

app.get('/api/users', async (req, res) => {
  try {
    const users = await dbAll("SELECT id, username, role FROM users", []);
    res.json(users);
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

app.post('/api/users', async (req, res) => {
  const { username, password, role } = req.body;
  const id = Date.now().toString();
  try {
    await dbRun("INSERT INTO users (id, username, password, role) VALUES (?, ?, ?, ?)", [id, username, password, role]);
    const newUser = await dbGet("SELECT id, username, role FROM users WHERE id = ?", [id]);
    res.json(newUser);
  } catch (error) {
    if (error.message.includes('UNIQUE')) {
      res.status(400).json({ error: 'Username already exists' });
    } else {
      res.status(500).json({ error: error.message });
    }
  }
});

app.delete('/api/users/:id', async (req, res) => {
  const { id } = req.params;
  try {
    await dbRun("DELETE FROM users WHERE id = ?", [id]);
    res.json({ message: 'User deleted successfully' });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// --- ITEMS API ---

app.get('/api/items', async (req, res) => {
  try {
    const rows = await dbAll("SELECT * FROM items", []);
    res.json(rows);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.post('/api/items', async (req, res) => {
  const { id, name, category, quantity, unit, status, expiryDate, image } = req.body;
  const newId = id || Date.now().toString();
  try {
    await dbRun(`INSERT INTO items (id, name, category, quantity, unit, status, expiryDate, image) VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
      [newId, name, category, quantity, unit, status, expiryDate || '', image || '']);
    res.json({ id: newId, name, category, quantity, unit, status, expiryDate, image });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.put('/api/items/:id', async (req, res) => {
  const { name, category, quantity, unit, status, expiryDate, image } = req.body;
  try {
    await dbRun(`UPDATE items SET name = ?, category = ?, quantity = ?, unit = ?, status = ?, expiryDate = ?, image = ? WHERE id = ?`,
      [name, category, quantity, unit, status, expiryDate || '', image || '', req.params.id]);
    res.json({ id: req.params.id, name, category, quantity, unit, status, expiryDate, image });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.delete('/api/items/:id', async (req, res) => {
  try {
    await dbRun(`DELETE FROM items WHERE id = ?`, req.params.id);
    res.json({ deleted: req.params.id });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// --- EVENTS API ---

app.get('/api/events', async (req, res) => {
  try {
    const today = new Date().toISOString().split('T')[0];
    const rawEvents = await dbAll("SELECT * FROM events", []);

    for (const event of rawEvents) {
      let shouldDeduct = false;
      if (event.type === 'Sales' && event.holdToDate && event.holdToDate < today) {
        shouldDeduct = true;
      } else if (event.type !== 'Sales' && event.toDate && event.toDate < today) {
        shouldDeduct = true;
      }

      if (shouldDeduct) {
        let deployed = event.deployedItems ? JSON.parse(event.deployedItems) : [];
        let consumed = event.consumedItems ? JSON.parse(event.consumedItems) : [];
        let hasChanges = false;

        let newDeployed = [];
        for (const di of deployed) {
          const item = await dbGet("SELECT category FROM items WHERE id = ?", [di.itemId]);
          if (item && (item.category === 'Gifts and Giveaways' || item.category === 'Marketing Material')) {
            await dbRun("UPDATE items SET quantity = MAX(0, quantity - ?) WHERE id = ?", [di.quantity, di.itemId]);
            consumed.push({ ...di, consumedDate: today });
            hasChanges = true;
          } else {
            newDeployed.push(di);
          }
        }

        if (hasChanges) {
          await dbRun("UPDATE events SET deployedItems = ?, consumedItems = ? WHERE id = ?",
            [JSON.stringify(newDeployed), JSON.stringify(consumed), event.id]);
          event.deployedItems = JSON.stringify(newDeployed);
          event.consumedItems = JSON.stringify(consumed);
        }
      }
    }

    // parse deployedItems and consumedItems back to JSON array for frontend
    const events = rawEvents.map(r => ({
      ...r,
      deployedItems: r.deployedItems ? JSON.parse(r.deployedItems) : [],
      consumedItems: r.consumedItems ? JSON.parse(r.consumedItems) : []
    }));
    res.json(events);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.post('/api/events', async (req, res) => {
  const { id, type, name, fromDate, toDate, holdFromDate, holdToDate, location, deployedItems, consumedItems } = req.body;
  const newId = id || 'e' + Date.now().toString();
  const eventType = type || 'Events and Actionables';
  const deployedItemsStr = JSON.stringify(deployedItems || []);
  const consumedItemsStr = JSON.stringify(consumedItems || []);

  try {
    await dbRun(`INSERT INTO events (id, type, name, fromDate, toDate, holdFromDate, holdToDate, location, deployedItems, consumedItems) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [newId, eventType, name, fromDate, toDate, holdFromDate, holdToDate, location, deployedItemsStr, consumedItemsStr]);
    res.json({ id: newId, type: eventType, name, fromDate, toDate, holdFromDate, holdToDate, location, deployedItems: deployedItems || [], consumedItems: consumedItems || [] });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.put('/api/events/:id', async (req, res) => {
  const { type, name, fromDate, toDate, holdFromDate, holdToDate, location, deployedItems, consumedItems } = req.body;
  const eventType = type || 'Events and Actionables';
  const deployedItemsStr = JSON.stringify(deployedItems || []);
  const consumedItemsStr = JSON.stringify(consumedItems || []);

  try {
    await dbRun(`UPDATE events SET type = ?, name = ?, fromDate = ?, toDate = ?, holdFromDate = ?, holdToDate = ?, location = ?, deployedItems = ?, consumedItems = ? WHERE id = ?`,
      [eventType, name, fromDate, toDate, holdFromDate, holdToDate, location, deployedItemsStr, consumedItemsStr, req.params.id]);
    res.json({ id: req.params.id, type: eventType, name, fromDate, toDate, holdFromDate, holdToDate, location, deployedItems: deployedItems || [], consumedItems: consumedItems || [] });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.delete('/api/events/:id', async (req, res) => {
  try {
    await dbRun(`DELETE FROM events WHERE id = ?`, req.params.id);
    res.json({ deleted: req.params.id });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// --- CATEGORIES API ---
app.get('/api/categories', async (req, res) => {
  try {
    const rows = await dbAll("SELECT name FROM categories ORDER BY name", []);
    res.json(rows.map(r => r.name));
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.post('/api/categories', async (req, res) => {
  const { name } = req.body;
  if (!name) return res.status(400).json({ error: 'Name is required' });
  try {
    await dbRun("INSERT INTO categories (name) VALUES (?)", [name]);
    res.json({ name });
  } catch (err) {
    if (err.message.includes('UNIQUE')) {
      res.status(400).json({ error: 'Category already exists' });
    } else {
      res.status(500).json({ error: err.message });
    }
  }
});

app.delete('/api/categories/:name', async (req, res) => {
  try {
    await dbRun("DELETE FROM categories WHERE name = ?", [req.params.name]);
    res.json({ message: 'Category deleted' });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

const isMainModule = process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href;

if (isMainModule) {
  app.listen(PORT, () => {
    console.log(`Server running on port ${PORT}`);
  });
}

export default app;
