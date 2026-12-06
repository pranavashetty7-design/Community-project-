// Form submission
var form = document.getElementById('eligibility-form');
var resultsSection = document.getElementById('results-section');
var resultsList = document.getElementById('results-list');
var resultsSummary = document.getElementById('results-summary');
var noResults = document.getElementById('no-results');
var matchedSchemes = [];
var schemes = [];
var schemesLoaded = false;
var dataStatus = document.getElementById('data-status');
var networkStatus = document.getElementById('network-status');
var languageStatus = document.getElementById('language-status');
var submitButton = form.querySelector('button[type="submit"]');
var languageButtons = document.querySelectorAll('.language-btn');
var currentLanguage = 'en';
var currentDataStatus = 'loading';
var kannadaTranslations = null;
var languageLoading = false;
var requestedLanguage = 'en';
var openSchemeId = null;
var selectedState = '';
var officialListings = null;
var officialListingsPromise = null;
var officialListingsLoading = false;
var officialListingsError = false;
var cachedResponseSeen = false;
var cacheUpdateFailed = false;
var cacheUnavailable = false;
var lastFocusedElement = null;
var staleAfterDays = 14;
var studentProfile = null;
var bookmarkedIds = [];
var recentlyViewed = [];
var recentSearches = [];
var activeSearchQuery = '';
var activeDiscoveryCategory = 'all';
var comparedSchemeIds = [];

function findSchemeById(id) {
  for (var i = 0; i < schemes.length; i++) {
    if (schemes[i].id === id) return schemes[i];
  }
  return null;
}

function comparisonEligibility(scheme) {
  var e = scheme.eligibility || {};
  var parts = [];
  if (e.education && e.education.length) parts.push(uiText('comparison.education', 'Education') + ': ' + e.education.map(function(level) { return displayLabel('educationLevels', level); }).join(', '));
  if (e.categories && e.categories.length) parts.push(uiText('comparison.categories', 'Categories') + ': ' + e.categories.map(function(category) { return uiText('category.' + category, category); }).join(', '));
  if (e.gender && e.gender !== 'All') parts.push(uiText('comparison.gender', 'Gender') + ': ' + displayLabel('genders', e.gender));
  if (typeof e.minAge === 'number' || typeof e.maxAge === 'number') {
    var ageRange = typeof e.minAge === 'number' && typeof e.maxAge === 'number'
      ? e.minAge + '–' + e.maxAge
      : (typeof e.minAge === 'number' ? '≥ ' + e.minAge : '≤ ' + e.maxAge);
    parts.push(uiText('comparison.age', 'Age') + ': ' + ageRange);
  }
  if (typeof e.maxIncome === 'number') parts.push(uiText('comparison.income', 'Family income up to') + ' ₹' + e.maxIncome.toLocaleString('en-IN'));
  if (e.disabilityOnly) parts.push(uiText('comparison.disabilityOnly', 'Applicants with disabilities only'));
  if (scheme.coverage && scheme.coverage.type === 'state' && Array.isArray(scheme.coverage.states) && scheme.coverage.states.length) {
    parts.push(uiText('comparison.stateCoverage', 'State coverage') + ': ' + scheme.coverage.states.join(', '));
  }
  if (e.note) parts.push(e.note);
  return parts.length ? parts.join('; ') : uiText('comparison.checkConditions', 'See official scheme conditions');
}

function updateCompareButtons(clickedButton) {
  var buttons = document.querySelectorAll('.compare-btn');
  var clickedButtonFound = false;
  for (var i = 0; i < buttons.length; i++) {
    var button = buttons[i];
    if (button === clickedButton) clickedButtonFound = true;
    var id = Number(button.getAttribute('data-scheme-id'));
    var isSelected = comparedSchemeIds.indexOf(id) !== -1;
    button.setAttribute('aria-pressed', isSelected ? 'true' : 'false');
    button.textContent = isSelected
      ? uiText('comparison.selectedButton', '✓ Selected to compare')
      : uiText('comparison.compareButton', 'Compare');
  }
  if (clickedButton && !clickedButtonFound) {
    var clickedSelected = comparedSchemeIds.indexOf(Number(clickedButton.getAttribute('data-scheme-id'))) !== -1;
    clickedButton.setAttribute('aria-pressed', clickedSelected ? 'true' : 'false');
    clickedButton.textContent = clickedSelected
      ? uiText('comparison.selectedButton', '✓ Selected to compare')
      : uiText('comparison.compareButton', 'Compare');
  }
}

function renderComparison() {
  var selection = document.getElementById('comparison-selection');
  var results = document.getElementById('comparison-results');
  var status = document.getElementById('comparison-status');
  var clearBtn = document.getElementById('clear-comparison');
  if (!selection || !results || !status) return;
  var selected = comparedSchemeIds.map(findSchemeById).filter(Boolean);
  selection.textContent = ''; results.textContent = '';
  if (clearBtn) clearBtn.style.display = selected.length ? 'inline-block' : 'none';
  status.textContent = selected.length < 2
    ? (selected.length
      ? uiText('comparison.selectAnother', 'Select one more scholarship to start comparing.')
      : uiText('comparison.instructions', 'Select two or more scholarships to compare benefits, eligibility, documents, deadlines, and renewal conditions.'))
    : uiText('comparison.selectedCount', '{count} scholarships selected for comparison.').replace('{count}', selected.length);
  selected.forEach(function(scheme) {
    var chip = document.createElement('span'); chip.className = 'comparison-chip'; chip.appendChild(document.createTextNode(schemeText(scheme, 'name') + ' '));
    var remove = document.createElement('button'); remove.type = 'button'; remove.textContent = '×'; remove.setAttribute('aria-label', uiText('comparison.remove', 'Remove') + ' ' + schemeText(scheme, 'name'));
    remove.addEventListener('click', function() { toggleComparison(scheme.id); }); chip.appendChild(remove); selection.appendChild(chip);
  });
  updateCompareButtons();
  if (selected.length < 2) return;
  var fields = [
    [uiText('comparison.benefit', 'Financial benefit'), function(s) { return schemeText(s, 'benefit'); }],
    [uiText('comparison.eligibility', 'Eligibility requirements'), comparisonEligibility],
    [uiText('comparison.documents', 'Required documents'), function(s) { return schemeDocuments(s).join(', ') || uiText('comparison.notListed', 'Not listed'); }],
    [uiText('comparison.deadline', 'Application deadline'), function(s) {
      var d = DashboardHelpers.getDeadlineInfo(s.applicationDeadline, new Date());
      if (!s.applicationDeadline) return uiText('comparison.deadlineNotListed', 'Not listed — check the official portal');
      if (!d) return formatListingDate(s.applicationDeadline) + ' (' + uiText('comparison.statusUnknown', 'status unknown') + ')';
      return formatListingDate(s.applicationDeadline) + (d.isUpcoming
        ? ' (' + uiText('comparison.open', 'Open / confirm') + ')'
        : ' (' + uiText('comparison.closed', 'Closed') + ')');
    }],
    [uiText('comparison.renewal', 'Renewal conditions'), function(s) {
      var eligibilityNote = s.eligibility && s.eligibility.note;
      if (s.renewalConditions) return s.renewalConditions;
      if (eligibilityNote && /(renewal|continuation)/i.test(eligibilityNote)) return eligibilityNote;
      return uiText('comparison.renewalNotListed', 'Not listed — confirm renewal and academic-progress rules on the official portal.');
    }]
  ];
  var table = document.createElement('table'); table.className = 'comparison-table';
  var thead = document.createElement('thead'); var header = document.createElement('tr'); header.appendChild(document.createElement('th')).textContent = uiText('comparison.heading', 'Compare');
  selected.forEach(function(s) { var th = document.createElement('th'); th.textContent = schemeText(s, 'name'); header.appendChild(th); }); thead.appendChild(header); table.appendChild(thead);
  var tbody = document.createElement('tbody');
  fields.forEach(function(field) { var row = document.createElement('tr'); var label = document.createElement('th'); label.scope = 'row'; label.textContent = field[0]; row.appendChild(label); var values = selected.map(field[1]); var differs = values.some(function(value) { return value !== values[0]; }); values.forEach(function(value) { var cell = document.createElement('td'); cell.textContent = value; if (differs) cell.className = 'comparison-difference'; row.appendChild(cell); }); tbody.appendChild(row); });
  table.appendChild(tbody); results.appendChild(table);
  var note = document.createElement('p'); note.className = 'comparison-note'; note.textContent = uiText('comparison.note', 'Highlighted cells show important differences. Always confirm current rules on the official portal.'); results.appendChild(note);
}

function toggleComparison(id, clickedButton) {
  var scheme = findSchemeById(id);
  if (!scheme || scheme.programType !== 'scholarship') return;
  var pos = comparedSchemeIds.indexOf(id);
  if (pos === -1) comparedSchemeIds.push(id);
  else comparedSchemeIds.splice(pos, 1);
  renderComparison();
  updateCompareButtons(clickedButton);
}

function createCompareButton(id) {
  var btn = document.createElement('button');
  var selected = comparedSchemeIds.indexOf(id) !== -1;
  btn.type = 'button';
  btn.className = 'compare-btn';
  btn.setAttribute('data-scheme-id', id);
  btn.setAttribute('aria-pressed', selected ? 'true' : 'false');
  btn.textContent = selected
    ? uiText('comparison.selectedButton', '✓ Selected to compare')
    : uiText('comparison.compareButton', 'Compare');
  btn.addEventListener('click', function() { toggleComparison(id, btn); });
  return btn;
}

function appendCompareButton(parent, id) {
  var scheme = findSchemeById(id);
  if (scheme && scheme.programType === 'scholarship') {
    parent.appendChild(createCompareButton(id));
  }
}

