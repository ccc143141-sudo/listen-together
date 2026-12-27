// 声音从哪出来：叫什么、是耳机还是外放、要晚多久才传到耳朵。
import CoreAudio
import Foundation

struct Output {
    let id: AudioObjectID, uid: String, name: String, via: UInt32

    static func get<T: BitwiseCopyable>(_ o: AudioObjectID, _ what: AudioObjectPropertySelector, _ none: T, _ side: AudioObjectPropertyScope = kAudioObjectPropertyScopeGlobal) -> T {
        var a = AudioObjectPropertyAddress(mSelector: what, mScope: side, mElement: kAudioObjectPropertyElementMain), v = none, n = UInt32(MemoryLayout<T>.size)
        return AudioObjectGetPropertyData(o, &a, 0, nil, &n, &v) == noErr ? v : none
    }
    private static func text(_ o: AudioObjectID, _ what: AudioObjectPropertySelector) -> String? {
        var a = AudioObjectPropertyAddress(mSelector: what, mScope: kAudioObjectPropertyScopeGlobal, mElement: kAudioObjectPropertyElementMain), v: Unmanaged<CFString>?, n = UInt32(MemoryLayout<Unmanaged<CFString>?>.size)
        return AudioObjectGetPropertyData(o, &a, 0, nil, &n, &v) == noErr ? v?.takeRetainedValue() as String? : nil
    }
    private static func streams(_ o: AudioObjectID, _ side: AudioObjectPropertyScope) -> [AudioObjectID] {
        var a = AudioObjectPropertyAddress(mSelector: kAudioDevicePropertyStreams, mScope: side, mElement: kAudioObjectPropertyElementMain), n: UInt32 = 0
        guard AudioObjectGetPropertyDataSize(o, &a, 0, nil, &n) == noErr, n > 0 else { return [] }
        var ids = [AudioObjectID](repeating: 0, count: Int(n) / MemoryLayout<AudioObjectID>.size); AudioObjectGetPropertyData(o, &a, 0, nil, &n, &ids); return ids
    }
    static let system = AudioObjectID(kAudioObjectSystemObject)

    static var current: Output? {
        let id = get(system, kAudioHardwarePropertyDefaultOutputDevice, AudioObjectID(kAudioObjectUnknown))
        guard id != kAudioObjectUnknown, let uid = text(id, kAudioDevicePropertyDeviceUID) else { return nil }
        return Output(id: id, uid: uid, name: text(id, kAudioObjectPropertyName) ?? "", via: get(id, kAudioDevicePropertyTransportType, UInt32(0)))
    }
    static func hasMic(_ id: AudioObjectID) -> Bool { !streams(id, kAudioObjectPropertyScopeInput).isEmpty }

    var delay: Double {                                                  // 从 Mac 送出去，到真的响起来
        let side = kAudioObjectPropertyScopeOutput, rate = max(8000, Self.get(id, kAudioDevicePropertyNominalSampleRate, 48000.0))
        let frames = [kAudioDevicePropertyLatency, kAudioDevicePropertySafetyOffset, kAudioDevicePropertyBufferFrameSize].map { Self.get(id, $0, UInt32(0), side) }.reduce(0, +) + (Self.streams(id, side).map { Self.get($0, kAudioStreamPropertyLatency, UInt32(0)) }.max() ?? 0)
        let told = Double(frames) / rate; return min(0.6, bluetooth ? max(0.15, told) : told)
    }
    var bluetooth: Bool { via == kAudioDeviceTransportTypeBluetooth || via == kAudioDeviceTransportTypeBluetoothLE }

    func wear() -> String {                                              // 耳机、外放，还是说不准。问蓝牙要等一会儿，别在主线程上叫
        func has(_ p: String) -> Bool { name.range(of: p, options: [.regularExpression, .caseInsensitive]) != nil }
        if has("扬声器|speaker") { return "speaker" }
        if has("耳机|耳機|headphone|headset|airpods|buds|earpods") { return "headphones" }
        if bluetooth, let d = Tool.out("/usr/sbin/system_profiler", ["SPBluetoothDataType", "-json"]), let all = (try? JSONSerialization.jsonObject(with: d)) as? [String: Any] {
            for part in all["SPBluetoothDataType"] as? [[String: Any]] ?? [] {
                for item in part["device_connected"] as? [[String: Any]] ?? [] { if let one = item[name] as? [String: Any] { return (one["device_minorType"] as? String ?? "").lowercased().contains("head") ? "headphones" : "speaker" } }
            }
        }
        return [kAudioDeviceTransportTypeHDMI, kAudioDeviceTransportTypeDisplayPort, kAudioDeviceTransportTypeAirPlay].contains(via) ? "speaker" : "other"
    }

    static func watch(_ changed: @escaping () -> Void) {                 // 换了输出就告诉一声
        var a = AudioObjectPropertyAddress(mSelector: kAudioHardwarePropertyDefaultOutputDevice, mScope: kAudioObjectPropertyScopeGlobal, mElement: kAudioObjectPropertyElementMain)
        AudioObjectAddPropertyListenerBlock(system, &a, .global()) { _, _ in changed() }
    }
}

enum Tool {                                                              // 跑一个系统自带的小工具，拿它说的话
    static func calm(_ pipe: Pipe) { _ = fcntl(pipe.fileHandleForWriting.fileDescriptor, F_SETNOSIGPIPE, 1) }                 // 对方已经走了还跟它说话，不至于把自己带倒
    static func out(_ path: String, _ args: [String], say: String? = nil) -> Data? {
        let p = Process(), o = Pipe(), i = Pipe(); p.executableURL = URL(fileURLWithPath: path); p.arguments = args; p.standardOutput = o; p.standardError = FileHandle.nullDevice; p.standardInput = i
        calm(i); guard (try? p.run()) != nil else { return nil }
        if let say { try? i.fileHandleForWriting.write(contentsOf: Data(say.utf8)) }; try? i.fileHandleForWriting.close()
        let d = try? o.fileHandleForReading.readToEnd(); p.waitUntilExit(); return p.terminationStatus == 0 ? d ?? Data() : nil
    }
}

final class Follow {                                                     // 跑一个会一直说话的程序，一行一行听
    private let p = Process(), i = Pipe(), o = Pipe(); private var rest = Data()
    init(_ path: String, _ args: [String], line: @escaping ([String: Any]) -> Void, over: @escaping () -> Void) {
        p.executableURL = URL(fileURLWithPath: path); p.arguments = args; p.standardInput = i; p.standardOutput = o; p.standardError = FileHandle.nullDevice
        Tool.calm(i); let q = DispatchQueue(label: "follow")
        o.fileHandleForReading.readabilityHandler = { [weak self] h in
            let d = h.availableData; if d.isEmpty { h.readabilityHandler = nil; return }
            q.async { guard let self else { return }; self.rest += d
                while let n = self.rest.firstIndex(of: 10) { let row = self.rest[self.rest.startIndex..<n]; self.rest = Data(self.rest[(n + 1)...]); if let e = (try? JSONSerialization.jsonObject(with: row)) as? [String: Any] { line(e) } } }
        }
        p.terminationHandler = { _ in q.asyncAfter(deadline: .now() + 0.1) { over() } }
    }
    func run() -> Bool { (try? p.run()) != nil }
    var alive: Bool { p.isRunning }
    func say(_ t: String) { try? i.fileHandleForWriting.write(contentsOf: Data(t.utf8)) }
    func done() { try? i.fileHandleForWriting.close() }
    func stop() { if p.isRunning { p.terminate() } }
}
