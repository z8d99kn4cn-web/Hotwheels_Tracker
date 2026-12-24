import { config } from './config';
import { checkAllPlatforms } from './platforms';
import { sendTelegramMessage, formatStockAlert, formatStatusChangeAlert, formatPriceThresholdAlert } from './notifiers/telegram';
import { loadStatus, saveStatus, updateStatus, getPreviousResults } from './storage/status';
import { StockResult } from './platforms/base';
import { sendNtfyMessage, formatNtfyRestock, getHotWheelsHighlight } from './notifiers/ntfy';

async function main() {
  console.log('🚀 Starting Hot Wheels stock check...');
  console.log(`📍 Using pincode: ${config.defaultPincode}`);
  console.log(`🔔 Telegram notifications: ${config.telegram.enabled ? 'ENABLED' : 'DISABLED'}`);

  const statusStore = loadStatus();
  let anyInStock = false;
  let anyRestocked = false;
  let anyPriceThresholdMet = false;

  // Prioritise Skyline listings, then process a small batch concurrently.
  // This reduces total run time without hammering retailer sites with unbounded traffic.
  const prioritizedProducts = [...config.products].sort((a, b) => {
    const aPriority = /skyline/i.test(`${a.id} ${a.name}`) ? 0 : 1;
    const bPriority = /skyline/i.test(`${b.id} ${b.name}`) ? 0 : 1;
    return aPriority - bPriority;
  });
  const concurrency = 4;
  let nextProductIndex = 0;
  const workers = Array.from(
    { length: Math.min(concurrency, prioritizedProducts.length) },
    async () => {
      while (true) {
        const productIndex = nextProductIndex++;
        if (productIndex >= prioritizedProducts.length) return;
        const product = prioritizedProducts[productIndex];
    console.log(`\n🔍 Checking: ${product.name}`);
    console.log(`   Pincode: ${product.pincode}`);
    if (product.targetPrice) {
      console.log(`   🎯 Target price: ≤₹${product.targetPrice}`);
    }
    
    const configuredPlatforms = Object.entries(product.urls)
      .filter(([_, url]) => url)
      .map(([platform]) => platform);
    
    if (configuredPlatforms.length === 0) {
      console.log('   ⚠️ No platform URLs configured, skipping');
      continue;
    }

    console.log(`   Platforms: ${configuredPlatforms.join(', ')}`);

    const results = await checkAllPlatforms(product);

    // Manual-only diagnostic: verify stock detection and ntfy delivery without
    // fabricating a restock transition or changing normal notification behavior.
    if (process.env.TEST_NTFY_ENABLED === 'true' && product.id === process.env.TEST_NTFY_PRODUCT_ID) {
      const testAvailable = results.filter(r => r.available);
      if (testAvailable.length > 0) {
        for (const available of testAvailable) {
          const details = [
            `Product: ${available.productName || product.name}`,
            `Store: ${available.platform.toUpperCase()}`,
            `Price: ${available.price !== undefined ? `₹${available.price.toLocaleString('en-IN')}` : 'Not detected'}`,
            `Pincode: ${product.pincode}`,
            'This is a TEST notification, not a restock alert.'
          ].join('\n');
          await sendNtfyMessage('🧪 Hot Wheels tracker test', details, product.urls[available.platform]);
          if (config.telegram.enabled) {
            await sendTelegramMessage({
              chat_id: config.telegram.chatId,
              text: `🧪 <b>HOT WHEELS TRACKER TEST</b>\\n\\n<b>${available.productName || product.name}</b>\\nStore: ${available.platform.toUpperCase()}\\nPrice: ${available.price !== undefined ? `₹${available.price.toLocaleString('en-IN')}` : 'Not detected'}\\n<a href="${product.urls[available.platform]}">OPEN PRODUCT</a>`,
              parse_mode: 'HTML',
            });
          }
        }
        console.log('🧪 Test notification attempted for in-stock test product');
      } else {
        console.log('🧪 Test mode: product was not detected in stock; no test notification sent');
      }
    }

    const previousResults = getPreviousResults(statusStore, product.id);
    
    // Check for restocks (out_of_stock -> in_stock)
    const restockAlert = formatStatusChangeAlert(previousResults, results, product.name, product.urls);
    if (restockAlert) {
      console.log(`   🚨 RESTOCK DETECTED!`);
      anyRestocked = true;
      if (product.notifyOnRestock) {
        for (const available of results.filter(r => r.available)) {
          const message = formatNtfyRestock([available], available.productName || product.name, product.pincode);
          await sendNtfyMessage(
            '🔥 Hot Wheels restock!',
            message,
            product.urls[available.platform]
          );
          const highlight = getHotWheelsHighlight(available.productName || product.name);
          if (highlight) {
            const collectorMessage = formatNtfyRestock(
              [available],
              available.productName || product.name,
              product.pincode
            );
            await sendNtfyMessage(
              `⭐ HOT WHEELS COLLECTOR ALERT: ${highlight}!`,
              collectorMessage,
              product.urls[available.platform]
            );
            if (config.telegram.enabled) {
              const productUrl = product.urls[available.platform];
              await sendTelegramMessage({
                chat_id: config.telegram.chatId,
                text: `⭐ <b>HOT WHEELS COLLECTOR ALERT: ${highlight}!</b>\\n\\n${collectorMessage.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')}${productUrl ? `\\n<a href="${productUrl.replace(/&/g, '&amp;').replace(/"/g, '&quot;')}">OPEN PRODUCT</a>` : ''}`,
                parse_mode: 'HTML',
              });
            }
          }
        }
      }
      if (config.telegram.enabled && product.notifyOnRestock) {
        await sendTelegramMessage({
          chat_id: config.telegram.chatId,
          text: restockAlert,
          parse_mode: 'HTML',
        });
        console.log('   📱 Telegram alert sent');
      }
    }

    // Check for price threshold alerts (in_stock AND price <= targetPrice)
    if (product.targetPrice) {
      const priceThresholdResults = results.filter(r => {
        if (!r.available || r.price === undefined || r.price > product.targetPrice!) return false;
        const previous = previousResults.find(p => p.platform === r.platform);
        return !previous || !previous.available || previous.price === undefined || previous.price > product.targetPrice!;
      });
      
      if (priceThresholdResults.length > 0) {
        anyPriceThresholdMet = true;
        console.log(`   🎯 PRICE THRESHOLD MET on ${priceThresholdResults.length} platform(s)!`);
        
        const priceAlert = formatPriceThresholdAlert(priceThresholdResults, product.name, product.targetPrice, product.urls);
        for (const available of priceThresholdResults) {
          const message = formatNtfyRestock([available], available.productName || product.name, product.pincode);
          await sendNtfyMessage(
            '💸 Hot Wheels price alert!',
            message,
            product.urls[available.platform]
          );
        }
        if (config.telegram.enabled) {
          await sendTelegramMessage({
            chat_id: config.telegram.chatId,
            text: priceAlert,
            parse_mode: 'HTML',
          });
          console.log('   📱 Price threshold alert sent');
        }
      }
    }

    // Check if any platform has stock
    const inStockResults = results.filter(r => r.available);
    if (inStockResults.length > 0) {
      anyInStock = true;
      console.log(`   ✅ IN STOCK on ${inStockResults.length} platform(s):`);
      for (const r of inStockResults) {
        console.log(`      ${r.platform}: ${r.price ? `₹${r.price}` : 'price unknown'}`);
      }
    } else {
      console.log(`   ❌ Out of stock everywhere`);
    }

    // Update status store
    const updatedStore = updateStatus(statusStore, product.id, product.name, results);
    Object.assign(statusStore, updatedStore);
      }
    }
  );
  await Promise.all(workers);

  // Save updated status
  saveStatus(statusStore);
  console.log('\n💾 Status saved');

  console.log('\n✅ Stock check complete!');
  
  // A detected restock or price alert is a successful stock-check run.
  // Notifications are sent directly through ntfy/Telegram; do not mark the CI job failed.
  if (anyRestocked || anyPriceThresholdMet) {
    console.log('🎉 ALERT TRIGGERED - notifications processed');
  }
  
  process.exit(0);
}

// Handle errors gracefully
main().catch(error => {
  console.error('❌ Fatal error:', error);
  process.exit(1);
});