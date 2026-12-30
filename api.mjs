import { getStore } from '@netlify/blobs';
import crypto from 'node:crypto';

export const config = {
  path: '/api'
};

const DEFAULT_SETTINGS = {
  title: 'College Union Cricket League',
  college: 'Your College Name',
  fee: '1200',
  matchDate: 'To be announced',
  lastDate: '',
  venue: 'College Ground',
  upiId: 'YOUR_UPI_ID',
  contact: '+91 95622 76422',
  maxTeams: '16',
  open: 'yes',
  rules:
    'Register your team first. Pay the entry fee of Rs.1200 after registration. Send the payment screenshot to WhatsApp +91 95622 76422. Registration remains Pending until payment is verified.',
  season: '2026–27',
  eyebrow: 'College cricket • Season 2026–27',
  heroDesc:
    'Bring your squad, play with passion and compete for glory. Every run counts. Every wicket matters. Your league journey starts here.',
  aboutText: 'Official registration portal for the College Union Cricket League.',
  devName: 'Mohamed Basith',
  devClass: '6th Sem BCA',
  devRole: 'Website Developer',
  devContact: '',
  logo: '',
  qr: '',
  gallery: []
};

const ALLOWED_SETTING_KEYS = [
  'title',
  'college',
  'season',
  'eyebrow',
  'heroDesc',
  'aboutText',
  'fee',
  'matchDate',
  'lastDate',
  'venue',
  'upiId',
  'contact',
  'maxTeams',
  'open',
  'rules',
  'devName',
  'devClass',
  'devRole',
  'devContact'
];

function configStore() {
  return getStore({ name: 'cricket-config', consistency: 'strong' });
}

function teamsStore() {
  return getStore({ name: 'cricket-teams', consistency: 'strong' });
}

function imagesStore() {
  return getStore({ name: 'cricket-images', consistency: 'strong' });
}

function withDefaults(s) {
  const out = { ...DEFAULT_SETTINGS, ...(s || {}) };
  if (!Array.isArray(out.gallery)) out.gallery = [];
  return out;
}

function text(v, max) {
  return String(v || '').trim().slice(0, max);
}

function safeCsvCell(v) {
  let s = String(v ?? '');
  if (/^[=+\-@\t\r]/.test(s)) s = "'" + s;
  return `"${s.replace(/"/g, '""')}"`;
}

function todayIST() {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Kolkata',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit'
  }).format(new Date());
}

function hashPassword(pw) {
  return crypto.createHash('sha256').update(String(pw)).digest('hex');
}

function safeEqualHex(a, b) {
  const bufA = Buffer.from(String(a), 'utf8');
  const bufB = Buffer.from(String(b), 'utf8');
  if (bufA.length !== bufB.length) return false;
  return crypto.timingSafeEqual(bufA, bufB);
}

async function getSettings() {
  const raw = await configStore().get('settings', { type: 'json' });
  return withDefaults(raw);
}

async function saveSettingsObj(s) {
  await configStore().setJSON('settings', s);
  return s;
}

async function getAllEntries() {
  const store = teamsStore();
  const { blobs } = await store.list();
  const entries = await Promise.all(
    blobs.map((b) => store.get(b.key, { type: 'json' }))
  );
  return entries
    .filter(Boolean)
    .sort((a, b) => String(a.date || '').localeCompare(String(b.date || '')));
}

async function checkPassword(pw) {
  const store = configStore();
  const now = Date.now();
  const failsObj = (await store.get('login_fails', { type: 'json' })) || { count: 0, until: 0 };

  if (failsObj.until && now < failsObj.until) {
    throw new Error('Too many wrong passwords. Wait 10 minutes.');
  }

  const storedHash = await store.get('admin_password_hash', { type: 'text' });
  const envPassword = process.env.ADMIN_PASSWORD;

  let expectedHash = storedHash;
  if (!expectedHash) {
    if (!envPassword) {
      throw new Error('ADMIN_PASSWORD environment variable is not set in Netlify.');
    }
    expectedHash = hashPassword(envPassword);
  }

  const givenHash = pw ? hashPassword(pw) : '';
  if (!pw || !safeEqualHex(givenHash, expectedHash)) {
    const nextCount = (failsObj.until && now >= failsObj.until ? 0 : failsObj.count) + 1;
    await store.setJSON('login_fails', {
      count: nextCount,
      until: nextCount >= 10 ? now + 10 * 60 * 1000 : 0
    });
    throw new Error('Wrong password.');
  }

  if (failsObj.count > 0 || failsObj.until > 0) {
    await store.delete('login_fails');
  }
}

