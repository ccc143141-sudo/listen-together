// Claude 桌面版会在这台 Mac 上留一份聊天缓存（LevelDB 格式）。这里只负责把它一块块解开，不写、不改。
import Foundation

enum Cache {
    struct Broken: Error {}

    struct Reader {                                                       // 读到外面去就报错，不会闪退
        let b: [UInt8]; var i: Int
        mutating func byte() throws -> UInt8 { guard i >= 0, i < b.count else { throw Broken() }; i += 1; return b[i - 1] }
        mutating func number() throws -> Int { var r = 0, s = 0; while s < 56 { let c = Int(try byte()); r |= (c & 127) << s; s += 7; if c < 128 { return r } }; throw Broken() }
        mutating func small(_ n: Int) throws -> Int { var r = 0; for k in 0..<n { r |= Int(try byte()) << (8 * k) }; return r }
    }

    static func unsnap(_ b: [UInt8], _ from: Int = 0) throws -> [UInt8] { // snappy 解压
        var r = Reader(b: b, i: from); let n = try r.number(); if n > 200_000_000 { throw Broken() }
        return try [UInt8](unsafeUninitializedCapacity: n) { out, done in
            var o = 0; defer { done = o }
            while r.i < b.count, o < n {
                let t = Int(try r.byte()), k = t & 3
                if k == 0 {
                    var size = t >> 2; if size >= 60 { size = try r.small(size - 59) }; size += 1
                    guard r.i + size <= b.count, o + size <= n else { throw Broken() }
                    b.withUnsafeBufferPointer { _ = memcpy(out.baseAddress! + o, $0.baseAddress! + r.i, size) }; r.i += size; o += size; continue
                }
                let size: Int, off: Int
                if k == 1 { size = (t >> 2 & 7) + 4; off = (t >> 5) << 8 | Int(try r.byte()) } else { size = (t >> 2) + 1; off = try r.small(2 * k - 2) }
                guard off > 0, off <= o, o + size <= n else { throw Broken() }
                for j in o..<o + size { out[j] = out[j - off] }; o += size
            }
        }
    }

    static func pieces(_ file: URL) throws -> [[UInt8]] {                 // 一个缓存文件里能解开的几块
        let b = [UInt8](try Data(contentsOf: file))
        if file.path.contains(".indexeddb.blob") {
            for at in 0..<max(0, min(14, b.count - 3)) where b[at] == 0xff && b[at + 1] == 0x11 && b[at + 2] == 0x02 { return [try unsnap(b, at + 3)] }
            return [b]
        }
        if file.pathExtension == "log" { return [b] }
        guard file.pathExtension == "ldb", b.count > 48 else { return [] }
        func block(_ o: Int, _ n: Int) throws -> [UInt8] { guard o >= 0, n >= 0, o + n < b.count else { throw Broken() }; let c = Array(b[o..<o + n]); return b[o + n] == 1 ? try unsnap(c) : c }
        var foot = Reader(b: Array(b[(b.count - 48)...]), i: 0); _ = try foot.number(); _ = try foot.number()
        let off = try foot.number(), index = try block(off, try foot.number()); guard index.count >= 4 else { return [] }
        var tail = Reader(b: index, i: index.count - 4); let end = index.count - 4 - 4 * (try tail.small(4)); var r = Reader(b: index, i: 0), out = [[UInt8]]()
        while r.i < end {
            _ = try r.number(); let more = try r.number(), size = try r.number(); r.i += more; let next = r.i + size
            let o = try r.number(), n = try r.number(); r.i = next
            if let one = try? block(o, n) { out.append(one) }
        }
        return out
    }

    static func find(_ what: [UInt8], in b: [UInt8], from: Int, to: Int? = nil) -> Int? {
        let end = min(to ?? b.count, b.count); guard from >= 0, end - from >= what.count else { return nil }
        return b.withUnsafeBytes { p in memmem(p.baseAddress! + from, end - from, what, what.count).map { p.baseAddress!.distance(to: $0) } }
    }
    private static func words(_ b: [UInt8], _ at: Int, _ end: Int) -> String {
        var r = Reader(b: b, i: at); while r.i < end, b[r.i] == 0 { r.i += 1 }
        guard r.i < end else { return "" }; let kind = b[r.i]; r.i += 1; guard kind == 0x22 || kind == 0x63, let n = try? r.number(), n >= 0, r.i + n <= end else { return "" }
        let s = b[r.i..<r.i + n]
        return kind == 0x22 ? String(String.UnicodeScalarView(s.map { Unicode.Scalar($0) })) : String(decoding: stride(from: s.startIndex, to: s.endIndex - 1, by: 2).map { UInt16(s[$0]) | UInt16(s[$0 + 1]) << 8 }, as: UTF16.self)
    }

    // 从一块里挑出“人说的”那些话：[什么时候（UTC）: 说了什么]
    static func human(_ b: [UInt8], _ got: inout [String: String]) {
        let mark = Array("\"\u{6}sender\"".utf8), when = Array("\"\ncreated_at\"".utf8), text = Array("\"\u{4}text".utf8), who = Array("human".utf8), bot = Array("assistant".utf8); var at = 0, last = 0
        while let m = find(mark, in: b, from: at) {
            let v = m + mark.count + 1, mine = v + who.count <= b.count && Array(b[v..<v + who.count]) == who, theirs = !mine && v + bot.count <= b.count && Array(b[v..<v + bot.count]) == bot
            guard mine || theirs else { at = m + 1; continue }
            let from = last, end = v + (mine ? who.count : bot.count); at = end; last = end
            guard mine, let c = find(when, in: b, from: end, to: end + 600), c + when.count + 20 <= b.count else { continue }
            let key = String(decoding: b[(c + when.count + 1)..<(c + when.count + 20)], as: UTF8.self); guard key.hasPrefix("20"), key.count == 19 else { continue }
            var best = "", i = from; while let t = find(text, in: b, from: i, to: m) { let s = words(b, t + text.count, m); if s.count > best.count { best = s }; i = t + text.count }
            if best.count >= (got[key] ?? "").count { got[key] = best }
        }
    }
}