function renderRelatedScholarships(scheme, parent) {
  if (scheme.programType !== 'scholarship') return;
  var related = DashboardHelpers.getRelatedScholarships(schemes, scheme, 3, studentProfile, new Date());
  if (!related.length) return;

  var section = document.createElement('section');
  section.className = 'related-scholarships';
  var heading = document.createElement('h3');
  heading.textContent = uiText('related.title', 'Related scholarships');
  section.appendChild(heading);
  var note = document.createElement('p');
  note.textContent = studentProfile
    ? uiText('related.profileNote', 'Suggestions are ranked by your education level, eligibility fit, and benefit similarity. Check all scheme-specific conditions.')
    : uiText('related.generalNote', 'These scholarships have similar categories, study levels, funding aims, or benefits.');
  section.appendChild(note);

  related.forEach(function(item) {
    var card = document.createElement('div');
    card.className = 'related-scholarship';
    var title = document.createElement('h4');
    title.textContent = schemeText(item.scheme, 'name');
    card.appendChild(title);
    var reason = item.matchesProfile
      ? uiText('dashboard.recommended.reason.profile', 'Matches your profile')
      : (item.restrictions.length
        ? uiText('related.checkEligibility', 'Review eligibility: ') + formatRestrictionList(item.restrictions)
        : uiText('related.similarBenefits', 'Similar benefits or study level'));
    var reasonElement = document.createElement('p');
    reasonElement.className = 'related-reason';
    reasonElement.textContent = item.benefitSimilarity
      ? reason + ' · ' + uiText('related.benefitSimilarity', 'similar benefit range')
      : reason;
    card.appendChild(reasonElement);
    var benefit = document.createElement('p');
    benefit.textContent = schemeText(item.scheme, 'benefit');
    card.appendChild(benefit);
    var deadline = createDeadlinePill(item.deadlineInfo);
    if (deadline) card.appendChild(deadline);
    var actions = document.createElement('div');
    actions.className = 'mini-scheme-actions';
    var details = document.createElement('button');
    details.type = 'button';
    details.className = 'mini-link-btn';
    details.textContent = uiText('card.details', 'View Details');
    details.addEventListener('click', function() { openModal(item.scheme.id); });
    actions.appendChild(details);
    appendCompareButton(actions, item.scheme.id);
    card.appendChild(actions);
    section.appendChild(card);
  });
  parent.appendChild(section);
}

function isBookmarked(id) {
  return bookmarkedIds.indexOf(id) !== -1;
}

function toggleBookmark(id) {
  bookmarkedIds = DashboardHelpers.toggleBookmarkList(bookmarkedIds, id);
  renderDashboard();
  if (resultsSection.style.display !== 'none') {
    showResults(getVisibleFilteredSchemes());
  }
  if (openSchemeId === id) {
    openModal(id, true);
  }
}

function recordRecentlyViewed(id) {
  recentlyViewed = DashboardHelpers.recordViewedList(recentlyViewed, id, new Date().toISOString(), 6);
  renderDashboard();
}

function recordSearchHistory(entry) {
  recentSearches = DashboardHelpers.recordSearchList(recentSearches, entry, 6);
  renderDashboard();
}

function getVisibleFilteredSchemes() {
  var activeFilter = document.querySelector('.filter-btn.active');
  var filter = activeFilter ? activeFilter.getAttribute('data-filter') : 'All';
  if (filter === 'All') return matchedSchemes;
  var filtered = [];
  for (var i = 0; i < matchedSchemes.length; i++) {
    if (matchedSchemes[i].scheme.category === filter) filtered.push(matchedSchemes[i]);
  }
  return filtered;
}

function fillFormFromProfile(profile) {
  if (!profile) return;
  if (typeof profile.age === 'number' && !isNaN(profile.age)) document.getElementById('age').value = String(profile.age);
  if (profile.gender) document.getElementById('gender').value = profile.gender;
  if (profile.category) document.getElementById('category').value = profile.category;
  if (profile.education) document.getElementById('education').value = profile.education;
  if (typeof profile.income === 'number' && !isNaN(profile.income)) document.getElementById('income').value = String(profile.income);
  if (profile.state) document.getElementById('state').value = profile.state;
  document.getElementById('disability').value = profile.disability ? 'Yes' : 'No';
}

function formatProfileSummary(profile) {
  if (!profile) return '';
  return [
    displayLabel('educationLevels', profile.education),
    uiText('category.' + profile.category, profile.category),
    displayLabel('genders', profile.gender),
    profile.state
  ].filter(Boolean).join(' · ');
}

function isStale(checkedAt) {
  if (!checkedAt) return true;
  var checkedDate = new Date(checkedAt);
  if (isNaN(checkedDate.getTime())) return true;
  return Date.now() - checkedDate.getTime() > staleAfterDays * 24 * 60 * 60 * 1000;
}

function updateNetworkStatus() {
  var key;
  var fallback;
  if (!navigator.onLine) {
    key = 'network.offline';
    fallback = 'Offline. Cached information may be unavailable or outdated.';
  } else if (cacheUnavailable) {
    key = 'network.unavailable';
    fallback = 'Offline support could not be initialized. Keep this page open while connected.';
  } else if (cacheUpdateFailed) {
    key = 'network.updateFailed';
    fallback = 'An update could not be cached. The downloaded information remains visible; the offline copy may be old or unavailable.';
  } else if (cachedResponseSeen) {
    key = 'network.cached';
    fallback = 'You are viewing cached information, which may be outdated.';
  } else if (schemesLoaded || officialListings) {
    key = 'network.online';
    fallback = 'Connected. Checked dates are shown with scheme information.';
  } else {
    key = 'network.checking';
    fallback = 'Checking connection and saved information...';
  }
  networkStatus.textContent = uiText(key, fallback);
  networkStatus.className = !navigator.onLine || cachedResponseSeen || cacheUpdateFailed
    || cacheUnavailable
    ? 'network-warning'
    : '';
}

function uiText(key, fallback) {
  if (currentLanguage === 'kn' && kannadaTranslations && kannadaTranslations.ui[key]) {
    return kannadaTranslations.ui[key];
  }
  return fallback;
}

function populateDiscoveryProviders() {
  var select = document.getElementById('discovery-provider');
  if (!select) return;
  var selectedProvider = select.value || 'all';
  var providers = DashboardHelpers.getSchemeProviders(schemes, officialListings);
  select.textContent = '';

  var allOption = document.createElement('option');
  allOption.value = 'all';
  allOption.textContent = uiText('discovery.provider.all', 'All providers and departments');
  select.appendChild(allOption);

  for (var i = 0; i < providers.length; i++) {
    var option = document.createElement('option');
    option.value = providers[i];
    option.textContent = providers[i];
    select.appendChild(option);
  }
  select.value = providers.indexOf(selectedProvider) !== -1 ? selectedProvider : 'all';
}

function addTextElement(parent, tagName, className, text) {
  var element = document.createElement(tagName);
  if (className) element.className = className;
  element.textContent = text;
  parent.appendChild(element);
  return element;
}

function addOfficialLink(parent, url, label) {
  var parsedUrl;
  try {
    parsedUrl = new URL(url);
  } catch (error) {
    return;
  }
  if (
    parsedUrl.protocol !== 'https:' ||
    (parsedUrl.hostname !== 'ssp.karnataka.gov.in' &&
      parsedUrl.hostname !== 'scholarships.gov.in')
  ) return;

  var link = addTextElement(parent, 'a', '', label);
  link.href = parsedUrl.href;
  link.target = '_blank';
  link.rel = 'noopener noreferrer';
}

function loadOfficialListings() {
  if (officialListings) return Promise.resolve(officialListings);
  if (officialListingsPromise) return officialListingsPromise;

  var container = document.getElementById('official-listings');
  if (selectedState) {
    container.textContent = uiText('listings.loading', 'Loading current official listings...');
  }
  officialListingsLoading = true;
  officialListingsError = false;
  officialListingsPromise = fetch('data/official-listings.json')
    .then(function(response) {
      if (!response.ok) throw new Error('HTTP ' + response.status);
      cachedResponseSeen = cachedResponseSeen || response.headers.get('X-Offline-Cache') === 'true';
      return response.json();
    })
    .then(function(data) {
      if (
        !data.karnataka ||
        !Array.isArray(data.karnataka.schemes) ||
        !Array.isArray(data.karnataka.departmentDeadlines) ||
        !data.national ||
        !Array.isArray(data.national.schemes)
      ) throw new Error('Invalid official listing data');
      officialListings = data;
      officialListingsLoading = false;
      officialListingsError = false;
      officialListingsPromise = null;
      populateDiscoveryProviders();
      container.removeAttribute('role');
      updateNetworkStatus();
      renderOfficialListings();
      renderDashboard();
      return data;
    })
    .catch(function(error) {
      officialListingsLoading = false;
      officialListingsError = true;
      officialListingsPromise = null;
      console.error('Could not load official scholarship listings:', error);
      updateNetworkStatus();
      if (selectedState) {
        container.textContent = uiText(
          'listings.loadError',
          'The latest official listings could not be loaded. Your profile matches above are still available.'
        );
        container.className = 'official-listings-error';
        container.setAttribute('role', 'alert');
      }
      return null;
    });
  return officialListingsPromise;
}

function setDataStatus(key) {
  currentDataStatus = key;
  var messages = {
    loading: ['data.loading', 'Loading scholarship information...'],
    loadError: ['data.loadError', 'Could not load scholarship information. Please refresh and try again.'],
    wait: ['data.wait', 'Scholarship information is still loading. Please wait.'],
    cached: ['data.cached', 'Loaded saved information. It may be outdated.']
  };
  dataStatus.textContent = key ? uiText(messages[key][0], messages[key][1]) : '';
  updateNetworkStatus();
}

