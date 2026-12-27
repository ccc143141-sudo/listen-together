// 小窗：没有边框、浮在最上面的一扇窗，里面放着 web 文件夹里的页面。页面和 Mac 之间传话也在这里。
// 页面只能读自己带的文件，连不了网。
import Cocoa
import WebKit

private final class Pane: NSWindow {                                      // 没有边框的窗默认不收键盘
    override var canBecomeKey: Bool { true }
    override var canBecomeMain: Bool { true }
}
private final class Page: WKWebView {
    override func acceptsFirstMouse(for event: NSEvent?) -> Bool { true }   // 你在别的软件里忙时，点一下按钮就算数，不用先点一下窗
    override func willOpenMenu(_ menu: NSMenu, with event: NSEvent) { menu.removeAllItems() }
}

final class Shell: NSObject, NSWindowDelegate, WKNavigationDelegate, WKURLSchemeHandler, WKScriptMessageHandlerWithReply {
    typealias Reply = (Any?) -> Void
    var did: (_ what: String, _ e: [String: Any], _ reply: @escaping Reply) -> Void = { _, _, r in r(nil) }       // 页面要做的事
    static let SIZE = ["full": NSSize(width: 400, height: 676), "scene": NSSize(width: 400, height: 480), "mini": NSSize(width: 400, height: 100)]
    let window: NSWindow; private(set) var view: WKWebView!
    private let root: URL, book: UserDefaults
    private var down: NSEvent?, eyes: Any?, alive = false, waiting = [String](), moved = 0.0

