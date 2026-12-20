/*
 * LIFELINE — scripted fallback feed.
 * Used whenever GET /api/health fails, so the stage demo never dies.
 * Every event mirrors the backend contract in lifeline/docs/CONTRACT.md.
 * `delay` = milliseconds after the previous event.
 */

export const WEIGHTS = {
  stockFit: 0.22,
  proximity: 0.18,
  compatibility: 0.16,
  freshness: 0.12,
  trust: 0.12,
  responseHistory: 0.1,
  capacityFit: 0.1,
}

const round1 = (n) => Math.round(n * 10) / 10

function cand(o) {
  const b = o.breakdown
  const score =
    round1(
      Object.keys(WEIGHTS).reduce((sum, k) => sum + (b[k] ?? 0) * WEIGHTS[k], 0) * 100
    )
  return {
    rank: o.rank,
    id: o.id,
    name: o.name,
    kind: o.kind,
    score,
    distance_km: o.distance_km,
    stock: o.stock,
    freshness_min: o.freshness_min,
    tier: o.tier ?? 1,
    breakdown: b,
    weights: WEIGHTS,
    why: o.why,
  }
}

const ev = (type, agent, title, payload, delay = 650) => ({
  type,
  agent,
  title,
  payload,
  delay,
})

/* ------------------------------------------------------------------ candidates */

function bloodCandidates(tier = 1) {
  return [
    cand({
      rank: 1,
      id: 'bb-01',
      name: 'Rotaract Blood Bank',
      kind: 'blood_bank',
      distance_km: 3.2,
      stock: '6 units',
      freshness_min: 4,
      tier,
      breakdown: {
        stockFit: 0.98,
        proximity: 0.94,
        freshness: 0.97,
        compatibility: 1.0,
        trust: 0.9,
        responseHistory: 0.88,
        capacityFit: 1.0,
      },
      why: ['6 units on shelf (need 2)', '3.2 km — 9 min away', 'stock synced 4 min ago', 'exact O+ match', 'licensed · 4.6★ response rate'],
    }),
    cand({
      rank: 2,
      id: 'bb-04',
      name: 'Kidwai Memorial Blood Centre',
      kind: 'hospital',
      distance_km: 5.8,
      stock: '11 units',
      freshness_min: 22,
      tier,
      breakdown: {
        stockFit: 1.0,
        proximity: 0.81,
        freshness: 0.74,
        compatibility: 1.0,
        trust: 0.97,
        responseHistory: 0.93,
        capacityFit: 0.86,
      },
      why: ['11 units — deepest stock in radius', '5.8 km via Hosur Road', 'stock synced 22 min ago', 'exact O+ match', 'government hospital · verified'],
    }),
    cand({
      rank: 3,
      id: 'bb-07',
      name: 'Seshadripuram Voluntary Centre',
      kind: 'ngo',
      distance_km: 7.4,
      stock: '3 units',
      freshness_min: 9,
      tier,
      breakdown: {
        stockFit: 0.72,
        proximity: 0.68,
        freshness: 0.9,
        compatibility: 1.0,
        trust: 0.82,
        responseHistory: 0.79,
        capacityFit: 0.7,
      },
      why: ['3 units — covers the order', '7.4 km', 'synced 9 min ago', 'exact O+ match', 'registered NGO · 87% pickup rate'],
    }),
    cand({
      rank: 4,
      id: 'bb-11',
      name: 'Apollo Jayanagar',
      kind: 'hospital',
      distance_km: 2.1,
      stock: '2 units',
      freshness_min: 64,
      tier,
      breakdown: {
        stockFit: 0.55,
        proximity: 1.0,
        freshness: 0.31,
        compatibility: 1.0,
        trust: 0.95,
        responseHistory: 0.9,
        capacityFit: 0.62,
      },
      why: ['only 2 units — zero slack', 'closest at 2.1 km', 'stock synced 64 min ago — stale', 'exact O+ match', 'private · high response history'],
    }),
    cand({
      rank: 5,
      id: 'bb-19',
      name: 'Bannerghatta Donor Hub',
      kind: 'blood_bank',
      distance_km: 12.6,
      stock: '8 units',
      freshness_min: 31,
      tier,
      breakdown: {
        stockFit: 0.94,
        proximity: 0.42,
        freshness: 0.66,
        compatibility: 0.88,
        trust: 0.78,
        responseHistory: 0.71,
        capacityFit: 0.8,
      },
      why: ['8 units', '12.6 km — outer ring', 'synced 31 min ago', 'O+ with 12% titer caveat', 'licensed · moderate trust'],
    }),
  ]
}

