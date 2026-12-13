// VDS 0.18.0 101a5d5dbc913a01ae7dd6bc9c8078f366e0fb8b
export const SPATIAL_SPEC={
  "scope": "interface.contemplative.shoreline.spatial-coherence",
  "extends": "motion.shorelineLiminal + motion.shorelineBottle",
  "horizonRatio": -0.16,
  "depthPerNormalUnit": 1.25,
  "entryCenterRatio": -0.045,
  "bottleLength": {
    "widthRatio": 0.2,
    "heightRatio": 0.18
  },
  "offshore": {
    "crestCount": 7,
    "spacing": 0.9,
    "periodSeconds": 20.7,
    "nearEnd": -0.065,
    "farFadeStart": 5.8,
    "farFadeEnd": 7
  },
  "drift": {
    "approachFloor": 0.24,
    "waveCouplingDepth": 0.26
  },
  "review": {
    "widths": [
      390,
      768,
      1440
    ],
    "seedCount": 100,
    "offscreenEntrance": true,
    "manualSpatialReview": true
  }
};
