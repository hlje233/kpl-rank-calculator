#include <algorithm>
#include <cctype>
#include <fstream>
#include <functional>
#include <iomanip>
#include <iostream>
#include <map>
#include <sstream>
#include <stdexcept>
#include <string>
#include <unordered_map>
#include <vector>

using namespace std;

const string DATA_FILE = "data/kpl_data.json";
const string LEGACY_DATA_FILE = "kpl_data.txt";

struct Team {
    string name;
    string group;
};

struct StoredMatch {
    string a;
    string b;
    int winA = 0;
    int winB = 0;
    int bo = 5;
};

struct Match {
    int a = -1;
    int b = -1;
    int winA = 0;
    int winB = 0;
    int bo = 5;
};

struct DataSet {
    vector<Team> teams;
    vector<StoredMatch> played;
    vector<StoredMatch> pending;
};

struct Record {
    int matchWins = 0;
    int matchLosses = 0;
    int gameWins = 0;
    int gameLosses = 0;

    int gameDiff() const {
        return gameWins - gameLosses;
    }
};

struct SimulationState {
    vector<Record> records;
    vector<vector<int>> h2hMatchWinner;
    vector<vector<int>> h2hGameWins;

    explicit SimulationState(int n = 0)
        : records(n),
          h2hMatchWinner(n, vector<int>(n, -1)),
          h2hGameWins(n, vector<int>(n, 0)) {}
};

static void validateScore(int winA, int winB);
static void validateBo(int bo);

static vector<string> tokenizeInput(istream& in) {
    vector<string> tokens;
    string line;
    while (getline(in, line)) {
        size_t comment = line.find('#');
        if (comment != string::npos) {
            line = line.substr(0, comment);
        }
        istringstream iss(line);
        string token;
        while (iss >> token) {
            tokens.push_back(token);
        }
    }
    return tokens;
}

static string nextToken(const vector<string>& tokens, size_t& pos) {
    if (pos >= tokens.size()) {
        throw runtime_error("Incomplete input.");
    }
    return tokens[pos++];
}

static DataSet parseLegacyData(const vector<string>& tokens) {
    DataSet data;
    if (tokens.empty()) {
        return data;
    }

    size_t pos = 0;
    if (nextToken(tokens, pos) != "teams") {
        throw runtime_error("Data must start with: teams N");
    }

    int teamCount = stoi(nextToken(tokens, pos));
    unordered_map<string, bool> seen;
    for (int i = 0; i < teamCount; ++i) {
        Team team;
        team.name = nextToken(tokens, pos);
        team.group = nextToken(tokens, pos);
        if (seen[team.name]) {
            throw runtime_error("Duplicate team: " + team.name);
        }
        seen[team.name] = true;
        data.teams.push_back(team);
    }

    if (pos >= tokens.size()) {
        return data;
    }
    if (nextToken(tokens, pos) != "played") {
        throw runtime_error("Expected section: played M");
    }
    int playedCount = stoi(nextToken(tokens, pos));
    for (int i = 0; i < playedCount; ++i) {
        StoredMatch match;
        match.a = nextToken(tokens, pos);
        match.b = nextToken(tokens, pos);
        match.winA = stoi(nextToken(tokens, pos));
        match.winB = stoi(nextToken(tokens, pos));
        data.played.push_back(match);
    }

    if (pos >= tokens.size()) {
        return data;
    }
    if (nextToken(tokens, pos) != "pending") {
        throw runtime_error("Expected section: pending M");
    }
    int pendingCount = stoi(nextToken(tokens, pos));
    for (int i = 0; i < pendingCount; ++i) {
        StoredMatch match;
        match.a = nextToken(tokens, pos);
        match.b = nextToken(tokens, pos);
        match.bo = stoi(nextToken(tokens, pos));
        data.pending.push_back(match);
    }

    if (pos != tokens.size()) {
        throw runtime_error("Unexpected extra tokens in data file.");
    }
    return data;
}

