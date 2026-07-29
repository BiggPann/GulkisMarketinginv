'use strict';

const { createClient } = require('@supabase/supabase-js');

// ─── Supabase Client (supports all common env var names) ────────────────────────
const SUPABASE_URL = 
  process.env.SUPABASE_URL || 
  process.env.NEXT_PUBLIC_SUPABASE_URL || 
  process.env.VITE_SUPABASE_URL;

const SUPABASE_KEY = 
  process.env.SUPABASE_SERVICE_KEY || 
  process.env.SUPABASE_SERVICE_ROLE_KEY || 
  process.env.SUPABASE_KEY || 
  process.env.SUPABASE_ANON_KEY || 
  process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;

let supabase;
let initError = null;

try {
  if (!SUPABASE_URL || !SUPABASE_KEY) {
    const missing = [];
    if (!SUPABASE_URL) missing.push('SUPABASE_URL');
    if (!SUPABASE_KEY) missing.push('SUPABASE_SERVICE_KEY (or SUPABASE_KEY)');
    initError = `Missing environment variables: ${missing.join(', ')}`;
    console.error(initError);
  } else {
    supabase = createClient(SUPABASE_URL, SUPABASE_KEY);
  }
} catch (err) {
  initError = err.message;
  console.error('Supabase init error:', err.message);
}

// ─── CORS ────────────────────────────────────────────────────────────────────
function setCors(res) {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'GET,POST,PUT,DELETE,OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization');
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

