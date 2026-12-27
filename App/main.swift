// “一起听”从这里开始：开窗、摆菜单，把页面要做的事交给对的人。
import Cocoa
import UserNotifications

final class Together: NSObject, NSApplicationDelegate, UNUserNotificationCenterDelegate {
    private var shell: Shell!, awake: NSObjectProtocol?
    private let ears = Listen(), GO = ["sound": "Privacy_AudioCapture", "access": "Privacy_Accessibility"]

    func applicationDidFinishLaunching(_ n: Notification) {
        menu(); shell = Shell(root: Bundle.main.resourceURL!.appendingPathComponent("web"), book: .standard)
        ears.tell = { [unowned self] e in shell.tell(e) }; shell.did = { [unowned self] in act($0, $1, $2) }
        UNUserNotificationCenter.current().delegate = self; shell.show()
    }
    func applicationShouldHandleReopen(_ a: NSApplication, hasVisibleWindows: Bool) -> Bool { shell.show(); return false }                 // 点 Dock 里的图标，收起来的小窗就回来
    func applicationWillTerminate(_ n: Notification) { ears.stop() }

    private func act(_ what: String, _ e: [String: Any], _ reply: @escaping Shell.Reply) {
        let claude = e["claude"] as? Bool ?? false, gpt = e["gpt"] as? Bool ?? false
        switch what {
        case "ready": reply(["on": ears.on, "key": Claude.has])
        case "listen":
            if e["on"] as? Bool == true {
                ears.start(claude: claude, gpt: gpt); awake = awake ?? ProcessInfo.processInfo.beginActivity(options: .userInitiatedAllowingIdleSystemSleep, reason: "陪着听歌")
            } else { ears.stop(); awake.map(ProcessInfo.processInfo.endActivity); awake = nil }
            reply(nil)
        case "set": ears.words.set(claude: claude, gpt: gpt); reply(nil)
        case "allow": ears.words.ask(); reply(nil)
        case "press": Song.press(e["key"] as? String ?? ""); reply(nil)
        case "open": if let p = GO[e["what"] as? String ?? ""] { NSWorkspace.shared.open(URL(string: "x-apple.systempreferences:com.apple.preference.security?" + p)!) }; reply(nil)
        case "ask": Claude.ask(e["rules"] as? String ?? "", e["facts"] as? String ?? "", e["shape"] as? [String: Any] ?? [:]) { reply($0) }
        case "key": DispatchQueue.main.async { Claude.change(); reply(Claude.has) }
        case "nokey": Claude.keep(nil); reply(Claude.has)
        case "click": Lamp.pull(e["on"] as? Bool ?? true); reply(nil)                        // 拉一下灯绳
        case "say":                                                                          // 小窗收起来时，要紧的那一句用通知送到；不让发通知，就把小窗叫回来
            let c = UNMutableNotificationContent(), u = UNUserNotificationCenter.current(); c.body = e["text"] as? String ?? ""; reply(nil)
            u.requestAuthorization(options: [.alert]) { [weak self] ok, _ in if ok { u.add(UNNotificationRequest(identifier: "say", content: c, trigger: nil)) } else { DispatchQueue.main.async { self?.shell.show() } } }
        case "quit": reply(nil); NSApp.terminate(nil)
        default: reply(nil)
        }
    }
    func userNotificationCenter(_ c: UNUserNotificationCenter, didReceive r: UNNotificationResponse, withCompletionHandler done: @escaping () -> Void) { shell.show(); done() }

    private func menu() {
        let bar = NSMenu()
        func add(_ title: String, _ rows: [(String, Selector, String)?]) {
            let m = NSMenu(title: title), i = NSMenuItem(); i.submenu = m; bar.addItem(i)
            for r in rows { m.addItem(r.map { NSMenuItem(title: $0.0, action: $0.1, keyEquivalent: $0.2) } ?? .separator()) }
        }
        add("一起听", [("关于一起听", #selector(NSApplication.orderFrontStandardAboutPanel(_:)), ""), nil, ("隐藏一起听", #selector(NSApplication.hide(_:)), "h"), ("显示全部", #selector(NSApplication.unhideAllApplications(_:)), ""), nil, ("退出一起听", #selector(NSApplication.terminate(_:)), "q")])
        add("编辑", [("剪切", #selector(NSText.cut(_:)), "x"), ("复制", #selector(NSText.copy(_:)), "c"), ("粘贴", #selector(NSText.paste(_:)), "v"), ("全选", #selector(NSText.selectAll(_:)), "a")])
        add("窗口", [("收起来，继续听", #selector(tuck), "w")]); NSApp.mainMenu = bar
    }
    @objc private func tuck() { shell.hide() }
}

let app = NSApplication.shared, one = Together()
app.delegate = one; app.setActivationPolicy(.regular); app.run()