class JsonParser {
public:
    explicit JsonParser(string text) : text_(move(text)) {}

    DataSet parseDataSet() {
        DataSet data;
        expect('{');
        while (!consume('}')) {
            string key = parseString();
            expect(':');
            if (key == "teams") {
                data.teams = parseTeams();
            } else if (key == "played") {
                data.played = parseMatches(true);
            } else if (key == "pending") {
                data.pending = parseMatches(false);
            } else {
                skipValue();
            }
            consume(',');
        }
        skipSpace();
        if (pos_ != text_.size()) {
            throw runtime_error("Unexpected content after JSON data.");
        }
        return data;
    }

private:
    string text_;
    size_t pos_ = 0;

    void skipSpace() {
        while (pos_ < text_.size() && isspace(static_cast<unsigned char>(text_[pos_]))) {
            ++pos_;
        }
    }

    bool consume(char ch) {
        skipSpace();
        if (pos_ < text_.size() && text_[pos_] == ch) {
            ++pos_;
            return true;
        }
        return false;
    }

    void expect(char ch) {
        if (!consume(ch)) {
            string message = "Expected JSON character: ";
            message.push_back(ch);
            throw runtime_error(message);
        }
    }

    string parseString() {
        skipSpace();
        if (pos_ >= text_.size() || text_[pos_] != '"') {
            throw runtime_error("Expected JSON string.");
        }
        ++pos_;

        string result;
        while (pos_ < text_.size()) {
            char ch = text_[pos_++];
            if (ch == '"') {
                return result;
            }
            if (ch == '\\') {
                if (pos_ >= text_.size()) {
                    throw runtime_error("Bad JSON escape.");
                }
                char escaped = text_[pos_++];
                if (escaped == '"' || escaped == '\\' || escaped == '/') {
                    result.push_back(escaped);
                } else if (escaped == 'n') {
                    result.push_back('\n');
                } else if (escaped == 'r') {
                    result.push_back('\r');
                } else if (escaped == 't') {
                    result.push_back('\t');
                } else {
                    throw runtime_error("Unsupported JSON escape.");
                }
            } else {
                result.push_back(ch);
            }
        }
        throw runtime_error("Unclosed JSON string.");
    }

    int parseInt() {
        skipSpace();
        size_t start = pos_;
        if (pos_ < text_.size() && text_[pos_] == '-') {
            ++pos_;
        }
        while (pos_ < text_.size() && isdigit(static_cast<unsigned char>(text_[pos_]))) {
            ++pos_;
        }
        if (start == pos_ || (text_[start] == '-' && start + 1 == pos_)) {
            throw runtime_error("Expected JSON integer.");
        }
        return stoi(text_.substr(start, pos_ - start));
    }

    vector<Team> parseTeams() {
        vector<Team> teams;
        expect('[');
        while (!consume(']')) {
            Team team;
            expect('{');
            while (!consume('}')) {
                string key = parseString();
                expect(':');
                if (key == "name") {
                    team.name = parseString();
                } else if (key == "group") {
                    team.group = parseString();
                } else {
                    skipValue();
                }
                consume(',');
            }
            if (team.name.empty()) {
                throw runtime_error("Team is missing name.");
            }
            teams.push_back(team);
            consume(',');
        }
        return teams;
    }

    vector<StoredMatch> parseMatches(bool played) {
        vector<StoredMatch> matches;
        expect('[');
        while (!consume(']')) {
            StoredMatch match;
            expect('{');
            while (!consume('}')) {
                string key = parseString();
                expect(':');
                if (key == "a") {
                    match.a = parseString();
                } else if (key == "b") {
                    match.b = parseString();
                } else if (key == "scoreA") {
                    match.winA = parseInt();
                } else if (key == "scoreB") {
                    match.winB = parseInt();
                } else if (key == "bo") {
                    match.bo = parseInt();
                } else {
                    skipValue();
                }
                consume(',');
            }
            if (match.a.empty() || match.b.empty()) {
                throw runtime_error("Match is missing team name.");
            }
            if (played) {
                validateScore(match.winA, match.winB);
            } else {
                validateBo(match.bo);
            }
            matches.push_back(match);
            consume(',');
        }
        return matches;
    }

