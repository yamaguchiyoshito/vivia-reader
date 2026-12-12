// VDS 0.9.0, e6ed4f6b6757cdc93ec9a4324a087b1d7851d812; generated from tokens/design-tokens.json.
export const WORLD_SPEC = {
  "wandering": {
    "scope": "interface.mixed.wandering",
    "movement": "user-driven",
    "settleMaxMs": 250,
    "desktopMaxArticles": 6,
    "mobileMaxArticles": 4,
    "mobileBreakpoint": 540,
    "vanishingPointRatio": 0.3,
    "fontPx": [
      16,
      22
    ],
    "lineWidthPx": [
      0.5,
      1
    ],
    "environmentUpdateMs": 250
  },
  "shoreline": {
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
  },
  "bottleArrival": {
    "scope": "interface.contemplative.bottle",
    "clock": "visible-active-time",
    "maxConcurrent": 1,
    "initialArrivalSeconds": [
      4,
      8
    ],
    "driftSeconds": [
      15,
      40
    ],
    "rotationMaxDeg": 8,
    "openingMs": [
      600,
      900
    ],
    "releaseSeconds": [
      2,
      4
    ],
    "farLengthPx": [
      16,
      28
    ],
    "arrivalLengthPx": [
      80,
      112
    ],
    "environmentSeconds": [
      420,
      600
    ]
  }
};
