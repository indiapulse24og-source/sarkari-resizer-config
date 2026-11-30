const fs = require('fs');
const path = require('path');
const Parser = require('rss-parser');
const cheerio = require('cheerio');

const OUTPUT_FILE = path.join(__dirname, '..', 'exams.json');

const RSS_FEEDS = [
  { name: 'FreeJobAlert', url: 'https://www.freejobalert.com/feed/' },
  { name: 'GovtJobsBlog', url: 'https://govtjobsblog.in/feed/' },
  { name: 'GovtJobsDiary', url: 'https://govtjobsdiary.com/feed/' },
  {
    name: 'GoogleNewsCentral',
    url: 'https://news.google.com/rss/search?q=(SSC+OR+UPSC+OR+IBPS+OR+RRB)+recruitment+notification+online+form&hl=en-IN&gl=IN&ceid=IN:en'
  },
  {
    name: 'GoogleNewsStateBoards',
    url: 'https://news.google.com/rss/search?q=(WBPSC+OR+WBPRB+OR+UPPSC+OR+UPSSSC+OR+BPSC+OR+MPSC+OR+RPSC+OR+TNPSC+OR+KPSC+OR+OPSC+OR+DSSSB)+recruitment+notification&hl=en-IN&gl=IN&ceid=IN:en'
  }
];

const OFFICIAL_PORTALS = [
  { org: 'SSC', url: 'https://ssc.gov.in/', applyUrl: 'https://ssc.gov.in/' },
  { org: 'UPSC', url: 'https://www.upsc.gov.in/advertisements/', applyUrl: 'https://upsconline.nic.in/' },
  { org: 'IBPS', url: 'https://www.ibps.in/', applyUrl: 'https://www.ibps.in/' },
  { org: 'RRB', url: 'https://www.rrbcdg.gov.in/', applyUrl: 'https://www.rrbapply.gov.in/' },
  { org: 'WBPSC', url: 'https://psc.wb.gov.in/', applyUrl: 'https://psc.wb.gov.in/' },
  { org: 'WBPRB', url: 'https://prb.wb.gov.in/', applyUrl: 'https://prb.wb.gov.in/' },
  { org: 'UPPSC', url: 'https://uppsc.up.nic.in/', applyUrl: 'https://uppsc.up.nic.in/' },
  { org: 'BPSC', url: 'https://www.bpsc.bih.nic.in/', applyUrl: 'https://onlinebpsc.bihar.gov.in/' },
  { org: 'MPSC', url: 'https://mpsc.gov.in/', applyUrl: 'https://mpsconline.gov.in/' },
  { org: 'RPSC', url: 'https://rpsc.rajasthan.gov.in/', applyUrl: 'https://sso.rajasthan.gov.in/' },
  { org: 'TNPSC', url: 'https://www.tnpsc.gov.in/', applyUrl: 'https://apply.tnpscexams.in/' },
  { org: 'OPSC', url: 'https://www.opsc.gov.in/', applyUrl: 'https://www.opsc.gov.in/' },
  { org: 'DSSSB', url: 'https://dsssb.delhi.gov.in/', applyUrl: 'https://dsssbonline.nic.in/' }
];

