const fs = require('node:fs');
const path = require('node:path');
const cheerio = require('cheerio');

const SOURCES = [
  'https://www.firstcry.com/toys-and-gaming/5/0/0?ban_name_r=hot-wheels&brandid=0&cat_id_r=13&cat_name_r=baby-kids-toys-store&hpos_r=1&param11=catlanding&sale=5&searchstring=brand%40%40~113%40%401%400%4020%40%40%40%40%40%40%40%40%40%40%40%40%40%40%40%40%40%40%40%40%40&sort=bestseller&tmp_name_r=tid12&vpos_r=17',
  'https://www.firstcry.com/toy-cars%2C-trains-and-vehicles/cars-and-jeeps/hotwheels/black?character-shop=t5-7701&cid=5&color=2&scid=94&type=t1-7973'
];
const STATE_FILE = path.join(process.cwd(), 'firstcry-discovery-state.json');
const TOPIC = process.env.NTFY_TOPIC;
const normalize = s => (s || '').replace(/\s+/g, ' ').trim();
const matches = title => /\b(skyline|porsche)\b/i.test(title);

async function notify(title, url, message) {
  const botToken = process.env.TELEGRAM_BOT_TOKEN;
  const chatId = process.env.TELEGRAM_CHAT_ID;
  if (!TOPIC) throw new Error('NTFY_TOPIC secret is missing; refusing to mark alerts as delivered.');
  if (!botToken || !chatId) throw new Error('Telegram bot token or chat ID secret is missing; refusing to mark alerts as delivered.');

  const [ntfyResponse, telegramResponse] = await Promise.all([
    fetch(`https://ntfy.sh/${encodeURIComponent(TOPIC)}`, {
      method: 'POST',
      headers: { Title: title, 'Click': url, Priority: 'high', Tags: 'car,hot_wheels' },
      body: message
    }),
    fetch(`https://api.telegram.org/bot${botToken}/sendMessage`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        chat_id: chatId,
        text: `${title}\n\n${message}\n\nOpen product: ${url}`,
        disable_web_page_preview: false
      })
    })
  ]);

  const telegramResult = await telegramResponse.json().catch(() => ({}));
  if (!ntfyResponse.ok) throw new Error(`ntfy notification failed: HTTP ${ntfyResponse.status}`);
  if (!telegramResponse.ok || telegramResult.ok !== true) {
    throw new Error(`Telegram notification failed: HTTP ${telegramResponse.status} ${telegramResult.description || ''}`);
  }
  console.log('Delivered FirstCry discovery alert to both ntfy and Telegram.');
}

