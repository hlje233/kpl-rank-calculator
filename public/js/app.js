    function setActiveView(viewName) {
      activeViewName = viewName;
      const views = {
        round1Results: "showRound1Results",
        round1Editor: "showRound1Editor",
        round1Schedule: "showRound1Schedule",
        round2Results: "showRound2Results",
        round2Editor: "showRound2Editor",
        round2Schedule: "showRound2Schedule"
      };
      const isRound2 = viewName.startsWith("round2");
      el("round1Stage").classList.toggle("hidden", isRound2);
      el("round2Stage").classList.toggle("hidden", !isRound2);
      el("showRound1").classList.toggle("active", !isRound2);
      el("showRound2").classList.toggle("active", isRound2);
      el("round1StatsSummary").classList.toggle("hidden", viewName === "round1Schedule");
      el("round1TodaySummary").classList.toggle("hidden", viewName !== "round1Schedule");
      el("round2StatsSummary").classList.toggle("hidden", viewName === "round2Schedule");
      el("round2TodaySummary").classList.toggle("hidden", viewName !== "round2Schedule");
      Object.keys(views).forEach((name) => {
        el(`${name}View`).classList.toggle("hidden", name !== viewName);
        el(views[name]).classList.toggle("active", name === viewName);
      });
    }

    el("showRound1").addEventListener("click", () => {
      setActiveView(activeViewName.startsWith("round1") ? activeViewName : "round1Results");
    });
    el("showRound2").addEventListener("click", () => {
      setActiveView(activeViewName.startsWith("round2") ? activeViewName : "round2Results");
    });
    el("showRound1Results").addEventListener("click", () => setActiveView("round1Results"));
    el("showRound1Editor").addEventListener("click", () => setActiveView("round1Editor"));
    el("showRound1Schedule").addEventListener("click", () => setActiveView("round1Schedule"));
    el("showRound2Results").addEventListener("click", () => setActiveView("round2Results"));
    el("showRound2Editor").addEventListener("click", () => setActiveView("round2Editor"));
    el("showRound2Schedule").addEventListener("click", () => setActiveView("round2Schedule"));
    el("addTeam").addEventListener("click", addTeam);
    el("addResult").addEventListener("click", addResult);
    el("addRound2Result").addEventListener("click", addRound2Result);
    el("resultA").addEventListener("change", renderTeamSelects);
    el("round2ResultA").addEventListener("change", renderRound2Selects);
    el("round1ScheduleA").addEventListener("change", () => renderScheduleSelects("round1"));
    el("round2ScheduleA").addEventListener("change", () => renderScheduleSelects("round2"));
    el("addRound1Schedule").addEventListener("click", () => addScheduleMatch("round1"));
    el("addRound2Schedule").addEventListener("click", () => addScheduleMatch("round2"));
    el("cancelTeamEdit").addEventListener("click", clearTeamEdit);
    el("cancelResultEdit").addEventListener("click", clearResultEdit);
    el("cancelRound2ResultEdit").addEventListener("click", clearRound2ResultEdit);
    el("teamsList").addEventListener("click", (event) => {
      const button = event.target.closest("button[data-action]");
      if (!button) return;
      const index = Number(button.dataset.index);
      if (button.dataset.action === "edit-team") startTeamEdit(index);
      if (button.dataset.action === "delete-team") deleteTeam(index);
    });
    el("matchesList").addEventListener("click", (event) => {
      const button = event.target.closest("button[data-action]");
      if (!button) return;
      const index = Number(button.dataset.index);
      if (button.dataset.action === "edit-result") startResultEdit(index);
      if (button.dataset.action === "delete-result") deleteResult(index);
    });
    el("standings").addEventListener("click", (event) => {
      const button = event.target.closest(".team-link");
      if (!button) return;
      openTeamView(button.dataset.teamViewStage, button.dataset.teamName);
    });
    el("round2Standings").addEventListener("click", (event) => {
      const button = event.target.closest(".team-link");
      if (!button) return;
      openTeamView(button.dataset.teamViewStage, button.dataset.teamName);
    });
    el("round2MatchesList").addEventListener("click", (event) => {
      const button = event.target.closest("button[data-action]");
      if (!button) return;
      const index = Number(button.dataset.index);
      if (button.dataset.action === "edit-round2-result") startRound2ResultEdit(index);
      if (button.dataset.action === "delete-round2-result") deleteRound2Result(index);
    });
    el("round1ScheduleList").addEventListener("click", (event) => {
      const button = event.target.closest("button[data-schedule-action]");
      if (!button) return;
      const index = Number(button.dataset.index);
      if (button.dataset.scheduleAction === "save-score") saveScheduleScore("round1", index);
      if (button.dataset.scheduleAction === "delete") deleteScheduleMatch("round1", index);
    });
    el("round2ScheduleList").addEventListener("click", (event) => {
      const button = event.target.closest("button[data-schedule-action]");
      if (!button) return;
      const index = Number(button.dataset.index);
      if (button.dataset.scheduleAction === "save-score") saveScheduleScore("round2", index);
      if (button.dataset.scheduleAction === "delete") deleteScheduleMatch("round2", index);
    });
    el("tables").addEventListener("click", handleProbabilityClick);
    el("round2Tables").addEventListener("click", handleProbabilityClick);
    el("closeScenarioModal").addEventListener("click", closeScenarioModal);
    el("scenarioModal").addEventListener("click", (event) => {
      if (event.target === el("scenarioModal")) closeScenarioModal();
    });
    el("cancelExportPreview").addEventListener("click", closeExportPreview);
    el("confirmExportPreview").addEventListener("click", confirmExportPreview);
    el("exportPreviewModal").addEventListener("click", (event) => {
      if (event.target === el("exportPreviewModal")) closeExportPreview();
    });
    el("closeTeamView").addEventListener("click", closeTeamView);
    el("teamViewDrawer").addEventListener("click", (event) => {
      if (event.target === el("teamViewDrawer")) closeTeamView();
      const targetSelect = event.target.closest("#teamViewTarget");
      if (targetSelect) return;
      const showAll = event.target.closest("#teamViewShowAll");
      if (showAll) showTeamViewScenarios();
    });
    el("teamViewDrawer").addEventListener("change", (event) => {
      if (event.target.id !== "teamViewTarget") return;
      activeTeamView.targetKey = event.target.value;
      renderTeamView();
    });
    el("round1Recalc").addEventListener("click", calculate);
    el("round2Recalc").addEventListener("click", calculate);
    el("openFile").addEventListener("click", openJsonFile);
    el("saveFile").addEventListener("click", saveJsonFile);
    el("downloadJson").addEventListener("click", downloadJson);
    el("round1ExportImage").addEventListener("click", () => {
      if (!activeViewName.startsWith("round1")) setActiveView("round1Results");
      exportSelectedImage();
    });
    el("round2ExportImage").addEventListener("click", () => {
      if (!activeViewName.startsWith("round2")) setActiveView("round2Results");
      exportSelectedImage();
    });
    el("fileInput").addEventListener("change", async (event) => {
      const file = event.target.files[0];
      if (!file) return;
      data = normalizeData(JSON.parse(await file.text()));
      fileHandle = null;
      editingTeamIndex = -1;
      editingMatchIndex = -1;
      editingRound2MatchIndex = -1;
      clearCalculationCaches();
      hasUnsavedFileChanges = false;
      saveLocalDraft();
      calculate();
    });

    window.addEventListener("beforeunload", (event) => {
      if (!hasUnsavedFileChanges) return;
      event.preventDefault();
      event.returnValue = "";
    });
    window.addEventListener("keydown", (event) => {
      if (event.key === "Escape" && !el("scenarioModal").classList.contains("hidden")) closeScenarioModal();
      if (event.key === "Escape" && !el("exportPreviewModal").classList.contains("hidden")) closeExportPreview();
      if (event.key === "Escape" && !el("teamViewDrawer").classList.contains("hidden")) closeTeamView();
    });

    data = normalizeData(embeddedData);
    initializeData();
