/**
 * db.js — SQLite persistence using sql.js (pure JS, no native build needed)
 * Saves to disk as speedbun.db on every write.
 */
const initSqlJs = require('sql.js');
const fs = require('fs');
const path = require('path');

const DB_PATH = path.join(__dirname, 'speedbun.db');

let db = null;

async function initDb() {
  const SQL = await initSqlJs();

  if (fs.existsSync(DB_PATH)) {
    const fileBuffer = fs.readFileSync(DB_PATH);
    db = new SQL.Database(fileBuffer);
  } else {
    db = new SQL.Database();
  }

  // Create tables
  db.run(`
    CREATE TABLE IF NOT EXISTS settings (
      key TEXT PRIMARY KEY,
      value TEXT
    )
  `);

  db.run(`
    CREATE TABLE IF NOT EXISTS cars (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      make TEXT,
      model TEXT,
      name TEXT,
      year TEXT,
      miles TEXT,
      price TEXT,
      fuel TEXT,
      trans TEXT,
      color TEXT,
      hp TEXT,
      seats TEXT,
      car_range TEXT,
      desc TEXT,
      at_url TEXT,
      fb_url TEXT,
      wa_url TEXT,
      ig_url TEXT,
      tt_url TEXT,
      hero_img TEXT,
      gallery_imgs TEXT,
      accent_color TEXT,
      is_sold INTEGER DEFAULT 0,
      sold_img TEXT,
      sort_order INTEGER DEFAULT 0,
      created_at INTEGER DEFAULT (strftime('%s','now'))
    )
  `);

  // Seed default settings
  const defaults = {
    fb: 'https://www.facebook.com',
    at: 'https://www.autotrader.co.uk',
    wa: 'https://wa.me/447700900123',
    ig: 'https://www.instagram.com',
    tt: 'https://www.tiktok.com',
    admin_user: 'imranadmin',
    admin_pass: '$2a$10$AMlOhxv6fINaqOH9RgXWdu1HQdiRk12vIQmMAw.6IsQ74l.t8M4Oi', // molink123!
    emailjs_public_key: '',
    emailjs_service_id: '',
    emailjs_template_id: '',
    recipient_email: 'admin@speedbun.com'
  };

  for (const [key, value] of Object.entries(defaults)) {
    const existing = db.exec(`SELECT value FROM settings WHERE key = '${key}'`);
    if (!existing.length || !existing[0].values.length) {
      db.run(`INSERT INTO settings (key, value) VALUES (?, ?)`, [key, value]);
    }
  }

  // Seed sample cars if none exist
  const carCount = db.exec('SELECT COUNT(*) as cnt FROM cars');
  if (carCount[0].values[0][0] === 0) {
    seedCars();
  }

  saveDb();
  console.log('Database ready at', DB_PATH);
}

function saveDb() {
  if (!db) return;
  const data = db.export();
  fs.writeFileSync(DB_PATH, Buffer.from(data));
}

function getDb() {
  return db;
}

