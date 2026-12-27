// 听 Mac 正在放的声音。只留最近一分多钟在内存里，不写文件，不碰麦克风。
import AudioToolbox
import CoreAudio
import Foundation

// 系统的“录屏与系统录音”那个开关：给了没有、去要一次
enum Permit {
    private typealias Look = @convention(c) (CFString, CFDictionary?) -> Int
    private typealias Ask = @convention(c) (CFString, CFDictionary?, @escaping @convention(block) (Bool) -> Void) -> Void
    private static let lib = dlopen("/System/Library/PrivateFrameworks/TCC.framework/Versions/A/TCC", RTLD_NOW), what = "kTCCServiceAudioCapture" as CFString

    enum Answer { case yes, no, unasked }
    static func look() -> Answer {
        guard let f = dlsym(lib, "TCCAccessPreflight") else { return .yes }                    // 查不到就直接去接，系统自己会问
        switch unsafeBitCast(f, to: Look.self)(what, nil) { case 0: return .yes; case 1: return .no; default: return .unasked }
    }
    static func ask(_ done: @escaping (Bool) -> Void) {
        guard let f = dlsym(lib, "TCCAccessRequest") else { return done(true) }
        unsafeBitCast(f, to: Ask.self)(what, nil) { done($0) }
    }
}

final class Ear {
    var tell: (_ on: Bool, _ why: String?) -> Void = { _, _ in }        // 接上了没有；没接上是 ask（正在问）、denied（没允许）、error
    var level: (_ db: Double) -> Void = { _ in }                         // 每 0.2 秒说一次有多响。没有声音在放时，不会来

    private let control = DispatchQueue(label: "ear"), io = DispatchQueue(label: "ear.io", qos: .userInteractive), lock = NSLock()
    private var on = false, turn = 0, tap = AudioObjectID(kAudioObjectUnknown), box = AudioObjectID(kAudioObjectUnknown), proc: AudioDeviceIOProcID?
    private var tape = [Float](), head = 0, have = 0, rate = 48000.0, end = 0.0          // 最近 64 秒，转着圈存；end 是最后一格的时刻
    private var sum = 0.0, count = 0, heard = 0.0
    private var alone = false                                                            // 只接声音的副本，不带上输出设备

    func start() { control.async { [self] in guard !on else { return }; on = true; knock() } }
    func stop() { control.sync { on = false; turn += 1; close() } }
    func again() { control.async { [self] in guard on else { return }; close(); knock() } }         // 换了耳机，或声音断了：重新接
    func other() { control.async { [self] in alone.toggle() } }                          // 一种接法没声音，就换另一种
    func check() { control.async { [self] in if on, proc != nil { let r = Output.get(box, kAudioDevicePropertyNominalSampleRate, 0.0); if r > 7000, r != rate { close(); knock() } } } }     // 蓝牙耳机接电话时会换音质，跟着换
    func cut() { lock.lock(); have = 0; lock.unlock() }                                  // 换歌、拖动以后，前面的不算数
    var last: Double { lock.lock(); defer { lock.unlock() }; return heard }

    // 最近这段声音，和它最后一格的时刻
    func recent(_ seconds: Double) -> (x: [Float], rate: Double, end: Double)? {
        lock.lock(); defer { lock.unlock() }
        let n = min(have, Int(seconds * rate)); if n < 1 { return nil }
        var x = [Float](); x.reserveCapacity(n); let a = (head - n + tape.count) % tape.count
        if a + n <= tape.count { x += tape[a..<a + n] } else { x += tape[a...]; x += tape[..<(a + n - tape.count)] }
        return (x, rate, end)
    }

    private func knock() {
        turn += 1; let me = turn
        switch Permit.look() {
        case .yes: open()
        case .unasked:
            tell(false, "ask")
            Permit.ask { [self] ok in control.async { [self] in guard on, me == turn else { return }; if ok { open() } else { refused() } } }
        case .no: refused()
        }
    }
    private func refused() { tell(false, "denied"); retry(3) }
    private func retry(_ s: Double) { let me = turn; control.asyncAfter(deadline: .now() + s) { [self] in if on, me == turn { knock() } } }

