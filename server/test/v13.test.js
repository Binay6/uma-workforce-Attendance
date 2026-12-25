import test from 'node:test';
import assert from 'node:assert/strict';
import { dailyCutoff,isLate,breakMinutes } from '../src/rules.js';
test('IST cutoff and exact grace boundary',()=>{
 assert.equal(dailyCutoff('2026-12-05').toISOString(),'2026-12-05T18:29:00.000Z');
 assert.equal(isLate('2026-12-05T10:10:00+05:30'),false);
 assert.equal(isLate('2026-12-05T10:10:01+05:30'),true);
});
test('break duration',()=>assert.equal(breakMinutes([{start:'2026-12-05T13:00:00+05:30',end:'2026-12-05T13:45:00+05:30'}]),45));
