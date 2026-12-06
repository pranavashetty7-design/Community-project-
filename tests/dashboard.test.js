'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const checkEligibility = require('../matcher.js');
const helpers = require('../dashboard-helpers.js');

const rootDir = path.resolve(__dirname, '..');
const schemes = JSON.parse(fs.readFileSync(path.join(rootDir, 'data', 'schemes.json'), 'utf8'));
const officialListings = JSON.parse(fs.readFileSync(path.join(rootDir, 'data', 'official-listings.json'), 'utf8'));

test('countMatchingScholarships distinguishes scholarships from loans and apprenticeships', () => {
  const profile = {
    age: 19,
    gender: 'Female',
    category: 'General',
    education: 'UG',
    income: 400000,
    state: 'Karnataka',
    disability: false
  };

  const matches = checkEligibility(profile, schemes);
  const counts = helpers.countMatchingScholarships(matches);

  assert.equal(counts.total, 5);
  assert.equal(counts.scholarships, 3);
});

test('getDeadlineInfo computes daysLeft and urgency tiers accurately', () => {
  const ref = new Date(2026, 11, 6);

  const urgent = helpers.getDeadlineInfo('2026-12-15', ref);
  assert.equal(urgent.isUpcoming, true);
  assert.equal(urgent.daysLeft, 9);
  assert.equal(urgent.urgency, 'critical');

  const soon = helpers.getDeadlineInfo('2026-12-31', ref);
  assert.equal(soon.isUpcoming, true);
  assert.equal(soon.daysLeft, 25);
  assert.equal(soon.urgency, 'soon');

  const closed = helpers.getDeadlineInfo('2026-11-15', ref);
  assert.equal(closed.isUpcoming, false);
  assert.equal(closed.daysLeft, -21);
  assert.equal(closed.urgency, 'closed');

  assert.equal(helpers.getDeadlineInfo('2026-02-30', ref), null);
});

test('deadline management separates upcoming, active, closed, and unverified dates', () => {
  const ref = new Date(2026, 11, 6);
  const fixtures = [
    { id: 401, name: 'Upcoming', programType: 'scholarship', applicationStart: '2026-12-15', applicationDeadline: '2027-01-15' },
    { id: 402, name: 'Active', programType: 'scholarship', applicationDeadline: '2026-12-31' },
    { id: 403, name: 'Closed', programType: 'scholarship', applicationDeadline: '2026-11-30' },
    { id: 404, name: 'Unverified', programType: 'scholarship' }
  ];
  const items = helpers.getDeadlineManagementItems(fixtures, {
    checkedAt: '2026-12-04T15:40:29+00:00',
    national: {
      schemes: [{
        name: 'Official listing with end date',
        applicationStart: '2026-12-01',
        applicationEnd: '2026-12-20',
        sourceUrl: 'https://scholarships.gov.in/All-Scholarships'
      }]
    },
    karnataka: { departmentDeadlines: [] }
  }, ref);

  assert.deepEqual(
    items.filter((item) => item.source === 'curated').map((item) => item.status),
    ['upcoming', 'active', 'closed', 'unverified']
  );
  const official = items.find((item) => item.title === 'Official listing with end date');
  assert.equal(official.status, 'active');
  assert.equal(official.deadlineVerified, true);
  assert.equal(items.find((item) => item.title === 'Unverified').deadlineVerified, false);

  const staleFeedItems = helpers.getDeadlineManagementItems([], {
    checkedAt: '2026-10-01T00:00:00+00:00',
    national: {
      schemes: [{
        name: 'Stale official listing',
        applicationEnd: '2026-12-20',
        sourceUrl: 'https://scholarships.gov.in/All-Scholarships'
      }]
    },
    karnataka: { departmentDeadlines: [] }
  }, ref);
  assert.equal(staleFeedItems[0].deadlineVerified, false);
});

test('getUpcomingDeadlines returns sorted upcoming deadlines and excludes past ones', () => {
  const ref = new Date(2026, 11, 6);
  const profile = {
    age: 19,
    gender: 'Female',
    category: 'General',
    education: 'UG',
    income: 400000,
    state: 'Karnataka',
    disability: false
  };

  const upcoming = helpers.getUpcomingDeadlines(schemes, officialListings, profile, ref, { windowDays: 60 });
  assert.ok(upcoming.length > 0);
  for (const item of upcoming) {
    assert.ok(item.deadline.daysLeft >= 0 && item.deadline.daysLeft <= 60);
  }
  for (let i = 1; i < upcoming.length; i++) {
    assert.ok(upcoming[i].deadline.daysLeft >= upcoming[i - 1].deadline.daysLeft);
  }
  assert.equal(upcoming.some((item) => item.schemeId === 11), false);
  const pragati = upcoming.find((item) => item.schemeId === 4);
  assert.ok(pragati);
  assert.equal(pragati.matchesProfile, true);
});

