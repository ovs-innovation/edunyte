import { getExchangeRates, convertCurrency as convertCurrencyService } from '../services/exchangeRateService.js';

/**
 * GET /api/exchange-rates
 * Returns cached exchange rates from Redis
 */
export const getExchangeRatesController = async (req, res, next) => {
  try {
    const { forceRefresh } = req.query;
    const ratesData = await getExchangeRates(forceRefresh === 'true');

    res.json({
      success: true,
      baseCurrency: ratesData.base,
      rates: ratesData.rates,
      timestamp: ratesData.timestamp,
      cacheAge: ratesData.cacheAge,
      isStale: ratesData.isStale,
    });
  } catch (err) {
    next(err);
  }
};

/**
 * POST /api/currency/convert
 * Convert amount from one currency to another
 */
export const convertCurrency = async (req, res, next) => {
  try {
    const { amount, fromCurrency, toCurrency } = req.body;

    if (!amount || typeof amount !== 'number') {
      return res.status(400).json({
        success: false,
        message: 'Amount is required and must be a number',
      });
    }

    if (!fromCurrency || !toCurrency) {
      return res.status(400).json({
        success: false,
        message: 'fromCurrency and toCurrency are required',
      });
    }

    const convertedAmount = await convertCurrencyService(amount, fromCurrency.toUpperCase(), toCurrency.toUpperCase());

    res.json({
      success: true,
      originalAmount: amount,
      convertedAmount,
      fromCurrency: fromCurrency.toUpperCase(),
      toCurrency: toCurrency.toUpperCase(),
    });
  } catch (err) {
    next(err);
  }
};

const COUNTRY_TO_CURRENCY = {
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
  // Eurozone countries
  DE: 'EUR', FR: 'EUR', IT: 'EUR', ES: 'EUR', NL: 'EUR', BE: 'EUR',
  PT: 'EUR', GR: 'EUR', AT: 'EUR', IE: 'EUR', FI: 'EUR', SK: 'EUR',
  EE: 'EUR', LV: 'EUR', LT: 'EUR', SI: 'EUR', CY: 'EUR', MT: 'EUR',
  LU: 'EUR', HR: 'EUR', CH: 'EUR', SE: 'EUR', NO: 'EUR', DK: 'EUR',
};

/**
 * GET /api/currency/detect-country
 * Detect user's country from CDN/proxy headers and return matching currency
 */
export const detectCountryController = async (req, res, next) => {
  try {
    let countryCode = (
      req.headers['cf-ipcountry'] ||
      req.headers['x-country-code'] ||
      req.headers['x-geoip-country'] ||
      req.headers['cloudfront-viewer-country'] ||
      ''
    ).toString().toUpperCase().trim();

    if (!countryCode && req.query.country) {
      countryCode = req.query.country.toString().toUpperCase().trim();
    }

    const currency = COUNTRY_TO_CURRENCY[countryCode] || (countryCode ? 'USD' : 'INR');

    res.json({
      success: true,
      countryCode: countryCode || null,
      currency,
    });
  } catch (err) {
    next(err);
  }
};