    void skipValue() {
        skipSpace();
        if (pos_ >= text_.size()) {
            throw runtime_error("Unexpected end of JSON.");
        }
        if (text_[pos_] == '"') {
            parseString();
            return;
        }
        if (text_[pos_] == '{') {
            expect('{');
            while (!consume('}')) {
                parseString();
                expect(':');
                skipValue();
                consume(',');
            }
            return;
        }
        if (text_[pos_] == '[') {
            expect('[');
            while (!consume(']')) {
                skipValue();
                consume(',');
            }
            return;
        }
        if (isdigit(static_cast<unsigned char>(text_[pos_])) || text_[pos_] == '-') {
            parseInt();
            return;
        }
        throw runtime_error("Unsupported JSON value.");
    }
};

static string readWholeFile(const string& path) {
    ifstream in(path, ios::binary);
    if (!in) {
        return "";
    }
    ostringstream buffer;
    buffer << in.rdbuf();
    return buffer.str();
}

static bool canOpen(const string& path) {
    ifstream in(path);
    return in.good();
}

static DataSet loadData(const string& path) {
    if (canOpen(path)) {
        return JsonParser(readWholeFile(path)).parseDataSet();
    }

    if (canOpen(LEGACY_DATA_FILE)) {
        ifstream in(LEGACY_DATA_FILE);
        return parseLegacyData(tokenizeInput(in));
    }

    return DataSet{};
}

static string escapeJson(const string& value) {
    string escaped;
    for (char ch : value) {
        if (ch == '"' || ch == '\\') {
            escaped.push_back('\\');
            escaped.push_back(ch);
        } else if (ch == '\n') {
            escaped += "\\n";
        } else if (ch == '\r') {
            escaped += "\\r";
        } else if (ch == '\t') {
            escaped += "\\t";
        } else {
            escaped.push_back(ch);
        }
    }
    return escaped;
}

static void saveData(const string& path, const DataSet& data) {
    ofstream out(path);
    if (!out) {
        throw runtime_error("Cannot write data file: " + path);
    }

    out << "{\n";
    out << "  \"teams\": [\n";
    for (size_t i = 0; i < data.teams.size(); ++i) {
        const Team& team = data.teams[i];
        out << "    {\"name\": \"" << escapeJson(team.name)
            << "\", \"group\": \"" << escapeJson(team.group) << "\"}";
        out << (i + 1 == data.teams.size() ? "\n" : ",\n");
    }
    out << "  ],\n";

    out << "  \"played\": [\n";
    for (size_t i = 0; i < data.played.size(); ++i) {
        const StoredMatch& match = data.played[i];
        out << "    {\"a\": \"" << escapeJson(match.a)
            << "\", \"b\": \"" << escapeJson(match.b)
            << "\", \"scoreA\": " << match.winA
            << ", \"scoreB\": " << match.winB << "}";
        out << (i + 1 == data.played.size() ? "\n" : ",\n");
    }
    out << "  ]\n";
    out << "}\n";
}

static unordered_map<string, int> buildTeamIds(const DataSet& data) {
    unordered_map<string, int> id;
    for (int i = 0; i < static_cast<int>(data.teams.size()); ++i) {
        if (id.count(data.teams[i].name)) {
            throw runtime_error("Duplicate team: " + data.teams[i].name);
        }
        id[data.teams[i].name] = i;
    }
    return id;
}

