// Form submission
var form = document.getElementById('eligibility-form');
var resultsSection = document.getElementById('results-section');
var resultsList = document.getElementById('results-list');
var resultsSummary = document.getElementById('results-summary');
var noResults = document.getElementById('no-results');
var matchedSchemes = [];

form.addEventListener('submit', function(e) {
  e.preventDefault();

  var profile = {
    name: document.getElementById('name').value,
    age: parseInt(document.getElementById('age').value),
    gender: document.getElementById('gender').value,
    category: document.getElementById('category').value,
    education: document.getElementById('education').value,
    income: parseInt(document.getElementById('income').value),
    disability: document.getElementById('disability').value === 'Yes'
  };

  matchedSchemes = checkEligibility(profile);
  showResults(matchedSchemes);

  resultsSection.style.display = 'block';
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

    if (profile.age < e.minAge || profile.age > e.maxAge) continue;
    if (profile.income > e.maxIncome) continue;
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
  resultsSummary.innerHTML = 'Found <span>' + list.length + '</span> schemes matching your profile';

  resultsList.innerHTML = '';
  noResults.style.display = list.length === 0 ? 'block' : 'none';

  for (var i = 0; i < list.length; i++) {
    var s = list[i];
    var card = document.createElement('div');
    card.className = 'scheme-card';
    card.innerHTML =
      '<div class="card-top">' +
        '<h3>' + s.name + '</h3>' +
        '<span class="badge">' + s.category + '</span>' +
      '</div>' +
      '<p class="card-ministry">' + s.ministry + '</p>' +
      '<p class="card-desc">' + s.description + '</p>' +
      '<div class="card-benefit">💰 ' + s.benefit + '</div><br>' +
      '<button class="details-btn" onclick="openModal(' + s.id + ')">View Details</button>';
    resultsList.appendChild(card);
  }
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

  var docsHtml = '';
  for (var i = 0; i < scheme.documents.length; i++) {
    docsHtml += '<li>• ' + scheme.documents[i] + '</li>';
  }

  modalBody.innerHTML =
    '<h2>' + scheme.name + '</h2>' +
    '<p class="card-ministry">' + scheme.ministry + '</p>' +
    '<span class="badge">' + scheme.category + '</span>' +
    '<p class="desc" style="margin-top:12px">' + scheme.description + '</p>' +
    '<div class="card-benefit">💰 ' + scheme.benefit + '</div>' +
    '<h3>📋 Eligibility</h3>' +
    '<ul>' +
      '<li>Age: ' + scheme.eligibility.minAge + ' – ' + scheme.eligibility.maxAge + ' years</li>' +
      '<li>Max Income: ₹' + scheme.eligibility.maxIncome.toLocaleString('en-IN') + '/year</li>' +
      '<li>Gender: ' + scheme.eligibility.gender + '</li>' +
      '<li>Categories: ' + scheme.eligibility.categories.join(', ') + '</li>' +
      '<li>Education: ' + scheme.eligibility.education.join(', ') + '</li>' +
    '</ul>' +
    '<h3>📄 Documents Required</h3>' +
    '<ul>' + docsHtml + '</ul>' +
    '<a href="' + scheme.link + '" target="_blank" class="apply-btn">Apply on Official Portal →</a>';

  modalBg.style.display = 'flex';
}

modalCloseBtn.addEventListener('click', function() {
  modalBg.style.display = 'none';
});

modalBg.addEventListener('click', function(e) {
  if (e.target === modalBg) modalBg.style.display = 'none';
});