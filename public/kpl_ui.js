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
    let activeImpactMatch = "";
    let activeImpactMetric = "top2";
    let activeRound2ImpactMatch = "";
    let activeRound2ImpactMetric = "bottom2";
    let activeTeamView = {stage: "", teamName: "", targetKey: ""};
    let latestResults = new Map();
    let latestRound2Results = new Map();
    let pendingExportImage = null;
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

    function probabilityCell(stage, groupName, teamId, kind, value, total, rank = "") {
      const teamName = data.teams[teamId].name;
      const label = conditionLabel(stage, groupName, kind, rank);
      return `
        <td>
          <button
            type="button"
            class="prob-cell"
            title="查看 ${escapeHtml(teamName)} 达成${escapeHtml(label)}的所有情况"
            data-stage="${escapeHtml(stage)}"
            data-group="${escapeHtml(groupName)}"
            data-team="${escapeHtml(teamName)}"
            data-kind="${escapeHtml(kind)}"
            data-rank="${escapeHtml(rank)}"
          >${formatPercent(value, total)}</button>
        </td>
      `;
    }

    function conditionLabel(stage, groupName, kind, rank = "") {
      if (kind === "rank") return `第 ${rank} 名`;
      if (kind === "tiebreak") return "加赛";
      if (stage === "round1") {
        if (kind === "top2") return "S组";
        if (kind === "top4") return "S/A组";
        if (kind === "aGroup") return "A组";
      }
      if (stage === "round2") {
        if (groupName === "S" && kind === "bottom2") return "S/A卡位赛";
        if (groupName === "A" && kind === "top2") return "S/A卡位赛";
        if (groupName === "A" && kind === "bottom2") return "A/B卡位赛";
        if (groupName === "B" && kind === "top2") return "A/B卡位赛";
      }
      return "该结果";
    }

    function getRankOutcome(ranked, targetTeam) {
      let rankStart = 1;
      for (const bucket of ranked) {
        const rankEnd = rankStart + bucket.length - 1;
        if (bucket.includes(targetTeam)) {
          const ranks = [];
          for (let rank = rankStart; rank <= rankEnd; rank += 1) ranks.push(rank);
          return {
            bucket,
            ranks,
            rankStart,
            rankEnd,
            label: bucket.length > 1 ? `#${rankStart}-#${rankEnd} 并列` : `#${rankStart}`
          };
        }
        rankStart += bucket.length;
      }
      return null;
    }

    function scenarioContribution(kind, outcome, groupSize, rank) {
      if (!outcome) return {num: 0, den: 1};
      if (kind === "tiebreak") return outcome.bucket.length > 1 ? {num: 1, den: 1} : {num: 0, den: 1};
      if (kind === "rank") {
        return outcome.ranks.includes(rank) ? {num: 1, den: outcome.bucket.length} : {num: 0, den: outcome.bucket.length};
      }

      const count = outcome.ranks.filter((currentRank) => {
        if (kind === "top2") return currentRank <= 2;
        if (kind === "top4") return currentRank <= 4;
        if (kind === "aGroup") return currentRank >= 3 && currentRank <= 4;
        if (kind === "bottom2") return currentRank > groupSize - 2;
        return false;
      }).length;
      return {num: count, den: outcome.bucket.length};
    }

    function contributionText(contribution) {
      if (!contribution.num) return "";
      if (contribution.num === contribution.den) return "";
      return `，概率贡献 ${contribution.num}/${contribution.den}`;
    }

    function stageGroups(stage) {
      return stage === "round2" ? buildRound2Groups() : buildGroups();
    }

    function stagePlayed(stage) {
      return stage === "round2" ? data.round2.played : data.round1.played;
    }

    function collectScenarios({stage, groupName, teamName, kind, rank}) {
      const ids = buildIds();
      const groups = stageGroups(stage);
      const teamIds = groups.get(groupName) || [];
      const targetTeam = ids.get(teamName);
      if (targetTeam === undefined || !teamIds.includes(targetTeam)) {
        return {pending: [], scenarios: [], total: 0, contributionTotal: 0};
      }

      const played = stagePlayed(stage);
      const base = baseStateFromPlayed(ids, played);
      const teamSet = new Set(teamIds);
      const pending = inferPendingFromPlayed(ids, groups, played)
        .filter((match) => teamSet.has(match.a) && teamSet.has(match.b));
      const scenarios = [];
      let total = 0;
      let contributionTotal = 0;

      function dfs(index, state, path, results) {
        if (index === pending.length) {
          total += 1;
          const ranked = rankGroup(teamIds, state);
          const outcome = getRankOutcome(ranked, targetTeam);
          const contribution = scenarioContribution(kind, outcome, teamIds.length, rank);
          if (contribution.num > 0) {
            contributionTotal += contribution.num / contribution.den;
            scenarios.push({
              rankLabel: outcome.label,
              contribution,
              path: path.slice(),
              results: results.slice()
            });
          }
          return;
        }

        const match = pending[index];
        possibleScores(match.bo).forEach(([winA, winB]) => {
          const next = copyState(state);
          applyMatch(next, {...match, winA, winB});
          const description = `${data.teams[match.a].name} ${winA}:${winB} ${data.teams[match.b].name}`;
          path.push(description);
          results.push({matchIndex: index, winA, winB});
          dfs(index + 1, next, path, results);
          results.pop();
          path.pop();
        });
      }

      dfs(0, base, [], []);
      return {pending, scenarios, total, contributionTotal};
    }

    function scoreKey(winA, winB) {
      return `${winA}:${winB}`;
    }

    function scoreOptionsForMatch(match) {
      return possibleScores(match.bo).map(([winA, winB]) => scoreKey(winA, winB));
    }

    function scoreWinner(value) {
      const [winA, winB] = value.split(":").map(Number);
      return winA > winB ? "a" : "b";
    }

    function matchConditionLabel(match, value) {
      const [winA, winB] = value.split(":").map(Number);
      return `${data.teams[match.a].name} ${winA}:${winB} ${data.teams[match.b].name}`;
    }

    function matchWinnerLabel(match, winner) {
      return winner === "a"
        ? `${data.teams[match.a].name} 赢 ${data.teams[match.b].name}`
        : `${data.teams[match.b].name} 赢 ${data.teams[match.a].name}`;
    }

    function matchWinnerLiteral(match, matchIndex, winner) {
      return {
        type: "winner",
        matchIndex,
        winner,
        label: matchWinnerLabel(match, winner)
      };
    }

    function matchScoreLiteral(match, matchIndex, value) {
      return {
        type: "score",
        matchIndex,
        value,
        winner: scoreWinner(value),
        label: matchConditionLabel(match, value)
      };
    }

    function prependCondition(literal, summaries) {
      return summaries.map((conditions) => [literal, ...conditions]);
    }

    function sameSummaries(a, b) {
      return JSON.stringify(a) === JSON.stringify(b);
    }

    function literalKey(literal) {
      const value = literal.type === "winner" ? literal.winner : literal.value;
      return `${literal.matchIndex}:${literal.type}:${value}`;
    }

    function literalCovers(a, b) {
      if (literalKey(a) === literalKey(b)) return true;
      return a.type === "winner"
        && b.type === "score"
        && a.matchIndex === b.matchIndex
        && a.winner === b.winner;
    }

    function literalContradicts(a, b) {
      if (a.matchIndex !== b.matchIndex) return false;
      if (a.type === "winner" && b.type === "winner") return a.winner !== b.winner;
      if (a.type === "winner" && b.type === "score") return a.winner !== b.winner;
      if (a.type === "score" && b.type === "winner") return a.winner !== b.winner;
      return a.value !== b.value;
    }

    function conditionSetCovers(a, b) {
      return a.every((literalA) => b.some((literalB) => literalCovers(literalA, literalB)));
    }

    function normalizeConditionSet(conditions) {
      const result = [];
      conditions.forEach((literal) => {
        const stronger = result.find((current) => literalCovers(current, literal));
        if (stronger) return;
        for (let i = result.length - 1; i >= 0; i -= 1) {
          if (literalCovers(literal, result[i])) result.splice(i, 1);
        }
        result.push(literal);
      });
      return result.sort((a, b) => a.matchIndex - b.matchIndex || literalKey(a).localeCompare(literalKey(b)));
    }

    function conditionSetKey(conditions) {
      return normalizeConditionSet(conditions).map(literalKey).join("|");
    }

    function hasContradiction(conditions) {
      for (let i = 0; i < conditions.length; i += 1) {
        for (let j = i + 1; j < conditions.length; j += 1) {
          if (literalContradicts(conditions[i], conditions[j])) return true;
        }
      }
      return false;
    }

    function conditionMatchesKey(conditions, key) {
      const values = key.split("|");
      return conditions.every((literal) => {
        const value = values[literal.matchIndex];
        if (literal.type === "winner") return scoreWinner(value) === literal.winner;
        return value === literal.value;
      });
    }

    function conditionAllowedCount(conditions, pending) {
      const allowed = pending.map((match) => scoreOptionsForMatch(match));
      for (const literal of conditions) {
        allowed[literal.matchIndex] = allowed[literal.matchIndex].filter((value) => {
          if (literal.type === "winner") return scoreWinner(value) === literal.winner;
          return value === literal.value;
        });
        if (!allowed[literal.matchIndex].length) return 0;
      }
      return allowed.reduce((product, values) => product * values.length, 1);
    }

    function conditionSetIsSound(conditions, keySet, pending) {
      const allowedCount = conditionAllowedCount(conditions, pending);
      if (!allowedCount) return false;
      let matchingCount = 0;
      keySet.forEach((key) => {
        if (conditionMatchesKey(conditions, key)) matchingCount += 1;
      });
      return matchingCount === allowedCount;
    }

    function dedupeAndAbsorbConditionSets(conditionSets, keySet, pending) {
      const byKey = new Map();
      conditionSets.forEach((conditions) => {
        const normalized = normalizeConditionSet(conditions);
        if (!hasContradiction(normalized) && conditionSetIsSound(normalized, keySet, pending)) {
          byKey.set(conditionSetKey(normalized), normalized);
        }
      });
      const sets = [...byKey.values()];
      return sets.filter((conditions, index) => {
        return !sets.some((other, otherIndex) =>
          otherIndex !== index && conditionSetCovers(other, conditions)
        );
      });
    }

    function consensusConditionSets(conditionSets) {
      const additions = [];
      for (let i = 0; i < conditionSets.length; i += 1) {
        for (let j = i + 1; j < conditionSets.length; j += 1) {
          const left = conditionSets[i];
          const right = conditionSets[j];
          left.forEach((literalA) => {
            right.forEach((literalB) => {
              if (literalA.type !== "winner" || literalB.type !== "winner") return;
              if (!literalContradicts(literalA, literalB)) return;
              const merged = [
                ...left.filter((literal) => literal !== literalA),
                ...right.filter((literal) => literal !== literalB)
              ];
              if (!hasContradiction(merged)) additions.push(merged);
            });
          });
        }
      }
      return additions;
    }

    function scoreWinnerConditionSets(conditionSets, pending) {
      const additions = [];
      pending.forEach((match, matchIndex) => {
        ["a", "b"].forEach((winner) => {
          const winnerValues = possibleScores(match.bo)
            .map(([winA, winB]) => scoreKey(winA, winB))
            .filter((value) => scoreWinner(value) === winner);
          const groups = new Map();

          conditionSets.forEach((conditions) => {
            const scoreLiteral = conditions.find((literal) =>
              literal.type === "score"
              && literal.matchIndex === matchIndex
              && literal.winner === winner
            );
            if (!scoreLiteral) return;
            const rest = conditions.filter((literal) => literal !== scoreLiteral);
            const restKey = conditionSetKey(rest);
            if (!groups.has(restKey)) groups.set(restKey, {rest, values: new Set()});
            groups.get(restKey).values.add(scoreLiteral.value);
          });

          groups.forEach(({rest, values}) => {
            if (!winnerValues.every((value) => values.has(value))) return;
            additions.push([...rest, matchWinnerLiteral(match, matchIndex, winner)]);
          });
        });
      });
      return additions;
    }

    function simplifyConditionSets(conditionSets, keySet, pending) {
      let sets = dedupeAndAbsorbConditionSets(conditionSets, keySet, pending);
      let changed = true;
      while (changed) {
        const before = sets.map(conditionSetKey).sort().join("\n");
        sets = dedupeAndAbsorbConditionSets([
          ...sets,
          ...consensusConditionSets(sets),
          ...scoreWinnerConditionSets(sets, pending)
        ], keySet, pending);
        const after = sets.map(conditionSetKey).sort().join("\n");
        changed = before !== after;
      }
      return sets;
    }

    function summarizeScenarioConditions(pending, scenarios, total) {
      if (!scenarios.length) return ["没有达成这个结果的赛果组合。"];
      if (!pending.length) return ["当前已满足该结果，无需等待其他赛果。"];

      const keys = new Set(scenarios.map((scenario) =>
        scenario.results.map((result) => scoreKey(result.winA, result.winB)).join("|")
      ));
      if (keys.size === total) return ["任意剩余赛果均可达成。"];

      function summarizeFrom(index, keySet) {
        if (index === pending.length) return [[]];

        const match = pending[index];
        const values = scoreOptionsForMatch(match);
        const grouped = new Map(values.map((value) => [value, new Set()]));
        keySet.forEach((key) => {
          const parts = key.split("|");
          const value = parts[index];
          if (grouped.has(value)) grouped.get(value).add(key);
        });

        const child = new Map();
        values.forEach((value) => {
          const set = grouped.get(value);
          if (set.size) child.set(value, summarizeFrom(index + 1, set));
        });

        if (values.every((value) => child.has(value))) {
          const first = child.get(values[0]);
          if (values.every((value) => sameSummaries(first, child.get(value)))) return first;
        }

        const summaries = [];
        const used = new Set();
        ["a", "b"].forEach((winner) => {
          const winnerValues = values.filter((value) => scoreWinner(value) === winner);
          if (!winnerValues.every((value) => child.has(value))) return;
          const first = child.get(winnerValues[0]);
          if (!winnerValues.every((value) => sameSummaries(first, child.get(value)))) return;
          winnerValues.forEach((value) => used.add(value));
          summaries.push(...prependCondition(matchWinnerLiteral(match, index, winner), first));
        });

        values.forEach((value) => {
          if (used.has(value) || !child.has(value)) return;
          summaries.push(...prependCondition(matchScoreLiteral(match, index, value), child.get(value)));
        });
        return summaries;
      }

      return simplifyConditionSets(summarizeFrom(0, keys), keys, pending).map((conditions) =>
        conditions.length ? conditions.map((literal) => literal.label).join("；") : "任意剩余赛果均可达成。"
      );
    }

    function showScenarioModal(request) {
      const {stage, groupName, teamName, kind, rank} = request;
      const label = conditionLabel(stage, groupName, kind, rank);
      const stageText = stage === "round2" ? "第二轮" : "第一轮";
      const result = collectScenarios(request);
      const contribution = formatPercent(result.contributionTotal, result.total);
      const summaries = summarizeScenarioConditions(result.pending, result.scenarios, result.total);
      const lines = result.scenarios.map((scenario, index) => {
        const matches = scenario.path.length ? scenario.path.join("；") : "无剩余比赛";
        return `${index + 1}. [${scenario.rankLabel}${contributionText(scenario.contribution)}] ${matches}`;
      });

      el("scenarioTitle").textContent = `${stageText} ${groupName}组：${teamName} 达成${label}`;
      el("scenarioSummary").textContent = `满足条件 ${result.scenarios.length} 种赛果组合，概率贡献 ${contribution}；自动推导未赛 ${result.pending.length} 场。`;
      el("scenarioList").innerHTML = result.scenarios.length
        ? `
          <div class="scenario-conditions">
            <h3>简洁条件</h3>
            <ol>${summaries.map((summary) => `<li>${escapeHtml(summary)}</li>`).join("")}</ol>
          </div>
          <div class="scenario-detail-title">全部赛果组合</div>
          <textarea id="scenarioOutput" class="scenario-output" readonly spellcheck="false"></textarea>
        `
        : `<div class="message warn">没有达成这个结果的赛果组合。</div>`;
      el("scenarioModal").classList.remove("hidden");
      document.body.classList.add("modal-open");
      const output = el("scenarioOutput");
      if (output) output.value = lines.join("\n");
    }

    function closeScenarioModal() {
      el("scenarioModal").classList.add("hidden");
      document.body.classList.remove("modal-open");
    }

    function handleProbabilityClick(event) {
      const button = event.target.closest(".prob-cell");
      if (!button) return;
      showScenarioModal({
        stage: button.dataset.stage,
        groupName: button.dataset.group,
        teamName: button.dataset.team,
        kind: button.dataset.kind,
        rank: Number(button.dataset.rank || 0)
      });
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
      if (groupName === "S") return [{key: "bottom2", label: "S/A卡位赛"}, {key: "tiebreak", label: "加赛"}];
      if (groupName === "B") return [{key: "top2", label: "A/B卡位赛"}, {key: "tiebreak", label: "加赛"}];
      return [
        {key: "top2", label: "S/A卡位赛"},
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

    function formatRound1LockStatements(match, statements) {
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
      const lockStatements = formatRound1LockStatements(selectedMatch, lockEvents);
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

      const metricOptionsForGroup = round2ImpactMetricOptions(activeRound2Group);
      const matchKeys = new Set(pending.map(impactMatchKey));
      if (!activeRound2ImpactMatch || !matchKeys.has(activeRound2ImpactMatch)) activeRound2ImpactMatch = impactMatchKey(pending[0]);
      if (!metricOptionsForGroup.some((option) => option.key === activeRound2ImpactMetric)) {
        activeRound2ImpactMetric = metricOptionsForGroup[0].key;
      }

      const selectedMatch = pending.find((match) => impactMatchKey(match) === activeRound2ImpactMatch) || pending[0];
      const metricLabel = metricOptionsForGroup.find((option) => option.key === activeRound2ImpactMetric).label;
      const orderedTeams = orderedTeamsByCurrentRank(result.teamIds, result.base);

      const rows = possibleScores(selectedMatch.bo).map(([winA, winB]) => {
        const hypothetical = calculateStageResults(round2Groups, hypotheticalRound2PlayedWith(selectedMatch, winA, winB));
        const nextResult = hypothetical.results.get(activeRound2Group);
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
          {key: "bottom2", label: "S/A卡位赛", kind: "bottom2"},
          {key: "tiebreak", label: "加赛", kind: "tiebreak"}
        ];
      }
      if (groupName === "B") {
        return [
          {key: "top2", label: "A/B卡位赛", kind: "top2"},
          {key: "tiebreak", label: "加赛", kind: "tiebreak"}
        ];
      }
      return [
        {key: "top2", label: "S/A卡位赛", kind: "top2"},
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
      const scenarioResult = collectScenarios({
        stage,
        groupName,
        teamName,
        kind: activeTarget.kind,
        rank: 0
      });
      const summaries = summarizeScenarioConditions(scenarioResult.pending, scenarioResult.scenarios, scenarioResult.total);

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
        groupOf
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

      const groupSize = result.teamIds.length;
      const focusTitle = activeRound2Group === "S" ? "S/A卡位赛" : (activeRound2Group === "B" ? "A/B卡位赛" : "S/A卡位赛 / A/B卡位赛");
      const rows = orderedTeamsByCurrentRank(result.teamIds, result.base).map((team) => {
        const cells = [`<td><strong>${escapeHtml(data.teams[team].name)}</strong></td>`];
        for (let r = 1; r <= groupSize; r += 1) {
          cells.push(probabilityCell("round2", activeRound2Group, team, "rank", result.rankProb[team][r], result.total, r));
        }
        cells.push(probabilityCell("round2", activeRound2Group, team, "tiebreak", result.tiebreak[team], result.total));
        if (activeRound2Group === "S") {
          cells.push(probabilityCell("round2", activeRound2Group, team, "bottom2", result.bottom2[team], result.total));
        } else if (activeRound2Group === "B") {
          cells.push(probabilityCell("round2", activeRound2Group, team, "top2", result.top2[team], result.total));
        } else {
          cells.push(probabilityCell("round2", activeRound2Group, team, "top2", result.top2[team], result.total));
          cells.push(probabilityCell("round2", activeRound2Group, team, "bottom2", result.bottom2[team], result.total));
        }
        return `<tr>${cells.join("")}</tr>`;
      }).join("");

      const headers = ["队伍"];
      for (let r = 1; r <= groupSize; r += 1) headers.push(`#${r}`);
      headers.push("加赛");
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
        groupOf
      });
    }

    function renderGroupedMatchSelects({selectA, selectB, teams, currentA, currentB, groupOf}) {
      const availableNames = new Set(teams.map((team) => team.name));
      const nextA = availableNames.has(currentA) ? currentA : (teams[0] ? teams[0].name : "");
      const groupName = nextA ? groupOf(nextA) : "";
      const bTeams = teams.filter((team) => team.name !== nextA && groupOf(team.name) === groupName);
      const bNames = new Set(bTeams.map((team) => team.name));
      const nextB = bNames.has(currentB) ? currentB : (bTeams[0] ? bTeams[0].name : "");

      selectA.innerHTML = groupedTeamOptions(teams, groupOf);
      selectA.value = nextA;
      selectB.innerHTML = bTeams.length
        ? groupedTeamOptions(bTeams, groupOf)
        : `<option value="">暂无同组对手</option>`;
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
      renderTeamSelects();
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
      const teamA = data.teams.find((team) => team.name === a);
      const teamB = data.teams.find((team) => team.name === b);
      if (!teamA || !teamB || teamA.group !== teamB.group) {
        setMessage("resultMessage", "第一轮只能录入同组对阵", "bad");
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
      renderRound2Selects();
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

    function exportSelectedImage() {
      const isRound2 = activeViewName === "round2Results";
      const type = el("exportImageType").value;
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
        if (groupName === "A") headers.push("S/A卡位赛", "A/B卡位赛");
        else headers.push(groupName === "S" ? "S/A卡位赛" : "A/B卡位赛");
        const rows = orderedTeamsByCurrentRank(result.teamIds, result.base).map((team) => {
          const row = [data.teams[team].name];
          for (let r = 1; r <= groupSize; r += 1) row.push(formatPercent(result.rankProb[team][r], result.total));
          row.push(formatPercent(result.tiebreak[team], result.total));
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

    function buildRound1ImpactExportTables() {
      const result = activeGroup ? latestResults.get(activeGroup) : null;
      if (!result || !result.pending.length) return [];
      const selectedMatch = result.pending.find((match) => impactMatchKey(match) === activeImpactMatch) || result.pending[0];
      const orderedTeams = orderedTeamsByCurrentRank(result.teamIds, result.base);
      const lockEvents = [];
      const scoreResults = possibleScores(selectedMatch.bo).map(([winA, winB]) => {
        const hypothetical = calculateStageResults(buildGroups(), hypotheticalPlayedWith(selectedMatch, winA, winB));
        const nextResult = hypothetical.results.get(activeGroup);
        const scoreLabel = impactScoreLabel(selectedMatch, winA, winB);
        lockEvents.push(...round1LockStatements({winA, winB}, result, nextResult, orderedTeams));
        return {scoreLabel, nextResult};
      });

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
      const statements = formatRound1LockStatements(selectedMatch, lockEvents);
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
      if (!result || !result.pending.length) return [];
      const selectedMatch = result.pending.find((match) => impactMatchKey(match) === activeRound2ImpactMatch) || result.pending[0];
      const orderedTeams = orderedTeamsByCurrentRank(result.teamIds, result.base);

      const scoreResults = possibleScores(selectedMatch.bo).map(([winA, winB]) => {
        const hypothetical = calculateStageResults(buildRound2Groups(), hypotheticalRound2PlayedWith(selectedMatch, winA, winB));
        const nextResult = hypothetical.results.get(activeRound2Group);
        return {scoreLabel: impactScoreLabel(selectedMatch, winA, winB), nextResult};
      });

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
        metrics = [{metric: "bottom2", title: "S/A卡位赛概率变化"}];
      } else if (activeRound2Group === "B") {
        metrics = [{metric: "top2", title: "A/B卡位赛概率变化"}];
      } else {
        metrics = [
          {metric: "top2", title: "S/A卡位赛概率变化"},
          {metric: "bottom2", title: "A/B卡位赛概率变化"}
        ];
      }

      return metrics.map(({metric, title}) => ({
        title,
        headers: ["假设赛果", ...orderedTeams.map((team) => data.teams[team].name)],
        rows: buildMetricRows(metric),
        firstColWidth: 180,
        colWidth: 210
      }));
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
    el("resultA").addEventListener("change", renderTeamSelects);
    el("round2ResultA").addEventListener("change", renderRound2Selects);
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
    el("recalc").addEventListener("click", calculate);
    el("openFile").addEventListener("click", openJsonFile);
    el("saveFile").addEventListener("click", saveJsonFile);
    el("downloadJson").addEventListener("click", downloadJson);
    el("exportImage").addEventListener("click", exportSelectedImage);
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
    window.addEventListener("keydown", (event) => {
      if (event.key === "Escape" && !el("scenarioModal").classList.contains("hidden")) closeScenarioModal();
      if (event.key === "Escape" && !el("exportPreviewModal").classList.contains("hidden")) closeExportPreview();
      if (event.key === "Escape" && !el("teamViewDrawer").classList.contains("hidden")) closeTeamView();
    });

    initializeData();
