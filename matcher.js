(function(root) {
  function checkEligibility(profile, schemes) {
    var results = [];
    for (var i = 0; i < schemes.length; i++) {
      var scheme = schemes[i];
      var eligibility = scheme.eligibility;

      if (scheme.audience.indexOf('students') === -1) continue;
      if (scheme.coverage.type === 'state' && scheme.coverage.states.indexOf(profile.state) === -1) continue;
      if (typeof eligibility.minAge === 'number' && profile.age < eligibility.minAge) continue;
      if (typeof eligibility.maxAge === 'number' && profile.age > eligibility.maxAge) continue;
      if (typeof eligibility.maxIncome === 'number' && profile.income > eligibility.maxIncome) continue;
      if (eligibility.gender !== 'All' && profile.gender !== eligibility.gender) continue;
      if (eligibility.categories.indexOf(profile.category) === -1) continue;
      if (eligibility.education.indexOf(profile.education) === -1) continue;
      if (eligibility.disabilityOnly && !profile.disability) continue;

      var matchedCriteria = ['education', 'category'];
      if (eligibility.gender !== 'All') matchedCriteria.push('gender');
      if (typeof eligibility.maxIncome === 'number') matchedCriteria.push('income');
      if (typeof eligibility.minAge === 'number' || typeof eligibility.maxAge === 'number') matchedCriteria.push('age');
      if (eligibility.disabilityOnly) matchedCriteria.push('disability');
      if (scheme.coverage.type === 'state') matchedCriteria.push('state');
      results.push({
        scheme: scheme,
        matchedCriteria: matchedCriteria
      });
    }
    return results;
  }

  root.checkEligibility = checkEligibility;
  if (typeof module !== 'undefined' && module.exports) module.exports = checkEligibility;
}(typeof window !== 'undefined' ? window : globalThis));
