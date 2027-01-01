import assert from 'node:assert/strict'
import {Hami} from '@najdresearch/hami'
const hami = await Hami.load()
const text = 'Email Khalid Alotaibi at hr@company.com.'
assert.equal(hami.mask(text),'Email [PERSON] at [EMAIL].')
const request = hami.replace(text)
try {
  assert.doesNotMatch(request.text,/Khalid|hr@company.com/)
  assert.equal(request.restore(request.text.replace('Email ','Please contact ')),text.replace('Email ','Please contact '))
} finally {
  request.close()
  hami.close()
}
