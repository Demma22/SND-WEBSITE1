// Only send the display currency to the browser. Never cache it across visitors.
const currencies = new Map();
for (const [currency, countries] of Object.entries({
  UGX: 'UG', KES: 'KE', ZAR: 'ZA', NGN: 'NG', GBP: 'GB GG IM JE',
  AUD: 'AU CX CC NF KI NR TV', CAD: 'CA', CHF: 'CH LI', SEK: 'SE',
  AED: 'AE', JPY: 'JP', INR: 'IN',
  EUR: 'AT BE BG HR CY EE FI FR DE GR IE IT LV LT LU MT NL PT SK SI ES AD MC SM VA ME XK AX BL GF GP MF MQ RE YT',
})) {
  for (const country of countries.split(' ')) currencies.set(country, currency);
}

export default function handler(req, res) {
  res.setHeader('Cache-Control', 'private, no-store');
  const country = req.headers['x-vercel-ip-country'];
  return res.status(200).json({ currency: currencies.get(country) ?? 'USD' });
}
