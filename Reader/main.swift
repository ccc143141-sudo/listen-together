// 读 ChatGPT：只看 ChatGPT.app 的窗口，把里面的文字一行行交给“一起听”。
// 不点、不打字、不看别的软件、不联网、不存文件。“一起听”一关它就退出。
import Cocoa
import ApplicationServices

@_silgen_name("responsibility_spawnattrs_setdisclaim")
private func setDisclaim(_ a: UnsafeMutablePointer<posix_spawnattr_t?>, _ on: Int32) -> Int32

// 换成“自己对自己负责”再跑一遍：这样系统设置里那个开关只给这个小程序，不会给到 Python 或 Claude
if getenv("YQT_SELF") == nil {
    setenv("YQT_SELF", "1", 1)
    var a: posix_spawnattr_t? = nil
    posix_spawnattr_init(&a)
    posix_spawnattr_setflags(&a, Int16(POSIX_SPAWN_SETEXEC))
    _ = setDisclaim(&a, 1)
    var argv: [UnsafeMutablePointer<CChar>?] = CommandLine.arguments.map { strdup($0) }
    argv.append(nil)
    var pid: pid_t = 0
    _ = posix_spawn(&pid, Bundle.main.executablePath ?? CommandLine.arguments[0], nil, &a, argv, environ)
}

let lock = NSLock()
func out(_ o: [String: Any]) {
    guard let d = try? JSONSerialization.data(withJSONObject: o) else { return }
    lock.lock(); FileHandle.standardOutput.write(d + Data([10])); lock.unlock()
}
func ask() { _ = AXIsProcessTrustedWithOptions([kAXTrustedCheckOptionPrompt.takeUnretainedValue() as String: true] as CFDictionary) }

let APPS = ["com.openai.codex", "com.openai.chat"]
var opened: [pid_t: String] = [:]                          // 请哪个窗口把文字交出来过，走的时候要还原
func leave() -> Never {
    for (pid, key) in opened { AXUIElementSetAttributeValue(AXUIElementCreateApplication(pid), key as CFString, kCFBooleanFalse) }
    exit(0)
}

func look() {
    guard let app = APPS.flatMap({ NSRunningApplication.runningApplications(withBundleIdentifier: $0) }).first(where: { $0.activationPolicy == .regular && !$0.isTerminated }) else { out(["t": "rows", "running": false, "rows": []]); return }
    let pid = app.processIdentifier, e = AXUIElementCreateApplication(pid)
    AXUIElementSetMessagingTimeout(e, 1.5)
    if opened[pid] == nil { opened[pid] = "AXManualAccessibility"; AXUIElementSetAttributeValue(e, "AXManualAccessibility" as CFString, kCFBooleanTrue); Thread.sleep(forTimeInterval: 1.5) }
    var rows: [[Any]] = [], seen = 0
    for turn in 0..<3 {
        rows = []; seen = 0; late = Date().addingTimeInterval(5)
        var w: CFTypeRef?
        AXUIElementCopyAttributeValue(e, kAXWindowsAttribute as CFString, &w)
        for x in (w as? [AXUIElement]) ?? [] { walk(x, 0, &rows, &seen) }
        if seen > 60 || ((w as? [AXUIElement]) ?? []).isEmpty { break }
        if turn == 1 { opened[pid] = "AXEnhancedUserInterface"; AXUIElementSetAttributeValue(e, "AXEnhancedUserInterface" as CFString, kCFBooleanTrue) }
        Thread.sleep(forTimeInterval: 1.5)
    }
    out(["t": "rows", "running": true, "bundle": app.bundleIdentifier ?? "", "seen": seen, "rows": rows])
}

signal(SIGPIPE, SIG_IGN)
signal(SIGTERM, SIG_IGN)
let term = DispatchSource.makeSignalSource(signal: SIGTERM, queue: .global())
term.setEventHandler { leave() }
term.resume()
Thread.detachNewThread {                                   // “一起听”没了，这根管子会断
    while let l = readLine() { if l == "ask" && !AXIsProcessTrusted() { ask() } }
    leave()
}

let ok = AXIsProcessTrusted()
out(["t": "access", "ok": ok])
if CommandLine.arguments.contains("--check") { exit(ok ? 0 : 1) }
let every = CommandLine.arguments.compactMap { Double($0) }.first ?? 30
let began = Date()
while true {
    if AXIsProcessTrusted() != ok || (!ok && Date().timeIntervalSince(began) > 20) { leave() }     // 开关变了，或等久了，就退出让“一起听”重新叫起来，免得拿着旧答案
    if ok { autoreleasepool { look() } }
    Thread.sleep(forTimeInterval: ok ? every : 1)
}
