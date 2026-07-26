    function pairKey(a, b) {
      return a < b ? `${a}#${b}` : `${b}#${a}`;
    }

    function validateScore(a, b) {
      const high = Math.max(a, b);
      return a !== b && (high === 3 || high === 4);
    }

    function setLimitedCache(cache, key, value, limit = 80) {
      if (cache.has(key)) cache.delete(key);
      cache.set(key, value);
      while (cache.size > limit) {
        const firstKey = cache.keys().next().value;
        cache.delete(firstKey);
      }
    }

    function clearCalculationCaches() {
      stageResultsCache.clear();
      groupResultCache.clear();
      scenarioCache.clear();
      scenarioSummaryCache.clear();
    }

    function canonicalPlayedSignature(played) {
      return played.map((match) => {
        const a = String(match.a);
        const b = String(match.b);
        const scoreA = Number(match.scoreA);
        const scoreB = Number(match.scoreB);
        return a < b
          ? `${a}|${b}|${scoreA}:${scoreB}`
          : `${b}|${a}|${scoreB}:${scoreA}`;
      }).sort().join(";");
    }

    function groupsSignature(groups) {
      return [...groups.entries()]
        .map(([groupName, teamIds]) => {
          const names = teamIds.map((team) => data.teams[team] ? data.teams[team].name : `#${team}`).sort();
          return `${groupName}:${names.join(",")}`;
        })
        .sort()
        .join(";");
    }

    function stageResultsCacheKey(groups, played) {
      const teams = data.teams.map((team) => `${team.name}@${team.group}`).sort().join(";");
      return `${teams}||${groupsSignature(groups)}||${canonicalPlayedSignature(played)}`;
    }

    function scenarioCacheKey(request) {
      const groups = stageGroups(request.stage);
      const played = stagePlayed(request.stage);
      return [
        request.stage,
        request.groupName,
        request.teamName,
        request.kind,
        request.rank || 0,
        groupsSignature(groups),
        canonicalPlayedSignature(played)
      ].join("||");
    }

    function groupResultCacheKey(groupName, teamIds, played) {
      const teamNames = teamIds.map((team) => data.teams[team] ? data.teams[team].name : `#${team}`);
      const teamNameSet = new Set(teamNames);
      const groupPlayed = played.filter((match) => teamNameSet.has(match.a) && teamNameSet.has(match.b));
      return [
        groupName,
        teamNames.slice().sort().join(","),
        canonicalPlayedSignature(groupPlayed)
      ].join("||");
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

    function seededRandom(seedText) {
      let seed = 2166136261;
      for (let i = 0; i < seedText.length; i += 1) {
        seed ^= seedText.charCodeAt(i);
        seed = Math.imul(seed, 16777619);
      }
      return function random() {
        seed += 0x6D2B79F5;
        let value = seed;
        value = Math.imul(value ^ (value >>> 15), value | 1);
        value ^= value + Math.imul(value ^ (value >>> 7), value | 61);
        return ((value ^ (value >>> 14)) >>> 0) / 4294967296;
      };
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
        if (groupName === "S" && kind === "top4") return "第三轮S组";
        if (groupName === "S" && kind === "bottom2") return "S/A卡位赛";
        if (groupName === "A" && kind === "top2") return "S/A卡位赛";
        if (groupName === "A" && kind === "aGroup") return "第三轮A组";
        if (groupName === "A" && kind === "bottom2") return "A/B卡位赛";
        if (groupName === "B" && kind === "top2") return "A/B卡位赛";
        if (groupName === "B" && kind === "eliminated") return "淘汰";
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
        if (kind === "eliminated") return currentRank >= 3;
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
      const cacheKey = scenarioCacheKey({stage, groupName, teamName, kind, rank});
      if (scenarioCache.has(cacheKey)) return scenarioCache.get(cacheKey);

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
      if (pending.length > MAX_EXACT_PENDING_MATCHES) {
        const output = {pending, scenarios: [], total: 0, contributionTotal: 0, tooMany: true};
        setLimitedCache(scenarioCache, cacheKey, output, 40);
        return output;
      }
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
      const output = {pending, scenarios, total, contributionTotal};
      setLimitedCache(scenarioCache, cacheKey, output, 40);
      return output;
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

    function summarizeScenarioConditionsCached(request, result) {
      const cacheKey = scenarioCacheKey(request);
      if (scenarioSummaryCache.has(cacheKey)) return scenarioSummaryCache.get(cacheKey);
      const summaries = summarizeScenarioConditions(result.pending, result.scenarios, result.total);
      setLimitedCache(scenarioSummaryCache, cacheKey, summaries, 20);
      return summaries;
    }

    function showScenarioModal(request) {
      const {stage, groupName, teamName, kind, rank} = request;
      const label = conditionLabel(stage, groupName, kind, rank);
      const stageText = stage === "round2" ? "第二轮" : "第一轮";
      const result = collectScenarios(request);
      if (result.tooMany) {
        el("scenarioTitle").textContent = `${stageText} ${groupName}组：${teamName} 达成${label}`;
        el("scenarioSummary").textContent = `自动推导未赛 ${result.pending.length} 场，超过精确列举上限 ${MAX_EXACT_PENDING_MATCHES} 场。`;
        el("scenarioList").innerHTML = `<div class="message warn">未赛组合过多，当前未进行精确计算，暂不列出所有达成情况。</div>`;
        el("scenarioModal").classList.remove("hidden");
        document.body.classList.add("modal-open");
        return;
      }
      const contribution = formatPercent(result.contributionTotal, result.total);
      const summaries = summarizeScenarioConditionsCached(request, result);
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

    function calculateGroupResult(groupName, teamIds, groupPending, base, played) {
      const cacheKey = groupResultCacheKey(groupName, teamIds, played);
      if (groupResultCache.has(cacheKey)) return groupResultCache.get(cacheKey);

      const rankProb = Array.from({length: data.teams.length}, () => Array(data.teams.length + 1).fill(0));
      const tiebreak = Array(data.teams.length).fill(0);
      const top2 = Array(data.teams.length).fill(0);
      const top4 = Array(data.teams.length).fill(0);
      const aGroup = Array(data.teams.length).fill(0);
      const bottom2 = Array(data.teams.length).fill(0);
      const eliminated = Array(data.teams.length).fill(0);
      let total = 0;
      const skipped = groupPending.length > MAX_EXACT_PENDING_MATCHES;

      function recordOutcome(state) {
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
              if (r >= 3) eliminated[team] += share;
            }
          });
          rankStart += bucket.length;
        });
      }

      function dfs(index, state) {
        if (index === groupPending.length) {
          recordOutcome(state);
          return;
        }
        possibleScores(groupPending[index].bo).forEach(([winA, winB]) => {
          const next = copyState(state);
          applyMatch(next, {...groupPending[index], winA, winB});
          dfs(index + 1, next);
        });
      }

      function simulateMonteCarlo() {
        const random = seededRandom(`${groupName}|${groupPending.map((match) => `${match.a}-${match.b}`).join("|")}|${played.length}`);
        const scoreOptions = groupPending.map((match) => possibleScores(match.bo));
        for (let sample = 0; sample < MONTE_CARLO_SAMPLES; sample += 1) {
          const state = copyState(base);
          groupPending.forEach((match, index) => {
            const options = scoreOptions[index];
            const [winA, winB] = options[Math.floor(random() * options.length)];
            applyMatch(state, {...match, winA, winB});
          });
          recordOutcome(state);
        }
      }

      if (!skipped) dfs(0, base);
      const output = {teamIds, pending: groupPending, total, rankProb, tiebreak, top2, top4, aGroup, bottom2, eliminated, base, estimated: false, skipped};
      setLimitedCache(groupResultCache, cacheKey, output, 180);
      return output;
    }

    function calculateStageResults(groups, played) {
      const cacheKey = stageResultsCacheKey(groups, played);
      if (stageResultsCache.has(cacheKey)) return stageResultsCache.get(cacheKey);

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
        results.set(groupName, calculateGroupResult(groupName, teamIds, groupPending, base, played));
      });

      const output = {base, pending, results};
      setLimitedCache(stageResultsCache, cacheKey, output);
      return output;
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
      if (!Array.isArray(data.round2.schedule)) data.round2.schedule = [];
    }

    function applyRound2AutoGroups() {
      ensureRound2Data();
      latestResults.forEach((result) => {
        if (result.estimated || result.skipped) return;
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
      if (!data.round1) data.round1 = {played: data.played || [], schedule: []};
      if (!Array.isArray(data.round1.schedule)) data.round1.schedule = [];
      data.played = data.round1.played;
      const groups = buildGroups();
      const round1 = calculateStageResults(groups, data.round1.played);
      latestResults = round1.results;

      applyRound2AutoGroups();
      const round2Groups = buildRound2Groups();
      const round2 = calculateStageResults(round2Groups, data.round2.played);
      latestRound2Results = round2.results;

      render(groups, round1.pending, round1.base, round2Groups, round2.pending, round2.base);
    }
