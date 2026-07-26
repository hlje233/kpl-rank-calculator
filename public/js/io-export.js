    async function openJsonFile() {
      try {
        if ("showOpenFilePicker" in window) {
          const [handle] = await window.showOpenFilePicker({
            types: [{description: "JSON", accept: {"application/json": [".json"]}}],
            multiple: false
          });
          fileHandle = handle;
          const file = await handle.getFile();
          data = normalizeData(JSON.parse(await file.text()));
          editingTeamIndex = -1;
          editingMatchIndex = -1;
          editingRound2MatchIndex = -1;
          clearCalculationCaches();
        } else {
          el("fileInput").click();
          return;
        }
        hasUnsavedFileChanges = false;
        saveLocalDraft();
        calculate();
      } catch (error) {
        if (error.name !== "AbortError") alert(error.message);
      }
    }

    async function saveJsonFile() {
      const text = JSON.stringify(serializeData(), null, 2);
      try {
        const response = await fetch("/api/data", {
          method: "POST",
          headers: {"Content-Type": "application/json"},
          body: text
        });
        if (response.ok) {
          const result = await response.json();
          hasUnsavedFileChanges = false;
          saveLocalDraft();
          alert(result.backup
            ? `已保存到 data/kpl_data.json。\n已自动备份：data/backups/${result.backup}`
            : "已保存到 data/kpl_data.json。");
          return;
        }
      } catch (error) {
        console.warn("Failed to save via local server", error);
      }

      try {
        if (fileHandle && "createWritable" in fileHandle) {
          const writable = await fileHandle.createWritable();
          await writable.write(text);
          await writable.close();
          hasUnsavedFileChanges = false;
          saveLocalDraft();
          alert("已保存到打开的 JSON 文件。");
          return;
        }
        downloadJson();
      } catch (error) {
        alert(error.message);
      }
    }

    function downloadJson() {
      const blob = new Blob([JSON.stringify(serializeData(), null, 2)], {type: "application/json"});
      const url = URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = url;
      link.download = "kpl_data.json";
      link.click();
      URL.revokeObjectURL(url);
      hasUnsavedFileChanges = false;
      saveLocalDraft();
    }

    function exportSelectedImage() {
      const isRound2 = activeViewName.startsWith("round2");
      const type = el(isRound2 ? "round2ExportImageType" : "round1ExportImageType").value;
      const roundText = isRound2 ? "第二轮" : "第一轮";
      const builders = {
        standings: () => ({
          title: `${roundText}当前积分榜`,
          filename: isRound2 ? `kpl_round2_standings_${exportDateStamp()}.png` : `kpl_round1_standings_${exportDateStamp()}.png`,
          tables: isRound2 ? buildRound2StandingsExportTables() : buildRound1StandingsExportTables()
        }),
        probability: () => ({
          title: `${roundText}结果概率`,
          filename: isRound2 ? `kpl_round2_probability_${exportDateStamp()}.png` : `kpl_round1_probability_${exportDateStamp()}.png`,
          tables: isRound2 ? buildRound2ExportTables() : buildRound1ExportTables()
        }),
        impact: () => ({
          title: impactExportTitle(isRound2) || `${roundText}单场赛果影响预览`,
          filename: isRound2
            ? `kpl_round2_impact${impactFilenameSuffix(true)}.png`
            : `kpl_round1_impact${impactFilenameSuffix(false)}.png`,
          tables: isRound2 ? buildRound2ImpactExportTables() : buildRound1ImpactExportTables()
        })
      };
      const exportData = builders[type] ? builders[type]() : builders.probability();
      const tables = exportData.tables;
      if (!tables.length) {
        alert("暂无可导出的图片内容。");
        return;
      }
      drawExportImage(exportData.title, tables, exportData.filename);
    }

    function exportDateStamp() {
      const now = new Date();
      const year = now.getFullYear();
      const month = String(now.getMonth() + 1).padStart(2, "0");
      const day = String(now.getDate()).padStart(2, "0");
      return `${year}-${month}-${day}`;
    }

    function safeFilenamePart(value) {
      return String(value).trim().replace(/[\\/:*?"<>|]+/g, "_").replace(/\s+/g, "_");
    }

    function impactFilenameSuffix(isRound2) {
      const result = isRound2
        ? (activeRound2Group ? latestRound2Results.get(activeRound2Group) : null)
        : (activeGroup ? latestResults.get(activeGroup) : null);
      if (!result || !result.pending.length) return "";
      const activeKey = isRound2 ? activeRound2ImpactMatch : activeImpactMatch;
      const selectedMatch = result.pending.find((match) => impactMatchKey(match) === activeKey) || result.pending[0];
      return `_${safeFilenamePart(data.teams[selectedMatch.a].name)}_vs_${safeFilenamePart(data.teams[selectedMatch.b].name)}`;
    }

    function impactExportTitle(isRound2) {
      const result = isRound2
        ? (activeRound2Group ? latestRound2Results.get(activeRound2Group) : null)
        : (activeGroup ? latestResults.get(activeGroup) : null);
      if (!result || !result.pending.length) return "";
      const activeKey = isRound2 ? activeRound2ImpactMatch : activeImpactMatch;
      const selectedMatch = result.pending.find((match) => impactMatchKey(match) === activeKey) || result.pending[0];
      return `${impactMatchLabel(selectedMatch)} 赛果影响预览`;
    }

    function standingRows(teamIds, state) {
      const rows = [];
      let rank = 1;
      rankGroup(teamIds, state).forEach((bucket) => {
        bucket.forEach((team) => {
          const record = state.records[team];
          const diff = record.gw - record.gl;
          rows.push([
            bucket.length > 1 ? `#${rank} 并列` : `#${rank}`,
            data.teams[team].name,
            `${record.mw}-${record.ml}`,
            `${record.gw}-${record.gl}`,
            `${diff > 0 ? "+" : ""}${diff}`
          ]);
        });
        rank += bucket.length;
      });
      return rows;
    }

    function buildRound1StandingsExportTables() {
      return [...latestResults.entries()].map(([groupName, result]) => ({
        title: `${groupName}组`,
        headers: ["排名", "队伍", "大场", "小局", "净胜局"],
        rows: standingRows(result.teamIds, result.base),
        firstColWidth: 88,
        colWidth: 112
      }));
    }

    function buildRound2StandingsExportTables() {
      return [...latestRound2Results.entries()].map(([groupName, result]) => ({
        title: `${groupName}组`,
        headers: ["排名", "队伍", "大场", "小局", "净胜局"],
        rows: standingRows(result.teamIds, result.base),
        firstColWidth: 88,
        colWidth: 112
      }));
    }

    function buildRound1ExportTables() {
      return [...latestResults.entries()].map(([groupName, result]) => {
        const groupSize = result.teamIds.length;
        const headers = ["队伍"];
        for (let r = 1; r <= groupSize; r += 1) headers.push(String(r));
        headers.push("加赛", "S组", "S/A组", "A组");
        const rows = orderedTeamsByCurrentRank(result.teamIds, result.base).map((team) => {
          const row = [data.teams[team].name];
          for (let r = 1; r <= groupSize; r += 1) row.push(formatPercent(result.rankProb[team][r], result.total));
          row.push(formatPercent(result.tiebreak[team], result.total));
          row.push(formatPercent(result.top2[team], result.total));
          row.push(formatPercent(result.top4[team], result.total));
          row.push(formatPercent(result.aGroup[team], result.total));
          return row;
        });
        return {title: `${groupName}组`, headers, rows};
      });
    }

    function buildRound2ExportTables() {
      return [...latestRound2Results.entries()].map(([groupName, result]) => {
        const groupSize = result.teamIds.length;
        const headers = ["队伍"];
        for (let r = 1; r <= groupSize; r += 1) headers.push(String(r));
        headers.push("加赛");
        if (groupName === "S") headers.push("第三轮S组", "S/A卡位赛");
        else if (groupName === "A") headers.push("S/A卡位赛", "第三轮A组", "A/B卡位赛");
        else headers.push("A/B卡位赛", "淘汰");
        const rows = orderedTeamsByCurrentRank(result.teamIds, result.base).map((team) => {
          const row = [data.teams[team].name];
          for (let r = 1; r <= groupSize; r += 1) row.push(formatPercent(result.rankProb[team][r], result.total));
          row.push(formatPercent(result.tiebreak[team], result.total));
          if (groupName === "A") {
            row.push(formatPercent(result.top2[team], result.total));
            row.push(formatPercent(result.aGroup[team], result.total));
            row.push(formatPercent(result.bottom2[team], result.total));
          } else if (groupName === "S") {
            row.push(formatPercent(result.top4[team], result.total));
            row.push(formatPercent(result.bottom2[team], result.total));
          } else {
            row.push(formatPercent(result.top2[team], result.total));
            row.push(formatPercent(result.eliminated[team], result.total));
          }
          return row;
        });
        return {title: `${groupName}组`, headers, rows};
      });
    }

    function buildRound1ImpactExportTables() {
      const result = activeGroup ? latestResults.get(activeGroup) : null;
      if (!result || result.skipped || !result.pending.length) return [];
      const selectedMatch = result.pending.find((match) => impactMatchKey(match) === activeImpactMatch) || result.pending[0];
      const orderedTeams = orderedTeamsByCurrentRank(result.teamIds, result.base);
      const lockEvents = [];
      const scoreResults = possibleScores(selectedMatch.bo).map(([winA, winB]) => {
        const hypothetical = calculateStageResults(buildGroups(), hypotheticalPlayedWith(selectedMatch, winA, winB));
        const nextResult = hypothetical.results.get(activeGroup);
        if (!nextResult || nextResult.skipped) return null;
        const scoreLabel = impactScoreLabel(selectedMatch, winA, winB);
        lockEvents.push(...round1LockStatements({winA, winB}, result, nextResult, orderedTeams));
        return {scoreLabel, nextResult};
      }).filter(Boolean);

      const buildMetricRows = (metric) => scoreResults.map(({scoreLabel, nextResult}) => {
        const row = [scoreLabel];
        orderedTeams.forEach((team) => {
          const before = probabilityFraction(metricValue(result, metric, team), result.total);
          const after = probabilityFraction(metricValue(nextResult, metric, team), nextResult.total);
          row.push(`${formatPercent(metricValue(nextResult, metric, team), nextResult.total)} (${formatDelta(after - before)})`);
        });
        return row;
      });

      const tables = [];
      const statements = formatImpactLockStatements(selectedMatch, lockEvents);
      if (statements.length) {
        tables.push({
          title: "锁定/保底结论",
          headers: ["结论"],
          rows: statements.map((statement) => [statement]),
          firstColWidth: 860,
          colWidth: 120
        });
      }
      [
        {metric: "top2", title: "S组概率变化"},
        {metric: "top4", title: "S/A组概率变化"},
        {metric: "aGroup", title: "A组概率变化"}
      ].forEach(({metric, title}) => {
        tables.push({
          title,
          headers: ["假设赛果", ...orderedTeams.map((team) => data.teams[team].name)],
          rows: buildMetricRows(metric),
          firstColWidth: 180,
          colWidth: 210
        });
      });
      return tables;
    }

    function buildRound2ImpactExportTables() {
      const result = activeRound2Group ? latestRound2Results.get(activeRound2Group) : null;
      if (!result || result.skipped || !result.pending.length) return [];
      const selectedMatch = result.pending.find((match) => impactMatchKey(match) === activeRound2ImpactMatch) || result.pending[0];
      const orderedTeams = orderedTeamsByCurrentRank(result.teamIds, result.base);
      const lockEvents = [];

      const scoreResults = possibleScores(selectedMatch.bo).map(([winA, winB]) => {
        const hypothetical = calculateStageResults(buildRound2Groups(), hypotheticalRound2PlayedWith(selectedMatch, winA, winB));
        const nextResult = hypothetical.results.get(activeRound2Group);
        if (!nextResult || nextResult.skipped) return null;
        lockEvents.push(...round2LockStatements(
          {winA, winB},
          activeRound2Group,
          result,
          nextResult,
          orderedTeams
        ));
        return {scoreLabel: impactScoreLabel(selectedMatch, winA, winB), nextResult};
      }).filter(Boolean);

      const buildMetricRows = (metric) => scoreResults.map(({scoreLabel, nextResult}) => {
        const row = [scoreLabel];
        orderedTeams.forEach((team) => {
          const before = probabilityFraction(metricValue(result, metric, team), result.total);
          const after = probabilityFraction(metricValue(nextResult, metric, team), nextResult.total);
          row.push(`${formatPercent(metricValue(nextResult, metric, team), nextResult.total)} (${formatDelta(after - before)})`);
        });
        return row;
      });

      let metrics;
      if (activeRound2Group === "S") {
        metrics = [
          {metric: "top4", title: "第三轮S组概率变化"},
          {metric: "bottom2", title: "S/A卡位赛概率变化"}
        ];
      } else if (activeRound2Group === "B") {
        metrics = [
          {metric: "top2", title: "A/B卡位赛概率变化"},
          {metric: "eliminated", title: "淘汰概率变化"}
        ];
      } else {
        metrics = [
          {metric: "top2", title: "S/A卡位赛概率变化"},
          {metric: "aGroup", title: "第三轮A组概率变化"},
          {metric: "bottom2", title: "A/B卡位赛概率变化"}
        ];
      }

      const tables = [];
      const statements = formatImpactLockStatements(selectedMatch, lockEvents);
      if (statements.length) {
        tables.push({
          title: "锁定/淘汰结论",
          headers: ["结论"],
          rows: statements.map((statement) => [statement]),
          firstColWidth: 860,
          colWidth: 120
        });
      }
      metrics.forEach(({metric, title}) => tables.push({
        title,
        headers: ["假设赛果", ...orderedTeams.map((team) => data.teams[team].name)],
        rows: buildMetricRows(metric),
        firstColWidth: 180,
        colWidth: 210
      }));
      return tables;
    }

    function drawExportImage(title, tables, filename) {
      const scale = 2;
      const padding = 28;
      const titleHeight = 38;
      const groupTitleHeight = 28;
      const rowHeight = 30;
      const gap = 22;
      const defaultFirstColWidth = 120;
      const defaultColWidth = 112;
      const tableWidths = tables.map((table) => {
        const firstColWidth = table.firstColWidth || defaultFirstColWidth;
        const colWidth = table.colWidth || defaultColWidth;
        return firstColWidth + (table.headers.length - 1) * colWidth;
      });
      const width = Math.max(900, Math.max(...tableWidths) + padding * 2);
      const height = padding * 2 + titleHeight + tables.reduce((sum, table) => {
        return sum + groupTitleHeight + rowHeight * (table.rows.length + 1) + gap;
      }, 0);

      const canvas = document.createElement("canvas");
      canvas.width = width * scale;
      canvas.height = height * scale;
      canvas.style.width = `${width}px`;
      canvas.style.height = `${height}px`;
      const ctx = canvas.getContext("2d");
      ctx.scale(scale, scale);
      ctx.fillStyle = "#ffffff";
      ctx.fillRect(0, 0, width, height);
      ctx.fillStyle = "#17202f";
      ctx.font = "700 22px Microsoft YaHei, Segoe UI, Arial";
      ctx.textBaseline = "middle";
      ctx.textAlign = "left";
      ctx.fillText(title, padding, padding + 12);

      let y = padding + titleHeight;
      tables.forEach((table) => {
        const firstColWidth = table.firstColWidth || defaultFirstColWidth;
        const colWidth = table.colWidth || defaultColWidth;
        const tableWidth = firstColWidth + (table.headers.length - 1) * colWidth;
        ctx.fillStyle = "#17202f";
        ctx.font = "700 18px Microsoft YaHei, Segoe UI, Arial";
        ctx.textAlign = "left";
        ctx.fillText(table.title, padding, y + 12);
        y += groupTitleHeight;

        drawTableRow(ctx, table.headers, padding, y, firstColWidth, colWidth, rowHeight, true, tableWidth);
        y += rowHeight;
        table.rows.forEach((row, index) => {
          drawTableRow(ctx, row, padding, y, firstColWidth, colWidth, rowHeight, false, tableWidth, index);
          y += rowHeight;
        });
        y += gap;
      });

      showExportPreview(canvas.toDataURL("image/png"), filename);
    }

    function showExportPreview(dataUrl, filename) {
      pendingExportImage = {dataUrl, filename};
      el("exportPreviewFilename").textContent = `文件名：${filename}`;
      el("exportPreviewImage").src = dataUrl;
      el("exportPreviewModal").classList.remove("hidden");
      document.body.classList.add("modal-open");
    }

    function closeExportPreview() {
      pendingExportImage = null;
      el("exportPreviewImage").removeAttribute("src");
      el("exportPreviewModal").classList.add("hidden");
      document.body.classList.remove("modal-open");
    }

    function confirmExportPreview() {
      if (!pendingExportImage) return;
      const link = document.createElement("a");
      link.href = pendingExportImage.dataUrl;
      link.download = pendingExportImage.filename;
      link.click();
      closeExportPreview();
    }

    function drawTableRow(ctx, cells, x, y, firstColWidth, colWidth, rowHeight, isHeader, tableWidth, index = 0) {
      ctx.fillStyle = isHeader ? "#f0f3f7" : (index % 2 ? "#fbfcfd" : "#ffffff");
      ctx.fillRect(x, y, tableWidth, rowHeight);
      ctx.strokeStyle = "#d8dde6";
      ctx.strokeRect(x, y, tableWidth, rowHeight);
      ctx.font = `${isHeader ? "700" : "400"} 14px Microsoft YaHei, Segoe UI, Arial`;
      ctx.textBaseline = "middle";
      cells.forEach((cell, col) => {
        const cellX = x + (col === 0 ? 0 : firstColWidth + (col - 1) * colWidth);
        const width = col === 0 ? firstColWidth : colWidth;
        ctx.strokeStyle = "#d8dde6";
        ctx.strokeRect(cellX, y, width, rowHeight);
        ctx.fillStyle = "#17202f";
        ctx.textAlign = col === 0 ? "left" : "right";
        const textX = col === 0 ? cellX + 10 : cellX + width - 10;
        drawCellText(ctx, String(cell), textX, y + rowHeight / 2, col === 0 ? "left" : "right", isHeader);
      });
    }

    function drawCellText(ctx, text, x, y, align, isHeader) {
      const match = !isHeader && text.match(/^(.+?)\s+\(([+-][^)]+)\)$/);
      if (!match || align !== "right") {
        ctx.fillStyle = "#17202f";
        ctx.textAlign = align;
        ctx.fillText(text, x, y);
        return;
      }

      const main = match[1];
      const delta = `(${match[2]})`;
      const deltaWidth = ctx.measureText(delta).width;
      ctx.textAlign = "right";
      ctx.fillStyle = match[2].startsWith("+") ? "#1f7a4d" : "#a33a36";
      ctx.fillText(delta, x, y);
      ctx.fillStyle = "#17202f";
      ctx.fillText(main, x - deltaWidth - 4, y);
    }
