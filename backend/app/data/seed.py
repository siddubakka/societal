"""Seed dataset — plausible Bengaluru emergency resources + registered donors.

All fictional-but-realistic. Freshness timestamps are generated relative to
"now" so the RANKER always has meaningful freshness decay to work with.
"""
from __future__ import annotations

import random
import time

LOCALITIES = {
    "jayanagar": (12.9250, 77.5938),
    "indiranagar": (12.9719, 77.6412),
    "koramangala": (12.9352, 77.6245),
    "whitefield": (12.9698, 77.7500),
    "hsr layout": (12.9116, 77.6389),
    "malleshwaram": (13.0055, 77.5692),
    "majestic": (12.9762, 77.5747),
    "banashankari": (12.9250, 77.5470),
    "rajajinagar": (12.9910, 77.5500),
    "btm layout": (12.9410, 77.6110),
    "hebbal": (13.0358, 77.5970),
    "electronic city": (12.8452, 77.6602),
    "yelahanka": (13.1000, 77.5960),
    "kr puram": (12.9980, 77.6280),
    "seshadripuram": (12.9910, 77.5730),
}

# Blood-group compatibility (red-cell donor -> recipient)
COMPAT: dict[str, set[str]] = {
    "O-": {"O-", "O+", "A-", "A+", "B-", "B+", "AB-", "AB+"},
    "O+": {"O+", "A+", "B+", "AB+"},
    "A-": {"A-", "A+", "AB-", "AB+"},
    "A+": {"A+", "AB+"},
    "B-": {"B-", "B+", "AB-", "AB+"},
    "B+": {"B+", "AB+"},
    "AB-": {"AB-", "AB+"},
    "AB+": {"AB+"},
}

BLOOD_GROUPS = list(COMPAT.keys())


def _mins_ago(m: float) -> float:
    return time.time() - m * 60


def _blood_bank(id_, name, lat, lng, groups, stock, freshness_min, trust=0.9, resp=0.85, tier_kind="blood_bank"):
    return {
        "id": id_, "name": name, "kind": tier_kind, "lat": lat, "lng": lng,
        "phone": "+918012345678",
        "stock": {g: n for g, n in stock.items()},
        "updated_at": _mins_ago(freshness_min),
        "trust": trust, "response": resp, "licensed": True,
        "services": ["blood"],
    }


