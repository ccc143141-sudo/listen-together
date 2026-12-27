// 从一段声音里听出：多快、几拍子、拍子落在哪、什么调。全在这台 Mac 上算。
import Accelerate
import Foundation

struct Tempo { var bpm: Double, beat: Double, sure: Double }          // beat：离这段开头几秒的地方有一拍；sure：有多大把握

final class Spectrum {                                                 // 一小截声音里，各个频率有多强
    let n: Int, half: Int
    private let log2n: vDSP_Length, setup: FFTSetup
    private var window: [Float], buf: [Float], re: [Float], im: [Float]

    init(_ n: Int) {
        self.n = n; half = n / 2; log2n = vDSP_Length(n.trailingZeroBitCount)
        setup = vDSP_create_fftsetup(log2n, FFTRadix(kFFTRadix2))!
        window = [Float](repeating: 0, count: n); buf = window
        re = [Float](repeating: 0, count: half); im = re
        vDSP_hann_window(&window, vDSP_Length(n), Int32(vDSP_HANN_DENORM))
    }
    deinit { vDSP_destroy_fftsetup(setup) }

    func of(_ x: UnsafePointer<Float>, _ out: inout [Float]) {
        vDSP_vmul(x, 1, window, 1, &buf, 1, vDSP_Length(n))
        re.withUnsafeMutableBufferPointer { r in
            im.withUnsafeMutableBufferPointer { i in
                var z = DSPSplitComplex(realp: r.baseAddress!, imagp: i.baseAddress!)
                buf.withUnsafeBytes { vDSP_ctoz($0.bindMemory(to: DSPComplex.self).baseAddress!, 2, &z, 1, vDSP_Length(half)) }
                vDSP_fft_zrip(setup, &z, 1, log2n, FFTDirection(FFT_FORWARD))
                z.imagp[0] = 0
                vDSP_zvabs(&z, 1, &out, 1, vDSP_Length(half))
            }
        }
    }
}

enum Study {
    static let FPS = 100.0                                             // 每秒看一百眼

    // 采样太密就先稀释一半或四分之三，省力气
    static func thin(_ x: [Float], _ rate: Double) -> ([Float], Double) {
        let k = max(1, Int(rate / 22000)); if k == 1 { return (x, rate) }
        let taps = 16 * k + 1, mid = Double(taps - 1) / 2, cut = 0.45 / Double(k)
        var f = (0..<taps).map { i -> Float in
            let t = Double(i) - mid, s = t == 0 ? 2 * cut : sin(2 * .pi * cut * t) / (.pi * t)
            return Float(s * (0.54 - 0.46 * cos(2 * .pi * Double(i) / Double(taps - 1))))
        }
        let all = f.reduce(0, +); f = f.map { $0 / all }
        let n = (x.count - taps) / k; if n < 1 { return ([], rate / Double(k)) }
        var out = [Float](repeating: 0, count: n)
        vDSP_desamp(x, vDSP_Stride(k), f, &out, vDSP_Length(n), vDSP_Length(taps))
        return (out, rate / Double(k))
    }

    // 哪一刻有新的声音冒出来：鼓、拨弦、换和弦。low 只看低处（三百赫兹以下）
    static func strikes(_ x: [Float], _ rate: Double) -> (all: [Float], low: [Float]) {
        let s = Spectrum(1024), hop = rate / FPS, frames = Int(Double(x.count - s.n) / hop); if frames < 200 { return ([], []) }
        let from = 30.0, to = min(10000, rate * 0.46), B = 40
        let edge = (0...B).map { Int((from * pow(to / from, Double($0) / Double(B)) / rate * Double(s.n)).rounded()) }
        var mag = [Float](repeating: 0, count: s.half), past = [[Float]](), env = [Float](repeating: 0, count: frames), low = env
        x.withUnsafeBufferPointer { p in
            for t in 0..<frames {
                s.of(p.baseAddress! + Int(Double(t) * hop), &mag)
                var now = [Float](repeating: 0, count: B)
                for b in 0..<B { let a = edge[b], z = max(a + 1, edge[b + 1]); var m: Float = 0; for i in a..<min(z, s.half) { m += mag[i] }; now[b] = log10(1 + 20 * m / Float(z - a)) }
                if t >= 2 { let q = past[t - 2]; for b in 0..<B { let up = max(0, now[b] - max(q[max(0, b - 1)], q[b], q[min(B - 1, b + 1)])); env[t] += up; if b < 16 { low[t] += up } } }
                past.append(now)
            }
        }
        // 减掉附近的平均，留下冒头的
        var sum = [Float](repeating: 0, count: frames + 1); for t in 0..<frames { sum[t + 1] = sum[t] + env[t] }
        return ((0..<frames).map { t in let a = max(0, t - 40), z = min(frames, t + 41); return max(0, env[t] - (sum[z] - sum[a]) / Float(z - a)) }, low)
    }