    private func open() {
        let d = CATapDescription(stereoGlobalTapButExcludeProcesses: Self.me)                 // 整台 Mac 的声音，除了自己：拉灯绳那一下不算歌
        d.name = "一起听"; d.uuid = UUID(); d.isPrivate = true; d.muteBehavior = .unmuted
        var ok = AudioHardwareCreateProcessTap(d, &tap) == noErr
        // 输出设备自己带麦克风的（有些 USB 耳机），不能把它带上，免得把麦克风也打开
        let out = Output.current, bare = alone || (out.map { Output.hasMic($0.id) } ?? true)
        var part: [String: Any] = [
            kAudioAggregateDeviceNameKey: "一起听", kAudioAggregateDeviceUIDKey: UUID().uuidString,
            kAudioAggregateDeviceIsPrivateKey: true, kAudioAggregateDeviceIsStackedKey: false, kAudioAggregateDeviceTapAutoStartKey: true,
            kAudioAggregateDeviceTapListKey: [[kAudioSubTapUIDKey: d.uuid.uuidString, kAudioSubTapDriftCompensationKey: true] as [String: Any]],
        ]
        if !bare, let out { part[kAudioAggregateDeviceMainSubDeviceKey] = out.uid; part[kAudioAggregateDeviceSubDeviceListKey] = [[kAudioSubDeviceUIDKey: out.uid]] }
        ok = ok && AudioHardwareCreateAggregateDevice(part as CFDictionary, &box) == noErr
        if ok {
            let r = Output.get(box, kAudioDevicePropertyNominalSampleRate, 0.0)
            lock.lock(); rate = r > 7000 ? r : 48000; tape = [Float](repeating: 0, count: Int(rate * 64)); head = 0; have = 0; end = 0; sum = 0; count = 0; lock.unlock()
            ok = AudioDeviceCreateIOProcIDWithBlock(&proc, box, io, { [weak self] _, input, when, _, _ in self?.take(input, when.pointee) }) == noErr && AudioDeviceStart(box, proc) == noErr
        }
        if ok { tell(true, nil) } else { close(); tell(false, "error"); retry(10) }
    }

    private static var me: [AudioObjectID] {
        var id = AudioObjectID(kAudioObjectUnknown), size = UInt32(MemoryLayout<AudioObjectID>.size), pid = getpid(), a = AudioObjectPropertyAddress(mSelector: kAudioHardwarePropertyTranslatePIDToProcessObject, mScope: kAudioObjectPropertyScopeGlobal, mElement: kAudioObjectPropertyElementMain)
        return AudioObjectGetPropertyData(AudioObjectID(kAudioObjectSystemObject), &a, UInt32(MemoryLayout<pid_t>.size), &pid, &size, &id) == noErr && id != kAudioObjectUnknown ? [id] : []
    }

    private func close() {
        if let p = proc { AudioDeviceStop(box, p); AudioDeviceDestroyIOProcID(box, p) }
        if box != kAudioObjectUnknown { AudioHardwareDestroyAggregateDevice(box) }
        if tap != kAudioObjectUnknown { AudioHardwareDestroyProcessTap(tap) }
        proc = nil; box = AudioObjectID(kAudioObjectUnknown); tap = box
    }

    private func take(_ input: UnsafePointer<AudioBufferList>, _ when: AudioTimeStamp) {
        let list = UnsafeMutableAudioBufferListPointer(UnsafeMutablePointer(mutating: input))
        guard let b = list.last(where: { $0.mData != nil && $0.mNumberChannels > 0 && $0.mDataByteSize > 0 }), let p = b.mData?.assumingMemoryBound(to: Float.self) else { return }
        let ch = Int(b.mNumberChannels), n = Int(b.mDataByteSize) / 4 / ch, now = Date().timeIntervalSince1970
        let late = when.mFlags.contains(.hostTimeValid) && when.mHostTime > 0 ? Double(Int64(bitPattern: AudioGetCurrentHostTime() &- when.mHostTime)) / AudioGetHostClockFrequency() : 0
        let began = now - min(max(late, 0), 1); var says = [Double]()
        lock.lock()
        guard !tape.isEmpty else { lock.unlock(); return }
        if abs(began - end) > 0.4 { have = 0 }                                             // 停过一阵，前后接不上，从这里重新数
        for i in 0..<n {
            var v: Float = 0; for c in 0..<ch { v += p[i * ch + c] }; v /= Float(ch)
            tape[head] = v; head += 1; if head == tape.count { head = 0 }
            sum += Double(v * v); count += 1
            if count >= Int(rate / 5) { says.append(10 * log10(max(sum / Double(count), 1e-12))); sum = 0; count = 0 }
        }
        have = min(tape.count, have + n); end = began + Double(n) / rate
        if says.contains(where: { $0 > -90 }) { heard = now }
        lock.unlock()
        for db in says { level((db * 10).rounded() / 10) }
    }
}
