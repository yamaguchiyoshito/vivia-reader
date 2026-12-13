// VDS v0.19.0 e05c745148c480b7dd6c5878b0168b2a6ca114bd
export const DYNAMIC_SPEC={
  "scope": "interface.contemplative.shoreline.dynamic-littoral",
  "extends": "motion.shorelineSpatial + motion.shorelineLiminal",
  "reference": {
    "beachSlope": [
      0.04,
      0.067
    ],
    "significantWaveHeightM": [
      0.2,
      0.5
    ],
    "calibration": "normalized scene units; no physical fit"
  },
  "background": {
    "periodSeconds": [
      180,
      360
    ],
    "amplitude": 0.006
  },
  "infragravity": {
    "periodSeconds": [
      [
        45,
        85
      ],
      [
        95,
        150
      ]
    ],
    "amplitudes": [
      0.033,
      0.011
    ]
  },
  "group": {
    "periodSeconds": [
      18,
      40
    ],
    "secondaryPeriodSeconds": [
      28,
      52
    ],
    "setupAmplitude": 0.006
  },
  "incident": {
    "intervalSeconds": [
      4.8,
      8.2
    ],
    "breakSeconds": [
      0.15,
      0.35
    ],
    "runupSeconds": [
      1.3,
      2.4
    ],
    "crestDwellSeconds": [
      0.1,
      0.3
    ],
    "backwashSeconds": [
      2.5,
      4.8
    ],
    "weakRunup": [
      0.02,
      0.035
    ],
    "normalRunup": [
      0.045,
      0.075
    ],
    "strongRunup": [
      0.08,
      0.1
    ],
    "alongshoreDelaySeconds": [
      0.6,
      1.8
    ],
    "flowMax": 0.12,
    "frontRunupMax": 0.155
  },
  "propagation": {
    "nearSpeed": 0.07,
    "depthAcceleration": 0.006,
    "lookaheadSeconds": 64,
    "farFadeStart": 5.8,
    "farFadeEnd": 7,
    "mergeDistance": 0.12
  },
  "fields": {
    "normalRange": [
      -0.34,
      0.3
    ],
    "freshFoamHalfLifeSeconds": [
      1.4,
      3.5
    ],
    "residualFoamHalfLifeSeconds": [
      4,
      8
    ],
    "wetHalfLifeSeconds": [
      30,
      90
    ],
    "maxDetachedMarks": 36,
    "markCount": [
      3,
      7
    ],
    "sourceGain": 5.2,
    "flowResponseSeconds": 0.22
  },
  "encounter": {
    "intervalSeconds": [
      16,
      24
    ]
  },
  "bottle": {
    "inertiaSeconds": 0.65,
    "refloatDepth": 0.012,
    "groundDragSeconds": 0.22,
    "flowCoupling": 0.65
  },
  "review": {
    "widths": [
      390,
      768,
      1440
    ],
    "seedCount": 100,
    "timestackSeconds": 120,
    "timestackHz": 10,
    "projectedHeight": 700,
    "manualTemporalReview": true
  }
};