function displayLabel(group, value) {
  if (currentLanguage === 'kn' && kannadaTranslations && kannadaTranslations[group]) {
    return kannadaTranslations[group][value] || value;
  }
  var englishLabels = {
    programTypes: {
      scholarship: 'Scholarship',
      'education-loan': 'Education loan',
      apprenticeship: 'Apprenticeship'
    },
    audiences: {
      students: 'Students',
      apprentices: 'Apprentices'
    },
    coverageTypes: {
      national: 'National',
      state: 'State-specific'
    }
  };
  return englishLabels[group] && englishLabels[group][value] ? englishLabels[group][value] : value;
}

function officialSchemeName(scheme) {
  if (currentLanguage !== 'kn') return '';
  return '<p class="official-name"><strong>' + uiText('scheme.officialName', 'Official name:') +
    '</strong> ' + scheme.name + '</p>';
}

function isValidScheme(scheme) {
  return Boolean(
    scheme &&
    typeof scheme.id === 'number' &&
    scheme.name &&
    scheme.description &&
    scheme.benefit &&
    scheme.link &&
    typeof scheme.programType === 'string' &&
    Array.isArray(scheme.audience) &&
    scheme.audience.length &&
    scheme.coverage &&
    (scheme.coverage.type === 'national' || scheme.coverage.type === 'state') &&
    Array.isArray(scheme.coverage.states) &&
    (scheme.coverage.type !== 'state' || scheme.coverage.states.length > 0) &&
    scheme.eligibility &&
    Array.isArray(scheme.eligibility.education) &&
    Array.isArray(scheme.eligibility.categories) &&
    typeof scheme.eligibility.gender === 'string' &&
    Array.isArray(scheme.documents) &&
    Array.isArray(scheme.applicationSteps) &&
    Array.isArray(scheme.incompleteFields)
  );
}

function schemeText(scheme, field) {
  if (currentLanguage === 'kn' && kannadaTranslations && kannadaTranslations.schemes[String(scheme.id)]) {
    var localizedValue = kannadaTranslations.schemes[String(scheme.id)][field];
    if (localizedValue) return localizedValue;
  }
  if (field === 'eligibilityNote') return scheme.eligibility.note || '';
  return scheme[field];
}

function schemeDocuments(scheme) {
  if (currentLanguage === 'kn' && kannadaTranslations && kannadaTranslations.schemes[String(scheme.id)]) {
    return kannadaTranslations.schemes[String(scheme.id)].documents || scheme.documents;
  }
  return scheme.documents;
}

function schemeApplicationSteps(scheme) {
  if (currentLanguage === 'kn' && kannadaTranslations && kannadaTranslations.schemes[String(scheme.id)]) {
    return kannadaTranslations.schemes[String(scheme.id)].applicationSteps || scheme.applicationSteps;
  }
  return scheme.applicationSteps;
}

function missingSchemeTranslations(scheme) {
  if (currentLanguage !== 'kn' || !kannadaTranslations) return [];
  var translatedScheme = kannadaTranslations.schemes[String(scheme.id)] || {};
  var fields = ['name', 'ministry', 'category', 'description', 'availability', 'benefit', 'eligibilityNote', 'documents', 'applicationSteps'];
  return fields.filter(function(field) {
    var sourceValue = field === 'eligibilityNote'
      ? scheme.eligibility.note || ''
      : scheme[field];
    if (Array.isArray(sourceValue)) {
      return sourceValue.length > 0 &&
        (!Array.isArray(translatedScheme[field]) || translatedScheme[field].length !== sourceValue.length);
    }
    return Boolean(sourceValue) && !translatedScheme[field];
  });
}

function translatedFallbackNotice(scheme) {
  var missingFields = missingSchemeTranslations(scheme);
  if (!missingFields.length) return '';
  var labels = {
    name: ['translation.field.name', 'Scheme name'],
    ministry: ['translation.field.ministry', 'Ministry'],
    category: ['translation.field.category', 'Category'],
    description: ['translation.field.description', 'Description'],
    availability: ['translation.field.availability', 'Availability'],
    benefit: ['translation.field.benefit', 'Benefits'],
    eligibilityNote: ['translation.field.eligibilityNote', 'Additional eligibility details'],
    documents: ['translation.field.documents', 'Documents'],
    applicationSteps: ['translation.field.applicationSteps', 'Application steps']
  };
  var displayedFields = missingFields.map(function(field) {
    return uiText(labels[field][0], labels[field][1]);
  }).join(', ');
  return '<p class="match-caution">' +
    uiText(
      'translation.incomplete',
      'Some scheme details are not yet translated to Kannada and are shown in English:'
    ) + ' ' + displayedFields + '</p>';
}

function applyLanguage(language) {
  currentLanguage = language;
  document.documentElement.lang = language === 'kn' ? 'kn' : 'en';
  document.title = uiText('document.title', 'Scholarship & Scheme Eligibility Checker');

  var translatedElements = document.querySelectorAll('[data-i18n]');
  for (var i = 0; i < translatedElements.length; i++) {
    var element = translatedElements[i];
    var key = element.getAttribute('data-i18n');
    var englishText = element.getAttribute('data-english-text');
    if (englishText === null) {
      englishText = element.textContent;
      element.setAttribute('data-english-text', englishText);
    }
    if (element.tagName === 'OPTION' && !element.hasAttribute('value')) {
      element.value = englishText;
    }
    element.textContent = uiText(key, englishText);
  }

  var placeholderElements = document.querySelectorAll('[data-i18n-placeholder]');
  for (var j = 0; j < placeholderElements.length; j++) {
    var input = placeholderElements[j];
    var placeholderKey = input.getAttribute('data-i18n-placeholder');
    var englishPlaceholder = input.getAttribute('data-english-placeholder');
    if (englishPlaceholder === null) {
      englishPlaceholder = input.getAttribute('placeholder');
      input.setAttribute('data-english-placeholder', englishPlaceholder);
    }
    input.setAttribute('placeholder', uiText(placeholderKey, englishPlaceholder));
  }

  var discoveryProvider = document.getElementById('discovery-provider');
  if (discoveryProvider) {
    populateDiscoveryProviders();
  }

  var ariaElements = document.querySelectorAll('[data-i18n-aria-label]');
  for (var k = 0; k < ariaElements.length; k++) {
    var ariaElement = ariaElements[k];
    var ariaKey = ariaElement.getAttribute('data-i18n-aria-label');
    var englishAriaLabel = ariaElement.getAttribute('data-english-aria-label');
    if (englishAriaLabel === null) {
      englishAriaLabel = ariaElement.getAttribute('aria-label');
      ariaElement.setAttribute('data-english-aria-label', englishAriaLabel);
    }
    ariaElement.setAttribute('aria-label', uiText(ariaKey, englishAriaLabel));
  }

  populateDiscoveryProviders();

  for (var buttonIndex = 0; buttonIndex < languageButtons.length; buttonIndex++) {
    var active = languageButtons[buttonIndex].getAttribute('data-language') === language;
    languageButtons[buttonIndex].classList.toggle('active', active);
    languageButtons[buttonIndex].setAttribute('aria-pressed', active ? 'true' : 'false');
  }

  languageStatus.textContent = '';
  setDataStatus(currentDataStatus);
  updateNetworkStatus();
  renderOfficialListings();
  renderDashboard();
  renderComparison();

  if (resultsSection.style.display !== 'none') {
    showResults(getVisibleFilteredSchemes());
  }

  if (openSchemeId !== null) openModal(openSchemeId, true);
}

function selectLanguage(language) {
  requestedLanguage = language;
  if (language === 'en') {
    applyLanguage('en');
    return;
  }

  if (kannadaTranslations) {
    applyLanguage('kn');
    return;
  }
  if (languageLoading) return;

  languageLoading = true;
  languageStatus.textContent = uiText('language.loading', 'Loading Kannada translations...');
  fetch('locales/kn.json')
    .then(function(response) {
      if (!response.ok) throw new Error('HTTP ' + response.status);
      return response.json();
    })
    .then(function(data) {
      if (!data.ui || !data.schemes) throw new Error('Invalid Kannada translation file');
      kannadaTranslations = data;
      languageLoading = false;
      if (requestedLanguage === 'kn') applyLanguage('kn');
    })
    .catch(function(error) {
      languageLoading = false;
      console.error('Could not load Kannada translations:', error);
      if (requestedLanguage === 'kn') {
        languageStatus.textContent = uiText(
          'language.loadError',
          'Kannada translations could not be loaded. English remains active.'
        );
      }
    });
}

for (var languageIndex = 0; languageIndex < languageButtons.length; languageIndex++) {
  languageButtons[languageIndex].addEventListener('click', function() {
    selectLanguage(this.getAttribute('data-language'));
  });
}

setDataStatus('loading');

fetch('data/schemes.json')
  .then(function(response) {
    if (!response.ok) throw new Error('HTTP ' + response.status);
    cachedResponseSeen = response.headers.get('X-Offline-Cache') === 'true';
    return response.json();
  })
  .then(function(data) {
    if (!Array.isArray(data) || !data.every(isValidScheme)) {
      throw new Error('Scheme data contains an invalid or incomplete record');
    }
    schemes = data;
    schemesLoaded = true;
    submitButton.disabled = false;
    populateDiscoveryProviders();
    setDataStatus(cachedResponseSeen ? 'cached' : '');
    renderDashboard();
    loadOfficialListings();
  })
  .catch(function(error) {
    console.error('Could not load scholarship data:', error);
    dataStatus.setAttribute('role', 'alert');
    setDataStatus('loadError');
  });