function donorCandidates() {
  return [
    cand({
      rank: 1,
      id: 'dn-02',
      name: 'Registered Donor — A. Prakash',
      kind: 'donor',
      distance_km: 6.9,
      stock: '1 unit',
      freshness_min: 12,
      tier: 2,
      breakdown: {
        stockFit: 0.9,
        proximity: 0.77,
        freshness: 0.86,
        compatibility: 1.0,
        trust: 0.94,
        responseHistory: 0.96,
        capacityFit: 0.92,
      },
      why: ['donated 11 times, all successful', '6.9 km · can reach bank in 14 min', 'availablity confirmed 12 min ago', 'exact AB- phenotype match', 'verified by NAC-DB'],
    }),
    cand({
      rank: 2,
      id: 'dn-08',
      name: 'Registered Donor — S. Fernandes',
      kind: 'donor',
      distance_km: 14.2,
      stock: '1 unit',
      freshness_min: 26,
      tier: 2,
      breakdown: {
        stockFit: 0.88,
        proximity: 0.51,
        freshness: 0.7,
        compatibility: 1.0,
        trust: 0.9,
        responseHistory: 0.84,
        capacityFit: 0.88,
      },
      why: ['7 prior donations', '14.2 km — two-wheeler ETA 31 min', 'confirmed 26 min ago', 'exact match', 'verified donor'],
    }),
    cand({
      rank: 3,
      id: 'ng-01',
      name: 'Karnataka Rare Blood Collective',
      kind: 'ngo',
      distance_km: 21.5,
      stock: '4 units',
      freshness_min: 48,
      tier: 2,
      breakdown: {
        stockFit: 0.96,
        proximity: 0.28,
        freshness: 0.44,
        compatibility: 1.0,
        trust: 0.86,
        responseHistory: 0.8,
        capacityFit: 0.74,
      },
      why: ['4 units in rare-phenotype bank', '21.5 km — courier 55 min', 'synced 48 min ago', 'exact match', 'national registry partner'],
    }),
  ]
}

function oxygenCandidates() {
  return [
    cand({
      rank: 1,
      id: 'ox-03',
      name: 'MedGas Supplies — Hebbal',
      kind: 'supplier',
      distance_km: 2.7,
      stock: '14 cylinders',
      freshness_min: 6,
      breakdown: {
        stockFit: 0.99,
        proximity: 0.96,
        freshness: 0.94,
        compatibility: 1.0,
        trust: 0.88,
        responseHistory: 0.9,
        capacityFit: 0.95,
      },
      why: ['14 cylinders in yard', '2.7 km', 'inventory 6 min old', 'B-type regulator matches', 'licensed medical gas dealer'],
    }),
    cand({
      rank: 2,
      id: 'ox-06',
      name: 'Lifeline Oxygen Point',
      kind: 'supplier',
      distance_km: 6.1,
      stock: '5 cylinders',
      freshness_min: 18,
      breakdown: {
        stockFit: 0.78,
        proximity: 0.8,
        freshness: 0.76,
        compatibility: 1.0,
        trust: 0.92,
        responseHistory: 0.87,
        capacityFit: 0.82,
      },
      why: ['5 full cylinders', '6.1 km', '18 min old', 'medical grade 99.5%', 'verified supplier'],
    }),
    cand({
      rank: 3,
      id: 'hs-02',
      name: 'Aster RV Hospital Pharmacy',
      kind: 'hospital',
      distance_km: 8.9,
      stock: '2 cylinders',
      freshness_min: 41,
      breakdown: {
        stockFit: 0.5,
        proximity: 0.64,
        freshness: 0.48,
        compatibility: 1.0,
        trust: 0.96,
        responseHistory: 0.92,
        capacityFit: 0.6,
      },
      why: ['2 cylinders — reserve only', '8.9 km', '41 min old', 'medical grade', 'hospital-grade trust'],
    }),
  ]
}

