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

function uiText(key, fallback) {
  if (currentLanguage === 'kn' && kannadaTranslations && kannadaTranslations.ui[key]) {
    return kannadaTranslations.ui[key];
  }
  return fallback;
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
  container.textContent = uiText('listings.loading', 'Loading current official listings...');
  officialListingsLoading = true;
  officialListingsError = false;
  officialListingsPromise = fetch('data/official-listings.json')
    .then(function(response) {
      if (!response.ok) throw new Error('HTTP ' + response.status);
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
      renderOfficialListings();
      return data;
    })
    .catch(function(error) {
      officialListingsLoading = false;
      officialListingsError = true;
      officialListingsPromise = null;
      console.error('Could not load official scholarship listings:', error);
      container.textContent = uiText(
        'listings.loadError',
        'The latest official listings could not be loaded. Your profile matches above are still available.'
      );
      container.className = 'official-listings-error';
      return null;
    });
  return officialListingsPromise;
}

function setDataStatus(key) {
  currentDataStatus = key;
  var messages = {
    loading: ['data.loading', 'Loading scholarship information...'],
    loadError: ['data.loadError', 'Could not load scholarship information. Please refresh and try again.'],
    wait: ['data.wait', 'Scholarship information is still loading. Please wait.']
  };
  dataStatus.textContent = key ? uiText(messages[key][0], messages[key][1]) : '';
}

function displayLabel(group, value) {
  if (currentLanguage !== 'kn' || !kannadaTranslations || !kannadaTranslations[group]) return value;
  return kannadaTranslations[group][value] || value;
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

  for (var buttonIndex = 0; buttonIndex < languageButtons.length; buttonIndex++) {
    var active = languageButtons[buttonIndex].getAttribute('data-language') === language;
    languageButtons[buttonIndex].classList.toggle('active', active);
    languageButtons[buttonIndex].setAttribute('aria-pressed', active ? 'true' : 'false');
  }

  languageStatus.textContent = '';
  setDataStatus(currentDataStatus);
  renderOfficialListings();

  if (resultsSection.style.display !== 'none') {
    var activeFilter = document.querySelector('.filter-btn.active');
    var filter = activeFilter ? activeFilter.getAttribute('data-filter') : 'All';
    var visibleSchemes = matchedSchemes;
    if (filter !== 'All') {
      visibleSchemes = [];
      for (var resultIndex = 0; resultIndex < matchedSchemes.length; resultIndex++) {
        if (matchedSchemes[resultIndex].category === filter) visibleSchemes.push(matchedSchemes[resultIndex]);
      }
    }
    showResults(visibleSchemes);
  }

  if (openSchemeId !== null) openModal(openSchemeId);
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
    return response.json();
  })
  .then(function(data) {
    if (!Array.isArray(data)) throw new Error('Scheme data must be an array');
    schemes = data;
    schemesLoaded = true;
    submitButton.disabled = false;
    setDataStatus('');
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
    name: document.getElementById('name').value,
    age: parseInt(document.getElementById('age').value),
    gender: document.getElementById('gender').value,
    category: document.getElementById('category').value,
    education: document.getElementById('education').value,
    income: parseInt(document.getElementById('income').value),
    state: document.getElementById('state').value,
    disability: document.getElementById('disability').value === 'Yes'
  };

  selectedState = profile.state;
  matchedSchemes = checkEligibility(profile);
  showResults(matchedSchemes);

  resultsSection.style.display = 'block';
  loadOfficialListings().then(function() {
    renderOfficialListings();
  });
  resultsSection.scrollIntoView({ behavior: 'smooth' });

  // reset filter
  var pills = document.querySelectorAll('.filter-btn');
  for (var i = 0; i < pills.length; i++) {
    pills[i].classList.remove('active');
  }
  document.querySelector('[data-filter="All"]').classList.add('active');
});

// Check eligibility
function checkEligibility(profile) {
  var results = [];
  for (var i = 0; i < schemes.length; i++) {
    var s = schemes[i];
    var e = s.eligibility;

    if (typeof e.minAge === 'number' && profile.age < e.minAge) continue;
    if (typeof e.maxAge === 'number' && profile.age > e.maxAge) continue;
    if (typeof e.maxIncome === 'number' && profile.income > e.maxIncome) continue;
    if (e.gender !== 'All' && profile.gender !== e.gender) continue;
    if (e.categories.indexOf(profile.category) === -1) continue;
    if (e.education.indexOf(profile.education) === -1) continue;
    if (e.disabilityOnly && !profile.disability) continue;

    results.push(s);
  }
  return results;
}

