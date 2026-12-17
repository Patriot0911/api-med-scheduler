import { validateSync } from 'class-validator';
import { IsSafeHttpsUrl, MAX_URL_LENGTH, toSafeHttpsHref } from './safe-https-url.validator';

class UrlHolder {
  @IsSafeHttpsUrl()
  url: unknown;
}

const isValid = (url: unknown): boolean => {
  const holder = new UrlHolder();
  holder.url = url;
  return validateSync(holder).length === 0;
};

describe('IsSafeHttpsUrl', () => {
  it.each([
    'javascript:alert(1)',
    'data:text/html,<b>x</b>',
    'http://example.com/',
    'ftp://example.com/',
    'https://user@example.com/',
    'https://user:pass@example.com/',
    'https://:pass@example.com/',
    'https://example.com\\@other.com/',
    'https:\\\\example.com/',
    'https://exa\tmple.com/',
    'https://example.com/\npath',
    'https://example.com/a b',
    ' https://example.com/',
    'https://example.com/\u0000',
    'https://example.com/\u0001',
    'https://example.com/\u007F',
    'https://',
    'example.com',
    '',
    42,
    null,
    undefined,
  ])('rejects %p', (url) => {
    expect(isValid(url)).toBe(false);
    expect(toSafeHttpsHref(url)).toBeNull();
  });

  it.each([
    ['https://example.com', 'https://example.com/',],
    ['https://example.com:8443/path', 'https://example.com:8443/path',],
    ['https://example.com/path?q=1&b=two#section', 'https://example.com/path?q=1&b=two#section',],
    ['https://127.0.0.1/', 'https://127.0.0.1/',],
    ['https://localhost:3000/', 'https://localhost:3000/',],
    ['HTTPS://Example.COM/A', 'https://example.com/A',],
  ])('accepts %p as %p', (url, href) => {
    expect(isValid(url)).toBe(true);
    expect(toSafeHttpsHref(url)).toBe(href);
  });

  it('stores an IDN host as punycode', () => {
    expect(toSafeHttpsHref('https://пример.укр/')).toBe('https://xn--e1afmkfd.xn--j1amh/');
  });

  it('checks the length of the original string', () => {
    const base = 'https://example.com/';
    expect(isValid(base + 'a'.repeat(MAX_URL_LENGTH - base.length))).toBe(true);
    expect(isValid(base + 'a'.repeat(MAX_URL_LENGTH - base.length + 1))).toBe(false);
  });

  it('checks the length after normalization', () => {
    const base = 'https://example.com/';
    // within the limit as typed, longer once the non-ASCII path is percent-encoded
    const url = base + 'я'.repeat(MAX_URL_LENGTH - base.length);
    expect(url.length).toBe(MAX_URL_LENGTH);
    expect(isValid(url)).toBe(false);
  });
});
