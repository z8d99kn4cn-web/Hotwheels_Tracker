import * as fs from 'fs';
import * as path from 'path';

export interface ProductConfig {
  id: string;
  name: string;
  pincode: string;
  urls: {
    blinkit?: string;
    zepto?: string;
    firstcry?: string;
    amazon?: string;
    flipkart?: string;
  };
  checkIntervalMinutes: number;
  notifyOnRestock: boolean;
  targetPrice?: number;  // Alert only when price <= this value
}

export interface TelegramConfig {
  botToken: string;
  chatId: string;
  enabled: boolean;
}

export interface Config {
  products: ProductConfig[];
  telegram: TelegramConfig;
  defaultPincode: string;
  userAgent: string;
  requestTimeout: number;
  maxRetries: number;
}

const CONFIG_PATH = path.join(__dirname, '..', 'storage', 'config.json');
const DEFAULT_CONFIG: Config = {
  products: [
    {
      id: 'blinkit-1494358',
      name: 'Hot Wheels (Blinkit 1494358)',
      pincode: '560064',
      urls: { blinkit: 'https://blinkit.com/prn/x/prid/1494358' },
      checkIntervalMinutes: 10,
      notifyOnRestock: true,
    },
    {
      id: 'blinkit-1494275',
      name: 'Hot Wheels (Blinkit 1494275)',
      pincode: '560064',
      urls: { blinkit: 'https://blinkit.com/prn/x/prid/1494275' },
      checkIntervalMinutes: 10,
      notifyOnRestock: true,
    },
    {
      id: 'blinkit-1454828',
      name: 'Hot Wheels (Blinkit 1454828)',
      pincode: '560064',
      urls: { blinkit: 'https://blinkit.com/prn/x/prid/1454828' },
      checkIntervalMinutes: 10,
      notifyOnRestock: true,
    },
    {
      id: 'blinkit-1494391',
      name: 'Hot Wheels Nissan Skyline GT-R Die Cast Car',
      pincode: '560064',
      urls: { blinkit: 'https://blinkit.com/prn/x/prid/1494391' },
      checkIntervalMinutes: 5,
      notifyOnRestock: true,
    },
    {
      id: 'blinkit-773354',
      name: 'Hot Wheels (Blinkit 773354)',
      pincode: '560064',
      urls: { blinkit: 'https://blinkit.com/prn/x/prid/773354' },
      checkIntervalMinutes: 10,
      notifyOnRestock: true,
    },
    {
      id: 'blinkit-1454883',
      name: 'Hot Wheels (Blinkit 1454883)',
      pincode: '560064',
      urls: { blinkit: 'https://blinkit.com/prn/x/prid/1454883' },
      checkIntervalMinutes: 10,
      notifyOnRestock: true,
    },
    {
      id: 'blinkit-1404184',
      name: 'Hot Wheels (Blinkit 1404184)',
      pincode: '560064',
      urls: { blinkit: 'https://blinkit.com/prn/x/prid/1404184' },
      checkIntervalMinutes: 10,
      notifyOnRestock: true,
    },
    {
      id: 'blinkit-1441135',
      name: 'Hot Wheels (Blinkit 1441135)',
      pincode: '560064',
      urls: { blinkit: 'https://blinkit.com/prn/x/prid/1441135' },
      checkIntervalMinutes: 10,
      notifyOnRestock: true,
    },
    {
      id: 'zepto-supra-x1631',
      name: 'Hot Wheels Fast & Furious Toyota Supra X1631',
      pincode: '560064',
      urls: { zepto: 'https://www.zepto.com/pn/hot-wheels-fast-furious-toyota-supra-x1631-164-scale-die-cast-toy-car-with-elevated-deco-execution/pvid/09e71825-0fd9-4165-9c22-810bb44739c8?marketplaceType=SUPER_SAVER' },
      checkIntervalMinutes: 10,
      notifyOnRestock: true,
    },
    {
      id: 'zepto-supra-premium',
      name: 'Hot Wheels Toyota Supra Premium Fast & Furious',
      pincode: '560064',
      urls: { zepto: 'https://www.zepto.com/pn/hot-wheels-toyota-supra-premium-fast-furious-164-scale-die-cast-car-for-collectors/pvid/1870ce56-d9b7-429d-8924-4f6f427f9e60?marketplaceType=SUPER_SAVER' },
      checkIntervalMinutes: 10,
      notifyOnRestock: true,
    },
    {
      id: 'firstcry-ferrari-308-gts',
      name: 'Hot Wheels Ferrari 308 GTS',
      pincode: '560064',
      urls: { firstcry: 'https://www.firstcry.com/hot-wheels/hot-wheels-ferrari-308-gts-die-cast-carferrari-series-33-250-red/25052440/product-detail' },
      checkIntervalMinutes: 10,
      notifyOnRestock: true,
    },
    {
      id: 'firstcry-mclaren-f1-25045642',
      name: 'Hot Wheels McLaren F1 (HW Fan Driven, Royal Blue)',
      pincode: '560064',
      urls: { firstcry: 'https://www.firstcry.com/hot-wheels/hot-wheels-mclaren-f1-hw-fan-driven-series-die-cast-mode-royal-blue/25045642/product-detail' },
      checkIntervalMinutes: 5,
      notifyOnRestock: true,
    },
    {
      id: 'firstcry-porsche-911-turbo-cabriolet',
      name: 'Hot Wheels Porsche 911 Turbo Cabriolet',
      pincode: '560064',
      urls: { firstcry: 'https://www.firstcry.com/hot-wheels/hot-wheels-porsche-911-turbo-cabriolet-die-cast-car-silver-with-black/25045680/product-detail?ref=wishlink' },
      checkIntervalMinutes: 10,
      notifyOnRestock: true,
    },
    {
      id: 'firstcry-ford-gt40',
      name: 'Hot Wheels Ford GT40',
      pincode: '560064',
      urls: { firstcry: 'https://www.firstcry.com/hot-wheels/hot-wheels-ford-gt40-die-cast-car-mid-engines-series-21-250-black/25052763/product-detail' },
      checkIntervalMinutes: 10,
      notifyOnRestock: true,
    },
    {
      id: 'firstcry-bmw-m4-gt3-25053204',
      name: 'Hot Wheels BMW M4 GT3 (HW Starting Grid #73/250)',
      pincode: '560064',
      urls: { firstcry: 'https://www.firstcry.com/hot-wheels/hot-wheels-bmw-m4-gt3-die-cast-car-hw-starting-grid-%2373-250-black/25053204/product-detail' },
      checkIntervalMinutes: 5,
      notifyOnRestock: true,
    },
    {
      id: 'firstcry-ford-maverick-custom-25045681',
      name: "Hot Wheels '22 Ford Maverick Custom (Maroon)",
      pincode: '560064',
      urls: { firstcry: 'https://www.firstcry.com/hot-wheels/hot-wheels-22-ford-maverick-custom-personnalise-die-cast-car-maroon/25045681/product-detail' },
      checkIntervalMinutes: 10,
      notifyOnRestock: true,
    },
    {
      id: 'firstcry-batmobile-test',
      name: 'Hot Wheels Batmobile Batman Series (Test)',
      pincode: '560064',
      urls: { firstcry: 'https://www.firstcry.com/hot-wheels/hot-wheels-batmobile-batman-series-die-cast-model-purple/25045654/product-detail' },
      checkIntervalMinutes: 10,
      notifyOnRestock: true,
    },
  ],
  telegram: {
    botToken: '', // ADD YOUR TELEGRAM BOT TOKEN HERE
    chatId: '',   // ADD YOUR CHAT ID HERE
    enabled: false,
  },
  defaultPincode: '110001',
  userAgent: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36',
  requestTimeout: 15000,
  maxRetries: 2,
};

