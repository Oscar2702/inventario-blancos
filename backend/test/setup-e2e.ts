process.env.PGLITE_DATA_DIR = 'memory://';
delete process.env.DATABASE_URL;
// El login está activo por defecto; las pruebas de productos lo desactivan de
// forma explícita. Las pruebas de seguridad lo vuelven a activar.
process.env.AUTH_ENABLED = 'false';
