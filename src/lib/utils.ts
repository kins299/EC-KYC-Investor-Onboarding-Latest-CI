import { clsx, type ClassValue } from 'clsx';
import { twMerge } from 'tailwind-merge';

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

export function getCurrencySymbol() {
  try {
    const locale = Intl.DateTimeFormat().resolvedOptions().locale;
    const region = locale.split('-')[1]?.toUpperCase() || '';
    const regionMapping: Record<string, string> = {
      'IN': 'INR', 'GB': 'GBP', 'EU': 'EUR', 'DE': 'EUR', 'FR': 'EUR',
      'IT': 'EUR', 'ES': 'EUR', 'JP': 'JPY', 'CN': 'CNY', 'CA': 'CAD',
      'AU': 'AUD', 'SG': 'SGD', 'AE': 'AED',
    };
    
    let currency = 'USD';
    if (region && regionMapping[region]) {
      currency = regionMapping[region];
    } else if (['de', 'fr', 'it', 'es', 'nl', 'be', 'pt'].some(l => locale.startsWith(l))) {
      currency = 'EUR';
    }

    return new Intl.NumberFormat(locale, {
      style: 'currency',
      currency: currency,
    }).formatToParts(1).find(p => p.type === 'currency')?.value || '$';
  } catch {
    return '$';
  }
}

export function formatCurrency(amount: number) {
  try {
    const locale = Intl.DateTimeFormat().resolvedOptions().locale;
    
    // Guess currency from locale for a "Location Specific" feel
    // This maps general regions to their primary currency
    let guessedCurrency = 'USD';
    const region = locale.split('-')[1]?.toUpperCase() || '';
    
    const regionMapping: Record<string, string> = {
      'IN': 'INR',
      'GB': 'GBP',
      'EU': 'EUR',
      'DE': 'EUR',
      'FR': 'EUR',
      'IT': 'EUR',
      'ES': 'EUR',
      'JP': 'JPY',
      'CN': 'CNY',
      'CA': 'CAD',
      'AU': 'AUD',
      'SG': 'SGD',
      'AE': 'AED',
    };

    if (region && regionMapping[region]) {
      guessedCurrency = regionMapping[region];
    } else if (['de', 'fr', 'it', 'es', 'nl', 'be', 'pt'].some(l => locale.startsWith(l))) {
      guessedCurrency = 'EUR';
    }

    return new Intl.NumberFormat(locale, {
      style: 'currency',
      currency: guessedCurrency,
      maximumFractionDigits: 0,
    }).format(amount);
  } catch (error) {
    return new Intl.NumberFormat('en-US', {
      style: 'currency',
      currency: 'USD',
      maximumFractionDigits: 0,
    }).format(amount);
  }
}
