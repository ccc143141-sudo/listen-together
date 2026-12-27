// 把几样东西串起来：一边听声音，一边看放到哪了，隔一会儿算一次拍子、调和乐器；换了耳机、声音断了，自己接回去。
import Foundation

final class Listen {
    var tell: ([String: Any]) -> Void = { _ in }
    private(set) var on = false
    let ear = Ear(), song = Song(), words = Words()
    private let work = DispatchQueue(label: "study", qos: .utility), side = DispatchQueue(label: "device", qos: .utility)
    private var turn = 0, clock: Timer?, hooked = false, linked = false, tries = 0, since = 0.0, went = false, due = 0.0, busy = false, beats = 0
    private var name = "", delay = 0.0

    init() {
        ear.tell = { [weak self] ok, why in DispatchQueue.main.async { guard let self, self.on else { return }; self.linked = ok; self.since = Self.now; self.tell(["type": "ear", "on": ok, "why": why as Any? ?? NSNull()]) } }
        ear.level = { [weak self] db in DispatchQueue.main.async { guard let self, self.on else { return }; self.tell(["type": "level", "db": db]) } }
        song.tell = { [weak self] e in guard let self, self.on else { return }; self.name = (e["title"] as? String).map { $0 + "|" + (e["artist"] as? String ?? "") } ?? ""; self.tell(e) }
        song.moved = { [weak self] in self?.ear.cut(); self?.due = 0 }
        words.tell = { [weak self] e in guard let self, self.on else { return }; self.tell(e) }
    }
    private static var now: Double { Date().timeIntervalSince1970 }

    func start(claude: Bool, gpt: Bool) {
        guard !on else { return }; on = true; turn += 1; linked = false; tries = 0; since = Self.now; went = false; due = 0; busy = false
        if !hooked { hooked = true; Output.watch { [weak self] in DispatchQueue.main.async { self?.changed() } } }
        device(); ear.start(); song.start(); words.start(claude: claude, gpt: gpt)
        clock = Timer.scheduledTimer(withTimeInterval: 1, repeats: true) { [weak self] _ in self?.second() }
    }
    func stop() { guard on else { return }; on = false; turn += 1; clock?.invalidate(); clock = nil; song.stop(); words.stop(); ear.stop() }

    // ---- 声音从哪出来 ----
    private func device() {
        let me = turn
        side.async { [self] in
            guard let o = Output.current else { return }; let late = o.delay, wear = o.wear()
            DispatchQueue.main.async { [self] in guard on, me == turn else { return }; delay = late; tell(["type": "device", "name": o.name, "wear": wear]) }
        }
    }
    private var last = 0
    private func changed() {                                                               // 插拔耳机时系统会连着说好几次，等它说完
        last += 1; let me = last
        DispatchQueue.main.asyncAfter(deadline: .now() + 0.5) { [self] in guard on, me == last else { return }; tries = 0; since = Self.now; device(); ear.again() }
    }

    // ---- 每秒看一眼 ----
    private func second() {
        guard on else { return }; let now = Self.now; beats += 1
        if song.playing != went { went = song.playing; since = max(since, now) }
        if now - ear.last < 1.5 { tries = 0 }
        else if linked, song.playing, now - max(ear.last, since) > min(120, 6 * pow(2, Double(tries))) { tries += 1; since = now; if tries > 1 { ear.other() }; ear.again() }     // 歌在放，却什么也听不到：重新接，再不行换个接法
        if beats % 5 == 0 { ear.check() }
        if now >= due, !busy, now - ear.last < 2 { study() }
    }

    // ---- 多快、几拍子、什么调、里面有什么：都记在 Heard 里 ----
    private var book = [String: Heard]()
    private func study() {
        guard let r = ear.recent(60) else { return }; let long = Double(r.x.count) / r.rate; guard long >= 30 else { return }                // 听得太短会报错速度，宁可晚一点说
        busy = true; let me = turn, name = name, was = name.isEmpty ? Heard() : book[name] ?? Heard()
        work.async { [self] in
            var h = was; var (e, beat) = h.add(r.x, r.rate, r.end); if let beat { e["beat"] = ((r.end - long + beat + delay) * 1000).rounded() }
            DispatchQueue.main.async { [self] in
                busy = false; guard on, me == turn, name == self.name else { return }; due = Self.now + (long > 55 ? 30 : 15)
                if !name.isEmpty { if book.count > 80 { book = [:] }; book[name] = h }; tell(e)
            }
        }
    }
}
