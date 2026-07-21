import { createClient } from '@supabase/supabase-js';

// ─── Supabase Client ──────────────────────────────────────────────────────────
const SUPABASE_URL = process.env.SUPABASE_URL;
const SUPABASE_KEY = process.env.SUPABASE_SERVICE_KEY;

if (!SUPABASE_URL || !SUPABASE_KEY) {
  console.error('FATAL: SUPABASE_URL and SUPABASE_SERVICE_KEY env vars must be set!');
}

const supabase = createClient(SUPABASE_URL, SUPABASE_KEY);

// ─── CORS Headers ─────────────────────────────────────────────────────────────
function setCors(res) {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'GET,POST,PUT,DELETE,OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization');
}

// ─── DB Seeder (safe to call multiple times) ──────────────────────────────────
let seeded = false;
async function seedIfNeeded() {
  if (seeded) return;
  seeded = true;
  try {
    const { data: users } = await supabase.from('users').select('id').limit(1);
    if (!users || users.length === 0) {
      await supabase.from('users').insert([
        { id: Date.now().toString(), username: 'admin', password: 'admin', role: 'admin' },
        { id: (Date.now() + 1).toString(), username: 'viewer', password: 'viewer', role: 'viewer' },
      ]);
    }
    const { data: cats } = await supabase.from('categories').select('name').limit(1);
    if (!cats || cats.length === 0) {
      const defaults = [
        'Event Assets',
        'Gifts and Giveaways',
        'Point of Sale (POS items)',
        'Promotional Merchandise',
        'Games and Play Structures',
      ];
      await supabase.from('categories').insert(defaults.map(n => ({ name: n })));
    }
  } catch (e) {
    console.error('Seed error:', e.message);
  }
}

// ─── Body Parser ──────────────────────────────────────────────────────────────
async function parseBody(req) {
  return new Promise((resolve) => {
    let data = '';
    req.on('data', chunk => (data += chunk));
    req.on('end', () => {
      try {
        resolve(data ? JSON.parse(data) : {});
      } catch {
        resolve({});
      }
    });
    req.on('error', () => resolve({}));
  });
}