function icuCandidates() {
  return [
    cand({
      rank: 1,
      id: 'ic-01',
      name: 'Manipal Hospital — Old Airport Rd',
      kind: 'hospital',
      distance_km: 4.4,
      stock: '2 vent beds',
      freshness_min: 3,
      breakdown: {
        stockFit: 0.95,
        proximity: 0.88,
        freshness: 0.98,
        compatibility: 0.94,
        trust: 0.97,
        responseHistory: 0.95,
        capacityFit: 0.9,
      },
      why: ['2 ventilator beds free', '4.4 km · ambulance 11 min', 'bed board 3 min old', 'cardiac-surgery capable', '97% acceptance history'],
    }),
    cand({
      rank: 2,
      id: 'ic-05',
      name: 'Fortis — Bannerghatta Road',
      kind: 'hospital',
      distance_km: 9.8,
      stock: '1 vent bed',
      freshness_min: 11,
      breakdown: {
        stockFit: 0.7,
        proximity: 0.6,
        freshness: 0.85,
        compatibility: 0.98,
        trust: 0.94,
        responseHistory: 0.89,
        capacityFit: 0.72,
      },
      why: ['1 ventilator bed', '9.8 km', '11 min old', 'cardiac ICU — best clinical fit', 'high response history'],
    }),
    cand({
      rank: 3,
      id: 'ic-09',
      name: 'Jayadeva Institute',
      kind: 'hospital',
      distance_km: 3.1,
      stock: '0 vent · 3 beds',
      freshness_min: 7,
      breakdown: {
        stockFit: 0.4,
        proximity: 0.95,
        freshness: 0.92,
        compatibility: 0.86,
        trust: 0.99,
        responseHistory: 0.97,
        capacityFit: 0.5,
      },
      why: ['no ventilator free — beds only', 'closest at 3.1 km', '7 min old', 'cardiology, no CTICU slot', 'highest-trust public institute'],
    }),
  ]
}

/* ------------------------------------------------------------------ scenarios */

const accident = () => ({
  key: 'accident',
  input: 'Need 2 units O+ blood fast — accident victim, Jayanagar, Bengaluru',
  channel: 'web',
  caseId: 'CASE-2471',
  events: [
    ev('intake', 'INTAKE', 'Parsing request', {
      case: {
        resource: 'blood',
        blood_group: 'O+',
        units: 2,
        locality: 'Jayanagar',
        city: 'Bengaluru',
        urgency_raw: 'accident',
        language: 'en',
        patient_age: 34,
      },
    }, 600),
    ev('triage', 'TRIAGE', 'Grade RED — SLA 15 min', {
      grade: 'RED',
      sla_minutes: 15,
      reasons: ['word: accident', 'units: 2', 'trauma protocol', 'no prior case open'],
    }, 700),
    ev('geo', 'GEO', 'Geofence 25 km · step 1', { lat: 12.925, lng: 77.5938, radius_km: 25, step: 1 }, 620),
    ev('match', 'MATCH', 'Pool of 14 found · tier 1', { pool_size: 14, tier: 1, exact: 6, compatible: 5, deferred: 3 }, 780),
    ev('rank', 'RANKER', 'Ranking 14 candidates', { candidates: bloodCandidates(1) }, 1000),
    ev('outreach', 'OUTREACH', 'Dialing Rotaract Blood Bank', {
      channel: 'call', candidate_id: 'bb-01', candidate_name: 'Rotaract Blood Bank',
      phone: '+91 80 2664 1120', status: 'dialing', sequence: 1, tier: 1,
      transcript: [], tel_link: 'tel:+918026641120',
    }, 700),
    ev('outreach', 'OUTREACH', 'Ringing…', {
      channel: 'call', candidate_id: 'bb-01', candidate_name: 'Rotaract Blood Bank',
      phone: '+91 80 2664 1120', status: 'ringing', sequence: 1, tier: 1,
      transcript: [], tel_link: 'tel:+918026641120',
    }, 1100),
    ev('outreach', 'OUTREACH', 'Answered — agent speaking', {
      channel: 'call', candidate_id: 'bb-01', candidate_name: 'Rotaract Blood Bank',
      phone: '+91 80 2664 1120', status: 'answered', sequence: 1, tier: 1,
      transcript: ['agent: LIFELINE here — emergency requirement, 2 units O+, trauma case at Jayanagar.'],
      tel_link: 'tel:+918026641120',
    }, 1300),
    ev('outreach', 'OUTREACH', 'Confirming stock on call', {
      channel: 'call', candidate_id: 'bb-01', candidate_name: 'Rotaract Blood Bank',
      phone: '+91 80 2664 1120', status: 'answered', sequence: 1, tier: 1,
      transcript: [
        'agent: LIFELINE here — emergency requirement, 2 units O+, trauma case at Jayanagar.',
        'them: We have O+ on the shelf, checking now.',
      ],
      tel_link: 'tel:+918026641120',
    }, 1400),
    ev('outreach', 'OUTREACH', 'Quote received', {
      channel: 'call', candidate_id: 'bb-01', candidate_name: 'Rotaract Blood Bank',
      phone: '+91 80 2664 1120', status: 'confirmed', sequence: 1, tier: 1,
      transcript: [
        'agent: LIFELINE here — emergency requirement, 2 units O+, trauma case at Jayanagar.',
        'them: We have O+ on the shelf, checking now.',
        'them: 3 units available — send the courier, come in 10 minutes.',
      ],
      tel_link: 'tel:+918026641120',
    }, 1200),
    ev('verify', 'VERIFIER', 'Stock verified · ETA 10 min', {
      candidate_id: 'bb-01', confirmed: true, units_available: 3, eta_minutes: 10,
      quote: '3 units available, come in 10 min',
    }, 900),
    ev('notify', 'NOTIFIER', 'Dispatch card sent to web', {
      channel: 'web',
      message: '✅ Rotaract Blood Bank confirmed — 3 units O+ reserved, reach in 10 min',
    }, 700),
    ev('done', 'ORCHESTRATOR', 'Case closed in 42s', {
      case_id: 'CASE-2471', resolution: 'confirmed', winner: 'bb-01', elapsed_seconds: 42,
    }, 800),
  ],
})

