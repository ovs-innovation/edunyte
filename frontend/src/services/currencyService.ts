/**
 * Currency Service
 * Handles currency conversion and formatting for the frontend
 */

const API_BASE_URL = import.meta.env.VITE_API_BASE_URL || '/api';
const CURRENCY_STORAGE_KEY = 'selected_currency';
const RATES_STORAGE_KEY = 'exchange_rates_cache';
const RATES_CACHE_DURATION = 6 * 60 * 60 * 1000; // 6 hours

export interface ExchangeRates {
  base: string;
  rates: Record<string, number>;
  timestamp?: number;
  cacheAge?: number;
  isStale?: boolean;
}

export interface CurrencyInfo {
  code: string;
  name: string;
  symbol: string;
  locale: string;
}

export const SUPPORTED_CURRENCIES: CurrencyInfo[] = [
  { code: 'INR', name: 'Indian Rupee', symbol: '₹', locale: 'en-IN' },
  { code: 'USD', name: 'US Dollar', symbol: '$', locale: 'en-US' },
  { code: 'EUR', name: 'Euro', symbol: '€', locale: 'en-IE' },
  { code: 'GBP', name: 'British Pound', symbol: '£', locale: 'en-GB' },
  { code: 'JPY', name: 'Japanese Yen', symbol: '¥', locale: 'ja-JP' },
  { code: 'AUD', name: 'Australian Dollar', symbol: 'A$', locale: 'en-AU' },
  { code: 'CAD', name: 'Canadian Dollar', symbol: 'C$', locale: 'en-CA' },
  { code: 'SGD', name: 'Singapore Dollar', symbol: 'S$', locale: 'en-SG' },
  { code: 'AED', name: 'UAE Dirham', symbol: 'د.إ', locale: 'ar-AE' },
  { code: 'SAR', name: 'Saudi Riyal', symbol: '﷼', locale: 'ar-SA' },
  { code: 'BRL', name: 'Brazilian Real', symbol: 'R$', locale: 'pt-BR' },
  { code: 'PLN', name: 'Polish Złoty', symbol: 'zł', locale: 'pl-PL' },
  { code: 'UAH', name: 'Ukrainian Hryvnia', symbol: '₴', locale: 'uk-UA' },
];

export const FALLBACK_USD_RATES: Record<string, number> = {
  USD: 1,
  INR: 86.5,
  EUR: 0.92,
  GBP: 0.79,
  JPY: 154.0,
  AUD: 1.55,
  CAD: 1.40,
  SGD: 1.34,
  AED: 3.67,
  SAR: 3.75,
  BRL: 5.80,
  PLN: 4.05,
  UAH: 41.5,
};

export const COUNTRY_TO_CURRENCY: Record<string, string> = {
  IN: 'INR',
  US: 'USD',
  GB: 'GBP',
  CA: 'CAD',
  AU: 'AUD',
  NZ: 'AUD',
  AE: 'AED',
  SA: 'SAR',
  SG: 'SGD',
  JP: 'JPY',
  BR: 'BRL',
  PL: 'PLN',
  UA: 'UAH',
  DE: 'EUR', FR: 'EUR', IT: 'EUR', ES: 'EUR', NL: 'EUR', BE: 'EUR',
  PT: 'EUR', GR: 'EUR', AT: 'EUR', IE: 'EUR', FI: 'EUR', SK: 'EUR',
  EE: 'EUR', LV: 'EUR', LT: 'EUR', SI: 'EUR', CY: 'EUR', MT: 'EUR',
  LU: 'EUR', HR: 'EUR', CH: 'EUR', SE: 'EUR', NO: 'EUR', DK: 'EUR',
};

const DEFAULT_CURRENCY = 'INR';

/**
 * Detect local currency based on browser timezone and locale
 */