const BOARD_SPECS = {
  SSC: {
    applyUrl: 'https://ssc.gov.in/',
    photo: { widthPx: 413, heightPx: 531, minKb: 20, maxKb: 50, format: 'JPEG', notes: '3.5cm x 4.5cm, plain light background' },
    signature: { widthPx: 472, heightPx: 236, minKb: 10, maxKb: 20, format: 'JPEG', notes: '4.0cm x 2.0cm, black/blue ink' }
  },
  UPSC: {
    applyUrl: 'https://upsconline.nic.in/',
    photo: { widthPx: 550, heightPx: 550, minKb: 20, maxKb: 300, format: 'JPG', notes: '350x350 to 1000x1000 px, 3/4th face coverage' },
    signature: { widthPx: 550, heightPx: 550, minKb: 20, maxKb: 300, format: 'JPG', notes: '350x350 to 1000x1000 px, dark ink on white paper' }
  },
  IBPS: {
    applyUrl: 'https://www.ibps.in/',
    photo: { widthPx: 200, heightPx: 230, minKb: 20, maxKb: 50, format: 'JPG', notes: '4.5cm x 3.5cm passport color photo' },
    signature: { widthPx: 140, heightPx: 60, minKb: 10, maxKb: 20, format: 'JPG', notes: 'Black ink, not in CAPITAL letters' }
  },
  RRB: {
    applyUrl: 'https://www.rrbapply.gov.in/',
    photo: { widthPx: 413, heightPx: 531, minKb: 30, maxKb: 70, format: 'JPEG', notes: '35mm x 45mm, plain white background' },
    signature: { widthPx: 590, heightPx: 236, minKb: 30, maxKb: 70, format: 'JPEG', notes: '50mm x 20mm, running hand in black/blue ink' }
  },
  WBPSC: {
    applyUrl: 'https://psc.wb.gov.in/',
    photo: { widthPx: 138, heightPx: 177, minKb: 20, maxKb: 100, format: 'JPG', notes: '3.5cm x 4.5cm at 100 DPI, light background' },
    signature: { widthPx: 138, heightPx: 59, minKb: 10, maxKb: 20, format: 'JPG', notes: '3.5cm x 1.5cm, blue/black ink on white paper' }
  },
  WBPRB: {
    applyUrl: 'https://prb.wb.gov.in/',
    photo: { widthPx: 200, heightPx: 240, minKb: 10, maxKb: 50, format: 'JPG', notes: 'Recent color passport photo, plain white background' },
    signature: { widthPx: 140, heightPx: 80, minKb: 10, maxKb: 30, format: 'JPG', notes: 'Full signature in running hand, black/blue ink' }
  },
  UPPSC: {
    applyUrl: 'https://uppsc.up.nic.in/',
    photo: { widthPx: 180, heightPx: 216, minKb: 20, maxKb: 50, format: 'JPG', notes: '3.5cm x 4.5cm, plain white/light background' },
    signature: { widthPx: 216, heightPx: 108, minKb: 10, maxKb: 30, format: 'JPG', notes: 'Dark ink signature on white sheet' }
  },
  UPSSSC: {
    applyUrl: 'https://upsssc.gov.in/',
    photo: { widthPx: 350, heightPx: 450, minKb: 20, maxKb: 50, format: 'JPG', notes: '3.5cm x 4.5cm, clear front view' },
    signature: { widthPx: 350, heightPx: 150, minKb: 10, maxKb: 30, format: 'JPG', notes: '3.5cm x 1.5cm, running hand signature' }
  },
  BPSC: {
    applyUrl: 'https://onlinebpsc.bihar.gov.in/',
    photo: { widthPx: 250, heightPx: 250, minKb: 15, maxKb: 25, format: 'JPG', notes: '250x250 px, max 25 KB, plain background' },
    signature: { widthPx: 220, heightPx: 100, minKb: 5, maxKb: 15, format: 'JPG', notes: '220x100 px, max 15 KB, black/blue ink' }
  },
  MPSC: {
    applyUrl: 'https://mpsconline.gov.in/',
    photo: { widthPx: 275, heightPx: 354, minKb: 20, maxKb: 50, format: 'JPG', notes: '3.5cm x 4.5cm, light background' },
    signature: { widthPx: 275, heightPx: 118, minKb: 10, maxKb: 20, format: 'JPG', notes: 'Black ink on white paper' }
  },
  MPPSC: {
    applyUrl: 'https://mppsc.mp.gov.in/',
    photo: { widthPx: 275, heightPx: 354, minKb: 25, maxKb: 200, format: 'JPG', notes: 'Color passport photo, white background' },
    signature: { widthPx: 275, heightPx: 118, minKb: 25, maxKb: 200, format: 'JPG', notes: 'Clear dark ink signature' }
  },
  RPSC: {
    applyUrl: 'https://sso.rajasthan.gov.in/',
    photo: { widthPx: 240, heightPx: 320, minKb: 50, maxKb: 100, format: 'JPG', notes: '3.5cm x 4.5cm, 50-100 KB for Rajasthan SSO' },
    signature: { widthPx: 280, heightPx: 120, minKb: 20, maxKb: 50, format: 'JPG', notes: '20-50 KB on white paper' }
  },
  TNPSC: {
    applyUrl: 'https://apply.tnpscexams.in/',
    photo: { widthPx: 276, heightPx: 354, minKb: 20, maxKb: 50, format: 'JPG', notes: '3.5cm x 4.5cm (200 DPI), name & date strip if required' },
    signature: { widthPx: 276, heightPx: 118, minKb: 10, maxKb: 20, format: 'JPG', notes: '3.5cm x 1.5cm, running hand, no capitals' }
  },
  KPSC: {
    applyUrl: 'https://kpsc.kar.nic.in/',
    photo: { widthPx: 200, heightPx: 230, minKb: 20, maxKb: 50, format: 'JPG', notes: 'Standard passport size, light background' },
    signature: { widthPx: 140, heightPx: 60, minKb: 10, maxKb: 20, format: 'JPG', notes: 'Dark ink on white paper' }
  },
  'Kerala PSC': {
    applyUrl: 'https://thulasi.psc.kerala.gov.in/',
    photo: { widthPx: 150, heightPx: 200, minKb: 10, maxKb: 30, format: 'JPG', notes: '150x200 px with name & date printed at bottom' },
    signature: { widthPx: 150, heightPx: 100, minKb: 10, maxKb: 30, format: 'JPG', notes: '150x100 px, dark ink on white background' }
  },
  OPSC: {
    applyUrl: 'https://www.opsc.gov.in/',
    photo: { widthPx: 200, heightPx: 240, minKb: 20, maxKb: 100, format: 'JPG', notes: '200x240 px, plain background' },
    signature: { widthPx: 140, heightPx: 60, minKb: 10, maxKb: 50, format: 'JPG', notes: 'Clear dark ink signature' }
  },
  APSC: {
    applyUrl: 'https://apsc.nic.in/',
    photo: { widthPx: 200, heightPx: 250, minKb: 20, maxKb: 50, format: 'JPG', notes: '200x250 px passport photo' },
    signature: { widthPx: 140, heightPx: 60, minKb: 10, maxKb: 20, format: 'JPG', notes: 'Black/blue ink on white paper' }
  },
  JPSC: {
    applyUrl: 'https://www.jpsc.gov.in/',
    photo: { widthPx: 275, heightPx: 354, minKb: 20, maxKb: 50, format: 'JPG', notes: '3.5cm x 4.5cm, light background' },
    signature: { widthPx: 275, heightPx: 118, minKb: 10, maxKb: 20, format: 'JPG', notes: 'Black/blue ink on white paper' }
  },
  DSSSB: {
    applyUrl: 'https://dsssbonline.nic.in/',
    photo: { widthPx: 480, heightPx: 672, minKb: 50, maxKb: 300, format: 'JPG', notes: 'Postcard size 5x7 inch (480x672 px) or standard OARS spec' },
    signature: { widthPx: 140, heightPx: 110, minKb: 10, maxKb: 40, format: 'JPG', notes: '140x110 px, black ink on white paper' }
  },
  'State PSC': {
    applyUrl: '',
    photo: { widthPx: 200, heightPx: 230, minKb: 20, maxKb: 50, format: 'JPG', notes: 'Standard State PSC passport photo (3.5cm x 4.5cm)' },
    signature: { widthPx: 140, heightPx: 60, minKb: 10, maxKb: 20, format: 'JPG', notes: 'Clear dark ink signature on white paper' }
  },
  DEFAULT: {
    applyUrl: '',
    photo: { widthPx: 413, heightPx: 531, minKb: 20, maxKb: 50, format: 'JPG', notes: 'Standard 3.5cm x 4.5cm passport photo' },
    signature: { widthPx: 300, heightPx: 120, minKb: 10, maxKb: 20, format: 'JPG', notes: 'Clear dark ink on white paper' }
  }
};

