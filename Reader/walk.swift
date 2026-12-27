import Cocoa
import ApplicationServices

// 一行一行收：[层级, 种类, 小类, 文字, 样式名, 编号, 网址, [左, 上, 宽, 高]]
let KEYS = [kAXRoleAttribute, kAXSubroleAttribute, kAXValueAttribute, kAXTitleAttribute, kAXDescriptionAttribute, "AXDOMClassList", "AXDOMIdentifier", kAXURLAttribute, kAXPositionAttribute, kAXSizeAttribute, kAXChildrenAttribute] as [String]

var late = Date.distantFuture                            // 看太久就先停，不拖慢 ChatGPT
func walk(_ e: AXUIElement, _ depth: Int, _ rows: inout [[Any]], _ seen: inout Int) {
    if depth > 120 || seen > 20000 || Date() > late { return }
    seen += 1
    var v: CFArray?
    guard AXUIElementCopyMultipleAttributeValues(e, KEYS as CFArray, [], &v) == .success, let a = v as? [Any], a.count == KEYS.count else { return }
    func s(_ i: Int, _ n: Int) -> String { (a[i] as? String).map { String($0.prefix(n)) } ?? "" }
    let role = s(0, 40), sub = s(1, 40)
    if ["AXTextArea", "AXTextField", "AXComboBox", "AXSecureTextField", "AXMenuBar", "AXApplication"].contains(role) || sub == "AXLandmarkNavigation" || sub == "AXSecureTextField" { return }     // 还没发出去的字、旁边的对话清单，都不看
    let text = [s(2, 1200), s(3, 300), s(4, 300)].first { !$0.isEmpty } ?? ""
    let cls = ((a[5] as? [String]) ?? []).joined(separator: " "), id = s(6, 160), url = (a[7] as? URL)?.absoluteString ?? ""
    var p = CGPoint.zero, z = CGSize.zero
    if CFGetTypeID(a[8] as CFTypeRef) == AXValueGetTypeID() { AXValueGetValue(a[8] as! AXValue, .cgPoint, &p) }
    if CFGetTypeID(a[9] as CFTypeRef) == AXValueGetTypeID() { AXValueGetValue(a[9] as! AXValue, .cgSize, &z) }
    if !text.isEmpty || !id.isEmpty || !url.isEmpty || cls.contains("message") { rows.append([depth, role, sub, text, String(cls.prefix(300)), id, String(url.prefix(300)), [p.x, p.y, z.width, z.height].map { $0.isFinite ? Int($0) : 0 }]) }
    for c in (a[10] as? [AXUIElement]) ?? [] { walk(c, depth + 1, &rows, &seen) }
}
