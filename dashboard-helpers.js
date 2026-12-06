(function(root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory(require('./matcher.js'));
  } else {
    root.DashboardHelpers = factory(root.checkEligibility);
  }
})(typeof self !== 'undefined' ? self : this, function(matcherCheckEligibility) {
  'use strict';

  function escapeHtml(value) {
    return String(value == null ? '' : value)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function parseIsoDateLocal(isoDate) {
    if (typeof isoDate !== 'string') return null;
    var match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(isoDate.trim());
    if (!match) return null;
    var year = parseInt(match[1], 10);
    var month = parseInt(match[2], 10);
    var day = parseInt(match[3], 10);
    var date = new Date(year, month - 1, day);
    if (
      date.getFullYear() !== year ||
      date.getMonth() !== month - 1 ||
      date.getDate() !== day
    ) {
      return null;
    }
    return date;
  }

  function toLocalMidnight(dateInput) {
    var d = dateInput instanceof Date ? dateInput : new Date(dateInput || Date.now());
    if (isNaN(d.getTime())) return null;
    return new Date(d.getFullYear(), d.getMonth(), d.getDate());
  }

  function daysBetweenDates(fromDate, toDate) {
    var start = toLocalMidnight(fromDate);
    var end = toLocalMidnight(toDate);
    if (!start || !end) return null;
    return Math.round((end.getTime() - start.getTime()) / 86400000);
  }

  function getDeadlineInfo(deadlineStr, referenceDate) {
    var target = parseIsoDateLocal(deadlineStr);
    if (!target) return null;
    var ref = toLocalMidnight(referenceDate || new Date());
    if (!ref) return null;
    var daysLeft = daysBetweenDates(ref, target);
    if (daysLeft === null) return null;
    var urgency = 'normal';
    if (daysLeft < 0) {
      urgency = 'closed';
    } else if (daysLeft <= 10) {
      urgency = 'critical';
    } else if (daysLeft <= 30) {
      urgency = 'soon';
    }
    return {
      dateStr: deadlineStr,
      dateObj: target,
      daysLeft: daysLeft,
      isUpcoming: daysLeft >= 0,
      urgency: urgency
    };
  }

  function getDeadlineStatus(applicationStart, applicationEnd, referenceDate) {
    var ref = toLocalMidnight(referenceDate || new Date());
    if (!ref) return 'unverified';
    var start = parseIsoDateLocal(applicationStart);
    var end = parseIsoDateLocal(applicationEnd);
    if (end && end < ref) return 'closed';
    if (start && start > ref) return 'upcoming';
    if (end && end >= ref) return 'active';
    return 'unverified';
  }

  function findOfficialNationalListing(scheme, listings) {
    if (!scheme || !listings || !Array.isArray(listings.national && listings.national.schemes)) return -1;
    var name = String(scheme.name || '').toLowerCase();
    var national = listings.national.schemes;
    for (var i = 0; i < national.length; i++) {
      var officialName = String(national[i].name || '').toLowerCase();
      if (name.indexOf('pragati') !== -1 && officialName.indexOf('pragati') !== -1 && officialName.indexOf('degree') !== -1) return i;
      if (
        name.indexOf('central sector scheme of scholarships') !== -1 &&
        officialName.indexOf('csss') !== -1
      ) return i;
      if (
        name.indexOf('means-cum-merit') !== -1 &&
        (officialName.indexOf('means-cum-merit') !== -1 || officialName.indexOf('nmmss') !== -1)
      ) return i;
      if (
        name.indexOf('post matric scholarship for sc') !== -1 &&
        officialName.indexOf('post matric scholarship') !== -1 &&
        officialName.indexOf('sc') !== -1
      ) return i;
      if (
        name.indexOf('pre matric scholarship for st') !== -1 &&
        officialName.indexOf('pre matric scholarship') !== -1 &&
        officialName.indexOf('st') !== -1
      ) return i;
      if (
        name.indexOf('wards of ex-servicemen') !== -1 &&
        officialName.indexOf('ex-servicemen') !== -1
      ) return i;
    }
    return -1;
  }

  function getDeadlineManagementItems(schemes, officialListings, referenceDate) {
    var ref = referenceDate || new Date();
    var items = [];
    var consumedNationalListings = {};
    var national = officialListings && officialListings.national && Array.isArray(officialListings.national.schemes)
      ? officialListings.national.schemes
      : [];
    var feedAgeDays = officialListings && officialListings.checkedAt
      ? daysBetweenDates(new Date(officialListings.checkedAt), ref)
      : null;
    var officialFeedChecked = feedAgeDays !== null && feedAgeDays >= 0 && feedAgeDays <= 14;

    if (Array.isArray(schemes)) {
      for (var i = 0; i < schemes.length; i++) {
        var scheme = schemes[i];
        if (!scheme || scheme.programType !== 'scholarship') continue;
        var officialIndex = findOfficialNationalListing(scheme, officialListings);
        var official = officialIndex >= 0 ? national[officialIndex] : null;
        if (official) consumedNationalListings[officialIndex] = true;
        var start = (official && official.applicationStart) || scheme.applicationStart || null;
        var end = (official && official.applicationEnd) || scheme.applicationDeadline || null;
        var sourceUrl = (official && official.sourceUrl) || scheme.verificationSource || scheme.link;
        var hasOfficialDeadline = Boolean(official && official.applicationEnd && official.sourceUrl && officialFeedChecked);
        items.push({
          source: 'curated',
          schemeId: scheme.id,
          scheme: scheme,
          title: scheme.name,
          subtitle: scheme.ministry || '',
          applicationStart: start,
          applicationEnd: end,
          status: getDeadlineStatus(start, end, ref),
          deadlineVerified: hasOfficialDeadline,
          verificationDate: officialListings && officialListings.checkedAt || scheme.verifiedOn || '',
          url: scheme.link,
          faqUrl: (official && official.faqUrl) || scheme.faqUrl || null,
          sourceUrl: sourceUrl
        });
      }
    }

    for (var n = 0; n < national.length; n++) {
      var listing = national[n];
      if (!listing || consumedNationalListings[n]) continue;
      var listingStart = listing.applicationStart || null;
      var listingEnd = listing.applicationEnd || null;
      items.push({
        source: 'official',
        schemeId: null,
        scheme: null,
        title: listing.name || 'National scholarship',
        subtitle: 'National Scholarship Portal',
        applicationStart: listingStart,
        applicationEnd: listingEnd,
        status: getDeadlineStatus(listingStart, listingEnd, ref),
        deadlineVerified: Boolean(listingEnd && listing.sourceUrl && officialFeedChecked),
        verificationDate: officialListings.checkedAt || '',
        url: listing.sourceUrl || 'https://scholarships.gov.in/All-Scholarships',
        faqUrl: listing.faqUrl || null,
        sourceUrl: listing.sourceUrl || ''
      });
    }

    var departmentDeadlines = officialListings &&
      officialListings.karnataka &&
      Array.isArray(officialListings.karnataka.departmentDeadlines)
      ? officialListings.karnataka.departmentDeadlines
      : [];
    for (var d = 0; d < departmentDeadlines.length; d++) {
      var department = departmentDeadlines[d];
      if (!department) continue;
      var departmentTitle = [department.department, department.level].filter(Boolean).join(' · ');
      var departmentEnd = department.applicationEnd || null;
      items.push({
        source: 'official',
        schemeId: null,
        scheme: null,
        title: departmentTitle || 'Karnataka department deadline',
        subtitle: 'Karnataka SSP · department-wide date, not scheme-specific',
        applicationStart: department.applicationStart || null,
        applicationEnd: departmentEnd,
        status: getDeadlineStatus(department.applicationStart, departmentEnd, ref),
        deadlineVerified: Boolean(departmentEnd && department.sourceUrl && officialFeedChecked),
        verificationDate: officialListings.checkedAt || '',
        url: department.sourceUrl || 'https://ssp.karnataka.gov.in/',
        faqUrl: null,
        sourceUrl: department.sourceUrl || 'https://ssp.karnataka.gov.in/'
      });
    }

    var statusOrder = { upcoming: 0, active: 1, closed: 2, unverified: 3 };
    items.sort(function(a, b) {
      if (statusOrder[a.status] !== statusOrder[b.status]) return statusOrder[a.status] - statusOrder[b.status];
      var aDate = parseIsoDateLocal(a.applicationEnd || a.applicationStart);
      var bDate = parseIsoDateLocal(b.applicationEnd || b.applicationStart);
      if (aDate && bDate && aDate.getTime() !== bDate.getTime()) return aDate - bDate;
      if (aDate) return -1;
      if (bDate) return 1;
      return String(a.title).localeCompare(String(b.title));
    });
    return items;
  }

  function countMatchingScholarships(matches) {
    if (!Array.isArray(matches)) return { scholarships: 0, total: 0 };
    var scholarships = 0;
    for (var i = 0; i < matches.length; i++) {
      var item = matches[i];
      if (item && item.scheme && item.scheme.programType === 'scholarship') {
        scholarships += 1;
      }
    }
    return {
      scholarships: scholarships,
      total: matches.length
    };
  }

  function getEligibilityRestrictions(scheme, profile) {
    var restrictions = [];
    var eligibility = scheme.eligibility || {};
    if (
      scheme.coverage &&
      scheme.coverage.type === 'state' &&
      Array.isArray(scheme.coverage.states) &&
      scheme.coverage.states.indexOf(profile.state) === -1
    ) restrictions.push('state coverage: ' + scheme.coverage.states.join(', '));
    if (typeof eligibility.maxIncome === 'number' && profile.income > eligibility.maxIncome) restrictions.push('income limit');
    if (eligibility.gender && eligibility.gender !== 'All' && profile.gender !== eligibility.gender) restrictions.push('gender requirement');
    if (Array.isArray(eligibility.categories) && eligibility.categories.indexOf(profile.category) === -1) restrictions.push('category requirement');
    if (Array.isArray(eligibility.education) && eligibility.education.indexOf(profile.education) === -1) restrictions.push('education level');
    if (eligibility.disabilityOnly && !profile.disability) restrictions.push('disability requirement');
    if (typeof eligibility.minAge === 'number' && profile.age < eligibility.minAge) restrictions.push('minimum age');
    if (typeof eligibility.maxAge === 'number' && profile.age > eligibility.maxAge) restrictions.push('maximum age');
    return restrictions;
  }

  // Returns scholarships that are close to a student's profile without claiming
  // that they are eligible.  This makes the "no match" state useful while
  // keeping hard requirements (such as gender or category) visible to users.
  function getAlternativeScholarships(schemes, profile, referenceDate, limit) {
    if (!Array.isArray(schemes) || !profile) return [];
    var maxItems = typeof limit === 'number' && limit > 0 ? limit : 4;
    var refDate = referenceDate || new Date();
    var alternatives = [];

    for (var i = 0; i < schemes.length; i++) {
      var s = schemes[i];
      if (
        !s ||
        !s.eligibility ||
        s.programType !== 'scholarship' ||
        !Array.isArray(s.audience) ||
        s.audience.indexOf('students') === -1
      ) continue;
      var deadlineInfo = getDeadlineInfo(s.applicationDeadline, refDate);
      var e = s.eligibility;
      var restrictions = getEligibilityRestrictions(s, profile);
      if (!restrictions.length) continue;

      var score = 100 - restrictions.length * 20;
      if (Array.isArray(e.education) && e.education.indexOf(profile.education) !== -1) score += 30;
      if (typeof e.maxIncome === 'number' && profile.income <= e.maxIncome) score += 10;
      if (deadlineInfo && deadlineInfo.isUpcoming) score += 15;
      if (deadlineInfo && !deadlineInfo.isUpcoming) score -= 80;
      alternatives.push({
        scheme: s,
        score: score,
        reasonKey: 'alternative',
        restrictions: restrictions,
        deadlineInfo: deadlineInfo,
        isClosed: Boolean(deadlineInfo && !deadlineInfo.isUpcoming)
      });
    }

    alternatives.sort(function(a, b) {
      if (a.isClosed !== b.isClosed) return a.isClosed ? 1 : -1;
      if (b.score !== a.score) return b.score - a.score;
      return a.scheme.id - b.scheme.id;
    });
    return alternatives.slice(0, maxItems);
  }

  function getRecommendedScholarships(schemes, profile, referenceDate, limit) {
    if (!Array.isArray(schemes) || !schemes.length) return [];
    var maxItems = typeof limit === 'number' && limit > 0 ? limit : 4;
    var refDate = referenceDate || new Date();

    if (profile && typeof matcherCheckEligibility === 'function') {
      var matches = matcherCheckEligibility(profile, schemes).filter(function(match) {
        return match.scheme && match.scheme.programType === 'scholarship';
      });
      var scored = matches.map(function(match) {
        var s = match.scheme;
        var score = 0;
        var deadlineInfo = getDeadlineInfo(s.applicationDeadline, refDate);
        var reasonKey = 'profile';
        var reasonCategory = '';

        if (s.programType === 'scholarship') score += 40;
        if (s.verificationStatus !== 'needs-review' && s.verifiedOn) score += 20;

        if (s.eligibility.gender && s.eligibility.gender !== 'All') {
          score += 15;
          reasonKey = 'profile';
        }
        if (Array.isArray(s.eligibility.categories) && s.eligibility.categories.length < 6) {
          score += 15;
          reasonKey = 'category';
          reasonCategory = profile.category;
        }
        if (deadlineInfo && deadlineInfo.isUpcoming) {
          score += 15;
          if (reasonKey === 'profile' && deadlineInfo.daysLeft <= 30) {
            reasonKey = 'deadline';
          }
        } else if (deadlineInfo && !deadlineInfo.isUpcoming) {
          score -= 30;
        }

        return {
          scheme: s,
          matchedCriteria: match.matchedCriteria,
          score: score,
          reasonKey: reasonKey,
          reasonCategory: reasonCategory,
          deadlineInfo: deadlineInfo
        };
      });

      scored.sort(function(a, b) {
        var aClosed = Boolean(a.deadlineInfo && !a.deadlineInfo.isUpcoming);
        var bClosed = Boolean(b.deadlineInfo && !b.deadlineInfo.isUpcoming);
        if (aClosed !== bClosed) return aClosed ? 1 : -1;
        if (b.score !== a.score) return b.score - a.score;
        return a.scheme.id - b.scheme.id;
      });

      // Exact matches always lead. If none are available, offer the least
      // restrictive alternatives, with their unmet condition clearly stated.
      return scored.length ? scored.slice(0, maxItems) : getAlternativeScholarships(schemes, profile, refDate, maxItems);
    }

    var fallback = [];
    for (var i = 0; i < schemes.length; i++) {
      var scheme = schemes[i];
      if (!scheme || scheme.programType !== 'scholarship') continue;
      var info = getDeadlineInfo(scheme.applicationDeadline, refDate);
      if (info && !info.isUpcoming) continue;
      var baseScore = 0;
      if (scheme.verificationStatus !== 'needs-review' && scheme.verifiedOn) baseScore += 25;
      if (info && info.isUpcoming) baseScore += 20;
      fallback.push({
        scheme: scheme,
        matchedCriteria: [],
        score: baseScore,
        reasonKey: info && info.isUpcoming ? 'deadline' : 'popular',
        reasonCategory: '',
        deadlineInfo: info
      });
    }

    fallback.sort(function(a, b) {
      if (b.score !== a.score) return b.score - a.score;
      return a.scheme.id - b.scheme.id;
    });

    return fallback.slice(0, maxItems);
  }

  function getUpcomingDeadlines(schemes, officialListings, profile, referenceDate, options) {
    var opts = options || {};
    var windowDays = typeof opts.windowDays === 'number' ? opts.windowDays : 60;
    var refDate = referenceDate || new Date();
    var items = [];
    var seenKeys = {};

    var matchedIds = {};
    if (profile && Array.isArray(schemes) && typeof matcherCheckEligibility === 'function') {
      var matches = matcherCheckEligibility(profile, schemes);
      for (var m = 0; m < matches.length; m++) {
        matchedIds[matches[m].scheme.id] = true;
      }
    }

    if (Array.isArray(schemes)) {
      for (var i = 0; i < schemes.length; i++) {
        var s = schemes[i];
        if (!s || !s.applicationDeadline) continue;
        var info = getDeadlineInfo(s.applicationDeadline, refDate);
        if (!info || !info.isUpcoming || info.daysLeft > windowDays) continue;
        seenKeys['curated:' + s.id] = true;
        items.push({
          source: 'curated',
          schemeId: s.id,
          scheme: s,
          title: s.name,
          subtitle: s.ministry,
          deadline: info,
          matchesProfile: Boolean(matchedIds[s.id]),
          url: s.link
        });
      }
    }

    if (officialListings) {
      var includeKarnataka = !profile || !profile.state || profile.state === 'Karnataka';
      if (
        includeKarnataka &&
        officialListings.karnataka &&
        Array.isArray(officialListings.karnataka.departmentDeadlines)
      ) {
        var deptDeadlines = officialListings.karnataka.departmentDeadlines;
        for (var k = 0; k < deptDeadlines.length; k++) {
          var d = deptDeadlines[k];
          if (!d || !d.applicationEnd) continue;
          var dInfo = getDeadlineInfo(d.applicationEnd, refDate);
          if (!dInfo || !dInfo.isUpcoming || dInfo.daysLeft > windowDays) continue;
          var deptTitle = [d.department, d.level].filter(Boolean).join(' · ');
          var deptKey = 'official-ka:' + deptTitle.toLowerCase() + ':' + d.applicationEnd;
          if (seenKeys[deptKey]) continue;
          seenKeys[deptKey] = true;
          items.push({
            source: 'official',
            origin: 'karnataka',
            schemeId: null,
            title: deptTitle,
            subtitle: 'Karnataka SSP',
            deadline: dInfo,
            matchesProfile: false,
            url: d.sourceUrl || 'https://ssp.karnataka.gov.in/'
          });
        }
      }

      if (officialListings.national && Array.isArray(officialListings.national.schemes)) {
        var natSchemes = officialListings.national.schemes;
        for (var n = 0; n < natSchemes.length; n++) {
          var ns = natSchemes[n];
          if (!ns || !ns.applicationEnd) continue;
          var nInfo = getDeadlineInfo(ns.applicationEnd, refDate);
          if (!nInfo || !nInfo.isUpcoming || nInfo.daysLeft > windowDays) continue;
          var natKey = 'official-nat:' + (ns.name || '').toLowerCase() + ':' + ns.applicationEnd;
          if (seenKeys[natKey]) continue;
          seenKeys[natKey] = true;
          items.push({
            source: 'official',
            origin: 'national',
            schemeId: null,
            title: ns.name || 'National Scholarship',
            subtitle: 'National Scholarship Portal',
            deadline: nInfo,
            matchesProfile: false,
            url: ns.specificationsUrl || ns.sourceUrl || 'https://scholarships.gov.in/All-Scholarships'
          });
        }
      }
    }

    items.sort(function(a, b) {
      if (a.deadline.daysLeft !== b.deadline.daysLeft) {
        return a.deadline.daysLeft - b.deadline.daysLeft;
      }
      if (a.matchesProfile !== b.matchesProfile) {
        return a.matchesProfile ? -1 : 1;
      }
      if (a.source !== b.source) {
        return a.source === 'curated' ? -1 : 1;
      }
      return String(a.title).localeCompare(String(b.title));
    });

    return items;
  }

  function searchSchemes(schemes, query, getLocalizedText) {
    if (!Array.isArray(schemes)) return [];
    var trimmed = String(query == null ? '' : query).trim().toLowerCase();
    if (!trimmed) return [];
    var tokens = trimmed.split(/\s+/).filter(Boolean);
    var matches = [];

    for (var i = 0; i < schemes.length; i++) {
      var s = schemes[i];
      if (!s) continue;
      var parts = [
        s.name,
        s.ministry,
        s.category,
        s.programType,
        s.description,
        s.benefit,
        s.availability,
        s.eligibility && s.eligibility.note
      ];
      if (typeof getLocalizedText === 'function') {
        parts.push(
          getLocalizedText(s, 'name'),
          getLocalizedText(s, 'ministry'),
          getLocalizedText(s, 'category'),
          getLocalizedText(s, 'description'),
          getLocalizedText(s, 'benefit'),
          getLocalizedText(s, 'eligibilityNote')
        );
      }
      var haystack = parts.filter(Boolean).join(' ').toLowerCase();
      var allMatch = true;
      for (var t = 0; t < tokens.length; t++) {
        if (haystack.indexOf(tokens[t]) === -1) {
          allMatch = false;
          break;
        }
      }
      if (allMatch) {
        matches.push(s);
      }
    }
    return matches;
  }

  function toggleBookmarkList(bookmarkedIds, schemeId) {
    var list = Array.isArray(bookmarkedIds) ? bookmarkedIds.slice() : [];
    var idx = list.indexOf(schemeId);
    if (idx === -1) {
      list.unshift(schemeId);
    } else {
      list.splice(idx, 1);
    }
    return list;
  }

  function recordViewedList(recentlyViewed, schemeId, viewedAtIso, maxItems) {
    var cap = typeof maxItems === 'number' && maxItems > 0 ? maxItems : 6;
    var list = Array.isArray(recentlyViewed) ? recentlyViewed : [];
    var filtered = [];
    for (var i = 0; i < list.length; i++) {
      if (list[i] && list[i].id !== schemeId) {
        filtered.push(list[i]);
      }
    }
    filtered.unshift({
      id: schemeId,
      viewedAt: viewedAtIso || new Date().toISOString()
    });
    return filtered.slice(0, cap);
  }

  function recordSearchList(recentSearches, entry, maxItems) {
    if (!entry) return Array.isArray(recentSearches) ? recentSearches.slice() : [];
    var cap = typeof maxItems === 'number' && maxItems > 0 ? maxItems : 6;
    var list = Array.isArray(recentSearches) ? recentSearches : [];
    var filtered = [];
    var normalizedQuery = entry.type === 'keyword' && entry.query
      ? entry.query.trim().toLowerCase()
      : '';

    for (var i = 0; i < list.length; i++) {
      var item = list[i];
      if (!item) continue;
      if (entry.type === 'keyword' && item.type === 'keyword') {
        if ((item.query || '').trim().toLowerCase() === normalizedQuery) continue;
      } else if (entry.type === 'profile' && item.type === 'profile') {
        if (item.label && item.label === entry.label) continue;
      }
      filtered.push(item);
    }

    filtered.unshift(entry);
    return filtered.slice(0, cap);
  }

  function getSchemeFundingCriteria(scheme) {
    if (!scheme) return [];
    if (Array.isArray(scheme.fundingCriteria) && scheme.fundingCriteria.length) {
      return scheme.fundingCriteria.slice();
    }
    var inferred = [];
    var desc = ((scheme.description || '') + ' ' + (scheme.name || '')).toLowerCase();
    if (desc.indexOf('merit') !== -1) inferred.push('merit-based');
    if (scheme.eligibility && typeof scheme.eligibility.maxIncome === 'number') {
      inferred.push('need-based');
    }
    if (
      scheme.eligibility &&
      ((scheme.eligibility.gender && scheme.eligibility.gender !== 'All') ||
        (Array.isArray(scheme.eligibility.categories) && scheme.eligibility.categories.length < 6) ||
        scheme.eligibility.disabilityOnly)
    ) {
      inferred.push('special-category');
    }
    return inferred;
  }

  function matchesCategoryNav(scheme, navCategory) {
    if (!scheme) return false;
    if (!navCategory || navCategory === 'all') return true;
    if (navCategory === 'loans-and-training') {
      return scheme.programType !== 'scholarship';
    }
    return scheme.category === navCategory;
  }

  function getCategoryNavCounts(schemes) {
    var counts = {
      all: 0,
      Education: 0,
      'SC/ST/OBC': 0,
      Women: 0,
      'loans-and-training': 0
    };
    if (!Array.isArray(schemes)) return counts;
    counts.all = schemes.length;
    for (var i = 0; i < schemes.length; i++) {
      var s = schemes[i];
      if (!s) continue;
      if (s.category === 'Education') counts.Education += 1;
      if (s.category === 'SC/ST/OBC') counts['SC/ST/OBC'] += 1;
      if (s.category === 'Women') counts.Women += 1;
      if (s.programType !== 'scholarship') counts['loans-and-training'] += 1;
    }
    return counts;
  }

  function matchesBenefitRange(scheme, benefitFilter) {
    if (!scheme) return false;
    if (!benefitFilter || benefitFilter === 'all') return true;
    var range = scheme.benefitRange;
    if (benefitFilter === 'variable') return !range;
    if (!range || typeof range.min !== 'number' || typeof range.max !== 'number') {
      return false;
    }
    if (benefitFilter === 'up-to-15000') return range.min <= 15000;
    if (benefitFilter === '15000-to-35000') return range.max >= 15000 && range.min <= 35000;
    if (benefitFilter === 'above-35000') return range.max > 35000;
    return true;
  }

  function getSchemeProviders(schemes, officialListings) {
    var seen = {};
    var providers = [];

    function addProvider(name) {
      var trimmed = String(name || '').trim();
      if (!trimmed) return;
      var key = trimmed.toLowerCase();
      if (seen[key]) return;
      seen[key] = true;
      providers.push(trimmed);
    }

    if (Array.isArray(schemes)) {
      for (var i = 0; i < schemes.length; i++) {
        if (schemes[i] && schemes[i].ministry) addProvider(schemes[i].ministry);
      }
    }

    if (officialListings && officialListings.karnataka && Array.isArray(officialListings.karnataka.schemes)) {
      var kaSchemes = officialListings.karnataka.schemes;
      for (var k = 0; k < kaSchemes.length; k++) {
        if (kaSchemes[k] && kaSchemes[k].department) addProvider(kaSchemes[k].department);
      }
    }
    if (officialListings && officialListings.national && Array.isArray(officialListings.national.schemes)) {
      addProvider('National Scholarship Portal');
    }

    providers.sort(function(a, b) {
      return a.localeCompare(b);
    });
    return providers;
  }

  function discoverSchemes(schemes, filters, getLocalizedText) {
    if (!Array.isArray(schemes)) return [];
    var opts = filters || {};
    var query = String(opts.query == null ? '' : opts.query).trim().toLowerCase();
    var tokens = query ? query.split(/\s+/).filter(Boolean) : [];
    var provider = String(opts.provider == null ? '' : opts.provider).trim().toLowerCase();
    var fundingType = opts.fundingType || 'all';
    var benefitFilter = opts.benefitFilter || 'all';
    var category = opts.category || 'all';

    var results = [];
    for (var i = 0; i < schemes.length; i++) {
      var s = schemes[i];
      if (!s) continue;
      if (!matchesCategoryNav(s, category)) continue;
      if (!matchesBenefitRange(s, benefitFilter)) continue;

      if (fundingType !== 'all') {
        var criteria = getSchemeFundingCriteria(s);
        if (criteria.indexOf(fundingType) === -1) continue;
      }

      if (provider && provider !== 'all') {
        var ministryEn = String(s.ministry || '').toLowerCase();
        var ministryLoc = typeof getLocalizedText === 'function'
          ? String(getLocalizedText(s, 'ministry') || '').toLowerCase()
          : '';
        if (ministryEn.indexOf(provider) === -1 && ministryLoc.indexOf(provider) === -1) {
          continue;
        }
      }

      if (tokens.length) {
        var parts = [
          s.name,
          s.ministry,
          s.category,
          s.programType,
          s.description,
          s.benefit,
          s.availability,
          s.eligibility && s.eligibility.note
        ];
        if (typeof getLocalizedText === 'function') {
          parts.push(
            getLocalizedText(s, 'name'),
            getLocalizedText(s, 'ministry'),
            getLocalizedText(s, 'category'),
            getLocalizedText(s, 'description'),
            getLocalizedText(s, 'benefit'),
            getLocalizedText(s, 'eligibilityNote')
          );
        }
        var haystack = parts.filter(Boolean).join(' ').toLowerCase();
        var allMatch = true;
        for (var t = 0; t < tokens.length; t++) {
          if (haystack.indexOf(tokens[t]) === -1) {
            allMatch = false;
            break;
          }
        }
        if (!allMatch) continue;
      }

      results.push(s);
    }

    return results;
  }

  function classifyOfficialListing(name, department) {
    var text = ((name || '') + ' ' + (department || '')).toLowerCase();
    var funding = [];
    if (
      text.indexOf('merit') !== -1 ||
      text.indexOf('prathibha') !== -1 ||
      text.indexOf('raman') !== -1 ||
      text.indexOf('talent') !== -1 ||
      text.indexOf('fellowship') !== -1
    ) {
      funding.push('merit-based');
    }
    if (
      text.indexOf('welfare') !== -1 ||
      text.indexOf('income') !== -1 ||
      text.indexOf('reimbursement') !== -1 ||
      text.indexOf('vidyasiri') !== -1 ||
      text.indexOf('beedi') !== -1 ||
      text.indexOf('construction') !== -1 ||
      text.indexOf('ews') !== -1
    ) {
      funding.push('need-based');
    }
    if (
      /\bsc\b/.test(text) ||
      /\bst\b/.test(text) ||
      text.indexOf('scst') !== -1 ||
      text.indexOf('scheduled') !== -1 ||
      text.indexOf('obc') !== -1 ||
      text.indexOf('minority') !== -1 ||
      text.indexOf('minorities') !== -1 ||
      text.indexOf('tribal') !== -1 ||
      text.indexOf('backward') !== -1 ||
      text.indexOf('girl') !== -1 ||
      text.indexOf('women') !== -1 ||
      text.indexOf('disab') !== -1 ||
      text.indexOf('sainik') !== -1 ||
      text.indexOf('weavers') !== -1 ||
      text.indexOf('taxi') !== -1 ||
      text.indexOf('fisheries') !== -1
    ) {
      funding.push('special-category');
    }

    var category = 'Education';
    if (
      text.indexOf('girl') !== -1 ||
      text.indexOf('women') !== -1 ||
      text.indexOf('honamma') !== -1 ||
      text.indexOf('honnamma') !== -1 ||
      text.indexOf('chennamma') !== -1 ||
      text.indexOf('pragati') !== -1
    ) {
      category = 'Women';
    } else if (
      /\bsc\b/.test(text) ||
      /\bst\b/.test(text) ||
      text.indexOf('scst') !== -1 ||
      text.indexOf('scheduled caste') !== -1 ||
      text.indexOf('scheduled tribe') !== -1 ||
      text.indexOf('obc') !== -1 ||
      text.indexOf('backward classes') !== -1 ||
      text.indexOf('minority') !== -1 ||
      text.indexOf('minorities') !== -1
    ) {
      category = 'SC/ST/OBC';
    }

    return {
      funding: funding,
      category: category
    };
  }

  function discoverOfficialListings(officialListings, filters) {
    if (!officialListings) return [];
    var opts = filters || {};
    var benefitFilter = opts.benefitFilter || 'all';
    if (benefitFilter !== 'all' && benefitFilter !== 'variable') return [];
    if (opts.category === 'loans-and-training') return [];

    var query = String(opts.query == null ? '' : opts.query).trim().toLowerCase();
    var tokens = query ? query.split(/\s+/).filter(Boolean) : [];
    var provider = String(opts.provider == null ? '' : opts.provider).trim().toLowerCase();
    var fundingType = opts.fundingType || 'all';
    var category = opts.category || 'all';

    var items = [];
    if (officialListings.karnataka && Array.isArray(officialListings.karnataka.schemes)) {
      var ka = officialListings.karnataka.schemes;
      for (var i = 0; i < ka.length; i++) {
        var ks = ka[i];
        if (!ks || !ks.name) continue;
        items.push({
          origin: 'karnataka',
          name: ks.name,
          provider: ks.department || 'Karnataka SSP',
          level: ks.level || '',
          applicationEnd: null,
          url: ks.sourceUrl || 'https://ssp.karnataka.gov.in/'
        });
      }
    }
    if (officialListings.national && Array.isArray(officialListings.national.schemes)) {
      var nat = officialListings.national.schemes;
      for (var n = 0; n < nat.length; n++) {
        var ns = nat[n];
        if (!ns || !ns.name) continue;
        items.push({
          origin: 'national',
          name: ns.name,
          provider: 'National Scholarship Portal',
          level: '',
          applicationEnd: ns.applicationEnd || null,
          url: ns.specificationsUrl || ns.sourceUrl || 'https://scholarships.gov.in/All-Scholarships'
        });
      }
    }

    var matches = [];
    for (var j = 0; j < items.length; j++) {
      var item = items[j];
      var meta = classifyOfficialListing(item.name, item.provider);
      if (category !== 'all' && meta.category !== category) continue;
      if (fundingType !== 'all' && meta.funding.indexOf(fundingType) === -1) continue;
      if (provider && provider !== 'all') {
        var hayProv = (item.provider + ' ' + item.name).toLowerCase();
        if (hayProv.indexOf(provider) === -1) continue;
      }
      if (tokens.length) {
        var hay = (item.name + ' ' + item.provider + ' ' + item.level).toLowerCase();
        var ok = true;
        for (var t = 0; t < tokens.length; t++) {
          if (hay.indexOf(tokens[t]) === -1) {
            ok = false;
            break;
          }
        }
        if (!ok) continue;
      }
      matches.push(item);
    }
    return matches;
  }

  function getRelatedScholarships(schemes, selectedScheme, limit, profile, referenceDate) {
    if (!Array.isArray(schemes) || !selectedScheme) return [];
    var maxItems = typeof limit === 'number' && limit > 0 ? limit : 3;
    var refDate = referenceDate || new Date();
    var selectedCriteria = getSchemeFundingCriteria(selectedScheme);
    var selectedEdu = (selectedScheme.eligibility && selectedScheme.eligibility.education) || [];
    var selectedRange = selectedScheme.benefitRange;
    var scored = [];

    for (var i = 0; i < schemes.length; i++) {
      var candidate = schemes[i];
      if (!candidate || candidate.id === selectedScheme.id) continue;
      if (selectedScheme.programType === 'scholarship' && candidate.programType !== 'scholarship') continue;
      if (selectedScheme.programType === 'scholarship' && (!Array.isArray(candidate.audience) || candidate.audience.indexOf('students') === -1)) continue;

      var score = 0;
      if (candidate.category === selectedScheme.category) score += 35;
      if (candidate.programType === selectedScheme.programType) score += 15;
      if (candidate.ministry && candidate.ministry === selectedScheme.ministry) score += 15;

      var candCriteria = getSchemeFundingCriteria(candidate);
      for (var c = 0; c < candCriteria.length; c++) {
        if (selectedCriteria.indexOf(candCriteria[c]) !== -1) score += 20;
      }

      var candEdu = (candidate.eligibility && candidate.eligibility.education) || [];
      var eduOverlap = 0;
      for (var e = 0; e < candEdu.length; e++) {
        if (selectedEdu.indexOf(candEdu[e]) !== -1) eduOverlap += 1;
      }
      if (eduOverlap > 0) score += Math.min(12, eduOverlap * 4);

      var benefitSimilarity = false;
      var candidateRange = candidate.benefitRange;
      if (
        selectedRange &&
        candidateRange &&
        typeof selectedRange.min === 'number' &&
        typeof selectedRange.max === 'number' &&
        typeof candidateRange.min === 'number' &&
        typeof candidateRange.max === 'number'
      ) {
        var rangesOverlap = candidateRange.min <= selectedRange.max && selectedRange.min <= candidateRange.max;
        var selectedMidpoint = (selectedRange.min + selectedRange.max) / 2;
        var candidateMidpoint = (candidateRange.min + candidateRange.max) / 2;
        var relativeDifference = Math.abs(selectedMidpoint - candidateMidpoint) / Math.max(selectedMidpoint, candidateMidpoint, 1);
        benefitSimilarity = rangesOverlap || relativeDifference <= 0.25;
        if (benefitSimilarity) score += 20;
      }

      var restrictions = profile ? getEligibilityRestrictions(candidate, profile) : [];
      var matchesProfile = Boolean(profile && !restrictions.length);
      if (profile) score += matchesProfile ? 30 : -restrictions.length * 10;
      var deadlineInfo = getDeadlineInfo(candidate.applicationDeadline, refDate);
      var isClosed = Boolean(deadlineInfo && !deadlineInfo.isUpcoming);
      if (deadlineInfo && deadlineInfo.isUpcoming) score += 15;
      if (isClosed) score -= 80;

      if (score > 0) {
        scored.push({
          scheme: candidate,
          score: score,
          matchesProfile: matchesProfile,
          restrictions: restrictions,
          benefitSimilarity: benefitSimilarity,
          deadlineInfo: deadlineInfo,
          isClosed: isClosed
        });
      }
    }

    scored.sort(function(a, b) {
      if (a.isClosed !== b.isClosed) return a.isClosed ? 1 : -1;
      if (profile && a.matchesProfile !== b.matchesProfile) return a.matchesProfile ? -1 : 1;
      if (b.score !== a.score) return b.score - a.score;
      return a.scheme.id - b.scheme.id;
    });

    return scored.slice(0, maxItems);
  }

  return {
    escapeHtml: escapeHtml,
    parseIsoDateLocal: parseIsoDateLocal,
    daysBetweenDates: daysBetweenDates,
    getDeadlineInfo: getDeadlineInfo,
    getDeadlineStatus: getDeadlineStatus,
    getDeadlineManagementItems: getDeadlineManagementItems,
    countMatchingScholarships: countMatchingScholarships,
    getAlternativeScholarships: getAlternativeScholarships,
    getRecommendedScholarships: getRecommendedScholarships,
    getUpcomingDeadlines: getUpcomingDeadlines,
    searchSchemes: searchSchemes,
    toggleBookmarkList: toggleBookmarkList,
    recordViewedList: recordViewedList,
    recordSearchList: recordSearchList,
    getSchemeFundingCriteria: getSchemeFundingCriteria,
    matchesCategoryNav: matchesCategoryNav,
    getCategoryNavCounts: getCategoryNavCounts,
    matchesBenefitRange: matchesBenefitRange,
    getSchemeProviders: getSchemeProviders,
    discoverSchemes: discoverSchemes,
    discoverOfficialListings: discoverOfficialListings,
    getRelatedScholarships: getRelatedScholarships
  };
});