static Match resolvePlayedMatch(const StoredMatch& stored,
                                const unordered_map<string, int>& id) {
    if (!id.count(stored.a) || !id.count(stored.b)) {
        throw runtime_error("Played match has unknown team: " + stored.a + " vs " + stored.b);
    }
    Match match;
    match.a = id.at(stored.a);
    match.b = id.at(stored.b);
    match.winA = stored.winA;
    match.winB = stored.winB;
    return match;
}

static string pairKey(int a, int b) {
    if (a > b) {
        swap(a, b);
    }
    return to_string(a) + "#" + to_string(b);
}

static void validateScore(int winA, int winB) {
    int high = max(winA, winB);
    if (winA == winB || (high != 3 && high != 4)) {
        throw runtime_error("Score must look like BO5 3:x or BO7 4:x.");
    }
}

static void validateBo(int bo) {
    if (bo != 5 && bo != 7) {
        throw runtime_error("Only BO5 and BO7 are supported.");
    }
}

static void applyMatch(SimulationState& state, const Match& match) {
    int a = match.a;
    int b = match.b;

    state.records[a].gameWins += match.winA;
    state.records[a].gameLosses += match.winB;
    state.records[b].gameWins += match.winB;
    state.records[b].gameLosses += match.winA;
    state.h2hGameWins[a][b] += match.winA;
    state.h2hGameWins[b][a] += match.winB;

    if (match.winA > match.winB) {
        state.records[a].matchWins++;
        state.records[b].matchLosses++;
        state.h2hMatchWinner[a][b] = a;
        state.h2hMatchWinner[b][a] = a;
    } else {
        state.records[b].matchWins++;
        state.records[a].matchLosses++;
        state.h2hMatchWinner[a][b] = b;
        state.h2hMatchWinner[b][a] = b;
    }
}

static vector<pair<int, int>> possibleScores(int bo) {
    int need = bo / 2 + 1;
    vector<pair<int, int>> scores;
    for (int lose = 0; lose < need; ++lose) {
        scores.push_back({need, lose});
    }
    for (int lose = need - 1; lose >= 0; --lose) {
        scores.push_back({lose, need});
    }
    return scores;
}

static vector<vector<int>> resolveTieBucket(const vector<int>& bucket,
                                            const SimulationState& state) {
    if (bucket.size() <= 1) {
        vector<vector<int>> result;
        result.push_back(bucket);
        return result;
    }

    if (bucket.size() == 2) {
        int a = bucket[0];
        int b = bucket[1];
        int winner = state.h2hMatchWinner[a][b];
        if (winner == a) {
            vector<vector<int>> result;
            result.push_back(vector<int>{a});
            result.push_back(vector<int>{b});
            return result;
        }
        if (winner == b) {
            vector<vector<int>> result;
            result.push_back(vector<int>{b});
            result.push_back(vector<int>{a});
            return result;
        }
        vector<int> tied = bucket;
        sort(tied.begin(), tied.end());
        vector<vector<int>> result;
        result.push_back(tied);
        return result;
    }

    map<pair<int, int>, vector<int>, greater<pair<int, int>>> parts;
    for (int team : bucket) {
        int miniWins = 0;
        int miniGameDiff = 0;
        for (int other : bucket) {
            if (team == other) {
                continue;
            }
            if (state.h2hMatchWinner[team][other] == team) {
                miniWins++;
            }
            miniGameDiff += state.h2hGameWins[team][other] - state.h2hGameWins[other][team];
        }
        parts[{miniWins, miniGameDiff}].push_back(team);
    }

    vector<vector<int>> result;
    for (auto& item : parts) {
        vector<int>& tied = item.second;
        sort(tied.begin(), tied.end());
        if (tied.size() == bucket.size()) {
            result.push_back(tied);
            continue;
        }
        vector<vector<int>> resolved = resolveTieBucket(tied, state);
        result.insert(result.end(), resolved.begin(), resolved.end());
    }
    return result;
}

