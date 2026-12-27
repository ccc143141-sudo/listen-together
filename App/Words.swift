// 今天你亲手打给 Claude 和 GPT 的字（不读它们的回答）。两个开关都关着时，什么也不读。
import Foundation
import SQLite3

final class Words {
    struct Line: Equatable { let at: Date, to: String, text: String }
    var tell: ([String: Any]) -> Void = { _ in }
    private let q = DispatchQueue(label: "words", qos: .utility), home = FileManager.default.homeDirectoryForCurrentUser
    private var on = false, claude = false, gpt = false, day = Date.distantPast, turn = 0, shown: [String] = []
    private var seen: [String: (at: Int, auto: Bool)] = [:], code: [Line] = [], codex: [Line] = [], chat: [Line] = [], window: [Line] = []
    private var chatMark = "", chatAt = Date.distantPast, reader: Follow?, want = false, met = Set<String>()
    private var talk: [String: Int] = [:], heard: [String: Line] = [:]                      // ChatGPT 窗口里：哪段时间说了几句；看得见字的那几句

    func start(claude c: Bool, gpt g: Bool) { q.async { [self] in on = true; shown = ["?"]; use(c, g) } }
    func set(claude c: Bool, gpt g: Bool) { q.async { [self] in if on { use(c, g) } } }
    func stop() { q.sync { on = false; turn += 1; forget(); reader?.stop(); reader = nil } }
    func ask() { q.async { [self] in if let r = reader, r.alive { r.say("ask\n") } else { want = true } } }                               // 请系统弹框，带人去开关那里
    private func forget() { seen = [:]; code = []; codex = []; chat = []; window = []; met = []; talk = [:]; heard = [:]; chatMark = "" }

    private func use(_ c: Bool, _ g: Bool) {
        if c != claude || g != gpt { forget() }
        claude = c; gpt = g; turn += 1
        if gpt { if reader == nil { watch() } } else { reader?.stop(); reader = nil }
        look(turn)
    }
    // 一天从凌晨四点算起：熬夜到一两点说的话，还算今天
    static func dawn(_ now: Date = Date()) -> Date { let c = Calendar.current; return c.date(bySettingHour: 4, minute: 0, second: 0, of: now.addingTimeInterval(-4 * 3600)) ?? c.startOfDay(for: now) }
    private func look(_ me: Int) {
        guard on, me == turn else { return }
        let today = Self.dawn(); if today != day { day = today; forget() }
        if claude { files(home.appendingPathComponent(".claude/projects"), deep: 2, Self.CLAUDE, Self.maybeClaude) { [self] d, _ in if let t = Self.fromClaude(d) { code.append(t) } }; desktop() }
        if gpt { files(home.appendingPathComponent(".codex/sessions"), deep: 9, Self.CODEX, { _, _ in true }) { [self] d, auto in if let t = Self.fromCodex(d, &auto) { codex.append(t) } } }
        send(); q.asyncAfter(deadline: .now() + 20) { [self] in look(me) }
    }
    private func send() {
        let typed = Set(codex.map(\.text)), other = window.filter { !typed.contains($0.text) }, spoken = other.count + talk.values.reduce(0, +)       // Codex 的话已经从它自己的记录里数过，窗口里看到的不再数一遍
        let titles = gpt ? Self.catalog(home).map { String(Self.clean($0.title).prefix(40)) } : [], new = ["\(claude) \(gpt) \(code.count) \(chat.count) \(codex.count) \(spoken) \(heard.count)"] + titles
        if new == shown { return }; shown = new
        let all = (code + codex + chat + other + heard.values).filter { $0.at >= day }.sorted { $0.at < $1.at }, clock = DateFormatter(); clock.dateFormat = "HH:mm"
        let e: [String: Any] = ["type": "chat", "on": claude || gpt, "code": code.count, "claude": chat.count, "codex": codex.count, "gpt": spoken, "talks": titles.count, "titles": Array(titles.suffix(8)),
                                "lines": all.suffix(28).map { ["to": $0.to, "at": clock.string(from: $0.at), "text": $0.text, "ms": $0.at.timeIntervalSince1970 * 1000] as [String: Any] }]
        DispatchQueue.main.async { self.tell(e) }
    }