const neonatal = () => ({
  key: 'neonatal',
  input: '1 unit O- needed for neonatal ICU — NIMHANS, Bengaluru. Baby, 2 days old.',
  channel: 'voice',
  caseId: 'CASE-3308',
  events: [
    ev('intake', 'INTAKE', 'Parsing request', {
      case: {
        resource: 'blood', blood_group: 'O-', units: 1, locality: 'South Bengaluru',
        city: 'Bengaluru', urgency_raw: 'neonatal', language: 'en', patient_age: 2,
      },
    }, 650),
    ev('triage', 'TRIAGE', 'Grade RED — neonatal protocol', {
      grade: 'RED', sla_minutes: 10,
      reasons: ['neonatal', 'word: ICU', 'O- universal donor scarcity', 'patient age: 2 days'],
    }, 750),
    ev('geo', 'GEO', 'Geofence 18 km · step 1', { lat: 12.943, lng: 77.595, radius_km: 18, step: 1 }, 600),
    ev('match', 'MATCH', 'Pool of 7 found · tier 1', { pool_size: 7, tier: 1, exact: 2, compatible: 3, deferred: 2 }, 760),
    ev('rank', 'RANKER', 'Ranking 7 candidates', {
      candidates: [
        cand({
          rank: 1, id: 'bb-02', name: 'Victoria Hospital Blood Centre', kind: 'hospital',
          distance_km: 1.9, stock: '4 units', freshness_min: 2, tier: 1,
          breakdown: { stockFit: 0.96, proximity: 1.0, freshness: 0.99, compatibility: 1.0, trust: 0.97, responseHistory: 0.95, capacityFit: 0.9 },
          why: ['4 units O-', '1.9 km', 'synced 2 min ago', 'exact O- match', 'govt. · neonatal service on site'],
        }),
        cand({
          rank: 2, id: 'bb-06', name: 'Rainbow Children\'s Blood Bank', kind: 'blood_bank',
          distance_km: 6.4, stock: '2 units', freshness_min: 8, tier: 1,
          breakdown: { stockFit: 0.74, proximity: 0.79, freshness: 0.91, compatibility: 1.0, trust: 0.93, responseHistory: 0.97, capacityFit: 0.96 },
          why: ['2 units O-', '6.4 km', '8 min old', 'exact match', 'neonatal-specialist facility'],
        }),
        cand({
          rank: 3, id: 'bb-13', name: 'St John\'s Blood Centre', kind: 'hospital',
          distance_km: 10.2, stock: '5 units', freshness_min: 27, tier: 1,
          breakdown: { stockFit: 1.0, proximity: 0.57, freshness: 0.68, compatibility: 1.0, trust: 0.9, responseHistory: 0.85, capacityFit: 0.82 },
          why: ['5 units — deepest O- stock', '10.2 km', '27 min old', 'exact match', 'verified'],
        }),
      ],
    }, 1050),
    ev('outreach', 'OUTREACH', 'Dialing Victoria Hospital', {
      channel: 'call', candidate_id: 'bb-02', candidate_name: 'Victoria Hospital Blood Centre',
      phone: '+91 80 2670 3294', status: 'dialing', sequence: 1, tier: 1, transcript: [],
      tel_link: 'tel:+918026703294',
    }, 750),
    ev('outreach', 'OUTREACH', 'Ringing…', {
      channel: 'call', candidate_id: 'bb-02', candidate_name: 'Victoria Hospital Blood Centre',
      phone: '+91 80 2670 3294', status: 'ringing', sequence: 1, tier: 1, transcript: [],
      tel_link: 'tel:+918026703294',
    }, 1000),
    ev('outreach', 'OUTREACH', 'Answered — neonatal priority accepted', {
      channel: 'call', candidate_id: 'bb-02', candidate_name: 'Victoria Hospital Blood Centre',
      phone: '+91 80 2670 3294', status: 'answered', sequence: 1, tier: 1,
      transcript: ['agent: Neonatal emergency — 1 unit O-, 2-day-old, NIMHANS. Priority release?'],
      tel_link: 'tel:+918026703294',
    }, 1400),
    ev('outreach', 'OUTREACH', 'Unit reserved', {
      channel: 'call', candidate_id: 'bb-02', candidate_name: 'Victoria Hospital Blood Centre',
      phone: '+91 80 2670 3294', status: 'confirmed', sequence: 1, tier: 1,
      transcript: [
        'agent: Neonatal emergency — 1 unit O-, 2-day-old, NIMHANS. Priority release?',
        'them: Yes — reserving one O- unit now, courier door in 8 minutes.',
      ],
      tel_link: 'tel:+918026703294',
    }, 1300),
    ev('verify', 'VERIFIER', 'Unit reserved · ETA 8 min', {
      candidate_id: 'bb-02', confirmed: true, units_available: 1, eta_minutes: 8,
      quote: '1 unit O- reserved, courier in 8 min',
    }, 950),
    ev('notify', 'NOTIFIER', 'Alert pushed to ward + SMS', {
      channel: 'whatsapp',
      message: '✅ 1 unit O- reserved at Victoria Hospital — courier to NIMHANS in 8 min',
    }, 700),
    ev('done', 'ORCHESTRATOR', 'Case closed in 37s', {
      case_id: 'CASE-3308', resolution: 'confirmed', winner: 'bb-02', elapsed_seconds: 37,
    }, 800),
  ],
})

