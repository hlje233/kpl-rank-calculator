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

    function normalizeNullableScore(value) {
      if (value === "" || value === null || typeof value === "undefined") return null;
      const score = Number(value);
      return Number.isFinite(score) ? score : null;
    }

    function normalizeScheduleMatch(match) {
      return {
        date: String(match.date || ""),
        a: String(match.a || ""),
        b: String(match.b || ""),
        scoreA: normalizeNullableScore(match.scoreA),
        scoreB: normalizeNullableScore(match.scoreB)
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
      const round1Schedule = raw.round1 && Array.isArray(raw.round1.schedule) ? raw.round1.schedule : [];
      const round2Schedule = raw.round2 && Array.isArray(raw.round2.schedule) ? raw.round2.schedule : [];
      const normalized = {
        teams: Array.isArray(raw.teams) ? raw.teams.map((team) => ({name: String(team.name), group: String(team.group)})) : [],
        round1: {
          played: round1Played.map(normalizeMatch),
          schedule: round1Schedule.map(normalizeScheduleMatch)
        },
        round2: {
          groups: Object.fromEntries(Object.entries(round2Groups).map(([team, group]) => [String(team), String(group)])),
          played: round2Played.map(normalizeMatch),
          schedule: round2Schedule.map(normalizeScheduleMatch)
        }
      };
      normalized.played = normalized.round1.played;
      return normalized;
    }

    function serializeData() {
      return {
        teams: data.teams,
        round1: {
          played: data.round1.played,
          schedule: data.round1.schedule
        },
        round2: {
          groups: data.round2.groups,
          played: data.round2.played,
          schedule: data.round2.schedule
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
        data.round1.schedule.forEach((match) => {
          if (match.a === oldName) match.a = name;
          if (match.b === oldName) match.b = name;
        });
        data.round2.schedule.forEach((match) => {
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
      data.round1.schedule = data.round1.schedule.filter((match) => match.a !== team.name && match.b !== team.name);
      data.played = data.round1.played;
      data.round2.played = data.round2.played.filter((match) => match.a !== team.name && match.b !== team.name);
      data.round2.schedule = data.round2.schedule.filter((match) => match.a !== team.name && match.b !== team.name);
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
      if (a && !b) {
        setMessage("resultMessage", "这支队伍暂无可录入的同组未赛对手", "bad");
        return;
      }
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
      if (a && !b) {
        setMessage("round2ResultMessage", "这支队伍暂无可录入的同组未赛对手", "bad");
        return;
      }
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

    function scheduleData(stage) {
      return stage === "round2"
        ? {schedule: data.round2.schedule, played: data.round2.played, messageId: "round2ScheduleMessage"}
        : {schedule: data.round1.schedule, played: data.round1.played, messageId: "round1ScheduleMessage"};
    }

    function scheduleFieldIds(stage) {
      const prefix = stage === "round2" ? "round2" : "round1";
      return {
        date: `${prefix}ScheduleDate`,
        a: `${prefix}ScheduleA`,
        b: `${prefix}ScheduleB`,
        scoreA: `${prefix}ScheduleScoreA`,
        scoreB: `${prefix}ScheduleScoreB`
      };
    }

    function schedulePairEquals(match, a, b) {
      return (match.a === a && match.b === b) || (match.a === b && match.b === a);
    }

    function validateSchedulePair(stage, a, b) {
      if (!a || !b || a === b) return "请选择两支不同队伍";
      if (stage === "round2") {
        if ((data.round2.groups[a] || "") !== (data.round2.groups[b] || "")) return "第二轮赛程只能安排同组对阵";
      } else {
        const teamA = data.teams.find((team) => team.name === a);
        const teamB = data.teams.find((team) => team.name === b);
        if (!teamA || !teamB || teamA.group !== teamB.group) return "第一轮赛程只能安排同组对阵";
      }
      return "";
    }

    function readScheduleScore(scoreAValue, scoreBValue) {
      const emptyA = scoreAValue === "";
      const emptyB = scoreBValue === "";
      if (emptyA && emptyB) return {scoreA: null, scoreB: null, empty: true};
      if (emptyA || emptyB) return {error: "比分需要两边同时填写，或两边都留空"};
      const scoreA = Number(scoreAValue);
      const scoreB = Number(scoreBValue);
      if (!validateScore(scoreA, scoreB)) return {error: "比分应为 BO5 3:x 或 BO7 4:x"};
      return {scoreA, scoreB, empty: false};
    }

    function syncScheduleResult(stage, match) {
      const {played} = scheduleData(stage);
      const existingIndex = played.findIndex((item) => schedulePairEquals(item, match.a, match.b));
      const hasScore = match.scoreA !== null && match.scoreB !== null;
      if (!hasScore) {
        if (existingIndex >= 0) played.splice(existingIndex, 1);
        return;
      }

      const nextMatch = {a: match.a, b: match.b, scoreA: match.scoreA, scoreB: match.scoreB};
      if (existingIndex >= 0) played[existingIndex] = nextMatch;
      else played.push(nextMatch);
    }

    function addScheduleMatch(stage) {
      const ids = scheduleFieldIds(stage);
      const {schedule, played, messageId} = scheduleData(stage);
      const date = el(ids.date).value;
      const a = el(ids.a).value;
      const b = el(ids.b).value;
      const score = readScheduleScore(el(ids.scoreA).value, el(ids.scoreB).value);
      const pairError = validateSchedulePair(stage, a, b);
      if (!date) {
        setMessage(messageId, "请填写比赛日期", "bad");
        return;
      }
      if (pairError) {
        setMessage(messageId, pairError, "bad");
        return;
      }
      if (score.error) {
        setMessage(messageId, score.error, "bad");
        return;
      }
      if (schedule.filter((match) => match.date === date).length >= 3) {
        setMessage(messageId, "同一天最多录入三场比赛", "bad");
        return;
      }
      if (schedule.some((match) => schedulePairEquals(match, a, b))) {
        setMessage(messageId, "这场对阵已经在赛程中", "bad");
        return;
      }

      const existingPlayed = played.find((match) => schedulePairEquals(match, a, b));
      const nextMatch = {
        date,
        a,
        b,
        scoreA: score.empty && existingPlayed ? existingPlayed.scoreA : score.scoreA,
        scoreB: score.empty && existingPlayed ? existingPlayed.scoreB : score.scoreB
      };
      schedule.push(nextMatch);
      syncScheduleResult(stage, nextMatch);
      el(ids.scoreA).value = "";
      el(ids.scoreB).value = "";
      setMessage(messageId, `已添加赛程：${date} ${a} vs ${b}`, "good");
      markChanged();
      calculate();
    }

    function saveScheduleScore(stage, index) {
      const {schedule, messageId} = scheduleData(stage);
      const match = schedule[index];
      if (!match) return;
      const scoreAInput = document.querySelector(`[data-schedule-stage="${stage}"][data-schedule-score-a="${index}"]`);
      const scoreBInput = document.querySelector(`[data-schedule-stage="${stage}"][data-schedule-score-b="${index}"]`);
      if (!scoreAInput || !scoreBInput) return;
      const score = readScheduleScore(scoreAInput.value, scoreBInput.value);
      if (score.error) {
        setMessage(messageId, score.error, "bad");
        return;
      }
      match.scoreA = score.scoreA;
      match.scoreB = score.scoreB;
      syncScheduleResult(stage, match);
      setMessage(messageId, score.empty ? `已清空赛果：${match.a} vs ${match.b}` : `已保存赛果：${match.a} ${match.scoreA}:${match.scoreB} ${match.b}`, "good");
      markChanged();
      calculate();
    }

    function deleteScheduleMatch(stage, index) {
      const {schedule, messageId} = scheduleData(stage);
      const match = schedule[index];
      if (!match) return;
      if (!confirm(`确定删除赛程 ${match.date} ${match.a} vs ${match.b}？`)) return;
      schedule.splice(index, 1);
      syncScheduleResult(stage, {...match, scoreA: null, scoreB: null});
      setMessage(messageId, `已删除赛程：${match.a} vs ${match.b}`, "good");
      markChanged();
      calculate();
    }