form.addEventListener('submit', function(e) {
  e.preventDefault();

  if (!schemesLoaded) {
    setDataStatus('wait');
    return;
  }

  var profile = {
    age: parseInt(document.getElementById('age').value),
    gender: document.getElementById('gender').value,
    category: document.getElementById('category').value,
    education: document.getElementById('education').value,
    income: parseInt(document.getElementById('income').value),
    state: document.getElementById('state').value,
    disability: document.getElementById('disability').value === 'Yes'
  };

  studentProfile = profile;
  selectedState = profile.state;
  matchedSchemes = checkEligibility(profile, schemes);
  showResults(matchedSchemes);

  recordSearchHistory({
    type: 'profile',
    label: formatProfileSummary(profile),
    profile: profile,
    matchCount: matchedSchemes.length,
    timestamp: new Date().toISOString()
  });

  resultsSection.style.display = 'block';
  loadOfficialListings().then(function() {
    renderOfficialListings();
    renderDashboard();
  });
  resultsSection.scrollIntoView({ behavior: 'smooth' });

  // reset filter
  var pills = document.querySelectorAll('.filter-btn');
  for (var i = 0; i < pills.length; i++) {
    pills[i].classList.remove('active');
  }
  document.querySelector('[data-filter="All"]').classList.add('active');
});

form.addEventListener('reset', function() {
  window.setTimeout(function() {
    studentProfile = null;
    matchedSchemes = [];
    selectedState = '';
    recentSearches = recentSearches.filter(function(entry) {
      return entry && entry.type !== 'profile';
    });
    resultsSection.style.display = 'none';
    resultsList.textContent = '';
    resultsSummary.textContent = '';
    noResults.style.display = 'none';
    if (modalBg) closeModal();
    for (var index = 0; index < filterBtns.length; index++) {
      filterBtns[index].classList.toggle('active', filterBtns[index].getAttribute('data-filter') === 'All');
    }
    renderDashboard();
  }, 0);
});

function formatDeadlineDaysLeft(daysLeft) {
  if (daysLeft === 0) return uiText('dashboard.deadlines.today', 'Closes today');
  if (daysLeft === 1) return uiText('dashboard.deadlines.oneDayLeft', '1 day left');
  return uiText('dashboard.deadlines.daysLeft', '{days} days left').replace('{days}', daysLeft);
}

function deadlineUrgencyClass(urgency) {
  if (urgency === 'closed') return 'tag-deadline-closed';
  if (urgency === 'critical') return 'tag-deadline-critical';
  if (urgency === 'soon') return 'tag-deadline-soon';
  return 'tag-deadline-normal';
}

function createDeadlinePill(deadlineInfo) {
  if (!deadlineInfo) return null;
  var pill = document.createElement('span');
  pill.className = 'card-deadline-pill ' + deadlineUrgencyClass(deadlineInfo.urgency);
  if (!deadlineInfo.isUpcoming) {
    pill.textContent = 'Application closed: ' + formatListingDate(deadlineInfo.dateStr);
    return pill;
  }
  var dateText = formatListingDate(deadlineInfo.dateStr);
  pill.textContent = '⏰ ' +
    uiText('dashboard.deadlines.badge', 'Deadline: {date}').replace('{date}', dateText) +
    ' (' + formatDeadlineDaysLeft(deadlineInfo.daysLeft) + ')';
  return pill;
}

function createBookmarkButton(schemeId) {
  var saved = isBookmarked(schemeId);
  var btn = document.createElement('button');
  btn.type = 'button';
  btn.className = 'bookmark-btn' + (saved ? ' bookmarked' : '');
  btn.setAttribute('aria-pressed', saved ? 'true' : 'false');
  btn.textContent = saved
    ? uiText('card.bookmarked', '★ Bookmarked')
    : uiText('card.bookmark', '☆ Bookmark');
  btn.addEventListener('click', function() {
    toggleBookmark(schemeId);
  });
  return btn;
}

function createMiniSchemeCard(scheme, options) {
  var opts = options || {};
  var deadlineInfo = opts.deadlineInfo || DashboardHelpers.getDeadlineInfo(scheme.applicationDeadline, new Date());
  var card = document.createElement('div');
  card.className = 'mini-scheme-card';
  if (deadlineInfo && deadlineInfo.isUpcoming) {
    if (deadlineInfo.urgency === 'critical') card.classList.add('deadline-critical');
    else if (deadlineInfo.urgency === 'soon') card.classList.add('deadline-urgent');
  }

  var top = document.createElement('div');
  top.className = 'mini-scheme-top';
  addTextElement(top, 'div', 'mini-scheme-title', schemeText(scheme, 'name'));
  if (opts.tagText) {
    addTextElement(top, 'span', 'tag-pill ' + (opts.tagClass || 'tag-reason'), opts.tagText);
  } else {
    addTextElement(top, 'span', 'badge', displayLabel('categories', scheme.category));
  }
  card.appendChild(top);

  addTextElement(
    card,
    'div',
    'mini-scheme-meta',
    schemeText(scheme, 'ministry') + ' · ' + displayLabel('programTypes', scheme.programType)
  );

  var deadlinePill = createDeadlinePill(deadlineInfo);
  if (deadlinePill) card.appendChild(deadlinePill);

  addTextElement(card, 'div', 'mini-scheme-benefit', '💰 ' + schemeText(scheme, 'benefit'));

  var actions = document.createElement('div');
  actions.className = 'mini-scheme-actions';
  var detailsBtn = addTextElement(actions, 'button', 'mini-link-btn', uiText('card.details', 'View Details'));
  detailsBtn.type = 'button';
  detailsBtn.addEventListener('click', function() {
    openModal(scheme.id);
  });
  appendCompareButton(actions, scheme.id);
  actions.appendChild(createBookmarkButton(scheme.id));
  card.appendChild(actions);

  return card;
}

function renderDashboard() {
  if (!schemesLoaded) return;

  var activeProfileEl = document.getElementById('dashboard-active-profile');
  var ctaBtn = document.getElementById('dashboard-profile-cta');
  if (studentProfile) {
    activeProfileEl.style.display = 'inline-block';
    activeProfileEl.textContent = uiText('dashboard.profileSummary', 'Active profile: {profile}')
      .replace('{profile}', formatProfileSummary(studentProfile));
  } else {
    activeProfileEl.style.display = 'none';
    activeProfileEl.textContent = '';
  }
  ctaBtn.textContent = studentProfile
    ? uiText('dashboard.editProfile', 'Update Profile')
    : uiText('dashboard.completeProfile', 'Check Eligibility');

  var profileMatches = studentProfile ? checkEligibility(studentProfile, schemes) : [];
  var matchCounts = DashboardHelpers.countMatchingScholarships(profileMatches);
  var matchingCountEl = document.getElementById('stat-matching-count');
  var matchingSubEl = document.getElementById('stat-matching-sub');

  if (studentProfile) {
    matchingCountEl.textContent = String(matchCounts.scholarships);
    matchingSubEl.textContent = uiText('dashboard.stats.matchingSub', 'Out of {total} matching schemes')
      .replace('{total}', matchCounts.total);
  } else {
    matchingCountEl.textContent = '—';
    matchingSubEl.textContent = uiText('dashboard.stats.matchingEmpty', 'Complete your profile below to see matches');
  }

  var upcomingDeadlines = DashboardHelpers.getUpcomingDeadlines(
    schemes,
    officialListings,
    studentProfile,
    new Date(),
    { windowDays: 60 }
  );
  document.getElementById('stat-deadlines-count').textContent = String(upcomingDeadlines.length);

  var validBookmarks = [];
  for (var b = 0; b < bookmarkedIds.length; b++) {
    var bookmarkedScheme = findSchemeById(bookmarkedIds[b]);
    if (bookmarkedScheme) validBookmarks.push(bookmarkedScheme);
  }
  document.getElementById('stat-bookmarks-count').textContent = String(validBookmarks.length);

  var validViewed = [];
  for (var v = 0; v < recentlyViewed.length; v++) {
    var viewedScheme = findSchemeById(recentlyViewed[v].id);
    if (viewedScheme) validViewed.push(viewedScheme);
  }
  document.getElementById('stat-viewed-count').textContent = String(validViewed.length);

  renderRecommendedPanel();
  renderUpcomingDeadlinesPanel(upcomingDeadlines);
  renderBookmarksPanel(validBookmarks);
  renderRecentlyViewedPanel(validViewed);
  renderRecentlySearchedPanel();

  if (activeSearchQuery) {
    renderSearchResults(activeSearchQuery);
  } else if (hasActiveDiscoveryFilters()) {
    renderSearchResults('');
  }
}

function renderRecommendedPanel() {
  var container = document.getElementById('recommended-list');
  container.textContent = '';

  var recommended = DashboardHelpers.getRecommendedScholarships(schemes, studentProfile, new Date(), 4);
  if (!recommended.length) {
    addTextElement(
      container,
      'p',
      'panel-empty',
      uiText('dashboard.recommended.empty', 'Submit your student profile below to see tailored scholarship recommendations.')
    );
    return;
  }

  for (var i = 0; i < recommended.length; i++) {
    var item = recommended[i];
    var reasonText = '';
    if (item.reasonKey === 'category') {
      reasonText = uiText('dashboard.recommended.reason.category', 'Matches {category} category')
        .replace('{category}', uiText('category.' + item.reasonCategory, item.reasonCategory));
    } else if (item.reasonKey === 'deadline') {
      reasonText = uiText('dashboard.recommended.reason.deadline', 'Applications open');
    } else if (item.reasonKey === 'alternative') {
      reasonText = uiText('related.alternative', 'Alternative — review: ') + formatRestrictionList(item.restrictions);
    } else if (item.reasonKey === 'popular') {
      reasonText = uiText('dashboard.recommended.reason.popular', 'Verified national scheme');
    } else {
      reasonText = uiText('dashboard.recommended.reason.profile', 'Matches your profile');
    }

    container.appendChild(createMiniSchemeCard(item.scheme, {
      tagText: reasonText,
      tagClass: 'tag-reason',
      deadlineInfo: item.deadlineInfo
    }));
  }
}

