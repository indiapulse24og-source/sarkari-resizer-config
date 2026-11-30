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
    name: 'GoogleNewsSarkari',
    url: 'https://news.google.com/rss/search?q=(SSC+OR+UPSC+OR+IBPS+OR+RRB)+recruitment+notification+online+form&hl=en-IN&gl=IN&ceid=IN:en'
  }
];

const OFFICIAL_PORTALS = [
  { org: 'SSC', url: 'https://ssc.gov.in/', applyUrl: 'https://ssc.gov.in/', selector: 'a' },
  { org: 'UPSC', url: 'https://www.upsc.gov.in/advertisements/', applyUrl: 'https://upsconline.nic.in/', selector: 'a' },
  { org: 'IBPS', url: 'https://www.ibps.in/', applyUrl: 'https://www.ibps.in/', selector: 'a' },
  { org: 'RRB', url: 'https://www.rrbcdg.gov.in/', applyUrl: 'https://www.rrbapply.gov.in/', selector: 'a' }
];

const BOARD_SPECS = {
  SSC: {
    applyUrl: 'https://ssc.gov.in/',
    photoSpecs: { widthPx: 413, heightPx: 531, minKb: 20, maxKb: 50, format: 'JPEG', notes: '3.5cm x 4.5cm, plain light background, without cap/spectacles' },
    signatureSpecs: { widthPx: 472, heightPx: 236, minKb: 10, maxKb: 20, format: 'JPEG', notes: '4.0cm x 2.0cm, black/blue ink on white paper' }
  },
  UPSC: {
    applyUrl: 'https://upsconline.nic.in/',
    photoSpecs: { widthPx: 550, heightPx: 550, minKb: 20, maxKb: 300, format: 'JPG', notes: '350x350 to 1000x1000 px, 3/4th face coverage, candidate name & date if specified' },
    signatureSpecs: { widthPx: 550, heightPx: 550, minKb: 20, maxKb: 300, format: 'JPG', notes: '350x350 to 1000x1000 px, clear dark ink on white background' }
  },
  IBPS: {
    applyUrl: 'https://www.ibps.in/',
    photoSpecs: { widthPx: 200, heightPx: 230, minKb: 20, maxKb: 50, format: 'JPG', notes: '4.5cm x 3.5cm passport color photo, light background' },
    signatureSpecs: { widthPx: 140, heightPx: 60, minKb: 10, maxKb: 20, format: 'JPG', notes: 'Black ink on white paper, not in CAPITAL letters' }
  },
  RRB: {
    applyUrl: 'https://www.rrbapply.gov.in/',
    photoSpecs: { widthPx: 413, heightPx: 531, minKb: 30, maxKb: 70, format: 'JPEG', notes: '35mm x 45mm, plain white background, clear front view' },
    signatureSpecs: { widthPx: 590, heightPx: 236, minKb: 30, maxKb: 70, format: 'JPEG', notes: '50mm x 20mm, running hand in black/blue ink on white paper' }
  },
  DEFAULT: {
    applyUrl: '',
    photoSpecs: { widthPx: 413, heightPx: 531, minKb: 20, maxKb: 50, format: 'JPG', notes: 'Standard passport size (3.5cm x 4.5cm), light background' },
    signatureSpecs: { widthPx: 300, heightPx: 120, minKb: 10, maxKb: 20, format: 'JPG', notes: 'Clear dark ink signature on white paper' }
  }
};

const EXAM_KEYWORDS = /\b(ssc|upsc|ibps|rrb|railway|psc|wbpsc|police|constable|clerk|po|recruitment|vacancy|notification|online form|exam)\b/i;

