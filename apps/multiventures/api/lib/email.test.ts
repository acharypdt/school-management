import { describe, expect, it } from 'vitest';
import { escapeHtml } from './email';

describe('escapeHtml', () => {
  it('HTML metacharacters ko escape karta hai', () => {
    expect(escapeHtml('<script>alert("x")</script>')).toBe(
      '&lt;script&gt;alert(&quot;x&quot;)&lt;/script&gt;'
    );
    expect(escapeHtml("a & b 'c'")).toBe('a &amp; b &#39;c&#39;');
  });

  it('null/undefined par khali string deta hai', () => {
    expect(escapeHtml(null)).toBe('');
    expect(escapeHtml(undefined)).toBe('');
  });
});
