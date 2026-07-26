    function render(groups, pending, state, round2Groups, round2Pending, round2State) {
      const round2TeamCount = [...round2Groups.values()].reduce((sum, teamIds) => sum + teamIds.length, 0);
      el("statRound1Teams").textContent = data.teams.length;
      el("statRound1Played").textContent = data.played.length;
      el("statRound1Pending").textContent = pending.length;
      el("statRound2Teams").textContent = round2TeamCount;
      el("statRound2Played").textContent = data.round2.played.length;
      el("statRound2Pending").textContent = round2Pending.length;
      renderTodayScheduleSummary("round1");
      renderTodayScheduleSummary("round2");
      el("teamCount").textContent = `${data.teams.length} 支`;
      el("playedCount").textContent = `${data.played.length} 场`;

      const groupNames = [...groups.keys()];
      if (!activeGroup || !groups.has(activeGroup)) activeGroup = groupNames[0] || null;

      el("groupTabs").innerHTML = groupNames.map((name) =>
        `<button class="${name === activeGroup ? "active" : ""}" data-group="${escapeHtml(name)}">${escapeHtml(name)}</button>`
      ).join("");
      document.querySelectorAll("#groupTabs button").forEach((button) => {
        button.addEventListener("click", () => {
          activeGroup = button.dataset.group;
          calculate();
        });
      });

      renderDataLists();
      renderStandings(groups, state);
      renderTeamSelects();
      renderSchedule("round1");
      renderEditState();
      renderTable(state);
      renderRound1ImpactPreview(groups);
      renderRound2(round2Groups, round2Pending, round2State);
    }

    function renderDataLists() {
      el("teamsList").innerHTML = data.teams.map((team, index) => `
        <div class="list-row">
          <div class="list-main">
            <strong>${escapeHtml(team.name)}</strong>
            <span>${escapeHtml(team.group)} 组</span>
          </div>
          <div class="row-actions">
            <button type="button" data-action="edit-team" data-index="${index}">编辑</button>
            <button type="button" class="danger" data-action="delete-team" data-index="${index}">删除</button>
          </div>
        </div>
      `).join("");

      el("matchesList").innerHTML = data.played.map((match, index) => `
        <div class="list-row">
          <div class="list-main">
            <strong>${escapeHtml(match.a)} ${match.scoreA}:${match.scoreB} ${escapeHtml(match.b)}</strong>
            <span>已记录</span>
          </div>
          <div class="row-actions">
            <button type="button" data-action="edit-result" data-index="${index}">编辑</button>
            <button type="button" class="danger" data-action="delete-result" data-index="${index}">删除</button>
          </div>
        </div>
      `).join("");
    }

    function renderStandings(groups, state) {
      const sections = [];
      groups.forEach((teamIds, groupName) => {
        const rows = [];
        const ranked = rankGroup(teamIds, state);
        let rank = 1;
        ranked.forEach((bucket) => {
          bucket.forEach((team) => {
            const record = state.records[team];
            const diff = record.gw - record.gl;
            rows.push(`
              <tr>
                <td>#${rank}</td>
                <td><button type="button" class="team-link" data-team-view-stage="round1" data-team-name="${escapeHtml(data.teams[team].name)}">${escapeHtml(data.teams[team].name)}</button>${bucket.length > 1 ? '<span class="tie-mark">并列</span>' : ''}</td>
                <td>${record.mw}-${record.ml}</td>
                <td>${record.gw}-${record.gl}</td>
                <td>${diff > 0 ? '+' : ''}${diff}</td>
              </tr>
            `);
          });
          rank += bucket.length;
        });

        sections.push(`
          <div class="standing-block">
            <h3>${escapeHtml(groupName)} 组</h3>
            <div class="table-wrap compact">
              <table>
                <thead>
                  <tr>
                    <th>排名</th>
                    <th>队伍</th>
                    <th>大场</th>
                    <th>小局</th>
                    <th>净胜局</th>
                  </tr>
                </thead>
                <tbody>${rows.join("")}</tbody>
              </table>
            </div>
          </div>
        `);
      });

      el("standings").innerHTML = `<div class="standings-grid">${sections.join("")}</div>`;
    }

    function renderTable(state) {
      if (!activeGroup || !latestResults.has(activeGroup)) {
        el("tables").innerHTML = `<div class="section-body"><div class="message warn">暂无分组数据</div></div>`;
        return;
      }

      const result = latestResults.get(activeGroup);
      const resultMessage = result.skipped
        ? `未赛 ${result.pending.length} 场，超过精确枚举上限 ${MAX_EXACT_PENDING_MATCHES} 场，暂不计算概率`
        : `模拟结果 ${result.total} 种，自动推导未赛 ${result.pending.length} 场`;
      const groupSize = result.teamIds.length;
      const headers = ["队伍"];
      for (let r = 1; r <= groupSize; r += 1) headers.push(`#${r}`);
      headers.push("加赛", "S组", "S/A组", "A组");

      const body = orderedTeamsByCurrentRank(result.teamIds, result.base).map((team) => {
        const cells = [`<td><strong>${escapeHtml(data.teams[team].name)}</strong></td>`];
        for (let r = 1; r <= groupSize; r += 1) {
          cells.push(probabilityCell("round1", activeGroup, team, "rank", result.rankProb[team][r], result.total, r));
        }
        cells.push(probabilityCell("round1", activeGroup, team, "tiebreak", result.tiebreak[team], result.total));
        cells.push(probabilityCell("round1", activeGroup, team, "top2", result.top2[team], result.total));
        cells.push(probabilityCell("round1", activeGroup, team, "top4", result.top4[team], result.total));
        cells.push(probabilityCell("round1", activeGroup, team, "aGroup", result.aGroup[team], result.total));
        return `<tr>${cells.join("")}</tr>`;
      }).join("");

      el("tables").innerHTML = `
        <div class="section-body">
          <div class="message ${result.skipped ? "warn" : ""}">${escapeHtml(resultMessage)}</div>
        </div>
        <div class="table-wrap">
          <table>
            <thead><tr>${headers.map((head) => `<th>${head}</th>`).join("")}</tr></thead>
            <tbody>${body}</tbody>
          </table>
        </div>
      `;
    }

    function impactMetricOptions() {
      return [
        {key: "top2", label: "S组"},
        {key: "top4", label: "S/A组"},
        {key: "aGroup", label: "A组"},
        {key: "tiebreak", label: "加赛"}
      ];
    }

    function metricValue(result, metric, team) {
      const values = result[metric];
      return values ? values[team] : 0;
    }

    function probabilityFraction(value, total) {
      return total ? value / total : 0;
    }

    function formatDelta(delta) {
      let text = Math.abs(delta * 100).toFixed(4);
      text = text.replace(/0+$/, "").replace(/\.$/, "");
      if (text === "0") return "0";
      return `${delta > 0 ? "+" : "-"}${text}`;
    }

    function impactMatchKey(match) {
      return pairKey(match.a, match.b);
    }

    function impactMatchLabel(match) {
      return `${data.teams[match.a].name} vs ${data.teams[match.b].name}`;
    }

    function hypotheticalPlayedWith(match, winA, winB) {
      return [
        ...data.round1.played,
        {
          a: data.teams[match.a].name,
          b: data.teams[match.b].name,
          scoreA: winA,
          scoreB: winB
        }
      ];
    }

    function round2ImpactMetricOptions(groupName) {
      if (groupName === "S") return [
        {key: "top4", label: "第三轮S组"},
        {key: "bottom2", label: "S/A卡位赛"},
        {key: "tiebreak", label: "加赛"}
      ];
      if (groupName === "B") return [
        {key: "top2", label: "A/B卡位赛"},
        {key: "eliminated", label: "淘汰"},
        {key: "tiebreak", label: "加赛"}
      ];
      return [
        {key: "top2", label: "S/A卡位赛"},
        {key: "aGroup", label: "第三轮A组"},
        {key: "bottom2", label: "A/B卡位赛"},
        {key: "tiebreak", label: "加赛"}
      ];
    }

    function hypotheticalRound2PlayedWith(match, winA, winB) {
      return [
        ...data.round2.played,
        {
          a: data.teams[match.a].name,
          b: data.teams[match.b].name,
          scoreA: winA,
          scoreB: winB
        }
      ];
    }

    function isCertain(value, total, target) {
      if (!total) return false;
      return Math.abs(value / total - target) < 1e-9;
    }

    function round1Status(result, team) {
      if (isCertain(result.top2[team], result.total, 1)) return {rank: 4, label: "锁定S组"};
      if (isCertain(result.aGroup[team], result.total, 1)) return {rank: 3, label: "锁定A组"};
      if (isCertain(result.top4[team], result.total, 1)) return {rank: 2, label: "保底A组"};
      if (isCertain(result.top4[team], result.total, 0)) return {rank: 1, label: "锁定B组"};
      return {rank: 0, label: ""};
    }

    function round1LockStatements(score, beforeResult, afterResult, orderedTeams) {
      const statements = [];
      orderedTeams.forEach((team) => {
        const before = round1Status(beforeResult, team);
        const after = round1Status(afterResult, team);
        if (!after.label || after.rank <= before.rank) return;
        const teamName = data.teams[team].name;
        statements.push({
          teamName,
          status: after.label,
          winA: score.winA,
          winB: score.winB
        });
      });
      return statements;
    }

    function impactScoreLabel(match, winA, winB) {
      return `${data.teams[match.a].name} ${winA}:${winB} ${data.teams[match.b].name}`;
    }

    function impactWinnerLabel(match, winner) {
      return winner === "a"
        ? `${data.teams[match.a].name} 赢 ${data.teams[match.b].name}`
        : `${data.teams[match.b].name} 赢 ${data.teams[match.a].name}`;
    }

    function mergeImpactConditions(match, scores) {
      const scoreSet = new Set(scores.map((score) => scoreKey(score.winA, score.winB)));
      const labels = [];
      const used = new Set();

      ["a", "b"].forEach((winner) => {
        const winnerScores = possibleScores(match.bo)
          .filter(([winA, winB]) => (winA > winB ? "a" : "b") === winner);
        const allWinnerScores = winnerScores.every(([winA, winB]) => scoreSet.has(scoreKey(winA, winB)));
        if (!allWinnerScores) return;
        labels.push(impactWinnerLabel(match, winner));
        winnerScores.forEach(([winA, winB]) => used.add(scoreKey(winA, winB)));
      });

      possibleScores(match.bo).forEach(([winA, winB]) => {
        const key = scoreKey(winA, winB);
        if (scoreSet.has(key) && !used.has(key)) labels.push(impactScoreLabel(match, winA, winB));
      });
      return labels.join("、");
    }

    function formatImpactLockStatements(match, statements) {
      const groups = new Map();
      statements.forEach((statement) => {
        const key = `${statement.teamName}|${statement.status}`;
        if (!groups.has(key)) groups.set(key, {...statement, scores: []});
        groups.get(key).scores.push({winA: statement.winA, winB: statement.winB});
      });

      const byCondition = new Map();
      [...groups.values()].forEach((group) => {
        const condition = mergeImpactConditions(match, group.scores);
        if (!byCondition.has(condition)) byCondition.set(condition, []);
        byCondition.get(condition).push(`${group.teamName} ${group.status}`);
      });
      return [...byCondition.entries()].map(([condition, results]) =>
        `如果 ${condition}，则 ${results.join("，")}`
      );
    }

    function round2StatusFacts(groupName, result, team) {
      if (groupName === "S") {
        return [
          {key: "third-round-s", label: "锁定第三轮S组", certain: isCertain(result.top4[team], result.total, 1)},
          {key: "sa", label: "锁定S/A卡位赛", certain: isCertain(result.bottom2[team], result.total, 1)}
        ];
      }
      if (groupName === "A") {
        return [
          {key: "sa", label: "锁定S/A卡位赛", certain: isCertain(result.top2[team], result.total, 1)},
          {key: "no-sa", label: "无缘S/A卡位赛", certain: isCertain(result.top2[team], result.total, 0)},
          {key: "ab", label: "锁定A/B卡位赛", certain: isCertain(result.bottom2[team], result.total, 1)}
        ];
      }
      return [
        {key: "ab", label: "锁定A/B卡位赛", certain: isCertain(result.top2[team], result.total, 1)},
        {key: "eliminated", label: "确认淘汰", certain: isCertain(result.eliminated[team], result.total, 1)}
      ];
    }

    function round2LockStatements(score, groupName, beforeResult, afterResult, orderedTeams) {
      const statements = [];
      orderedTeams.forEach((team) => {
        const before = new Map(round2StatusFacts(groupName, beforeResult, team).map((fact) => [fact.key, fact]));
        round2StatusFacts(groupName, afterResult, team).forEach((fact) => {
          if (!fact.certain || (before.get(fact.key) && before.get(fact.key).certain)) return;
          statements.push({
            teamName: data.teams[team].name,
            status: fact.label,
            winA: score.winA,
            winB: score.winB
          });
        });
      });
      return statements;
    }

    function renderRound1ImpactPreview(groups) {
      const result = activeGroup ? latestResults.get(activeGroup) : null;
      if (!result) {
        el("round1ImpactPreview").innerHTML = `<div class="section-body"><div class="message warn">暂无可预览的小组数据</div></div>`;
        return;
      }

      const pending = result.pending;
      if (!pending.length) {
        el("round1ImpactPreview").innerHTML = `<div class="section-body"><div class="message">当前小组没有未赛比赛。</div></div>`;
        return;
      }
      if (result.skipped) {
        el("round1ImpactPreview").innerHTML = `<div class="section-body"><div class="message warn">当前小组未赛 ${result.pending.length} 场，超过精确枚举上限 ${MAX_EXACT_PENDING_MATCHES} 场，暂不生成单场影响预览。</div></div>`;
        return;
      }

      const matchKeys = new Set(pending.map(impactMatchKey));
      if (!activeImpactMatch || !matchKeys.has(activeImpactMatch)) activeImpactMatch = impactMatchKey(pending[0]);
      if (!impactMetricOptions().some((option) => option.key === activeImpactMetric)) activeImpactMetric = "top2";

      const selectedMatch = pending.find((match) => impactMatchKey(match) === activeImpactMatch) || pending[0];
      const metricLabel = impactMetricOptions().find((option) => option.key === activeImpactMetric).label;
      const orderedTeams = orderedTeamsByCurrentRank(result.teamIds, result.base);
      const lockEvents = [];

      const rows = possibleScores(selectedMatch.bo).map(([winA, winB]) => {
        const hypothetical = calculateStageResults(groups, hypotheticalPlayedWith(selectedMatch, winA, winB));
        const nextResult = hypothetical.results.get(activeGroup);
        if (!nextResult || nextResult.skipped) return "";
        const scoreLabel = impactScoreLabel(selectedMatch, winA, winB);
        lockEvents.push(...round1LockStatements({winA, winB}, result, nextResult, orderedTeams));
        const cells = [`<td><strong>${scoreLabel}</strong></td>`];
        orderedTeams.forEach((team) => {
          const before = probabilityFraction(metricValue(result, activeImpactMetric, team), result.total);
          const after = probabilityFraction(metricValue(nextResult, activeImpactMetric, team), nextResult.total);
          const delta = after - before;
          const deltaClass = delta > 0 ? "up" : (delta < 0 ? "down" : "");
          cells.push(`
            <td>
              <span>${formatPercent(metricValue(nextResult, activeImpactMetric, team), nextResult.total)}</span>
              <span class="impact-delta ${deltaClass}">(${formatDelta(delta)})</span>
            </td>
          `);
        });
        return `<tr>${cells.join("")}</tr>`;
      }).join("");

      const matchOptions = pending.map((match) =>
        `<option value="${escapeHtml(impactMatchKey(match))}" ${impactMatchKey(match) === activeImpactMatch ? "selected" : ""}>${escapeHtml(impactMatchLabel(match))}</option>`
      ).join("");
      const metricOptions = impactMetricOptions().map((option) =>
        `<option value="${escapeHtml(option.key)}" ${option.key === activeImpactMetric ? "selected" : ""}>${escapeHtml(option.label)}</option>`
      ).join("");
      const lockStatements = formatImpactLockStatements(selectedMatch, lockEvents);
      const lockSummary = lockStatements.length
        ? `
          <div class="impact-locks">
            <h3>锁定/保底结论</h3>
            <div class="impact-lock-list">
              ${lockStatements.map((statement) => `<div>${escapeHtml(statement)}</div>`).join("")}
            </div>
          </div>
        `
        : "";

      el("round1ImpactPreview").innerHTML = `
        <div class="section-body">
          <div class="impact-controls">
            <label>比赛
              <select id="round1ImpactMatch">${matchOptions}</select>
            </label>
            <label>目标
              <select id="round1ImpactMetric">${metricOptions}</select>
            </label>
            <div class="message">当前小组：${escapeHtml(activeGroup)}组；单元格为 ${escapeHtml(metricLabel)} 新概率（变化百分点）。</div>
          </div>
          ${lockSummary}
        </div>
        <div class="table-wrap">
          <table>
            <thead>
              <tr>
                <th>假设赛果</th>
                ${orderedTeams.map((team) => `<th>${escapeHtml(data.teams[team].name)}</th>`).join("")}
              </tr>
            </thead>
            <tbody>${rows}</tbody>
          </table>
        </div>
      `;

      el("round1ImpactMatch").addEventListener("change", (event) => {
        activeImpactMatch = event.target.value;
        renderRound1ImpactPreview(groups);
      });
      el("round1ImpactMetric").addEventListener("change", (event) => {
        activeImpactMetric = event.target.value;
        renderRound1ImpactPreview(groups);
      });
    }

    function renderRound2ImpactPreview(round2Groups) {
      const result = activeRound2Group ? latestRound2Results.get(activeRound2Group) : null;
      if (!result) {
        el("round2ImpactPreview").innerHTML = `<div class="section-body"><div class="message warn">暂无可预览的第二轮小组数据</div></div>`;
        return;
      }

      const pending = result.pending;
      if (!pending.length) {
        el("round2ImpactPreview").innerHTML = `<div class="section-body"><div class="message">当前第二轮小组没有未赛比赛。</div></div>`;
        return;
      }
      if (result.skipped) {
        el("round2ImpactPreview").innerHTML = `<div class="section-body"><div class="message warn">当前第二轮小组未赛 ${result.pending.length} 场，超过精确枚举上限 ${MAX_EXACT_PENDING_MATCHES} 场，暂不生成单场影响预览。</div></div>`;
        return;
      }

      const metricOptionsForGroup = round2ImpactMetricOptions(activeRound2Group);
      const matchKeys = new Set(pending.map(impactMatchKey));
      if (!activeRound2ImpactMatch || !matchKeys.has(activeRound2ImpactMatch)) activeRound2ImpactMatch = impactMatchKey(pending[0]);
      if (!metricOptionsForGroup.some((option) => option.key === activeRound2ImpactMetric)) {
        activeRound2ImpactMetric = metricOptionsForGroup[0].key;
      }

      const selectedMatch = pending.find((match) => impactMatchKey(match) === activeRound2ImpactMatch) || pending[0];
      const metricLabel = metricOptionsForGroup.find((option) => option.key === activeRound2ImpactMetric).label;
      const orderedTeams = orderedTeamsByCurrentRank(result.teamIds, result.base);
      const lockEvents = [];

      const rows = possibleScores(selectedMatch.bo).map(([winA, winB]) => {
        const hypothetical = calculateStageResults(round2Groups, hypotheticalRound2PlayedWith(selectedMatch, winA, winB));
        const nextResult = hypothetical.results.get(activeRound2Group);
        if (!nextResult || nextResult.skipped) return "";
        lockEvents.push(...round2LockStatements(
          {winA, winB},
          activeRound2Group,
          result,
          nextResult,
          orderedTeams
        ));
        const cells = [`<td><strong>${data.teams[selectedMatch.a].name} ${winA}:${winB} ${data.teams[selectedMatch.b].name}</strong></td>`];
        orderedTeams.forEach((team) => {
          const before = probabilityFraction(metricValue(result, activeRound2ImpactMetric, team), result.total);
          const after = probabilityFraction(metricValue(nextResult, activeRound2ImpactMetric, team), nextResult.total);
          const delta = after - before;
          const deltaClass = delta > 0 ? "up" : (delta < 0 ? "down" : "");
          cells.push(`
            <td>
              <span>${formatPercent(metricValue(nextResult, activeRound2ImpactMetric, team), nextResult.total)}</span>
              <span class="impact-delta ${deltaClass}">(${formatDelta(delta)})</span>
            </td>
          `);
        });
        return `<tr>${cells.join("")}</tr>`;
      }).join("");

      const matchOptions = pending.map((match) =>
        `<option value="${escapeHtml(impactMatchKey(match))}" ${impactMatchKey(match) === activeRound2ImpactMatch ? "selected" : ""}>${escapeHtml(impactMatchLabel(match))}</option>`
      ).join("");
      const metricOptions = metricOptionsForGroup.map((option) =>
        `<option value="${escapeHtml(option.key)}" ${option.key === activeRound2ImpactMetric ? "selected" : ""}>${escapeHtml(option.label)}</option>`
      ).join("");
      const lockStatements = formatImpactLockStatements(selectedMatch, lockEvents);
      const lockSummary = lockStatements.length
        ? `
          <div class="impact-locks">
            <h3>锁定/淘汰结论</h3>
            <div class="impact-lock-list">
              ${lockStatements.map((statement) => `<div>${escapeHtml(statement)}</div>`).join("")}
            </div>
          </div>
        `
        : "";

      el("round2ImpactPreview").innerHTML = `
        <div class="section-body">
          <div class="impact-controls">
            <label>比赛
              <select id="round2ImpactMatch">${matchOptions}</select>
            </label>
            <label>目标
              <select id="round2ImpactMetric">${metricOptions}</select>
            </label>
            <div class="message">当前小组：${escapeHtml(activeRound2Group)}组；单元格为 ${escapeHtml(metricLabel)} 新概率（变化百分点）。</div>
          </div>
          ${lockSummary}
        </div>
        <div class="table-wrap">
          <table>
            <thead>
              <tr>
                <th>假设赛果</th>
                ${orderedTeams.map((team) => `<th>${escapeHtml(data.teams[team].name)}</th>`).join("")}
              </tr>
            </thead>
            <tbody>${rows}</tbody>
          </table>
        </div>
      `;

      el("round2ImpactMatch").addEventListener("change", (event) => {
        activeRound2ImpactMatch = event.target.value;
        renderRound2ImpactPreview(round2Groups);
      });
      el("round2ImpactMetric").addEventListener("change", (event) => {
        activeRound2ImpactMetric = event.target.value;
        renderRound2ImpactPreview(round2Groups);
      });
    }

    function teamViewTargetOptions(stage, groupName) {
      if (stage === "round1") {
        return [
          {key: "top2", label: "S组", kind: "top2"},
          {key: "top4", label: "S/A组", kind: "top4"},
          {key: "aGroup", label: "A组", kind: "aGroup"},
          {key: "tiebreak", label: "加赛", kind: "tiebreak"}
        ];
      }
      if (groupName === "S") {
        return [
          {key: "top4", label: "第三轮S组", kind: "top4"},
          {key: "bottom2", label: "S/A卡位赛", kind: "bottom2"},
          {key: "tiebreak", label: "加赛", kind: "tiebreak"}
        ];
      }
      if (groupName === "B") {
        return [
          {key: "top2", label: "A/B卡位赛", kind: "top2"},
          {key: "eliminated", label: "淘汰", kind: "eliminated"},
          {key: "tiebreak", label: "加赛", kind: "tiebreak"}
        ];
      }
      return [
        {key: "top2", label: "S/A卡位赛", kind: "top2"},
        {key: "aGroup", label: "第三轮A组", kind: "aGroup"},
        {key: "bottom2", label: "A/B卡位赛", kind: "bottom2"},
        {key: "tiebreak", label: "加赛", kind: "tiebreak"}
      ];
    }

    function stageResultForTeam(stage, teamName) {
      const groups = stageGroups(stage);
      const results = stage === "round2" ? latestRound2Results : latestResults;
      for (const [groupName, teamIds] of groups.entries()) {
        const teamId = teamIds.find((id) => data.teams[id].name === teamName);
        if (teamId !== undefined) return {groups, results, groupName, teamId, result: results.get(groupName)};
      }
      return null;
    }

    function rankRangeText(result, teamId) {
      const ranks = [];
      for (let rank = 1; rank < result.rankProb[teamId].length; rank += 1) {
        if (result.rankProb[teamId][rank] > 1e-9) ranks.push(rank);
      }
      if (!ranks.length) return "暂无";
      return `最好 #${Math.min(...ranks)} / 最差 #${Math.max(...ranks)}`;
    }

    function openTeamView(stage, teamName) {
      activeTeamView = {stage, teamName, targetKey: ""};
      renderTeamView();
      el("teamViewDrawer").classList.remove("hidden");
    }

    function closeTeamView() {
      el("teamViewDrawer").classList.add("hidden");
      activeTeamView = {stage: "", teamName: "", targetKey: ""};
    }

    function renderTeamView() {
      const {stage, teamName} = activeTeamView;
      const context = stageResultForTeam(stage, teamName);
      if (!context || !context.result) {
        el("teamViewTitle").textContent = "队伍视角";
        el("teamViewSubTitle").textContent = "暂无可用数据";
        el("teamViewContent").innerHTML = `<div class="message warn">没有找到这支队伍的当前轮次数据。</div>`;
        return;
      }

      const {groupName, teamId, result} = context;
      const stageText = stage === "round2" ? "第二轮" : "第一轮";
      const team = data.teams[teamId];
      const record = result.base.records[teamId];
      const diff = record.gw - record.gl;
      const outcome = getRankOutcome(rankGroup(result.teamIds, result.base), teamId);
      const targetOptions = teamViewTargetOptions(stage, groupName);
      if (!targetOptions.some((option) => option.key === activeTeamView.targetKey)) {
        activeTeamView.targetKey = targetOptions[0].key;
      }
      const activeTarget = targetOptions.find((option) => option.key === activeTeamView.targetKey);
      const scenarioRequest = {
        stage,
        groupName,
        teamName,
        kind: activeTarget.kind,
        rank: 0
      };
      const scenarioResult = collectScenarios(scenarioRequest);
      const summaries = scenarioResult.tooMany
        ? [`未赛 ${scenarioResult.pending.length} 场，超过精确列举上限 ${MAX_EXACT_PENDING_MATCHES} 场，暂不展示达成条件。`]
        : summarizeScenarioConditionsCached(scenarioRequest, scenarioResult);

      el("teamViewTitle").textContent = teamName;
      el("teamViewSubTitle").textContent = `${stageText} · ${groupName}组`;
      el("teamViewContent").innerHTML = `
        <div class="team-view-card">
          <h3>当前状态</h3>
          <div class="team-view-stats">
            <div class="team-view-stat"><b>${escapeHtml(outcome ? outcome.label : "暂无")}</b><span>当前排名</span></div>
            <div class="team-view-stat"><b>${record.mw}-${record.ml}</b><span>大场</span></div>
            <div class="team-view-stat"><b>${record.gw}-${record.gl}</b><span>小局</span></div>
            <div class="team-view-stat"><b>${diff > 0 ? "+" : ""}${diff}</b><span>净胜局</span></div>
          </div>
        </div>
        <div class="team-view-card">
          <h3>目标概率</h3>
          <div class="team-view-probs">
            ${targetOptions.map((option) => `
              <div class="team-view-stat">
                <b>${formatPercent(metricValue(result, option.kind, teamId), result.total)}</b>
                <span>${escapeHtml(option.label)}</span>
              </div>
            `).join("")}
          </div>
        </div>
        <div class="team-view-card">
          <h3>可能排名</h3>
          <div class="team-view-stat"><b>${escapeHtml(rankRangeText(result, teamId))}</b><span>按所有剩余赛果模拟</span></div>
        </div>
        <div class="team-view-card">
          <h3>达成条件</h3>
          <label>目标
            <select id="teamViewTarget">
              ${targetOptions.map((option) => `<option value="${escapeHtml(option.key)}" ${option.key === activeTarget.key ? "selected" : ""}>${escapeHtml(option.label)}</option>`).join("")}
            </select>
          </label>
          <ol class="team-condition-list">
            ${summaries.map((summary) => `<li>${escapeHtml(summary)}</li>`).join("")}
          </ol>
          <button id="teamViewShowAll" type="button">查看全部赛果组合</button>
        </div>
      `;
    }

    function showTeamViewScenarios() {
      const {stage, teamName, targetKey} = activeTeamView;
      const context = stageResultForTeam(stage, teamName);
      if (!context || !context.result) return;
      const activeTarget = teamViewTargetOptions(stage, context.groupName).find((option) => option.key === targetKey);
      if (!activeTarget) return;
      showScenarioModal({
        stage,
        groupName: context.groupName,
        teamName,
        kind: activeTarget.kind,
        rank: 0
      });
    }

    function renderRound2(round2Groups, round2Pending, round2State) {
      renderRound2Groups();
      renderRound2Selects();
      renderSchedule("round2");
      renderRound2MatchesList();
      renderRound2Standings(round2Groups, round2State);
      renderRound2Table(round2Groups);
      renderRound2ImpactPreview(round2Groups);
      renderRound2EditState();
      el("round2PlayedCount").textContent = `${data.round2.played.length} 场`;
    }

    function renderRound2Groups() {
      const groupNames = ["S", "A", "B"];
      const grouped = Object.fromEntries(groupNames.map((group) => [group, []]));
      data.teams.forEach((team) => {
        const group = data.round2.groups[team.name];
        if (grouped[group]) grouped[group].push(team.name);
      });

      const optionsFor = (selected) => {
        const used = new Set(Object.entries(data.round2.groups)
          .filter(([team, group]) => group && team !== selected)
          .map(([team]) => team));
        const options = [`<option value="">待定</option>`];
        data.teams.forEach((team) => {
          if (used.has(team.name)) return;
          options.push(`<option value="${escapeHtml(team.name)}" ${team.name === selected ? "selected" : ""}>${escapeHtml(team.name)}</option>`);
        });
        return options.join("");
      };

      el("round2Groups").innerHTML = groupNames.map((groupName) => {
        const rows = [];
        for (let slot = 0; slot < 6; slot += 1) {
          const selected = grouped[groupName][slot] || "";
          rows.push(`
            <label class="round2-slot">
              <span>${groupName}${slot + 1}</span>
              <select data-round2-group="${groupName}" data-round2-slot="${slot}">
                ${optionsFor(selected)}
              </select>
            </label>
          `);
        }
        return `<div class="round2-group"><h3>${groupName} 组</h3>${rows.join("")}</div>`;
      }).join("");

      document.querySelectorAll("[data-round2-group]").forEach((select) => {
        select.addEventListener("change", () => {
          const groupName = select.dataset.round2Group;
          const previous = grouped[groupName][Number(select.dataset.round2Slot)] || "";
          if (previous) data.round2.groups[previous] = "";
          if (select.value) data.round2.groups[select.value] = groupName;
          markChanged();
          calculate();
        });
      });
    }
    function renderRound2Selects() {
      const available = data.teams.filter((team) => ["S", "A", "B"].includes(data.round2.groups[team.name]));
      const currentA = el("round2ResultA").value;
      const currentB = el("round2ResultB").value;
      const groupOf = (teamName) => data.round2.groups[teamName] || "";
      renderGroupedMatchSelects({
        selectA: el("round2ResultA"),
        selectB: el("round2ResultB"),
        teams: available,
        currentA,
        currentB,
        groupOf,
        isExcludedPair: (a, b) => data.round2.played.some((match, index) =>
          index !== editingRound2MatchIndex && ((match.a === a && match.b === b) || (match.a === b && match.b === a))
        )
      });
    }

    function renderRound2MatchesList() {
      el("round2MatchesList").innerHTML = data.round2.played.map((match, index) => `
        <div class="list-row">
          <div class="list-main">
            <strong>${escapeHtml(match.a)} ${match.scoreA}:${match.scoreB} ${escapeHtml(match.b)}</strong>
            <span>第二轮</span>
          </div>
          <div class="row-actions">
            <button type="button" data-action="edit-round2-result" data-index="${index}">编辑</button>
            <button type="button" class="danger" data-action="delete-round2-result" data-index="${index}">删除</button>
          </div>
        </div>
      `).join("");
    }

    function renderRound2Standings(round2Groups, state) {
      const sections = [];
      round2Groups.forEach((teamIds, groupName) => {
        const rows = [];
        const ranked = rankGroup(teamIds, state);
        let rank = 1;
        ranked.forEach((bucket) => {
          bucket.forEach((team) => {
            const record = state.records[team];
            const diff = record.gw - record.gl;
            rows.push(`
              <tr>
                <td>#${rank}</td>
                <td><button type="button" class="team-link" data-team-view-stage="round2" data-team-name="${escapeHtml(data.teams[team].name)}">${escapeHtml(data.teams[team].name)}</button>${bucket.length > 1 ? '<span class="tie-mark">并列</span>' : ''}</td>
                <td>${record.mw}-${record.ml}</td>
                <td>${record.gw}-${record.gl}</td>
                <td>${diff > 0 ? '+' : ''}${diff}</td>
              </tr>
            `);
          });
          rank += bucket.length;
        });
        sections.push(`
          <div class="standing-block">
            <h3>${groupName} 组</h3>
            <div class="table-wrap compact">
              <table>
                <thead><tr><th>排名</th><th>队伍</th><th>大场</th><th>小局</th><th>净胜局</th></tr></thead>
                <tbody>${rows.join("")}</tbody>
              </table>
            </div>
          </div>
        `);
      });
      el("round2Standings").innerHTML = `<div class="standings-grid">${sections.join("")}</div>`;
    }

    function renderRound2Table(round2Groups) {
      const groupNames = [...round2Groups.keys()];
      if (!activeRound2Group || !round2Groups.has(activeRound2Group)) activeRound2Group = groupNames[0] || "S";
      el("round2Tabs").innerHTML = groupNames.map((name) =>
        `<button class="${name === activeRound2Group ? "active" : ""}" data-round2-group="${escapeHtml(name)}">${escapeHtml(name)}</button>`
      ).join("");
      document.querySelectorAll("#round2Tabs button").forEach((button) => {
        button.addEventListener("click", () => {
          activeRound2Group = button.dataset.round2Group;
          calculate();
        });
      });

      const result = latestRound2Results.get(activeRound2Group);
      if (!result) {
        el("round2Tables").innerHTML = `<div class="section-body"><div class="message warn">暂无第二轮数据</div></div>`;
        return;
      }
      const resultMessage = result.skipped
        ? `未赛 ${result.pending.length} 场，超过精确枚举上限 ${MAX_EXACT_PENDING_MATCHES} 场，暂不计算概率`
        : `模拟结果 ${result.total} 种，自动推导未赛 ${result.pending.length} 场`;

      const groupSize = result.teamIds.length;
      const focusTitle = activeRound2Group === "S"
        ? "第三轮S组 / S/A卡位赛"
        : (activeRound2Group === "B" ? "A/B卡位赛 / 淘汰" : "S/A卡位赛 / 第三轮A组 / A/B卡位赛");
      const rows = orderedTeamsByCurrentRank(result.teamIds, result.base).map((team) => {
        const cells = [`<td><strong>${escapeHtml(data.teams[team].name)}</strong></td>`];
        for (let r = 1; r <= groupSize; r += 1) {
          cells.push(probabilityCell("round2", activeRound2Group, team, "rank", result.rankProb[team][r], result.total, r));
        }
        cells.push(probabilityCell("round2", activeRound2Group, team, "tiebreak", result.tiebreak[team], result.total));
        if (activeRound2Group === "S") {
          cells.push(probabilityCell("round2", activeRound2Group, team, "top4", result.top4[team], result.total));
          cells.push(probabilityCell("round2", activeRound2Group, team, "bottom2", result.bottom2[team], result.total));
        } else if (activeRound2Group === "B") {
          cells.push(probabilityCell("round2", activeRound2Group, team, "top2", result.top2[team], result.total));
          cells.push(probabilityCell("round2", activeRound2Group, team, "eliminated", result.eliminated[team], result.total));
        } else {
          cells.push(probabilityCell("round2", activeRound2Group, team, "top2", result.top2[team], result.total));
          cells.push(probabilityCell("round2", activeRound2Group, team, "aGroup", result.aGroup[team], result.total));
          cells.push(probabilityCell("round2", activeRound2Group, team, "bottom2", result.bottom2[team], result.total));
        }
        return `<tr>${cells.join("")}</tr>`;
      }).join("");

      const headers = ["队伍"];
      for (let r = 1; r <= groupSize; r += 1) headers.push(`#${r}`);
      headers.push("加赛");
      if (activeRound2Group === "S") headers.push("第三轮S组", "S/A卡位赛");
      else if (activeRound2Group === "A") headers.push("S/A卡位赛", "第三轮A组", "A/B卡位赛");
      else headers.push("A/B卡位赛", "淘汰");

      el("round2Tables").innerHTML = `
        <div class="section-body">
          <div class="message ${result.skipped ? "warn" : ""}">${escapeHtml(result.skipped ? resultMessage : `${resultMessage}；关注：${focusTitle}`)}</div>
        </div>
        <div class="table-wrap">
          <table>
            <thead><tr>${headers.map((head) => `<th>${head}</th>`).join("")}</tr></thead>
            <tbody>${rows}</tbody>
          </table>
        </div>
      `;
    }

    function scheduleStageConfig(stage) {
      const isRound2 = stage === "round2";
      return {
        schedule: isRound2 ? data.round2.schedule : data.round1.schedule,
        listId: isRound2 ? "round2ScheduleList" : "round1ScheduleList",
        selectA: el(isRound2 ? "round2ScheduleA" : "round1ScheduleA"),
        selectB: el(isRound2 ? "round2ScheduleB" : "round1ScheduleB"),
        groupOf: isRound2
          ? ((teamName) => data.round2.groups[teamName] || "")
          : ((teamName) => {
            const team = data.teams.find((item) => item.name === teamName);
            return team ? team.group : "";
          }),
        teams: isRound2
          ? data.teams.filter((team) => ["S", "A", "B"].includes(data.round2.groups[team.name]))
          : data.teams
      };
    }

    function renderSchedule(stage) {
      const config = scheduleStageConfig(stage);
      renderScheduleSelects(stage);
      if (!config.schedule.length) {
        el(config.listId).innerHTML = `<section><div class="section-body"><div class="message">暂无赛程。</div></div></section>`;
        return;
      }

      const byDate = new Map();
      config.schedule.forEach((match, index) => {
        const date = match.date || "未定日期";
        if (!byDate.has(date)) byDate.set(date, []);
        byDate.get(date).push({match, index});
      });

      const sections = [...byDate.entries()]
        .sort(([a], [b]) => String(a).localeCompare(String(b), "zh-CN"))
        .map(([date, matches]) => {
          const rows = matches.map(({match, index}, dayIndex) => {
            const scoreText = match.scoreA === null || match.scoreB === null ? "-" : `${match.scoreA}:${match.scoreB}`;
            return `
              <tr>
                <td>${dayIndex + 1}</td>
                <td>${escapeHtml(match.a)} vs ${escapeHtml(match.b)}</td>
                <td><strong>${escapeHtml(scoreText)}</strong></td>
                <td>
                  <div class="schedule-score-inputs compact">
                    <input data-schedule-stage="${stage}" data-schedule-score-a="${index}" type="number" min="0" max="4" value="${match.scoreA === null ? "" : match.scoreA}" placeholder="-">
                    <input data-schedule-stage="${stage}" data-schedule-score-b="${index}" type="number" min="0" max="4" value="${match.scoreB === null ? "" : match.scoreB}" placeholder="-">
                  </div>
                </td>
                <td>
                  <div class="row-actions">
                    <button type="button" data-schedule-stage="${stage}" data-schedule-action="save-score" data-index="${index}">保存比分</button>
                    <button type="button" class="danger" data-schedule-stage="${stage}" data-schedule-action="delete" data-index="${index}">删除</button>
                  </div>
                </td>
              </tr>
            `;
          }).join("");
          return `
            <section class="schedule-day">
              <div class="section-head">
                <h2>${escapeHtml(date)}</h2>
                <span class="message">${matches.length} / 3 场</span>
              </div>
              <div class="table-wrap">
                <table>
                  <thead><tr><th>场次</th><th>比赛队伍</th><th>比分</th><th>填写比分</th><th>操作</th></tr></thead>
                  <tbody>${rows}</tbody>
                </table>
              </div>
            </section>
          `;
        }).join("");

      el(config.listId).innerHTML = sections;
    }

    function todayDateString() {
      const now = new Date();
      const pad = (value) => String(value).padStart(2, "0");
      return `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
    }

    function renderTodayScheduleSummary(stage) {
      const isRound2 = stage === "round2";
      const schedule = isRound2 ? data.round2.schedule : data.round1.schedule;
      const prefix = isRound2 ? "round2" : "round1";
      const today = todayDateString();
      const matches = schedule.filter((match) => match.date === today);
      el(`${prefix}TodayDate`).textContent = today;

      if (!matches.length) {
        el(`${prefix}TodayMatches`).innerHTML = `<div class="message">今天没有${isRound2 ? "第二轮" : "第一轮"}比赛。</div>`;
        return;
      }

      el(`${prefix}TodayMatches`).innerHTML = `
        <div class="today-match-list">
          ${matches.map((match, index) => {
            const scoreText = match.scoreA === null || match.scoreB === null ? "-" : `${match.scoreA}:${match.scoreB}`;
            return `
              <div class="today-match">
                <b>${index + 1}</b>
                <span>${escapeHtml(match.a)} vs ${escapeHtml(match.b)}</span>
                <strong>${escapeHtml(scoreText)}</strong>
              </div>
            `;
          }).join("")}
        </div>
      `;
    }

    function renderScheduleSelects(stage) {
      const config = scheduleStageConfig(stage);
      const currentA = config.selectA.value;
      const currentB = config.selectB.value;
      renderGroupedMatchSelects({
        selectA: config.selectA,
        selectB: config.selectB,
        teams: config.teams,
        currentA,
        currentB,
        groupOf: config.groupOf,
        isExcludedPair: (a, b) => config.schedule.some((match) =>
          (match.a === a && match.b === b) || (match.a === b && match.b === a)
        )
      });
    }

    function renderTeamSelects() {
      const currentA = el("resultA").value;
      const currentB = el("resultB").value;
      const groupOf = (teamName) => {
        const team = data.teams.find((item) => item.name === teamName);
        return team ? team.group : "";
      };
      renderGroupedMatchSelects({
        selectA: el("resultA"),
        selectB: el("resultB"),
        teams: data.teams,
        currentA,
        currentB,
        groupOf,
        isExcludedPair: (a, b) => data.played.some((match, index) =>
          index !== editingMatchIndex && ((match.a === a && match.b === b) || (match.a === b && match.b === a))
        )
      });
    }

    function renderGroupedMatchSelects({selectA, selectB, teams, currentA, currentB, groupOf, isExcludedPair}) {
      const availableNames = new Set(teams.map((team) => team.name));
      const nextA = availableNames.has(currentA) ? currentA : (teams[0] ? teams[0].name : "");
      const groupName = nextA ? groupOf(nextA) : "";
      const bTeams = teams.filter((team) =>
        team.name !== nextA
        && groupOf(team.name) === groupName
        && !(isExcludedPair && isExcludedPair(nextA, team.name))
      );
      const bNames = new Set(bTeams.map((team) => team.name));
      const nextB = bNames.has(currentB) ? currentB : (bTeams[0] ? bTeams[0].name : "");

      selectA.innerHTML = groupedTeamOptions(teams, groupOf);
      selectA.value = nextA;
      selectB.innerHTML = bTeams.length
        ? groupedTeamOptions(bTeams, groupOf)
        : `<option value="">暂无未录入同组对手</option>`;
      selectB.value = nextB;
    }

    function groupedTeamOptions(teams, groupOf) {
      const grouped = new Map();
      teams.forEach((team) => {
        const groupName = groupOf(team.name) || "未分组";
        if (!grouped.has(groupName)) grouped.set(groupName, []);
        grouped.get(groupName).push(team.name);
      });
      return [...grouped.entries()]
        .sort(([a], [b]) => String(a).localeCompare(String(b), "zh-CN"))
        .map(([groupName, names]) => {
          const label = groupName === "未分组" || String(groupName).endsWith("组") ? groupName : `${groupName}组`;
          return `
          <optgroup label="${escapeHtml(label)}">
            ${names.map((name) => `<option value="${escapeHtml(name)}">${escapeHtml(name)}</option>`).join("")}
          </optgroup>
        `;
        }).join("");
    }