    // ---- 抹掉网址、邮箱、长号码 ----
    private static func rx(_ p: String, _ o: NSRegularExpression.Options = []) -> NSRegularExpression { try! NSRegularExpression(pattern: p, options: o) }
    private static let NOTE = rx("<system-reminder>.*?</system-reminder>", .dotMatchesLineSeparators), TAG = rx("</?[A-Za-z][\\w-]*[^<>]*>"), HIDE = rx("https?://\\S+|\\S+@\\S+\\.\\S+|[A-Za-z0-9+/_=-]{28,}|\\d[\\d -]{7,}\\d"), GAP = rx("\\s+")
    static func clean(_ raw: String) -> String {
        var s = raw.components(separatedBy: "## My request for Codex:").last ?? raw; if s.utf16.count > 60000 { s = String(s.prefix(30000)) }
        for (r, with) in [(NOTE, " "), (TAG, " "), (HIDE, "…"), (GAP, " ")] { s = r.stringByReplacingMatches(in: s, range: NSRange(s.startIndex..., in: s), withTemplate: with) }
        return String(s.trimmingCharacters(in: .whitespacesAndNewlines).prefix(160))
    }
    private static let ISO = ([[.withInternetDateTime, .withFractionalSeconds], [.withInternetDateTime]] as [ISO8601DateFormatter.Options]).map { o in let f = ISO8601DateFormatter(); f.formatOptions = o; return f }
    private static func date(_ s: Any?) -> Date? { (s as? String).flatMap { t in ISO.lazy.compactMap { $0.date(from: t) }.first } }
    private static func joined(_ c: Any?) -> String { c as? String ?? (c as? [[String: Any]])?.compactMap { $0["text"] as? String }.joined(separator: " ") ?? "" }
    private static func line(_ d: [String: Any], _ to: String, _ raw: String) -> Line? { let t = clean(raw); guard !t.isEmpty, let at = date(d["timestamp"]) else { return nil }; return Line(at: at, to: to, text: t) }

    // ---- Claude Code 和 Codex：每个对话是一个只会变长的文件，记住读到哪，下次接着读 ----
    private func files(_ root: URL, deep: Int, _ marks: [Needle], _ maybe: (UnsafePointer<UInt8>, Int) -> Bool, _ each: ([String: Any], inout Bool) -> Void) {
        guard let all = FileManager.default.enumerator(at: root, includingPropertiesForKeys: [.contentModificationDateKey, .fileSizeKey], options: [.skipsHiddenFiles]) else { return }
        for case let f as URL in all {
            if all.level >= deep { all.skipDescendants() }
            guard f.pathExtension == "jsonl", let v = try? f.resourceValues(forKeys: [.contentModificationDateKey, .fileSizeKey]), let m = v.contentModificationDate, m >= day else { continue }
            var (at, auto) = seen[f.path] ?? (0, false); guard (v.fileSize ?? 0) > at, let d = try? Data(contentsOf: f, options: .mappedIfSafe), d.count > at else { continue }
            autoreleasepool {
                d.withUnsafeBytes { raw in
                    let p = raw.baseAddress!.assumingMemoryBound(to: UInt8.self); let end = lineStart(p, at, raw.count); if end <= at { return }                       // 最后半行还没写完，下次再读
                    var next = marks.map { $0.find(p, at, end) ?? end }        // 直接跳到像人打的那几行
                    while let m = next.min(), m < end {
                        let a = lineStart(p, at, m), n = UnsafeRawPointer(p).distance(to: UnsafeRawPointer(memchr(p + m, 10, end - m)!)) - a
                        if maybe(p + a, n), let o = (try? JSONSerialization.jsonObject(with: Data(bytes: p + a, count: n))) as? [String: Any] { each(o, &auto) }
                        at = a + n + 1; for (i, k) in marks.enumerated() where next[i] < at { next[i] = k.find(p, at, end) ?? end }
                    }
                    at = end
                }
            }
            seen[f.path] = (at, auto)
        }
        code.removeAll { $0.at < day }; codex.removeAll { $0.at < day }
    }
    // 先粗看一眼这一行像不像人打的，像的才细读（这些文件加起来能有一个多 G）
    private static let CLAUDE = [Needle("\"human\""), Needle("\"type\":\"user\"")], CODEX = [Needle("UserMessage"), Needle("session_meta")], NOT = ["\"tool_result\"", "\"origin\":", "\"turnOrigin\"", "\"isCompactSummary\"", "\"promptSource\""].map(Needle.init)
    private static func maybeClaude(_ p: UnsafePointer<UInt8>, _ n: Int) -> Bool { CLAUDE[0].find(p, 0, n) != nil || !NOT.contains { $0.find(p, 0, n) != nil } }
    private static func fromClaude(_ d: [String: Any]) -> Line? {
        if d["isMeta"] as? Bool == true || d["isSidechain"] as? Bool == true { return nil }
        let who = (d["origin"] as? [String: Any])?["kind"] as? String, a = d["attachment"] as? [String: Any]
        if a?["type"] as? String == "queued_command" { return (a?["origin"] as? [String: Any])?["kind"] as? String == "human" ? line(d, "Claude", joined(a?["prompt"])) : nil }      // 它干活时你插进来的话
        guard d["type"] as? String == "user" else { return nil }
        let said = joined((d["message"] as? [String: Any])?["content"])
        if who == "human" { return line(d, "Claude", said) }
        // 旧一点的 Claude Code 没写是谁说的，就只认干干净净的一句话
        return ["origin", "turnOrigin", "toolUseResult", "isCompactSummary", "promptSource"].allSatisfy { d[$0] == nil } && d["userType"] as? String == "external" && !said.hasPrefix("<") && !said.hasPrefix("[Request") && !said.hasPrefix("Caveat:") ? line(d, "Claude", said) : nil
    }
    private static func fromCodex(_ d: [String: Any], _ auto: inout Bool) -> Line? {
        let p = d["payload"] as? [String: Any] ?? [:]
        if d["type"] as? String == "session_meta" { auto = p["originator"] as? String == "codex_exec" }       // 程序自动跑的，不是你打的
        guard !auto, let item = p["item"] as? [String: Any], item["type"] as? String == "UserMessage" else { return nil }
        return line(d, "GPT", joined(item["content"]))
    }