function formatRestrictionList(restrictions) {
  var labels = {
    'income limit': 'related.restriction.income',
    'gender requirement': 'related.restriction.gender',
    'category requirement': 'related.restriction.category',
    'education level': 'related.restriction.education',
    'disability requirement': 'related.restriction.disability',
    'minimum age': 'related.restriction.minimumAge',
    'maximum age': 'related.restriction.maximumAge'
  };
  return (restrictions || []).map(function(restriction) {
    if (restriction.indexOf('state coverage: ') === 0) {
      return uiText('related.restriction.state', 'State coverage') + restriction.slice('state coverage: '.length);
    }
    return labels[restriction] ? uiText(labels[restriction], restriction) : restriction;
  }).join(', ');
}

function renderUpcomingDeadlinesPanel(upcomingDeadlines) {
  var container = document.getElementById('upcoming-deadlines-list');
  container.textContent = '';

  if (!upcomingDeadlines.length) {
    addTextElement(
      container,
      'p',
      'panel-empty',
      uiText('dashboard.deadlines.empty', 'No upcoming deadlines found in the next 60 days.')
    );
    return;
  }

  var displayItems = upcomingDeadlines.slice(0, 6);
  for (var i = 0; i < displayItems.length; i++) {
    var item = displayItems[i];
    if (item.source === 'curated' && item.scheme) {
      var tagText = formatDeadlineDaysLeft(item.deadline.daysLeft);
      container.appendChild(createMiniSchemeCard(item.scheme, {
        tagText: tagText,
        tagClass: deadlineUrgencyClass(item.deadline.urgency),
        deadlineInfo: item.deadline
      }));
      continue;
    }

    var card = document.createElement('div');
    card.className = 'mini-scheme-card';
    if (item.deadline.urgency === 'critical') card.classList.add('deadline-critical');
    else if (item.deadline.urgency === 'soon') card.classList.add('deadline-urgent');

    var top = document.createElement('div');
    top.className = 'mini-scheme-top';
    addTextElement(top, 'div', 'mini-scheme-title', item.title);
    addTextElement(
      top,
      'span',
      'tag-pill ' + deadlineUrgencyClass(item.deadline.urgency),
      formatDeadlineDaysLeft(item.deadline.daysLeft)
    );
    card.appendChild(top);

    addTextElement(card, 'div', 'mini-scheme-meta', item.subtitle);
    var pill = createDeadlinePill(item.deadline);
    if (pill) card.appendChild(pill);

    var actions = document.createElement('div');
    actions.className = 'mini-scheme-actions';
    addTextElement(actions, 'span', 'tag-pill tag-official', uiText('dashboard.deadlines.officialTag', 'Official Portal'));
    if (item.url) {
      addOfficialLink(actions, item.url, uiText('listings.guidelines', 'Scheme guidelines'));
    }
    card.appendChild(actions);
    container.appendChild(card);
  }
}

function renderBookmarksPanel(validBookmarks) {
  var container = document.getElementById('bookmarked-list');
  container.textContent = '';

  if (!validBookmarks.length) {
    addTextElement(
      container,
      'p',
      'panel-empty',
      uiText('dashboard.bookmarks.empty', 'No scholarships bookmarked yet. Click ☆ Bookmark on any scheme to save it here.')
    );
    return;
  }

  for (var i = 0; i < validBookmarks.length; i++) {
    container.appendChild(createMiniSchemeCard(validBookmarks[i]));
  }
}

function renderRecentlyViewedPanel(validViewed) {
  var container = document.getElementById('recently-viewed-list');
  var clearBtn = document.getElementById('clear-viewed-btn');
  container.textContent = '';

  clearBtn.style.display = validViewed.length ? 'inline-block' : 'none';
  if (!validViewed.length) {
    addTextElement(
      container,
      'p',
      'panel-empty',
      uiText('dashboard.viewed.empty', 'No schemes viewed yet. Open View Details on any scholarship to track it here.')
    );
    return;
  }

  for (var i = 0; i < validViewed.length; i++) {
    container.appendChild(createMiniSchemeCard(validViewed[i]));
  }
}

function renderRecentlySearchedPanel() {
  var container = document.getElementById('recently-searched-list');
  var clearBtn = document.getElementById('clear-searched-btn');
  container.textContent = '';

  clearBtn.style.display = recentSearches.length ? 'inline-block' : 'none';
  if (!recentSearches.length) {
    addTextElement(
      container,
      'p',
      'panel-empty',
      uiText('dashboard.searched.empty', 'Your recent keyword and profile searches will appear here.')
    );
    return;
  }

  var list = document.createElement('div');
  list.className = 'search-history-list';

  for (var i = 0; i < recentSearches.length; i++) {
    (function(entry) {
      var item = document.createElement('div');
      item.className = 'search-history-item';

      var main = document.createElement('div');
      main.className = 'search-history-main';
      var titleText = entry.type === 'keyword' ? entry.query : entry.label;
      addTextElement(main, 'div', 'search-history-query', titleText);

      var tagLabel = entry.type === 'keyword'
        ? uiText('dashboard.searched.keywordTag', 'Search')
        : uiText('dashboard.searched.profileTag', 'Profile Check');
      var matchesLabel = uiText('dashboard.searched.matches', '{count} matches')
        .replace('{count}', String(entry.matchCount || 0));
      var metaParts = [tagLabel, matchesLabel];
      if (entry.matchedNames && entry.matchedNames.length) {
        metaParts.push(entry.matchedNames.slice(0, 2).join(', '));
      }
      addTextElement(main, 'div', 'search-history-meta', metaParts.join(' · '));
      item.appendChild(main);

      var rerunBtn = addTextElement(item, 'button', 'mini-link-btn', uiText('dashboard.searched.rerun', 'Run again'));
      rerunBtn.type = 'button';
      rerunBtn.addEventListener('click', function() {
        if (entry.type === 'keyword') {
          var input = document.getElementById('scheme-search-input');
          input.value = entry.query;
          runKeywordSearch(entry.query, true);
        } else if (entry.type === 'profile' && entry.profile) {
          studentProfile = entry.profile;
          fillFormFromProfile(entry.profile);
          selectedState = entry.profile.state;
          matchedSchemes = checkEligibility(entry.profile, schemes);
          showResults(matchedSchemes);
          resultsSection.style.display = 'block';
          renderOfficialListings();
          renderDashboard();
          resultsSection.scrollIntoView({ behavior: 'smooth' });
        }
      });
      item.appendChild(rerunBtn);
      list.appendChild(item);
    })(recentSearches[i]);
  }

  container.appendChild(list);
}

function renderSearchResults(query) {
  var container = document.getElementById('search-results-container');
  var clearBtn = document.getElementById('scheme-search-clear');
  container.textContent = '';

  var filters = {
    query: String(query == null ? '' : query).trim(),
    category: activeDiscoveryCategory,
    provider: document.getElementById('discovery-provider').value || 'all',
    fundingType: document.getElementById('discovery-funding').value || 'all',
    benefitFilter: document.getElementById('discovery-benefit').value || 'all'
  };
  if (!hasActiveDiscoveryFilters(filters)) {
    container.style.display = 'none';
    clearBtn.style.display = 'none';
    return { schemes: [], official: [] };
  }

  var results = DashboardHelpers.discoverSchemes(schemes, filters, schemeText);
  var officialResults = DashboardHelpers.discoverOfficialListings(officialListings, filters);
  container.style.display = 'block';
  clearBtn.style.display = 'inline-block';

  addTextElement(
    container,
    'div',
    'search-results-heading',
    uiText(
      'discovery.resultSummary',
      'Found {total} matches: {schemes} scholarships and {official} official listings'
    )
      .replace('{total}', String(results.length + officialResults.length))
      .replace('{schemes}', String(results.length))
      .replace('{official}', String(officialResults.length))
  );

  if (!results.length && !officialResults.length) {
    addTextElement(
      container,
      'p',
      'panel-empty',
      uiText('discovery.noMatches', 'No schemes match the selected filters.')
    );
    return { schemes: results, official: officialResults };
  }

  if (results.length) {
    var list = document.createElement('div');
    list.className = 'panel-list';
    for (var i = 0; i < results.length; i++) {
      list.appendChild(createMiniSchemeCard(results[i]));
    }
    container.appendChild(list);
  }

  if (officialResults.length) {
    var officialSection = document.createElement('section');
    officialSection.className = 'discovery-official-results';
    addTextElement(
      officialSection,
      'h4',
      '',
      uiText('discovery.officialMatches', 'Official portal listings ({count})')
        .replace('{count}', String(officialResults.length))
    );
    var visibleOfficialResults = officialResults.slice(0, 8);
    if (officialResults.length > visibleOfficialResults.length) {
      addTextElement(
        officialSection,
        'p',
        'official-listings-note',
        uiText(
          'discovery.officialMore',
          'Showing {shown} of {total} matching official listings. Search or filter by department to narrow the results.'
        )
          .replace('{shown}', String(visibleOfficialResults.length))
          .replace('{total}', String(officialResults.length))
      );
    }
    var officialList = document.createElement('div');
    officialList.className = 'listing-cards';
    for (var j = 0; j < visibleOfficialResults.length; j++) {
      var item = visibleOfficialResults[j];
      var card = document.createElement('article');
      card.className = 'listing-card';
      addTextElement(card, 'h4', '', item.name);
      addTextElement(card, 'p', 'listing-meta', item.provider);
      if (item.level) addTextElement(card, 'p', 'listing-meta', item.level);
      var links = document.createElement('p');
      links.className = 'listing-links';
      addOfficialLink(links, item.url, uiText('listings.guidelines', 'Scheme guidelines'));
      if (links.childNodes.length) card.appendChild(links);
      officialList.appendChild(card);
    }
    officialSection.appendChild(officialList);
    container.appendChild(officialSection);
  }

  return { schemes: results, official: officialResults };
}