export const detectLocalCurrency = (): string => {
  if (typeof window === 'undefined') return 'USD';

  // 1. Timezone detection
  try {
    const tz = Intl.DateTimeFormat().resolvedOptions().timeZone || '';
    if (tz.includes('Kolkata') || tz.includes('Calcutta')) return 'INR';
    if (tz.startsWith('Europe/London')) return 'GBP';
    if (tz.startsWith('Asia/Dubai')) return 'AED';
    if (tz.startsWith('Asia/Riyadh')) return 'SAR';
    if (tz.startsWith('Asia/Singapore')) return 'SGD';
    if (tz.startsWith('Asia/Tokyo')) return 'JPY';
    if (tz.startsWith('America/Sao_Paulo')) return 'BRL';
    if (tz.startsWith('Europe/Warsaw')) return 'PLN';
    if (tz.startsWith('Europe/Kiev') || tz.startsWith('Europe/Kyiv')) return 'UAH';
    if (
      tz.startsWith('America/Toronto') ||
      tz.startsWith('America/Vancouver') ||
      tz.startsWith('America/Montreal') ||
      tz.startsWith('America/Edmonton') ||
      tz.startsWith('America/Winnipeg') ||
      tz.startsWith('America/Halifax')
    ) return 'CAD';
    if (tz.startsWith('Australia/')) return 'AUD';
    if (tz.startsWith('Europe/')) return 'EUR';
    if (tz.startsWith('America/')) return 'USD';
  } catch {
    // ignore
  }

  // 2. Locale detection
  try {
    const lang = (navigator.languages && navigator.languages[0]) || navigator.language || '';
    const upper = lang.toUpperCase();
    if (upper.includes('-IN') || upper === 'HI' || upper === 'MR' || upper === 'TA' || upper === 'TE') return 'INR';
    if (upper.includes('-GB')) return 'GBP';
    if (upper.includes('-US')) return 'USD';
    if (upper.includes('-CA')) return 'CAD';
    if (upper.includes('-AU')) return 'AUD';
    if (upper.includes('-AE')) return 'AED';
    if (upper.includes('-SA')) return 'SAR';
    if (upper.includes('-SG')) return 'SGD';
    if (upper.includes('-JP') || upper === 'JA') return 'JPY';
    if (upper.includes('-BR') || upper === 'PT') return 'BRL';
    if (upper.includes('-PL') || upper === 'PL') return 'PLN';
    if (upper.includes('-UA') || upper === 'UK') return 'UAH';
    if (['DE', 'FR', 'ES', 'IT', 'NL'].some(l => upper.startsWith(l))) return 'EUR';
  } catch {
    // ignore
  }

  return 'USD';
};

/**
 * Get selected currency from localStorage, or auto-detect based on country
 */
export const getSelectedCurrency = (): string => {
  if (typeof window === 'undefined') return DEFAULT_CURRENCY;
  
  const stored = localStorage.getItem(CURRENCY_STORAGE_KEY);
  if (stored && SUPPORTED_CURRENCIES.find(c => c.code === stored)) {
    return stored;
  }

  // Auto-detect if not set
  const detected = detectLocalCurrency();
  if (detected && SUPPORTED_CURRENCIES.find(c => c.code === detected)) {
    return detected;
  }

  return DEFAULT_CURRENCY;
};

/**
 * Set selected currency in localStorage
 */
export const setSelectedCurrency = (currency: string, isManual = true): void => {
  if (typeof window === 'undefined') return;
  
  if (SUPPORTED_CURRENCIES.find(c => c.code === currency)) {
    localStorage.setItem(CURRENCY_STORAGE_KEY, currency);
    if (isManual) {
      localStorage.setItem('user_manual_currency', 'true');
    }
    // Dispatch custom event for currency change
    window.dispatchEvent(new CustomEvent('currencyChanged', { detail: { currency } }));
  }
};

/**
 * Detect country via backend headers / IP and apply if student hasn't manually set currency
 */