/* ---------- API actions (matching Code_fixed.gs) ---------- */

const actions = {
  async getSite() {
    const s = await getSettings();
    const entries = await getAllEntries();
    s.teamCount = entries.filter((r) => r.status !== 'Rejected').length;
    return s;
  },

  async getImage(id) {
    if (!id) return '';
    const s = await getSettings();
    const allowed = [s.logo, s.qr, ...(s.gallery || [])];
    if (!allowed.includes(id)) return '';
    const dataUrl = await imagesStore().get(id, { type: 'text' });
    return dataUrl || '';
  },

  async register(f) {
    f = f || {};
    const s = await getSettings();
    if (s.open !== 'yes') throw new Error('Registration is closed.');
    if (s.lastDate && todayIST() > s.lastDate) throw new Error('The last date is over.');
    if (f.rulesAccepted !== true) {
      throw new Error('Please read and accept the league rules before registering.');
    }

    const team = text(f.team, 60);
    const dept = text(f.department, 60);
    const manager = text(f.manager, 60);
    const phone = text(f.phone, 10);
    const email = text(f.email, 80);
    const cls = text(f.cls, 40);
    const sem = text(f.sem, 2);

    if (!team || !dept || !manager || !cls || !sem) {
      throw new Error('Fill in all required fields.');
    }
    if (!/^[1-8]$/.test(sem)) {
      throw new Error('Select a valid semester (1–8).');
    }
    if (!/^[6-9]\d{9}$/.test(phone)) {
      throw new Error('Enter a valid 10-digit mobile number.');
    }
    if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      throw new Error('Enter a valid email address.');
    }

    const players = [];
    (Array.isArray(f.players) ? f.players : []).slice(0, 16).forEach((p, idx) => {
      if (!p) return;
      const n = text(p.name, 60);
      const d = text(p.dept, 40);
      const m = text(p.sem, 2);
      if (!n && !d && !m) return;
      if (!n) throw new Error(`Player ${idx + 1} has a department or semester but no name.`);
      if (m && !/^[1-8]$/.test(m)) {
        throw new Error(`Select a valid semester (1–8) for player ${idx + 1}.`);
      }
      players.push(`${players.length + 1}. ${n}${d ? ' - ' + d : ''}${m ? ' - Sem ' + m : ''}`);
    });

    const entries = await getAllEntries();
    const active = entries.filter((r) => r.status !== 'Rejected');
    if (active.length >= Number(s.maxTeams)) {
      throw new Error('All team slots are full.');
    }
    if (active.some((r) => String(r.team).trim().toLowerCase() === team.toLowerCase())) {
      throw new Error('This team name is already registered.');
    }

    const id = 'CL-' + crypto.randomBytes(3).toString('hex').toUpperCase();
    const entry = {
      id,
      date: new Date().toISOString(),
      team,
      department: dept,
      manager,
      phone,
      email,
      captain: '',
      players: players.join('\n'),
      utr: '',
      shot: '',
      status: 'Pending',
      cls,
      sem
    };

    await teamsStore().setJSON(id, entry);
    return id;
  },

  async adminData(pw) {
    await checkPassword(pw);
    return {
      settings: await getSettings(),
      entries: await getAllEntries()
    };
  },

  async exportCsv(pw) {
    await checkPassword(pw);
    const entries = await getAllEntries();
    const headers = [
      'Entry ID',
      'Date',
      'Team',
      'Department',
      'Manager',
      'Phone',
      'Email',
      'Captain',
      'Players',
      'Payment ref (UTR)',
      'Screenshot ID',
      'Status',
      'Manager class',
      'Manager semester'
    ];
    const lines = [headers.map(safeCsvCell).join(',')];
    for (const r of entries) {
      lines.push(
        [
          r.id,
          r.date,
          r.team,
          r.department,
          r.manager,
          r.phone,
          r.email,
          r.captain || '',
          r.players || '',
          r.utr || '',
          r.shot || '',
          r.status,
          r.cls || '',
          r.sem || ''
        ]
          .map(safeCsvCell)
          .join(',')
      );
    }
    return lines.join('\r\n');
  },

  async saveSettings(pw, changes) {
    await checkPassword(pw);
    changes = changes || {};
    const s = await getSettings();

    for (const k of ALLOWED_SETTING_KEYS) {
      if (!(k in changes)) continue;
      let val = String(changes[k] ?? '').trim().slice(0, 2000);
      if (k === 'open' && val !== 'yes' && val !== 'no') {
        throw new Error('Registration open must be "yes" or "no".');
      }
      if (k === 'maxTeams') {
        const mt = Number(val);
        if (!val || Number.isNaN(mt) || mt < 1 || Math.floor(mt) !== mt) {
          throw new Error('Maximum teams must be a whole number (1 or more).');
        }
        val = String(mt);
      }
      if (k === 'fee') {
        const feeNum = Number(val);
        if (val === '' || Number.isNaN(feeNum) || feeNum < 0) {
          throw new Error('Entry fee must be 0 or a positive number.');
        }
        val = String(feeNum);
      }
      if (k === 'lastDate' && val && !/^\d{4}-\d{2}-\d{2}$/.test(val)) {
        throw new Error('Last date must be in YYYY-MM-DD format.');
      }
      s[k] = val;
    }

    return saveSettingsObj(s);
  },

  async uploadImage(pw, kind, data) {
    await checkPassword(pw);
    if (!['logo', 'qr', 'gallery'].includes(kind)) {
      throw new Error('Unknown picture type.');
    }
    const s = await getSettings();
    if (kind === 'gallery' && s.gallery.length >= 12) {
      throw new Error('Maximum 12 photos. Delete one first.');
    }

    const match = /^data:(image\/(png|jpeg));base64,(.+)$/.exec(String(data || ''));
    if (!match || match[3].length > 3000000) {
      throw new Error('Attach a PNG or JPG picture (under 2 MB).');
    }

    const id = `${kind}-${crypto.randomUUID()}`;
    await imagesStore().set(id, data);

    if (kind === 'gallery') {
      s.gallery.push(id);
    } else {
      const oldId = s[kind];
      s[kind] = id;
      if (oldId) await imagesStore().delete(oldId);
    }

    return saveSettingsObj(s);
  },

  async deletePhoto(pw, id) {
    await checkPassword(pw);
    const s = await getSettings();
    s.gallery = s.gallery.filter((x) => x !== id);
    await imagesStore().delete(id);
    return saveSettingsObj(s);
  },

  async setStatus(pw, entryId, status) {
    await checkPassword(pw);
    if (!['Pending', 'Approved', 'Rejected'].includes(status)) {
      throw new Error('Unknown status.');
    }
    const store = teamsStore();
    const entry = await store.get(entryId, { type: 'json' });
    if (!entry) throw new Error('Entry not found.');
    entry.status = status;
    await store.setJSON(entryId, entry);
    return true;
  },

  async getScreenshot(pw, id) {
    await checkPassword(pw);
    if (!id) throw new Error('Not found.');
    const entries = await getAllEntries();
    if (!entries.some((r) => r.shot === id)) throw new Error('Not found.');
    const dataUrl = await imagesStore().get(id, { type: 'text' });
    if (!dataUrl) throw new Error('Not found.');
    return dataUrl;
  },

  async changePassword(pw, next) {
    await checkPassword(pw);
    if (String(next || '').length < 8) {
      throw new Error('Use at least 8 characters.');
    }
    await configStore().set('admin_password_hash', hashPassword(next));
    return true;
  }
};

function jsonResponse(body, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'content-type': 'application/json; charset=utf-8' }
  });
}

export default async (req) => {
  if (req.method !== 'POST') {
    return jsonResponse({ ok: false, error: 'Method not allowed.' }, 405);
  }

  let payload;
  try {
    payload = await req.json();
  } catch {
    return jsonResponse({ ok: false, error: 'Invalid JSON request.' }, 400);
  }

  const { action, args } = payload || {};
  const fn = Object.prototype.hasOwnProperty.call(actions, action) ? actions[action] : null;
  if (!fn) {
    return jsonResponse({ ok: false, error: 'Unknown action.' }, 404);
  }

  try {
    const data = await fn(...(Array.isArray(args) ? args : []));
    return jsonResponse({ ok: true, data });
  } catch (err) {
    return jsonResponse({ ok: false, error: err?.message || 'Server error.' }, 400);
  }
};