test('getRecommendedScholarships prioritizes matching targeted scholarships and works without profile', () => {
  const ref = new Date(2026, 11, 6);
  const profile = {
    age: 19,
    gender: 'Female',
    category: 'SC',
    education: 'UG',
    income: 200000,
    state: 'Karnataka',
    disability: false
  };

  const personalized = helpers.getRecommendedScholarships(schemes, profile, ref, 4);
  assert.ok(personalized.length > 0 && personalized.length <= 4);
  assert.equal(personalized[0].scheme.programType, 'scholarship');

  const anonymous = helpers.getRecommendedScholarships(schemes, null, ref, 4);
  assert.ok(anonymous.length > 0 && anonymous.length <= 4);
  for (const rec of anonymous) {
    assert.equal(rec.scheme.programType, 'scholarship');
    assert.notEqual(rec.scheme.id, 11);
  }
});

test('recommendations offer the closest alternatives when no schemes match and rank closed ones last', () => {
  const profile = {
    age: 20,
    gender: 'Female',
    category: 'General',
    education: 'UG',
    income: 50000,
    state: 'Karnataka',
    disability: false
  };
  const baseScheme = {
    programType: 'scholarship',
    audience: ['students'],
    coverage: { type: 'national', states: [] },
    eligibility: {
      maxIncome: 60000,
      education: ['PG'],
      gender: 'All',
      categories: ['General'],
      minAge: null,
      maxAge: null,
      disabilityOnly: false
    }
  };
  const alternatives = [
    Object.assign({}, baseScheme, { id: 201, name: 'Open postgraduate award', applicationDeadline: '2026-12-31' }),
    Object.assign({}, baseScheme, {
      id: 202,
      name: 'Closed award',
      applicationDeadline: '2026-11-15',
      eligibility: Object.assign({}, baseScheme.eligibility, { gender: 'Male' })
    }),
    Object.assign({}, baseScheme, {
      id: 203,
      name: 'Matching education loan',
      programType: 'education-loan',
      eligibility: Object.assign({}, baseScheme.eligibility, { education: ['UG'] })
    })
  ];

  const recommendations = helpers.getRecommendedScholarships(alternatives, profile, new Date(2026, 11, 6), 4);
  assert.deepEqual(recommendations.map((item) => item.scheme.id), [201, 202]);
  assert.equal(recommendations[0].reasonKey, 'alternative');
  assert.deepEqual(recommendations[0].restrictions, ['education level']);
  assert.equal(recommendations[1].isClosed, true);
  assert.equal(recommendations[1].deadlineInfo.isUpcoming, false);
});

test('related scholarship recommendations prioritize profile fit and similar benefits', () => {
  const profile = {
    age: 20,
    gender: 'Female',
    category: 'General',
    education: 'UG',
    income: 50000,
    state: 'Karnataka',
    disability: false
  };
  const base = {
    programType: 'scholarship',
    audience: ['students'],
    coverage: { type: 'national', states: [] },
    category: 'Education',
    fundingCriteria: ['merit-based'],
    benefitRange: { min: 10000, max: 20000 },
    eligibility: {
      maxIncome: 100000,
      education: ['UG'],
      gender: 'All',
      categories: ['General'],
      minAge: null,
      maxAge: null,
      disabilityOnly: false
    }
  };
  const selected = Object.assign({}, base, { id: 301 });
  const related = [
    Object.assign({}, base, { id: 302, benefitRange: { min: 12000, max: 15000 }, applicationDeadline: '2026-12-31' }),
    Object.assign({}, base, {
      id: 303,
      benefitRange: { min: 12000, max: 15000 },
      applicationDeadline: '2026-11-15',
      eligibility: Object.assign({}, base.eligibility, { gender: 'Male' })
    })
  ];

  const recommendations = helpers.getRelatedScholarships(
    [selected].concat(related),
    selected,
    3,
    profile,
    new Date(2026, 11, 6)
  );
  assert.deepEqual(recommendations.map((item) => item.scheme.id), [302, 303]);
  assert.equal(recommendations[0].matchesProfile, true);
  assert.equal(recommendations[0].benefitSimilarity, true);
  assert.equal(recommendations[1].matchesProfile, false);
  assert.deepEqual(recommendations[1].restrictions, ['gender requirement']);
  assert.equal(recommendations[1].isClosed, true);
});

