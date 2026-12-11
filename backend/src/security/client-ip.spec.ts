import { describeClientIp, getClientIp } from './client-ip';

describe('getClientIp', () => {
  const original = process.env.CLIENT_IP_HEADER;
  afterEach(() => {
    if (original === undefined) delete process.env.CLIENT_IP_HEADER;
    else process.env.CLIENT_IP_HEADER = original;
  });

  it('uses request.ip when no header is configured', () => {
    delete process.env.CLIENT_IP_HEADER;
    expect(
      getClientIp({
        ip: '10.0.0.5',
        headers: { 'cf-connecting-ip': '198.51.100.7' },
      }),
    ).toBe('10.0.0.5');
  });

  it('uses the configured header, case-insensitively', () => {
    process.env.CLIENT_IP_HEADER = 'CF-Connecting-IP';
    expect(
      getClientIp({
        ip: '10.0.0.5',
        headers: { 'cf-connecting-ip': ' 198.51.100.7 ' },
      }),
    ).toBe('198.51.100.7');
  });

  it('takes the first address of a list', () => {
    process.env.CLIENT_IP_HEADER = 'x-forwarded-for';
    expect(
      getClientIp({
        ip: '10.0.0.5',
        headers: { 'x-forwarded-for': '2001:db8::1, 10.1.1.1' },
      }),
    ).toBe('2001:db8::1');
  });

  it.each([undefined, '', 'not-an-ip', '198.51.100.7:443'])(
    'falls back to request.ip when the header is %p',
    (value) => {
      process.env.CLIENT_IP_HEADER = 'true-client-ip';
      expect(
        getClientIp({ ip: '10.0.0.5', headers: { 'true-client-ip': value } }),
      ).toBe('10.0.0.5');
    },
  );

  it('falls back to the socket address and then to "unknown"', () => {
    delete process.env.CLIENT_IP_HEADER;
    expect(getClientIp({ socket: { remoteAddress: '127.0.0.1' } })).toBe(
      '127.0.0.1',
    );
    expect(getClientIp({})).toBe('unknown');
  });

  describe('with PROXY_SHARED_SECRET', () => {
    const originalSecret = process.env.PROXY_SHARED_SECRET;
    beforeEach(() => {
      process.env.PROXY_SHARED_SECRET = 'secreto-de-prueba-0123456789abcdef';
      process.env.CLIENT_IP_HEADER = 'cf-connecting-ip';
    });
    afterEach(() => {
      if (originalSecret === undefined) delete process.env.PROXY_SHARED_SECRET;
      else process.env.PROXY_SHARED_SECRET = originalSecret;
    });

    const fromFrontend = (secret: string | undefined) => ({
      ip: '10.0.0.5',
      headers: {
        'cf-connecting-ip': '54.219.60.154',
        'x-inventario-client-ip': '198.51.100.7',
        'x-inventario-proxy-secret': secret,
      },
    });

    it('trusts the frontend IP when the secret matches', () => {
      expect(
        getClientIp(fromFrontend('secreto-de-prueba-0123456789abcdef')),
      ).toBe('198.51.100.7');
    });

    it.each([undefined, '', 'otro-secreto'])(
      'ignores the frontend IP when the secret is %p',
      (secret) => {
        expect(getClientIp(fromFrontend(secret))).toBe('54.219.60.154');
      },
    );

    it('ignores the frontend IP when no secret is configured', () => {
      delete process.env.PROXY_SHARED_SECRET;
      expect(
        getClientIp(fromFrontend('secreto-de-prueba-0123456789abcdef')),
      ).toBe('54.219.60.154');
    });
  });

  it('describes only the IP-related headers', () => {
    delete process.env.CLIENT_IP_HEADER;
    const description = describeClientIp({
      ip: '10.0.0.5',
      headers: {
        'x-forwarded-for': '198.51.100.7',
        cookie: 'secret',
        'x-inventario-proxy-secret': 'secret',
      },
    });
    expect(description.trustedProxy).toBe(false);
    expect(description.chosen).toBe('10.0.0.5');
    expect(description.headers['x-forwarded-for']).toBe('198.51.100.7');
    expect(JSON.stringify(description)).not.toContain('secret');
  });
});