    // 低处每秒有几下重的，三秒一格。往前赶的歌有四五下，慢歌三下左右。拍子数快一倍还是慢一半，它都不变
    static func rush(_ low: [Float]) -> [Double] {
        guard low.count > 300 else { return [] }; let big = low.sorted()[Int(Double(low.count) * 0.985)]; var at = [Int]()
        for t in 1..<low.count - 1 where low[t] >= 0.4 * big && low[t] >= low[t - 1] && low[t] > low[t + 1] { if let l = at.last, t - l < 8 { if low[t] > low[l] { at[at.count - 1] = t } } else { at.append(t) } }
        return stride(from: 0, to: low.count, by: 300).map { a in Double(at.filter { $0 >= a && $0 < a + 300 }.count) * 100 / Double(min(300, low.count - a)) }
    }

    static func tempo(_ env: [Float]) -> Tempo? {
        let n = env.count, most = min(n / 2, 980); if n < 800 { return nil }
        var ac = [Float](repeating: 0, count: most + 1)
        env.withUnsafeBufferPointer { p in for l in 0...most { var d: Float = 0; vDSP_dotpr(p.baseAddress!, 1, p.baseAddress! + l, 1, &d, vDSP_Length(n - l)); ac[l] = d / Float(n - l) } }
        guard ac[0] > 1e-9 else { return nil }
        for l in stride(from: most, through: 0, by: -1) { ac[l] /= ac[0] }
        var soft = ac; for l in 1..<most { soft[l] = (ac[l - 1] + 2 * ac[l] + ac[l + 1]) / 4 }
        func at(_ l: Double) -> Double { let i = Int(l); return i + 1 > most ? 0 : Double(soft[i]) * (1 - l + Double(i)) + Double(soft[i + 1]) * (l - Double(i)) }
        // 每种快慢打个分：隔一拍、两拍、三拍、四拍都像，才算数
        var best = (0.0, 0.0), all = [Double]()
        func like(_ bpm: Double) -> Double { let p = FPS * 60 / bpm; return (at(p) + 0.9 * at(2 * p) + 0.6 * at(3 * p) + 0.8 * at(4 * p) + 0.8 * at(8 * p)) / 4.1 }
        func usual(_ bpm: Double) -> Double { exp(-0.5 * pow(log2(bpm / 112) / 0.95, 2)) }                     // 不快不慢的更常见
        for bpm in stride(from: 50.0, through: 210, by: 0.5) { let s = like(bpm) * usual(bpm); all.append(s); if s > best.0 { best = (s, bpm) } }
        guard best.0 > 0 else { return nil }
        // 八分音符一个接一个敲的快歌，隔三下也像一拍，会听成三分之二那么快。和差一半的速度当面比一次，这时不管哪个更常见
        for k in [1.5, 0.75] { let near = stride(from: best.1 * k - 2, through: best.1 * k + 2, by: 0.5).filter { $0 >= 50 && $0 <= 210 }; if let b = near.max(by: { like($0) < like($1) }), like(b) > 1.03 * like(best.1) { best = (like(b) * usual(b), b); break } }
        let mean = all.reduce(0, +) / Double(all.count), fine = align(env, best.1 * 0.975, best.1 * 1.025, 101)
        var bpm = fine.0, o = fine.1
        if bpm > 115 {                                                 // 一强一弱交替，人会按慢的数
            let step = FPS * 60 / bpm, k = Int((Double(n) - o) / step) - 1; var a: Float = 0, b: Float = 0
            for i in 0..<k { let v = env[Int(Double(i) * step + o)]; if i % 2 == 0 { a += v } else { b += v } }
            if min(a, b) < 0.7 * max(a, b) { if b > a { o += step }; bpm /= 2 }
        }
        return Tempo(bpm: bpm, beat: o / FPS + 0.031, sure: (best.0 - mean) / max(0.02, best.0 + mean) * min(1, best.0 * 6))
    }