test('searchSchemes matches multi-word queries across fields', () => {
  const byName = helpers.searchSchemes(schemes, 'pragati girls');
  assert.equal(byName.length, 1);
  assert.equal(byName[0].id, 4);

  const byMinistry = helpers.searchSchemes(schemes, 'tribal');
  assert.equal(byMinistry.length, 1);
  assert.equal(byMinistry[0].id, 3);

  assert.deepEqual(helpers.searchSchemes(schemes, '   '), []);
});

test('discovery filters combine keywords, provider, funding type, category, and benefit range', () => {
  const fixtures = [
    {
      id: 101,
      name: 'Merit Award',
      ministry: 'Department of Merit',
      category: 'Women',
      programType: 'scholarship',
      description: 'Merit scholarship for students',
      benefit: '₹12,000 per year',
      fundingCriteria: ['merit-based'],
      benefitRange: { min: 12000, max: 12000 },
      eligibility: { note: '' }
    },
    {
      id: 102,
      name: 'SC Student Grant',
      ministry: 'Department of Social Welfare',
      category: 'SC/ST/OBC',
      programType: 'scholarship',
      description: 'Support for eligible students',
      benefit: 'Variable',
      fundingCriteria: ['need-based', 'special-category'],
      benefitRange: null,
      eligibility: { note: '' }
    },
    {
      id: 103,
      name: 'Education Loan',
      ministry: 'Department of Education',
      category: 'Education',
      programType: 'education-loan',
      description: 'Loan for higher education',
      benefit: 'Loan amount varies',
      fundingCriteria: ['need-based'],
      benefitRange: null,
      eligibility: { note: '' }
    }
  ];

  const meritMatches = helpers.discoverSchemes(fixtures, {
    query: 'merit award',
    provider: 'Department of Merit',
    fundingType: 'merit-based',
    benefitFilter: 'up-to-15000',
    category: 'Women'
  });
  assert.deepEqual(meritMatches.map((scheme) => scheme.id), [101]);

  const variableBenefits = helpers.discoverSchemes(fixtures, { benefitFilter: 'variable' });
  assert.deepEqual(variableBenefits.map((scheme) => scheme.id), [102, 103]);
  assert.deepEqual(
    helpers.discoverSchemes(fixtures, { benefitFilter: 'above-35000' }),
    []
  );
  assert.deepEqual(
    helpers.discoverSchemes(fixtures, { category: 'loans-and-training' }).map((scheme) => scheme.id),
    [103]
  );
});

test('official discovery searches departments and filters special-category listings', () => {
  const listings = {
    karnataka: {
      schemes: [
        { name: 'SC Student Support', department: 'Department of Social Welfare', level: 'State' },
        { name: 'Merit Scholarship', department: 'Department of Education', level: 'State' }
      ]
    },
    national: { schemes: [] }
  };

  const results = helpers.discoverOfficialListings(listings, {
    query: 'social welfare',
    provider: 'Department of Social Welfare',
    fundingType: 'special-category',
    category: 'SC/ST/OBC'
  });
  assert.equal(results.length, 1);
  assert.equal(results[0].name, 'SC Student Support');

  const meritListings = helpers.discoverOfficialListings(listings, {
    fundingType: 'merit-based',
    category: 'Education'
  });
  assert.equal(meritListings.length, 1);
  assert.equal(meritListings[0].name, 'Merit Scholarship');
  assert.deepEqual(
    helpers.discoverOfficialListings(listings, {
      fundingType: 'special-category',
      category: 'Education'
    }),
    []
  );
});

test('toggleBookmarkList, recordViewedList, and recordSearchList maintain deduplicated capped state', () => {
  let bookmarks = [];
  bookmarks = helpers.toggleBookmarkList(bookmarks, 4);
  bookmarks = helpers.toggleBookmarkList(bookmarks, 5);
  assert.deepEqual(bookmarks, [5, 4]);
  bookmarks = helpers.toggleBookmarkList(bookmarks, 4);
  assert.deepEqual(bookmarks, [5]);

  let viewed = [];
  viewed = helpers.recordViewedList(viewed, 1, '2026-12-06T10:00:00Z', 3);
  viewed = helpers.recordViewedList(viewed, 2, '2026-12-06T10:01:00Z', 3);
  viewed = helpers.recordViewedList(viewed, 3, '2026-12-06T10:02:00Z', 3);
  viewed = helpers.recordViewedList(viewed, 1, '2026-12-06T10:03:00Z', 3);
  assert.deepEqual(viewed.map((v) => v.id), [1, 3, 2]);
  viewed = helpers.recordViewedList(viewed, 4, '2026-12-06T10:04:00Z', 3);
  assert.deepEqual(viewed.map((v) => v.id), [4, 1, 3]);

  let searches = [];
  searches = helpers.recordSearchList(searches, { type: 'keyword', query: 'Pragati', matchCount: 1 }, 3);
  searches = helpers.recordSearchList(searches, { type: 'keyword', query: 'SC', matchCount: 1 }, 3);
  searches = helpers.recordSearchList(searches, { type: 'keyword', query: 'pragati', matchCount: 1 }, 3);
  assert.equal(searches.length, 2);
  assert.equal(searches[0].query, 'pragati');
});

