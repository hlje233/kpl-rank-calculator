const embeddedData = {
      teams: [
        {name: "AG", group: "3"},
        {name: "JDG", group: "1"},
        {name: "TTG", group: "1"},
        {name: "TES.A", group: "1"},
        {name: "SYG", group: "1"},
        {name: "WE", group: "1"},
        {name: "DRG", group: "1"},
        {name: "WB", group: "2"},
        {name: "LGD.NBW", group: "2"},
        {name: "EDG.M", group: "2"},
        {name: "eStarPro", group: "2"},
        {name: "Hero", group: "2"},
        {name: "RNG.M", group: "2"},
        {name: "KSG", group: "3"},
        {name: "Wolf", group: "3"},
        {name: "DYG", group: "3"},
        {name: "RW", group: "3"},
        {name: "WST", group: "3"}
      ],
      played: [
        {a: "DRG", b: "TTG", scoreA: 1, scoreB: 3},
        {a: "WB", b: "eStarPro", scoreA: 3, scoreB: 0},
        {a: "Wolf", b: "KSG", scoreA: 0, scoreB: 3},
        {a: "WST", b: "RW", scoreA: 3, scoreB: 2},
        {a: "WE", b: "TES.A", scoreA: 1, scoreB: 3},
        {a: "LGD.NBW", b: "RNG.M", scoreA: 3, scoreB: 2},
        {a: "WB", b: "EDG.M", scoreA: 3, scoreB: 0},
        {a: "JDG", b: "SYG", scoreA: 3, scoreB: 1},
        {a: "AG", b: "KSG", scoreA: 3, scoreB: 1},
        {a: "LGD.NBW", b: "Hero", scoreA: 3, scoreB: 2},
        {a: "WE", b: "TTG", scoreA: 0, scoreB: 3},
        {a: "Wolf", b: "DYG", scoreA: 3, scoreB: 1},
        {a: "RNG.M", b: "eStarPro", scoreA: 1, scoreB: 3},
        {a: "JDG", b: "TES.A", scoreA: 3, scoreB: 2},
        {a: "AG", b: "WST", scoreA: 3, scoreB: 1},
        {a: "TES.A", b: "SYG", scoreA: 2, scoreB: 3},
        {a: "WE", b: "DRG", scoreA: 3, scoreB: 1},
        {a: "RW", b: "KSG", scoreA: 0, scoreB: 3},
        {a: "WB", b: "RNG.M", scoreA: 3, scoreB: 0},
        {a: "WST", b: "DYG", scoreA: 0, scoreB: 3},
        {a: "LGD.NBW", b: "eStarPro", scoreA: 3, scoreB: 0},
        {a: "DRG", b: "TES.A", scoreA: 0, scoreB: 3},
        {a: "Hero", b: "EDG.M", scoreA: 2, scoreB: 3},
        {a: "JDG", b: "TTG", scoreA: 3, scoreB: 2},
        {a: "WE", b: "SYG", scoreA: 2, scoreB: 3},
        {a: "KSG", b: "DYG", scoreA: 3, scoreB: 1},
        {a: "AG", b: "RW", scoreA: 0, scoreB: 3}
      ]
    };

    const LOCAL_DRAFT_KEY = "kpl-rank-calculator-data";
    const AUTO_DATA_FILE = "kpl_data.json";
    const MAX_EXACT_PENDING_MATCHES = 8;
    const MONTE_CARLO_SAMPLES = 50000;

    let data = null;
    let fileHandle = null;
    let activeGroup = null;
    let activeRound2Group = "S";
    let activeViewName = "round1Results";
    let activeImpactMatch = "";
    let activeImpactMetric = "top2";
    let activeRound2ImpactMatch = "";
    let activeRound2ImpactMetric = "bottom2";
    let activeTeamView = {stage: "", teamName: "", targetKey: ""};
    let latestResults = new Map();
    let latestRound2Results = new Map();
    let stageResultsCache = new Map();
    let groupResultCache = new Map();
    let scenarioCache = new Map();
    let scenarioSummaryCache = new Map();
    let pendingExportImage = null;
    let hasUnsavedFileChanges = false;
    let editingTeamIndex = -1;
    let editingMatchIndex = -1;
    let editingRound2MatchIndex = -1;

    const el = (id) => document.getElementById(id);
