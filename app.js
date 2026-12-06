// Form submission
var form = document.getElementById('eligibility-form');
var resultsSection = document.getElementById('results-section');
var resultsList = document.getElementById('results-list');
var resultsSummary = document.getElementById('results-summary');
var noResults = document.getElementById('no-results');
var rejectionForm = document.getElementById('rejection-form');
var rejectionSchemeSelect = document.getElementById('rejection-scheme');
var rejectionDocumentFieldset = document.getElementById('rejection-document-fieldset');
var rejectionDocumentOptions = document.getElementById('rejection-document-options');
var rejectionAnalysisResults = document.getElementById('rejection-analysis-results');
var matchedSchemes = [];
var schemes = [];
var schemesLoaded = false;
var dataStatus = document.getElementById('data-status');
var networkStatus = document.getElementById('network-status');
var languageStatus = document.getElementById('language-status');
var submitButton = form.querySelector('button[type="submit"]');
var languageButtons = document.querySelectorAll('.language-btn');
var fontSizeButtons = document.querySelectorAll('.font-size-btn');
var reducedMotionButton = document.getElementById('reduced-motion-toggle');
var accessibilityStatus = document.getElementById('accessibility-status');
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
var lastBookmarkFeedback = null;
var documentChecklistState = {};
var lastRejectionSubmission = null;
var applicationTrackerEntries = [];
var nextApplicationTrackerId = 1;
var deadlineCalendarMonth = new Date(new Date().getFullYear(), new Date().getMonth(), 1);
var activeDeadlineFilter = 'all';
var deadlineManagementItems = [];

function findSchemeById(id) {
  for (var i = 0; i < schemes.length; i++) {
    if (schemes[i].id === id) return schemes[i];
  }
  return null;
}