def build_database() -> dict:
    L = LOCALITIES
    donors = [
        {"id": f"don-{i:03d}", "name": n, "kind": "donor", "blood_group": g,
         "lat": L[loc][0] + random.uniform(-0.02, 0.02),
         "lng": L[loc][1] + random.uniform(-0.02, 0.02),
         "phone": p, "last_donation_days": d, "response": r,
         "trust": 0.75, "licensed": False, "services": ["blood"], "stock": {}}
        for i, (n, g, loc, p, d, r) in enumerate([
            ("Arjun Menon", "O-", "jayanagar", "+919845011111", 92, 0.94),
            ("Priya Rao", "O+", "jayanagar", "+919845022222", 68, 0.90),
            ("Kiran Shetty", "A+", "koramangala", "+919845033333", 120, 0.88),
            ("Meera Iyer", "B+", "indiranagar", "+919845044444", 56, 0.72),
            ("Rahul Verma", "AB+", "whitefield", "+919845055555", 200, 0.65),
            ("Sneha Patil", "O-", "hsr layout", "+919845066666", 84, 0.91),
            ("Vikram Nair", "A-", "malleshwaram", "+919845077777", 140, 0.80),
            ("Fatima Sheikh", "O+", "banashankari", "+919845088888", 61, 0.86),
            ("Deepak Joshi", "B-", "hebbal", "+919845099999", 75, 0.70),
            ("Ananya Das", "AB-", "btm layout", "+919845101010", 160, 0.83),
            ("Ravi Kumar", "AB-", "yelahanka", "+919845131313", 95, 0.92),
            ("Ishita Rao", "AB-", "hebbal", "+919845141414", 70, 0.87),
            ("Suresh Babu", "O+", "majestic", "+919845112233", 58, 0.77),
            ("Lakshmi K", "A+", "rajajinagar", "+919845123456", 99, 0.89),
        ])
    ]

    hospitals = [
        {"id": "hosp-01", "name": "Victoria Hospital", "kind": "hospital",
         "lat": L["majestic"][0], "lng": L["majestic"][1], "phone": "+918026701150",
         "icu_beds": 14, "icu_total": 40, "ventilators": 6, "vent_available": 2,
         "oxygen": {"cylinders": 30, "lpm": 1200, "updated_at": _mins_ago(8)},
         "trust": 0.95, "response": 0.9, "licensed": True,
         "services": ["blood", "icu", "oxygen"], "stock": {}},
        {"id": "hosp-02", "name": "St. John's Medical College", "kind": "hospital",
         "lat": L["koramangala"][0] + 0.01, "lng": L["koramangala"][1] + 0.01,
         "phone": "+918022065000", "icu_beds": 8, "icu_total": 60, "ventilators": 10,
         "vent_available": 4, "oxygen": {"cylinders": 45, "lpm": 1800, "updated_at": _mins_ago(22)},
         "trust": 0.97, "response": 0.88, "licensed": True,
         "services": ["blood", "icu", "oxygen"], "stock": {}},
        {"id": "hosp-03", "name": "Manipal Hospital, Old Airport Rd", "kind": "hospital",
         "lat": L["indiranagar"][0] - 0.01, "lng": L["indiranagar"][1] + 0.02,
         "phone": "+918025024444", "icu_beds": 3, "icu_total": 45, "ventilators": 8,
         "vent_available": 1, "oxygen": {"cylinders": 12, "lpm": 900, "updated_at": _mins_ago(55)},
         "trust": 0.93, "response": 0.84, "licensed": True,
         "services": ["blood", "icu", "oxygen"], "stock": {}},
        {"id": "hosp-04", "name": "NIMHANS Trauma Centre", "kind": "hospital",
         "lat": L["hosur"][0] if "hosur" in L else L["koramangala"][0] + 0.03,
         "lng": L["koramangala"][1] + 0.03, "phone": "+918026995000",
         "icu_beds": 11, "icu_total": 35, "ventilators": 5, "vent_available": 3,
         "oxygen": {"cylinders": 20, "lpm": 1100, "updated_at": _mins_ago(14)},
         "trust": 0.96, "response": 0.92, "licensed": True,
         "services": ["icu", "oxygen", "blood"], "stock": {}},
    ]

    blood_banks = [
        _blood_bank("bb-01", "Rotaract Blood Bank", L["jayanagar"][0] + 0.01, L["jayanagar"][1],
                    None, {"O+": 6, "O-": 2, "A+": 5, "A-": 1, "B+": 4, "B-": 2, "AB+": 2, "AB-": 1}, 4),
        _blood_bank("bb-02", "Indian Red Cross, Bengaluru", L["majestic"][0] + 0.02, L["majestic"][1] - 0.01,
                    None, {"O+": 4, "O-": 1, "A+": 3, "A-": 2, "B+": 2, "B-": 1, "AB+": 1, "AB-": 0}, 11, trust=0.94, resp=0.9),
        _blood_bank("bb-03", "Sri Sathya Sai Trust Blood Centre", L["btm layout"][0], L["btm layout"][1] + 0.02,
                    None, {"O+": 9, "O-": 4, "A+": 7, "A-": 3, "B+": 6, "B-": 2, "AB+": 3, "AB-": 2}, 40, trust=0.86, resp=0.78),
        _blood_bank("bb-04", "Rotary Blood Bank, Indiranagar", L["indiranagar"][0] + 0.01, L["indiranagar"][1] - 0.01,
                    None, {"O+": 3, "O-": 0, "A+": 2, "A-": 1, "B+": 3, "B-": 0, "AB+": 1, "AB-": 0}, 25, trust=0.9, resp=0.87),
        _blood_bank("bb-05", "Hoskote Voluntary Blood Centre", L["whitefield"][0] + 0.03, L["whitefield"][1] + 0.02,
                    None, {"O+": 12, "O-": 5, "A+": 8, "A-": 4, "B+": 9, "B-": 3, "AB+": 4, "AB-": 2}, 95, trust=0.7, resp=0.6),
        _blood_bank("bb-06", "NIMHANS Blood Centre", L["koramangala"][0] + 0.03, L["koramangala"][1] + 0.03,
                    None, {"O+": 5, "O-": 1, "A+": 4, "A-": 1, "B+": 3, "B-": 1, "AB+": 2, "AB-": 1}, 6, trust=0.96, resp=0.93),
    ]

    suppliers = [
        {"id": "ox-01", "name": "MediGas Oxygen Supplies", "kind": "supplier",
         "lat": L["jayanagar"][0] - 0.02, "lng": L["jayanagar"][1] + 0.01, "phone": "+918026541010",
         "oxygen": {"cylinders": 18, "lpm": 800, "updated_at": _mins_ago(5)},
         "trust": 0.82, "response": 0.8, "licensed": True, "services": ["oxygen"], "stock": {}},
        {"id": "ox-02", "name": "Bengaluru Cryogenics", "kind": "supplier",
         "lat": L["hebbal"][0] + 0.01, "lng": L["hebbal"][1] - 0.01, "phone": "+918028462020",
         "oxygen": {"cylinders": 60, "lpm": 2500, "updated_at": _mins_ago(30)},
         "trust": 0.88, "response": 0.75, "licensed": True, "services": ["oxygen"], "stock": {}},
        {"id": "ox-03", "name": "SSV Meditech (O₂ refills)", "kind": "supplier",
         "lat": L["electronic city"][0], "lng": L["electronic city"][1], "phone": "+918028523030",
         "oxygen": {"cylinders": 7, "lpm": 350, "updated_at": _mins_ago(120)},
         "trust": 0.68, "response": 0.55, "licensed": False, "services": ["oxygen"], "stock": {}},
    ]

    return {
        "localities": L,
        "blood_banks": blood_banks,
        "hospitals": hospitals,
        "suppliers": suppliers,
        "donors": donors,
        "all": blood_banks + hospitals + suppliers + donors,
    }


DB = build_database()
