// 这段声音里有什么：有没有人唱、有哪些乐器。用系统自带的声音识别，在这台 Mac 上听，不联网。
// 系统不认得中国乐器，古筝、琵琶、二胡、笛箫由 folk.mlmodel 来听，它是用公开的民乐录音 FolkMusic 教出来的，见 README。
// 它单独听会把电吉他和弹拨的合成器当成古筝，所以两双耳朵都同意才算：系统那边也得听着像筝一类的弦，或者像管乐、提琴。
// 是哪一类歌，由页面里的 own.js 照这些来判断。
import AVFoundation
import CoreML
import SoundAnalysis

struct Look {                                                          // 三秒一格
    var tags = [String: Double](), folk = [String: Double](), full = 0.0, rush = 0.0          // 每样有多像，0 到 1；很有把握听到民乐时，四样各占多少；有多满；低处每秒几下重的
    // 有人唱的时候，鼓和电吉他会被盖住，听着只剩五六成，按唱得多响补回来
    private var voice: Double { max(tags["singing"] ?? 0, tags["rapping"] ?? 0, 0.9 * (tags["choir_singing"] ?? 0)) }
    var kit: Double { min(1, max(tags["drum_kit"] ?? 0, 0.9 * (tags["drum"] ?? 0), 0.9 * (tags["bass_drum"] ?? 0)) * (1 + 2.2 * voice)) }
    var wire: Double { min(1, (tags["electric_guitar"] ?? 0) * (1 + voice)) }
}

enum Kind {
    private static let WANT: Set<String> = ["singing", "choir_singing", "rapping", "humming", "plucked_string_instrument", "guitar", "electric_guitar", "acoustic_guitar", "guitar_strum", "bass_guitar", "banjo", "mandolin", "ukulele", "sitar", "zither", "harp", "keyboard_musical", "piano", "electric_piano", "organ", "synthesizer", "percussion", "drum_kit", "drum", "bass_drum", "tabla", "gong", "mallet_percussion", "orchestra", "bowed_string_instrument", "violin_fiddle", "cello", "double_bass", "wind_instrument", "flute", "saxophone", "clarinet", "brass_instrument", "trumpet", "accordion", "harmonica", "disc_scratching"]
    private static let FOLK = ["zheng": "guzheng", "pipa": "pipa", "erhu": "erhu", "wind": "dizi"], SURE = 0.85
    private static let model: MLModel? = Bundle.main.url(forResource: "folk", withExtension: "mlmodel").flatMap { try? MLModel.compileModel(at: $0) }.flatMap { try? MLModel(contentsOf: $0) }          // 先编成这台 Mac 用的样子，十几毫秒
    private static func agree(_ top: String, _ t: [String: Double]) -> Bool {
        let like = { (k: [String]) in k.reduce(0) { max($0, t[$1] ?? 0) } }
        switch top { case "guzheng", "pipa": return like(["zither"]) >= 0.12; case "erhu": return like(["wind_instrument", "flute", "bowed_string_instrument", "violin_fiddle"]) >= 0.15; default: return like(["wind_instrument", "flute"]) >= 0.15 }
    }
    private final class Sink: NSObject, SNResultsObserving {
        var all = [[String: Double]]()
        func request(_ r: SNRequest, didProduce v: SNResult) { if let v = v as? SNClassificationResult { all.append(Dictionary(v.classifications.map { ($0.identifier, $0.confidence) }) { a, _ in a }) } }
    }

    static func looks(_ x: [Float], _ rate: Double) -> [Look] {
        guard let f = AVAudioFormat(standardFormatWithSampleRate: rate, channels: 1), let b = AVAudioPCMBuffer(pcmFormat: f, frameCapacity: AVAudioFrameCount(x.count)), let r = try? SNClassifySoundRequest(classifierIdentifier: .version1) else { return [] }
        b.frameLength = AVAudioFrameCount(x.count); x.withUnsafeBufferPointer { b.floatChannelData![0].update(from: $0.baseAddress!, count: x.count) }
        r.windowDuration = CMTime(seconds: 3, preferredTimescale: 48000); r.overlapFactor = 0
        let a = SNAudioStreamAnalyzer(format: f), sys = Sink(), own = Sink(); guard (try? a.add(r, withObserver: sys)) != nil else { return [] }
        if let model, let q = try? SNClassifySoundRequest(mlModel: model) { q.overlapFactor = 0; try? a.add(q, withObserver: own) }
        a.analyze(b, atAudioFramePosition: 0); a.completeAnalysis()
        return sys.all.enumerated().map { i, t in
            let p = i < own.all.count ? own.all[i].compactMap { k, v in FOLK[k].map { ($0, v) } } : [], sum = p.reduce(0) { $0 + $1.1 }, top = p.max { $0.1 < $1.1 }?.0 ?? ""
            return Look(tags: t.filter { WANT.contains($0.key) }, folk: sum >= SURE && agree(top, t) ? Dictionary(uniqueKeysWithValues: p.map { ($0.0, $0.1 / sum) }) : [:])
        }
    }
}
