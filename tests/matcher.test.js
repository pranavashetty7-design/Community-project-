const test = require('node:test');
const assert = require('node:assert/strict');
const checkEligibility = require('../matcher.js');

function makeScheme(overrides) {
  return Object.assign({
    id: 1,
    audience: ['students'],
    coverage: { type: 'state', states: ['Karnataka'] },
    eligibility: {
      minAge: 18,
      maxAge: 30,
      maxIncome: 250000,
      gender: 'Female',
      categories: ['SC'],
      education: ['UG'],
      disabilityOnly: false
    }
  }, overrides || {});
}

function makeProfile(overrides) {
  return Object.assign({
    age: 18,
    income: 250000,
    gender: 'Female',
    category: 'SC',
    education: 'UG',
    state: 'Karnataka',
    disability: false
  }, overrides || {});
}

test('matches inclusive age and income boundaries and reports checked criteria', function() {
  const matches = checkEligibility(makeProfile({ age: 30 }), [makeScheme()]);

  assert.equal(matches.length, 1);
  assert.deepEqual(matches[0].matchedCriteria, [
    'education',
    'category',
    'gender',
    'income',
    'age',
    'state'
  ]);
});

test('rejects profiles outside any checked eligibility boundary', function() {
  const scheme = makeScheme();
  [
    { age: 17 },
    { age: 31 },
    { income: 250001 },
    { gender: 'Male' },
    { category: 'OBC' },
    { education: '12th' },
    { state: 'Tamil Nadu' }
  ].forEach(function(profileChanges) {
    assert.equal(checkEligibility(makeProfile(profileChanges), [scheme]).length, 0);
  });
});

test('applies disability and audience restrictions', function() {
  const disabilityScheme = makeScheme({
    eligibility: Object.assign({}, makeScheme().eligibility, { disabilityOnly: true })
  });

  assert.equal(checkEligibility(makeProfile({ disability: false }), [disabilityScheme]).length, 0);
  assert.equal(checkEligibility(makeProfile({ disability: true }), [disabilityScheme]).length, 1);
  assert.equal(checkEligibility(makeProfile(), [makeScheme({ audience: ['apprentices'] })]).length, 0);
});

test('does not impose an age or income limit when scheme data leaves it unknown', function() {
  const scheme = makeScheme({
    coverage: { type: 'national', states: [] },
    eligibility: Object.assign({}, makeScheme().eligibility, {
      minAge: null,
      maxAge: null,
      maxIncome: null,
      gender: 'All'
    })
  });

  assert.equal(checkEligibility(makeProfile({ age: 99, income: 99999999 }), [scheme]).length, 1);
});