    // ---- 普通 Claude 聊天 ----
    private func desktop() {
        let root = home.appendingPathComponent("Library/Application Support/Claude/IndexedDB"); var all = [URL](), new = Date.distantPast
        for d in (try? FileManager.default.contentsOfDirectory(at: root, includingPropertiesForKeys: nil)) ?? [] where d.lastPathComponent.hasPrefix("https_claude.ai_0.") {
            for case let f as URL in FileManager.default.enumerator(at: d, includingPropertiesForKeys: [.isRegularFileKey, .contentModificationDateKey]) ?? .init() { if let v = try? f.resourceValues(forKeys: [.isRegularFileKey, .contentModificationDateKey]), v.isRegularFile == true { all.append(f); new = max(new, v.contentModificationDate ?? new) } }
        }
        let mark = "\(new.timeIntervalSince1970) \(all.count)"; if mark == chatMark || !chatMark.isEmpty && Date().timeIntervalSince(chatAt) < 45 { return }      // 没变化，或刚看过，就不重读
        chatMark = mark; chatAt = Date(); var got = [String: String]()
        for f in all { autoreleasepool { for b in (try? Cache.pieces(f)) ?? [] { Cache.human(b, &got) } } }
        chat = got.compactMap { k, t in Self.line(["timestamp": k + "Z"], "Claude", t) }.filter { $0.at >= day }.sorted { $0.at < $1.at }
    }

