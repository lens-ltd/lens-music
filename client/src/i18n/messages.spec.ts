import { describe, expect, it } from 'vitest';
import { messages } from './messages';

const placeholders = (value: string) =>
  [...value.matchAll(/\{([a-zA-Z][a-zA-Z0-9]*)\}/g)]
    .map((match) => match[1])
    .sort();

describe('translation catalog', () => {
  const englishKeys = Object.keys(messages.en).sort();

  it('has exactly the same French and English keys', () => {
    expect(Object.keys(messages.fr).sort()).toEqual(englishKeys);
  });

  it.each(['en', 'fr'] as const)('%s has no empty translations', (language) => {
    expect(
      Object.entries(messages[language]).filter(([, value]) => !value.trim()),
    ).toEqual([]);
  });

  it('preserves every interpolation variable in French', () => {
    expect(
      englishKeys.filter(
        (key) =>
          placeholders(messages.en[key]).join(',') !==
          placeholders(messages.fr[key]).join(','),
      ),
    ).toEqual([]);
  });
});