const oxygen = () => ({
  key: 'oxygen',
  input: 'Emergency oxygen — patient at home in Hebbal, cylinder needed within the hour',
  channel: 'whatsapp',
  caseId: 'CASE-5140',
  events: [
    ev('intake', 'INTAKE', 'Parsing request', {
      case: {
        resource: 'oxygen', blood_group: null, units: 1, locality: 'Hebbal',
        city: 'Bengaluru', urgency_raw: 'emergency', language: 'en', patient_age: 68,
      },
    }, 620),
    ev('triage', 'TRIAGE', 'Grade ORANGE — SLA 45 min', {
      grade: 'ORANGE', sla_minutes: 45, reasons: ['resource: oxygen', 'home delivery', 'saturation unspecified'],
    }, 720),
    ev('geo', 'GEO', 'Geofence 20 km · step 1', { lat: 13.0358, lng: 77.597, radius_km: 20, step: 1 }, 600),
    ev('match', 'MATCH', 'Pool of 9 found · tier 1', { pool_size: 9, tier: 1, exact: 7, compatible: 2, deferred: 0 }, 750),
    ev('rank', 'RANKER', 'Ranking 9 candidates', { candidates: oxygenCandidates() }, 1050),
    ev('outreach', 'OUTREACH', 'WhatsApp to MedGas Supplies', {
      channel: 'whatsapp', candidate_id: 'ox-03', candidate_name: 'MedGas Supplies — Hebbal',
      phone: '+91 98450 22114', status: 'dialing', sequence: 1, tier: 1, transcript: [],
      tel_link: 'tel:+919845022114',
    }, 700),
    ev('outreach', 'OUTREACH', 'Delivered — awaiting reply', {
      channel: 'whatsapp', candidate_id: 'ox-03', candidate_name: 'MedGas Supplies — Hebbal',
      phone: '+91 98450 22114', status: 'ringing', sequence: 1, tier: 1, transcript: [],
      tel_link: 'tel:+919845022114',
    }, 900),
    ev('outreach', 'OUTREACH', 'Supplier replied', {
      channel: 'whatsapp', candidate_id: 'ox-03', candidate_name: 'MedGas Supplies — Hebbal',
      phone: '+91 98450 22114', status: 'answered', sequence: 1, tier: 1,
      transcript: ['agent: Emergency — 1 full O2 cylinder + regulator, home delivery to Hebbal.'],
      tel_link: 'tel:+919845022114',
    }, 1300),
    ev('outreach', 'OUTREACH', 'Dispatch confirmed', {
      channel: 'whatsapp', candidate_id: 'ox-03', candidate_name: 'MedGas Supplies — Hebbal',
      phone: '+91 98450 22114', status: 'confirmed', sequence: 1, tier: 1,
      transcript: [
        'agent: Emergency — 1 full O2 cylinder + regulator, home delivery to Hebbal.',
        'them: Sending 1 cylinder with regulator. Rider deployed, 22 min out.',
      ],
      tel_link: 'tel:+919845022114',
    }, 1300),
    ev('verify', 'VERIFIER', 'Cylinder dispatched · ETA 22 min', {
      candidate_id: 'ox-03', confirmed: true, units_available: 1, eta_minutes: 22,
      quote: '1 full cylinder + regulator, rider 22 min out',
    }, 900),
    ev('notify', 'NOTIFIER', 'Tracking link sent on WhatsApp', {
      channel: 'whatsapp', message: '✅ MedGas deployed 1 O2 cylinder to Hebbal — rider 22 min out, live tracking sent',
    }, 700),
    ev('done', 'ORCHESTRATOR', 'Case closed in 51s', {
      case_id: 'CASE-5140', resolution: 'confirmed', winner: 'ox-03', elapsed_seconds: 51,
    }, 800),
  ],
})