    // ---- ChatGPT：标题在本机有一份清单；里面的话只能从它开着的窗口里看，要先在系统设置里点头 ----
    static func catalog(_ home: URL) -> [(title: String, id: String, new: Bool)] {       // 今天动过的对话：标题、编号、是不是今天新开的
        let path = home.appendingPathComponent(".codex/sqlite/codex.db").path; var db: OpaquePointer?, s: OpaquePointer?, out = [(String, String, Bool)]()
        guard FileManager.default.fileExists(atPath: path), sqlite3_open_v2(path, &db, SQLITE_OPEN_READONLY, nil) == SQLITE_OK else { sqlite3_close(db); return [] }
        defer { sqlite3_finalize(s); sqlite3_close(db) }; sqlite3_busy_timeout(db, 2000)
        guard sqlite3_prepare_v2(db, "select display_title, thread_id, source_created_at, source_updated_at from local_thread_catalog where source_kind = 'chatgpt'", -1, &s, nil) == SQLITE_OK else { return [] }
        let dawn = dawn(); func day(_ i: Int32) -> Bool { let t = sqlite3_column_type(s, i); if t == SQLITE_TEXT { return date(String(cString: sqlite3_column_text(s, i))).map { $0 >= dawn } ?? false }; let v = sqlite3_column_double(s, i); return t != SQLITE_NULL && Date(timeIntervalSince1970: v > 1e11 ? v / 1000 : v) >= dawn }
        while sqlite3_step(s) == SQLITE_ROW { guard let t = sqlite3_column_text(s, 0), day(3) else { continue }; out.append((String(cString: t), sqlite3_column_text(s, 1).map { String(cString: $0) } ?? "-", day(2))) }
        return out
    }
    private struct Row { let depth: Int, role: String, text: String, css: String, id: String, url: String }
    private static let YOU = rx("^\\s*(?:(?:你|您)(?:说|說)[了道]?|You said)\\s*[:：]?\\s*$", .caseInsensitive), THEY = rx("^\\s*ChatGPT\\s*(?:说|說|said)[了道]?\\s*[:：]?\\s*$", .caseInsensitive), BUBBLE = rx("(?:bg|text)-user-message|user-message-bubble")
    private static func hit(_ r: NSRegularExpression, _ s: String) -> Bool { r.firstMatch(in: s, range: NSRange(s.startIndex..., in: s)) != nil }
    private static func mine(_ rows: [Row]) -> [String] {                                 // 从窗口文字里只挑“你说”的那几段
        var out = [String](), now: String?, floor = 0, by = ""
        for r in rows {
            let words = r.role == "AXHeading" || r.role == "AXStaticText"
            if let n = now, by == "bubble", r.depth <= floor { out.append(n); now = nil }
            if words, hit(YOU, r.text) { if let n = now, !n.isEmpty { out.append(n) }; now = ""; by = "mark" }
            else if hit(BUBBLE, r.css), (now ?? "").isEmpty { now = ""; floor = r.depth; by = "bubble" }
            else if now != nil, by == "mark", r.role == "AXHeading" || r.role == "AXButton" || words && hit(THEY, r.text) { if let n = now, !n.isEmpty { out.append(n); now = nil } }
            else if now != nil, r.role == "AXStaticText" { now! += " " + r.text }
        }
        return (out + [now ?? ""]).map(clean).filter { !$0.isEmpty }
    }
    // 现在的窗口一句一行：样式名里带 self 的是你说的。滚出画面的那些只剩空行，但行还在，所以数得全；每隔一阵子，中间写一行时间，像“今天 4:46”
    private static let STAMP = rx("^(.{0,16}?)(\\d{1,2})[:：](\\d{2})\\s*([ap]\\.?m\\.?)?$", .caseInsensitive)
    private static func stamp(_ raw: String) -> Date?? {                                   // 不是时间：nil；是别的日子：.some(nil)
        let s = raw.trimmingCharacters(in: .whitespacesAndNewlines); guard s.count < 28, let m = STAMP.firstMatch(in: s, range: NSRange(s.startIndex..., in: s)) else { return nil }
        let g = (1...4).map { i in Range(m.range(at: i), in: s).map { s[$0].lowercased() } ?? "" }, has = { (w: [String]) in w.contains { g[0].contains($0) } }; guard var h = Int(g[1]), let n = Int(g[2]), h < 24, n < 60 else { return nil }
        if h < 12, g[3].hasPrefix("p") || has(["下午", "晚上", "中午"]) { h += 12 } else if h == 12, g[3].hasPrefix("a") || has(["上午", "凌晨"]) { h = 0 }
        let back = has(["昨天", "yesterday"]) ? 1 : has(["今天", "today"]) || !g[0].contains { $0.isLetter || $0.isNumber } ? 0 : nil, c = Calendar.current
        return .some(back.flatMap { c.date(byAdding: .day, value: -$0, to: Date()) }.flatMap { c.date(bySettingHour: h, minute: n, second: 0, of: $0) })
    }
    private static func has(_ r: Row, _ name: String) -> Bool { r.css.split(separator: " ").contains { $0 == name } }
    private func bubbles(_ rows: [Row], fresh: Bool) -> Int {                                // 新窗口：数今天你说了几句，看得见的把字也记下
        var line = Int.max, when: Date? = nil, label = "", n = 0, count = [String: Int](), now: (i: Int, text: String)?, inside = Int.max, stamped = false, before = 0
        func close() { defer { now = nil; inside = .max }; guard let k = now, let at = when else { return }; let t = Self.clean(k.text), key = "\(label)#\(k.i)"; if !t.isEmpty, heard[key] == nil { heard[key] = Line(at: k.i >= talk[label] ?? .max ? Date() : at.addingTimeInterval(Double(k.i)), to: "GPT", text: t) } }
        for r in rows {
            if Self.has(r, "message-row") { close(); line = r.depth; if Self.has(r, "self") { if stamped { now = (n, "") } else { before += 1 }; n += 1; if when != nil { count[label] = n } } }
            else if r.role == "AXStaticText", line == .max || r.depth <= line + 1, let s = Self.stamp(r.text) { close(); stamped = true; n = 0; label = r.text; when = s.flatMap { $0 >= day ? $0 : nil } }
            else if now != nil { if Self.has(r, "message-bubble") { inside = r.depth } else if r.depth <= inside { inside = .max } else if r.role == "AXStaticText" { now!.text += " " + r.text } }
        }
        close(); if !stamped, fresh, before > 0 { count["…"] = before }                         // 刚开的对话，还没有写时间的那一行
        for (k, v) in count { talk[k] = max(talk[k] ?? 0, v) }
        return count.values.reduce(0, +)
    }
    private func watch() {
        let app = Bundle.main.bundleURL.appendingPathComponent("Contents/Helpers/一起听：读 ChatGPT.app/Contents/MacOS/reader").path
        guard FileManager.default.isExecutableFile(atPath: app) else { return tellGPT(["ok": false, "why": "missing"]) }
        weak var me: Follow?                                             // 只有眼下这一个走了才重新叫，不然会越叫越多
        let f = Follow(app, ["30"], line: { [weak self] e in self?.q.async { self?.read(e) } }, over: { [weak self] in self?.q.asyncAfter(deadline: .now() + 1) { guard let self, self.on, self.gpt, let me, self.reader === me else { return }; self.watch() } })
        me = f; reader = f; if !f.run() { reader = nil; tellGPT(["ok": false, "why": "missing"]) }
    }
    private func tellGPT(_ e: [String: Any]) { DispatchQueue.main.async { self.tell(e.merging(["type": "gpt"]) { $1 }) } }
    private func read(_ e: [String: Any]) {
        guard on, gpt else { return }
        if e["t"] as? String == "access" { let ok = e["ok"] as? Bool ?? false; if want { want = false; if !ok { reader?.say("ask\n") } }; return tellGPT(["ok": ok]) }
        guard e["t"] as? String == "rows" else { return }
        let rows = (e["rows"] as? [[Any]] ?? []).compactMap { r in r.count < 7 ? nil : Row(depth: r[0] as? Int ?? 0, role: r[1] as? String ?? "", text: r[3] as? String ?? "", css: r[4] as? String ?? "", id: r[5] as? String ?? "", url: r[6] as? String ?? "") }
        // 只要今天新说的：今天新开的对话全算；翻开的旧对话，只算之后新加在最后的
        let told = Self.mine(rows), fresh = Self.catalog(home).filter { $0.new }.contains { t in rows.contains { $0.id.contains(t.id) || $0.url.contains(t.id) || $0.text == t.title && ["AXWebArea", "AXWindow", "AXHeading"].contains($0.role) } }
        if rows.contains(where: { Self.has($0, "message-row") }) { let n = bubbles(rows, fresh: fresh); tellGPT(["ok": true, "open": true, "rows": rows.count, "mine": n]); return send() }
        let new = (fresh ? told : told.lastIndex { met.contains($0) }.map { Array(told[($0 + 1)...]) } ?? []).filter { !met.contains($0) }
        met.formUnion(told); window += new.map { Line(at: Date(), to: "GPT", text: $0) }
        tellGPT(["ok": true, "open": e["running"] as? Bool ?? false, "rows": rows.count, "mine": told.count]); send()
    }
}

private func lineStart(_ p: UnsafePointer<UInt8>, _ from: Int, _ at: Int) -> Int { var i = at; while i > from, p[i - 1] != 10 { i -= 1 }; return i }
private struct Needle {                                                                   // 在很长的字节里快快地找一小段：从后往前比，对不上就大步跳
    let b: [UInt8], skip: [Int]
    init(_ s: String) { b = Array(s.utf8); var k = [Int](repeating: b.count, count: 256); for (i, c) in b.dropLast().enumerated() { k[Int(c)] = b.count - 1 - i }; skip = k }
    func find(_ p: UnsafePointer<UInt8>, _ from: Int, _ to: Int) -> Int? {
        let m = b.count, last = b[m - 1]; var i = from + m - 1
        return skip.withUnsafeBufferPointer { skip in while i < to { let c = p[i]; if c == last, memcmp(p + (i - m + 1), b, m) == 0 { return i - m + 1 }; i += skip[Int(c)] }; return nil }
    }
}