export const detectAndApplyCountryCurrency = async (): Promise<string> => {
  if (typeof window === 'undefined') return 'USD';

  const isManual = localStorage.getItem('user_manual_currency');
  if (isManual === 'true') {
    return getSelectedCurrency();
  }

  // First apply instant local detection
  const localCur = detectLocalCurrency();
  const current = localStorage.getItem(CURRENCY_STORAGE_KEY);
  if (!current && localCur) {
    setSelectedCurrency(localCur, false);
  }

  // Then verify with backend geo headers
  try {
    const res = await fetch(`${API_BASE_URL}/currency/detect-country`);
    if (res.ok) {
      const data = await res.json();
      if (data.success && data.currency && SUPPORTED_CURRENCIES.find(c => c.code === data.currency)) {
        if (data.currency !== getSelectedCurrency()) {
          setSelectedCurrency(data.currency, false);
          return data.currency;
        }
      }
    }
  } catch {
    // Fall back to local detection
  }

  return getSelectedCurrency();
};

/**
 * Get currency info
 */
export const getCurrencyInfo = (currencyCode: string): CurrencyInfo => {
  return SUPPORTED_CURRENCIES.find(c => c.code === currencyCode) || SUPPORTED_CURRENCIES[0];
};

/**
 * Fetch exchange rates from API
 */
export const fetchExchangeRates = async (forceRefresh = false): Promise<ExchangeRates> => {
  try {
    const url = `${API_BASE_URL}/currency/exchange-rates${forceRefresh ? '?forceRefresh=true' : ''}`;
    const response = await fetch(url);
    
    if (!response.ok) {
      throw new Error(`Failed to fetch exchange rates: ${response.statusText}`);
    }
    
    const data = await response.json();
    
    if (!data.success) {
      throw new Error('API returned unsuccessful response');
    }
    
    // Cache the rates
    if (typeof window !== 'undefined') {
      localStorage.setItem(RATES_STORAGE_KEY, JSON.stringify({
        ...data,
        cachedAt: Date.now(),
      }));
    }
    
    return {
      base: data.baseCurrency,
      rates: data.rates,
      timestamp: data.timestamp,
      cacheAge: data.cacheAge,
      isStale: data.isStale,
    };
  } catch (error) {
    console.error('Error fetching exchange rates:', error);
    
    // Try to return cached rates as fallback
    const cached = getCachedExchangeRates();
    if (cached) {
      console.warn('Using cached exchange rates due to fetch failure');
      return cached;
    }
    
    throw error;
  }
};

/**
 * Get cached exchange rates from localStorage
 */
export const getCachedExchangeRates = (): ExchangeRates | null => {
  if (typeof window === 'undefined') return null;
  
  try {
    const cached = localStorage.getItem(RATES_STORAGE_KEY);
    if (!cached) return null;
    
    const data = JSON.parse(cached);
    const cacheAge = Date.now() - (data.cachedAt || 0);
    
    // Return cached data if still valid
    if (cacheAge < RATES_CACHE_DURATION) {
      return {
        base: data.baseCurrency,
        rates: data.rates,
        timestamp: data.timestamp,
        cacheAge,
        isStale: false,
      };
    }
    
    return {
      base: data.baseCurrency,
      rates: data.rates,
      timestamp: data.timestamp,
      cacheAge,
      isStale: true,
    };
  } catch (error) {
    console.error('Error reading cached exchange rates:', error);
    return null;
  }
};

/**
 * Get exchange rates (from cache or fetch)
 */
export const getExchangeRates = async (forceRefresh = false): Promise<ExchangeRates> => {
  // Try cache first if not forcing refresh
  if (!forceRefresh) {
    const cached = getCachedExchangeRates();
    if (cached && !cached.isStale) {
      return cached;
    }
  }
  
  // Fetch fresh rates
  return await fetchExchangeRates(forceRefresh);
};

/**
 * Convert price from any currency to target currency
 */
