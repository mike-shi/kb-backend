import { KbSearchService } from './search.service.js';
import type { SearchQueryDto } from '../dto/query.dto.js';

describe('KbSearchService', () => {
  const service = new KbSearchService();

  const query = (overrides: Partial<SearchQueryDto> = {}): SearchQueryDto => ({
    q: '差旅费报销标准', sort: 'relevance', ...overrides,
  });

  it('returns the prototype placeholder count without filters', () => {
    const result = service.search(query());

    expect(result.total).toBe(36);
    expect(result.items).toHaveLength(3);
  });

  it('applies kind/source/clearance facets together', () => {
    const result = service.search(query({ kind: ['手册'], clearance: ['内部'] }));

    expect(result.total).toBe(1);
    expect(result.items.map((item) => item.id)).toEqual(['r2']);
  });

  it('sorts by update time descending and authority ascending', () => {
    const byUpdated = service.search(query({ sort: 'updated' }));
    expect(byUpdated.items.map((item) => item.id)).toEqual(['r2', 'r1', 'r3']);

    const byAuthority = service.search(query({ sort: 'authority' }));
    expect(byAuthority.items[0].authority).toBe('权威等级：A');
  });

  it('highlights the keyword and escapes html', () => {
    const result = service.search(query());
    expect(result.items[0].snippet).toContain('<mark>差旅费报销标准</mark>');
    expect(result.items[0].snippet).not.toMatch(/<script>/);
  });

  it('returns an empty result for the documented empty-state keywords', () => {
    const result = service.search(query({ q: '不存在的知识' }));

    expect(result.items).toEqual([]);
    expect(result.total).toBe(0);
  });

  it('reports the real count once a filter is applied', () => {
    const result = service.search(query({ source: ['OA 公文'] }));

    expect(result.total).toBe(1);
  });

  it('exposes the facet definitions', () => {
    expect(service.facets().map((facet) => facet.key)).toEqual([
      'kind', 'source', 'clearance', 'time',
    ]);
  });
});