    // 对准拍子：快慢微调，再找从哪一格开始数，拍子上的声音最多
    static func align(_ env: [Float], _ from: Double, _ to: Double, _ steps: Int) -> (Double, Double) {
        var wide = env; for t in 1..<env.count - 1 { wide[t] = 0.5 * env[t - 1] + env[t] + 0.5 * env[t + 1] }
        var best: (Float, Double, Double) = (-1, from, 0)
        for i in 0..<steps {
            let bpm = from + (to - from) * Double(i) / Double(max(1, steps - 1)), step = FPS * 60 / bpm, k = Int(Double(env.count) / step) - 1
            var h = [Float](repeating: 0, count: Int(step))
            for o in 0..<Int(step) { var s: Float = 0; for j in 0..<k { s += wide[Int(Double(j) * step) + o] }; s /= Float(k); h[o] = s }
            let half = Int(step / 2); for o in 0..<Int(step) { let s = h[o] + 0.3 * h[(o + half) % Int(step)]; if s > best.0 { best = (s, bpm, Double(o)) } }
        }
        return (best.1, best.2)
    }

    // 十二个音各出现多少，和大调、小调的样子比一比。一个音会带出高处的泛音，所以也往低处记一点；低音单独算，主音常在低音里
    static let MAJOR = [6.6, 2.0, 3.5, 2.3, 4.6, 4.0, 2.5, 5.2, 2.4, 3.7, 2.3, 3.4], MINOR = [6.5, 2.7, 3.5, 5.4, 2.6, 3.5, 2.5, 5.2, 4.0, 2.7, 4.3, 3.2], BASS = [1, 0, 0.25, 0.1, 0.15, 0.4, 0, 0.55, 0.1, 0.3, 0.1, 0.1]
    static func notes(_ x: [Float], _ rate: Double) -> (all: [Double], bass: [Double]) {
        let s = Spectrum(8192), hop = 4096; var mag = [Float](repeating: 0, count: s.half), sum = [Double](repeating: 0, count: 12), low = sum
        guard x.count > s.n else { return (sum, low) }
        func at(_ hz: Double) -> Int { Int(hz / rate * Double(s.n)) }
        x.withUnsafeBufferPointer { p in
            for a in stride(from: 0, to: x.count - s.n, by: hop) {
                s.of(p.baseAddress! + a, &mag)
                var one = [Double](repeating: 0, count: 12), deep = one
                for i in max(2, at(40))..<min(s.half - 1, at(2100)) where mag[i] > mag[i - 1] && mag[i] >= mag[i + 1] {
                    let l = Double(mag[i - 1]), m = Double(mag[i]), r = Double(mag[i + 1]), d = l - 2 * m + r, f = (Double(i) + (d == 0 ? 0 : 0.5 * (l - r) / d)) * rate / Double(s.n); var g = m
                    for h in 1...4 {
                        let hz = f / Double(h); if hz < 40 { break }
                        let note = 69 + 12 * log2(hz / 440), near = note.rounded(), v = g * exp(-0.5 * pow(abs(note - near) / 0.18, 2)), k = ((Int(near) % 12) + 12) % 12
                        if f >= 65 { one[k] += v }; if h == 1, f < 250 { deep[k] += v }; g *= 0.6
                    }
                }
                if let t = one.max(), t > 0 { for i in 0..<12 { sum[i] += one[i] / t } }; if let t = deep.max(), t > 0 { for i in 0..<12 { low[i] += deep[i] / t } }
            }
        }
        return (sum, low)
    }
    // sure：大调还是小调有多分明；clear：主音有多分明（不和关系大小调比）
    static func key(_ n: (all: [Double], bass: [Double])) -> (root: Int, minor: Bool, sure: Double, clear: Double)? {
        func like(_ v: [Double], _ p: [Double], _ r: Int) -> Double {
            let q = (0..<12).map { v[($0 + r) % 12] }, a = q.reduce(0, +) / 12, b = p.reduce(0, +) / 12
            var u = 0.0, s = 0.0, w = 0.0; for i in 0..<12 { u += (q[i] - a) * (p[i] - b); s += (q[i] - a) * (q[i] - a); w += (p[i] - b) * (p[i] - b) }
            return s > 0 ? u / sqrt(s * w) : 0
        }
        let deep = (0..<12).map { 0.15 * like(n.bass, BASS, $0) }, big = (0..<12).map { 0.85 * like(n.all, MAJOR, $0) + deep[$0] }, small = (0..<12).map { 0.85 * like(n.all, MINOR, $0) + deep[$0] }
        let a = big.indices.max { big[$0] < big[$1] }!, b = small.indices.max { small[$0] < small[$1] }!, minor = small[b] > big[a], root = minor ? b : a, top = max(big[a], small[b]); if top < 0.45 { return nil }
        let twin = minor ? (root + 3) % 12 : (root + 9) % 12, rest = (0..<12).flatMap { r in r == root ? [] : [(minor ? small : big)[r]] + (r == twin ? [] : [(minor ? big : small)[r]]) }
        return (root, minor, abs(big[a] - small[b]), top - (rest.max() ?? 0))
    }