export const convertPrice = async (
  amount: number,
  targetCurrency: string = getSelectedCurrency(),
  fromCurrency: string = 'USD'
): Promise<number> => {
  if (!amount || amount === 0) return 0;
  const toCurr = (targetCurrency || 'USD').toUpperCase();
  const fromCurr = (fromCurrency || 'USD').toUpperCase();
  if (fromCurr === toCurr) {
    return amount;
  }

  let rates: Record<string, number> = FALLBACK_USD_RATES;
  try {
    const fetched = await getExchangeRates();
    if (fetched?.rates) {
      rates = { ...FALLBACK_USD_RATES, ...fetched.rates };
    }
  } catch (err) {
    console.warn(`Failed to fetch dynamic exchange rates, using fallback`, err);
  }

  const fromRate = rates[fromCurr] || 1;
  const toRate = rates[toCurr] || 1;

  const amountInUSD = fromCurr === 'USD' ? amount : amount / fromRate;
  const finalConverted = toCurr === 'USD' ? amountInUSD : amountInUSD * toRate;

  return parseFloat(finalConverted.toFixed(2));
};

/**
 * Synchronous currency conversion (using cached or fallback rates)
 * Enables instant, flicker-free rendering of converted course prices
 */
export const convertPriceSync = (
  amount: number,
  targetCurrency: string = getSelectedCurrency(),
  fromCurrency: string = 'USD'
): number => {
  if (!amount || amount === 0) return 0;
  const toCurr = (targetCurrency || 'USD').toUpperCase();
  const fromCurr = (fromCurrency || 'USD').toUpperCase();
  if (fromCurr === toCurr) {
    return amount;
  }

  const cached = getCachedExchangeRates();
  const rates: Record<string, number> = {
    ...FALLBACK_USD_RATES,
    ...(cached?.rates || {}),
  };

  const fromRate = rates[fromCurr] || 1;
  const toRate = rates[toCurr] || 1;

  const amountInUSD = fromCurr === 'USD' ? amount : amount / fromRate;
  const finalConverted = toCurr === 'USD' ? amountInUSD : amountInUSD * toRate;

  return parseFloat(finalConverted.toFixed(2));
};

/**
 * Synchronous price conversion and localized formatting in one call
 */
export const formatConvertedPrice = (
  amount: number,
  fromCurrency: string = 'USD',
  targetCurrency: string = getSelectedCurrency()
): string => {
  const converted = convertPriceSync(amount, targetCurrency, fromCurrency);
  return formatPrice(converted, targetCurrency);
};

/**
 * Format price with currency symbol using Intl.NumberFormat
 */
export const formatPrice = (amount: number, currency: string = getSelectedCurrency()): string => {
  const currencyInfo = getCurrencyInfo(currency);
  
  try {
    const formatter = new Intl.NumberFormat(currencyInfo.locale, {
      style: 'currency',
      currency: currency,
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    });
    
    return formatter.format(amount);
  } catch (error) {
    // Fallback formatting
    return `${currencyInfo.symbol}${amount.toFixed(2)}`;
  }
};

/**
 * Format price with custom options
 */
export const formatPriceCustom = (
  amount: number,
  currency: string = getSelectedCurrency(),
  options?: Intl.NumberFormatOptions
): string => {
  const currencyInfo = getCurrencyInfo(currency);
  
  try {
    const formatter = new Intl.NumberFormat(currencyInfo.locale, {
      style: 'currency',
      currency: currency,
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
      ...options,
    });
    
    return formatter.format(amount);
  } catch (error) {
    // Fallback formatting
    return `${currencyInfo.symbol}${amount.toFixed(2)}`;
  }
};

/**
 * Convert and format price in one call
 */
export const convertAndFormatPrice = async (
  amount: number,
  targetCurrency: string = getSelectedCurrency(),
  fromCurrency: string = 'USD'
): Promise<string> => {
  const convertedAmount = await convertPrice(amount, targetCurrency, fromCurrency);
  return formatPrice(convertedAmount, targetCurrency);
};
