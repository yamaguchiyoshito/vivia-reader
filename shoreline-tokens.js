// Pinned VDS 0.16.0 d3fb1c36129e82e3ca7308c519fbbd764b6b8a60. Other motifs retain their own profiles.
export const SHORE_BASE={
  "scope": "interface.contemplative.shoreline",
  "clock": "visible-active-time",
  "wavePeriodSeconds": [
    16,
    24
  ],
  "waveAmplitudeRatio": [
    0.03,
    0.06
  ],
  "lineCount": [
    4,
    7
  ],
  "lineWidthPx": [
    0.5,
    0.9
  ],
  "waterAreaRatio": [
    0.55,
    0.7
  ],
  "fadeInSeconds": 2.5,
  "holdSeconds": 10,
  "fadeOutSeconds": 6.5,
  "occurrenceProbability": 0.65,
  "articlesPerEvent": [
    1,
    2
  ],
  "desktopMaxArticles": 4,
  "mobileMaxArticles": 3,
  "mobileBreakpoint": 540,
  "tideSeconds": [
    180,
    360
  ],
  "environmentSeconds": [
    420,
    600
  ],
  "historyMax": 42
};
export const LIMINAL_SPEC={
  "scope": "interface.contemplative.shoreline.liminal-presence",
  "extends": "motion.shoreline",
  "clock": "visible-active-time",
  "projection": {
    "waterAreaRatio": [
      0.55,
      0.7
    ],
    "baseNear": 0.82,
    "baseFar": 0.44,
    "scaleNear": 1.12,
    "scaleFar": 0.48,
    "fieldNormalRange": [
      -0.34,
      0.18
    ],
    "curveAmplitude": 0.023,
    "lineCount": [
      4,
      7
    ],
    "lineWidthPx": [
      0.5,
      0.9
    ]
  },
  "wave": {
    "periodSeconds": [
      16,
      24
    ],
    "amplitudeRatio": [
      0.03,
      0.06
    ],
    "peakPhase": [
      0.34,
      0.42
    ],
    "recedeEndPhase": [
      0.84,
      0.94
    ],
    "alongshoreDelaySeconds": [
      0,
      2.5
    ],
    "tideSeconds": [
      180,
      360
    ],
    "tideAmplitude": 0.012,
    "quietWaveProbability": 0.24,
    "breakingStrength": [
      0.45,
      1
    ],
    "quietStrength": [
      0.08,
      0.22
    ]
  },
  "fields": {
    "desktopGrid": [
      512,
      192
    ],
    "mobileGrid": [
      384,
      128
    ],
    "updateHz": 30,
    "renderHz": 60,
    "foamHalfLifeSeconds": [
      4,
      9
    ],
    "wetHalfLifeSeconds": [
      25,
      70
    ],
    "sourceBand": 0.014,
    "advectionNormalMax": 0.028,
    "advectionAlongMax": 0.017,
    "foamDiffusion": 0.055,
    "maxBrightFoamAreaRatio": 0.08
  },
  "comfort": {
    "policy": "density-sensitive-not-bubble-ban",
    "innerLuminanceRatioTarget": 1.3,
    "softEdgeCssPx": [
      0.6,
      1.8
    ],
    "subpixelThresholdCssPx": 0.6,
    "microDiameterCssPx": [
      0.6,
      2
    ],
    "individualDiameterCssPx": [
      2,
      6
    ],
    "cavityDiameterCssPx": [
      4,
      35
    ],
    "clusterDiameterCssPx": [
      15,
      120
    ],
    "individualCountRatio": [
      0.75,
      0.18,
      0.06,
      0.01
    ],
    "maxDetachedMarks": 36,
    "highDensityClosedContours": false,
    "highContrastOutlines": false,
    "openStreaksPreferred": true,
    "allowSparseIndividualFoam": true,
    "allowSparseLowContrastCavities": true
  },
  "encounter": {
    "probability": 0.65,
    "secondWordProbability": 0.18,
    "exposureThreshold": 0.006,
    "anchorMarginRatio": 0.035,
    "anchorMinSeparationRatio": 0.12,
    "fadeInSeconds": 2.5,
    "holdSeconds": 10,
    "fadeOutSeconds": 6.5,
    "desktopMaxArticles": 4,
    "mobileMaxArticles": 3,
    "historyMax": 42,
    "holdPolicy": "freeze-age",
    "anchorPolicy": "exposed-shore-fixed"
  },
  "palette": {
    "deepWater": "#8FAFA9",
    "shallowWater": "#B1C6BE",
    "thinFilm": "#D7D9C8",
    "wetSand": "#B9B8A7",
    "drySand": "#EAE4D5",
    "foam": "#FAF8EE",
    "foamShade": "#CBD4CB",
    "waterLine": "#668C7C",
    "stone": "#A4B4A3",
    "grass": "#718B73",
    "ink": "#263D30"
  },
  "review": {
    "widths": [
      390,
      768,
      1440
    ],
    "seedCount": 100,
    "timesSeconds": [
      5,
      30,
      180,
      600
    ],
    "startupTargetMs": 2000,
    "desktopFrameTargetMs": 16.7,
    "mobileFrameTargetMs": 33.3,
    "manualComfortReview": true
  }
};
export const SHORE_SPEC={...SHORE_BASE,...LIMINAL_SPEC.encounter};