test('app.js end-to-end dashboard flows preserve privacy reset and Kannada translations', async () => {
  const elementsById = new Map();
  const allElements = [];
  const clipboardValues = [];
  const printedTargets = [];
  const downloadedBlobs = [];
  let afterPrintHandler;
  let scrollHandler;
  class TestURL extends URL {}
  TestURL.createObjectURL = (blob) => {
    downloadedBlobs.push(blob);
    return 'blob:test-download';
  };
  TestURL.revokeObjectURL = () => {};

  function makeElement(tagName, id) {
    const attrs = {};
    const listeners = {};
    const children = [];
    let textContentValue = '';
    const classSet = new Set();
    const el = {
      tagName: (tagName || 'DIV').toUpperCase(),
      id: id || '',
      style: {},
      value: '',
      disabled: false,
      get textContent() {
        return textContentValue;
      },
      set textContent(v) {
        textContentValue = String(v == null ? '' : v);
        children.length = 0;
      },
      innerHTML: '',
      children,
      childNodes: children,
      classList: {
        add(c) { classSet.add(c); },
        remove(c) { classSet.delete(c); },
        toggle(c, force) {
          if (force === undefined) {
            if (classSet.has(c)) classSet.delete(c); else classSet.add(c);
          } else if (force) classSet.add(c);
          else classSet.delete(c);
        },
        contains(c) { return classSet.has(c); }
      },
      set className(val) {
        classSet.clear();
        for (const c of String(val || '').split(/\s+/).filter(Boolean)) classSet.add(c);
      },
      get className() {
        return Array.from(classSet).join(' ');
      },
      setAttribute(k, v) { attrs[k] = String(v); },
      removeAttribute(k) { delete attrs[k]; },
      getAttribute(k) { return Object.prototype.hasOwnProperty.call(attrs, k) ? attrs[k] : null; },
      hasAttribute(k) { return Object.prototype.hasOwnProperty.call(attrs, k); },
      appendChild(child) {
        children.push(child);
        if (child && child.id) elementsById.set(child.id, child);
        return child;
      },
      click() {},
      insertBefore(newNode, refNode) {
        const idx = children.indexOf(refNode);
        if (idx === -1) children.push(newNode);
        else children.splice(idx, 0, newNode);
        return newNode;
      },
      querySelector(sel) {
        if (sel.startsWith('.')) {
          const cls = sel.slice(1);
          return children.find((c) => c.classList && c.classList.contains(cls)) || makeElement('div');
        }
        return makeElement('button');
      },
      querySelectorAll(selector) {
        if (selector === '.rejection-document-check') {
          return children.reduce((inputs, child) => {
            return inputs.concat((child.children || []).filter((item) => item.classList.contains('rejection-document-check')));
          }, []);
        }
        return [];
      },
      scrollIntoView() {},
      focus() {},
      addEventListener(type, fn) {
        if (!listeners[type]) listeners[type] = [];
        listeners[type].push(fn);
      },
      dispatch(type, eventObj) {
        const evt = Object.assign({ preventDefault() {}, target: el }, eventObj);
        for (const fn of listeners[type] || []) fn.call(el, evt);
      }
    };
    allElements.push(el);
    return el;
  }

  function getOrCreateById(id) {
    if (!elementsById.has(id)) elementsById.set(id, makeElement('div', id));
    return elementsById.get(id);
  }

  const submitBtn = makeElement('button');
  submitBtn.type = 'submit';
  const formEl = getOrCreateById('eligibility-form');
  formEl.querySelector = () => submitBtn;

  const langEn = makeElement('button');
  langEn.setAttribute('data-language', 'en');
  const langKn = makeElement('button');
  langKn.setAttribute('data-language', 'kn');
  const fontSizeButtons = ['small', 'normal', 'large'].map((size) => {
    const button = makeElement('button');
    button.setAttribute('data-font-size', size);
    return button;
  });
  const reducedMotionButton = getOrCreateById('reduced-motion-toggle');
  const filterAll = makeElement('button');
  filterAll.setAttribute('data-filter', 'All');
  filterAll.classList.add('active');
  const discoveryCategoryButtons = ['all', 'Education', 'SC/ST/OBC', 'Women', 'loans-and-training']
    .map((category, index) => {
      const button = makeElement('button');
      button.setAttribute('data-discovery-category', category);
      if (index === 0) button.classList.add('active');
      return button;
    });

  const sandbox = {
    console,
    Date,
    URL: TestURL,
    Blob,
    Headers,
    Promise,
    JSON,
    Math,
    Array,
    Object,
    String,
    Number,
    Boolean,
    RegExp,
    Error,
    setTimeout,
    clearTimeout,
    checkEligibility,
    DashboardHelpers: helpers,
    navigator: {
      onLine: true,
      clipboard: {
        writeText: (text) => {
          clipboardValues.push(text);
          return Promise.resolve();
        }
      }
    },
    document: {
      title: '',
      activeElement: null,
      documentElement: {
        lang: 'en',
        attributes: {},
        setAttribute(name, value) { this.attributes[name] = String(value); },
        getAttribute(name) { return this.attributes[name] || null; },
        removeAttribute(name) { delete this.attributes[name]; }
      },
      body: {
        attributes: {},
        setAttribute(name, value) { this.attributes[name] = String(value); },
        removeAttribute(name) { delete this.attributes[name]; },
        appendChild() {},
        removeChild() {}
      },
      getElementById: getOrCreateById,
      createElement: (tag) => makeElement(tag),
      createTextNode: (text) => ({ nodeType: 3, textContent: String(text) }),
      addEventListener() {},
      querySelector: (sel) => {
        if (sel === '[data-filter="All"]') return filterAll;
        if (sel === '.filter-btn.active') return filterAll;
        return null;
      },
      querySelectorAll: (sel) => {
        if (sel === '.language-btn') return [langEn, langKn];
        if (sel === '.filter-btn') return [filterAll];
        if (sel === '.discovery-category-btn') return discoveryCategoryButtons;
        if (sel === '.font-size-btn') return fontSizeButtons;
        if (sel === '.compare-btn') return allElements.filter((element) => element.classList.contains('compare-btn'));
        return [];
      }
    },
    fetch: (relPath) => {
      const fullPath = path.join(rootDir, relPath);
      const data = JSON.parse(fs.readFileSync(fullPath, 'utf8'));
      return Promise.resolve({
        ok: true,
        status: 200,
        headers: new Headers(),
        json: () => Promise.resolve(data)
      });
    },
    window: {
      setTimeout,
      matchMedia: () => ({ matches: false }),
      print: () => printedTargets.push(sandbox.document.body.attributes['data-print-target']),
      addEventListener(type, fn) {
        if (type === 'afterprint') afterPrintHandler = fn;
        if (type === 'scroll') scrollHandler = fn;
      }
    }
  };
  sandbox.self = sandbox;

  const appCode = fs.readFileSync(path.join(rootDir, 'app.js'), 'utf8');
  vm.runInNewContext(appCode, sandbox, { filename: 'app.js' });

  await new Promise((r) => setTimeout(r, 40));
  assert.equal(sandbox.document.documentElement.attributes['data-font-size'], 'normal');
  fontSizeButtons[2].dispatch('click');
  assert.equal(sandbox.document.documentElement.attributes['data-font-size'], 'large');
  assert.equal(fontSizeButtons[2].getAttribute('aria-pressed'), 'true');
  assert.match(getOrCreateById('accessibility-status').textContent, /Text size: Large/);
  reducedMotionButton.dispatch('click');
  assert.equal(sandbox.document.documentElement.attributes['data-reduced-motion'], 'true');
  assert.equal(reducedMotionButton.getAttribute('aria-pressed'), 'true');
  reducedMotionButton.dispatch('click');
  assert.equal(sandbox.document.documentElement.getAttribute('data-reduced-motion'), null);
  assert.equal(reducedMotionButton.getAttribute('aria-pressed'), 'false');

  sandbox.window.pageYOffset = 500;
  scrollHandler();
  assert.equal(getOrCreateById('back-to-top').hidden, false);
  getOrCreateById('back-to-top').dispatch('click');
  sandbox.window.pageYOffset = 0;
  scrollHandler();
  assert.equal(getOrCreateById('back-to-top').hidden, true);

  // 1. Submit student profile -> matching count, active profile chip, recommended, deadlines, profile search history
  getOrCreateById('age').value = '19';
  getOrCreateById('gender').value = 'Female';
  getOrCreateById('category').value = 'General';
  getOrCreateById('education').value = 'UG';
  getOrCreateById('income').value = '400000';
  getOrCreateById('state').value = 'Karnataka';
  getOrCreateById('disability').value = 'No';

  formEl.dispatch('submit');
  await new Promise((r) => setTimeout(r, 20));

  assert.equal(getOrCreateById('stat-matching-count').textContent, '3');
  assert.equal(getOrCreateById('download-matches-pdf').disabled, false);
  assert.equal(getOrCreateById('breadcrumb-results-item').hidden, false);
  assert.equal(getOrCreateById('breadcrumb-results-link').getAttribute('aria-current'), 'page');
  assert.match(getOrCreateById('results-list').children[0].innerHTML, /class="term-tooltip" tabindex="0"/);
  assert.equal(sandbox.requestPrint('results', getOrCreateById('matches-export-status')), true);
  assert.equal(printedTargets[0], 'results');
  afterPrintHandler();
  assert.match(getOrCreateById('dashboard-active-profile').textContent, /Karnataka/);
  assert.ok(getOrCreateById('recommended-list').children.length > 0);
  assert.ok(getOrCreateById('upcoming-deadlines-list').children.length > 0);
  assert.ok(getOrCreateById('deadline-calendar').children.length > 0);
  assert.ok(getOrCreateById('deadline-list').children.length > 0);
  assert.ok(getOrCreateById('announcement-list').children.length > 0);
  assert.equal(getOrCreateById('recently-searched-list').children.length, 1);

  // 2. The application tracker is manual, editable, and accepts only HTTPS portal links.
  const trackerForm = getOrCreateById('application-tracker-form');
  getOrCreateById('tracker-scholarship-name').value = 'Community Achievement Award';
  getOrCreateById('tracker-portal-url').value = 'https://example.gov/applications';
  getOrCreateById('tracker-application-date').value = '2026-12-01';
  getOrCreateById('tracker-application-stage').value = 'under-review';
  getOrCreateById('tracker-application-notes').value = 'Reference number saved offline';
  trackerForm.dispatch('submit');

  const trackerList = getOrCreateById('application-tracker-list');
  assert.equal(trackerList.children.length, 1);
  const applicationCard = trackerList.children[0];
  assert.equal(applicationCard.children[0].children[0].textContent, 'Community Achievement Award');
  assert.equal(applicationCard.children[1].children[0].value, 'under-review');
  assert.equal(applicationCard.children[2].children[0].value, '2026-12-01');
  assert.equal(applicationCard.children[3].children[0].value, 'Reference number saved offline');
  assert.equal(applicationCard.children[4].href, 'https://example.gov/applications');
  applicationCard.children[1].children[0].value = 'approved';
  applicationCard.children[1].children[0].dispatch('change');
  applicationCard.children[3].children[0].value = 'Updated note';
  applicationCard.children[3].children[0].dispatch('input');
  applicationCard.children[0].children[1].dispatch('click');
  assert.equal(trackerList.children.length, 1);
  assert.match(trackerList.children[0].textContent, /No applications are being tracked yet/);

  getOrCreateById('tracker-scholarship-name').value = 'Pragati Scholarship for Girls';
  getOrCreateById('tracker-portal-url').value = '';
  trackerForm.dispatch('submit');
  assert.equal(trackerList.children[0].children[4].href, 'https://scholarships.gov.in/All-Scholarships');
  trackerList.children[0].children[0].children[1].dispatch('click');

  getOrCreateById('tracker-scholarship-name').value = 'Insecure link test';
  getOrCreateById('tracker-portal-url').value = 'http://example.gov/applications';
  trackerForm.dispatch('submit');
  assert.equal(trackerList.children.length, 1);
  assert.match(trackerList.children[0].textContent, /No applications are being tracked yet/);
  assert.match(getOrCreateById('application-tracker-status').textContent, /HTTPS URL/);

  // 3. Open modal -> tracks recently viewed
  sandbox.openModal(4);
  assert.equal(getOrCreateById('stat-viewed-count').textContent, '1');
  assert.equal(getOrCreateById('recently-viewed-list').children.length, 1);
  assert.equal(getOrCreateById('breadcrumb-detail-name').textContent, sandbox.schemes.find((scheme) => scheme.id === 4).name);
  assert.equal(getOrCreateById('modal-document-checklist').children.length, 5);
  assert.match(getOrCreateById('modal-body').innerHTML, /Frequently asked questions/);
  assert.equal(getOrCreateById('document-missing-items').children.length, 5);
  assert.equal(
    await sandbox.copyOfficialApplicationLink(sandbox.schemes.find((scheme) => scheme.id === 4).link, getOrCreateById('scheme-sharing-status')),
    true
  );
  assert.equal(clipboardValues[0], sandbox.schemes.find((scheme) => scheme.id === 4).link);
  assert.match(getOrCreateById('scheme-sharing-status').textContent, /link copied/i);
  assert.equal(await sandbox.copyOfficialApplicationLink('http://invalid.example', getOrCreateById('scheme-sharing-status')), false);
  assert.match(getOrCreateById('scheme-sharing-status').textContent, /valid HTTPS/i);
  assert.match(getOrCreateById('document-missing-items').children[0].children[1].textContent, /UIDAI services/);
  const firstDocumentCheckbox = getOrCreateById('modal-document-checklist').children[0].children[0].children[0];
  firstDocumentCheckbox.checked = true;
  firstDocumentCheckbox.dispatch('change');
  assert.match(getOrCreateById('document-readiness-status').textContent, /1 of 5/);
  assert.equal(getOrCreateById('document-missing-items').children.length, 4);

  const certificateExpiryInput = getOrCreateById('modal-document-checklist').children[1].children[1].children[1];
  const expiredDate = new Date(Date.now() - 2 * 24 * 60 * 60 * 1000).toISOString().slice(0, 10);
  certificateExpiryInput.value = expiredDate;
  certificateExpiryInput.dispatch('change');
  assert.match(getOrCreateById('document-expiry-warnings').children[0].textContent, /expired on/);
  const upcomingExpiry = new Date(Date.now() + 10 * 24 * 60 * 60 * 1000).toISOString().slice(0, 10);
  certificateExpiryInput.value = upcomingExpiry;
  certificateExpiryInput.dispatch('change');
  assert.match(getOrCreateById('document-expiry-warnings').children[0].textContent, /expires within 30 days/);
  certificateExpiryInput.value = '';
  certificateExpiryInput.dispatch('change');
  assert.match(getOrCreateById('document-expiry-warnings').children[0].textContent, /No expired or soon-to-expire/);

  for (const checklistItem of getOrCreateById('modal-document-checklist').children) {
    const checkbox = checklistItem.children[0].children[0];
    checkbox.checked = true;
    checkbox.dispatch('change');
  }
  assert.match(getOrCreateById('document-readiness-status').textContent, /5 of 5/);
  assert.match(getOrCreateById('document-missing-items').children[0].textContent, /marked all required documents as ready/);
  const checklistText = sandbox.formatDocumentChecklist(
    sandbox.schemes.find((scheme) => scheme.id === 4),
    sandbox.schemeDocuments(sandbox.schemes.find((scheme) => scheme.id === 4))
  );
  assert.match(checklistText, /\[x\].*Ready/);
  assert.match(checklistText, /Confirm current document requirements/);
  assert.equal(sandbox.downloadTextFile('checklist.txt', checklistText, getOrCreateById('scheme-sharing-status')), true);
  assert.match(await downloadedBlobs[0].text(), /\[x\].*Ready/);

  // 3. Toggle bookmark -> updates bookmarks list & count
  sandbox.toggleBookmark(4);
  assert.equal(getOrCreateById('stat-bookmarks-count').textContent, '1');
  assert.equal(getOrCreateById('bookmarked-list').children.length, 1);
  assert.match(getOrCreateById('bookmark-status').textContent, /added to bookmarks/);
  assert.equal(getOrCreateById('modal-document-checklist').children[0].children[0].children[0].checked, true);
  sandbox.toggleBookmark(4);
  assert.equal(getOrCreateById('stat-bookmarks-count').textContent, '0');
  assert.match(getOrCreateById('bookmark-status').textContent, /removed from bookmarks/);
  sandbox.toggleBookmark(4);

  getOrCreateById('modal-back-to-results').dispatch('click');
  assert.equal(getOrCreateById('modal-bg').style.display, 'none');
  assert.equal(getOrCreateById('breadcrumb-detail-item').hidden, true);
  sandbox.openModal(4, true);

  // 4. Rejection analysis keeps explanations tentative and flags likely document issues.
  const rejectionScheme = sandbox.schemes.find((scheme) => scheme.id === 4);
  const rejectionSelect = getOrCreateById('rejection-scheme');
  rejectionSelect.value = '4';
  rejectionSelect.dispatch('change');
  assert.equal(getOrCreateById('rejection-document-fieldset').hidden, false);
  const incomeDocumentOption = getOrCreateById('rejection-document-options').children.find(
    (label) => label.children[1].textContent === 'Income Certificate'
  );
  incomeDocumentOption.children[0].checked = true;
  getOrCreateById('rejection-reason').value = 'Income certificate missing and application incomplete';
  getOrCreateById('rejection-form').dispatch('submit');

  const rejectionAnalysis = sandbox.buildRejectionAnalysis(
    rejectionScheme,
    'Income certificate missing and application incomplete',
    ['Income Certificate'],
    sandbox.studentProfile
  );
  assert.ok(rejectionAnalysis.possibleReasons.some((item) => item.key === 'documents'));
  assert.ok(rejectionAnalysis.possibleReasons.some((item) => item.key === 'processing'));
  assert.ok(rejectionAnalysis.identifiedDocuments.some((item) => item.name === 'Income Certificate'));
  assert.ok(rejectionAnalysis.correctiveActions.includes('documentsIdentified'));
  assert.ok(rejectionAnalysis.alternatives.length > 0);
  assert.ok(rejectionAnalysis.alternatives.every((item) => item.scheme.id !== rejectionScheme.id));
  assert.equal(sandbox.buildRejectionAnalysis(rejectionScheme, 'Denied', [], null).possibleReasons.length, 4);
  assert.equal(getOrCreateById('rejection-analysis-results').hidden, false);
  assert.match(getOrCreateById('rejection-analysis-results').children[0].textContent, /Possible explanations only/);
  assert.match(getOrCreateById('rejection-analysis-results').children[3].children[1].textContent, /not confirm/i);

  // 5. Keyword search -> updates search results & recently searched
  getOrCreateById('scheme-search-input').value = 'Pragati';
  getOrCreateById('scheme-search-form').dispatch('submit');
  assert.equal(getOrCreateById('search-results-container').style.display, 'block');
  assert.equal(getOrCreateById('recently-searched-list').children[0].children.length, 2);

  // 5. Category navigation combines with the search and exposes discovery results
  discoveryCategoryButtons[3].dispatch('click');
  assert.equal(discoveryCategoryButtons[3].getAttribute('aria-pressed'), 'true');
  assert.ok(getOrCreateById('search-results-container').children.length > 1);

  // 6. Compare schemes and verify important differences are highlighted.
  const compareButton = sandbox.createCompareButton(4);
  compareButton.dispatch('click');
  sandbox.toggleComparison(5);
  assert.equal(compareButton.getAttribute('aria-pressed'), 'true');
  assert.match(getOrCreateById('comparison-status').textContent, /2 scholarships/);
  const comparisonTable = getOrCreateById('comparison-results').children[0];
  assert.equal(getOrCreateById('print-comparison').disabled, false);
  assert.equal(comparisonTable.children[0].children[0].children.length, 3);
  assert.equal(comparisonTable.children[1].children.length, 5);
  assert.equal(comparisonTable.children[1].children[0].children[1].className, 'comparison-difference');
  assert.equal(sandbox.requestPrint('comparison', getOrCreateById('comparison-export-status')), true);
  assert.equal(printedTargets[1], 'comparison');
  afterPrintHandler();
  assert.equal(sandbox.document.body.attributes['data-print-target'], undefined);
  sandbox.toggleComparison(4);
  assert.equal(compareButton.getAttribute('aria-pressed'), 'false');
  assert.equal(getOrCreateById('comparison-results').children.length, 0);

  // 7. Switch to Kannada -> translates dashboard & modal
  sandbox.selectLanguage('kn');
  await new Promise((r) => setTimeout(r, 20));
  assert.equal(sandbox.document.documentElement.lang, 'kn');
  assert.match(getOrCreateById('dashboard-active-profile').textContent, /ಸಕ್ರಿಯ ಪ್ರೊಫೈಲ್/);
  assert.match(getOrCreateById('bookmark-status').textContent, /ಬುಕ್‌ಮಾರ್ಕ್‌ಗಳಿಗೆ ಸೇರಿಸಲಾಗಿದೆ/);

  // 8. Reset form ("Clear profile") -> clears profile matches and profile search entries
  formEl.dispatch('reset');
  await new Promise((r) => setTimeout(r, 20));
  assert.equal(getOrCreateById('stat-matching-count').textContent, '—');
  assert.equal(getOrCreateById('dashboard-active-profile').style.display, 'none');
  // Keyword search remains while profile check entry is cleared
  assert.equal(getOrCreateById('recently-searched-list').children[0].children.length, 1);
});
