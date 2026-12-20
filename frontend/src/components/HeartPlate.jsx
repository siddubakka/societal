/*
 * LIFELINE — PLATE IV, "COR ET VASA".
 * Hand-drawn anatomical heart in the style of a 19th c. engraved plate:
 * outlined great vessels, cross-hatched modelling, coronary arteries in
 * signal red, one drop at the apex. No clip art, no raster assets.
 */

const BODY =
  'M 140 165 C 112 200, 100 255, 108 305 C 116 360, 145 420, 186 458 ' +
  'C 200 470, 214 474, 226 466 C 250 450, 274 420, 292 384 ' +
  'C 314 340, 330 292, 330 244 C 330 208, 316 182, 292 172 ' +
  'C 274 164, 258 166, 246 176 C 232 186, 220 190, 210 186 ' +
  'C 196 180, 184 172, 172 166 C 160 160, 148 158, 140 165 Z'

/* great vessels — drawn behind the myocardium so they emerge from it */
const VESSELS = [
  'M 234 180 C 238 130, 264 98, 302 98 C 334 98, 352 124, 348 158', // aortic arch
  'M 272 97 C 268 68, 264 52, 258 38', // brachiocephalic
  'M 302 98 C 306 70, 310 56, 316 44', // carotid
  'M 336 112 C 348 90, 356 78, 366 68', // subclavian
  'M 198 184 C 188 140, 160 116, 128 118 C 104 120, 92 142, 96 166', // pulmonary trunk
  'M 130 118 C 112 106, 96 100, 82 100', // left pulmonary
  'M 316 160 C 322 124, 326 94, 328 64', // superior vena cava
  'M 314 374 C 336 394, 348 418, 350 446', // inferior vena cava
]

/* grooves drawn on the surface of the heart */
const GROOVES = [
  'M 240 210 C 232 286, 220 366, 206 450', // anterior interventricular
  'M 142 226 C 186 250, 246 258, 308 244', // coronary sulcus
  'M 272 258 C 282 314, 276 372, 254 418', // right ventricle border
]

const CONTOUR = [
  'M 118 330 C 126 380, 150 424, 182 452',
  'M 112 302 C 118 354, 142 402, 174 434',
  'M 110 274 C 114 322, 134 368, 164 402',
  'M 322 252 C 330 298, 324 346, 304 386',
  'M 308 234 C 318 282, 316 332, 298 372',
  'M 150 404 C 176 436, 210 458, 244 456',
]

const CORONARY = [
  { d: 'M 240 212 C 232 288, 220 368, 206 448', w: 3.4 }, // LAD
  { d: 'M 238 254 C 260 270, 282 280, 304 282', w: 2.2 },
  { d: 'M 230 306 C 208 320, 186 326, 164 324', w: 2 },
  { d: 'M 219 370 C 239 386, 259 396, 279 398', w: 1.8 },
  { d: 'M 211 418 C 190 430, 170 436, 150 434', w: 1.6 },
  { d: 'M 240 212 C 278 226, 312 250, 332 284', w: 2.8 }, // circumflex
  { d: 'M 306 256 C 318 278, 326 300, 328 322', w: 1.8 },
  { d: 'M 300 342 C 314 322, 324 302, 330 284', w: 1.6 },
]

