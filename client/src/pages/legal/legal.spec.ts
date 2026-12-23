import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

const pages = readdirSync(__dirname).filter((name) => name.endsWith('.tsx'));
const text = (name: string) => readFileSync(join(__dirname, name), 'utf8');

// MONEY-12: remove the second test when payouts are live.
describe('legal pages', () => {
  it('show the day the wording changed, not today', () => {
    expect(pages.filter((name) => /new Date\(/.test(text(name)))).toEqual([]);
  });

  it('promise no payment schedule while there are no payouts', () => {
    const promise = /(issued|processed) monthly|\$10 USD|paiements sont effectués selon le calendrier/;
    expect(pages.filter((name) => promise.test(text(name)))).toEqual([]);
  });
});