function getDiscoveryFilters() {
  return {
    query: activeSearchQuery,
    category: activeDiscoveryCategory,
    provider: document.getElementById('discovery-provider').value || 'all',
    fundingType: document.getElementById('discovery-funding').value || 'all',
    benefitFilter: document.getElementById('discovery-benefit').value || 'all'
  };
}

function hasActiveDiscoveryFilters(filters) {
  var current = filters || getDiscoveryFilters();
  return Boolean(
    String(current.query || '').trim() ||
    current.category !== 'all' ||
    current.provider !== 'all' ||
    current.fundingType !== 'all' ||
    current.benefitFilter !== 'all'
  );
}

function refreshDiscoveryResults() {
  activeSearchQuery = String(document.getElementById('scheme-search-input').value || '').trim();
  renderSearchResults(activeSearchQuery);
}

function runKeywordSearch(rawQuery, skipHistory) {
  var query = String(rawQuery == null ? '' : rawQuery).trim();
  activeSearchQuery = query;
  if (!query) {
    renderSearchResults('');
    return;
  }
  var results = renderSearchResults(query);
  if (!skipHistory) {
    var names = results.schemes.slice(0, 3).map(function(s) { return schemeText(s, 'name'); });
    for (var i = 0; i < results.official.length && names.length < 3; i++) {
      names.push(results.official[i].name);
    }
    recordSearchHistory({
      type: 'keyword',
      query: query,
      matchCount: results.schemes.length + results.official.length,
      matchedNames: names,
      timestamp: new Date().toISOString()
    });
  }
}

// Show results
function showResults(list) {
  resultsSummary.innerHTML = uiText(
    'results.found',
    'Found <span>{count}</span> possible matches based on the checked profile fields'
  ).replace('{count}', list.length);

  resultsList.innerHTML = '';
  noResults.style.display = list.length === 0 ? 'block' : 'none';

  for (var i = 0; i < list.length; i++) {
    var match = list[i];
    var s = match.scheme;
    var matchedCriteria = match.matchedCriteria.map(function(criteria) {
      return uiText('match.criteria.' + criteria, criteria);
    }).join(', ');
    var audience = s.audience.map(function(group) {
      return displayLabel('audiences', group);
    }).join(', ');
    var additionalRequirements = schemeText(s, 'eligibilityNote');
    var translationNotice = translatedFallbackNotice(s);
    var reviewNote = s.verificationStatus === 'needs-review' || !s.verifiedOn ||
      !s.verificationSource || !s.applicationSteps.length
      ? '<p class="match-caution">' + DashboardHelpers.escapeHtml(uiText('match.review', 'Some scheme details still need source review.')) + '</p>'
      : '';
    var staleNote = s.verifiedOn && isStale(s.verifiedOn)
      ? '<p class="match-caution">' + DashboardHelpers.escapeHtml(uiText('match.stale', 'This scheme information may be stale; verify it on the official portal.')) + '</p>'
      : '';
    var deadlineInfo = DashboardHelpers.getDeadlineInfo(s.applicationDeadline, new Date());
    var card = document.createElement('div');
    card.className = 'scheme-card';
    card.innerHTML =
      '<div class="card-top">' +
        '<h3>' + DashboardHelpers.escapeHtml(schemeText(s, 'name')) + '</h3>' +
        '<span class="badge">' + DashboardHelpers.escapeHtml(displayLabel('categories', s.category)) + '</span>' +
      '</div>' +
      officialSchemeName(s) +
      '<p class="card-ministry">' + DashboardHelpers.escapeHtml(schemeText(s, 'ministry')) + '</p>' +
      '<p class="card-scope">' +
        DashboardHelpers.escapeHtml(uiText('scheme.audience', 'Intended for:')) + ' ' + DashboardHelpers.escapeHtml(audience) + ' · ' +
        DashboardHelpers.escapeHtml(uiText('scheme.programType', 'Program type:')) + ' ' + DashboardHelpers.escapeHtml(displayLabel('programTypes', s.programType)) + ' · ' +
        DashboardHelpers.escapeHtml(uiText('scheme.coverage', 'Coverage:')) + ' ' + DashboardHelpers.escapeHtml(displayLabel('coverageTypes', s.coverage.type)) +
      '</p>' +
      '<p class="card-desc">' + DashboardHelpers.escapeHtml(schemeText(s, 'description')) + '</p>' +
      translationNotice +
      (s.verifiedOn
        ? '<p class="card-ministry">' + DashboardHelpers.escapeHtml(uiText('scheme.checkedOn', 'Source checked:')) + ' ' + DashboardHelpers.escapeHtml(s.verifiedOn) + '</p>'
        : '') +
      '<div class="card-benefit">💰 ' + DashboardHelpers.escapeHtml(schemeText(s, 'benefit')) + '</div><br>' +
      '<p class="match-note"><strong>' + DashboardHelpers.escapeHtml(uiText('match.possible', 'Possible match—not an eligibility confirmation.')) + '</strong> ' +
        DashboardHelpers.escapeHtml(uiText('match.basedOn', 'Based on checked fields:')) + ' ' + DashboardHelpers.escapeHtml(matchedCriteria) + '.</p>' +
      (additionalRequirements
        ? '<p class="match-caution"><strong>' + DashboardHelpers.escapeHtml(uiText('match.additional', 'Other conditions not checked automatically:')) +
          '</strong> ' + DashboardHelpers.escapeHtml(additionalRequirements) + '</p>'
        : '') +
      reviewNote +
      staleNote;

    var deadlinePill = createDeadlinePill(deadlineInfo);
    if (deadlinePill) {
      var benefitEl = card.querySelector('.card-benefit');
      card.insertBefore(deadlinePill, benefitEl);
    }

    var actions = document.createElement('div');
    actions.className = 'card-actions';
    var detailsBtn = addTextElement(actions, 'button', 'details-btn', uiText('card.details', 'View Details'));
    detailsBtn.type = 'button';
    (function(schemeId) {
      detailsBtn.addEventListener('click', function() {
        openModal(schemeId);
      });
    })(s.id);
    appendCompareButton(actions, s.id);
    actions.appendChild(createBookmarkButton(s.id));
    card.appendChild(actions);

    resultsList.appendChild(card);
  }
}

function renderOfficialListings() {
  var container = document.getElementById('official-listings');
  container.className = '';
  container.textContent = '';
  if (!selectedState) return;
  if (!officialListings) {
    if (officialListingsLoading) {
      container.textContent = uiText('listings.loading', 'Loading current official listings...');
    } else if (officialListingsError) {
      container.className = 'official-listings-error';
      container.textContent = uiText(
        'listings.loadError',
        'The latest official listings could not be loaded. Your profile matches above are still available.'
      );
    }
    return;
  }

  var isKarnataka = selectedState === 'Karnataka';
  var section = document.createElement('section');
  section.className = 'official-listings';
  addTextElement(
    section,
    'h2',
    '',
    uiText(
      isKarnataka ? 'listings.karnatakaTitle' : 'listings.nationalTitle',
      isKarnataka ? 'Official scholarship listings for Karnataka' : 'National scholarship listings'
    )
  );
  addTextElement(
    section,
    'p',
    'official-listings-note',
    uiText(
      'listings.reviewNote',
      'These are official listings, not eligibility matches. Check the linked scheme guidelines for eligibility and benefits before applying.'
    )
  );

  if (officialListings.checkedAt) {
    var checkedAt = new Date(officialListings.checkedAt);
    if (!isNaN(checkedAt.getTime())) {
      addTextElement(
        section,
        'p',
        'official-listings-updated',
        uiText('listings.updated', 'Source pages last checked:') + ' ' +
          checkedAt.toLocaleString(currentLanguage === 'kn' ? 'kn-IN' : 'en-IN')
      );
      if (isStale(officialListings.checkedAt)) {
        addTextElement(
          section,
          'p',
          'official-listings-error',
          uiText('listings.stale', 'These listings are older than 14 days. Confirm current details on the official portals.')
        );
      }
    } else {
      addTextElement(
        section,
        'p',
        'official-listings-error',
        uiText('listings.checkedUnavailable', 'The source check date is unavailable.')
      );
    }
  } else {
    addTextElement(
      section,
      'p',
      'official-listings-error',
      uiText('listings.checkedUnavailable', 'The source check date is unavailable.')
    );
  }
  if (cachedResponseSeen) {
    addTextElement(
      section,
      'p',
      'official-listings-error',
      uiText('network.cached', 'You are viewing cached information, which may be outdated.')
    );
  }

  if (isKarnataka) {
    renderKarnatakaListings(section, officialListings.karnataka);
  }
  renderNationalListings(section, officialListings.national);

  container.appendChild(section);
}

function renderListingGroup(parent, titleKey, fallbackTitle, schemes) {
  var details = document.createElement('details');
  details.className = 'listing-group';
  var summary = document.createElement('summary');
  summary.textContent = uiText(titleKey, fallbackTitle) + ' (' + schemes.length + ')';
  details.appendChild(summary);
  var list = document.createElement('div');
  list.className = 'listing-cards';

  for (var i = 0; i < schemes.length; i++) {
    var scheme = schemes[i];
    var card = document.createElement('article');
    card.className = 'listing-card';
    addTextElement(card, 'h3', '', scheme.name || uiText('listings.unnamed', 'Unnamed scheme'));
    var metadata = [scheme.department, scheme.level].filter(Boolean).join(' · ');
    if (metadata) addTextElement(card, 'p', 'listing-meta', metadata);
    list.appendChild(card);
  }

  details.appendChild(list);
  parent.appendChild(details);
}

