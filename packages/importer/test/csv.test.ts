import { describe, expect, it } from 'vitest';
import { CsvError, parseCsv } from '../src/index';

describe('parseCsv', () => {
  it('handles quoted commas, doubled quotes and embedded newlines', () => {
    const text = 'id,claim,n\nEV1,"a, b ""quoted""\nsecond line",1\nEV2,plain,2\n';
    const rows = parseCsv(text, ['id', 'claim'], 't.csv');
    expect(rows).toEqual([
      { id: 'EV1', claim: 'a, b "quoted"\nsecond line', n: '1' },
      { id: 'EV2', claim: 'plain', n: '2' },
    ]);
  });

  it('keeps values verbatim and strips a BOM', () => {
    const rows = parseCsv('﻿id,x\n P1 , y \n', ['id'], 't.csv');
    expect(rows[0]).toEqual({ id: ' P1 ', x: ' y ' });
  });

  it('fails on a missing required column', () => {
    expect(() => parseCsv('id,x\n1,2\n', ['id', 'claim'], 't.csv')).toThrow(
      /missing columns claim/,
    );
  });

  it('fails on a ragged row or unterminated quote', () => {
    expect(() => parseCsv('id,x\n1,2,3\n', ['id'], 't.csv')).toThrow(CsvError);
    expect(() => parseCsv('id,x\n1,"open\n', ['id'], 't.csv')).toThrow(CsvError);
  });
});