static vector<vector<int>> rankGroup(const vector<int>& teams,
                                     const SimulationState& state) {
    map<pair<int, int>, vector<int>, greater<pair<int, int>>> primaryBuckets;
    for (int team : teams) {
        const Record& rec = state.records[team];
        primaryBuckets[{rec.matchWins, rec.gameDiff()}].push_back(team);
    }

    vector<vector<int>> rankedBuckets;
    for (auto& item : primaryBuckets) {
        vector<int>& bucket = item.second;
        sort(bucket.begin(), bucket.end());
        vector<vector<int>> resolved = resolveTieBucket(bucket, state);
        rankedBuckets.insert(rankedBuckets.end(), resolved.begin(), resolved.end());
    }
    return rankedBuckets;
}

static long double estimateOutcomeCount(const vector<Match>& pending) {
    long double count = 1.0L;
    for (const Match& match : pending) {
        count *= possibleScores(match.bo).size();
    }
    return count;
}

static string formatPercent(long double numerator, long double denominator) {
    if (denominator == 0.0L) {
        return "0%";
    }

    ostringstream out;
    out << fixed << setprecision(4) << numerator * 100.0L / denominator;
    string text = out.str();
    while (!text.empty() && text.back() == '0') {
        text.pop_back();
    }
    if (!text.empty() && text.back() == '.') {
        text.pop_back();
    }
    if (text == "-0") {
        text = "0";
    }
    return text + "%";
}

static map<string, vector<int>> buildGroups(const DataSet& data) {
    map<string, vector<int>> groups;
    for (int i = 0; i < static_cast<int>(data.teams.size()); ++i) {
        groups[data.teams[i].group].push_back(i);
    }
    return groups;
}

static vector<Match> inferPendingMatches(const DataSet& data,
                                         const unordered_map<string, int>& id,
                                         const map<string, vector<int>>& groups) {
    unordered_map<string, bool> playedPairs;
    for (const StoredMatch& stored : data.played) {
        Match match = resolvePlayedMatch(stored, id);
        playedPairs[pairKey(match.a, match.b)] = true;
    }

    vector<Match> pending;
    for (const auto& group : groups) {
        const vector<int>& teams = group.second;
        for (int i = 0; i < static_cast<int>(teams.size()); ++i) {
            for (int j = i + 1; j < static_cast<int>(teams.size()); ++j) {
                int a = teams[i];
                int b = teams[j];
                if (!playedPairs[pairKey(a, b)]) {
                    Match match;
                    match.a = a;
                    match.b = b;
                    match.bo = 5;
                    pending.push_back(match);
                }
            }
        }
    }
    return pending;
}

static void printUsage() {
    cout << "KPL calculator stores data in " << DATA_FILE << "\n\n"
         << "Commands:\n"
         << "  kpl_calc add-team TEAM GROUP\n"
         << "  kpl_calc add-result TEAM_A TEAM_B SCORE_A SCORE_B\n"
         << "  kpl_calc list\n"
         << "  kpl_calc clear\n"
         << "  kpl_calc\n\n"
         << "Examples:\n"
         << "  .\\kpl_calc.exe add-team AG X\n"
         << "  .\\kpl_calc.exe add-result AG TTG 3 1\n"
         << "  .\\kpl_calc.exe\n";
}

static void printDataSummary(const DataSet& data) {
    unordered_map<string, int> id = buildTeamIds(data);
    map<string, vector<int>> groups = buildGroups(data);
    vector<Match> inferredPending = inferPendingMatches(data, id, groups);

    cout << "Data file: " << DATA_FILE << "\n";
    cout << "Teams: " << data.teams.size() << "\n";
    for (const Team& team : data.teams) {
        cout << "  " << team.name << " group " << team.group << "\n";
    }
    cout << "Played matches: " << data.played.size() << "\n";
    for (const StoredMatch& match : data.played) {
        cout << "  " << match.a << ' ' << match.winA << ':' << match.winB << ' ' << match.b << "\n";
    }
    cout << "Inferred pending matches: " << inferredPending.size() << "\n";
    for (const Match& match : inferredPending) {
        cout << "  " << data.teams[match.a].name << " vs "
             << data.teams[match.b].name << " BO" << match.bo << "\n";
    }
}