function applyEnvironmentConfig(loaded: Config): Config {
  const botToken = process.env.TELEGRAM_BOT_TOKEN || loaded.telegram?.botToken || '';
  const chatId = process.env.TELEGRAM_CHAT_ID || loaded.telegram?.chatId || '';
  loaded.telegram = {
    ...(loaded.telegram || DEFAULT_CONFIG.telegram),
    botToken,
    chatId,
    enabled: Boolean(botToken && chatId),
  };

  const pincode = process.env.HOTWHEELS_PINCODE;
  if (pincode) {
    loaded.defaultPincode = pincode;
    loaded.products = loaded.products.map(product => ({ ...product, pincode }));
  }
  return loaded;
}

export function loadConfig(): Config {
  try {
    if (fs.existsSync(CONFIG_PATH)) {
      const fileConfig = JSON.parse(fs.readFileSync(CONFIG_PATH, 'utf-8'));
      const loaded = { ...DEFAULT_CONFIG, ...fileConfig } as Config;
      return applyEnvironmentConfig(loaded);
    }
  } catch (error) {
    console.warn('Failed to load config, using defaults:', error);
  }
  return applyEnvironmentConfig(DEFAULT_CONFIG);
}

export function saveConfig(config: Config): void {
  try {
    fs.writeFileSync(CONFIG_PATH, JSON.stringify(config, null, 2));
  } catch (error) {
    console.error('Failed to save config:', error);
  }
}

export const config = loadConfig();