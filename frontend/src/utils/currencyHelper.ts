import { convertPriceSync } from '../services/currencyService'

export const convertCurrency = (
  amount: number,
  fromCurrency: string,
  toCurrency: string
): number => {
  return convertPriceSync(amount, toCurrency, fromCurrency)
}

export const convertPrice = (amountInINR: number, targetCurrency: string): number => {
  return convertCurrency(amountInINR, 'INR', targetCurrency)
}

