    function clone(value) {
      return JSON.parse(JSON.stringify(value));
    }

    function loadLocalDraft() {
      try {
        const raw = localStorage.getItem(LOCAL_DRAFT_KEY);
        return raw ? normalizeData(JSON.parse(raw)) : null;
      } catch (error) {
        console.warn("Failed to load local draft", error);
        return null;
      }
    }

    function saveLocalDraft() {
      try {
        localStorage.setItem(LOCAL_DRAFT_KEY, JSON.stringify(serializeData()));
      } catch (error) {
        console.warn("Failed to save local draft", error);
      }
    }

    function markChanged() {
      hasUnsavedFileChanges = true;
      clearCalculationCaches();
      saveLocalDraft();
    }

    function hasUsableData(value) {
      return value && Array.isArray(value.teams) && value.teams.length > 0;
    }

    async function loadJsonFromCurrentDirectory() {
      try {
        const apiResponse = await fetch("/api/data", {cache: "no-store"});
        if (apiResponse.ok) return normalizeData(await apiResponse.json());
      } catch (error) {
        console.warn("Failed to auto-load via local server", error);
      }

      try {
        const response = await fetch(AUTO_DATA_FILE, {cache: "no-store"});
        if (!response.ok) return null;
        return normalizeData(await response.json());
      } catch (error) {
        console.warn("Failed to auto-load kpl_data.json", error);
        return null;
      }
    }

    async function initializeData() {
      const fileData = await loadJsonFromCurrentDirectory();
      if (hasUsableData(fileData)) {
        data = fileData;
        hasUnsavedFileChanges = false;
        clearCalculationCaches();
        saveLocalDraft();
      } else {
        const draft = loadLocalDraft();
        if (hasUsableData(draft)) {
          data = draft;
          hasUnsavedFileChanges = true;
          clearCalculationCaches();
        } else {
          data = normalizeData(embeddedData);
          hasUnsavedFileChanges = false;
          clearCalculationCaches();
          saveLocalDraft();
        }
      }
      calculate();
    }

    function buildIds() {
      const ids = new Map();
      data.teams.forEach((team, index) => ids.set(team.name, index));
      return ids;
    }

    function buildGroups() {
      const groups = new Map();
      data.teams.forEach((team, index) => {
        if (!groups.has(team.group)) groups.set(team.group, []);
        groups.get(team.group).push(index);
      });
      return new Map([...groups.entries()].sort(([a], [b]) => String(a).localeCompare(String(b), "zh-CN")));
    }
