// VDS 0.15.0 / 8892ef242b6d651706f479f5bc0beeb6ddd2a857; pinned normative profiles.
export const WALK_WORLD_SPEC = {
  "scope": "interface.mixed.wandering.spatial-world",
  "gridSize": 9,
  "nodeSpacing": 5,
  "extraEdgeProbability": 0.27,
  "junctionStop": true,
  "moveStep": 1.15,
  "lookMaxDeg": 60,
  "lookStepDeg": 30,
  "settleMaxMs": 250,
  "fieldOfViewDeg": 86,
  "nearPlane": 0.45,
  "visibleDepth": 23,
  "articleRevealDistance": 7.5,
  "articleNoticeDistance": 15,
  "quietEdgeFraction": 0.38,
  "globalSelectionProbability": 0.3,
  "articleCountPerEdge": [
    1,
    2
  ],
  "landmarkKinds": [
    "tree",
    "stone",
    "water",
    "meadow"
  ],
  "regionCount": 6,
  "pathWidth": [
    0.65,
    1.05
  ],
  "desktopMaxArticles": 6,
  "mobileMaxArticles": 4,
  "mobileBreakpoint": 540
};
export const WALK_FLOW_SPEC = {
  "scope": "interface.mixed.wandering.continuous-walk",
  "extends": "motion.wanderingWorld",
  "mainNodeCount": 48,
  "loopRadii": [
    30,
    27
  ],
  "junctionEveryNodes": 6,
  "firstJunctionNode": 5,
  "junctionStepTarget": [
    15,
    25
  ],
  "maxOutgoingAlternatives": 1,
  "maxVisibleChoices": 1,
  "junctionStop": false,
  "detourSpanNodes": 3,
  "detourOffset": [
    3.8,
    5.4
  ],
  "detourWidth": [
    0.42,
    0.62
  ],
  "detourOfferDistance": 4.6,
  "defaultContinuation": "main-or-current-detour",
  "gazeControls": "on-demand",
  "settleMaxMs": 250
};
export const LANDSCAPE_SPEC = {
  "scope": "interface.mixed.wandering.landscape-continuity",
  "extends": "motion.wanderingFlow",
  "topology": {
    "mainNodeCount": 64,
    "loopRadii": [
      40,
      36
    ],
    "junctionEveryNodes": 16,
    "firstJunctionNode": 8,
    "detourSpanNodes": 7,
    "detourOffset": [
      7,
      10
    ],
    "maxDetours": 4,
    "entryApproach": 4.6,
    "entryAfter": 4,
    "exitApproach": 4.6,
    "exitAfter": 4,
    "maxOutgoingAlternatives": 1,
    "arcTableStep": 0.2,
    "maxWorldAttempts": 24
  },
  "camera": {
    "eyeHeight": 1.42,
    "horizonRatio": 0.43,
    "fieldOfViewDeg": 80,
    "lookMaxDeg": 60,
    "nearPlane": 0.45,
    "farPlane": 36,
    "moveStep": 1.15,
    "settleMaxMs": 250
  },
  "visibility": {
    "terrainSampleStep": 0.45,
    "rayStepMax": 0.22,
    "roadClearance": 0.32,
    "junctionProbeSpacing": 0.5,
    "junctionProbeOffsets": [
      -0.28,
      0,
      0.28
    ],
    "junctionProbeLength": 2,
    "poseSampleStep": 0.5,
    "minOcclusionClearance": 0.12,
    "pathFogStart": 16,
    "pathFogEnd": 31,
    "articleNoticeDistance": 15,
    "articleRevealDistance": 7.5,
    "articleSampleCount": 5,
    "articleVisibleMin": 4
  },
  "scenery": {
    "regionBlendDistance": 9,
    "groveDensity": [
      0.55,
      0.85
    ],
    "meadowDensity": [
      0.08,
      0.2
    ],
    "heightAmplitude": [
      0.5,
      2.2
    ],
    "pathMaxGrade": 0.12,
    "windGain": {
      "leaf": 1,
      "grass": 0.65,
      "branch": 0.28,
      "stone": 0
    },
    "lightingSeconds": [
      420,
      600
    ],
    "windEventSeconds": [
      8,
      18
    ],
    "windQuietSeconds": [
      45,
      110
    ]
  },
  "palette": {
    "sky": "#F1F2E9",
    "fog": "#DDE5D8",
    "farHill": "#C7D4C4",
    "groundLight": "#E0E6D4",
    "groundShade": "#B8C8B1",
    "path": "#F1EEE5",
    "pathShade": "#DEDCCB",
    "branch": "#637B63",
    "leaf": "#84977B",
    "leafLight": "#A5B39B",
    "grass": "#718B73",
    "stone": "#A4B4A3",
    "stoneLight": "#C3CBB9",
    "stoneShade": "#91A394",
    "water": "#C2D4CA",
    "ink": "#263D30"
  },
  "composition": {
    "maxVisibleDetourControls": 1,
    "desktopMaxArticles": 6,
    "mobileMaxArticles": 4,
    "controlTargetPx": 44,
    "materialLinePx": [
      0.45,
      0.9
    ]
  },
  "review": {
    "widths": [
      390,
      768,
      1440
    ],
    "gazeDeg": [
      -60,
      -30,
      0,
      30,
      60
    ],
    "seedCount": 100,
    "reviewSeconds": [
      5,
      30,
      180,
      600
    ]
  }
};
const L=LANDSCAPE_SPEC;
export const WALK_SPEC = {...WALK_WORLD_SPEC,...WALK_FLOW_SPEC,...L.topology,...L.camera,...L.composition,visibleDepth:L.camera.farPlane,articleNoticeDistance:L.visibility.articleNoticeDistance,articleRevealDistance:L.visibility.articleRevealDistance,detourOfferDistance:L.topology.entryApproach};