static int findTeam(const DataSet& data, const string& name) {
    for (int i = 0; i < static_cast<int>(data.teams.size()); ++i) {
        if (data.teams[i].name == name) {
            return i;
        }
    }
    return -1;
}

static void addTeam(DataSet& data, const string& name, const string& group) {
    int existing = findTeam(data, name);
    if (existing >= 0) {
        data.teams[existing].group = group;
        return;
    }
    data.teams.push_back(Team{name, group});
}

static void addResult(DataSet& data, const string& a, const string& b, int winA, int winB) {
    validateScore(winA, winB);
    if (findTeam(data, a) < 0 || findTeam(data, b) < 0) {
        throw runtime_error("Add both teams before adding a result.");
    }
    data.played.push_back(StoredMatch{a, b, winA, winB, 0});
}

static void printCurrentStandings(const DataSet& data,
                                  const SimulationState& state,
                                  const map<string, vector<int>>& groups) {
    cout << "Current standings\n";
    for (const auto& group : groups) {
        cout << "Group " << group.first << "\n";
        vector<vector<int>> ranked = rankGroup(group.second, state);
        int rank = 1;
        for (const vector<int>& bucket : ranked) {
            for (int team : bucket) {
                const Record& rec = state.records[team];
                cout << "  #" << rank << ' ' << data.teams[team].name
                     << "  match " << rec.matchWins << '-' << rec.matchLosses
                     << "  games " << rec.gameWins << '-' << rec.gameLosses
                     << "  diff " << rec.gameDiff();
                if (bucket.size() > 1) {
                    cout << "  tied";
                }
                cout << "\n";
            }
            rank += static_cast<int>(bucket.size());
        }
    }
    cout << "\n";
}

