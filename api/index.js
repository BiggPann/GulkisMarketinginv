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
    const { data: users } = await supabase.from('users').select('id, email, username').limit(2);
    if (!users || users.length === 0) {
      await supabase.from('users').insert([
        { id: Date.now().toString(),       email: 'admin@gulkis.com',  password: 'admin',  role: 'admin'  },
        { id: (Date.now() + 1).toString(), email: 'viewer@gulkis.com', password: 'viewer', role: 'viewer' },
      ]);
    } else {
      for (const u of users) {
        if (!u.email && u.username) {
          const email = u.username.includes('@') ? u.username : `${u.username}@gulkis.com`;
          await supabase.from('users').update({ email }).eq('id', u.id);
        }
      }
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
  const resource = parts[0]; // items | events | categories | users | login | forgot-password | reset-password
  const id = parts[1] ? decodeURIComponent(parts[1]) : null;

  // Enable Vercel Edge CDN caching for GET requests to offload Fast Origin Transfer to Fast Data Transfer
  if (req.method === 'GET') {
    res.setHeader('Cache-Control', 's-maxage=15, stale-while-revalidate=60');
  }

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
      const { email, password } = await parseBody(req);
      if (!email || !password) return res.status(400).json({ error: 'Email and password are required' });
      const cleanEmail = email.trim().toLowerCase();
      const { data, error } = await supabase
        .from('users')
        .select('id, email, role')
        .ilike('email', cleanEmail)
        .eq('password', password)
        .single();
      if (error || !data) return res.status(401).json({ error: 'Invalid email or password' });
      return res.status(200).json({ success: true, user: data });
    }

    if (resource === 'forgot-password') {
      if (req.method !== 'POST') return res.status(405).json({ error: 'Method not allowed' });
      const { email } = await parseBody(req);
      if (!email) return res.status(400).json({ error: 'Email is required' });
      const cleanEmail = email.trim().toLowerCase();

      const { data: user, error } = await supabase
        .from('users')
        .select('id, email')
        .ilike('email', cleanEmail)
        .single();

      if (error || !user) {
        return res.status(200).json({ success: true, message: 'If an account with that email exists, a password reset link has been sent.' });
      }

      const crypto = require('crypto');
      const token = crypto.randomBytes(32).toString('hex');
      const expiry = new Date(Date.now() + 3600000).toISOString();

      await supabase
        .from('users')
        .update({ reset_token: token, reset_token_expiry: expiry })
        .eq('id', user.id);

      const host = req.headers.host || 'localhost:3000';
      const protocol = req.headers['x-forwarded-proto'] || 'http';
      const resetUrl = `${protocol}://${host}/reset-password?token=${token}`;

      console.log(`[PASSWORD RESET LINK for ${user.email}]: ${resetUrl}`);

      return res.status(200).json({
        success: true,
        message: 'If an account with that email exists, a password reset link has been sent.',
        resetUrl
      });
    }

    if (resource === 'reset-password') {
      if (req.method !== 'POST') return res.status(405).json({ error: 'Method not allowed' });
      const { token, newPassword } = await parseBody(req);
      if (!token || !newPassword) return res.status(400).json({ error: 'Token and new password are required' });

      const { data: user, error } = await supabase
        .from('users')
        .select('id, email, reset_token_expiry')
        .eq('reset_token', token)
        .single();

      if (error || !user) return res.status(400).json({ error: 'Invalid or expired password reset token' });

      if (new Date(user.reset_token_expiry) < new Date()) {
        return res.status(400).json({ error: 'Password reset token has expired. Please request a new one.' });
      }

      await supabase
        .from('users')
        .update({ password: newPassword, reset_token: null, reset_token_expiry: null })
        .eq('id', user.id);

      return res.status(200).json({ success: true, message: 'Password reset successfully! You can now log in with your new password.' });
    }

    // ── USERS ─────────────────────────────────────────────────────────────────
    if (resource === 'users') {
      if (req.method === 'GET') {
        const { data, error } = await supabase.from('users').select('id, email, role');
        if (error) return res.status(500).json({ error: error.message });
        return res.status(200).json(data);
      }
      if (req.method === 'POST') {
        const { email, password, role } = await parseBody(req);
        if (!email || !password) return res.status(400).json({ error: 'Email and password are required' });
        const cleanEmail = email.trim().toLowerCase();
        const { data, error } = await supabase
          .from('users')
          .insert([{ id: Date.now().toString(), email: cleanEmail, password, role: role || 'viewer' }])
          .select('id, email, role')
          .single();
        if (error) return res.status(500).json({ error: error.message });
        return res.status(200).json(data);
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

        // ── Prefetch all items once to avoid N+1 queries ──────────────────────
        const { data: allItems } = await supabase.from('items').select('id, category, quantity');
        const itemMap = Object.fromEntries((allItems || []).map(i => [i.id, i]));

        for (const event of rawEvents) {
          const hDate = event.holdToDate;
          const tDate = event.toDate;
          const isSales = event.type === 'Sales Promotion' || event.type === 'Sales';
          const shouldDeduct =
            (isSales && hDate && hDate < today) ||
            (!isSales && tDate && tDate < today);

          if (shouldDeduct) {
            let deployed = parseJSONSafely(event.deployedItems);
            let consumed = parseJSONSafely(event.consumedItems);
            let changed  = false;
            let newDeployed = [];

            for (const di of deployed) {
              const itemData = itemMap[di.itemId];
              if (
                itemData &&
                (itemData.category === 'Gifts and Giveaways' ||
                 itemData.category === 'Promotional Merchandise')
              ) {
                const newQty = Math.max(0, (itemData.quantity || 0) - di.quantity);
                await supabase.from('items').update({ quantity: newQty }).eq('id', di.itemId);
                // Update our local map so subsequent iterations see the updated qty
                itemMap[di.itemId] = { ...itemData, quantity: newQty };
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