    // 低音鼓是不是一拍一下，匀匀地敲（舞曲就是这样）。1 是每一拍都有
    static func floor(_ x: [Float], _ rate: Double, _ t: Tempo) -> Double {
        let s = Spectrum(1024), hop = rate / FPS, frames = Int(Double(x.count - s.n) / hop); if frames < 400 { return 0 }
        var mag = [Float](repeating: 0, count: s.half), e = [Float](repeating: 0, count: frames); let top = max(3, Int(130 / rate * Double(s.n)))
        x.withUnsafeBufferPointer { p in for f in 0..<frames { s.of(p.baseAddress! + Int(Double(f) * hop), &mag); var m: Float = 0; for i in 1...top { m += mag[i] }; e[f] = log10(1 + m) } }
        let up = (0..<frames).map { $0 < 3 ? 0 : max(0, e[$0] - e[$0 - 3]) }, big = up.sorted()[Int(Double(frames) * 0.97)]; if big < 0.02 { return 0 }
        let step = FPS * 60 / t.bpm, o = (t.beat - 0.031) * FPS, n = Int((Double(frames) - o - 6) / step); if n < 16 { return 0 }
        var on = 0, off = 0; for b in 0..<n { let c = Int((o + Double(b) * step).rounded()), h = Int((o + (Double(b) + 0.5) * step).rounded()); func hit(_ c: Int) -> Bool { up[max(0, c - 5)...min(frames - 1, max(0, c + 5))].contains { $0 > 0.45 * big } }; if hit(c) { on += 1 }; if hit(h) { off += 1 } }
        return max(0, Double(on) - 0.5 * Double(off)) / Double(n)
    }