async function fetchProducts(source) {
  const response = await fetch(source, {
    headers: {
      'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/131.0.0.0 Safari/537.36',
      'Accept': 'text/html,application/xhtml+xml'
    },
    signal: AbortSignal.timeout(25000)
  });
  if (!response.ok) throw new Error(`FirstCry returned HTTP ${response.status} for ${source}`);
  const html = await response.text();
  if (html.length < 5000 || /captcha|access denied|unusual traffic/i.test(html.slice(0, 12000))) {
    throw new Error('FirstCry returned a blocked, challenge, or unexpectedly small page; no state was changed.');
  }
  const $ = cheerio.load(html);
  const found = new Map();

  $('a[href*="/product-detail"]').each((_, anchor) => {
    const link = $(anchor);
    const href = link.attr('href');
    if (!href) return;
    let card = link;
    let cardText = '';
    for (let depth = 0; depth < 7 && card.length; depth++, card = card.parent()) {
      const candidate = normalize(card.text());
      if (candidate.length > 25 && candidate.length < 1800 && /hot\s*wheels/i.test(candidate) && matches(candidate)) {
        cardText = candidate;
        break;
      }
    }
    if (!cardText) return;
    const absoluteUrl = new URL(href, 'https://www.firstcry.com').href;
    const id = absoluteUrl.match(/\/(\d+)\/product-detail/i)?.[1] || absoluteUrl;

    // Avoid using the entire card's marketing copy as the product name.
    const titleCandidates = [
      link.attr('title'),
      link.attr('aria-label'),
      link.find('img').first().attr('alt'),
      ...card.find('h1,h2,h3,h4,[class*="product-name"],[class*="product-title"],[class*="title"]').map((_, el) => normalize($(el).text())).get()
    ].map(normalize).filter(Boolean);
    let title = titleCandidates.find(value =>
      /hot\s*wheels/i.test(value) && !/ideal gift|perfect gift|3\s*years\+/i.test(value)
    );
    if (!title) {
      const slug = new URL(absoluteUrl).pathname.split('/').filter(Boolean).find(part => /hot-wheels/i.test(part)) || '';
      title = slug.replace(/^hot-wheels-?/i, '').replace(/-?\d{6,}$/,'').replace(/-/g, ' ').trim();
      title = title ? 'Hot Wheels ' + title.replace(/\b\w/g, ch => ch.toUpperCase()) : 'Hot Wheels product';
    }
    title = title.slice(0, 180);

    const stockText = cardText.toLowerCase();
    let availability = 'unknown';
    if (/out of stock|notify me|sold out|currently unavailable/.test(stockText)) availability = 'out';
    else if (/add to cart|buy now|in stock/.test(stockText)) availability = 'in';

    const priceText = normalize(card.find('[class*="price"],[data-testid*="price"]').text()) + ' ' + cardText;
    const priceMatch = priceText.match(/(?:₹|rs\.?\s*)([\d,]+(?:\.\d{1,2})?)/i);
    const price = priceMatch ? Number(priceMatch[1].replace(/,/g, '')) : null;

    const previous = found.get(id);
    if (!previous || title.length > previous.title.length) found.set(id, { id, title, url: absoluteUrl, availability, price });
  });
  return [...found.values()];
}

async function main() {
  const combined = new Map();
  for (const source of SOURCES) {
    const products = await fetchProducts(source);
    for (const product of products) combined.set(product.id, product);
  }
  if (combined.size === 0) throw new Error('No Skyline/Porsche product cards were confidently parsed. State was not changed.');
  const current = Object.fromEntries(combined);
  const oldState = fs.existsSync(STATE_FILE) ? JSON.parse(fs.readFileSync(STATE_FILE, 'utf8')) : null;
  if (!oldState) {
    fs.writeFileSync(STATE_FILE, JSON.stringify({ initializedAt: new Date().toISOString(), products: current }, null, 2) + '\n');
    console.log(`Baseline saved for ${combined.size} FirstCry Skyline/Porsche listings. No first-run notifications sent.`);
    return;
  }

  let alerts = 0;
  for (const product of combined.values()) {
    const previous = oldState.products?.[product.id];
    if (!previous && product.availability === 'in') {
      // Only notify about a newly discovered listing when it is actually purchasable.
      // Never send "new listing" alerts for out-of-stock or unknown stock states.
      await notify('Hot Wheels available on FirstCry', product.url,
        `Product: ${product.title}\nPrice: ${product.price !== null ? '₹' + product.price.toLocaleString('en-IN') : 'Not detected'}\nStock: IN STOCK`);
      alerts++;
    } else if (previous && previous.availability !== 'in' && product.availability === 'in') {
      await notify('Hot Wheels restock on FirstCry', product.url,
        `Product: ${product.title}\nPrice: ${product.price !== null ? '₹' + product.price.toLocaleString('en-IN') : 'Not detected'}\nStock: IN STOCK`);
      alerts++;
    }
  }
  fs.writeFileSync(STATE_FILE, JSON.stringify({ initializedAt: oldState.initializedAt, checkedAt: new Date().toISOString(), products: current }, null, 2) + '\n');
  console.log(`Checked ${combined.size} FirstCry Skyline/Porsche listings; sent ${alerts} alert(s).`);
}

main().catch(error => { console.error(error.message); process.exit(1); });
