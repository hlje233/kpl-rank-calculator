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

    let data = normalizeData(embeddedData);
    let fileHandle = null;
    let activeGroup = null;
    let activeRound2Group = "S";
    let activeViewName = "round1Results";
    let latestResults = new Map();
    let latestRound2Results = new Map();
    let hasUnsavedFileChanges = false;
    let editingTeamIndex = -1;
    let editingMatchIndex = -1;
    let editingRound2MatchIndex = -1;

    const el = (id) => document.getElementById(id);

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
        saveLocalDraft();
      } else {
        const draft = loadLocalDraft();
        if (hasUsableData(draft)) {
          data = draft;
          hasUnsavedFileChanges = true;
        } else {
          data = normalizeData(embeddedData);
          hasUnsavedFileChanges = false;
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

    function pairKey(a, b) {
      return a < b ? `${a}#${b}` : `${b}#${a}`;
    }

    function validateScore(a, b) {
      const high = Math.max(a, b);
      return a !== b && (high === 3 || high === 4);
    }

    function newState(count) {
      return {
        records: Array.from({length: count}, () => ({mw: 0, ml: 0, gw: 0, gl: 0})),
        h2hWinner: Array.from({length: count}, () => Array(count).fill(-1)),
        h2hGames: Array.from({length: count}, () => Array(count).fill(0))
      };
    }

    function copyState(state) {
      return {
        records: state.records.map((record) => ({...record})),
        h2hWinner: state.h2hWinner.map((row) => row.slice()),
        h2hGames: state.h2hGames.map((row) => row.slice())
      };
    }

    function applyMatch(state, match) {
      const a = match.a;
      const b = match.b;
      const winA = match.winA;
      const winB = match.winB;
      state.records[a].gw += winA;
      state.records[a].gl += winB;
      state.records[b].gw += winB;
      state.records[b].gl += winA;
      state.h2hGames[a][b] += winA;
      state.h2hGames[b][a] += winB;
      if (winA > winB) {
        state.records[a].mw += 1;
        state.records[b].ml += 1;
        state.h2hWinner[a][b] = a;
        state.h2hWinner[b][a] = a;
      } else {
        state.records[b].mw += 1;
        state.records[a].ml += 1;
        state.h2hWinner[a][b] = b;
        state.h2hWinner[b][a] = b;
      }
    }

    function possibleScores(bo) {
      const need = Math.floor(bo / 2) + 1;
      const scores = [];
      for (let lose = 0; lose < need; lose += 1) scores.push([need, lose]);
      for (let lose = need - 1; lose >= 0; lose -= 1) scores.push([lose, need]);
      return scores;
    }

    function resolveTieBucket(bucket, state) {
      if (bucket.length <= 1) return [bucket.slice()];
      if (bucket.length === 2) {
        const [a, b] = bucket;
        const winner = state.h2hWinner[a][b];
        if (winner === a) return [[a], [b]];
        if (winner === b) return [[b], [a]];
        return [bucket.slice().sort((x, y) => x - y)];
      }

      const parts = new Map();
      bucket.forEach((team) => {
        let miniWins = 0;
        let miniDiff = 0;
        bucket.forEach((other) => {
          if (team === other) return;
          if (state.h2hWinner[team][other] === team) miniWins += 1;
          miniDiff += state.h2hGames[team][other] - state.h2hGames[other][team];
        });
        const key = `${miniWins}|${miniDiff}`;
        if (!parts.has(key)) parts.set(key, []);
        parts.get(key).push(team);
      });

      const result = [];
      [...parts.entries()]
        .sort(([a], [b]) => {
          const [aw, ad] = a.split("|").map(Number);
          const [bw, bd] = b.split("|").map(Number);
          return bw - aw || bd - ad;
        })
        .forEach(([, tied]) => {
          tied.sort((x, y) => x - y);
          if (tied.length === bucket.length) {
            result.push(tied);
          } else {
            result.push(...resolveTieBucket(tied, state));
          }
        });
      return result;
    }

    function rankGroup(teamIds, state) {
      const buckets = new Map();
      teamIds.forEach((team) => {
        const record = state.records[team];
        const key = `${record.mw}|${record.gw - record.gl}`;
        if (!buckets.has(key)) buckets.set(key, []);
        buckets.get(key).push(team);
      });
      const ranked = [];
      [...buckets.entries()]
        .sort(([a], [b]) => {
          const [aw, ad] = a.split("|").map(Number);
          const [bw, bd] = b.split("|").map(Number);
          return bw - aw || bd - ad;
        })
        .forEach(([, bucket]) => {
          bucket.sort((x, y) => x - y);
          ranked.push(...resolveTieBucket(bucket, state));
      });
      return ranked;
    }

    function orderedTeamsByCurrentRank(teamIds, state) {
      return rankGroup(teamIds, state).flat();
    }

    function inferPending(ids, groups) {
      const playedPairs = new Set();
      data.played.forEach((match) => {
        if (!ids.has(match.a) || !ids.has(match.b)) return;
        playedPairs.add(pairKey(ids.get(match.a), ids.get(match.b)));
      });

      const pending = [];
      groups.forEach((teamIds) => {
        for (let i = 0; i < teamIds.length; i += 1) {
          for (let j = i + 1; j < teamIds.length; j += 1) {
            const a = teamIds[i];
            const b = teamIds[j];
            if (!playedPairs.has(pairKey(a, b))) pending.push({a, b, bo: 5});
          }
        }
      });
      return pending;
    }

    function baseState(ids) {
      const state = newState(data.teams.length);
      data.played.forEach((stored) => {
        if (!ids.has(stored.a) || !ids.has(stored.b)) return;
        applyMatch(state, {
          a: ids.get(stored.a),
          b: ids.get(stored.b),
          winA: stored.scoreA,
          winB: stored.scoreB
        });
      });
      return state;
    }

    function baseStateFromPlayed(ids, played) {
      const state = newState(data.teams.length);
      played.forEach((stored) => {
        if (!ids.has(stored.a) || !ids.has(stored.b)) return;
        applyMatch(state, {
          a: ids.get(stored.a),
          b: ids.get(stored.b),
          winA: stored.scoreA,
          winB: stored.scoreB
        });
      });
      return state;
    }

    function inferPendingFromPlayed(ids, groups, played) {
      const playedPairs = new Set();
      played.forEach((match) => {
        if (!ids.has(match.a) || !ids.has(match.b)) return;
        playedPairs.add(pairKey(ids.get(match.a), ids.get(match.b)));
      });

      const pending = [];
      groups.forEach((teamIds) => {
        for (let i = 0; i < teamIds.length; i += 1) {
          for (let j = i + 1; j < teamIds.length; j += 1) {
            const a = teamIds[i];
            const b = teamIds[j];
            if (!playedPairs.has(pairKey(a, b))) pending.push({a, b, bo: 5});
          }
        }
      });
      return pending;
    }

    function formatPercent(value, total) {
      if (!total) return "0%";
      let text = (value * 100 / total).toFixed(4);
      text = text.replace(/0+$/, "").replace(/\.$/, "");
      if (text === "-0") text = "0";
      return `${text}%`;
    }

    function calculateStageResults(groups, played) {
      const ids = buildIds();
      const base = baseStateFromPlayed(ids, played);
      const pending = inferPendingFromPlayed(ids, groups, played);
      const results = new Map();

      groups.forEach((teamIds, groupName) => {
        const groupPending = pending.filter((match) => {
          const aGroup = data.teams[match.a] ? getTeamStageGroup(data.teams[match.a].name, groups) : "";
          const bGroup = data.teams[match.b] ? getTeamStageGroup(data.teams[match.b].name, groups) : "";
          return aGroup === groupName && bGroup === groupName;
        });
        const rankProb = Array.from({length: data.teams.length}, () => Array(data.teams.length + 1).fill(0));
        const tiebreak = Array(data.teams.length).fill(0);
        const top2 = Array(data.teams.length).fill(0);
        const top4 = Array(data.teams.length).fill(0);
        const aGroup = Array(data.teams.length).fill(0);
        const bottom2 = Array(data.teams.length).fill(0);
        let total = 0;

        function dfs(index, state) {
          if (index === groupPending.length) {
            total += 1;
            const ranked = rankGroup(teamIds, state);
            let rankStart = 1;
            const groupSize = teamIds.length;
            ranked.forEach((bucket) => {
              const share = 1 / bucket.length;
              bucket.forEach((team) => {
                if (bucket.length > 1) tiebreak[team] += 1;
                for (let r = rankStart; r < rankStart + bucket.length; r += 1) {
                  rankProb[team][r] += share;
                  if (r <= 2) top2[team] += share;
                  if (r <= 4) top4[team] += share;
                  if (r >= 3 && r <= 4) aGroup[team] += share;
                  if (r > groupSize - 2) bottom2[team] += share;
                }
              });
              rankStart += bucket.length;
            });
            return;
          }

          possibleScores(groupPending[index].bo).forEach(([winA, winB]) => {
            const next = copyState(state);
            applyMatch(next, {...groupPending[index], winA, winB});
            dfs(index + 1, next);
          });
        }

        dfs(0, base);
        results.set(groupName, {teamIds, pending: groupPending, total, rankProb, tiebreak, top2, top4, aGroup, bottom2, base});
      });

      return {base, pending, results};
    }

    function getTeamStageGroup(teamName, groups) {
      for (const [groupName, teamIds] of groups.entries()) {
        if (teamIds.some((id) => data.teams[id].name === teamName)) return groupName;
      }
      return "";
    }

    function ensureRound2Data() {
      if (!data.round2) data.round2 = {groups: {}, played: []};
      if (!data.round2.groups) data.round2.groups = {};
      if (!Array.isArray(data.round2.played)) data.round2.played = [];
    }

    function applyRound2AutoGroups() {
      ensureRound2Data();
      latestResults.forEach((result) => {
        result.teamIds.forEach((teamId) => {
          const teamName = data.teams[teamId].name;
          const groupSize = result.teamIds.length;
          let rank56 = 0;
          for (let r = 5; r <= groupSize; r += 1) {
            rank56 += result.rankProb[teamId][r] || 0;
          }
          const isCertain = (value) => result.total && Math.abs(value - result.total) < 1e-9;
          if (isCertain(result.top2[teamId])) {
            data.round2.groups[teamName] = "S";
          } else if (isCertain(result.aGroup[teamId])) {
            data.round2.groups[teamName] = "A";
          } else if (isCertain(rank56)) {
            data.round2.groups[teamName] = "B";
          } else if (!data.round2.groups[teamName]) {
            data.round2.groups[teamName] = "";
          }
        });
      });
    }

    function buildRound2Groups() {
      ensureRound2Data();
      const groups = new Map([["S", []], ["A", []], ["B", []]]);
      data.teams.forEach((team, index) => {
        const group = data.round2.groups[team.name];
        if (groups.has(group)) groups.get(group).push(index);
      });
      return groups;
    }

    function calculate() {
      const groups = buildGroups();
      const round1 = calculateStageResults(groups, data.round1.played);
      latestResults = round1.results;

      applyRound2AutoGroups();
      const round2Groups = buildRound2Groups();
      const round2 = calculateStageResults(round2Groups, data.round2.played);
      latestRound2Results = round2.results;

      render(groups, round1.pending, round1.base, round2Groups, round2.pending, round2.base);
    }
    function render(groups, pending, state, round2Groups, round2Pending, round2State) {
      el("statTeams").textContent = data.teams.length;
      el("statPlayed").textContent = data.played.length;
      el("statPending").textContent = pending.length;
      el("statGroups").textContent = groups.size;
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
      renderEditState();
      renderTable(state);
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
                <td><strong>${escapeHtml(data.teams[team].name)}</strong>${bucket.length > 1 ? '<span class="tie-mark">并列</span>' : ''}</td>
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
      const groupSize = result.teamIds.length;
      const headers = ["队伍"];
      for (let r = 1; r <= groupSize; r += 1) headers.push(`#${r}`);
      headers.push("加赛", "S组", "S/A组", "A组");

      const body = orderedTeamsByCurrentRank(result.teamIds, result.base).map((team) => {
        const cells = [`<td><strong>${escapeHtml(data.teams[team].name)}</strong></td>`];
        for (let r = 1; r <= groupSize; r += 1) {
          cells.push(`<td>${formatPercent(result.rankProb[team][r], result.total)}</td>`);
        }
        cells.push(`<td>${formatPercent(result.tiebreak[team], result.total)}</td>`);
        cells.push(`<td>${formatPercent(result.top2[team], result.total)}</td>`);
        cells.push(`<td>${formatPercent(result.top4[team], result.total)}</td>`);
        cells.push(`<td>${formatPercent(result.aGroup[team], result.total)}</td>`);
        return `<tr>${cells.join("")}</tr>`;
      }).join("");

      el("tables").innerHTML = `
        <div class="section-body">
          <div class="message">模拟结果 ${result.total} 种，自动推导未赛 ${result.pending.length} 场</div>
        </div>
        <div class="table-wrap">
          <table>
            <thead><tr>${headers.map((head) => `<th>${head}</th>`).join("")}</tr></thead>
            <tbody>${body}</tbody>
          </table>
        </div>
      `;
    }

    function renderRound2(round2Groups, round2Pending, round2State) {
      renderRound2Groups();
      renderRound2Selects();
      renderRound2MatchesList();
      renderRound2Standings(round2Groups, round2State);
      renderRound2Table(round2Groups);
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
      const options = available.map((team) => `<option value="${escapeHtml(team.name)}">${escapeHtml(team.name)}</option>`).join("");
      const currentA = el("round2ResultA").value;
      const currentB = el("round2ResultB").value;
      el("round2ResultA").innerHTML = options;
      el("round2ResultB").innerHTML = options;
      if (currentA) el("round2ResultA").value = currentA;
      if (currentB) el("round2ResultB").value = currentB;
      if (!el("round2ResultB").value && available[1]) el("round2ResultB").value = available[1].name;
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
                <td><strong>${escapeHtml(data.teams[team].name)}</strong>${bucket.length > 1 ? '<span class="tie-mark">并列</span>' : ''}</td>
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

      const groupSize = result.teamIds.length;
      const focusTitle = activeRound2Group === "S" ? "S/A卡位赛" : (activeRound2Group === "B" ? "A/B卡位赛" : "S/A卡位赛 / A/B卡位赛");
      const rows = orderedTeamsByCurrentRank(result.teamIds, result.base).map((team) => {
        const cells = [`<td><strong>${escapeHtml(data.teams[team].name)}</strong></td>`];
        for (let r = 1; r <= groupSize; r += 1) {
          cells.push(`<td>${formatPercent(result.rankProb[team][r], result.total)}</td>`);
        }
        if (activeRound2Group === "S") {
          cells.push(`<td>${formatPercent(result.bottom2[team], result.total)}</td>`);
        } else if (activeRound2Group === "B") {
          cells.push(`<td>${formatPercent(result.top2[team], result.total)}</td>`);
        } else {
          cells.push(`<td>${formatPercent(result.top2[team], result.total)}</td>`);
          cells.push(`<td>${formatPercent(result.bottom2[team], result.total)}</td>`);
        }
        return `<tr>${cells.join("")}</tr>`;
      }).join("");

      const headers = ["队伍"];
      for (let r = 1; r <= groupSize; r += 1) headers.push(`#${r}`);
      if (activeRound2Group === "A") headers.push("S/A卡位赛", "A/B卡位赛");
      else headers.push(focusTitle);

      el("round2Tables").innerHTML = `
        <div class="section-body">
          <div class="message">模拟结果 ${result.total} 种，自动推导未赛 ${result.pending.length} 场；关注：${focusTitle}</div>
        </div>
        <div class="table-wrap">
          <table>
            <thead><tr>${headers.map((head) => `<th>${head}</th>`).join("")}</tr></thead>
            <tbody>${rows}</tbody>
          </table>
        </div>
      `;
    }

    function renderTeamSelects() {
      const options = data.teams.map((team) => `<option value="${escapeHtml(team.name)}">${escapeHtml(team.name)}</option>`).join("");
      const currentA = el("resultA").value;
      const currentB = el("resultB").value;
      el("resultA").innerHTML = options;
      el("resultB").innerHTML = options;
      if (currentA) el("resultA").value = currentA;
      if (currentB) el("resultB").value = currentB;
      if (!el("resultB").value && data.teams[1]) el("resultB").value = data.teams[1].name;
    }

    function renderEditState() {
      el("addTeam").textContent = editingTeamIndex >= 0 ? "保存队伍修改" : "添加或更新";
      el("cancelTeamEdit").classList.toggle("hidden", editingTeamIndex < 0);
      el("addResult").textContent = editingMatchIndex >= 0 ? "保存赛果修改" : "添加赛果";
      el("cancelResultEdit").classList.toggle("hidden", editingMatchIndex < 0);
    }

    function renderRound2EditState() {
      el("addRound2Result").textContent = editingRound2MatchIndex >= 0 ? "保存赛果修改" : "添加赛果";
      el("cancelRound2ResultEdit").classList.toggle("hidden", editingRound2MatchIndex < 0);
    }

    function escapeHtml(value) {
      return String(value)
        .replace(/&/g, "&amp;")
        .replace(/</g, "&lt;")
        .replace(/>/g, "&gt;")
        .replace(/"/g, "&quot;");
    }

    function setMessage(id, text, type = "") {
      el(id).textContent = text;
      el(id).className = `message ${type}`;
    }

    function normalizeMatch(match) {
      return {
        a: String(match.a),
        b: String(match.b),
        scoreA: Number(match.scoreA),
        scoreB: Number(match.scoreB)
      };
    }

    function normalizeData(raw) {
      const round1Played = raw.round1 && Array.isArray(raw.round1.played)
        ? raw.round1.played
        : (Array.isArray(raw.played) ? raw.played : []);
      const round2Groups = raw.round2 && raw.round2.groups && typeof raw.round2.groups === "object"
        ? raw.round2.groups
        : {};
      const round2Played = raw.round2 && Array.isArray(raw.round2.played) ? raw.round2.played : [];
      const normalized = {
        teams: Array.isArray(raw.teams) ? raw.teams.map((team) => ({name: String(team.name), group: String(team.group)})) : [],
        round1: {played: round1Played.map(normalizeMatch)},
        round2: {
          groups: Object.fromEntries(Object.entries(round2Groups).map(([team, group]) => [String(team), String(group)])),
          played: round2Played.map(normalizeMatch)
        }
      };
      normalized.played = normalized.round1.played;
      return normalized;
    }

    function serializeData() {
      return {
        teams: data.teams,
        round1: {played: data.round1.played},
        round2: {
          groups: data.round2.groups,
          played: data.round2.played
        }
      };
    }
    function clearTeamEdit() {
      editingTeamIndex = -1;
      el("teamName").value = "";
      el("teamGroup").value = "";
      setMessage("teamMessage", "", "");
      renderEditState();
    }

    function clearResultEdit() {
      editingMatchIndex = -1;
      el("scoreA").value = 3;
      el("scoreB").value = 0;
      setMessage("resultMessage", "", "");
      renderEditState();
    }

    function startTeamEdit(index) {
      const team = data.teams[index];
      if (!team) return;
      editingTeamIndex = index;
      el("teamName").value = team.name;
      el("teamGroup").value = team.group;
      setMessage("teamMessage", `正在编辑 ${team.name}`, "warn");
      renderEditState();
    }

    function startResultEdit(index) {
      const match = data.played[index];
      if (!match) return;
      editingMatchIndex = index;
      el("resultA").value = match.a;
      el("resultB").value = match.b;
      el("scoreA").value = match.scoreA;
      el("scoreB").value = match.scoreB;
      setMessage("resultMessage", `正在编辑 ${match.a} ${match.scoreA}:${match.scoreB} ${match.b}`, "warn");
      renderEditState();
    }

    function addTeam() {
      const name = el("teamName").value.trim();
      const group = el("teamGroup").value.trim();
      if (!name || !group) {
        setMessage("teamMessage", "队名和小组都要填写", "bad");
        return;
      }

      const duplicateIndex = data.teams.findIndex((team, index) => team.name === name && index !== editingTeamIndex);
      if (duplicateIndex >= 0) {
        setMessage("teamMessage", "队名已存在", "bad");
        return;
      }

      if (editingTeamIndex >= 0) {
        const oldName = data.teams[editingTeamIndex].name;
        data.teams[editingTeamIndex] = {name, group};
        data.played.forEach((match) => {
          if (match.a === oldName) match.a = name;
          if (match.b === oldName) match.b = name;
        });
        data.round2.played.forEach((match) => {
          if (match.a === oldName) match.a = name;
          if (match.b === oldName) match.b = name;
        });
        if (data.round2.groups[oldName]) {
          data.round2.groups[name] = data.round2.groups[oldName];
          delete data.round2.groups[oldName];
        }
        setMessage("teamMessage", `已修改队伍：${name}`, "good");
        editingTeamIndex = -1;
      } else {
        data.teams.push({name, group});
        setMessage("teamMessage", `已添加队伍：${name}`, "good");
      }

      markChanged();
      calculate();
    }

    function deleteTeam(index) {
      const team = data.teams[index];
      if (!team) return;
      const relatedCount = data.played.filter((match) => match.a === team.name || match.b === team.name).length;
      const suffix = relatedCount ? `，并删除相关 ${relatedCount} 场赛果` : "";
      if (!confirm(`确定删除 ${team.name}${suffix}？`)) return;
      data.teams.splice(index, 1);
      data.round1.played = data.round1.played.filter((match) => match.a !== team.name && match.b !== team.name);
      data.played = data.round1.played;
      data.round2.played = data.round2.played.filter((match) => match.a !== team.name && match.b !== team.name);
      delete data.round2.groups[team.name];
      if (editingTeamIndex === index) editingTeamIndex = -1;
      if (editingTeamIndex > index) editingTeamIndex -= 1;
      editingMatchIndex = -1;
      markChanged();
      calculate();
    }

    function addResult() {
      const a = el("resultA").value;
      const b = el("resultB").value;
      const scoreA = Number(el("scoreA").value);
      const scoreB = Number(el("scoreB").value);
      if (!a || !b || a === b) {
        setMessage("resultMessage", "请选择两支不同队伍", "bad");
        return;
      }
      if (!validateScore(scoreA, scoreB)) {
        setMessage("resultMessage", "比分应为 BO5 3:x 或 BO7 4:x", "bad");
        return;
      }

      const duplicateIndex = data.played.findIndex((match, index) =>
        index !== editingMatchIndex && ((match.a === a && match.b === b) || (match.a === b && match.b === a))
      );
      if (duplicateIndex >= 0) {
        setMessage("resultMessage", "这场对阵已经有赛果记录", "bad");
        return;
      }

      const nextMatch = {a, b, scoreA, scoreB};
      if (editingMatchIndex >= 0) {
        data.played[editingMatchIndex] = nextMatch;
        editingMatchIndex = -1;
        setMessage("resultMessage", `已修改赛果：${a} ${scoreA}:${scoreB} ${b}`, "good");
      } else {
        data.played.push(nextMatch);
        setMessage("resultMessage", `已添加赛果：${a} ${scoreA}:${scoreB} ${b}`, "good");
      }

      markChanged();
      calculate();
    }

    function deleteResult(index) {
      const match = data.played[index];
      if (!match) return;
      if (!confirm(`确定删除赛果 ${match.a} ${match.scoreA}:${match.scoreB} ${match.b}？`)) return;
      data.played.splice(index, 1);
      if (editingMatchIndex === index) editingMatchIndex = -1;
      if (editingMatchIndex > index) editingMatchIndex -= 1;
      markChanged();
      calculate();
    }

    function clearRound2ResultEdit() {
      editingRound2MatchIndex = -1;
      el("round2ScoreA").value = 3;
      el("round2ScoreB").value = 0;
      setMessage("round2ResultMessage", "", "");
      renderRound2EditState();
    }

    function startRound2ResultEdit(index) {
      const match = data.round2.played[index];
      if (!match) return;
      editingRound2MatchIndex = index;
      el("round2ResultA").value = match.a;
      el("round2ResultB").value = match.b;
      el("round2ScoreA").value = match.scoreA;
      el("round2ScoreB").value = match.scoreB;
      setMessage("round2ResultMessage", `正在编辑 ${match.a} ${match.scoreA}:${match.scoreB} ${match.b}`, "warn");
      renderRound2EditState();
    }

    function addRound2Result() {
      const a = el("round2ResultA").value;
      const b = el("round2ResultB").value;
      const scoreA = Number(el("round2ScoreA").value);
      const scoreB = Number(el("round2ScoreB").value);
      if (!a || !b || a === b) {
        setMessage("round2ResultMessage", "请选择两支不同队伍", "bad");
        return;
      }
      if ((data.round2.groups[a] || "") !== (data.round2.groups[b] || "")) {
        setMessage("round2ResultMessage", "第二轮只能录入同组对阵", "bad");
        return;
      }
      if (!validateScore(scoreA, scoreB)) {
        setMessage("round2ResultMessage", "比分应为 BO5 3:x 或 BO7 4:x", "bad");
        return;
      }

      const duplicateIndex = data.round2.played.findIndex((match, index) =>
        index !== editingRound2MatchIndex && ((match.a === a && match.b === b) || (match.a === b && match.b === a))
      );
      if (duplicateIndex >= 0) {
        setMessage("round2ResultMessage", "这场第二轮对阵已经有赛果记录", "bad");
        return;
      }

      const nextMatch = {a, b, scoreA, scoreB};
      if (editingRound2MatchIndex >= 0) {
        data.round2.played[editingRound2MatchIndex] = nextMatch;
        editingRound2MatchIndex = -1;
        setMessage("round2ResultMessage", `已修改赛果：${a} ${scoreA}:${scoreB} ${b}`, "good");
      } else {
        data.round2.played.push(nextMatch);
        setMessage("round2ResultMessage", `已添加赛果：${a} ${scoreA}:${scoreB} ${b}`, "good");
      }

      markChanged();
      calculate();
    }

    function deleteRound2Result(index) {
      const match = data.round2.played[index];
      if (!match) return;
      if (!confirm(`确定删除第二轮赛果 ${match.a} ${match.scoreA}:${match.scoreB} ${match.b}？`)) return;
      data.round2.played.splice(index, 1);
      if (editingRound2MatchIndex === index) editingRound2MatchIndex = -1;
      if (editingRound2MatchIndex > index) editingRound2MatchIndex -= 1;
      markChanged();
      calculate();
    }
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
          hasUnsavedFileChanges = false;
          saveLocalDraft();
          alert("已保存到当前目录的 kpl_data.json。");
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

    function exportProbabilityImage() {
      const isRound2 = activeViewName === "round2Results";
      const title = isRound2 ? "第二轮结果概率" : "第一轮结果概率";
      const tables = isRound2 ? buildRound2ExportTables() : buildRound1ExportTables();
      if (!tables.length) {
        alert("暂无可导出的结果概率。");
        return;
      }
      drawProbabilityImage(title, tables, isRound2 ? "kpl_round2_probability.png" : "kpl_round1_probability.png");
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
        if (groupName === "A") headers.push("S/A卡位赛", "A/B卡位赛");
        else headers.push(groupName === "S" ? "S/A卡位赛" : "A/B卡位赛");
        const rows = orderedTeamsByCurrentRank(result.teamIds, result.base).map((team) => {
          const row = [data.teams[team].name];
          for (let r = 1; r <= groupSize; r += 1) row.push(formatPercent(result.rankProb[team][r], result.total));
          if (groupName === "A") {
            row.push(formatPercent(result.top2[team], result.total));
            row.push(formatPercent(result.bottom2[team], result.total));
          } else if (groupName === "S") {
            row.push(formatPercent(result.bottom2[team], result.total));
          } else {
            row.push(formatPercent(result.top2[team], result.total));
          }
          return row;
        });
        return {title: `${groupName}组`, headers, rows};
      });
    }

    function drawProbabilityImage(title, tables, filename) {
      const scale = 2;
      const padding = 28;
      const titleHeight = 38;
      const groupTitleHeight = 28;
      const rowHeight = 30;
      const gap = 22;
      const firstColWidth = 120;
      const colWidth = 112;
      const tableWidths = tables.map((table) => firstColWidth + (table.headers.length - 1) * colWidth);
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

      const link = document.createElement("a");
      link.href = canvas.toDataURL("image/png");
      link.download = filename;
      link.click();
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
        ctx.fillText(String(cell), textX, y + rowHeight / 2);
      });
    }
    function setActiveView(viewName) {
      activeViewName = viewName;
      const views = {
        round1Results: "showRound1Results",
        round1Editor: "showRound1Editor",
        round2Results: "showRound2Results",
        round2Editor: "showRound2Editor"
      };
      Object.keys(views).forEach((name) => {
        el(`${name}View`).classList.toggle("hidden", name !== viewName);
        el(views[name]).classList.toggle("active", name === viewName);
      });
    }

    el("showRound1Results").addEventListener("click", () => setActiveView("round1Results"));
    el("showRound1Editor").addEventListener("click", () => setActiveView("round1Editor"));
    el("showRound2Results").addEventListener("click", () => setActiveView("round2Results"));
    el("showRound2Editor").addEventListener("click", () => setActiveView("round2Editor"));
    el("addTeam").addEventListener("click", addTeam);
    el("addResult").addEventListener("click", addResult);
    el("addRound2Result").addEventListener("click", addRound2Result);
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
    el("round2MatchesList").addEventListener("click", (event) => {
      const button = event.target.closest("button[data-action]");
      if (!button) return;
      const index = Number(button.dataset.index);
      if (button.dataset.action === "edit-round2-result") startRound2ResultEdit(index);
      if (button.dataset.action === "delete-round2-result") deleteRound2Result(index);
    });
    el("recalc").addEventListener("click", calculate);
    el("openFile").addEventListener("click", openJsonFile);
    el("saveFile").addEventListener("click", saveJsonFile);
    el("downloadJson").addEventListener("click", downloadJson);
    el("exportImage").addEventListener("click", exportProbabilityImage);
    el("fileInput").addEventListener("change", async (event) => {
      const file = event.target.files[0];
      if (!file) return;
      data = normalizeData(JSON.parse(await file.text()));
      fileHandle = null;
      editingTeamIndex = -1;
      editingMatchIndex = -1;
      editingRound2MatchIndex = -1;
      hasUnsavedFileChanges = false;
      saveLocalDraft();
      calculate();
    });

    window.addEventListener("beforeunload", (event) => {
      if (!hasUnsavedFileChanges) return;
      event.preventDefault();
      event.returnValue = "";
    });

    initializeData();
