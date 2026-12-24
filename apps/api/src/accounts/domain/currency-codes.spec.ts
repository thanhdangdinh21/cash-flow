import { CURRENCIES } from '@repo/shared/currencies';
import { CURRENCY_CODES } from './currency-codes';

it('accepts exactly the currencies the apps offer', () => {
  expect([...CURRENCY_CODES]).toEqual(CURRENCIES.map((c) => c.code));
});