function renderKarnatakaListings(parent, data) {
  var sourceBlock = document.createElement('div');
  sourceBlock.className = 'listing-source';
  addOfficialLink(
    sourceBlock,
    'https://ssp.karnataka.gov.in/',
    uiText('listings.karnatakaSource', 'Karnataka State Scholarship Portal source')
  );
  parent.appendChild(sourceBlock);

  var schemes = data.schemes || [];
  var preMatric = schemes.filter(function(scheme) { return scheme.level === 'pre-matric'; });
  var postMatric = schemes.filter(function(scheme) { return scheme.level === 'post-matric'; });
  var other = schemes.filter(function(scheme) {
    return scheme.level !== 'pre-matric' && scheme.level !== 'post-matric';
  });
  renderListingGroup(parent, 'listings.preMatric', 'Pre-matric', preMatric);
  renderListingGroup(parent, 'listings.postMatric', 'Post-matric', postMatric);
  if (other.length) renderListingGroup(parent, 'listings.other', 'Other Karnataka listings', other);

  var deadlines = data.departmentDeadlines || [];
  if (deadlines.length) {
    var deadlineDetails = document.createElement('details');
    deadlineDetails.className = 'listing-group';
    var deadlineSummary = document.createElement('summary');
    deadlineSummary.textContent =
      uiText('listings.departmentDeadlines', 'Department deadlines (not scheme-specific)') +
      ' (' + deadlines.length + ')';
    deadlineDetails.appendChild(deadlineSummary);
    var deadlineList = document.createElement('ul');
    deadlineList.className = 'department-deadlines';

    for (var i = 0; i < deadlines.length; i++) {
      var deadline = deadlines[i];
      var deadlineText = [deadline.department, deadline.level, deadline.applicationEnd]
        .filter(Boolean)
        .join(' · ');
      addTextElement(deadlineList, 'li', '', deadlineText);
    }

    deadlineDetails.appendChild(deadlineList);
    parent.appendChild(deadlineDetails);
  }
}

function renderNationalListings(parent, data) {
  var national = data.schemes || [];
  var nationalDetails = document.createElement('details');
  nationalDetails.className = 'listing-group';
  var summary = document.createElement('summary');
  summary.textContent =
    uiText('listings.nationalGroup', 'National Scholarship Portal listings') +
    ' (' + national.length + ')';
  nationalDetails.appendChild(summary);

  var sourceBlock = document.createElement('div');
  sourceBlock.className = 'listing-source';
  addOfficialLink(
    sourceBlock,
    'https://scholarships.gov.in/All-Scholarships',
    uiText('listings.nationalSource', 'National Scholarship Portal source')
  );
  nationalDetails.appendChild(sourceBlock);

  var list = document.createElement('div');
  list.className = 'listing-cards';
  for (var i = 0; i < national.length; i++) {
    var scheme = national[i];
    var card = document.createElement('article');
    card.className = 'listing-card';
    addTextElement(card, 'h3', '', scheme.name || uiText('listings.unnamed', 'Unnamed scheme'));

    if (scheme.applicationEnd) {
      addTextElement(
        card,
        'p',
        'listing-meta',
        uiText('listings.applicationEnd', 'Application closing date:') + ' ' +
          formatListingDate(scheme.applicationEnd)
      );
    } else {
      addTextElement(
        card,
        'p',
        'listing-meta',
        uiText('listings.dateUnavailable', 'No application closing date listed')
      );
    }
    if (scheme.applicationStatusText) {
      addTextElement(card, 'p', 'listing-status', scheme.applicationStatusText);
    }

    var links = document.createElement('p');
    links.className = 'listing-links';
    if (scheme.specificationsUrl) {
      addOfficialLink(links, scheme.specificationsUrl, uiText('listings.guidelines', 'Scheme guidelines'));
    }
    if (scheme.faqUrl) {
      if (links.childNodes.length) links.appendChild(document.createTextNode(' · '));
      addOfficialLink(links, scheme.faqUrl, uiText('listings.faq', 'FAQ'));
    }
    if (links.childNodes.length) card.appendChild(links);
    list.appendChild(card);
  }

  nationalDetails.appendChild(list);
  parent.appendChild(nationalDetails);
}

function formatListingDate(value) {
  var date = new Date(value + 'T00:00:00');
  return isNaN(date.getTime())
    ? value
    : date.toLocaleDateString(currentLanguage === 'kn' ? 'kn-IN' : 'en-IN');
}

// Filters
var filterBtns = document.querySelectorAll('.filter-btn');
for (var i = 0; i < filterBtns.length; i++) {
  filterBtns[i].addEventListener('click', function() {
    for (var j = 0; j < filterBtns.length; j++) {
      filterBtns[j].classList.remove('active');
    }
    this.classList.add('active');

    var f = this.getAttribute('data-filter');
    if (f === 'All') {
      showResults(matchedSchemes);
    } else {
      var filtered = [];
      for (var k = 0; k < matchedSchemes.length; k++) {
        if (matchedSchemes[k].scheme.category === f) filtered.push(matchedSchemes[k]);
      }
      showResults(filtered);
    }
  });
}

// Modal
var modalBg = document.getElementById('modal-bg');
var modalBody = document.getElementById('modal-body');
var modalCloseBtn = document.getElementById('modal-close');