// Show results
function showResults(list) {
  resultsSummary.innerHTML = uiText(
    'results.found',
    'Found <span>{count}</span> schemes matching your profile'
  ).replace('{count}', list.length);

  resultsList.innerHTML = '';
  noResults.style.display = list.length === 0 ? 'block' : 'none';

  for (var i = 0; i < list.length; i++) {
    var s = list[i];
    var card = document.createElement('div');
    card.className = 'scheme-card';
    card.innerHTML =
      '<div class="card-top">' +
        '<h3>' + schemeText(s, 'name') + '</h3>' +
        '<span class="badge">' + displayLabel('categories', s.category) + '</span>' +
      '</div>' +
      '<p class="card-ministry">' + schemeText(s, 'ministry') + '</p>' +
      '<p class="card-desc">' + schemeText(s, 'description') + '</p>' +
      '<div class="card-benefit">💰 ' + schemeText(s, 'benefit') + '</div><br>' +
      '<button class="details-btn" onclick="openModal(' + s.id + ')">' +
        uiText('card.details', 'View Details') +
      '</button>';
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
    }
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
        if (matchedSchemes[k].category === f) filtered.push(matchedSchemes[k]);
      }
      showResults(filtered);
    }
  });
}

// Modal
var modalBg = document.getElementById('modal-bg');
var modalBody = document.getElementById('modal-body');
var modalCloseBtn = document.getElementById('modal-close');

function openModal(id) {
  var scheme = null;
  for (var i = 0; i < schemes.length; i++) {
    if (schemes[i].id === id) { scheme = schemes[i]; break; }
  }
  if (!scheme) return;

  openSchemeId = id;
  var documents = schemeDocuments(scheme);
  var docsHtml = '';
  for (var i = 0; i < documents.length; i++) {
    docsHtml += '<li>• ' + documents[i] + '</li>';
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
    ? '<li>' + uiText('modal.important', 'Important') + ': ' + eligibilityNote + '</li>'
    : '';
  var availability = schemeText(scheme, 'availability');
  var availabilityHtml = availability
    ? '<p class="card-ministry"><strong>' + uiText('modal.availability', 'Availability') + ':</strong> ' + availability +
      (scheme.verifiedOn ? ' ' + uiText('modal.checkedOn', 'Checked on') + ' ' + scheme.verifiedOn + '.' : '') + '</p>'
    : '';
  var verificationSourceHtml = scheme.verificationSource
    ? '<p><a href="' + scheme.verificationSource + '" target="_blank" rel="noopener noreferrer">' +
      uiText('modal.source', 'View checked official source') + '</a></p>'
    : '';

  modalBody.innerHTML =
    '<h2>' + schemeText(scheme, 'name') + '</h2>' +
    '<p class="card-ministry">' + schemeText(scheme, 'ministry') + '</p>' +
    '<span class="badge">' + displayLabel('categories', scheme.category) + '</span>' +
    '<p class="desc" style="margin-top:12px">' + schemeText(scheme, 'description') + '</p>' +
    availabilityHtml +
    '<div class="card-benefit">💰 ' + schemeText(scheme, 'benefit') + '</div>' +
    '<h3>📋 ' + uiText('modal.eligibility', 'Eligibility') + '</h3>' +
    '<ul>' +
      '<li>' + uiText('modal.age', 'Age') + ': ' + ageEligibility + '</li>' +
      '<li>' + uiText('modal.income', 'Max Income') + ': ' + incomeEligibility + '</li>' +
      eligibilityNoteHtml +
      '<li>' + uiText('modal.gender', 'Gender') + ': ' + displayLabel('genders', scheme.eligibility.gender) + '</li>' +
      '<li>' + uiText('modal.categories', 'Categories') + ': ' +
        scheme.eligibility.categories.map(function(category) {
          return uiText('category.' + category, category);
        }).join(', ') + '</li>' +
      '<li>' + uiText('modal.education', 'Education') + ': ' +
        scheme.eligibility.education.map(function(level) {
          return displayLabel('educationLevels', level);
        }).join(', ') + '</li>' +
    '</ul>' +
    '<h3>📄 ' + uiText('modal.documents', 'Documents Required') + '</h3>' +
    '<ul>' + docsHtml + '</ul>' +
    verificationSourceHtml +
    '<a href="' + scheme.link + '" target="_blank" rel="noopener noreferrer" class="apply-btn">' +
      uiText('modal.openPortal', 'Open Official Portal / Scheme Details') + ' →</a>';

  modalBg.style.display = 'flex';
}

modalCloseBtn.addEventListener('click', function() {
  modalBg.style.display = 'none';
  openSchemeId = null;
});

modalBg.addEventListener('click', function(e) {
  if (e.target === modalBg) {
    modalBg.style.display = 'none';
    openSchemeId = null;
  }
});

if ('serviceWorker' in navigator) {
  window.addEventListener('load', function() {
    navigator.serviceWorker.register('./sw.js').catch(function(error) {
      console.error('Could not register the offline cache:', error);
    });
  });
}