    // 声音有多满，三秒一格：低、中、高三段是不是一直都响着，中间不空。鼓和失真吉他一起上的歌接近 1，独奏接近 0
    static func full(_ x: [Float], _ rate: Double) -> [Double] {
        let s = Spectrum(2048), hop = Int(rate / 10), frames = (x.count - s.n) / max(1, hop); if frames < 100 { return [] }
        var mag = [Float](repeating: 0, count: s.half), bands = [[Double]](), all = [Double](); let edge = [40.0, 250, 2000, 9000].map { max(1, min(s.half - 1, Int($0 / rate * Double(s.n)))) }
        x.withUnsafeBufferPointer { p in
            for f in 0..<frames { s.of(p.baseAddress! + f * hop, &mag); let e = (0..<3).map { b in (edge[b]..<edge[b + 1]).reduce(1e-9) { $0 + Double(mag[$1] * mag[$1]) } }; bands.append(e.map { 10 * log10($0) }); all.append(10 * log10(e.reduce(0, +))) }
        }
        let top = all.sorted()[Int(Double(frames) * 0.95)], want = [-9.0, -13, -26]                                                  // 三段各自离最响的时候差多少分贝以内，才算还响着
        return stride(from: 0, to: frames, by: 30).map { a in let part = bands[a..<min(frames, a + 30)]; return part.reduce(0.0) { n, v in n + (0..<3).reduce(0.0) { $0 + (v[$1] > top + want[$1] ? 1 : 0) } / 3 } / Double(part.count) }
    }

