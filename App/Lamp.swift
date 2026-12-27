// 拉台灯灯绳的声音：珠子链绷紧时细细几声，开关“咔”一下，松手再轻轻“嗒”一下。
// 没有用录音，是当场算出来的，所以每次都有一点点不一样。
import AVFoundation

enum Lamp {
    private static var now: AVAudioPlayer?
    static func pull(_ on: Bool) {
        now = try? AVAudioPlayer(data: wav(sound(on))); now?.volume = loud; now?.play()
    }
    static var loud: Float = 0.42

    static let RATE = 44100.0
    static func sound(_ on: Bool) -> [Float] {
        var x = [Double](repeating: 0, count: Int(RATE * 0.62)); let tune = (on ? 1.05 : 0.95) * Double.random(in: 0.98...1.02)
        // 硬东西一碰：二三十个不成调的音一起响，几毫秒就没了，所以听着是“咔”，不是“叮”。body 是哪一段音最重 [频率, 多重, 多宽]
        func knock(_ at: Double, _ loud: Double, _ body: [(hz: Double, amp: Double, wide: Double)], fade: Double, hiss: Double) {
            let from = Int(at * RATE), n = Int(0.09 * RATE); var hit = [Double](repeating: 0, count: n), f = 170.0
            while f < 11000 {
                let hz = f * Double.random(in: 0.94...1.06) * tune, amp = body.reduce(0) { $0 + $1.amp * exp(-0.5 * pow(log2(hz / $1.hz) / $1.wide, 2)) } * Double.random(in: 0.6...1), turn = Double.random(in: 0...(2 * .pi)), tau = fade * pow(1000 / hz, 0.45)
                if amp > 0.01 { let c = cos(2 * .pi * hz / RATE) * exp(-1 / (tau * RATE)) * 2, d = exp(-2 / (tau * RATE)); var a = amp * sin(turn - 2 * .pi * hz / RATE), b = amp * sin(turn - 4 * .pi * hz / RATE); for i in 0..<n { let v = c * a - d * b; b = a; a = v; hit[i] += v } }
                f *= 1.155
            }
            var last = 0.0; for i in 0..<n where from + i < x.count { let t = Double(i) / RATE, noise = Double.random(in: -1...1); x[from + i] += loud * (hit[i] * 0.3 + hiss * (noise - 0.6 * last) * exp(-t / 0.0014)) * min(1, t / 0.00025); last = noise }
        }
        func bead(_ at: Double, _ loud: Double) { knock(at, loud, [(Double.random(in: 4200...7800), 1, 0.35)], fade: 0.0022, hiss: 0.35) }
        var t = 0.004; for k in 0..<7 { bead(t, 0.0084 + 0.0026 * Double(k)); t += Double.random(in: 0.010...0.018) * (1 - 0.05 * Double(k)) }                         // 链子绷紧
        let down = t + 0.014                                                                                                                                        // 咔
        knock(down, 0.55, [(1008, 0.8, 0.6), (4200, 0.7, 0.5)], fade: 0.0022, hiss: 0.8)
        knock(down + 0.0082, 1, [(250, 0.12, 0.45), (1260, 1, 0.55), (4600, 0.8, 0.6)], fade: 0.0034, hiss: 1)
        let up = down + Double.random(in: 0.120...0.150)                                                                                                            // 松手，嗒
        knock(up, 0.34, [(420, 0.066, 0.4), (1701, 1, 0.5), (5600, 0.7, 0.5)], fade: 0.0025, hiss: 0.8)
        t = up + 0.016; for k in 0..<7 { bead(t, 0.024 * pow(0.72, Double(k))); t += Double.random(in: 0.016...0.030) }                                              // 链子晃几下
        for (d, g) in [(0.0113, 0.05), (0.0197, 0.03), (0.0310, 0.02)] { let n = Int(d * RATE); for i in stride(from: x.count - 1, through: n, by: -1) { x[i] += g * x[i - n] } }        // 灯罩里、桌面上一点点回声
        let top = x.map(abs).max() ?? 1; return x.enumerated().map { i, v in Float(tanh(1.5 * v / top) / tanh(1.5) * 0.9 * min(1, Double(x.count - i) / 1200)) }
    }
    static func wav(_ x: [Float]) -> Data {
        var d = Data(); func put<T: FixedWidthInteger>(_ v: T) { withUnsafeBytes(of: v.littleEndian) { d.append(contentsOf: $0) } }; let size = UInt32(x.count * 2)
        d += Data("RIFF".utf8); put(36 + size); d += Data("WAVEfmt ".utf8); put(UInt32(16)); put(UInt16(1)); put(UInt16(1)); put(UInt32(RATE)); put(UInt32(RATE) * 2); put(UInt16(2)); put(UInt16(16)); d += Data("data".utf8); put(size)
        for v in x { put(Int16(max(-1, min(1, v)) * 32767)) }; return d
    }
}