const BOARD_PATTERNS = [
  ['SSC', /\bssc\b/i],
  ['UPSC', /\bupsc\b/i],
  ['IBPS', /\bibps\b/i],
  ['RRB', /\b(rrb|railway)\b/i],
  ['WBPRB', /\b(wbprb|wb police|west bengal police|kolkata police)\b/i],
  ['WBPSC', /\b(wbpsc|wbcs|west bengal psc)\b/i],
  ['UPSSSC', /\bupsssc\b/i],
  ['UPPSC', /\b(uppsc|up police|upprpb)\b/i],
  ['BPSC', /\b(bpsc|bssc|bihar police)\b/i],
  ['MPSC', /\b(mpsc|maharashtra police)\b/i],
  ['MPPSC', /\b(mppsc|mpesb|vyapam)\b/i],
  ['RPSC', /\b(rpsc|rsmssb|rssb|rajasthan police)\b/i],
  ['TNPSC', /\b(tnpsc|tnusrb)\b/i],
  ['Kerala PSC', /\b(kerala psc|thulasi|ktet)\b/i],
  ['KPSC', /\b(kpsc|karnataka psc)\b/i],
  ['OPSC', /\b(opsc|osssc|ossc)\b/i],
  ['APSC', /\b(apsc|assam police|slprb)\b/i],
  ['JPSC', /\b(jpsc|jssc)\b/i],
  ['DSSSB', /\bdsssb\b/i],
  ['State PSC', /\b(hpsc|hssc|ukpsc|cgpsc|gpsc|appsc|tspsc|tgpsc|ppsc|hppsc|psc)\b/i]
];

