// VDS 0.13.0, 33f875c85598138c511b1e62dc4da787bb5f3327; generated from motion.wanderingWorld + wanderingFlow.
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
export const WALK_SPEC = {...WALK_WORLD_SPEC,...WALK_FLOW_SPEC};