export default function HeartPlate() {
  return (
    <svg
      className="plate-art"
      viewBox="0 0 420 560"
      role="img"
      aria-label="Engraved anatomical plate: human heart with aortic arch, vena cava and coronary arteries"
      preserveAspectRatio="xMidYMid meet"
    >
      <defs>
        <pattern id="ll-h45" width="9" height="9" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
          <line x1="0" y1="0" x2="0" y2="9" stroke="#E8E4D9" strokeWidth="1" opacity="0.5" />
        </pattern>
        <pattern id="ll-h135" width="5" height="5" patternUnits="userSpaceOnUse" patternTransform="rotate(-45)">
          <line x1="0" y1="0" x2="0" y2="5" stroke="#E8E4D9" strokeWidth="1" opacity="0.9" />
        </pattern>
        <pattern id="ll-h80" width="7" height="7" patternUnits="userSpaceOnUse" patternTransform="rotate(74)">
          <line x1="0" y1="0" x2="0" y2="7" stroke="#E8E4D9" strokeWidth="1" opacity="0.65" />
        </pattern>
        <clipPath id="ll-body">
          <path d={BODY} />
        </clipPath>
      </defs>

      {/* ---------- museum plate furniture ---------- */}
      <g stroke="#E8E4D9" fill="none" opacity="0.3">
        <rect x="6" y="6" width="408" height="548" strokeWidth="1" />
        <rect x="14" y="14" width="392" height="532" strokeWidth="0.5" opacity="0.7" />
        <path d="M 6 46 L 6 6 L 46 6" strokeWidth="2.2" opacity="1" />
        <path d="M 414 6 L 414 46 L 374 6" strokeWidth="2.2" opacity="1" />
        <path d="M 414 514 L 414 554 L 374 554" strokeWidth="2.2" opacity="1" />
        <path d="M 6 514 L 6 554 L 46 554" strokeWidth="2.2" opacity="1" />
        <path d="M 210 14 L 210 30 M 202 22 L 218 22" strokeWidth="0.75" />
        <path d="M 210 540 L 210 554" strokeWidth="0.75" />
      </g>

      {/* ---------- great vessels (outlined tubes) ---------- */}
      <g fill="none" strokeLinecap="round" strokeLinejoin="round">
        <g stroke="#E8E4D9" strokeWidth="13">
          {VESSELS.map((d, i) => (
            <path key={`vw${i}`} d={d} />
          ))}
        </g>
        <g stroke="#0A0C0B" strokeWidth="10">
          {VESSELS.map((d, i) => (
            <path key={`vi${i}`} d={d} />
          ))}
        </g>
        {/* engraving ticks inside the tubes */}
        <g stroke="#E8E4D9" strokeWidth="1" opacity="0.7">
          <path d="M 244 146 C 252 122, 266 106, 286 100" />
          <path d="M 316 106 C 330 116, 340 134, 342 154" />
          <path d="M 176 140 C 168 124, 154 116, 138 117" />
          <path d="M 320 82 C 324 102, 325 126, 324 148" />
          <path d="M 318 396 C 330 410, 338 426, 341 440" />
        </g>
      </g>

      {/* ---------- myocardium ---------- */}
      <path d={BODY} fill="#0A0C0B" />
      <g clipPath="url(#ll-body)">
        <rect x="0" y="0" width="420" height="560" fill="url(#ll-h45)" />
        <ellipse cx="150" cy="384" rx="96" ry="124" fill="url(#ll-h135)" />
        <ellipse cx="334" cy="304" rx="72" ry="116" fill="url(#ll-h80)" />
        <ellipse cx="222" cy="474" rx="112" ry="66" fill="url(#ll-h135)" opacity="0.85" />
        <ellipse cx="214" cy="204" rx="86" ry="52" fill="#0A0C0B" opacity="0.55" />

        {/* engraved contour modelling */}
        <g fill="none" stroke="#E8E4D9" strokeWidth="1" opacity="0.5" strokeLinecap="round">
          {CONTOUR.map((d, i) => (
            <path key={`ct${i}`} d={d} />
          ))}
        </g>

        {/* surface grooves */}
        <g fill="none" stroke="#E8E4D9" strokeWidth="1.6" opacity="0.75" strokeLinecap="round">
          {GROOVES.map((d, i) => (
            <path key={`gr${i}`} d={d} />
          ))}
        </g>
      </g>

      <path d={BODY} fill="none" stroke="#E8E4D9" strokeWidth="2.6" />

      {/* ---------- coronary arteries + the drop ---------- */}
      <g fill="none" stroke="#E63946" strokeLinecap="round">
        {CORONARY.map((c, i) => (
          <path key={`co${i}`} d={c.d} strokeWidth={c.w} />
        ))}
      </g>
      <path
        d="M 212 484 C 218 500, 225 508, 225 515 A 13 13 0 1 1 199 515 C 199 508, 206 500, 212 484 Z"
        fill="#E63946"
      />

      {/* ---------- plate captions ---------- */}
      <g fill="#E8E4D9" opacity="0.5" fontFamily="'JetBrains Mono', monospace" fontSize="9" letterSpacing="2">
        <text x="24" y="546">
          PLATE IV — COR ET VASA
        </text>
        <text x="396" y="546" textAnchor="end">
          01 / 04
        </text>
        <text x="24" y="36" fontSize="8.5" opacity="0.8">
          SPEC. 14 · SCALE 1:1
        </text>
      </g>
    </svg>
  )
}
