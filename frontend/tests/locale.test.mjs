import test from 'node:test';
import assert from 'node:assert/strict';
import {translate} from '../lib/translate.ts';
import {roles,categories} from '../lib/model.ts';
test('Arabic covers role/category/status presentation without mutating canonical data',()=>{
 for(const value of [...roles,...categories,'Draft','Published','Cancelled','Inside','Pending','Rejected']){
  assert.equal(translate('en',value),value);
  assert.notEqual(translate('ar',value),value);
 }
 assert.equal(roles[0],'Organizer');
 assert.equal(categories[0],'Software');
});
test('translations preserve unknown content and handle demo feedback',()=>{
 assert.equal(translate('ar','EcoScan'),'EcoScan');
 assert.equal(translate('ar','DEMO-010'),'DEMO-010');
 assert.equal(translate('ar','12 currently inside'),'12 بالداخل حاليًا');
 assert.match(translate('ar','Nour · entry accepted'),/Nour/);
 assert.match(translate('ar','Loading workspace…'),/تحميل/);
});