// ─── Main Handler ─────────────────────────────────────────────────────────────
export default async function handler(req, res) {
  setCors(res);

  // Handle CORS preflight
  if (req.method === 'OPTIONS') {
    res.status(200).end();
    return;
  }

  await seedIfNeeded();

  // Parse URL path — strip leading /api
  const rawUrl = req.url || '/';
  const url = rawUrl.replace(/^\/api/, '') || '/';
  const parts = url.split('?')[0].split('/').filter(Boolean); // e.g. ['items'] or ['items','123']
  const resource = parts[0]; // 'items' | 'events' | 'categories' | 'users' | 'login'
  const id = parts[1];       // optional ID or name

  try {
    // ── AUTH ──────────────────────────────────────────────────────────────────
    if (resource === 'login' && req.method === 'POST') {
      const { username, password } = await parseBody(req);
      const { data, error } = await supabase
        .from('users')
        .select('id, username, role')
        .eq('username', username)
        .eq('password', password)
        .single();
      if (error || !data) {
        res.status(401).json({ error: 'Invalid username or password' });
        return;
      }
      res.status(200).json({ success: true, user: data });
      return;
    }

    // ── USERS ─────────────────────────────────────────────────────────────────
    if (resource === 'users') {
      if (req.method === 'GET') {
        const { data, error } = await supabase.from('users').select('id, username, role');
        if (error) { res.status(500).json({ error: error.message }); return; }
        res.status(200).json(data);
        return;
      }
      if (req.method === 'POST') {
        const { username, password, role } = await parseBody(req);
        const newId = Date.now().toString();
        const { data, error } = await supabase
          .from('users')
          .insert([{ id: newId, username, password, role }])
          .select('id, username, role')
          .single();
        if (error) { res.status(500).json({ error: error.message }); return; }
        res.status(200).json(data);
        return;
      }
      if (req.method === 'DELETE' && id) {
        const { error } = await supabase.from('users').delete().eq('id', id);
        if (error) { res.status(500).json({ error: error.message }); return; }
        res.status(200).json({ message: 'User deleted successfully' });
        return;
      }
    }

    // ── ITEMS ─────────────────────────────────────────────────────────────────
    if (resource === 'items') {
      if (req.method === 'GET') {
        const { data, error } = await supabase.from('items').select('*');
        if (error) { res.status(500).json({ error: error.message }); return; }
        res.status(200).json(data);
        return;
      }
      if (req.method === 'POST') {
        const body = await parseBody(req);
        const { name, category, quantity, unit, status, expiryDate, image } = body;
        const newId = body.id || Date.now().toString();
        const { data, error } = await supabase
          .from('items')
          .insert([{ id: newId, name, category, quantity, unit, status, expiryDate: expiryDate || '', image: image || '' }])
          .select()
          .single();
        if (error) { res.status(500).json({ error: error.message }); return; }
        res.status(200).json(data);
        return;
      }
      if (req.method === 'PUT' && id) {
        const { name, category, quantity, unit, status, expiryDate, image } = await parseBody(req);
        const { data, error } = await supabase
          .from('items')
          .update({ name, category, quantity, unit, status, expiryDate: expiryDate || '', image: image || '' })
          .eq('id', id)
          .select()
          .single();
        if (error) { res.status(500).json({ error: error.message }); return; }
        res.status(200).json(data);
        return;
      }
      if (req.method === 'DELETE' && id) {
        const { error } = await supabase.from('items').delete().eq('id', id);
        if (error) { res.status(500).json({ error: error.message }); return; }
        res.status(200).json({ deleted: id });
        return;
      }
    }

    // ── EVENTS ────────────────────────────────────────────────────────────────
    if (resource === 'events') {
      if (req.method === 'GET') {
        const today = new Date().toISOString().split('T')[0];
        const { data: rawEvents, error } = await supabase.from('events').select('*');
        if (error) { res.status(500).json({ error: error.message }); return; }

        for (const event of rawEvents) {
          const hDate = event.holdToDate;
          const tDate = event.toDate;
          const shouldDeduct =
            (event.type === 'Sales' && hDate && hDate < today) ||
            (event.type !== 'Sales' && tDate && tDate < today);

          if (shouldDeduct) {
            let deployed = event.deployedItems ? JSON.parse(event.deployedItems) : [];
            let consumed = event.consumedItems ? JSON.parse(event.consumedItems) : [];
            let changed = false;
            let newDeployed = [];

            for (const di of deployed) {
              const { data: itemData } = await supabase.from('items').select('category').eq('id', di.itemId).single();
              if (
                itemData &&
                (itemData.category === 'Gifts and Giveaways' ||
                  itemData.category === 'Promotional Merchandise')
              ) {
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
              await supabase
                .from('events')
                .update({
                  deployedItems: JSON.stringify(newDeployed),
                  consumedItems: JSON.stringify(consumed),
                })
                .eq('id', event.id);
              event.deployedItems = JSON.stringify(newDeployed);
              event.consumedItems = JSON.stringify(consumed);
            }
          }
        }

        const events = rawEvents.map(r => ({
          ...r,
          deployedItems: r.deployedItems ? JSON.parse(r.deployedItems) : [],
          consumedItems: r.consumedItems ? JSON.parse(r.consumedItems) : [],
        }));
        res.status(200).json(events);
        return;
      }

      if (req.method === 'POST') {
        const body = await parseBody(req);
        const { type, name, fromDate, toDate, holdFromDate, holdToDate, location, deployedItems, consumedItems } = body;
        const row = {
          id: body.id || 'e' + Date.now().toString(),
          type: type || 'Events and Actionables',
          name, fromDate, toDate, holdFromDate, holdToDate, location,
          deployedItems: JSON.stringify(deployedItems || []),
          consumedItems: JSON.stringify(consumedItems || []),
        };
        const { data, error } = await supabase.from('events').insert([row]).select().single();
        if (error) { res.status(500).json({ error: error.message }); return; }
        res.status(200).json({ ...data, deployedItems: deployedItems || [], consumedItems: consumedItems || [] });
        return;
      }

      if (req.method === 'PUT' && id) {
        const { type, name, fromDate, toDate, holdFromDate, holdToDate, location, deployedItems, consumedItems } = await parseBody(req);
        const updates = {
          type: type || 'Events and Actionables',
          name, fromDate, toDate, holdFromDate, holdToDate, location,
          deployedItems: JSON.stringify(deployedItems || []),
          consumedItems: JSON.stringify(consumedItems || []),
        };
        const { data, error } = await supabase.from('events').update(updates).eq('id', id).select().single();
        if (error) { res.status(500).json({ error: error.message }); return; }
        res.status(200).json({ ...data, deployedItems: deployedItems || [], consumedItems: consumedItems || [] });
        return;
      }

      if (req.method === 'DELETE' && id) {
        const { error } = await supabase.from('events').delete().eq('id', id);
        if (error) { res.status(500).json({ error: error.message }); return; }
        res.status(200).json({ deleted: id });
        return;
      }
    }

    // ── CATEGORIES ────────────────────────────────────────────────────────────
    if (resource === 'categories') {
      if (req.method === 'GET') {
        const { data, error } = await supabase.from('categories').select('name').order('name');
        if (error) { res.status(500).json({ error: error.message }); return; }
        res.status(200).json(data.map(r => r.name));
        return;
      }
      if (req.method === 'POST') {
        const { name } = await parseBody(req);
        if (!name) { res.status(400).json({ error: 'Name is required' }); return; }
        const { data, error } = await supabase.from('categories').insert([{ name }]).select().single();
        if (error) { res.status(500).json({ error: error.message }); return; }
        res.status(200).json(data);
        return;
      }
      if (req.method === 'DELETE' && id) {
        const categoryName = decodeURIComponent(id);
        const { error } = await supabase.from('categories').delete().eq('name', categoryName);
        if (error) { res.status(500).json({ error: error.message }); return; }
        res.status(200).json({ message: 'Category deleted' });
        return;
      }
    }

    // ── Health check ──────────────────────────────────────────────────────────
    if (!resource || resource === 'health') {
      res.status(200).json({ status: 'ok', timestamp: new Date().toISOString() });
      return;
    }

    res.status(404).json({ error: `Route not found: ${req.method} /api/${resource}` });
  } catch (err) {
    console.error('Handler error:', err);
    res.status(500).json({ error: err.message || 'Internal server error' });
  }
}