function openModal(id, skipHistory) {
  var scheme = null;
  for (var i = 0; i < schemes.length; i++) {
    if (schemes[i].id === id) { scheme = schemes[i]; break; }
  }
  if (!scheme) return;

  if (modalBg.style.display === 'none') lastFocusedElement = document.activeElement;
  openSchemeId = id;
  if (!skipHistory) {
    recordRecentlyViewed(id);
  }
  var documents = schemeDocuments(scheme);
  var applicationSteps = schemeApplicationSteps(scheme);
  var docsHtml = '';
  for (var i = 0; i < documents.length; i++) {
    docsHtml += '<li>• ' + DashboardHelpers.escapeHtml(documents[i]) + '</li>';
  }
  var applicationStepsHtml = '';
  if (applicationSteps.length) {
    applicationStepsHtml = '<ol>' + applicationSteps.map(function(step) {
      return '<li>' + DashboardHelpers.escapeHtml(step) + '</li>';
    }).join('') + '</ol>';
  } else {
    applicationStepsHtml = '<p>' +
      DashboardHelpers.escapeHtml(uiText('modal.stepsUnavailable', 'Step-by-step application guidance has not been verified for this listing. Follow the official scheme links below.')) +
      '</p>';
  }
  var audienceText = scheme.audience.map(function(group) {
    return displayLabel('audiences', group);
  }).join(', ');
  var coverageText = displayLabel('coverageTypes', scheme.coverage.type);
  if (scheme.coverage.states.length) {
    coverageText += ' (' + scheme.coverage.states.join(', ') + ')';
  }

  var ageEligibility = scheme.eligibility.minAge === null && scheme.eligibility.maxAge === null
    ? uiText('modal.noAge', 'No age limit used in this quick check; see scheme conditions')
    : scheme.eligibility.minAge + ' – ' + scheme.eligibility.maxAge + ' ' +
      uiText('modal.years', 'years');
  var incomeEligibility = scheme.eligibility.maxIncome === null
    ? uiText('modal.noIncome', 'Not used as a general filter; see scheme conditions')
    : '₹' + scheme.eligibility.maxIncome.toLocaleString('en-IN') +
      uiText('modal.perYear', '/year');
  var eligibilityNote = schemeText(scheme, 'eligibilityNote');
  var eligibilityNoteHtml = eligibilityNote
    ? '<li>' + DashboardHelpers.escapeHtml(uiText('modal.important', 'Important')) + ': ' + DashboardHelpers.escapeHtml(eligibilityNote) + '</li>'
    : '';
  var availability = schemeText(scheme, 'availability');
  var availabilityHtml = availability
    ? '<p class="card-ministry"><strong>' + DashboardHelpers.escapeHtml(uiText('modal.availability', 'Availability')) + ':</strong> ' + DashboardHelpers.escapeHtml(availability) +
      (scheme.verifiedOn ? ' ' + DashboardHelpers.escapeHtml(uiText('modal.checkedOn', 'Checked on')) + ' ' + DashboardHelpers.escapeHtml(scheme.verifiedOn) + '.' : '') + '</p>'
    : '';
  var reviewNoticeHtml = scheme.verificationStatus === 'needs-review' || !scheme.verifiedOn || !scheme.verificationSource
    || !scheme.applicationSteps.length
    ? '<p class="match-caution">' +
      DashboardHelpers.escapeHtml(uiText('modal.reviewNotice', 'Some details have not been source-verified in this tracker. Confirm current conditions on the official portal.')) +
      '</p>'
    : '';
  var incompleteFieldsHtml = '';
  if (scheme.incompleteFields.length) {
    var incompleteFieldLabels = {
      applicationSteps: 'Verified step-by-step application instructions',
      eligibility: 'Complete eligibility conditions',
      verifiedOn: 'Source checked date',
      verificationSource: 'Specific checked source'
    };
    incompleteFieldsHtml = '<p class="match-caution"><strong>' +
      DashboardHelpers.escapeHtml(uiText('modal.incompleteFields', 'Unavailable or incomplete in this listing:')) +
      '</strong> ' + DashboardHelpers.escapeHtml(scheme.incompleteFields.map(function(field) {
        return uiText('modal.incomplete.' + field, incompleteFieldLabels[field] || field);
      }).join(', ')) + '</p>';
  }
  var staleNoticeHtml = scheme.verifiedOn && isStale(scheme.verifiedOn)
    ? '<p class="match-caution">' +
      DashboardHelpers.escapeHtml(uiText('match.stale', 'This scheme information may be stale; verify it on the official portal.')) +
      '</p>'
    : '';
  var translationNoticeHtml = translatedFallbackNotice(scheme);
  var verificationSourceHtml = scheme.verificationSource
    ? '<p><a href="' + DashboardHelpers.escapeHtml(scheme.verificationSource) + '" target="_blank" rel="noopener noreferrer">' +
      DashboardHelpers.escapeHtml(uiText('modal.source', 'View checked official source')) + '</a></p>'
    : '';
  var deadlineInfo = DashboardHelpers.getDeadlineInfo(scheme.applicationDeadline, new Date());

  modalBody.innerHTML =
    '<h2 id="modal-title">' + DashboardHelpers.escapeHtml(schemeText(scheme, 'name')) + '</h2>' +
    officialSchemeName(scheme) +
    '<p class="card-ministry">' + DashboardHelpers.escapeHtml(schemeText(scheme, 'ministry')) + '</p>' +
    '<div id="modal-meta-actions" class="mini-scheme-actions" style="margin-bottom:10px;">' +
      '<span class="badge">' + DashboardHelpers.escapeHtml(displayLabel('categories', scheme.category)) + '</span>' +
    '</div>' +
    '<p class="card-scope">' +
      DashboardHelpers.escapeHtml(uiText('scheme.audience', 'Intended for:')) + ' ' + DashboardHelpers.escapeHtml(audienceText) + ' · ' +
      DashboardHelpers.escapeHtml(uiText('scheme.programType', 'Program type:')) + ' ' + DashboardHelpers.escapeHtml(displayLabel('programTypes', scheme.programType)) + ' · ' +
      DashboardHelpers.escapeHtml(uiText('scheme.coverage', 'Coverage:')) + ' ' + DashboardHelpers.escapeHtml(coverageText) +
    '</p>' +
    '<p class="desc" style="margin-top:12px">' + DashboardHelpers.escapeHtml(schemeText(scheme, 'description')) + '</p>' +
    availabilityHtml +
    reviewNoticeHtml +
    incompleteFieldsHtml +
    translationNoticeHtml +
    staleNoticeHtml +
    '<div class="card-benefit">💰 ' + DashboardHelpers.escapeHtml(schemeText(scheme, 'benefit')) + '</div>' +
    '<h3>📋 ' + DashboardHelpers.escapeHtml(uiText('modal.eligibility', 'Eligibility')) + '</h3>' +
    '<ul>' +
      '<li>' + DashboardHelpers.escapeHtml(uiText('modal.age', 'Age')) + ': ' + DashboardHelpers.escapeHtml(ageEligibility) + '</li>' +
      '<li>' + DashboardHelpers.escapeHtml(uiText('modal.income', 'Max Income')) + ': ' + DashboardHelpers.escapeHtml(incomeEligibility) + '</li>' +
      eligibilityNoteHtml +
      '<li>' + DashboardHelpers.escapeHtml(uiText('modal.gender', 'Gender')) + ': ' + DashboardHelpers.escapeHtml(displayLabel('genders', scheme.eligibility.gender)) + '</li>' +
      '<li>' + DashboardHelpers.escapeHtml(uiText('modal.categories', 'Categories')) + ': ' +
        DashboardHelpers.escapeHtml(scheme.eligibility.categories.map(function(category) {
          return uiText('category.' + category, category);
        }).join(', ')) + '</li>' +
      '<li>' + DashboardHelpers.escapeHtml(uiText('modal.education', 'Education')) + ': ' +
        DashboardHelpers.escapeHtml(scheme.eligibility.education.map(function(level) {
          return displayLabel('educationLevels', level);
        }).join(', ')) + '</li>' +
    '</ul>' +
    '<h3>📄 ' + DashboardHelpers.escapeHtml(uiText('modal.documents', 'Documents to prepare (confirm official requirements)')) + '</h3>' +
    '<p>' + DashboardHelpers.escapeHtml(uiText('modal.documentsNote', 'Document requirements can vary by course, state, and application year. Confirm the current list on the official portal.')) + '</p>' +
    '<ul>' + docsHtml + '</ul>' +
    '<h3>📝 ' + DashboardHelpers.escapeHtml(uiText('modal.applicationSteps', 'Application guidance')) + '</h3>' +
    applicationStepsHtml +
    verificationSourceHtml +
    '<a href="' + DashboardHelpers.escapeHtml(scheme.link) + '" target="_blank" rel="noopener noreferrer" class="apply-btn">' +
      DashboardHelpers.escapeHtml(uiText('modal.openPortal', 'Open Official Portal / Scheme Details')) + ' →</a>';

  renderRelatedScholarships(scheme, modalBody);
  var modalMetaActions = document.getElementById('modal-meta-actions');
  var modalDeadlinePill = createDeadlinePill(deadlineInfo);
  if (modalDeadlinePill) modalMetaActions.appendChild(modalDeadlinePill);
  appendCompareButton(modalMetaActions, scheme.id);
  modalMetaActions.appendChild(createBookmarkButton(scheme.id));

  modalBg.style.display = 'flex';
  if (!skipHistory) modalCloseBtn.focus();
}

document.getElementById('dashboard-profile-cta').addEventListener('click', function() {
  var formSection = document.getElementById('profile-form-section');
  if (formSection) {
    formSection.scrollIntoView({ behavior: 'smooth' });
  }
  var ageInput = document.getElementById('age');
  if (ageInput) ageInput.focus();
});

document.getElementById('clear-comparison').addEventListener('click', function() {
  comparedSchemeIds = [];
  renderComparison();
});

document.getElementById('scheme-search-form').addEventListener('submit', function(e) {
  e.preventDefault();
  var input = document.getElementById('scheme-search-input');
  runKeywordSearch(input.value, false);
});

document.getElementById('scheme-search-clear').addEventListener('click', function() {
  var input = document.getElementById('scheme-search-input');
  input.value = '';
  runKeywordSearch('', true);
});

var discoveryCategoryButtons = document.querySelectorAll('.discovery-category-btn');
for (var discoveryIndex = 0; discoveryIndex < discoveryCategoryButtons.length; discoveryIndex++) {
  discoveryCategoryButtons[discoveryIndex].addEventListener('click', function() {
    activeDiscoveryCategory = this.getAttribute('data-discovery-category') || 'all';
    for (var buttonIndex = 0; buttonIndex < discoveryCategoryButtons.length; buttonIndex++) {
      var isActive = discoveryCategoryButtons[buttonIndex] === this;
      discoveryCategoryButtons[buttonIndex].classList.toggle('active', isActive);
      discoveryCategoryButtons[buttonIndex].setAttribute('aria-pressed', isActive ? 'true' : 'false');
    }
    refreshDiscoveryResults();
  });
}

document.getElementById('discovery-provider').addEventListener('change', refreshDiscoveryResults);
document.getElementById('discovery-funding').addEventListener('change', refreshDiscoveryResults);
document.getElementById('discovery-benefit').addEventListener('change', refreshDiscoveryResults);

document.getElementById('discovery-reset').addEventListener('click', function() {
  document.getElementById('scheme-search-input').value = '';
  document.getElementById('discovery-provider').value = 'all';
  document.getElementById('discovery-funding').value = 'all';
  document.getElementById('discovery-benefit').value = 'all';
  activeDiscoveryCategory = 'all';
  for (var buttonIndex = 0; buttonIndex < discoveryCategoryButtons.length; buttonIndex++) {
    var isActive = discoveryCategoryButtons[buttonIndex].getAttribute('data-discovery-category') === 'all';
    discoveryCategoryButtons[buttonIndex].classList.toggle('active', isActive);
    discoveryCategoryButtons[buttonIndex].setAttribute('aria-pressed', isActive ? 'true' : 'false');
  }
  activeSearchQuery = '';
  renderSearchResults('');
});

document.getElementById('clear-viewed-btn').addEventListener('click', function() {
  recentlyViewed = [];
  renderDashboard();
});

document.getElementById('clear-searched-btn').addEventListener('click', function() {
  recentSearches = [];
  renderDashboard();
});

function closeModal() {
  modalBg.style.display = 'none';
  openSchemeId = null;
  if (lastFocusedElement && typeof lastFocusedElement.focus === 'function') {
    lastFocusedElement.focus();
  }
}

modalCloseBtn.addEventListener('click', closeModal);

modalBg.addEventListener('click', function(e) {
  if (e.target === modalBg) {
    closeModal();
  }
});

document.addEventListener('keydown', function(e) {
  if (modalBg.style.display !== 'flex') return;
  if (e.key === 'Escape') {
    closeModal();
    return;
  }
  if (e.key !== 'Tab') return;

  var focusable = modalBg.querySelectorAll('a[href], button:not([disabled]), [tabindex]:not([tabindex="-1"])');
  if (!focusable.length) {
    e.preventDefault();
    modalBg.querySelector('.modal-box').focus();
    return;
  }
  var first = focusable[0];
  var last = focusable[focusable.length - 1];
  if (e.shiftKey && document.activeElement === first) {
    e.preventDefault();
    last.focus();
  } else if (!e.shiftKey && document.activeElement === last) {
    e.preventDefault();
    first.focus();
  }
});

window.addEventListener('online', updateNetworkStatus);
window.addEventListener('offline', updateNetworkStatus);
if ('serviceWorker' in navigator) {
  navigator.serviceWorker.addEventListener('message', function(event) {
    if (event.data && event.data.type === 'CACHE_UPDATE_FAILED') {
      cacheUpdateFailed = true;
      updateNetworkStatus();
    }
  });
}

if ('serviceWorker' in navigator) {
  window.addEventListener('load', function() {
    navigator.serviceWorker.register('./sw.js')
      .then(function(registration) {
        return registration.update().catch(function(error) {
          cacheUpdateFailed = true;
          console.error('Could not check for app updates:', error);
          updateNetworkStatus();
        });
      })
      .catch(function(error) {
        cacheUnavailable = true;
        console.error('Could not register the offline cache:', error);
        updateNetworkStatus();
      });
  });
}
