import React, { createContext, useContext, useState, useEffect, ReactNode } from 'react'
import {
  getSelectedCurrency,
  setSelectedCurrency,
  formatPrice as formatPriceIntl,
  convertPrice as convertPriceService,
  convertPriceSync as convertPriceSyncService,
  formatConvertedPrice as formatConvertedPriceService,
  detectAndApplyCountryCurrency,
} from '../services/currencyService'

export type CurrencyCode = 'INR' | 'USD' | 'EUR' | 'GBP' | 'JPY' | 'AUD' | 'CAD' | 'SGD' | 'AED' | 'SAR' | 'BRL' | 'PLN' | 'UAH'

export interface Currency {
  code: CurrencyCode
  symbol: string
  name: string
}

export const CURRENCIES: Record<CurrencyCode, Currency> = {
  INR: { code: 'INR', symbol: '₹', name: 'Indian Rupee' },
  USD: { code: 'USD', symbol: '$', name: 'US Dollar' },
  EUR: { code: 'EUR', symbol: '€', name: 'Euro' },
  GBP: { code: 'GBP', symbol: '£', name: 'British Pound' },
  JPY: { code: 'JPY', symbol: '¥', name: 'Japanese Yen' },
  AUD: { code: 'AUD', symbol: 'A$', name: 'Australian Dollar' },
  CAD: { code: 'CAD', symbol: 'C$', name: 'Canadian Dollar' },
  SGD: { code: 'SGD', symbol: 'S$', name: 'Singapore Dollar' },
  AED: { code: 'AED', symbol: 'د.إ', name: 'UAE Dirham' },
  SAR: { code: 'SAR', symbol: '﷼', name: 'Saudi Riyal' },
  BRL: { code: 'BRL', symbol: 'R$', name: 'Brazilian Real' },
  PLN: { code: 'PLN', symbol: 'zł', name: 'Polish Złoty' },
  UAH: { code: 'UAH', symbol: '₴', name: 'Ukrainian Hryvnia' },
}

interface CurrencyContextType {
  currency: CurrencyCode
  setCurrency: (currency: CurrencyCode) => void
  getCurrencyInfo: () => Currency
  formatPrice: (amount: number, targetCurrency?: string) => string
  convertPrice: (amount: number, targetCurrency?: string, fromCurrency?: string) => Promise<number>
  convertPriceSync: (amount: number, targetCurrency?: string, fromCurrency?: string) => number
  formatConvertedPrice: (amount: number, fromCurrency?: string, targetCurrency?: string) => string
}

const CurrencyContext = createContext<CurrencyContextType | undefined>(undefined)

export const useCurrency = () => {
  const context = useContext(CurrencyContext)
  if (!context) {
    throw new Error('useCurrency must be used within CurrencyProvider')
  }
  return context
}

interface CurrencyProviderProps {
  children: ReactNode
}

export const CurrencyProvider: React.FC<CurrencyProviderProps> = ({ children }) => {
  const getInitialCurrency = (): CurrencyCode => {
    if (typeof window !== 'undefined') {
      const selected = getSelectedCurrency() as CurrencyCode
      if (selected && CURRENCIES[selected]) return selected
    }
    return 'INR'
  }

  const [currency, setCurrencyState] = useState<CurrencyCode>(getInitialCurrency)

  // Auto-detect country & matching currency on mount if not explicitly chosen
  useEffect(() => {
    detectAndApplyCountryCurrency().then((detected) => {
      if (detected && CURRENCIES[detected as CurrencyCode]) {
        setCurrencyState(detected as CurrencyCode)
      }
    }).catch(() => {})
  }, [])

  useEffect(() => {
    if (typeof window !== 'undefined') {
      setSelectedCurrency(currency)
    }
  }, [currency])

  useEffect(() => {
    const handleCurrencyChange = (event: CustomEvent) => {
      const next = event?.detail?.currency as CurrencyCode
      if (next && CURRENCIES[next]) {
        setCurrencyState(next)
      }
    }
    window.addEventListener('currencyChanged', handleCurrencyChange as EventListener)
    return () => window.removeEventListener('currencyChanged', handleCurrencyChange as EventListener)
  }, [])

  const setCurrency = (newCurrency: CurrencyCode) => {
    if (CURRENCIES[newCurrency]) {
      setCurrencyState(newCurrency)
    }
  }

  const getCurrencyInfo = (): Currency => {
    return CURRENCIES[currency] || CURRENCIES.INR
  }

  const formatPrice = (amount: number, targetCurrency?: string): string => {
    return formatPriceIntl(amount, targetCurrency || currency)
  }

  const convertPrice = async (amount: number, targetCurrency?: string, fromCurrency?: string): Promise<number> => {
    return convertPriceService(amount, targetCurrency || currency, fromCurrency || 'USD')
  }

  const convertPriceSync = (amount: number, targetCurrency?: string, fromCurrency?: string): number => {
    return convertPriceSyncService(amount, targetCurrency || currency, fromCurrency || 'USD')
  }

  const formatConvertedPrice = (amount: number, fromCurrency?: string, targetCurrency?: string): string => {
    return formatConvertedPriceService(amount, fromCurrency || 'USD', targetCurrency || currency)
  }

  return (
    <CurrencyContext.Provider
      value={{
        currency,
        setCurrency,
        getCurrencyInfo,
        formatPrice,
        convertPrice,
        convertPriceSync,
        formatConvertedPrice,
      }}
    >
      {children}
    </CurrencyContext.Provider>
  )
}

