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
    photo: { widthPx: 413, heightPx: 531, minKb: 20,
