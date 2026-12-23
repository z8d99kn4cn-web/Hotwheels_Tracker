import { StockResult, createBaseResult, fetchWithRetry } from './base';
import { ProductConfig } from '../config';
import * as cheerio from 'cheerio';

export async function checkFlipkart(product: ProductConfig): Promise<StockResult> {
  const result = createBaseResult('flipkart', product.id, product.name);
  if (!product.urls.flipkart) {
    result.error = 'No Flipkart URL configured';
    return result;
  }

  try {
    // Native fetch follows Flipkart short-link redirects automatically.
    const response = await fetchWithRetry(product.urls.flipkart, {
      headers: {
        'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36',
        'Accept': 'text/html,application/xhtml+xml,application/xml;q=0.9,image/avif,image/webp,*/*;q=0.8',
        'Accept-Language': 'en-IN,en;q=0.9',
        'Upgrade-Insecure-Requests': '1',
        'Referer': 'https://www.flipkart.com/'
      }
    });
    const html = await response.text();
    const $ = cheerio.load(html);
    const pageText = $('body').text().replace(/\\s+/g, ' ').trim();

    if (!response.ok || /captcha|robot or human|verify you are human|access denied/i.test(pageText.slice(0, 2500))) {
      result.error = 'Flipkart blocked the request or returned a verification page';
      return result;
    }

    let productName = product.name;
    const title = $('meta[property="og:title"]').attr('content')
      || $('meta[name="twitter:title"]').attr('content')
      || $('span.B_NuCI').first().text()
      || $('h1').first().text();
    if (title && !/flipkart\\.com/i.test(title)) productName = title.trim();

    let price: number | undefined;
    const priceText = $('meta[property="product:price:amount"]').attr('content')
      || $('meta[property="og:price:amount"]').attr('content')
      || $('[class*="Nx9bqj"], [class*="_30jeq3"], [class*="CEmiEU"]').first().text()
      || '';
    const priceMatch = String(priceText).replace(/,/g, '').match(/(?:₹|Rs\\.?\\s*)?([\\d]+(?:\\.\\d{1,2})?)/i);
    if (priceMatch) price = Number(priceMatch[1]);

    let stock: 'in_stock' | 'out_of_stock' | 'unknown' = 'unknown';
    const jsonLd = $('script[type="application/ld+json"]').map((_, el) => {
      try { return JSON.parse($(el).html() || ''); } catch { return null; }
    }).get();
    for (const item of jsonLd) {
      const entries = Array.isArray(item) ? item : [item];
      for (const data of entries) {
        if (!data || (data['@type'] !== 'Product' && data['@type'] !== 'Offer')) continue;
        const offers = data.offers ? (Array.isArray(data.offers) ? data.offers : [data.offers]) : [data];
        for (const offer of offers) {
          const availability = String(offer?.availability || '').toLowerCase();
          if (availability.includes('instock')) stock = 'in_stock';
          else if (availability.includes('outofstock') || availability.includes('soldout')) stock = 'out_of_stock';
          if (offer?.price && price === undefined) price = Number(offer.price);
        }
      }
    }

    const buyButtons = $('button').filter((_, el) => /add to cart|buy now/i.test($(el).text()));
    const buttonText = buyButtons.map((_, el) => $(el).text()).get().join(' ').toLowerCase();
    if (stock === 'unknown') {
      if (/sold out|currently unavailable|out of stock|coming soon/.test(pageText.toLowerCase())) {
        stock = 'out_of_stock';
      } else if (buttonText && !buyButtons.toArray().some(el => $(el).is(':disabled'))) {
        stock = 'in_stock';
      }
    }

    result.productName = productName;
    result.price = price;
    result.currency = 'INR';
    result.available = stock === 'in_stock';
    result.stockLevel = stock;
    if (stock === 'unknown') result.error = 'Could not confidently determine Flipkart stock status';
  } catch (error) {
    result.error = error instanceof Error ? error.message : 'Unknown Flipkart error';
    result.available = false;
    result.stockLevel = 'unknown';
  }
  return result;
}