const KEYWORDS = /\b(ssc|upsc|ibps|rrb|railway|psc|wbpsc|wbprb|uppsc|upsssc|bpsc|mpsc|mppsc|rpsc|rsmssb|tnpsc|kpsc|opsc|apsc|jpsc|dsssb|hpsc|hssc|gpsc|appsc|tspsc|ppsc|police|constable|clerk|po|recruitment|vacancy|notification|online form|exam)\b/i;

const slugify = (s) => String(s || '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 80);

function detectOrg(title) {
  for (const [org, regex] of BOARD_PATTERNS) {
    if (regex.test(title)) return org;
  }
  return 'Other';
}

function getLastDate(text, fallback) {
  const clean = String(text || '').replace(/\s+/g, ' ');
  const iso = clean.match(/\b(202\d-\d{2}-\d{2})\b/);
  if (iso) return iso[1];
  const dmy = clean.match(/\b(\d{1,2})[\/\-](\d{1,2})[\/\-](202\d)\b/);
  if (dmy) return `${dmy[3]}-${dmy[2].padStart(2, '0')}-${dmy[1].padStart(2, '0')}`;
  const d = fallback && !Number.isNaN(new Date(fallback).getTime()) ? new Date(fallback) : new Date();
  d.setDate(d.getDate() + 21);
  return d.toISOString().slice(0, 10);
}

function loadExisting() {
  if (!fs.existsSync(OUTPUT_FILE)) return [];
  try {
    const raw = JSON.parse(fs.readFileSync(OUTPUT_FILE, 'utf8'));
    return Array.isArray(raw) ? raw : (raw?.exams || []);
  } catch {
    return [];
  }
}

async function fetchFeeds() {
  const parser = new Parser({ timeout: 15000 });
  const items = [];
  for (const feed of RSS_FEEDS) {
    try {
      const res = await parser.parseURL(feed.url);
      for (const it of (res.items || []).slice(0, 30)) {
        const title = (it.title || '').trim();
        const link = (it.link || '').trim();
        if (!title || !link || !KEYWORDS.test(title)) continue;
        const start = it.isoDate ? it.isoDate.slice(0, 10) : new Date().toISOString().slice(0, 10);
        items.push({ title, notificationUrl: link, applyStartDate: start, lastDate: getLastDate(`${title} ${it.contentSnippet || ''}`, start) });
      }
    } catch (e) {
      console.warn(`Skipped feed ${feed.name}: ${e.message}`);
    }
  }
  return items;
}

async function fetchPortals() {
  const items = [];
  for (const p of OFFICIAL_PORTALS) {
    try {
      const res = await fetch(p.url, { signal: AbortSignal.timeout(15000) });
      if (!res.ok) continue;
      const $ = cheerio.load(await res.text());
      $('a').each((_, el) => {
        const title = $(el).text().replace(/\s+/g, ' ').trim();
        let href = $(el).attr('href') || '';
        if (title.length < 18 || title.length > 180 || !KEYWORDS.test(title)) return;
        if (!href || href.startsWith('#') || href.startsWith('javascript:')) return;
        try { href = new URL(href, p.url).toString(); } catch { return; }
        const today = new Date().toISOString().slice(0, 10);
        items.push({ title, org: p.org, notificationUrl: href, applyUrl: p.applyUrl, applyStartDate: today, lastDate: getLastDate(title, today) });
      });
    } catch (e) {
      console.warn(`Skipped portal ${p.org}: ${e.message}`);
    }
  }
  return items;
}

async function main() {
  const map = new Map();
  for (const ex of loadExisting()) {
    if (ex?.id) map.set(ex.id, ex);
    if (ex?.notificationUrl) map.set(ex.notificationUrl, ex);
  }

  const incoming = [...(await fetchFeeds()), ...(await fetchPortals())];
  const nowIso = new Date().toISOString();

  for (const raw of incoming) {
    const id = slugify(raw.title);
    if (!id) continue;
    const org = raw.org || detectOrg(raw.title);
    const preset = BOARD_SPECS[org] || BOARD_SPECS.DEFAULT;
    const prev = map.get(id) || map.get(raw.notificationUrl);
    const photo = prev?.specsVerified ? (prev.photo || prev.photoSpecs) : preset.photo;
    const signature = prev?.specsVerified ? (prev.signature || prev.signatureSpecs) : preset.signature;

    const entry = {
      id: prev ? prev.id : id,
      title: raw.title,
      organization: org,
      applyStartDate: prev?.applyStartDate || raw.applyStartDate,
      lastDate: raw.lastDate || prev?.lastDate,
      notificationUrl: raw.notificationUrl,
      applyUrl: raw.applyUrl || prev?.applyUrl || preset.applyUrl || raw.notificationUrl,
      photo,
      signature,
      photoSpecs: photo,
      signatureSpecs: signature,
      specsVerified: Boolean(prev?.specsVerified),
      lastUpdated: nowIso
    };
    map.set(entry.id, entry);
    map.set(entry.notificationUrl, entry);
  }

  const cutoff = new Date();
  cutoff.setDate(cutoff.getDate() - 30);
  const cutoffStr = cutoff.toISOString().slice(0, 10);

  const exams = Array.from(new Map(Array.from(map.values()).map((x) => [x.id, x])).values())
    .filter((x) => !x.lastDate || x.lastDate >= cutoffStr)
    .sort((a, b) => String(a.lastDate || '9999-12-31').localeCompare(String(b.lastDate || '9999-12-31')));

  fs.writeFileSync(OUTPUT_FILE, `${JSON.stringify({ updatedAt: nowIso, totalCount: exams.length, exams }, null, 2)}\n`, 'utf8');
  console.log(`Saved ${exams.length} exams to exams.json`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