function updateBreadcrumbs(scheme) {
  var eligibilityLink = document.getElementById('breadcrumb-eligibility-link');
  var resultsItem = document.getElementById('breadcrumb-results-item');
  var resultsLink = document.getElementById('breadcrumb-results-link');
  var detailItem = document.getElementById('breadcrumb-detail-item');
  var detailName = document.getElementById('breadcrumb-detail-name');
  var hasResults = resultsSection.style.display !== 'none';
  if (resultsItem) resultsItem.hidden = !hasResults;
  if (detailItem) detailItem.hidden = !scheme;
  if (detailName) detailName.textContent = scheme ? schemeText(scheme, 'name') : '';
  if (eligibilityLink) {
    if (!hasResults && !scheme) eligibilityLink.setAttribute('aria-current', 'page');
    else eligibilityLink.removeAttribute('aria-current');
  }
  if (detailItem) {
    if (scheme) detailItem.setAttribute('aria-current', 'page');
    else detailItem.removeAttribute('aria-current');
  }
  if (resultsLink) {
    if (hasResults && !scheme) resultsLink.setAttribute('aria-current', 'page');
    else resultsLink.removeAttribute('aria-current');
  }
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
      ? uiText('comparison.selectedButton', 'Selected to compare')
      : uiText('comparison.compareButton', 'Compare');
  }
  if (clickedButton && !clickedButtonFound) {
    var clickedSelected = comparedSchemeIds.indexOf(Number(clickedButton.getAttribute('data-scheme-id'))) !== -1;
    clickedButton.setAttribute('aria-pressed', clickedSelected ? 'true' : 'false');
    clickedButton.textContent = clickedSelected
      ? uiText('comparison.selectedButton', 'Selected to compare')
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
  var printButton = document.getElementById('print-comparison');
  if (printButton) printButton.disabled = selected.length < 2;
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
  ? uiText('comparison.selectedButton', 'Selected to compare')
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

function renderBookmarkStatus() {
  if (!lastBookmarkFeedback) return;
  var status = document.getElementById('bookmark-status');
  if (!status) return;
  var scheme = findSchemeById(lastBookmarkFeedback.id);
  var name = scheme ? schemeText(scheme, 'name') : uiText('bookmark.unknown', 'Scholarship');
  var key = lastBookmarkFeedback.removed ? 'bookmark.removed' : 'bookmark.added';
  var fallback = lastBookmarkFeedback.removed
    ? '{name} removed from bookmarks.'
    : '{name} added to bookmarks.';
  status.textContent = uiText(key, fallback).replace('{name}', name);
}

function toggleBookmark(id) {
  var wasBookmarked = isBookmarked(id);
  bookmarkedIds = DashboardHelpers.toggleBookmarkList(bookmarkedIds, id);
  lastBookmarkFeedback = { id: id, removed: wasBookmarked };
  renderDashboard();
  if (resultsSection.style.display !== 'none') {
    showResults(getVisibleFilteredSchemes());
  }
  renderBookmarkStatus();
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

function setFontSize(size, announce) {
  var sizes = ['small', 'normal', 'large'];
  if (sizes.indexOf(size) === -1) return;
  document.documentElement.setAttribute('data-font-size', size);
  for (var i = 0; i < fontSizeButtons.length; i++) {
    var selected = fontSizeButtons[i].getAttribute('data-font-size') === size;
    fontSizeButtons[i].setAttribute('aria-pressed', selected ? 'true' : 'false');
  }
  if (announce && accessibilityStatus) {
    var englishSizeLabels = { small: 'Small', normal: 'Default', large: 'Large' };
    var sizeLabel = uiText('accessibility.size.' + size, englishSizeLabels[size]);
    accessibilityStatus.textContent = uiText('accessibility.sizeStatus', 'Text size: {size}')
      .replace('{size}', sizeLabel);
  }
}

function prefersReducedMotion() {
  return document.documentElement.getAttribute('data-reduced-motion') === 'true' ||
    (typeof window.matchMedia === 'function' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches);
}

setFontSize('normal', false);
for (var fontSizeIndex = 0; fontSizeIndex < fontSizeButtons.length; fontSizeIndex++) {
  fontSizeButtons[fontSizeIndex].addEventListener('click', function() {
    setFontSize(this.getAttribute('data-font-size'), true);
  });
}

if (reducedMotionButton) {
  reducedMotionButton.setAttribute('aria-pressed', 'false');
  reducedMotionButton.addEventListener('click', function() {
    var reduceMotion = this.getAttribute('aria-pressed') !== 'true';
    this.setAttribute('aria-pressed', reduceMotion ? 'true' : 'false');
    if (reduceMotion) document.documentElement.setAttribute('data-reduced-motion', 'true');
    else document.documentElement.removeAttribute('data-reduced-motion');
  });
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

function getSelectedRejectionDocuments() {
  if (!rejectionDocumentOptions) return [];
  var checkboxes = rejectionDocumentOptions.querySelectorAll('.rejection-document-check');
  var selected = [];
  for (var i = 0; i < checkboxes.length; i++) {
    if (checkboxes[i].checked) selected.push(Number(checkboxes[i].value));
  }
  return selected;
}

function renderRejectionDocumentOptions(scheme, selectedDocuments) {
  if (!rejectionDocumentOptions || !rejectionDocumentFieldset) return;
  rejectionDocumentOptions.textContent = '';
  var documents = scheme ? schemeDocuments(scheme) : [];
  rejectionDocumentFieldset.hidden = !documents.length;
  documents.forEach(function(doc, index) {
    var label = document.createElement('label');
    label.className = 'rejection-document-option';
    var checkbox = document.createElement('input');
    checkbox.type = 'checkbox';
    checkbox.className = 'rejection-document-check';
    checkbox.value = String(index);
    checkbox.checked = Array.isArray(selectedDocuments) &&
      (selectedDocuments.indexOf(index) !== -1 || selectedDocuments.indexOf(doc) !== -1);
    var text = document.createElement('span');
    text.textContent = doc;
    label.appendChild(checkbox);
    label.appendChild(text);
    rejectionDocumentOptions.appendChild(label);
  });
}

function populateRejectionSchemeOptions() {
  if (!rejectionSchemeSelect || !schemes.length) return;
  var selectedId = rejectionSchemeSelect.value;
  var selectedDocuments = getSelectedRejectionDocuments();
  rejectionSchemeSelect.textContent = '';
  var placeholder = document.createElement('option');
  placeholder.value = '';
  placeholder.disabled = true;
  placeholder.selected = true;
  placeholder.textContent = uiText('rejection.schemePlaceholder', 'Choose a scholarship');
  rejectionSchemeSelect.appendChild(placeholder);

  schemes.forEach(function(scheme) {
    if (scheme.programType !== 'scholarship' || !scheme.audience || scheme.audience.indexOf('students') === -1) return;
    var option = document.createElement('option');
    option.value = String(scheme.id);
    option.textContent = schemeText(scheme, 'name');
    rejectionSchemeSelect.appendChild(option);
  });
  var analyzeButton = document.getElementById('rejection-analyze-button');
  if (analyzeButton) analyzeButton.disabled = rejectionSchemeSelect.children.length < 2;
  var selectedScheme = findSchemeById(Number(selectedId));
  if (selectedScheme && selectedScheme.programType === 'scholarship') {
    rejectionSchemeSelect.value = String(selectedScheme.id);
    renderRejectionDocumentOptions(selectedScheme, selectedDocuments);
  } else {
    rejectionSchemeSelect.value = '';
    renderRejectionDocumentOptions(null, []);
  }
}

function rejectionTextContains(text, terms) {
  return terms.some(function(term) {
    return text.indexOf(term) !== -1;
  });
}

function rejectionReasonMentionsDocument(doc, reason) {
  var normalizedDoc = String(doc || '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
  if (!normalizedDoc || !reason) return false;
  if (reason.indexOf(normalizedDoc) !== -1) return true;

  var aliases = [
    { document: /aadhaar|aadhar/, reason: /aadhaar|aadhar|uidai/ },
    { document: /marksheet/, reason: /marksheets?|mark sheets?|academic record/ },
    { document: /income certificate/, reason: /income (certificate|proof)|certificate of income/ },
    { document: /caste certificate/, reason: /caste certificate|caste proof/ },
    { document: /tribal certificate/, reason: /tribal certificate|tribe certificate/ },
    { document: /fee receipt/, reason: /fee receipt|fee proof/ },
    { document: /admission/, reason: /admission (letter|proof|record)?/ },
    { document: /bank/, reason: /bank (account|details|proof)?/ },
    { document: /school id/, reason: /school id|student id/ }
  ];
  if (aliases.some(function(alias) {
    return alias.document.test(normalizedDoc) && alias.reason.test(reason);
  })) return true;
  return /certificate/.test(normalizedDoc) && /certificate/.test(reason) &&
    rejectionTextContains(reason, ['missing', 'invalid', 'expired', 'unreadable', 'wrong', 'unclear']);
}

function buildRejectionAnalysis(scheme, reason, flaggedDocuments, profile) {
  var reasonText = String(reason || '').trim().toLowerCase();
  var reportedDocuments = Array.isArray(flaggedDocuments) ? flaggedDocuments : [];
  var reasonTypes = [
    {
      key: 'eligibility',
      terms: ['eligib', 'criteria', 'qualification', 'income', 'age', 'category', 'caste', 'gender', 'course', 'marks', 'percentage', 'state', 'domicile'],
      fallback: 'A listed eligibility condition or a scheme-specific requirement may not have been met.'
    },
    {
      key: 'documents',
      terms: ['document', 'certificate', 'proof', 'upload', 'file', 'missing', 'invalid', 'expired', 'unreadable', 'aadhaar', 'aadhar', 'bank', 'marksheet', 'mark sheet', 'receipt', 'admission'],
      fallback: 'A required document may be missing, expired, unreadable, inconsistent, or in an unsupported format.'
    },
    {
      key: 'deadline',
      terms: ['deadline', 'late', 'last date', 'closing date', 'application window', 'after due', 'closed'],
      fallback: 'The application or a correction may have been submitted outside the official window.'
    },
    {
      key: 'processing',
      terms: ['incomplete', 'form', 'application', 'signature', 'verification', 'mismatch', 'incorrect', 'duplicate', 'institution'],
      fallback: 'A form field, signature, institution verification, or required correction may be incomplete.'
    }
  ];
  var possibleReasons = reasonTypes.filter(function(type) {
    return rejectionTextContains(reasonText, type.terms) ||
      (type.key === 'documents' && reportedDocuments.length > 0);
  });
  if (!possibleReasons.length) possibleReasons = reasonTypes;

  var sourceDocuments = scheme.documents || [];
  var documents = schemeDocuments(scheme).map(function(doc, index) {
    var mentioned = rejectionReasonMentionsDocument(sourceDocuments[index] || doc, reasonText);
    var reported = reportedDocuments.indexOf(index) !== -1 ||
      reportedDocuments.indexOf(String(index)) !== -1 ||
      reportedDocuments.indexOf(doc) !== -1;
    return { name: doc, mentioned: mentioned, reported: reported, needsReview: mentioned || reported };
  });
  var identifiedDocuments = documents.filter(function(doc) { return doc.needsReview; });
  var alternatives = DashboardHelpers.getRelatedScholarships(schemes, scheme, 6, profile, new Date())
    .filter(function(item) { return !item.isClosed; })
    .slice(0, 3);

  return {
    possibleReasons: possibleReasons,
    documents: documents,
    identifiedDocuments: identifiedDocuments,
    correctiveActions: [
      'eligibility',
      identifiedDocuments.length ? 'documentsIdentified' : 'documentsGeneral',
      'processing'
    ],
    alternatives: alternatives
  };
}

function renderRejectionAnalysis(scheme, reason, flaggedDocuments) {
  if (!rejectionAnalysisResults) return;
  var analysis = buildRejectionAnalysis(scheme, reason, flaggedDocuments, studentProfile);
  rejectionAnalysisResults.textContent = '';
  rejectionAnalysisResults.hidden = false;
  addTextElement(
    rejectionAnalysisResults,
    'p',
    'rejection-analysis-disclaimer',
    uiText(
      'rejection.disclaimer',
      'Possible explanations only—not confirmed rejection reasons. Suggestions use keywords in your note and the selected scheme’s listed details; the text entered is not independently verified. The authority’s notice and records are the source of truth.'
    )
  );
  var reportedReason = document.createElement('section');
  addTextElement(reportedReason, 'h3', '', uiText('rejection.reportedHeading', 'Reason you entered'));
  addTextElement(reportedReason, 'p', 'rejection-reported-reason', reason);
  rejectionAnalysisResults.appendChild(reportedReason);

  var possibleSection = document.createElement('section');
  addTextElement(possibleSection, 'h3', '', uiText('rejection.possibleHeading', 'Possible explanations to check'));
  var reasonsList = document.createElement('ul');
  analysis.possibleReasons.forEach(function(item) {
    addTextElement(reasonsList, 'li', '', uiText('rejection.reason.' + item.key, item.fallback));
  });
  possibleSection.appendChild(reasonsList);
  if (scheme.eligibility && scheme.eligibility.note) {
    addTextElement(
      possibleSection,
      'p',
      'rejection-scheme-note',
      uiText('rejection.schemeNote', 'The listing includes this additional condition; verify it in the current official rules:') +
        ' ' + scheme.eligibility.note
    );
  }
  rejectionAnalysisResults.appendChild(possibleSection);

  var documentSection = document.createElement('section');
  addTextElement(documentSection, 'h3', '', uiText('rejection.documentsHeading', 'Documents to review'));
  addTextElement(
    documentSection,
    'p',
    'rejection-document-note',
    analysis.identifiedDocuments.length
      ? uiText('rejection.documentsFlagged', 'These items were named in your reason or selected from the notice; that does not confirm they caused the rejection.')
      : uiText('rejection.documentsGeneral', 'No specific document was identified. Compare every listed requirement with the notice and your submitted files.')
  );
  var documentsList = document.createElement('ul');
  analysis.documents.forEach(function(item) {
    addTextElement(
      documentsList,
      'li',
      item.needsReview ? 'rejection-document-identified' : '',
      item.name + ' — ' + uiText(
        item.needsReview ? 'rejection.documentFlagged' : 'rejection.documentCheck',
        item.needsReview ? 'Mentioned or selected for review' : 'Verify against the official checklist'
      )
    );
  });
  documentSection.appendChild(documentsList);
  rejectionAnalysisResults.appendChild(documentSection);

  var actionsSection = document.createElement('section');
  addTextElement(actionsSection, 'h3', '', uiText('rejection.actionsHeading', 'Corrective actions to consider'));
  var actionsList = document.createElement('ul');
  analysis.correctiveActions.forEach(function(action) {
    addTextElement(actionsList, 'li', '', uiText('rejection.action.' + action, 'Review the official rejection notice and contact the scheme helpdesk for clarification.'));
  });
  actionsList.appendChild(document.createElement('li')).textContent = uiText(
    'rejection.action.contact',
    'Use the official portal or institution helpdesk to ask about correction, appeal, or reapplication steps and their deadlines.'
  );
  actionsSection.appendChild(actionsList);
  rejectionAnalysisResults.appendChild(actionsSection);

  var alternativesSection = document.createElement('section');
  addTextElement(alternativesSection, 'h3', '', uiText('rejection.alternativesHeading', 'Alternative scholarships to explore'));
  addTextElement(
    alternativesSection,
    'p',
    'rejection-alternative-note',
    uiText(
      'rejection.alternativeDisclaimer',
      'Suggestions are related to this scholarship and ranked using your current profile when available. They are not eligibility confirmations.'
    )
  );
  if (!analysis.alternatives.length) {
    addTextElement(
      alternativesSection,
      'p',
      'rejection-alternatives-empty',
      uiText('rejection.alternativesEmpty', 'No closely related open scholarships were found in the current list. Use search and verify other official opportunities.')
    );
  }
  analysis.alternatives.forEach(function(item) {
    var card = document.createElement('article');
    card.className = 'rejection-alternative-card';
    addTextElement(card, 'h4', '', schemeText(item.scheme, 'name'));
    addTextElement(card, 'p', '', schemeText(item.scheme, 'benefit'));
    addTextElement(
      card,
      'p',
      'rejection-alternative-fit',
      item.matchesProfile
        ? uiText('rejection.alternativeProfileMatch', 'Matches selected profile checks only; confirm all official conditions.')
        : uiText('rejection.alternativeReview', 'Review the full eligibility requirements and application status.')
    );
    var actions = document.createElement('div');
    actions.className = 'mini-scheme-actions';
    var detailsButton = addTextElement(actions, 'button', 'mini-link-btn', uiText('card.details', 'View Details'));
    detailsButton.type = 'button';
    detailsButton.addEventListener('click', function() { openModal(item.scheme.id); });
    addSafeExternalLink(actions, item.scheme.link, uiText('rejection.alternativePortal', 'Open official portal'));
    card.appendChild(actions);
    alternativesSection.appendChild(card);
  });
  rejectionAnalysisResults.appendChild(alternativesSection);
}

function addTextElement(parent, tagName, className, text) {
  var element = document.createElement(tagName);
  if (className) element.className = className;
  if (className === 'panel-empty') element.setAttribute('role', 'status');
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
  dataStatus.setAttribute('role', key === 'loadError' ? 'alert' : 'status');
  dataStatus.setAttribute('aria-live', key === 'loadError' ? 'assertive' : 'polite');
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
  renderBookmarkStatus();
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

  var titleElements = document.querySelectorAll('[data-i18n-title]');
  for (var titleIndex = 0; titleIndex < titleElements.length; titleIndex++) {
    var titleElement = titleElements[titleIndex];
    var titleKey = titleElement.getAttribute('data-i18n-title');
    var englishTitle = titleElement.getAttribute('data-english-title');
    if (englishTitle === null) {
      englishTitle = titleElement.getAttribute('title');
      titleElement.setAttribute('data-english-title', englishTitle);
    }
    titleElement.setAttribute('title', uiText(titleKey, englishTitle));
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
  populateRejectionSchemeOptions();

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
  if (lastRejectionSubmission) {
    var rejectionScheme = findSchemeById(lastRejectionSubmission.schemeId);
    if (rejectionScheme) {
      renderRejectionAnalysis(
        rejectionScheme,
        lastRejectionSubmission.reason,
        lastRejectionSubmission.flaggedDocuments
      );
    }
  }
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
    populateRejectionSchemeOptions();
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
  updateBreadcrumbs(null);
  loadOfficialListings().then(function() {
    renderOfficialListings();
    renderDashboard();
  });
  resultsSection.focus();
  resultsSection.scrollIntoView({ behavior: prefersReducedMotion() ? 'auto' : 'smooth' });

  // reset filter
  var pills = document.querySelectorAll('.filter-btn');
  for (var i = 0; i < pills.length; i++) {
    pills[i].classList.remove('active');
    pills[i].setAttribute('aria-pressed', 'false');
  }
  var allFilter = document.querySelector('[data-filter="All"]');
  allFilter.classList.add('active');
  allFilter.setAttribute('aria-pressed', 'true');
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
    updateBreadcrumbs(null);
    resultsList.textContent = '';
    resultsSummary.textContent = '';
    noResults.style.display = 'none';
    if (modalBg) closeModal();
    for (var index = 0; index < filterBtns.length; index++) {
      var isAllFilter = filterBtns[index].getAttribute('data-filter') === 'All';
      filterBtns[index].classList.toggle('active', isAllFilter);
      filterBtns[index].setAttribute('aria-pressed', isAllFilter ? 'true' : 'false');
    }
    renderDashboard();
  }, 0);
});

if (rejectionSchemeSelect) {
  rejectionSchemeSelect.addEventListener('change', function() {
    var scheme = findSchemeById(Number(rejectionSchemeSelect.value));
    renderRejectionDocumentOptions(scheme, []);
    lastRejectionSubmission = null;
    rejectionAnalysisResults.textContent = '';
    rejectionAnalysisResults.hidden = true;
  });
}

if (rejectionForm) {
  rejectionForm.addEventListener('submit', function(event) {
    event.preventDefault();
    var scheme = findSchemeById(Number(rejectionSchemeSelect.value));
    var reason = document.getElementById('rejection-reason').value.trim();
    if (!scheme || !reason) {
      rejectionAnalysisResults.hidden = false;
      rejectionAnalysisResults.textContent = uiText(
        'rejection.formIncomplete',
        'Choose a scholarship and enter the rejection reason from your notice.'
      );
      return;
    }
    lastRejectionSubmission = {
      schemeId: scheme.id,
      reason: reason,
      flaggedDocuments: getSelectedRejectionDocuments()
    };
    renderRejectionAnalysis(scheme, reason, lastRejectionSubmission.flaggedDocuments);
  });

  rejectionForm.addEventListener('reset', function() {
    lastRejectionSubmission = null;
    window.setTimeout(function() {
      renderRejectionDocumentOptions(null, []);
      rejectionAnalysisResults.textContent = '';
      rejectionAnalysisResults.hidden = true;
    }, 0);
  });
}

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
    ? uiText('card.bookmarked', 'Bookmarked')
    : uiText('card.bookmark', 'Bookmark');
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
  renderDeadlineManagement();
  renderBookmarksPanel(validBookmarks);
  renderRecentlyViewedPanel(validViewed);
  renderRecentlySearchedPanel();
  renderApplicationTracker();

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

function addSafeExternalLink(parent, url, label) {
  if (!url) return null;
  var parsedUrl;
  try {
    parsedUrl = new URL(url);
  } catch (error) {
    return null;
  }
  if (parsedUrl.protocol !== 'https:' || parsedUrl.username || parsedUrl.password) return null;
  var link = addTextElement(parent, 'a', '', label);
  link.href = parsedUrl.href;
  link.target = '_blank';
  link.rel = 'noopener noreferrer';
  return link;
}

function renderDeadlineCalendar(items) {
  var container = document.getElementById('deadline-calendar');
  var monthLabel = document.getElementById('deadline-calendar-month');
  if (!container || !monthLabel) return;
  container.textContent = '';
  var year = deadlineCalendarMonth.getFullYear();
  var month = deadlineCalendarMonth.getMonth();
  monthLabel.textContent = deadlineCalendarMonth.toLocaleDateString(currentLanguage === 'kn' ? 'kn-IN' : 'en-IN', {
    month: 'long',
    year: 'numeric'
  });

  var eventsByDate = {};
  items.forEach(function(item) {
    [item.applicationStart, item.applicationEnd].forEach(function(date, index) {
      if (!date || (index === 1 && date === item.applicationStart)) return;
      var parsed = DashboardHelpers.parseIsoDateLocal(date);
      if (!parsed || parsed.getFullYear() !== year || parsed.getMonth() !== month) return;
      if (!eventsByDate[date]) eventsByDate[date] = [];
      eventsByDate[date].push((index === 0 ? 'Opens: ' : 'Deadline: ') + item.title);
    });
  });

  var table = document.createElement('table');
  table.className = 'deadline-calendar-table';
  table.setAttribute('aria-label', monthLabel.textContent);
  var thead = document.createElement('thead');
  var header = document.createElement('tr');
  var weekdays = [
    ['sun', 'Sunday'], ['mon', 'Monday'], ['tue', 'Tuesday'], ['wed', 'Wednesday'],
    ['thu', 'Thursday'], ['fri', 'Friday'], ['sat', 'Saturday']
  ];
  weekdays.forEach(function(day) {
    var th = document.createElement('th');
    th.scope = 'col';
    th.textContent = uiText('deadlines.weekday.' + day[0], day[1]);
    header.appendChild(th);
  });
  thead.appendChild(header);
  table.appendChild(thead);

  var tbody = document.createElement('tbody');
  var firstWeekday = new Date(year, month, 1).getDay();
  var daysInMonth = new Date(year, month + 1, 0).getDate();
  var totalCells = Math.ceil((firstWeekday + daysInMonth) / 7) * 7;
  for (var start = 0; start < totalCells; start += 7) {
    var row = document.createElement('tr');
    for (var offset = 0; offset < 7; offset++) {
      var dayNumber = start + offset - firstWeekday + 1;
      var cell = document.createElement('td');
      if (dayNumber < 1 || dayNumber > daysInMonth) {
        cell.className = 'deadline-calendar-empty';
      } else {
        var dateKey = year + '-' + String(month + 1).padStart(2, '0') + '-' + String(dayNumber).padStart(2, '0');
        var dateEvents = eventsByDate[dateKey] || [];
        cell.className = dateEvents.length ? 'deadline-calendar-has-events' : '';
        cell.setAttribute('aria-label', dateKey + (dateEvents.length ? ': ' + dateEvents.join('; ') : ''));
        addTextElement(cell, 'span', 'calendar-day-number', String(dayNumber));
        if (dateEvents.length) {
          addTextElement(cell, 'span', 'calendar-event-count', String(dateEvents.length));
          cell.title = dateEvents.join('\n');
        }
      }
      row.appendChild(cell);
    }
    tbody.appendChild(row);
  }
  table.appendChild(tbody);
  container.appendChild(table);
}

function renderDeadlineList() {
  var container = document.getElementById('deadline-list');
  var status = document.getElementById('deadline-list-status');
  if (!container || !status) return;
  container.textContent = '';
  var visibleItems = deadlineManagementItems.filter(function(item) {
    return activeDeadlineFilter === 'all' || item.status === activeDeadlineFilter;
  });
  status.textContent = uiText('deadlines.count', '{count} listings').replace('{count}', visibleItems.length);

  if (!visibleItems.length) {
    addTextElement(container, 'p', 'panel-empty', uiText('deadlines.none', 'No scholarship dates match this status.'));
    return;
  }

  visibleItems.forEach(function(item) {
    var card = document.createElement('article');
    card.className = 'deadline-list-card';
    var header = document.createElement('div');
    header.className = 'deadline-list-card-header';
    addTextElement(header, 'h3', '', item.title);
    addTextElement(
      header,
      'span',
      'deadline-status-tag deadline-status-' + item.status,
      uiText('deadlines.status.' + item.status, item.status)
    );
    card.appendChild(header);
    if (item.subtitle) addTextElement(card, 'p', 'deadline-list-provider', item.subtitle);
    if (item.applicationStart) {
      addTextElement(card, 'p', '', uiText('deadlines.opens', 'Applications open:') + ' ' + formatListingDate(item.applicationStart));
    }
    if (item.applicationEnd) {
      var endLabel = item.status === 'closed'
        ? uiText('deadlines.closedOn', 'Closed on:')
        : uiText('deadlines.closes', 'Application deadline:');
      addTextElement(card, 'p', '', endLabel + ' ' + formatListingDate(item.applicationEnd));
    } else {
      addTextElement(card, 'p', 'deadline-unverified', uiText('deadlines.noDate', 'No application deadline is listed.'));
    }
    if (item.deadlineVerified) {
      addTextElement(card, 'p', 'deadline-verified', uiText('deadlines.verified', 'Deadline found in the official listing feed.'));
    } else {
      addTextElement(card, 'p', 'deadline-unverified', uiText('deadlines.unverified', 'Deadline not verified against the official listing; confirm it before applying.'));
    }

    var actions = document.createElement('div');
    actions.className = 'deadline-card-actions';
    if (item.scheme) {
      var detailsButton = document.createElement('button');
      detailsButton.type = 'button';
      detailsButton.className = 'mini-link-btn';
      detailsButton.textContent = uiText('card.details', 'View Details');
      detailsButton.addEventListener('click', function() { openModal(item.scheme.id); });
      actions.appendChild(detailsButton);
    }
    addSafeExternalLink(actions, item.url, uiText('deadlines.applyPortal', 'Open official portal'));
    if (item.sourceUrl && item.sourceUrl !== item.url) {
      addSafeExternalLink(actions, item.sourceUrl, uiText('deadlines.source', 'Source'));
    }
    card.appendChild(actions);
    container.appendChild(card);
  });
}

function renderRecentAnnouncements() {
  var container = document.getElementById('announcement-list');
  if (!container) return;
  container.textContent = '';
  var notices = officialListings && officialListings.karnataka && Array.isArray(officialListings.karnataka.notices)
    ? officialListings.karnataka.notices
    : [];
  var datedAnnouncements = [];
  var national = officialListings && officialListings.national && Array.isArray(officialListings.national.schemes)
    ? officialListings.national.schemes
    : [];
  national.forEach(function(item) {
    var announcedOn = item && (item.announcedOn || item.announcementDate);
    if (announcedOn) datedAnnouncements.push({ title: item.name, text: item.announcementText || '', date: announcedOn, url: item.sourceUrl });
  });

  if (!notices.length && !datedAnnouncements.length) {
    addTextElement(container, 'p', 'panel-empty', uiText('announcements.none', 'No dated scholarship announcements are available in the current official feed.'));
  }
  datedAnnouncements.forEach(function(item) {
    var card = document.createElement('article');
    card.className = 'announcement-card';
    addTextElement(card, 'h3', '', item.title || uiText('announcements.untitled', 'Scholarship announcement'));
    addTextElement(card, 'p', '', item.text || '');
    addTextElement(card, 'p', 'announcement-date', uiText('announcements.announcedOn', 'Announced:') + ' ' + formatListingDate(item.date));
    addSafeExternalLink(card, item.url, uiText('deadlines.source', 'Source'));
    container.appendChild(card);
  });
  notices.forEach(function(notice) {
    if (!notice || !notice.text) return;
    var card = document.createElement('article');
    card.className = 'announcement-card';
    addTextElement(card, 'p', '', notice.text);
    addTextElement(
      card,
      'p',
      'announcement-date',
      uiText('announcements.dateUnknown', 'Announcement date not supplied by the source feed.')
    );
    addSafeExternalLink(card, notice.url || notice.sourceUrl, uiText('announcements.openNotice', 'Open official notice'));
    container.appendChild(card);
  });
  if (officialListings && officialListings.checkedAt) {
    addTextElement(
      container,
      'p',
      'announcement-feed-date',
      uiText('announcements.feedChecked', 'Official listing feed checked:') + ' ' + formatListingDate(officialListings.checkedAt.slice(0, 10))
    );
  }
}

function renderDeadlineManagement() {
  deadlineManagementItems = DashboardHelpers.getDeadlineManagementItems(schemes, officialListings, new Date());
  renderDeadlineCalendar(deadlineManagementItems);
  renderDeadlineList();
  renderRecentAnnouncements();
}

function setDeadlineFilter(filter) {
  activeDeadlineFilter = filter;
  var filterButtons = document.querySelectorAll('.deadline-filter-btn');
  for (var i = 0; i < filterButtons.length; i++) {
    var active = filterButtons[i].getAttribute('data-deadline-filter') === filter;
    filterButtons[i].classList.toggle('active', active);
    filterButtons[i].setAttribute('aria-pressed', active ? 'true' : 'false');
  }
  renderDeadlineList();
}

function getApplicationTrackerStages() {
  return [
    { value: 'not-started', key: 'notStarted', label: 'Not Started' },
    { value: 'in-progress', key: 'inProgress', label: 'In Progress' },
    { value: 'submitted', key: 'submitted', label: 'Submitted' },
    { value: 'under-review', key: 'underReview', label: 'Under Review' },
    { value: 'approved', key: 'approved', label: 'Approved' },
    { value: 'rejected', key: 'rejected', label: 'Rejected' }
  ];
}

function findApplicationTrackerPortal(name) {
  var normalizedName = name.trim().toLowerCase();
  for (var i = 0; i < schemes.length; i++) {
    if (schemes[i].name && schemes[i].name.trim().toLowerCase() === normalizedName) {
      return schemes[i].link || '';
    }
  }
  return '';
}

function parseApplicationTrackerPortal(value) {
  if (!value.trim()) return '';
  try {
    var parsedUrl = new URL(value.trim());
    if (parsedUrl.protocol !== 'https:' || parsedUrl.username || parsedUrl.password) return null;
    return parsedUrl.href;
  } catch (error) {
    return null;
  }
}

function renderApplicationTracker() {
  var container = document.getElementById('application-tracker-list');
  if (!container) return;
  container.textContent = '';

  if (!applicationTrackerEntries.length) {
    addTextElement(container, 'p', 'application-tracker-empty', uiText('applicationTracker.empty', 'No applications are being tracked yet.'));
    return;
  }

  var stages = getApplicationTrackerStages();
  applicationTrackerEntries.forEach(function(entry) {
    var card = document.createElement('article');
    card.className = 'application-tracker-card';
    var header = document.createElement('div');
    header.className = 'application-tracker-card-header';
    addTextElement(header, 'h3', '', entry.name);
    var removeButton = document.createElement('button');
    removeButton.type = 'button';
    removeButton.className = 'application-tracker-remove-btn';
    removeButton.textContent = uiText('applicationTracker.remove', 'Remove application');
    removeButton.setAttribute('aria-label', removeButton.textContent + ': ' + entry.name);
    removeButton.addEventListener('click', function() {
      applicationTrackerEntries = applicationTrackerEntries.filter(function(item) {
        return item.id !== entry.id;
      });
      renderApplicationTracker();
      var trackerStatus = document.getElementById('application-tracker-status');
      trackerStatus.className = 'application-tracker-status';
      trackerStatus.textContent = uiText('applicationTracker.removed', 'Application removed from tracker.');
    });
    header.appendChild(removeButton);
    card.appendChild(header);

    var stageLabel = document.createElement('label');
    stageLabel.className = 'application-tracker-card-field';
    stageLabel.textContent = uiText('applicationTracker.label.stage', 'Application stage');
    var stageSelect = document.createElement('select');
    stageSelect.id = 'application-tracker-stage-' + entry.id;
    stageSelect.setAttribute('aria-label', uiText('applicationTracker.label.stage', 'Application stage') + ': ' + entry.name);
    stages.forEach(function(stage) {
      var option = document.createElement('option');
      option.value = stage.value;
      option.textContent = uiText('applicationTracker.stage.' + stage.key, stage.label);
      stageSelect.appendChild(option);
    });
    stageSelect.value = entry.stage;
    stageSelect.addEventListener('change', function() {
      entry.stage = stageSelect.value;
    });
    stageLabel.appendChild(stageSelect);
    card.appendChild(stageLabel);

    var dateLabel = document.createElement('label');
    dateLabel.className = 'application-tracker-card-field';
    dateLabel.textContent = uiText('applicationTracker.label.date', 'Application date');
    var dateInput = document.createElement('input');
    dateInput.type = 'date';
    dateInput.id = 'application-tracker-date-' + entry.id;
    dateInput.value = entry.applicationDate;
    dateInput.setAttribute('aria-label', uiText('applicationTracker.label.date', 'Application date') + ': ' + entry.name);
    dateInput.addEventListener('change', function() {
      entry.applicationDate = dateInput.value;
    });
    dateLabel.appendChild(dateInput);
    card.appendChild(dateLabel);

    var notesLabel = document.createElement('label');
    notesLabel.className = 'application-tracker-card-field application-tracker-notes-field';
    notesLabel.textContent = uiText('applicationTracker.label.notes', 'Notes');
    var notesInput = document.createElement('textarea');
    notesInput.id = 'application-tracker-notes-' + entry.id;
    notesInput.rows = 2;
    notesInput.maxLength = 1000;
    notesInput.value = entry.notes;
    notesInput.setAttribute('aria-label', uiText('applicationTracker.label.notes', 'Notes') + ': ' + entry.name);
    notesInput.addEventListener('input', function() {
      entry.notes = notesInput.value;
    });
    notesLabel.appendChild(notesInput);
    card.appendChild(notesLabel);

    var portalLink = addSafeExternalLink(
      card,
      entry.portalUrl,
      uiText('applicationTracker.checkPortal', 'Check status on official portal')
    );
    if (!portalLink) {
      addTextElement(card, 'p', 'application-tracker-portal-missing', uiText('applicationTracker.portalMissing', 'Add an official portal URL to check status directly.'));
    }
    container.appendChild(card);
  });
}

function renderBookmarksPanel(validBookmarks) {
  var container = document.getElementById('bookmarked-list');
  container.textContent = '';

  if (!validBookmarks.length) {
    addTextElement(
      container,
      'p',
      'panel-empty',
      uiText('dashboard.bookmarks.empty', 'No scholarships bookmarked yet. Use the Bookmark button on any scheme to save it here.')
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
  ).setAttribute('role', 'status');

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
  var exportButton = document.getElementById('download-matches-pdf');
  if (exportButton) exportButton.disabled = list.length === 0;
  noResults.style.display = list.length === 0 ? 'block' : 'none';
  if (!list.length) {
    noResults.textContent = matchedSchemes.length
      ? uiText('results.filterNone', 'No results in this filter. Choose another filter to see more matches.')
      : uiText('results.profileNone', 'No scholarships or schemes match the current profile. Review your details and confirm eligibility on official portals.');
  }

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
      '<p class="match-note"><strong class="term-tooltip" tabindex="0" title="' +
        DashboardHelpers.escapeHtml(uiText('help.tooltip.match', 'A possible match is not an eligibility confirmation.')) + '">' +
        DashboardHelpers.escapeHtml(uiText('match.possible', 'Possible match—not an eligibility confirmation.')) + '</strong> ' +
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

function getSchemeDeadlineRecord(schemeId) {
  for (var i = 0; i < deadlineManagementItems.length; i++) {
    if (deadlineManagementItems[i].schemeId === schemeId) return deadlineManagementItems[i];
  }
  return null;
}

function getDocumentGuidance(documentName) {
  var normalized = documentName.toLowerCase();
  if (normalized.indexOf('certificate') !== -1) {
    return {
      text: uiText('documents.obtain.certificate', 'Apply through the competent State/UT issuing authority. Requirements and validity periods vary by state.'),
      links: [{ url: 'https://services.india.gov.in/', label: uiText('documents.certificateServices', 'Find official certificate services') }]
    };
  }
  if (normalized.indexOf('aadhaar') !== -1) {
    return {
      text: uiText('documents.obtain.aadhaar', 'Use UIDAI services for Aadhaar requests or updates; do not share your Aadhaar details outside official portals.'),
      links: [
        { url: 'https://uidai.gov.in/', label: uiText('documents.uidai', 'UIDAI official services') },
        { url: 'https://www.digilocker.gov.in/', label: uiText('documents.digilocker', 'Check DigiLocker for issued documents') }
      ]
    };
  }
  if (normalized.indexOf('marksheet') !== -1 || normalized.indexOf('school id') !== -1 || normalized.indexOf('education certificate') !== -1) {
    return {
      text: uiText('documents.obtain.education', 'Request a duplicate or verified copy from your school, college, or examination board.'),
      links: [{ url: 'https://www.digilocker.gov.in/', label: uiText('documents.digilocker', 'Check DigiLocker for issued documents') }]
    };
  }
  if (normalized.indexOf('admission') !== -1 || normalized.indexOf('fee receipt') !== -1) {
    return {
      text: uiText('documents.obtain.institution', 'Ask your school or college administration for the current admission proof or fee receipt.'),
      links: []
    };
  }
  if (normalized.indexOf('bank') !== -1) {
    return {
      text: uiText('documents.obtain.bank', 'Request a current passbook copy or account document from your bank and confirm the scheme accepts it.'),
      links: []
    };
  }
  if (normalized.indexOf('ex-serviceman') !== -1) {
    return {
      text: uiText('documents.obtain.service', 'Contact the relevant service or welfare office for an official identity document.'),
      links: [{ url: 'https://ksb.gov.in/', label: uiText('documents.exServicemenPortal', 'Kendriya Sainik Board portal') }]
    };
  }
  return {
    text: uiText('documents.obtain.general', 'Contact the issuing institution or authority and confirm the required format on the official scheme portal.'),
    links: []
  };
}

function renderDocumentReadinessSummary(scheme, documents) {
  var status = document.getElementById('document-readiness-status');
  var missingList = document.getElementById('document-missing-items');
  var expiryWarnings = document.getElementById('document-expiry-warnings');
  if (!status || !missingList || !expiryWarnings) return;
  missingList.textContent = '';
  expiryWarnings.textContent = '';
  var schemeState = documentChecklistState[scheme.id] || {};
  documentChecklistState[scheme.id] = schemeState;
  var readyCount = 0;
  var missingDocuments = [];
  var warningMessages = [];

  documents.forEach(function(doc, index) {
    var documentState = schemeState[index];
    if (typeof documentState === 'boolean') {
      documentState = { ready: documentState, expiryDate: '' };
      schemeState[index] = documentState;
    } else if (!documentState || typeof documentState !== 'object') {
      documentState = { ready: false, expiryDate: '' };
      schemeState[index] = documentState;
    }
    if (documentState.ready === true) readyCount += 1;
    else missingDocuments.push({ name: doc });

    if (/certificate/i.test(doc) && documentState.expiryDate) {
      var expiry = DashboardHelpers.getDeadlineInfo(documentState.expiryDate, new Date());
      if (expiry && expiry.daysLeft < 0) {
        warningMessages.push(doc + ': ' + uiText('documents.expiredOn', 'expired on') + ' ' + formatListingDate(documentState.expiryDate));
      } else if (expiry && expiry.daysLeft <= 30) {
        warningMessages.push(doc + ': ' + uiText('documents.expiresSoon', 'expires within 30 days, on') + ' ' + formatListingDate(documentState.expiryDate));
      }
    }
  });

  status.textContent = uiText('documents.progress', '{ready} of {total} documents ready')
    .replace('{ready}', readyCount)
    .replace('{total}', documents.length);
  if (missingDocuments.length) {
    missingDocuments.forEach(function(missing) {
      var missingItem = document.createElement('li');
      addTextElement(missingItem, 'strong', '', missing.name);
      var guidance = getDocumentGuidance(missing.name);
      addTextElement(missingItem, 'p', '', guidance.text);
      guidance.links.forEach(function(linkInfo) {
        addSafeExternalLink(missingItem, linkInfo.url, linkInfo.label);
      });
      addSafeExternalLink(missingItem, scheme.link, uiText('documents.applicationPortal', 'Open scholarship application portal'));
      missingList.appendChild(missingItem);
    });
  } else {
    addTextElement(missingList, 'li', 'all-documents-ready', uiText('documents.allReady', 'You have marked all required documents as ready.'));
  }
  if (warningMessages.length) {
    warningMessages.forEach(function(message) {
      addTextElement(expiryWarnings, 'p', 'certificate-expiry-warning', message);
    });
  } else {
    addTextElement(expiryWarnings, 'p', 'certificate-expiry-clear', uiText('documents.noExpiryWarnings', 'No expired or soon-to-expire certificate dates entered.'));
  }
}

function renderModalDocumentChecklist(scheme, documents) {
  var list = document.getElementById('modal-document-checklist');
  if (!list) return;
  list.textContent = '';
  var schemeState = documentChecklistState[scheme.id] || {};
  documentChecklistState[scheme.id] = schemeState;

  documents.forEach(function(doc, index) {
    var documentState = schemeState[index];
    if (typeof documentState === 'boolean') {
      documentState = { ready: documentState, expiryDate: '' };
      schemeState[index] = documentState;
    } else if (!documentState || typeof documentState !== 'object') {
      documentState = { ready: false, expiryDate: '' };
      schemeState[index] = documentState;
    }

    var item = document.createElement('li');
    var label = document.createElement('label');
    label.className = 'document-checklist-item';
    var checkbox = document.createElement('input');
    checkbox.type = 'checkbox';
    checkbox.checked = documentState.ready === true;
    checkbox.setAttribute('aria-label', doc + ' ' + uiText('documents.readyToggle', 'ready'));
    var text = document.createElement('span');
    text.textContent = doc;
    var readiness = document.createElement('span');
    readiness.className = 'document-readiness-tag';
    readiness.textContent = uiText(documentState.ready ? 'documents.state.ready' : 'documents.state.pending', documentState.ready ? 'Ready' : 'Pending');
    checkbox.addEventListener('change', function() {
      documentState.ready = checkbox.checked;
      readiness.textContent = uiText(checkbox.checked ? 'documents.state.ready' : 'documents.state.pending', checkbox.checked ? 'Ready' : 'Pending');
      renderDocumentReadinessSummary(scheme, documents);
    });
    label.appendChild(checkbox);
    label.appendChild(text);
    label.appendChild(readiness);
    item.appendChild(label);

    if (/certificate/i.test(doc)) {
      var expiryLabel = document.createElement('label');
      expiryLabel.className = 'certificate-expiry-field';
      expiryLabel.appendChild(document.createTextNode(uiText('documents.expiryDate', 'Expiry date (optional):')));
      var expiryInput = document.createElement('input');
      expiryInput.type = 'date';
      expiryInput.value = documentState.expiryDate || '';
      expiryInput.setAttribute('aria-label', doc + ' ' + uiText('documents.expiryDate', 'expiry date'));
      expiryInput.addEventListener('change', function() {
        documentState.expiryDate = expiryInput.value;
        renderDocumentReadinessSummary(scheme, documents);
      });
      expiryLabel.appendChild(expiryInput);
      item.appendChild(expiryLabel);
    }
    list.appendChild(item);
  });
  renderDocumentReadinessSummary(scheme, documents);
}

function renderModalDocumentGlossary(documents) {
  var container = document.getElementById('document-glossary');
  if (!container) return;
  container.textContent = '';
  var glossary = [
    { match: 'income certificate', title: 'Income Certificate', titleKey: 'documents.glossary.income.title', text: 'An official certificate of family income issued by the competent State or UT authority.', textKey: 'documents.glossary.income.text' },
    { match: 'caste certificate', title: 'Caste Certificate', titleKey: 'documents.glossary.caste.title', text: 'An official record of a recognised caste category, issued by the competent authority.', textKey: 'documents.glossary.caste.text' },
    { match: 'tribal certificate', title: 'Tribal Certificate', titleKey: 'documents.glossary.tribal.title', text: 'An official Scheduled Tribe status certificate issued by the competent authority.', textKey: 'documents.glossary.tribal.text' },
    { match: 'aadhaar', title: 'Aadhaar', titleKey: 'documents.glossary.aadhaar.title', text: 'An identity number issued by UIDAI. Use the details and document format requested by the official scheme portal.', textKey: 'documents.glossary.aadhaar.text' }
  ];
  var documentText = documents.join(' ').toLowerCase();
  var relevant = glossary.filter(function(term) {
    return documentText.indexOf(term.match) !== -1;
  });
  if (relevant.length) {
    addTextElement(container, 'h4', '', uiText('documents.glossaryTitle', 'Certificate terms, in simple language'));
    relevant.forEach(function(term) {
      addTextElement(container, 'p', '', uiText(term.titleKey, term.title) + ': ' + uiText(term.textKey, term.text));
    });
  }
  var links = document.createElement('p');
  links.className = 'document-service-links';
  addSafeExternalLink(links, 'https://services.india.gov.in/', uiText('documents.certificateServices', 'Find official certificate services'));
  links.appendChild(document.createTextNode(' · '));
  addSafeExternalLink(links, 'https://www.digilocker.gov.in/', uiText('documents.digilocker', 'Check DigiLocker for issued documents'));
  container.appendChild(links);
}

// Filters
var filterBtns = document.querySelectorAll('.filter-btn');
for (var i = 0; i < filterBtns.length; i++) {
  filterBtns[i].addEventListener('click', function() {
    for (var j = 0; j < filterBtns.length; j++) {
      filterBtns[j].classList.remove('active');
      filterBtns[j].setAttribute('aria-pressed', 'false');
    }
    this.classList.add('active');
    this.setAttribute('aria-pressed', 'true');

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
  var deadlineRecord = getSchemeDeadlineRecord(scheme.id);
  var provider = scheme.provider || scheme.ministry || uiText('modal.detailNotListed', 'Not listed in reviewed sources');
  var responsibleDepartment = scheme.responsibleDepartment || scheme.department ||
    uiText('modal.departmentNotListed', 'Not specified in the reviewed listing');
  var applicationType = scheme.applicationType ||
    uiText('modal.freshRenewalUnknown', 'Fresh/renewal applicability is not specified; confirm the correct option on the official portal.');
  var selectionProcess = scheme.selectionProcess ||
    uiText('modal.selectionUnknown', 'Selection process not listed in the reviewed sources. Check the official scheme guidelines.');
  var faqUrl = (deadlineRecord && deadlineRecord.faqUrl) || scheme.faqUrl;
  var faqLinkHtml = faqUrl
    ? '<a href="' + DashboardHelpers.escapeHtml(faqUrl) + '" target="_blank" rel="noopener noreferrer">' +
      DashboardHelpers.escapeHtml(uiText('modal.officialFaq', 'Open official FAQs')) + '</a>'
    : DashboardHelpers.escapeHtml(uiText('modal.faqUnavailable', 'A scheme-specific official FAQ link was not found in the reviewed listing.'));
  var applicationWindowText = deadlineRecord && (deadlineRecord.applicationStart || deadlineRecord.applicationEnd)
    ? (deadlineRecord.applicationStart
      ? uiText('modal.applicationOpens', 'Opens:') + ' ' + formatListingDate(deadlineRecord.applicationStart) + ' · '
      : '') +
      (deadlineRecord.applicationEnd
        ? uiText('modal.applicationCloses', 'Deadline:') + ' ' + formatListingDate(deadlineRecord.applicationEnd)
        : uiText('modal.deadlineUnknown', 'Closing date not listed'))
    : uiText('modal.applicationWindowUnknown', 'No verified application window is listed. Check the official portal before applying.');
  var deadlineVerificationText = deadlineRecord && deadlineRecord.deadlineVerified
    ? uiText('modal.deadlineVerified', 'Deadline found in the official listing feed.')
    : uiText('modal.deadlineUnverified', 'Deadline not verified against the official listing; confirm it before applying.');
  var deadlineInfo = DashboardHelpers.getDeadlineInfo(scheme.applicationDeadline, new Date());
  var backToResultsHtml = resultsSection.style.display !== 'none'
    ? '<button type="button" id="modal-back-to-results" class="secondary-action-btn">' +
      DashboardHelpers.escapeHtml(uiText('navigation.backToResults', 'Back to matching results')) + '</button>'
    : '';

  modalBody.innerHTML =
    '<h2 id="modal-title">' + DashboardHelpers.escapeHtml(schemeText(scheme, 'name')) + '</h2>' +
    '<div class="sharing-actions screen-only">' +
      backToResultsHtml +
      '<button type="button" id="print-scheme-details" class="secondary-action-btn">' +
        DashboardHelpers.escapeHtml(uiText('sharing.printDetails', 'Print scholarship details')) + '</button>' +
      '<button type="button" id="download-document-checklist" class="secondary-action-btn">' +
        DashboardHelpers.escapeHtml(uiText('sharing.downloadChecklist', 'Download document checklist')) + '</button>' +
      '<button type="button" id="copy-application-link" class="secondary-action-btn">' +
        DashboardHelpers.escapeHtml(uiText('sharing.copyApplicationLink', 'Copy official application link')) + '</button>' +
      '<p id="scheme-sharing-status" class="sharing-status" role="status" aria-live="polite"></p>' +
    '</div>' +
    officialSchemeName(scheme) +
    '<p class="card-ministry"><strong>' + DashboardHelpers.escapeHtml(uiText('modal.provider', 'Provider')) + ':</strong> ' +
      DashboardHelpers.escapeHtml(provider) + ' · <strong>' +
      DashboardHelpers.escapeHtml(uiText('modal.responsibleDepartment', 'Responsible department')) + ':</strong> ' +
      DashboardHelpers.escapeHtml(responsibleDepartment) + '</p>' +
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
    '<p class="scheme-application-window"><strong>' + DashboardHelpers.escapeHtml(uiText('modal.applicationWindow', 'Application window')) +
      ':</strong> ' + DashboardHelpers.escapeHtml(applicationWindowText) + ' · ' +
      DashboardHelpers.escapeHtml(deadlineVerificationText) + '</p>' +
    '<p class="scheme-application-type"><strong>' + DashboardHelpers.escapeHtml(uiText('modal.freshRenewal', 'Fresh or renewal application')) +
      ':</strong> ' + DashboardHelpers.escapeHtml(applicationType) + '</p>' +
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
    '<h3>' + DashboardHelpers.escapeHtml(uiText('modal.selectionProcess', 'Selection process')) + '</h3>' +
    '<p>' + DashboardHelpers.escapeHtml(selectionProcess) + '</p>' +
    '<h3>📄 ' + DashboardHelpers.escapeHtml(uiText('modal.documents', 'Documents to prepare (confirm official requirements)')) + '</h3>' +
    '<p>' + DashboardHelpers.escapeHtml(uiText('modal.documentsNote', 'Document requirements can vary by course, state, and application year. Confirm the current list on the official portal.')) + '</p>' +
    '<p>' + DashboardHelpers.escapeHtml(uiText('documents.sessionOnly', 'Checklist and expiry dates stay only in this browser session; they are not sent to or saved on a server. You can prepare documents before applications open.')) + '</p>' +
    '<ul id="modal-document-checklist" class="document-checklist"></ul>' +
    '<p id="document-readiness-status" class="document-readiness-status" role="status" aria-live="polite"></p>' +
    '<h4>' + DashboardHelpers.escapeHtml(uiText('documents.missingTitle', 'Missing documents and how to obtain them')) + '</h4>' +
    '<ul id="document-missing-items" class="document-missing-list"></ul>' +
    '<h4>' + DashboardHelpers.escapeHtml(uiText('documents.expiryTitle', 'Certificate expiry check')) + '</h4>' +
    '<div id="document-expiry-warnings" class="document-expiry-warnings" role="status" aria-live="polite"></div>' +
    '<div id="document-glossary" class="document-glossary"></div>' +
    '<h3>' + DashboardHelpers.escapeHtml(uiText('documents.preparationTitle', 'Preparation steps (before applying)')) + '</h3>' +
    '<ol class="document-preparation-steps">' +
      '<li>' + DashboardHelpers.escapeHtml(uiText('documents.step.rules', 'Read the current eligibility rules and note any conditions the checker does not verify.')) + '</li>' +
      '<li>' + DashboardHelpers.escapeHtml(uiText('documents.step.request', 'Request any required certificates from the competent authority early.')) + '</li>' +
      '<li>' + DashboardHelpers.escapeHtml(uiText('documents.step.verify', 'Check that names, dates, bank details, and admission records are consistent.')) + '</li>' +
      '<li>' + DashboardHelpers.escapeHtml(uiText('documents.step.prepare', 'Keep clear, readable copies in the file format and size required by the portal.')) + '</li>' +
      '<li>' + DashboardHelpers.escapeHtml(uiText('documents.step.apply', 'Submit only during the official application window, then save the acknowledgement.')) + '</li>' +
    '</ol>' +
    '<h3>📝 ' + DashboardHelpers.escapeHtml(uiText('modal.applicationSteps', 'Application guidance')) + '</h3>' +
    applicationStepsHtml +
    '<h3>' + DashboardHelpers.escapeHtml(uiText('modal.faqTitle', 'Frequently asked questions')) + '</h3>' +
    '<div class="scheme-faq">' +
      '<details><summary>' + DashboardHelpers.escapeHtml(uiText('modal.faqPurpose', 'What is this scholarship for?')) + '</summary><p>' +
        DashboardHelpers.escapeHtml(schemeText(scheme, 'description')) + '</p></details>' +
      '<details><summary>' + DashboardHelpers.escapeHtml(uiText('modal.faqApply', 'Where can I apply or find official FAQs?')) + '</summary><p>' +
        faqLinkHtml + ' · <a href="' + DashboardHelpers.escapeHtml(scheme.link) + '" target="_blank" rel="noopener noreferrer">' +
        DashboardHelpers.escapeHtml(uiText('modal.openPortal', 'Open Official Portal / Scheme Details')) + '</a></p></details>' +
      '<details><summary>' + DashboardHelpers.escapeHtml(uiText('modal.faqAuthority', 'Who makes the final eligibility and approval decision?')) + '</summary><p>' +
        DashboardHelpers.escapeHtml(uiText('modal.authorityAnswer', 'The responsible government authority or implementing institution makes the final decision. This checker provides guidance only.')) +
      '</p></details>' +
    '</div>' +
    verificationSourceHtml +
    '<a href="' + DashboardHelpers.escapeHtml(scheme.link) + '" target="_blank" rel="noopener noreferrer" class="apply-btn">' +
      DashboardHelpers.escapeHtml(uiText('modal.openPortal', 'Open Official Portal / Scheme Details')) + ' →</a>' +
    '<p class="official-decision-note">' +
      DashboardHelpers.escapeHtml(uiText('modal.finalAuthority', 'A possible match is not an eligibility guarantee. Final eligibility, selection, and approval are decided only by the official authority.')) +
    '</p>';

  renderModalDocumentChecklist(scheme, documents);
  renderModalDocumentGlossary(documents);
  renderRelatedScholarships(scheme, modalBody);
  if (backToResultsHtml) {
    document.getElementById('modal-back-to-results').addEventListener('click', function() {
      closeModal();
      resultsSection.scrollIntoView({ behavior: 'smooth' });
      resultsSection.focus();
    });
  }
  document.getElementById('print-scheme-details').addEventListener('click', function() {
    requestPrint('modal', document.getElementById('scheme-sharing-status'));
  });
  document.getElementById('download-document-checklist').addEventListener('click', function() {
    downloadTextFile(
      'document-checklist-' + scheme.id + '-' + new Date().toISOString().slice(0, 10) + '.txt',
      formatDocumentChecklist(scheme, documents),
      document.getElementById('scheme-sharing-status')
    );
  });
  document.getElementById('copy-application-link').addEventListener('click', function() {
    copyOfficialApplicationLink(scheme.link, document.getElementById('scheme-sharing-status'));
  });
  var modalMetaActions = document.getElementById('modal-meta-actions');
  var modalDeadlinePill = createDeadlinePill(deadlineInfo);
  if (modalDeadlinePill) modalMetaActions.appendChild(modalDeadlinePill);
  appendCompareButton(modalMetaActions, scheme.id);
  modalMetaActions.appendChild(createBookmarkButton(scheme.id));

  updateBreadcrumbs(scheme);
  modalBg.style.display = 'flex';
  ['page-top', 'main-content', 'site-footer'].forEach(function(elementId) {
    var backgroundElement = document.getElementById(elementId);
    if (backgroundElement) {
      backgroundElement.setAttribute('aria-hidden', 'true');
      backgroundElement.setAttribute('inert', '');
    }
  });
  if (!skipHistory) modalCloseBtn.focus();
}

function formatDocumentChecklist(scheme, documents) {
  var lines = [
    schemeText(scheme, 'name'),
    uiText('sharing.checklistTitle', 'Personalized document checklist'),
    ''
  ];
  var schemeState = documentChecklistState[scheme.id] || {};
  documents.forEach(function(doc, index) {
    var state = schemeState[index];
    if (typeof state === 'boolean') state = { ready: state, expiryDate: '' };
    state = state || {};
    var readiness = state.ready === true
      ? uiText('documents.state.ready', 'Ready')
      : uiText('documents.state.pending', 'Pending');
    lines.push('[' + (state.ready === true ? 'x' : ' ') + '] ' + doc + ' — ' + readiness);
    if (/certificate/i.test(doc) && state.expiryDate) {
      lines.push('    ' + uiText('documents.expiryDate', 'Expiry date (optional):') + ' ' + state.expiryDate);
    }
  });
  lines.push(
    '',
    uiText('sharing.checklistDisclaimer', 'Confirm current document requirements with the official scholarship portal.'),
    scheme.link
  );
  return lines.join('\r\n');
}

function requestPrint(target, status) {
  if (typeof window.print !== 'function' || !document.body) {
    if (status) status.textContent = uiText('sharing.printUnavailable', 'Printing is not supported in this browser.');
    return false;
  }
  if (target !== 'results' && target !== 'modal' && target !== 'comparison') {
    throw new Error('Unsupported print target: ' + target);
  }
  document.body.setAttribute('data-print-target', target);
  if (status) {
    status.textContent = target === 'results' || target === 'comparison'
      ? uiText('sharing.pdfInstructions', 'In the print dialog, choose Save as PDF to download this report.')
      : uiText('sharing.printInstructions', 'Use the print dialog to print or save these details as PDF.');
  }
  try {
    window.print();
  } catch (error) {
    document.body.removeAttribute('data-print-target');
    console.error('Could not open the print dialog:', error);
    if (status) status.textContent = uiText('sharing.printError', 'The print dialog could not be opened.');
    return false;
  }
  return true;
}

function downloadTextFile(filename, text, status) {
  if (typeof Blob === 'undefined' || typeof URL === 'undefined' ||
      typeof URL.createObjectURL !== 'function' || !document.body) {
    if (status) status.textContent = uiText('sharing.downloadUnavailable', 'File download is not supported in this browser.');
    return false;
  }
  var downloadUrl = null;
  var downloadLink = null;
  var appended = false;
  try {
    var blob = new Blob(['\uFEFF', text], { type: 'text/plain;charset=utf-8' });
    downloadUrl = URL.createObjectURL(blob);
    downloadLink = document.createElement('a');
    downloadLink.href = downloadUrl;
    downloadLink.download = filename;
    document.body.appendChild(downloadLink);
    appended = true;
    downloadLink.click();
  } catch (error) {
    console.error('Could not download the document checklist:', error);
    if (status) status.textContent = uiText('sharing.downloadFailed', 'The document checklist could not be downloaded.');
    return false;
  } finally {
    if (appended) document.body.removeChild(downloadLink);
    if (downloadUrl && typeof URL.revokeObjectURL === 'function') URL.revokeObjectURL(downloadUrl);
  }
  if (status) status.textContent = uiText('sharing.checklistDownloaded', 'Document checklist downloaded.');
  return true;
}

function copyOfficialApplicationLink(url, status) {
  var portalUrl = parseApplicationTrackerPortal(String(url || ''));
  if (!portalUrl) {
    if (status) status.textContent = uiText('sharing.invalidApplicationLink', 'This listing does not have a valid HTTPS application link to copy.');
    return Promise.resolve(false);
  }
  if (navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
    var copyPromise;
    try {
      copyPromise = navigator.clipboard.writeText(portalUrl);
    } catch (error) {
      console.error('Could not copy the official application link:', error);
      if (status) status.textContent = uiText('sharing.copyFailed', 'The link could not be copied. Open the official portal link instead.');
      return Promise.resolve(false);
    }
    return Promise.resolve(copyPromise).then(function() {
      if (status) status.textContent = uiText('sharing.linkCopied', 'Official application link copied.');
      return true;
    }).catch(function(error) {
      console.error('Could not copy the official application link:', error);
      if (status) status.textContent = uiText('sharing.copyFailed', 'The link could not be copied. Open the official portal link instead.');
      return false;
    });
  }
  if (document.body && typeof document.execCommand === 'function') {
    var input = document.createElement('textarea');
    input.value = portalUrl;
    input.setAttribute('readonly', 'readonly');
    input.style.position = 'fixed';
    input.style.left = '-9999px';
    var copied = false;
    var appended = false;
    try {
      document.body.appendChild(input);
      appended = true;
      input.select();
      copied = document.execCommand('copy');
    } catch (error) {
      console.error('Could not copy the official application link:', error);
    } finally {
      if (appended) document.body.removeChild(input);
    }
    if (copied) {
      if (status) status.textContent = uiText('sharing.linkCopied', 'Official application link copied.');
      return Promise.resolve(true);
    }
  }
  if (status) status.textContent = uiText('sharing.copyFailed', 'The link could not be copied. Open the official portal link instead.');
  return Promise.resolve(false);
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

document.getElementById('download-matches-pdf').addEventListener('click', function() {
  requestPrint('results', document.getElementById('matches-export-status'));
});

document.getElementById('print-comparison').addEventListener('click', function() {
  requestPrint('comparison', document.getElementById('comparison-export-status'));
});

window.addEventListener('afterprint', function() {
  if (document.body) document.body.removeAttribute('data-print-target');
});

document.getElementById('deadline-month-previous').addEventListener('click', function() {
  deadlineCalendarMonth.setMonth(deadlineCalendarMonth.getMonth() - 1);
  renderDeadlineCalendar(deadlineManagementItems);
});

document.getElementById('deadline-month-next').addEventListener('click', function() {
  deadlineCalendarMonth.setMonth(deadlineCalendarMonth.getMonth() + 1);
  renderDeadlineCalendar(deadlineManagementItems);
});

var deadlineFilterButtons = document.querySelectorAll('.deadline-filter-btn');
for (var deadlineFilterIndex = 0; deadlineFilterIndex < deadlineFilterButtons.length; deadlineFilterIndex++) {
  deadlineFilterButtons[deadlineFilterIndex].addEventListener('click', function() {
    setDeadlineFilter(this.getAttribute('data-deadline-filter'));
  });
}

document.getElementById('download-deadlines').addEventListener('click', function() {
  var status = document.getElementById('deadline-export-status');
  if (typeof Blob === 'undefined' || typeof URL === 'undefined' || typeof URL.createObjectURL !== 'function') {
    status.textContent = uiText('deadlines.downloadUnavailable', 'CSV download is not supported in this browser.');
    return;
  }
  var rows = [[
    'Scholarship or listing',
    'Application status',
    'Opening date',
    'Deadline',
    'Deadline verification',
    'Official portal',
    'Source'
  ]];
  deadlineManagementItems.forEach(function(item) {
    rows.push([
      item.title,
      uiText('deadlines.status.' + item.status, item.status),
      item.applicationStart || '',
      item.applicationEnd || '',
      item.deadlineVerified ? 'Verified in official feed' : 'Not verified',
      item.url || '',
      item.sourceUrl || ''
    ]);
  });
  var csv = '\uFEFF' + rows.map(function(row) {
    return row.map(function(value) {
      var safeValue = String(value == null ? '' : value);
      if (/^[=+\-@]/.test(safeValue)) safeValue = "'" + safeValue;
      return '"' + safeValue.replace(/"/g, '""') + '"';
    }).join(',');
  }).join('\r\n');
  var csvBlob = new Blob([csv], { type: 'text/csv;charset=utf-8' });
  var downloadUrl = URL.createObjectURL(csvBlob);
  var downloadLink = document.createElement('a');
  downloadLink.href = downloadUrl;
  downloadLink.download = 'scholarship-deadlines-' + new Date().toISOString().slice(0, 10) + '.csv';
  document.body.appendChild(downloadLink);
  downloadLink.click();
  document.body.removeChild(downloadLink);
  if (typeof URL.revokeObjectURL === 'function') URL.revokeObjectURL(downloadUrl);
  status.textContent = uiText('deadlines.downloadComplete', 'Deadline list downloaded.');
});

document.getElementById('print-deadlines').addEventListener('click', function() {
  if (typeof window.print === 'function') window.print();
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

document.getElementById('application-tracker-form').addEventListener('submit', function(e) {
  e.preventDefault();
  var nameInput = document.getElementById('tracker-scholarship-name');
  var portalInput = document.getElementById('tracker-portal-url');
  var dateInput = document.getElementById('tracker-application-date');
  var stageInput = document.getElementById('tracker-application-stage');
  var notesInput = document.getElementById('tracker-application-notes');
  var status = document.getElementById('application-tracker-status');
  var name = nameInput.value.trim();
  var portalUrl = parseApplicationTrackerPortal(portalInput.value);
  if (!name) {
    status.className = 'application-tracker-status is-error';
    status.textContent = uiText('applicationTracker.nameRequired', 'Enter a scholarship name to add it.');
    nameInput.focus();
    return;
  }
  if (portalUrl === null) {
    status.className = 'application-tracker-status is-error';
    status.textContent = uiText('applicationTracker.invalidPortal', 'The official portal link must be an HTTPS URL.');
    portalInput.focus();
    return;
  }

  var stages = getApplicationTrackerStages();
  var stageIsValid = stages.some(function(stage) {
    return stage.value === stageInput.value;
  });
  applicationTrackerEntries.push({
    id: nextApplicationTrackerId++,
    name: name,
    portalUrl: portalUrl || findApplicationTrackerPortal(name),
    applicationDate: dateInput.value,
    stage: stageIsValid ? stageInput.value : 'not-started',
    notes: notesInput.value.trim()
  });
  renderApplicationTracker();
  status.className = 'application-tracker-status';
  status.textContent = uiText('applicationTracker.added', 'Application added to tracker.');
  nameInput.value = '';
  portalInput.value = '';
  dateInput.value = '';
  stageInput.value = 'submitted';
  notesInput.value = '';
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
  ['page-top', 'main-content', 'site-footer'].forEach(function(elementId) {
    var backgroundElement = document.getElementById(elementId);
    if (backgroundElement) {
      backgroundElement.removeAttribute('aria-hidden');
      backgroundElement.removeAttribute('inert');
    }
  });
  openSchemeId = null;
  updateBreadcrumbs(null);
  if (lastFocusedElement && typeof lastFocusedElement.focus === 'function') {
    lastFocusedElement.focus();
  }
}

modalCloseBtn.addEventListener('click', closeModal);

var backToTopButton = document.getElementById('back-to-top');

function updateBackToTopVisibility() {
  var scrollPosition = window.pageYOffset || document.documentElement.scrollTop ||
    (document.body && document.body.scrollTop) || 0;
  if (backToTopButton) backToTopButton.hidden = scrollPosition < 450;
}

if (backToTopButton) {
  backToTopButton.addEventListener('click', function() {
    var pageTop = document.getElementById('page-top');
  if (pageTop) pageTop.scrollIntoView({ behavior: prefersReducedMotion() ? 'auto' : 'smooth' });
  });
  window.addEventListener('scroll', updateBackToTopVisibility);
  updateBackToTopVisibility();
}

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

  var focusable = modalBg.querySelectorAll(
    'a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), summary, [tabindex]:not([tabindex="-1"])'
  );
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
