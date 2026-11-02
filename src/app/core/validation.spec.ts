import {
  assertAppSetting,
  assertDeveloperProfile,
  assertStructuredCloneCompatible,
  ValidationError,
} from './validation';
import { PRIMARY_PROFILE_ID } from './models';

function validProfile(): Record<string, unknown> {
  return {
    id: PRIMARY_PROFILE_ID,
    displayName: 'Ada Lovelace',
    locale: 'ca',
    timeZone: 'Europe/Andorra',
    onboardingCompleted: true,
    createdAt: new Date('2026-01-01T00:00:00Z'),
    updatedAt: new Date('2026-01-02T00:00:00Z'),
  };
}

describe('validació de domini', () => {
  it('accepta exactament els tipus structured-clone declarats', () => {
    const nullPrototype = Object.create(null) as Record<string, unknown>;
    nullPrototype['accepted'] = 'sí';
    const shared = { value: 1 };

    expect(() =>
      assertStructuredCloneCompatible({
        nullValue: null,
        booleanValue: true,
        stringValue: 'text',
        numberValue: 42,
        dateValue: new Date('2026-01-01T00:00:00Z'),
        blobValue: new Blob(['dades']),
        bufferValue: new ArrayBuffer(4),
        arrayValue: [shared, shared],
        nullPrototype,
      }),
    ).not.toThrow();
  });

  it.each([
    ['Map', new Map([['key', 'value']])],
    ['Set', new Set(['value'])],
    ['RegExp', /value/],
    ['typed array', new Uint8Array([1])],
    ['undefined', undefined],
    ['function', () => undefined],
    ['symbol', Symbol('value')],
    ['bigint', 1n],
    ['infinite number', Number.POSITIVE_INFINITY],
    ['invalid date', new Date(Number.NaN)],
    ['custom prototype', new (class CustomValue {})()],
  ])('rebutja %s encara que alguns siguin structured-clone compatibles', (_label, value) => {
    expect(() => assertStructuredCloneCompatible(value)).toThrow(ValidationError);
  });

  it('rebutja cicles però permet referències compartides no cícliques', () => {
    const cyclic: unknown[] = [];
    cyclic.push(cyclic);
    expect(() => assertStructuredCloneCompatible(cyclic)).toThrow('cicle');

    const shared = { value: 'acceptat' };
    expect(() => assertStructuredCloneCompatible([shared, shared])).not.toThrow();
  });

  it('exigeix perfil canònic, timezone sense espais i dates ordenades', () => {
    const displayName = validProfile();
    displayName['displayName'] = 'Ada  Lovelace';
    expect(() => assertDeveloperProfile(displayName)).toThrow('normalitzat');

    const timeZone = validProfile();
    timeZone['timeZone'] = ' UTC ';
    expect(() => assertDeveloperProfile(timeZone)).toThrow('normalitzada');

    const dates = validProfile();
    dates['createdAt'] = new Date('2026-01-03T00:00:00Z');
    expect(() => assertDeveloperProfile(dates)).toThrow('camps obligatoris');

    expect(() => assertDeveloperProfile(validProfile())).not.toThrow();
  });

  it('exigeix claus de configuració normalitzades i de màxim 100 caràcters', () => {
    const updatedAt = new Date('2026-01-01T00:00:00Z');
    expect(() => assertAppSetting({ key: ' theme ', value: 'dark', updatedAt })).toThrow();
    expect(() => assertAppSetting({ key: 'x'.repeat(101), value: 'dark', updatedAt })).toThrow();
    expect(() => assertAppSetting({ key: 'theme', value: 'dark', updatedAt })).not.toThrow();
  });
});
