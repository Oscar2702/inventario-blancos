import { readCookie } from './session-cookie';

describe('readCookie', () => {
  it('finds a cookie among others', () => {
    expect(readCookie('a=1; inventario_session=abc.def; b=2', 'inventario_session')).toBe('abc.def');
  });

  it('returns undefined when missing or malformed', () => {
    expect(readCookie(undefined, 'x')).toBeUndefined();
    expect(readCookie('a=1; b', 'x')).toBeUndefined();
    expect(readCookie('x=%E0%A4%A', 'x')).toBeUndefined();
  });

  it('does not match cookies whose name only starts the same', () => {
    expect(readCookie('inventario_session_old=1', 'inventario_session')).toBeUndefined();
  });
});