const icu = () => ({
  key: 'icu',
  input: 'ICU bed with ventilator for 62M, Koramangala — post cardiac arrest, need it now',
  channel: 'web',
  caseId: 'CASE-6620',
  events: [
    ev('intake', 'INTAKE', 'Parsing request', {
      case: {
        resource: 'icu', blood_group: null, units: 1, locality: 'Koramangala',
        city: 'Bengaluru', urgency_raw: 'cardiac arrest', language: 'en', patient_age: 62,
      },
    }, 640),
    ev('triage', 'TRIAGE', 'Grade RED — SLA 12 min', {
      grade: 'RED', sla_minutes: 12, reasons: ['post cardiac arrest', 'ventilator required', 'patient age 62'],
    }, 730),
    ev('geo', 'GEO', 'Geofence 15 km · step 1', { lat: 12.9352, lng: 77.6245, radius_km: 15, step: 1 }, 600),
    ev('match', 'MATCH', 'Pool of 11 found · tier 1', { pool_size: 11, tier: 1, exact: 4, compatible: 5, deferred: 2 }, 770),
    ev('rank', 'RANKER', 'Ranking 11 candidates', { candidates: icuCandidates() }, 1050),
    ev('outreach', 'OUTREACH', 'Dialing Manipal — Old Airport Rd', {
      channel: 'call', candidate_id: 'ic-01', candidate_name: 'Manipal Hospital — Old Airport Rd',
      phone: '+91 80 2502 4444', status: 'dialing', sequence: 1, tier: 1, transcript: [],
      tel_link: 'tel:+918025024444',
    }, 750),
    ev('outreach', 'OUTREACH', 'Ringing — transfers desk', {
      channel: 'call', candidate_id: 'ic-01', candidate_name: 'Manipal Hospital — Old Airport Rd',
      phone: '+91 80 2502 4444', status: 'ringing', sequence: 1, tier: 1, transcript: [],
      tel_link: 'tel:+918025024444',
    }, 1000),
    ev('outreach', 'OUTREACH', 'Bed board checked live', {
      channel: 'call', candidate_id: 'ic-01', candidate_name: 'Manipal Hospital — Old Airport Rd',
      phone: '+91 80 2502 4444', status: 'answered', sequence: 1, tier: 1,
      transcript: ['agent: Post-arrest, 62M — need ventilator ICU bed now. Two patients en route.'],
      tel_link: 'tel:+918025024444',
    }, 1400),
    ev('outreach', 'OUTREACH', 'Bed held for 20 min', {
      channel: 'call', candidate_id: 'ic-01', candidate_name: 'Manipal Hospital — Old Airport Rd',
      phone: '+91 80 2502 4444', status: 'confirmed', sequence: 1, tier: 1,
      transcript: [
        'agent: Post-arrest, 62M — need ventilator ICU bed now. Two patients en route.',
        'them: One ventilator bed open. Holding it 20 minutes — send ambulance.',
      ],
      tel_link: 'tel:+918025024444',
    }, 1300),
    ev('verify', 'VERIFIER', 'Bed held · ETA 11 min', {
      candidate_id: 'ic-01', confirmed: true, units_available: 1, eta_minutes: 11,
      quote: 'Ventilator ICU bed held 20 min — ambulance ETA 11 min',
    }, 900),
    ev('notify', 'NOTIFIER', 'Ward + ambulance dispatch card sent', {
      channel: 'web', message: '✅ Manipal Old Airport Rd holding ventilator bed — ambulance ETA 11 min',
    }, 700),
    ev('done', 'ORCHESTRATOR', 'Case closed in 44s', {
      case_id: 'CASE-6620', resolution: 'confirmed', winner: 'ic-01', elapsed_seconds: 44,
    }, 800),
  ],
})

