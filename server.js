/**
 * server.js — SpeedBun backend
 * Stack: Express + sql.js (SQLite) + Nodemailer + Multer
 * No Manus dependencies.
 */
const express = require('express');
const session = require('express-session');
const bcrypt = require('bcryptjs');
const multer = require('multer');
const nodemailer = require('nodemailer');
const path = require('path');
const fs = require('fs');
const { initDb, saveDb, getDb, getSetting, setSetting, getActiveCars, getSoldCars, getCarById, rowsToObjects } = require('./db');

const app = express();
const PORT = process.env.PORT || 3000;

// ── Middleware ──────────────────────────────────────────────
app.use(express.json({ limit: '50mb' }));
app.use(express.urlencoded({ extended: true, limit: '50mb' }));
app.use(session({
  secret: process.env.SESSION_SECRET || 'speedbun-secret-2024',
  resave: false,
  saveUninitialized: false,
  cookie: { maxAge: 7 * 24 * 60 * 60 * 1000 } // 7 days
}));

// Serve static files
app.use(express.static(path.join(__dirname)));
app.use('/uploads', express.static(path.join(__dirname, 'uploads')));
app.use('/cars', express.static(path.join(__dirname, 'cars')));

// ── File upload config ──────────────────────────────────────
const storage = multer.diskStorage({
  destination: (req, file, cb) => {
    const dir = path.join(__dirname, 'uploads');
    if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
    cb(null, dir);
  },
  filename: (req, file, cb) => {
    const ext = path.extname(file.originalname);
    cb(null, `img_${Date.now()}${ext}`);
  }
});
const upload = multer({ storage, limits: { fileSize: 20 * 1024 * 1024 } });

// ── Auth middleware ─────────────────────────────────────────
function requireAdmin(req, res, next) {
  if (req.session && req.session.isAdmin) return next();
  return res.status(401).json({ error: 'Unauthorised' });
}

// ── AUTH ROUTES ─────────────────────────────────────────────
app.post('/api/login', async (req, res) => {
  const { username, password } = req.body;
  const storedUser = getSetting('admin_user');
  const storedHash = getSetting('admin_pass');
  if (!storedUser || !storedHash) return res.status(401).json({ error: 'No admin configured' });
  if (username !== storedUser) return res.status(401).json({ error: 'Invalid credentials' });
  const match = await bcrypt.compare(password, storedHash);
  if (!match) return res.status(401).json({ error: 'Invalid credentials' });
  req.session.isAdmin = true;
  req.session.username = username;
  res.json({ ok: true, username });
});

app.post('/api/logout', (req, res) => {
  req.session.destroy();
  res.json({ ok: true });
});

app.get('/api/auth-status', (req, res) => {
  res.json({ isAdmin: !!(req.session && req.session.isAdmin), username: req.session?.username || null });
});

// ── SETTINGS ROUTES ─────────────────────────────────────────
app.get('/api/settings', (req, res) => {
  const keys = ['fb', 'at', 'wa', 'ig', 'tt', 'recipient_email'];
  const result = {};
  keys.forEach(k => { result[k] = getSetting(k) || ''; });
  res.json(result);
});

app.post('/api/settings', requireAdmin, async (req, res) => {
  const allowed = ['fb', 'at', 'wa', 'ig', 'tt', 'recipient_email'];
  for (const key of allowed) {
    if (req.body[key] !== undefined) setSetting(key, req.body[key]);
  }
  // Change admin credentials if provided
  if (req.body.new_username) setSetting('admin_user', req.body.new_username);
  if (req.body.new_password) {
    const hash = await bcrypt.hash(req.body.new_password, 10);
    setSetting('admin_pass', hash);
  }
  res.json({ ok: true });
});

// ── CARS ROUTES ─────────────────────────────────────────────
app.get('/api/cars', (req, res) => {
  res.json(getActiveCars());
});

app.get('/api/cars/sold', (req, res) => {
  res.json(getSoldCars());
});

app.get('/api/cars/:id', (req, res) => {
  const car = getCarById(parseInt(req.params.id));
  if (!car) return res.status(404).json({ error: 'Not found' });
  res.json(car);
});

