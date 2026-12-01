import { useCurrency } from '../contexts/CurrencyContext'
import { convertPriceSync } from '../services/currencyService'

export const usePriceFormatter = () => {
  const { currency, formatPrice } = useCurrency()

  const formatPriceWithConversion = (price: number, fromCurrency = 'INR'): string => {
    if (!price || price === 0) {
      return formatPrice(0)
    }
    const convertedPrice = convertPriceSync(price, currency, fromCurrency)
    return formatPrice(convertedPrice)
  }

  const formatPriceDirect = (price: number): string => {
    return formatPrice(price || 0)
  }

  const getConvertedPrice = (price: number, fromCurrency = 'INR'): number => {
    if (!price || price === 0) {
      return 0
    }
    return convertPriceSync(price, currency, fromCurrency)
  }

  return {
    formatPriceWithConversion,
    formatPriceDirect,
    getConvertedPrice,
    currency,
  }
}

