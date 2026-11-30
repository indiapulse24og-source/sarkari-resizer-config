const fs = require('fs');
const path = require('path');
const Parser = require('rss-parser');
const cheerio = require('cheerio');

const OUTPUT_FILE = path.join(__dirname, '..', 'exams.json');

const RSS_FEEDS = [
  { name: 'FreeJobAlert', url: 'https://www.freejobalert.com/feed/' },
  { name: 'GovtJobsBlog', url: 'https://govtjobsblog.in/feed/' },
  { name: 'GovtJobsDiary', url: 'https://govtjobsdiary.com/feed/' },
  { name: 'GoogleNews', url: 'https://news.google.com/rss/search?q=(SSC+OR+UPSC+OR+IBPS+OR+RRB)+recruitment+notification+online+form&hl=en-IN&gl=IN&ceid=IN:en' }
];

const OFFICIAL_PORTALS = [
  { org: 'SSC', url: 'https://ssc.gov.in/', applyUrl: 'https://ssc.gov.in/' },
  { org: 'UPSC', url: 'https://www.upsc.gov.in/advertisements/', applyUrl: 'https://upsconline.nic.in/' },
  { org: 'IBPS', url: 'https://www.ibps.in/', applyUrl: 'https://www.ibps.in/' },
  { org: 'RRB', url: 'https://www.rrbcdg.gov.in/', applyUrl: 'https://www.rrbapply.gov.in/' }
];

const BOARD_SPECS = {
  SSC: {
    applyUrl: 'https://ssc.gov.in/',
    photo: { widthPx: 413, heightPx: 531, minKb: 20, maxKb: 50, format: 'JPEG', notes: '3.5cm x 4.5cm, light background' },
    signature: { widthPx: 472, heightPx: 236, minKb: 10, maxKb: 20, format: 'JPEG', notes: '4.0cm x 2.0cm, black/blue ink' }
  },
  UPSC: {
    applyUrl: 'https://upsconline.nic.in/',
    photo: { widthPx: 550, heightPx: 550, minKb: 20, maxKb: 300, format: 'JPG', notes: '350x350 to 1000x1000 px' },
    signature: { widthPx: 550, heightPx: 550, minKb: 20, maxKb: 300, format: 'JPG', notes: '350x350 to 1000x1000 px' }
  },
  IBPS: {
    applyUrl: 'https://www.ibps.in/',
    photo: { widthPx: 200, heightPx: 230, minKb: 20, maxKb: 50, format: 'JPG', notes: '4.5cm x 3.5cm passport photo' },
    signature: { widthPx: 140, heightPx: 60, minKb: 10, maxKb: 20, format: 'JPG', notes: 'Black ink, not in CAPITAL letters' }
  },
  RRB: {
    applyUrl: 'https://www.rrbapply.gov.in/',
    photo: { widthPx: 413, heightPx: 531, minKb: 30, maxKb: 70, format: 'JPEG', notes: '35mm x 45mm, plain white background' },
    signature: { widthPx: 590, heightPx: 236, minKb: 30, maxKb: 70, format: 'JPEG', notes: '50mm x 20mm, running hand' }
  },
  DEFAULT: {
    applyUrl: '',
    photo: { widthPx: 413, heightPx: 531, minKb: 20, maxKb: 50, format: 'JPG', notes: 'Standard 3.5cm x 4.5cm passport photo' },
    signature: { widthPx: 300, heightPx: 120, minKb: 10, maxKb: 20, format: 'JPG', notes: 'Clear dark ink on white paper' }
  }
};

const KEYWORDS = /\b(ssc|upsc|ibps|rrb|railway|psc|wbpsc|police|constable|clerk|po|recruitment|vacancy|notification|online form|exam)\b/i;

const slugify = (s) => String(s || '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 80);

function detectOrg(title) {
  if (/\bssc\b/i.test(title)) return 'SSC';
  if (/\bupsc\b/i.test(title)) return 'UPSC';
  if (/\bibps\b/i.test(title)) return 'IBPS';
  if (/\b(rrb|railway)\b/i.test(title)) return 'RRB';
  if (/\b(wbpsc|bpsc|uppsc|mppsc|rpsc|mpsc|tnpsc|kpsc|psc)\b/i.test(title)) return 'State PSC';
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
      for (const it of (res.items || []).slice(0, 25)) {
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