// ─── Seed default data on first boot ─────────────────────────────────────────
let seeded = false;
async function seedIfNeeded() {
  if (seeded || !supabase) return;
  seeded = true;
  try {
    const { data: users } = await supabase.from('users').select('id, email, username');
    const hasArpan = (users || []).some(u => u.email === 'arpanmitra4405@gmail.com' || u.username === 'arpanmitra4405@gmail.com');

    if (!users || users.length === 0) {
      await supabase.from('users').insert([
        { id: Date.now().toString(),       username: 'arpanmitra4405@gmail.com', email: 'arpanmitra4405@gmail.com', password: 'admin', role: 'admin' },
        { id: (Date.now() + 1).toString(), username: 'admin@gulkis.com',         email: 'admin@gulkis.com',         password: 'admin', role: 'admin' },
        { id: (Date.now() + 2).toString(), username: 'viewer@gulkis.com',        email: 'viewer@gulkis.com',        password: 'viewer', role: 'viewer' },
      ]);
    } else if (!hasArpan) {
      await supabase.from('users').insert([
        { id: Date.now().toString(), username: 'arpanmitra4405@gmail.com', email: 'arpanmitra4405@gmail.com', password: 'admin', role: 'admin' }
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
function parseBody(req) {
  return new Promise((resolve) => {
    let data = '';
    req.on('data', chunk => { data += chunk; });
    req.on('end', () => {
      try { resolve(data ? JSON.parse(data) : {}); }
      catch (_) { resolve({}); }
    });
    req.on('error', () => resolve({}));
  });
}

// ─── Main Handler ─────────────────────────────────────────────────────────────
module.exports = async function handler(req, res) {
  setCors(res);

  if (req.method === 'OPTIONS') {
    return res.status(200).end();
  }

  // Guard: supabase not initialised
  if (!supabase) {
    return res.status(500).json({
      error: `Supabase client not initialised. ${initError || 'Check environment variables in Vercel.'}`,
      debug: {
        has_url: !!SUPABASE_URL,
        has_key: !!SUPABASE_KEY,
        env_keys_present: Object.keys(process.env).filter(k => k.includes('SUPABASE') || k.includes('POSTGRES') || k.includes('DATABASE'))
      }
    });
  }

  await seedIfNeeded();

  // Parse path → strip /api prefix → split into parts
  const rawPath = (req.url || '/').split('?')[0];
  const cleanPath = rawPath.replace(/^\/api/, '') || '/';
  const parts = cleanPath.split('/').filter(Boolean);
  const resource = parts[0]; // items | events | categories | users | login
  const id = parts[1] ? decodeURIComponent(parts[1]) : null;

  try {
    // ── HEALTH ────────────────────────────────────────────────────────────────
    if (!resource || resource === 'health') {
      return res.status(200).json({
        status: 'ok',
        supabase_url: SUPABASE_URL ? SUPABASE_URL.slice(0, 25) + '...' : 'MISSING',
        timestamp: new Date().toISOString(),
      });
    }

    // ── AUTH ──────────────────────────────────────────────────────────────────
    if (resource === 'login') {
      if (req.method !== 'POST') return res.status(405).json({ error: 'Method not allowed' });
      const { email, username, password } = await parseBody(req);
      const userEmail = (email || username || '').trim().toLowerCase();
      if (!userEmail || !password) {
        return res.status(400).json({ error: 'Email and password are required' });
      }

      const defaultUsers = [
        { id: '1', username: 'arpanmitra4405@gmail.com', email: 'arpanmitra4405@gmail.com', password: 'admin', role: 'admin' },
        { id: '2', username: 'admin@gulkis.com',         email: 'admin@gulkis.com',         password: 'admin', role: 'admin' },
        { id: '3', username: 'viewer@gulkis.com',        email: 'viewer@gulkis.com',        password: 'viewer', role: 'viewer' },
      ];

      let allUsers = defaultUsers;

      if (supabase) {
        try {
          const fetchPromise = supabase.from('users').select('*');
          const timeoutPromise = new Promise(resolve => setTimeout(() => resolve({ data: null }), 2500));
          const resUsers = await Promise.race([fetchPromise, timeoutPromise]);
          if (resUsers && resUsers.data && Array.isArray(resUsers.data) && resUsers.data.length > 0) {
            allUsers = resUsers.data;
          }
        } catch (_) {}
      }

      const matchedUser = (allUsers || []).find(u => 
        ((u.email && u.email.toLowerCase() === userEmail) || (u.username && u.username.toLowerCase() === userEmail)) && 
        u.password === password
      );

      if (!matchedUser) {
        return res.status(401).json({ error: 'Invalid email or password' });
      }

      return res.status(200).json({
        success: true,
        user: {
          id: matchedUser.id,
          email: matchedUser.email || matchedUser.username,
          username: matchedUser.email || matchedUser.username,
          role: matchedUser.role
        }
      });
    }

    if (resource === 'forgot-password') {
      if (req.method !== 'POST') return res.status(405).json({ error: 'Method not allowed' });
      const { email } = await parseBody(req);
      const targetEmail = (email || '').trim().toLowerCase();
      if (!targetEmail) {
        return res.status(400).json({ error: 'Email address is required' });
      }

      const { data: allUsers, error } = await supabase
        .from('users')
        .select('id, username, email');

      if (error) return res.status(500).json({ error: error.message });

      const matchedUser = (allUsers || []).find(u => 
        u.email?.toLowerCase() === targetEmail || u.username?.toLowerCase() === targetEmail
      );

      if (!matchedUser) {
        return res.status(404).json({ error: 'No account found with this email address' });
      }

      const userEmail = matchedUser.email || matchedUser.username || targetEmail;
      const token = 'rst_' + Math.random().toString(36).substring(2, 10) + Date.now().toString(36);
      const resetLink = `/reset-password?token=${token}&email=${encodeURIComponent(userEmail)}`;

      return res.status(200).json({
        success: true,
        message: `Password reset email sent to ${userEmail}`,
        email: userEmail,
        token,
        resetLink
      });
    }

    if (resource === 'reset-password') {
      if (req.method !== 'POST') return res.status(405).json({ error: 'Method not allowed' });
      const { email, newPassword } = await parseBody(req);
      const targetEmail = (email || '').trim().toLowerCase();

      if (!newPassword || newPassword.length < 4) {
        return res.status(400).json({ error: 'Password must be at least 4 characters long' });
      }

      const { data: allUsers, error: fetchErr } = await supabase.from('users').select('id, username, email');
      if (fetchErr) return res.status(500).json({ error: fetchErr.message });

      const targetUser = (allUsers || []).find(u => 
        u.email?.toLowerCase() === targetEmail || u.username?.toLowerCase() === targetEmail
      );

      if (!targetUser) {
        return res.status(404).json({ error: 'User not found' });
      }

      const { error: updateErr } = await supabase
        .from('users')
        .update({ password: newPassword })
        .eq('id', targetUser.id);

      if (updateErr) return res.status(500).json({ error: updateErr.message });

      return res.status(200).json({ success: true, message: 'Password has been updated successfully' });
    }

    // ── USERS ─────────────────────────────────────────────────────────────────
    if (resource === 'users') {
      if (req.method === 'GET') {
        const { data, error } = await supabase.from('users').select('id, username, email, role');
        if (error) return res.status(500).json({ error: error.message });
        const formatted = (data || []).map(u => ({
          ...u,
          email: u.email || u.username,
          username: u.email || u.username
        }));
        return res.status(200).json(formatted);
      }
      if (req.method === 'POST') {
        const { email, username, password, role } = await parseBody(req);
        const userEmail = (email || username || '').trim();
        const { data, error } = await supabase
          .from('users')
          .insert([{ id: Date.now().toString(), username: userEmail, email: userEmail, password, role }])
          .select('id, username, email, role')
          .single();
        if (error) return res.status(500).json({ error: error.message });
        return res.status(200).json({ ...data, email: data.email || data.username, username: data.email || data.username });
      }
      if (req.method === 'DELETE' && id) {
        const { error } = await supabase.from('users').delete().eq('id', id);
        if (error) return res.status(500).json({ error: error.message });
        return res.status(200).json({ message: 'User deleted successfully' });
      }
      return res.status(405).json({ error: 'Method not allowed' });
    }

    // ── ITEMS ─────────────────────────────────────────────────────────────────
    if (resource === 'items') {
      if (req.method === 'GET') {
        const { data, error } = await supabase.from('items').select('*');
        if (error) return res.status(500).json({ error: error.message });
        return res.status(200).json(data);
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
        if (error) return res.status(500).json({ error: error.message });
        return res.status(200).json(data);
      }
      if (req.method === 'PUT' && id) {
        const { name, category, quantity, unit, status, expiryDate, image } = await parseBody(req);
        const { data, error } = await supabase
          .from('items')
          .update({ name, category, quantity, unit, status, expiryDate: expiryDate || '', image: image || '' })
          .eq('id', id)
          .select()
          .single();
        if (error) return res.status(500).json({ error: error.message });
        return res.status(200).json(data);
      }
      if (req.method === 'DELETE' && id) {
        const { error } = await supabase.from('items').delete().eq('id', id);
        if (error) return res.status(500).json({ error: error.message });
        return res.status(200).json({ deleted: id });
      }
      return res.status(405).json({ error: 'Method not allowed' });
    }

    // ── EVENTS ────────────────────────────────────────────────────────────────
    if (resource === 'events') {
      if (req.method === 'GET') {
        const today = new Date().toISOString().split('T')[0];
        const { data: rawEvents, error } = await supabase.from('events').select('*');
        if (error) return res.status(500).json({ error: error.message });

        for (const event of rawEvents) {
          const hDate = event.holdToDate;
          const tDate = event.toDate;
          const shouldDeduct =
            (event.type === 'Sales' && hDate && hDate < today) ||
            (event.type !== 'Sales' && tDate && tDate < today);

          if (shouldDeduct) {
            let deployed = parseJSONSafely(event.deployedItems);
            let consumed = parseJSONSafely(event.consumedItems);
            let changed  = false;
            let newDeployed = [];

            for (const di of deployed) {
              const { data: itemData } = await supabase.from('items').select('category').eq('id', di.itemId).single();
              if (
                itemData &&
                (itemData.category === 'Gifts and Giveaways' ||
                 itemData.category === 'Promotional Merchandise')
              ) {
                const { data: cur } = await supabase.from('items').select('quantity').eq('id', di.itemId).single();
                const newQty = Math.max(0, (cur ? cur.quantity || 0 : 0) - di.quantity);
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
              event.consumedItems  = JSON.stringify(consumed);
            }
          }
        }

        const events = rawEvents.map(r => ({
          ...r,
          deployedItems: parseJSONSafely(r.deployedItems),
          consumedItems: parseJSONSafely(r.consumedItems),
        }));
        return res.status(200).json(events);
      }

      if (req.method === 'POST') {
        const body = await parseBody(req);
        const { type, name, fromDate, toDate, holdFromDate, holdToDate, location, deployedItems, consumedItems } = body;
        const row = {
          id: body.id || ('e' + Date.now().toString()),
          type: type || 'Events and Actionables',
          name, fromDate, toDate, holdFromDate, holdToDate, location,
          deployedItems: JSON.stringify(deployedItems || []),
          consumedItems:  JSON.stringify(consumedItems  || []),
        };
        const { data, error } = await supabase.from('events').insert([row]).select().single();
        if (error) return res.status(500).json({ error: error.message });
        return res.status(200).json({ ...data, deployedItems: deployedItems || [], consumedItems: consumedItems || [] });
      }

      if (req.method === 'PUT' && id) {
        const { type, name, fromDate, toDate, holdFromDate, holdToDate, location, deployedItems, consumedItems } = await parseBody(req);
        const updates = {
          type: type || 'Events and Actionables',
          name, fromDate, toDate, holdFromDate, holdToDate, location,
          deployedItems: JSON.stringify(deployedItems || []),
          consumedItems:  JSON.stringify(consumedItems  || []),
        };
        const { data, error } = await supabase.from('events').update(updates).eq('id', id).select().single();
        if (error) return res.status(500).json({ error: error.message });
        return res.status(200).json({ ...data, deployedItems: deployedItems || [], consumedItems: consumedItems || [] });
      }

      if (req.method === 'DELETE' && id) {
        const { error } = await supabase.from('events').delete().eq('id', id);
        if (error) return res.status(500).json({ error: error.message });
        return res.status(200).json({ deleted: id });
      }
      return res.status(405).json({ error: 'Method not allowed' });
    }

    // ── CATEGORIES ────────────────────────────────────────────────────────────
    if (resource === 'categories') {
      if (req.method === 'GET') {
        const { data, error } = await supabase.from('categories').select('name').order('name');
        if (error) return res.status(500).json({ error: error.message });
        return res.status(200).json(data.map(r => r.name));
      }
      if (req.method === 'POST') {
        const { name } = await parseBody(req);
        if (!name) return res.status(400).json({ error: 'Name is required' });
        const { data, error } = await supabase.from('categories').insert([{ name }]).select().single();
        if (error) return res.status(500).json({ error: error.message });
        return res.status(200).json(data);
      }
      if (req.method === 'DELETE' && id) {
        const { error } = await supabase.from('categories').delete().eq('name', id);
        if (error) return res.status(500).json({ error: error.message });
        return res.status(200).json({ message: 'Category deleted' });
      }
      return res.status(405).json({ error: 'Method not allowed' });
    }

    return res.status(404).json({ error: `Route not found: ${req.method} /api/${resource || ''}` });

  } catch (err) {
    console.error('Unhandled error:', err);
    return res.status(500).json({ error: err.message || 'Internal server error' });
  }
};