static int runSimulation(const DataSet& data) {
    if (data.teams.empty()) {
        cout << "No saved teams yet.\n\n";
        printUsage();
        return 0;
    }

    unordered_map<string, int> id = buildTeamIds(data);
    map<string, vector<int>> groups = buildGroups(data);

    SimulationState base(static_cast<int>(data.teams.size()));
    for (const StoredMatch& stored : data.played) {
        Match match = resolvePlayedMatch(stored, id);
        applyMatch(base, match);
    }

    vector<Match> pending = inferPendingMatches(data, id, groups);

    printCurrentStandings(data, base, groups);

    if (pending.empty()) {
        cout << "No pending matches. Showing current standings only.\n";
        return 0;
    }

    int n = static_cast<int>(data.teams.size());
    const long double maxOutcomes = 5000000.0L;
    for (const auto& group : groups) {
        vector<Match> groupPending;
        for (const Match& match : pending) {
            if (data.teams[match.a].group == group.first &&
                data.teams[match.b].group == group.first) {
                groupPending.push_back(match);
            }
        }

        const long double outcomeCount = estimateOutcomeCount(groupPending);
        if (outcomeCount > maxOutcomes) {
            cout << "Group " << group.first << " pending outcome count is about "
                 << fixed << setprecision(0) << outcomeCount << ", above the current limit "
                 << maxOutcomes << ".\n\n";
            continue;
        }

        vector<vector<long double>> rankProb(n, vector<long double>(n + 1, 0.0L));
        vector<long double> tiebreakProb(n, 0.0L);
        vector<long double> top2Prob(n, 0.0L);
        vector<long double> top4Prob(n, 0.0L);
        vector<long double> aGroupProb(n, 0.0L);
        long double totalWeight = 0.0L;

        function<void(int, SimulationState)> dfs = [&](int idx, SimulationState state) {
            if (idx == static_cast<int>(groupPending.size())) {
                totalWeight += 1.0L;
                vector<vector<int>> ranked = rankGroup(group.second, state);
                int rankStart = 1;
                for (const vector<int>& bucket : ranked) {
                    int size = static_cast<int>(bucket.size());
                    long double share = 1.0L / size;
                    for (int team : bucket) {
                        if (size > 1) {
                            tiebreakProb[team] += 1.0L;
                        }
                        for (int r = rankStart; r < rankStart + size; ++r) {
                            rankProb[team][r] += share;
                            if (r <= 2) {
                                top2Prob[team] += share;
                            }
                            if (r <= 4) {
                                top4Prob[team] += share;
                            }
                            if (r >= 3 && r <= 4) {
                                aGroupProb[team] += share;
                            }
                        }
                    }
                    rankStart += size;
                }
                return;
            }

            for (auto [winA, winB] : possibleScores(groupPending[idx].bo)) {
                SimulationState nextState = state;
                Match match = groupPending[idx];
                match.winA = winA;
                match.winB = winB;
                applyMatch(nextState, match);
                dfs(idx + 1, nextState);
            }
        };

        dfs(0, base);

        cout << "Group " << group.first << "\n";
        cout << "Simulated outcomes: " << fixed << setprecision(0) << totalWeight
             << " | inferred pending: " << groupPending.size() << "\n";
        int groupSize = static_cast<int>(group.second.size());
        cout << left << setw(12) << "Team";
        for (int r = 1; r <= groupSize; ++r) {
            cout << right << setw(10) << ("#" + to_string(r));
        }
        cout << right << setw(12) << "Tiebreak"
             << setw(12) << "S(top2)"
             << setw(14) << "S/A(top4)"
             << setw(14) << "A(rank3-4)" << "\n";
        for (int team : group.second) {
            cout << left << setw(12) << data.teams[team].name;
            for (int r = 1; r <= groupSize; ++r) {
                cout << right << setw(10) << formatPercent(rankProb[team][r], totalWeight);
            }
            auto pctText = [&](long double value) {
                return formatPercent(value, totalWeight);
            };
            cout << right << setw(12) << pctText(tiebreakProb[team])
                 << setw(12) << pctText(top2Prob[team])
                 << setw(14) << pctText(top4Prob[team])
                 << setw(14) << pctText(aGroupProb[team]);
            cout << "\n";
        }
        cout << "\n";
    }
    return 0;
}

int main(int argc, char* argv[]) {
    ios::sync_with_stdio(false);
    cin.tie(nullptr);

    try {
        DataSet data = loadData(DATA_FILE);

        if (argc == 1) {
            return runSimulation(data);
        }

        string command = argv[1];
        if (command == "help" || command == "--help" || command == "-h") {
            printUsage();
            return 0;
        }

        if (command == "list") {
            printDataSummary(data);
            return 0;
        }

        if (command == "clear") {
            saveData(DATA_FILE, DataSet{});
            cout << "Cleared " << DATA_FILE << ".\n";
            return 0;
        }

        if (command == "add-team") {
            if (argc != 4) {
                throw runtime_error("Usage: kpl_calc add-team TEAM GROUP");
            }
            addTeam(data, argv[2], argv[3]);
            saveData(DATA_FILE, data);
            cout << "Saved team " << argv[2] << " in group " << argv[3] << ".\n";
            return 0;
        }

        if (command == "add-result") {
            if (argc != 6) {
                throw runtime_error("Usage: kpl_calc add-result TEAM_A TEAM_B SCORE_A SCORE_B");
            }
            addResult(data, argv[2], argv[3], stoi(argv[4]), stoi(argv[5]));
            saveData(DATA_FILE, data);
            cout << "Saved result " << argv[2] << ' ' << argv[4] << ':'
                 << argv[5] << ' ' << argv[3] << ".\n";
            return 0;
        }

        throw runtime_error("Unknown command: " + command);
    } catch (const exception& ex) {
        cerr << "Error: " << ex.what() << "\n\n";
        printUsage();
        return 1;
    }
}