const impossible = () => ({
  key: 'impossible',
  input: '2 units AB- rare phenotype for a patient at St John\'s — nothing in stock anywhere',
  channel: 'web',
  caseId: 'CASE-0009',
  events: [
    ev('intake', 'INTAKE', 'Parsing request', {
      case: {
        resource: 'blood', blood_group: 'AB-', units: 2, locality: 'Koramangala',
        city: 'Bengaluru', urgency_raw: 'rare phenotype', language: 'en', patient_age: 51,
      },
    }, 620),
    ev('triage', 'TRIAGE', 'Grade RED — SLA 15 min', {
      grade: 'RED', sla_minutes: 15, reasons: ['blood_group: AB-', 'units: 2', 'rare phenotype', 'word: nowhere'],
    }, 720),
    ev('geo', 'GEO', 'Geofence 25 km · step 1', { lat: 12.925, lng: 77.624, radius_km: 25, step: 1 }, 580),
    ev('match', 'MATCH', 'Pool of 2 found — critically thin', { pool_size: 2, tier: 1, exact: 1, compatible: 1, deferred: 0 }, 780),
    ev('rank', 'RANKER', 'Ranking 2 candidates — scores below threshold', {
      candidates: [
        cand({
          rank: 1, id: 'bb-21', name: 'Rare Phenotype Bank — KIMS', kind: 'blood_bank',
          distance_km: 18.4, stock: '1 unit', freshness_min: 96, tier: 1,
          breakdown: { stockFit: 0.38, proximity: 0.34, freshness: 0.2, compatibility: 1.0, trust: 0.86, responseHistory: 0.6, capacityFit: 0.42 },
          why: ['only 1 unit of 2 requested', '18.4 km', 'synced 96 min ago — stale', 'exact AB- match', 'licensed but slow responder'],
        }),
        cand({
          rank: 2, id: 'ng-07', name: 'Rare Blood Network — South Zone', kind: 'ngo',
          distance_km: 26.9, stock: 'pledged', freshness_min: 140, tier: 1,
          breakdown: { stockFit: 0.22, proximity: 0.16, freshness: 0.14, compatibility: 1.0, trust: 0.8, responseHistory: 0.66, capacityFit: 0.36 },
          why: ['pledged, not in fridge', '26.9 km — outside ring', 'last sync 140 min ago', 'exact match', 'volunteer network'],
        }),
      ],
    }, 1150),
    ev('outreach', 'OUTREACH', 'Dialing KIMS rare bank', {
      channel: 'call', candidate_id: 'bb-21', candidate_name: 'Rare Phenotype Bank — KIMS',
      phone: '+91 80 4966 4000', status: 'dialing', sequence: 1, tier: 1, transcript: [],
      tel_link: 'tel:+918049664000',
    }, 800),
    ev('outreach', 'OUTREACH', 'Ringing…', {
      channel: 'call', candidate_id: 'bb-21', candidate_name: 'Rare Phenotype Bank — KIMS',
      phone: '+91 80 4966 4000', status: 'ringing', sequence: 1, tier: 1, transcript: [],
      tel_link: 'tel:+918049664000',
    }, 1200),
    ev('outreach', 'OUTREACH', 'No answer — retry in 60s window', {
      channel: 'call', candidate_id: 'bb-21', candidate_name: 'Rare Phenotype Bank — KIMS',
      phone: '+91 80 4966 4000', status: 'no_answer', sequence: 2, tier: 1,
      transcript: ['agent: AB- emergency, 2 units — requesting release.'], tel_link: 'tel:+918049664000',
    }, 1500),
    ev('escalate', 'ESCALATOR', 'TIER 1 → TIER 2 · activating donor network', {
      from_tier: 1, to_tier: 2, reason: 'no confirmation in 90s',
      radius_km: 75, action: 'activating registered donor network + rare NGOs',
    }, 1400),
    ev('geo', 'GEO', 'Widened geofence 75 km · step 2', { lat: 12.925, lng: 77.624, radius_km: 75, step: 2 }, 700),
    ev('match', 'MATCH', 'Tier-2 pool of 26 · donors + NGOs', { pool_size: 26, tier: 2, exact: 9, compatible: 7, deferred: 10 }, 900),
    ev('rank', 'RANKER', 'Re-ranking 26 candidates · tier 2', { candidates: donorCandidates() }, 1150),
    ev('outreach', 'OUTREACH', 'Donor network paged — 14 nodes', {
      channel: 'sms', candidate_id: 'dn-02', candidate_name: 'Registered Donor — A. Prakash',
      phone: '+91 99012 44581', status: 'dialing', sequence: 1, tier: 2, transcript: [],
      tel_link: 'tel:+919901244581',
    }, 750),
    ev('outreach', 'OUTREACH', 'Donor accepted the page', {
      channel: 'call', candidate_id: 'dn-02', candidate_name: 'Registered Donor — A. Prakash',
      phone: '+91 99012 44581', status: 'ringing', sequence: 1, tier: 2, transcript: [],
      tel_link: 'tel:+919901244581',
    }, 950),
    ev('outreach', 'OUTREACH', 'Donor confirmed — heading to bank', {
      channel: 'call', candidate_id: 'dn-02', candidate_name: 'Registered Donor — A. Prakash',
      phone: '+91 99012 44581', status: 'answered', sequence: 1, tier: 2,
      transcript: ['agent: AB- donor page — can you reach NIMHANS bank within 40 min?'],
      tel_link: 'tel:+919901244581',
    }, 1400),
    ev('outreach', 'OUTREACH', 'Donation slot booked', {
      channel: 'call', candidate_id: 'dn-02', candidate_name: 'Registered Donor — A. Prakash',
      phone: '+91 99012 44581', status: 'confirmed', sequence: 1, tier: 2,
      transcript: [
        'agent: AB- donor page — can you reach NIMHANS bank within 40 min?',
        'them: Yes. On my bike now, 22 km out — I will be there in 30.',
        'them: Bring the second donor from Jayanagar, we can cover both units.',
      ],
      tel_link: 'tel:+919901244581',
    }, 1500),
    ev('verify', 'VERIFIER', '2 donors pledged · ETA 30 min', {
      candidate_id: 'dn-02', confirmed: true, units_available: 2, eta_minutes: 30,
      quote: '2 AB- donors en route — units drawn on arrival at the bank',
    }, 950),
    ev('notify', 'NOTIFIER', 'Tier-2 resolution sent to all channels', {
      channel: 'web', message: '⚠️ Tier-2 rescue: 2 registered AB- donors dispatched — units ready in ~40 min',
    }, 750),
    ev('done', 'ORCHESTRATOR', 'Escalated case closed in 96s', {
      case_id: 'CASE-0009', resolution: 'escalated', winner: 'dn-02', elapsed_seconds: 96,
    }, 850),
  ],
})

const BUILDERS = { accident, neonatal, oxygen, icu, impossible }

export const SCENARIOS = [
  { key: 'accident', label: 'ACCIDENT', hint: 'TRAUMA · 2u O+' },
  { key: 'neonatal', label: 'NEONATAL', hint: 'NICU · 1u O-' },
  { key: 'oxygen', label: 'OXYGEN', hint: 'HOME · CYLINDER' },
  { key: 'icu', label: 'ICU', hint: 'VENT BED · 62M' },
  { key: 'impossible', label: 'IMPOSSIBLE', hint: 'RARE AB- · TIER 2' },
]

export function scenarioFor(key) {
  const build = BUILDERS[key] || accident
  return build()
}

/** Run a scripted event list with realistic spacing. Returns a cancel(). */
export function runScripted(events, onEvent, startDelay = 500) {
  const timers = []
  let acc = startDelay
  for (const e of events) {
    acc += e.delay ?? 650
    timers.push(
      setTimeout(() => {
        onEvent({ ...e, ts: Date.now() / 1000 })
      }, acc)
    )
  }
  return () => timers.forEach(clearTimeout)
}
