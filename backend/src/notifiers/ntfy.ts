import { StockResult } from '../platforms/base';

const topic = process.env.NTFY_TOPIC || '';

export async function sendNtfyMessage(
  title: string,
  message: string,
  clickUrl?: string,
  imageUrl?: string
): Promise<boolean> {
  if (!topic) {
    console.log('ntfy topic not configured, skipping iPhone notification');
    return false;
  }

  try {
    const headers: Record<string, string> = {
      'Title': title,
      'Priority': 'urgent',
      'Tags': 'hot_wheels,rotating_light',
    };
    if (clickUrl) headers['Click'] = clickUrl;
    // ntfy downloads this public product image and previews it in supported iOS app versions.
    if (imageUrl && /^https:\/\//i.test(imageUrl)) headers['Attach'] = imageUrl;

    const response = await fetch(`https://ntfy.sh/${encodeURIComponent(topic)}`, {
      method: 'POST',
      headers,
      body: message,
    });
    if (!response.ok) {
      console.error('ntfy error:', response.status, response.statusText);
      return false;
    }
    console.log('📲 iPhone push notification sent via ntfy');
    return true;
  } catch (error) {
    console.error('Failed to send ntfy notification:', error);
    return false;
  }
}

export function formatNtfyRestock(results: StockResult[], productName: string, pincode: string): string {
  const lines = results.filter(r => r.available).map(r =>
    `${r.platform.toUpperCase()}${r.price !== undefined ? ` — ₹${r.price.toLocaleString('en-IN')}` : ''}`
  );
  return `${productName} is back in stock!\n\n${lines.join('\n')}\n\nPincode: ${pincode}`;
}
