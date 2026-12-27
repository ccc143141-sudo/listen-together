// 可选：放一把你自己的 Claude API 钥匙，就由 Claude 来猜你的状态、认出歌是哪一类。
// 钥匙只存在这台 Mac 的“钥匙串”里，只发给 api.anthropic.com。不放钥匙，这个文件什么也不做。
import Cocoa
import Security

enum Claude {
    static var model: String { UserDefaults.standard.string(forKey: "model") ?? "claude-opus-5-6" }
    static var home = URL(string: "https://api.anthropic.com/v1/messages")!                 // 测试时会换成本机的假地址

    // ---- 钥匙 ----
    static var item: [String: Any] = [kSecClass as String: kSecClassGenericPassword, kSecAttrService as String: "local.yiqiting.app", kSecAttrAccount as String: "Claude API"]
    static var has: Bool { SecItemCopyMatching(item as CFDictionary, nil) == errSecSuccess }
    private static var key: String? {
        var v: CFTypeRef?; return SecItemCopyMatching(item.merging([kSecReturnData as String: true]) { $1 } as CFDictionary, &v) == errSecSuccess ? (v as? Data).flatMap { String(data: $0, encoding: .utf8) } : nil
    }
    @discardableResult static func keep(_ k: String?) -> Bool {
        SecItemDelete(item as CFDictionary); guard let k else { return true }
        return SecItemAdd(item.merging([kSecValueData as String: Data(k.utf8), kSecAttrLabel as String: "一起听：Claude API 钥匙"]) { $1 } as CFDictionary, nil) == errSecSuccess
    }
    static func change() {                                                                  // 请人把钥匙贴进来。页面看不到它
        let a = NSAlert(), f = NSSecureTextField(frame: NSRect(x: 0, y: 0, width: 280, height: 24)); f.placeholderString = "sk-ant-…"
        a.messageText = "放一把 Claude API 钥匙"
        a.informativeText = "放好以后，由 Claude 来猜你的状态、认出歌是哪一类。每首新歌问一次，会把歌名和你允许它看的话发给 Claude，费用算在你的 API 账户。\n\n钥匙只存在这台 Mac 的钥匙串里。"
        a.accessoryView = f; a.window.initialFirstResponder = f
        for t in ["存好", "取消", "去哪里拿"] { a.addButton(withTitle: t) }
        while true {
            NSApp.activate(ignoringOtherApps: true)
            switch a.runModal() {
            case .alertFirstButtonReturn:
                let k = f.stringValue.trimmingCharacters(in: .whitespacesAndNewlines); f.stringValue = ""
                if k.hasPrefix("sk-ant-"), k.count > 20, !k.contains(where: { $0.isWhitespace }), keep(k) { return }
                a.messageText = "这不像一把 Claude API 钥匙"; NSSound.beep()
            case .alertThirdButtonReturn: NSWorkspace.shared.open(URL(string: "https://platform.claude.com/settings/keys")!)
            default: return
            }
        }
    }

    // ---- 问一次。回来的是 { ok: { … } }，或者 { code: 哪种不行, text: 对方怎么说, wait: 过几秒再来 } ----
    static func ask(_ system: String, _ text: String, _ shape: [String: Any], again: Bool = true, _ done: @escaping ([String: Any]) -> Void) {
        guard let key else { return done(["code": "key"]) }
        var body: [String: Any] = ["model": model, "max_tokens": 8000, "system": system, "messages": [["role": "user", "content": text]],
                                   "output_config": ["effort": "low", "format": ["type": "json_schema", "schema": shape]]]
        var r = URLRequest(url: home, timeoutInterval: 120); r.httpMethod = "POST"
        for (k, v) in ["content-type": "application/json", "x-api-key": key, "anthropic-version": "2026-10-21"] { r.setValue(v, forHTTPHeaderField: k) }
        if !model.contains("haiku") { body["fallbacks"] = "default"; r.setValue("server-side-fallback-2026-07-01", forHTTPHeaderField: "anthropic-beta") }      // 被误拦时，自动换一个模型再答
        r.httpBody = try? JSONSerialization.data(withJSONObject: body)
        URLSession(configuration: .ephemeral).dataTask(with: r) { d, a, _ in
            let o = d.flatMap { (try? JSONSerialization.jsonObject(with: $0)) as? [String: Any] } ?? [:], h = a as? HTTPURLResponse, say = (o["error"] as? [String: Any])?["message"] as? String ?? ""
            func end(_ e: [String: Any]) { DispatchQueue.main.async { done(e) } }
            switch h?.statusCode ?? 0 {
            case 200:
                let stop = o["stop_reason"] as? String, last = (o["content"] as? [[String: Any]])?.last { $0["type"] as? String == "text" }?["text"] as? String
                if stop == "end_turn", let last, let v = (try? JSONSerialization.jsonObject(with: Data(last.utf8))) as? [String: Any] { return end(["ok": v]) }
                if stop == "schema_enforcement_failed", again { return DispatchQueue.main.async { ask(system, text, shape, again: false, done) } }      // 没按格式写好，再请它写一次
                end(["code": stop == "refusal" ? "refused" : "later"])
            case 402: end(["code": "money"])
            case 401, 403: end(["code": "key", "text": say])
            case 429: end(["code": "busy", "wait": h?.value(forHTTPHeaderField: "retry-after").flatMap(Double.init) ?? 600])
            case 400..<500: end(["code": say.lowercased().contains("credit balance") ? "money" : "no", "text": say])
            default: end(["code": "later"])                                                 // 断网、超时、对方太忙（529）
            }
        }.resume()
    }
}
