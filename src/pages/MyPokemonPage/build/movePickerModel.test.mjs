import test from 'node:test'
import assert from 'node:assert/strict'
import { filterPickerRows, pickerSelection, pickerContextKey } from './movePickerModel.mjs'
import { readFileSync } from 'node:fs'
test('locked moves remain inspectable without claiming their inspection button is disabled',()=>{
 const card=readFileSync(new URL('./MoveOptionCard.tsx',import.meta.url),'utf8')
 assert.ok(!card.includes('aria-disabled={busy||Boolean(reason)}'))
 assert.ok(card.includes('disabled={busy}'))
})
test('picker opens filter and move detail as separate popups and keeps comparison compact', () => {
  const picker = readFileSync(new URL('./MovePicker.tsx', import.meta.url), 'utf8')
  const comp = readFileSync(new URL('./MoveComparison.tsx', import.meta.url), 'utf8')
  const card = readFileSync(new URL('./MoveOptionCard.tsx', import.meta.url), 'utf8')
  const styles = readFileSync(new URL('./movePickerStyles.ts', import.meta.url), 'utf8')
  const buildStyles = readFileSync(new URL('./styles.ts', import.meta.url), 'utf8')
  assert.ok(!picker.includes('className="rm-feed-inner"'), 'must not inherit rm-feed-inner grid')
  assert.ok(!comp.includes('<details') && !card.includes('<details'), 'details must open in a popup, not expand inline')
  assert.ok(picker.includes('MoveFilterModal') && picker.includes('MoveDetailModal'))
  assert.ok(styles.includes('flex: 1 1 0') || styles.includes('flex:1 1 0'))
  assert.match(buildStyles, /\.rm-picker\[open\][\s\S]*display:\s*flex/)
})
const rows=[{move:'headbutt',method:'level-up',reason:null,damageClass:'physical'},{move:'psychic',method:'machine',reason:null,damageClass:'special'},{move:'recover',method:'level-up',reason:null,damageClass:'status'}]
const catalogue={headbutt:{class:'physical',effects:['damage','status']},psychic:{class:'special',effects:['damage','debuff']},recover:{class:'status',effects:['heal']}}
test('filters intersect groups, union selected effects and normalize search',()=>{
 assert.deepEqual(filterPickerRows(rows,{method:'machine',damageClass:'special',effects:['heal','debuff'],query:'PSY'},catalogue).map(r=>r.move),['psychic'])
 assert.equal(filterPickerRows(rows,{effects:['heal','debuff']},catalogue).length,2)
 assert.equal(filterPickerRows(rows,{damageClass:'physical',effects:['heal']},catalogue).length,0)
 assert.equal(filterPickerRows(rows,{query:'head butt'},catalogue).length,1)
})
test('candidate validation uses complete rows, not filtered rows; duplicate/locked/current/clear are separate',()=>{
 const build={moves:['headbutt','recover',null,null]}
 const opts={slot:0,candidate:'psychic',rows,build,busy:false}
 assert.equal(pickerSelection(opts).canConfirm,true)
 assert.equal(pickerSelection({...opts,candidate:'headbutt'}).canConfirm,false)
 assert.equal(pickerSelection({...opts,candidate:'recover'}).canConfirm,false)
 assert.equal(pickerSelection({...opts,candidate:null}).canConfirm,false)
 assert.equal(pickerSelection({...opts,candidate:'psychic',busy:true}).canConfirm,false)
 assert.equal(pickerSelection({...opts,rows:rows.map(r=>({...r,reason:'Cần TM'}))}).canConfirm,false)
 assert.equal(pickerSelection({...opts,mode:'clear',candidate:null}).canConfirm,true)
 assert.equal(pickerSelection({...opts,mode:'clear',slot:2}).canConfirm,false)
 assert.notEqual(pickerContextKey('a',0),pickerContextKey('a',1))
 assert.notEqual(pickerContextKey('a',0),pickerContextKey('b',0))
})