function seedCars() {
  const sampleCars = [
    {
      make: 'MG', model: 'MG5 SALOON', name: 'MG MG5 Saloon',
      year: '2022', miles: '18,400 mi', price: '£14,995',
      fuel: 'Electric', trans: 'Automatic', color: 'Battersea Blue',
      hp: '156', seats: '5', car_range: '250',
      desc: 'A stunning electric saloon finished in Battersea Blue. The MG5 delivers a smooth, silent drive with up to 250 miles of real-world range. Loaded with tech including a 10.1" touchscreen, Apple CarPlay, Android Auto, and a full suite of safety aids.',
      at_url: 'https://www.autotrader.co.uk', fb_url: 'https://www.facebook.com',
      wa_url: 'https://wa.me/', ig_url: 'https://www.instagram.com', tt_url: 'https://www.tiktok.com',
      hero_img: '/cars/car1-lamborghini.png',
      gallery_imgs: JSON.stringify(['/cars/car2-bmw-m3.png', '/cars/car3-audi-r8.png']),
      accent_color: '#4a90b8', is_sold: 0, sort_order: 1
    },
    {
      make: 'BMW', model: 'M3', name: 'BMW M3 Competition',
      year: '2021', miles: '22,100 mi', price: '£52,995',
      fuel: 'Petrol', trans: 'Automatic', color: 'Frozen Black',
      hp: '510', seats: '5', car_range: '380',
      desc: 'The iconic BMW M3 Competition in Frozen Black. Thunderous 510hp inline-six, xDrive all-wheel drive, and every M Performance option. Full BMW service history, one private owner.',
      at_url: 'https://www.autotrader.co.uk', fb_url: 'https://www.facebook.com',
      wa_url: 'https://wa.me/', ig_url: 'https://www.instagram.com', tt_url: 'https://www.tiktok.com',
      hero_img: '/cars/car2-bmw-m3.png',
      gallery_imgs: JSON.stringify(['/cars/car1-lamborghini.png', '/cars/car3-audi-r8.png']),
      accent_color: '#1a1a2e', is_sold: 0, sort_order: 2
    },
    {
      make: 'AUDI', model: 'R8', name: 'Audi R8 V10 Plus',
      year: '2020', miles: '14,800 mi', price: '£89,995',
      fuel: 'Petrol', trans: 'Automatic', color: 'Daytona Grey',
      hp: '620', seats: '2', car_range: '310',
      desc: 'The legendary Audi R8 V10 Plus in Daytona Grey Pearl. 620hp naturally-aspirated V10, quattro AWD, and magnetic ride suspension. Audi Sport exhaust, carbon ceramic brakes.',
      at_url: 'https://www.autotrader.co.uk', fb_url: 'https://www.facebook.com',
      wa_url: 'https://wa.me/', ig_url: 'https://www.instagram.com', tt_url: 'https://www.tiktok.com',
      hero_img: '/cars/car3-audi-r8.png',
      gallery_imgs: JSON.stringify(['/cars/car4-porsche.png', '/cars/car1-lamborghini.png']),
      accent_color: '#6b6b6b', is_sold: 0, sort_order: 3
    }
  ];

  for (const c of sampleCars) {
    db.run(`INSERT INTO cars (make,model,name,year,miles,price,fuel,trans,color,hp,seats,car_range,desc,at_url,fb_url,wa_url,ig_url,tt_url,hero_img,gallery_imgs,accent_color,is_sold,sort_order)
      VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`,
      [c.make,c.model,c.name,c.year,c.miles,c.price,c.fuel,c.trans,c.color,c.hp,c.seats,c.car_range,c.desc,c.at_url,c.fb_url,c.wa_url,c.ig_url,c.tt_url,c.hero_img,c.gallery_imgs,c.accent_color,c.is_sold,c.sort_order]);
  }
}

// Helper: get a setting value
function getSetting(key) {
  if (!db) return null;
  const res = db.exec(`SELECT value FROM settings WHERE key = ?`, [key]);
  if (res.length && res[0].values.length) return res[0].values[0][0];
  return null;
}

// Helper: set a setting value
function setSetting(key, value) {
  if (!db) return;
  db.run(`INSERT OR REPLACE INTO settings (key, value) VALUES (?, ?)`, [key, value]);
  saveDb();
}

// Helper: get all active (non-sold) cars
function getActiveCars() {
  if (!db) return [];
  const res = db.exec(`SELECT * FROM cars WHERE is_sold = 0 ORDER BY sort_order ASC, created_at ASC`);
  return rowsToObjects(res);
}

// Helper: get all sold cars
function getSoldCars() {
  if (!db) return [];
  const res = db.exec(`SELECT * FROM cars WHERE is_sold = 1 ORDER BY created_at DESC`);
  return rowsToObjects(res);
}

// Helper: get a single car by id
function getCarById(id) {
  if (!db) return null;
  const res = db.exec(`SELECT * FROM cars WHERE id = ?`, [id]);
  const rows = rowsToObjects(res);
  return rows.length ? rows[0] : null;
}

function rowsToObjects(res) {
  if (!res.length) return [];
  const cols = res[0].columns;
  return res[0].values.map(row => {
    const obj = {};
    cols.forEach((col, i) => { obj[col] = row[i]; });
    // Parse gallery_imgs JSON
    if (obj.gallery_imgs) {
      try { obj.gallery_imgs = JSON.parse(obj.gallery_imgs); }
      catch { obj.gallery_imgs = []; }
    } else {
      obj.gallery_imgs = [];
    }
    return obj;
  });
}

module.exports = { initDb, saveDb, getDb, getSetting, setSetting, getActiveCars, getSoldCars, getCarById, rowsToObjects };
