// Mapper: turns the form's own fields into paths on the fixed internal schema.
// Rules are ordered; the first match wins. Consent and attestation questions
// deliberately map to nothing the adapter may answer.
const RULES = [
  { match: /gender|hispanic|veteran|disability|race|ethnicity/i,
    target: 'demographics', policy: 'human_only' },
  { match: /arbitration|agreement to arbitrate|ai policy for application/i,
    target: 'consent.agreement', policy: 'human_only' },
  { match: /privacy notice|i have read and understand|acknowledge that i have read/i,
    target: 'consent.privacy_notice', policy: 'human_only' },
  { match: /consent to receive|recruiting sms|text messages from/i,
    target: 'consent.recruiting_sms', policy: 'human_only' },
  { match: /double-check|reviewed and confirmed that all the information/i,
    target: 'consent.accuracy_attestation', policy: 'human_only' },
  { match: /timeline constraints|deadlines or timeline/i, target: 'answers.timeline_constraints' },

  { match: /^first name/i,            target: 'candidate.first_name' },
  { match: /^last name|^surname|^family name/i, target: 'candidate.last_name' },
  { match: /^e-?mail/i,               target: 'candidate.email' },
  { match: /^phone$|^phone number$|^mobile/i, target: 'candidate.phone.national' },
  { match: /^country\s*\*?$/i,        target: 'candidate.phone.dial_country', when: (f) => f.kind === 'select' },
  { match: /^country$|country of residence/i, target: 'candidate.location.country' },
  { match: /location \(city\)|^city$|^location$/i, target: 'candidate.location.city' },

  { match: /linkedin/i,               target: 'candidate.links.linkedin' },
  { match: /github/i,                 target: 'candidate.links.github' },
  { match: /twitter|\bx \(twitter\)/i, target: 'candidate.links.twitter' },
  { match: /website|portfolio|personal site/i, target: 'candidate.links.website' },

  { match: /visa sponsorship/i,       target: 'answers.requires_visa_sponsorship' },
  { match: /authorization to work|work authorization|right to work/i, target: 'answers.work_authorization' },
  { match: /currently based in any of these countries/i, target: 'answers.based_in_listed_countries' },
  { match: /live in one of the following states/i, target: 'answers.lives_in_listed_us_states' },
  { match: /hear about this role|hear about us|how did you find/i, target: 'answers.heard_about_role' },
  { match: /salary|compensation expectation|expected pay/i, target: 'answers.salary_expectation' },
  { match: /why .*(role|anthropic|company|us)\?|why do you want|what draws you/i, target: 'answers.why_this_role' },
  { match: /earliest .*(start|join)|when .*(start|available)/i, target: 'answers.earliest_start' },
  { match: /open to relocation|willing to relocate/i, target: 'answers.open_to_relocation' },
  { match: /interviewed .*before|applied .*before/i, target: 'answers.interviewed_before' },
  { match: /personal preferences/i, target: 'answers.personal_preferences' },

  { match: /resume|\bcv\b/i,          target: 'candidate.files.resume', when: (f) => f.kind === 'file' },
  { match: /cover/i,                  target: 'candidate.files.cover_letter', when: (f) => f.kind === 'file' }
];

function getPath(obj, path) {
  return path.split('.').reduce((o, k) => (o == null ? undefined : o[k]), obj);
}

function mapFields(fields, profile, schema) {
  const mapped = [];
  for (const f of fields) {
    const label = String(f.label || '').replace(/\*\s*$/, '').trim();
    const hay = `${label} ${f.field_id}`.trim();
    let rule = null;
    for (const r of RULES) {
      if (r.when && !r.when(f)) continue;
      if (r.match.test(hay) || r.match.test(label)) { rule = r; break; }
    }
    if (!rule) {
      mapped.push({ ...f, label, schema_path: null, status: 'unmapped', note: 'No rule matches this question; left for a human.' });
      continue;
    }
    if (rule.policy === 'human_only') {
      mapped.push({ ...f, label, schema_path: rule.target, status: 'human_only', note: 'Consent or attestation. The adapter never answers these.' });
      continue;
    }
    const value = getPath(profile, rule.target);
    const known = value !== undefined && value !== null && String(value).trim() !== '';
    mapped.push({
      ...f,
      label,
      schema_path: rule.target,
      value: known ? value : '',
      status: known ? 'mapped' : 'empty_in_profile',
      note: known ? '' : 'Profile has no value for this path.'
    });
  }
  return mapped;
}

module.exports = { mapFields, getPath };
