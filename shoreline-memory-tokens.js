// VDS 0.20.0 49f18d303b3a7f0833cfdf9b70f06397ca58abb6
import {DYNAMIC_SPEC as D} from './shoreline-dynamic-tokens.js?v=vds0200-memory1';
export const MEMORY_SPEC={
  "scope": "interface.contemplative.shoreline.littoral-memory",
  "extends": "motion.shorelineDynamic",
  "infragravity": {
    "amplitudes": [
      0.063,
      0.025
    ]
  },
  "incident": {
    "weakRunup": [
      0.025,
      0.045
    ],
    "normalRunup": [
      0.075,
      0.12
    ],
    "strongRunup": [
      0.125,
      0.17
    ],
    "frontRunupMax": 0.22,
    "frontRetreatMax": 0.085,
    "backwashSeconds": [
      4.4,
      7
    ],
    "retreatRecoverySeconds": [
      3,
      4.5
    ],
    "retreatAmplitude": [
      0.025,
      0.055
    ],
    "retreatOnsetFraction": 0.27,
    "quietIntervalSeconds": [
      9,
      12
    ],
    "quietGroupThreshold": 0.3,
    "quietGapProbability": 0.34
  },
  "fields": {
    "normalRange": [
      -0.42,
      0.42
    ],
    "desktopGrid": [
      512,
      240
    ],
    "mobileGrid": [
      384,
      160
    ],
    "residualFoamHalfLifeSeconds": [
      5,
      10
    ],
    "film": {
      "initialThickness": [
        0.006,
        0.012
      ],
      "halfLifeSeconds": [
        1.5,
        2.5
      ],
      "drainSpeed": [
        0.006,
        0.022
      ],
      "flowCoupling": 0.18,
      "visibleThreshold": 0.0015,
      "foamMobility": 0.55,
      "maxThickness": 0.012
    }
  },
  "review": {
    "normalSpanPx": [
      105,
      140
    ],
    "largeSpanPx": [
      160,
      180
    ],
    "advanceSpeedP95": [
      45,
      65
    ],
    "retreatSpeedP95": [
      22,
      30
    ],
    "filmVisibleSeconds": [
      3,
      7
    ],
    "overlapRatio": [
      0.1,
      0.25
    ],
    "quietGapRatio": [
      0.05,
      0.1
    ],
    "seedCount": 100,
    "timestackSeconds": [
      120,
      600
    ],
    "timestackHz": 10,
    "projectedHeight": 700
  }
};
export const MEMORY_WAVES={...D,...MEMORY_SPEC,infragravity:{...D.infragravity,...MEMORY_SPEC.infragravity},incident:{...D.incident,...MEMORY_SPEC.incident},fields:{...D.fields,...MEMORY_SPEC.fields},review:{...D.review,...MEMORY_SPEC.review}};
