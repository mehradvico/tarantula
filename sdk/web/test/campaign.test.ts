import { describe, expect, it } from 'vitest';
import { campaignProperties } from '../src/campaign';

describe('campaign labels', () => {
  it('keeps only safe public campaign fields', () => {
    expect(campaignProperties('https://pastil.pet/?utm_source=telegram&utm_medium=social&utm_campaign=winter-sale&token=secret&utm_term=user%40example.com&utm_content=09123456789')).toEqual({
      utm_source: 'telegram', utm_medium: 'social', utm_campaign: 'winter-sale', utm_content: '', utm_term: '',
    });
  });

  it('does not track incomplete tags without a source', () => {
    expect(campaignProperties('https://pastil.pet/?utm_campaign=winter-sale')).toBeNull();
    expect(campaignProperties('/not-an-absolute-url')).toBeNull();
  });
});