    // 几拍子：把每一拍的轻重、低音、换没换和弦排成一串，看是每三拍还是每四拍重复一次
    struct Meter { var beats = 4, pace = 0.0, beat = 0.0, three = 0.0, four = 0.0, triple = 0.0, lean = 0.0, sway = 0.0 }      // beats：3、4 是几四拍，6 是六八拍；pace：按这个拍子数，每分钟几拍；beat：哪一刻有一拍
    static func meter(_ env: [Float], _ x: [Float], _ rate: Double, _ given: Tempo? = nil) -> Meter? {
        guard let t = given ?? tempo(env) else { return nil }
        let step = FPS * 60 / t.bpm, o = (t.beat - 0.031) * FPS, n = Int((Double(env.count) - o - 6) / step); guard n >= 24 else { return nil }
        func near(_ v: [Float], _ at: Double, _ w: Int = 4) -> Double { let c = Int(at.rounded()); var m: Float = 0; for i in max(0, c - w)...max(0, min(v.count - 1, c + w)) { m = max(m, v[i]) }; return Double(m) }
        // 每一拍里十二个音各有多少，和低音有多重
        let s = Spectrum(4096); var mag = [Float](repeating: 0, count: s.half), notes = [[Double]](), low = [Double]()
        x.withUnsafeBufferPointer { p in
            for b in 0..<n {
                var c = [Double](repeating: 0, count: 12), lo = 0.0; let from = Int((o + Double(b) * step) / FPS * rate)
                for q in 0..<3 {
                    let a = from + Int(Double(q) * step / FPS * rate / 3); if a < 0 || a + s.n > x.count { continue }
                    s.of(p.baseAddress! + a, &mag); if q == 0 { for i in 2..<Int(150 / rate * Double(s.n)) { lo += Double(mag[i]) } }
                    for i in max(2, Int(110 / rate * Double(s.n)))..<min(s.half - 1, Int(1800 / rate * Double(s.n))) where mag[i] > mag[i - 1] && mag[i] >= mag[i + 1] { let f = Double(i) * rate / Double(s.n), k = Int((69 + 12 * log2(f / 440)).rounded()); c[((k % 12) + 12) % 12] += Double(sqrt(mag[i])) }
                }
                let z = sqrt(c.reduce(0) { $0 + $1 * $1 }); notes.append(z > 0 ? c.map { $0 / z } : c); low.append(log10(1 + lo))
            }
        }
        let hit = (0..<n).map { near(env, o + Double($0) * step) }, turn = (0..<n).map { b in b < 1 ? 0 : 1 - zip(notes[b], notes[b - 1]).reduce(0) { $0 + $1.0 * $1.1 } }
        // 按 m 拍一组，组里的差别能解释多少
        func explains(_ v: [Double], _ m: Int) -> Double {
            var best = 0.0, count = 0.0; let part = max(24, min(n, 48))                                  // 一段一段看：人弹的歌，拍子会慢慢挪
            for a in stride(from: 0, through: n - part, by: max(1, part / 2)) {
                let w = Array(v[a..<a + part]), mean = w.reduce(0, +) / Double(part), all = w.reduce(0) { $0 + ($1 - mean) * ($1 - mean) }; if all < 1e-9 { continue }
                var got = 0.0; for p in 0..<m { let g = stride(from: p, to: part, by: m).map { w[$0] }, d = g.reduce(0, +) / Double(g.count) - mean; got += Double(g.count) * d * d }
                let null = Double(m - 1) / Double(part - 1); best += (got / all - null) / (1 - null); count += 1
            }
            return count > 0 ? best / count : 0
        }
        let three = (explains(hit, 3) + explains(low, 3) + explains(turn, 3)) / 3, four = (explains(hit, 4) + explains(low, 4) + explains(turn, 4)) / 3
        var m = Meter(beats: three > 0.1 && three > four * 1.5 ? 3 : 4, pace: t.bpm, beat: t.beat, three: three, four: four)
        // 一拍里面是不是又分成三下：三拍子和六八拍常常这样，数出来的一拍其实是三个八分音符（或者一个半）
        for k in [1.0, 2.0] where m.beats == 4 {
            let big = step * k, count = Int(Double(n - 2) / k); var third = 0.0, half = 0.0, quarter = 0.0
            for b in 0..<count { let c = o + Double(b) * big; third += min(near(env, c + big / 3, 3), near(env, c + big * 2 / 3, 3)); half += near(env, c + big / 2, 3); quarter += min(near(env, c + big / 4, 3), near(env, c + big * 3 / 4, 3)) }
            let triple = third / max(0.02 * Double(count), half, quarter), slow = 60 * FPS / big; if k == 1 { m.triple = triple }; guard triple > 1.4, slow > 38 else { continue }
            // 一小节六个八分音符：重的在第 1、3、5 个，是四三拍；在第 1、4 个，是六八拍。慢的多半是六八拍，快的多半是四三拍
            var lean = -9.0, first = 0
            for from in 0..<2 {
                var two = 0.0, three = 0.0; for b in stride(from: from, to: count - 2, by: 2) { let c = o + Double(b) * big; two += (near(env, c + big * 2 / 3, 3) + near(env, c + big * 4 / 3, 3)) / 2; three += near(env, c + big, 3) }
                let l = (two - three) / max(1e-6, two + three); if l > lean { lean = l; first = from }
            }
            m.triple = triple; m.lean = lean
            if lean > (slow < 78 ? 0.3 : slow < 100 ? 0 : -0.3) { m.beats = 3; m.pace = slow * 1.5; m.beat = t.beat + Double(first) * big / FPS } else { m.beats = 6; m.pace = slow }
        }
        // 数成很快的三拍，低音却一小节重、一小节轻地来回：那是六八拍，两小节合起来才是一小节
        if m.beats == 3, m.pace > 112 {
            let q = FPS * 60 / m.pace, a = (m.beat - 0.031) * FPS, count = Int((Double(env.count) - a - 6) / q)
            func deep(_ b: Int) -> Double { let from = Int((a + Double(b) * q) / FPS * rate); if from < 0 || from + s.n > x.count { return 0 }; x.withUnsafeBufferPointer { s.of($0.baseAddress! + from, &mag) }; var v = 0.0; for i in 2..<Int(150 / rate * Double(s.n)) { v += Double(mag[i]) }; return v }
            let all = (0..<count).map(deep), start = (0..<3).max { u, v in stride(from: u, to: count, by: 3).reduce(0) { $0 + all[$1] } < stride(from: v, to: count, by: 3).reduce(0) { $0 + all[$1] } }!, bars = stride(from: start, to: count, by: 3).map { all[$0] }
            var one = 0.0, two = 0.0; for (i, v) in bars.enumerated() { if i % 2 == 0 { one += v } else { two += v } }
            m.sway = abs(one - two) / max(1e-9, one + two); m.beat += Double(start) * q / FPS
            if m.sway > 0.2 { m.beats = 6; m.pace /= 3; if two > one { m.beat += 3 * q / FPS } }
        }
        return m
    }
}
