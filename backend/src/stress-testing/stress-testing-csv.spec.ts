import { describe, expect, it } from 'vitest';
import { parseCsv } from './stress-testing-csv.js';

describe('parseCsv', () => {
  it('gère BOM, CRLF, champs entre guillemets et sauts de ligne internes', () => {
    const parsed = parseCsv(
      '\uFEFFa,b,c\r\n1,"x,y","ligne1\nligne2"\r\n2,"il a dit ""bonjour""",z\r\n',
    );

    expect(parsed.headers).toEqual(['a', 'b', 'c']);
    expect(parsed.rows).toHaveLength(2);
    expect(parsed.rows[0].a).toBe('1');
    expect(parsed.rows[0].b).toBe('x,y');
    expect(parsed.rows[0].c).toBe('ligne1\nligne2');
    expect(parsed.rows[1].b).toBe('il a dit "bonjour"');
  });

  it('conserve les champs vides (aucune substitution par zéro)', () => {
    const parsed = parseCsv('a,b\n,0\n');
    expect(parsed.rows[0].a).toBe('');
    expect(parsed.rows[0].b).toBe('0');
  });

  it('refuse les en-têtes dupliqués', () => {
    expect(() => parseCsv('a,a\n1,2\n')).toThrow(/dupliqué/);
  });

  it('refuse les lignes de largeur incohérente', () => {
    expect(() => parseCsv('a,b\n1\n')).toThrow(/colonne/);
  });

  it('refuse un guillemet non fermé', () => {
    expect(() => parseCsv('a,b\n"x,y\n')).toThrow(/guillemet non fermé/);
  });

  it('refuse un en-tête susceptible de polluer le prototype', () => {
    expect(() => parseCsv('__proto__,b\n1,2\n')).toThrow(/interdit/);
  });

  it('refuse un CSV vide', () => {
    expect(() => parseCsv(' \r\n')).toThrow(/vide/);
  });
});
