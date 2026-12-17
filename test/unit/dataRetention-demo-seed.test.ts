import { describe, it, expect, vi, beforeEach } from 'vitest';
import { createSupabaseMock, mockSupabaseJs, writesTo } from '../helpers/supabaseMock';

const OLD = '2020-01-01T00:00:00Z';

const CANDIDATES = [
  { id: 1, cv_file: 'cvs/real.pdf', created_at: OLD, candidat_email: 'jane@realmail.hu' },
  { id: 2, cv_file: null, created_at: OLD, candidat_email: 'anna.kovacs@demo-seed.example' },
  { id: 3, cv_file: null, created_at: OLD, candidat_email: null },
];

function setup() {
  const client = createSupabaseMock({
    tables: {
      data_retention_settings: () => ({
        data: [{ id: 1, data_type: 'cv_company_pipeline', retention_days: 30, updated_at: OLD, updated_by: null }],
      }),
      candidats: (s) => {
        if (s.method !== 'select') return {};
        if (s.filters.id != null) return { data: CANDIDATES.filter((c) => c.id === s.filters.id) };
        return { data: CANDIDATES };
      },
      position_to_candidat: () => ({}),
      data_deletion_log: () => ({}),
    },
  });
  mockSupabaseJs(client);
  return client;
}

function deletedCandidateIds(client: ReturnType<typeof createSupabaseMock>) {
  return writesTo(client, 'candidats')
    .filter((c) => c.method === 'delete')
    .map((c) => c.filters.id);
}

describe('data retention: seeded demo candidates', () => {
  beforeEach(() => vi.resetModules());

  it('recognises only the demo-seed email domain', async () => {
    setup();
    const { isSeededDemoCandidate } = await import('../../lib/dataRetention');
    expect(isSeededDemoCandidate('anna.kovacs@demo-seed.example')).toBe(true);
    expect(isSeededDemoCandidate(' Anna@DEMO-SEED.EXAMPLE ')).toBe(true);
    expect(isSeededDemoCandidate('anna@example.com')).toBe(false);
    expect(isSeededDemoCandidate('anna@demo-seed.example.hu')).toBe(false);
    expect(isSeededDemoCandidate(null)).toBe(false);
  });

  it('scheduled sweep keeps seeded demo candidates and deletes everyone else', async () => {
    const client = setup();
    const { runRetentionSweep } = await import('../../lib/dataRetention');
    const summary = await runRetentionSweep('scheduled');
    expect(deletedCandidateIds(client)).toEqual([1, 3]);
    expect(summary.cv_company_pipeline.deleted).toBe(2);
  });

  it('preview counts the same rows the sweep would delete', async () => {
    setup();
    const { previewDeletions } = await import('../../lib/dataRetention');
    const preview = await previewDeletions();
    const cv = preview.find((p: { data_type: string }) => p.data_type === 'cv_company_pipeline');
    expect(cv.count).toBe(2);
    expect(cv.sample.map((r: { id: number }) => r.id)).toEqual([1, 3]);
  });

  it('a manual delete of one specific seeded candidate still deletes it', async () => {
    const client = setup();
    const { deleteRecordNow } = await import('../../lib/dataRetention');
    expect(await deleteRecordNow('cv_company_pipeline', 2, 'admin-id')).toBe(1);
    expect(deletedCandidateIds(client)).toEqual([2]);
  });
});
