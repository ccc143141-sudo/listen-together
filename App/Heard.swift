// 一首歌听到现在的总账。每听一段就加进来，照合起来的说，越听越准。
import Foundation

struct Heard {
    private var all = [Double](repeating: 0, count: 12), bass = [Double](repeating: 0, count: 12), meter = [Int: Int](), looks = [Look](), upTo = 0.0, kick = 0.0, kicked = 0, times = 0, slow = 0
    private static let ENOUGH = 80, MINUTE = 20                        // 听满四分钟就够了；一分钟是二十格

    // sound 是最近一分钟，end 是它结束的时刻。回来的是给页面的消息，和这一段里哪一秒有一拍
    mutating func add(_ sound: [Float], _ rate: Double, _ end: Double) -> (told: [String: Any], beat: Double?) {
        times += 1; var e: [String: Any] = ["type": "music", "n": times], beat: Double?
        let (x, r) = Study.thin(sound, rate), hit = Study.strikes(x, r), t = Study.tempo(hit.all).flatMap { $0.sure >= 0.4 ? $0 : nil }
        if times <= 16 { let n = Study.notes(x, r); for i in 0..<12 { all[i] += n.all[i]; bass[i] += n.bass[i] } }
        // 多快、几拍子
        if let t { kick += Study.floor(x, r, t); kicked += 1 }
        if let t, let m = Study.meter(hit.all, x, r, t) {
            meter[m.beats, default: 0] += 1; let main = meter.max { ($0.value, $0.key == 4 ? 1 : 0) < ($1.value, $1.key == 4 ? 1 : 0) }!
            if main.key == 4 || main.value > 1 { e["meter"] = main.key }                    // 三拍子、六八拍少见，听到两次才说
            if m.beats == main.key { let p = m.beats == 4 ? settle(t.bpm) : m.pace; e["by"] = m.beats; e["bpm"] = (p * 10).rounded() / 10; beat = m.beat }
        }
        // 什么调
        if let k = Study.key((all, bass)), k.clear >= (times > 2 ? 0 : 0.04) { e["root"] = k.root; e["minor"] = k.minor; e["ksure"] = Self.short(k.sure) }
        // 里面有什么：只听新来的这一截，听过的不重复算，不然前奏会被算上好几遍
        let long = Double(sound.count) / rate, from = max(0, upTo - end + long), k = min(Self.ENOUGH - looks.count, Int((long - from) / 3))
        if k > 0 {
            let a = Int(from * rate), full = Study.full(x, r), rush = Study.rush(hit.low)
            for (i, l) in Kind.looks(Array(sound[a..<min(sound.count, a + Int(Double(k * 3) * rate) + 1)]), rate).prefix(k).enumerated() {
                let at = Int(from / 3) + i; var l = l; l.full = full.isEmpty ? 0 : full[min(full.count - 1, at)]; l.rush = rush.isEmpty ? 0 : rush[min(rush.count - 1, at)]; looks.append(l)
            }
            upTo = end - long + from + Double(k * 3)
        }
        if !looks.isEmpty { e.merge(inside()) { $1 } }
        if kicked > 0 { e["floor"] = Self.short(kick / Double(kicked)) }
        return (e, beat)
    }

    private func inside() -> [String: Any] {
        func mean(_ v: some Collection<Look>, _ of: (Look) -> Double) -> Double { Self.short(v.reduce(0) { $0 + of($1) } / Double(v.count)) }
        var tags = [String: Double](); for k in Set(looks.flatMap { $0.tags.keys }) { let v = mean(looks) { $0.tags[k] ?? 0 }; if v > 0.03 { tags[k] = v } }
        // 鼓重不重、有没有电吉他、赶不赶，看最满的那一半，多半是副歌：整首平均的话，安静的前奏会把它冲淡
        let rich = looks.sorted { $0.full > $1.full }.prefix((looks.count + 1) / 2)
        // 民乐常常只在前奏、间奏里有，所以看最多的那一分钟里有几格
        let east = looks.indices.map { looks[$0..<min($0 + Self.MINUTE, looks.count)].filter { !$0.folk.isEmpty }.count }.max() ?? 0, sure = looks.filter { !$0.folk.isEmpty }
        var folk = [String: Double](); if !sure.isEmpty { for k in Set(sure.flatMap { $0.folk.keys }) { folk[k] = mean(sure) { $0.folk[k] ?? 0 } } }
        return ["seen": looks.count, "tags": tags, "full": mean(rich) { $0.full }, "kit": mean(rich) { $0.kit }, "wire": mean(rich) { $0.wire }, "rush": mean(rich) { $0.rush }, "east": east, "folk": folk]
    }

    private static func short(_ v: Double) -> Double { (v * 100).rounded() / 100 }
    // 同一首歌，有时听成快一倍，有时听成慢一半：每次记一票，照多数来，点头才不会忽快忽慢
    private mutating func settle(_ bpm: Double) -> Double {
        if bpm > 115 { slow -= 1; return slow >= 0 ? bpm / 2 : bpm }
        if bpm < 100 { slow += 1; return slow < 0 && bpm * 2 <= 210 ? bpm * 2 : bpm }
        return bpm
    }
}