    init(root: URL, book: UserDefaults) {
        self.root = root.standardizedFileURL; self.book = book
        let c = WKWebViewConfiguration(); c.websiteDataStore = .nonPersistent(); c.preferences.inactiveSchedulingPolicy = .none               // 收起来以后也接着听
        let size = Self.SIZE[Self.form(book)]!
        window = Pane(contentRect: NSRect(origin: .zero, size: size), styleMask: [.borderless], backing: .buffered, defer: false)
        super.init(); c.setURLSchemeHandler(self, forURLScheme: "together")
        c.userContentController.addScriptMessageHandler(self, contentWorld: .page, name: "app")
        c.userContentController.addUserScript(WKUserScript(source: "window.SAVED = " + Self.json(saved()), injectionTime: .atDocumentStart, forMainFrameOnly: true))
        view = Page(frame: NSRect(origin: .zero, size: size), configuration: c)
        view.setValue(false, forKey: "drawsBackground"); view.navigationDelegate = self; view.autoresizingMask = [.width, .height]; view.allowsMagnification = false
        view.wantsLayer = true; view.layer?.cornerRadius = 26; view.layer?.masksToBounds = true                  // 四个角在这里切圆：网页自己切不到会动的那层画
        window.title = "一起听"; window.isReleasedWhenClosed = false; window.isOpaque = false; window.backgroundColor = .clear; window.hasShadow = true
        window.level = .floating; window.collectionBehavior = [.canJoinAllSpaces]; window.animationBehavior = .none; window.delegate = self
        window.contentView = view; view.addTrackingArea(NSTrackingArea(rect: .zero, options: [.mouseEnteredAndExited, .mouseMoved, .activeAlways, .inVisibleRect], owner: self))
        eyes = NSEvent.addLocalMonitorForEvents(matching: .leftMouseDown) { [weak self] e in self?.down = e; return e }
        NotificationCenter.default.addObserver(self, selector: #selector(settle), name: NSApplication.didChangeScreenParametersNotification, object: nil)
        put(size, first: true); view.load(URLRequest(url: URL(string: "together://app/index.html")!))
    }

    // ---- 页面记的东西：听过的歌是什么调、哪里变强，还有选的窗 ----
    private func saved() -> [String: Any] { (book.dictionary(forKey: "page") as? [String: String] ?? [:]).compactMapValues { try? JSONSerialization.jsonObject(with: Data($0.utf8), options: .fragmentsAllowed) } }
    private static func form(_ b: UserDefaults) -> String { let f = (b.dictionary(forKey: "page")?["form"] as? String ?? "").trimmingCharacters(in: ["\""]); return SIZE[f] == nil ? "full" : f }
    private func save(_ k: String, _ v: Any?) {
        var all = book.dictionary(forKey: "page") ?? [:]; if let v, !(v is NSNull) { all[k] = Self.json(v) } else { all[k] = nil }; book.set(all, forKey: "page")
    }
    private static func json(_ v: Any) -> String { (try? JSONSerialization.data(withJSONObject: v, options: .fragmentsAllowed)).flatMap { String(data: $0, encoding: .utf8) } ?? "null" }

    // ---- 放在哪：记住右下角，变大变小时那个角不动，也不让它跑出屏幕 ----
    private func put(_ size: NSSize, first: Bool = false) {
        var corner = NSPoint(x: window.frame.maxX, y: window.frame.minY)
        if first { if let p = book.array(forKey: "corner") as? [Double], p.count == 2 { corner = NSPoint(x: p[0], y: p[1]) } else if let s = NSScreen.main?.visibleFrame { corner = NSPoint(x: s.maxX - 24, y: s.minY + 24) } }
        var f = NSRect(x: corner.x - size.width, y: corner.y, width: size.width, height: size.height)
        if let s = (NSScreen.screens.max { Self.area($0.frame.intersection(f)) < Self.area($1.frame.intersection(f)) } ?? NSScreen.main)?.visibleFrame {
            f.origin.x = min(max(f.minX, s.minX), s.maxX - f.width); f.origin.y = min(max(f.minY, s.minY), max(s.minY, s.maxY - f.height))
        }
        window.setFrame(f, display: true); shade()
    }
    private static func area(_ r: NSRect) -> CGFloat { r.isNull ? 0 : r.width * r.height }
    @objc private func settle() { put(window.frame.size) }
    private func shade() { for t in [0.05, 0.3, 0.7] { DispatchQueue.main.asyncAfter(deadline: .now() + t) { [weak self] in self?.window.invalidateShadow() } } }        // 影子按画出来的样子重新描一遍
    func windowDidMove(_ n: Notification) { book.set([window.frame.maxX, window.frame.minY], forKey: "corner") }
    func show() { window.makeKeyAndOrderFront(nil); NSApp.activate(ignoringOtherApps: true) }
    func hide() { window.orderOut(nil) }

    // 窗在后面时，网页自己不知道鼠标来了，所以告诉它一声，角上的按钮才会出来，光点也才知道你靠近了
    @objc func mouseEntered(with e: NSEvent) { tell(["type": "over", "on": true]) }
    @objc func mouseExited(with e: NSEvent) { tell(["type": "over", "on": false]) }
    @objc func mouseMoved(with e: NSEvent) {
        guard alive, !(NSApp.isActive && window.isKeyWindow), abs(e.timestamp - moved) > 0.03 else { return }; moved = e.timestamp
        let p = view.convert(e.locationInWindow, from: nil); tell(["type": "at", "x": p.x, "y": view.isFlipped ? p.y : view.bounds.height - p.y])
    }

    // ---- 传话 ----
    func tell(_ e: [String: Any]) { let row = "together.hear(" + Self.json(e) + ")"; alive ? view.evaluateJavaScript(row, completionHandler: nil) : waiting.append(row); if waiting.count > 400 { waiting.removeFirst(200) } }
    func userContentController(_ u: WKUserContentController, didReceive m: WKScriptMessage, replyHandler: @escaping (Any?, String?) -> Void) {
        guard m.frameInfo.isMainFrame, m.frameInfo.securityOrigin.protocol == "together", let e = m.body as? [String: Any], let what = e["do"] as? String else { return replyHandler(nil, nil) }
        switch what {
        case "ready": alive = true; did(what, e) { [weak self] v in replyHandler(v, nil); guard let self else { return }; for r in self.waiting { self.view.evaluateJavaScript(r, completionHandler: nil) }; self.waiting = [] }; shade()
        case "save": if let k = e["k"] as? String { save(k, e["v"]) }; replyHandler(nil, nil)
        case "place": if let f = e["form"] as? String, let s = Self.SIZE[f] { put(s) }; replyHandler(nil, nil)
        case "drag": if NSEvent.pressedMouseButtons & 1 == 1, let d = down { window.performDrag(with: d) }; replyHandler(nil, nil)
        case "hide": hide(); did(what, e) { _ in }; replyHandler(nil, nil)
        default: did(what, e) { v in replyHandler(v, nil) }
        }
    }

    // ---- 页面的文件从这里拿 ----
    private static let KIND = ["css": "text/css; charset=utf-8", "html": "text/html; charset=utf-8", "js": "text/javascript; charset=utf-8", "webp": "image/webp", "png": "image/png"]
    func webView(_ w: WKWebView, start t: WKURLSchemeTask) {
        guard let u = t.request.url else { return }
        let f = root.appendingPathComponent(u.path).standardizedFileURL, ok = u.host == "app" && f.path.hasPrefix(root.path + "/"), d = ok ? try? Data(contentsOf: f) : nil
        let head = ["Content-Type": Self.KIND[f.pathExtension] ?? "application/octet-stream", "Content-Length": String(d?.count ?? 0), "Cache-Control": "no-store"]
        t.didReceive(HTTPURLResponse(url: u, statusCode: d == nil ? 404 : 200, httpVersion: "HTTP/1.1", headerFields: head)!); if let d { t.didReceive(d) }; t.didFinish()
    }
    func webView(_ w: WKWebView, stop t: WKURLSchemeTask) {}
    func webView(_ w: WKWebView, decidePolicyFor a: WKNavigationAction, decisionHandler: @escaping (WKNavigationActionPolicy) -> Void) { decisionHandler(a.request.url?.scheme == "together" && a.request.url?.host == "app" ? .allow : .cancel) }
    func webViewWebContentProcessDidTerminate(_ w: WKWebView) { alive = false; waiting = []; w.load(URLRequest(url: URL(string: "together://app/index.html")!)) }        // 网页那边万一倒了，重新开，接着听
}
