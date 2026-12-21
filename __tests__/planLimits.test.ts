import { eventBucket, limitReached } from '../src/utils/planLimits';

const active = { status: 'active' };
const blocked = { status: 'active', isLocked: true };
const closed = { status: 'archived' };

describe('topes del plan gratis', () => {
  it('clasifica por estado', () => {
    expect(eventBucket(active)).toBe('active');
    expect(eventBucket(blocked)).toBe('blocked');
    expect(eventBucket(closed)).toBe('closed');
    expect(eventBucket({ status: 'completed' })).toBe('closed');
  });

  it('3 activos, 2 bloqueados y 30 cerrados', () => {
    expect(limitReached([active, active], 'active')).toBe(false);
    expect(limitReached([active, active, active], 'active')).toBe(true);
    expect(limitReached([blocked], 'blocked')).toBe(false);
    expect(limitReached([blocked, blocked], 'blocked')).toBe(true);
    expect(limitReached(Array(29).fill(closed), 'closed')).toBe(false);
    expect(limitReached(Array(30).fill(closed), 'closed')).toBe(true);
  });

  it('no cuenta los eventos de otras personas', () => {
    const joined = { status: 'active', isShared: true };
    expect(limitReached([active, active, joined, joined], 'active')).toBe(false);
  });
});
