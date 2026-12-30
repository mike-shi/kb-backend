import { HealthController } from './health.controller.js';

describe('HealthController', () => {

  it('answers the liveness probe without touching the database', () => {
    const controller = new HealthController({} as never, {} as never);
    expect(controller.liveness()).toEqual({ status: 'ok' });
  });

  it('runs a bounded database readiness check', async () => {
    const attempt = { withTimeout: vi.fn().mockResolvedValue('up') };
    const database = {
      pingCheck: vi.fn().mockReturnValue(attempt),
    };
    const health = {
      check: vi.fn(async (checks: Array<() => Promise<unknown>>) => {
        await Promise.all(checks.map((check) => check()));
        return { status: 'ok' };
      }),
    };
    const controller = new HealthController(health as never, database as never);

    await expect(controller.ready()).resolves.toEqual({ status: 'ok' });
    expect(database.pingCheck).toHaveBeenCalledWith('database');
    expect(attempt.withTimeout).toHaveBeenCalledWith(1500);
  });
});