function slugify(text) {
  return String(text || '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 80);
}

function detectOrganization(title) {
  if (/\bssc\b/i.test(title)) return 'SSC';
  if (/\bupsc\b/i.test(title)) return 'UPSC';
  if (/\bibps\b/i.test(title)) return 'IBPS';
  if (/\b(rrb|railway)\b/i.test(title)) return 'RRB';
  if (/\b(wbpsc|bpsc|uppsc|mppsc|rpsc|mpsc|tnpsc|kpsc|psc)\b/i.test(title)) return 'State PSC';
  return 'Other';
}

function extractLastDate(text, fallbackDate) {
  const clean = String(text || '').replace(/\s+/g, ' ');
  const isoMatch = clean.match(/\b(202\d-\d{2}-\d{2})\b/);
  if (isoMatch) return isoMatch[1];

  const dmyMatch = clean.match(/\b(\d{1,2})[\/\-](\d{1,2})[\/\-](202\d)\b/);
  if (dmyMatch) {
    const [, dd, mm, yyyy] = dmyMatch;
    return `${yyyy}-${mm.padStart(2, '0')}-${dd.padStart(2, '0')}`;
  }

  const base = fallbackDate ? new Date(fallbackDate) : new Date();
  if (Number.isNaN(base.getTime())) {
    const fallback = new Date();
    fallback.setDate(fallback.getDate() + 21);
    return fallback.toISOString().slice(0, 10);
  }
  base.setDate(base.getDate() + 21);
  return base.toISOString().slice(0, 10);
}

function toIsoDate(dateStr) {
  const parsed = dateStr ? new Date(dateStr) : new Date();
  return Number.isNaN(parsed.getTime())
    ? new Date().toISOString().slice(0, 10)
    : parsed.toISOString().slice(0, 10);
}

function loadExistingExams() {
  if (!fs.existsSync(OUTPUT_FILE)) return [];
  try {
    const raw = JSON.parse(fs.readFileSync(OUTPUT_FILE, 'utf8'));
    if (Array.isArray(raw)) return raw;
    if (raw && Array.isArray(raw.exams)) return raw.exams;
  } catch (err) {
    console.warn('Could not parse existing exams.json, starting fresh:', err.message);
  }
  return [];
}

async function fetchRssItems() {
  const parser = new Parser({
    timeout: 15000,
    headers: { 'User-Agent': 'FormReady-ExamSync/1.0 (+https://github.com/indiapulse24og-source/sarkari-resizer-config)' }
  });
  const collected = [];

  for (const feed of RSS_FEEDS) {
    try {
      const res = await parser.parseURL(feed.url);
      for (const item of (res.items || []).slice(0, 25)) {
        const title = (item.title || '').trim();
        const link = (item.link || '').trim();
        if (!title || !link || !EXAM_KEYWORDS.test(title)) continue;

        const snippet = `${title} ${item.contentSnippet || ''}`;
        const startDate = toIsoDate(item.isoDate || item.pubDate);
        const lastDate = extractLastDate(snippet, startDate);

        collected.push({
          title,
          notificationUrl: link,
          applyStartDate: startDate,
          lastDate
        });
      }
      console.log(`Fetched ${feed.name}`);
    } catch (err) {
      console.warn(`RSS fetch failed for ${feed.name}: ${err.message}`);
    }
  }
  return collected;
}

async function fetchPortalItems() {
  const collected = [];

  for (const portal of OFFICIAL_PORTALS) {
    try {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 15000);
      const response = await fetch(portal.url, {
        signal: controller.signal,
        headers: { 'User-Agent': 'Mozilla/5.0 (compatible; FormReadyBot/1.0)' }
      });
      clearTimeout(timer);

      if (!response.ok) continue;
      const html = await response.text();
      const $ = cheerio.load(html);

      $(portal.selector).each((_, el) => {
        const title = $(el).text().replace(/\s+/g, ' ').trim();
        let href = $(el).attr('href') || '';
        if (title.length < 18 || title.length > 180 || !EXAM_KEYWORDS.test(title)) return;
        if (!href || href.startsWith('#') || href.startsWith('javascript:')) return;

        try {
          href = new URL(href, portal.url).toString();
        } catch {
          return;
        }

        const today = new Date().toISOString().slice(0, 10);
        collected.push({
          title,
          organizationOverride: portal.org,
          notificationUrl: href,
          applyUrlOverride: portal.applyUrl,
          applyStartDate: today,
          lastDate: extractLastDate(title, today)
        });
      });
      console.log(`Checked official portal ${portal.org}`);
    } catch (err) {
      console.warn(`Portal check skipped for ${portal.org}: ${err.message}`);
    }
  }
  return collected;
}

async function main() {
  const existing = loadExistingExams();
  const byKey = new Map();

  for (const item of existing) {
    if (item && item.id) byKey.set(item.id, item);
    if (item && item.notificationUrl) byKey.set(item.notificationUrl, item);
  }

  const incoming = [...(await fetchRssItems()), ...(await fetchPortalItems())];
  const nowIso = new Date().toISOString();

  for (const raw of incoming) {
    const id = slugify(raw.title);
    if (!id) continue;

    const org = raw.organizationOverride || detectOrganization(raw.title);
    const preset = BOARD_SPECS[org] || BOARD_SPECS.DEFAULT;
    const prev = byKey.get(id) || byKey.get(raw.notificationUrl);

    const merged = {
      id: prev ? prev.id : id,
      title: raw.title,
      organization: org,
      applyStartDate: prev?.applyStartDate || raw.applyStartDate,
      lastDate: raw.lastDate || prev?.lastDate,
      notificationUrl: raw.notificationUrl,
      applyUrl: raw.applyUrlOverride || prev?.applyUrl || preset.applyUrl || raw.notificationUrl,
      photoSpecs: prev?.specsVerified ? prev.photoSpecs : preset.photoSpecs,
      signatureSpecs: prev?.specsVerified ? prev.signatureSpecs : preset.signatureSpecs,
      specsVerified: Boolean(prev?.specsVerified),
      lastUpdated: nowIso
    };

    byKey.set(merged.id, merged);
    byKey.set(merged.notificationUrl, merged);
  }

  const cutoff = new Date();
  cutoff.setDate(cutoff.getDate() - 30);
  const cutoffStr = cutoff.toISOString().slice(0, 10);

  const uniqueExams = Array.from(
    new Map(Array.from(byKey.values()).map((exam) => [exam.id, exam])).values()
  )
    .filter((exam) => !exam.lastDate || exam.lastDate >= cutoffStr)
    .sort((a, b) => String(a.lastDate || '9999-12-31').localeCompare(String(b.lastDate || '9999-12-31')));

  const payload = {
    updatedAt: nowIso,
    totalCount: uniqueExams.length,
    exams: uniqueExams
  };

  JSON.parse(JSON.stringify(payload));
  fs.writeFileSync(OUTPUT_FILE, `${JSON.stringify(payload, null, 2)}\n`, 'utf8');
  console.log(`Saved ${uniqueExams.length} active exams to exams.json`);
}

main().catch((err) => {
  console.error('Fatal ingestion error:', err);
  process.exit(1);
});