app.post('/api/cars', requireAdmin, (req, res) => {
  const db = getDb();
  const b = req.body;
  const galleryJson = JSON.stringify(Array.isArray(b.gallery_imgs) ? b.gallery_imgs : []);
  db.run(`INSERT INTO cars (make,model,name,year,miles,price,fuel,trans,color,hp,seats,car_range,desc,at_url,fb_url,wa_url,ig_url,tt_url,hero_img,gallery_imgs,accent_color,is_sold,sort_order)
    VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,0,?)`,
    [b.make||'',b.model||'',b.name||'New Car',b.year||'',b.miles||'',b.price||'POA',
     b.fuel||'Petrol',b.trans||'Manual',b.color||'',b.hp||'',b.seats||'5',b.car_range||'',
     b.desc||'',b.at_url||'',b.fb_url||'',b.wa_url||'',b.ig_url||'',b.tt_url||'',
     b.hero_img||'',galleryJson,b.accent_color||'#1a4d6b',b.sort_order||0]);
  saveDb();
  // Return new car
  const result = db.exec(`SELECT last_insert_rowid() as id`);
  const newId = result[0].values[0][0];
  res.json(getCarById(newId));
});

app.put('/api/cars/:id', requireAdmin, (req, res) => {
  const db = getDb();
  const id = parseInt(req.params.id);
  const b = req.body;
  const galleryJson = JSON.stringify(Array.isArray(b.gallery_imgs) ? b.gallery_imgs : []);
  db.run(`UPDATE cars SET make=?,model=?,name=?,year=?,miles=?,price=?,fuel=?,trans=?,color=?,hp=?,seats=?,car_range=?,desc=?,at_url=?,fb_url=?,wa_url=?,ig_url=?,tt_url=?,hero_img=?,gallery_imgs=?,accent_color=?,sort_order=? WHERE id=?`,
    [b.make||'',b.model||'',b.name||'',b.year||'',b.miles||'',b.price||'',
     b.fuel||'',b.trans||'',b.color||'',b.hp||'',b.seats||'',b.car_range||'',
     b.desc||'',b.at_url||'',b.fb_url||'',b.wa_url||'',b.ig_url||'',b.tt_url||'',
     b.hero_img||'',galleryJson,b.accent_color||'#1a4d6b',b.sort_order||0,id]);
  saveDb();
  res.json(getCarById(id));
});

app.delete('/api/cars/:id', requireAdmin, (req, res) => {
  const db = getDb();
  db.run(`DELETE FROM cars WHERE id = ?`, [parseInt(req.params.id)]);
  saveDb();
  res.json({ ok: true });
});

// Mark car as sold
app.post('/api/cars/:id/sold', requireAdmin, (req, res) => {
  const db = getDb();
  const id = parseInt(req.params.id);
  const { sold_img } = req.body;
  db.run(`UPDATE cars SET is_sold = 1, sold_img = ? WHERE id = ?`, [sold_img || '', id]);
  saveDb();
  res.json({ ok: true });
});

// Unmark car as sold (move back to active)
app.post('/api/cars/:id/unsold', requireAdmin, (req, res) => {
  const db = getDb();
  const id = parseInt(req.params.id);
  db.run(`UPDATE cars SET is_sold = 0, sold_img = '' WHERE id = ?`, [id]);
  saveDb();
  res.json({ ok: true });
});

// ── IMAGE UPLOAD ─────────────────────────────────────────────
app.post('/api/upload', requireAdmin, upload.single('image'), (req, res) => {
  if (!req.file) return res.status(400).json({ error: 'No file' });
  res.json({ url: '/uploads/' + req.file.filename });
});

app.post('/api/upload/multiple', requireAdmin, upload.array('images', 20), (req, res) => {
  if (!req.files || !req.files.length) return res.status(400).json({ error: 'No files' });
  res.json({ urls: req.files.map(f => '/uploads/' + f.filename) });
});

// ── ENQUIRY EMAIL ────────────────────────────────────────────
app.post('/api/enquiry', async (req, res) => {
  const { name, email, phone, car_id, car_name, message } = req.body;
  if (!name || !email) return res.status(400).json({ error: 'Name and email required' });

  const recipientEmail = getSetting('recipient_email') || 'admin@speedbun.com';

  try {
    // Use a simple SMTP transporter — works with any SMTP relay
    // For production, set SMTP_HOST, SMTP_PORT, SMTP_USER, SMTP_PASS env vars
    // Falls back to Ethereal (test) if no env vars set
    let transporter;
    if (process.env.SMTP_HOST) {
      transporter = nodemailer.createTransport({
        host: process.env.SMTP_HOST,
        port: parseInt(process.env.SMTP_PORT) || 587,
        secure: process.env.SMTP_SECURE === 'true',
        auth: { user: process.env.SMTP_USER, pass: process.env.SMTP_PASS }
      });
    } else {
      // Ethereal test account for dev/demo
      const testAccount = await nodemailer.createTestAccount();
      transporter = nodemailer.createTransport({
        host: 'smtp.ethereal.email',
        port: 587,
        secure: false,
        auth: { user: testAccount.user, pass: testAccount.pass }
      });
    }

    const carInfo = car_name ? `\n\nCar of Interest: ${car_name} (ID: ${car_id || 'N/A'})` : '';
    const mailOptions = {
      from: `"SpeedBun Enquiry" <noreply@speedbun.com>`,
      to: recipientEmail,
      replyTo: email,
      subject: `New Enquiry from ${name}${car_name ? ' — ' + car_name : ''}`,
      text: `New enquiry from the SpeedBun website:\n\nName: ${name}\nEmail: ${email}\nPhone: ${phone || 'Not provided'}${carInfo}\n\nMessage:\n${message || 'No message provided'}\n\n---\nSent from speedbun.com`,
      html: `
        <div style="font-family:Arial,sans-serif;max-width:600px;margin:0 auto;background:#f5f8fb;padding:24px;border-radius:10px">
          <h2 style="color:#1a4d6b;margin-bottom:16px">New Enquiry — SpeedBun</h2>
          <table style="width:100%;border-collapse:collapse">
            <tr><td style="padding:8px 0;color:#6a8a9e;font-weight:600;width:120px">Name</td><td style="padding:8px 0;color:#0d2233">${name}</td></tr>
            <tr><td style="padding:8px 0;color:#6a8a9e;font-weight:600">Email</td><td style="padding:8px 0"><a href="mailto:${email}" style="color:#3d7a9e">${email}</a></td></tr>
            <tr><td style="padding:8px 0;color:#6a8a9e;font-weight:600">Phone</td><td style="padding:8px 0;color:#0d2233">${phone || 'Not provided'}</td></tr>
            ${car_name ? `<tr><td style="padding:8px 0;color:#6a8a9e;font-weight:600">Car</td><td style="padding:8px 0;color:#1a4d6b;font-weight:700">${car_name}</td></tr>` : ''}
          </table>
          <div style="margin-top:16px;padding:16px;background:#fff;border-radius:8px;border-left:4px solid #5B9BBF">
            <p style="color:#6a8a9e;font-size:12px;margin-bottom:6px;font-weight:600;text-transform:uppercase;letter-spacing:0.1em">Message</p>
            <p style="color:#0d2233;line-height:1.6">${(message || 'No message provided').replace(/\n/g, '<br>')}</p>
          </div>
          <p style="margin-top:20px;font-size:11px;color:#999">Sent from speedbun.com</p>
        </div>
      `
    };

    const info = await transporter.sendMail(mailOptions);
    console.log('Enquiry email sent:', info.messageId);
    if (info.messageId && !process.env.SMTP_HOST) {
      console.log('Preview URL:', nodemailer.getTestMessageUrl(info));
    }
    res.json({ ok: true });
  } catch (err) {
    console.error('Email error:', err);
    // Still return ok so the user doesn't see an error — log it server-side
    res.json({ ok: true, warning: 'Email delivery issue — check server logs' });
  }
});

// ── SITE TEXT (editable content) ─────────────────────────────
app.get('/api/text', (req, res) => {
  const db = getDb();
  const res2 = db.exec(`SELECT key, value FROM settings WHERE key LIKE 'text_%'`);
  const result = {};
  if (res2.length) {
    res2[0].values.forEach(([k, v]) => { result[k.replace('text_', '')] = v; });
  }
  res.json(result);
});

app.post('/api/text', requireAdmin, (req, res) => {
  const db = getDb();
  for (const [key, value] of Object.entries(req.body)) {
    db.run(`INSERT OR REPLACE INTO settings (key, value) VALUES (?, ?)`, ['text_' + key, value]);
  }
  saveDb();
  res.json({ ok: true });
});

// ── SPA fallback ─────────────────────────────────────────────
app.get('*', (req, res) => {
  res.sendFile(path.join(__dirname, 'index.html'));
});

// ── Start ────────────────────────────────────────────────────
initDb().then(() => {
  app.listen(PORT, () => {
    console.log(`SpeedBun running on http://localhost:${PORT}`);
  });
}).catch(err => {
  console.error('DB init failed:', err);
  process.exit(1);
});
