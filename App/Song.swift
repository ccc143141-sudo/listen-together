// 现在放的是什么歌、放到哪了；还有替你按播放键。
// 从 macOS 15.4 起，普通软件问不到“正在播放”，系统自带的 osascript 还能问，所以请它帮忙。
import Foundation

final class Song {
    var tell: ([String: Any]) -> Void = { _ in }
    var moved: () -> Void = {}                                           // 换歌、拖动、从头再放：前面听到的拍子不算数了
    private(set) var playing = false
    private var follow: Follow?, on = false, title: String?, pos = 0.0, at = 0.0, times = 1

    private static let ASK = """
    ObjC.import('Foundation');
    function run() {
      $.NSBundle.bundleWithPath('/System/Library/PrivateFrameworks/MediaRemote.framework/').load;
      const R = $.NSClassFromString('MRNowPlayingRequest'), out = $.NSFileHandle.fileHandleWithStandardOutput;
      while (true) {
        let o = { title: null };
        const item = R.localNowPlayingItem;
        if (!item.isNil() && !item.nowPlayingInfo.isNil()) {
          const g = k => { const v = item.nowPlayingInfo.valueForKey('kMRMediaRemoteNowPlayingInfo' + k); return v.isNil() ? null : v.js; };
          const on = R.localIsPlaying, dur = g('Duration') || 0, ts = g('Timestamp');
          const pos = (g('ElapsedTime') || 0) + (ts && on ? (Date.now() - ts) / 1000 * (g('PlaybackRate') || 0) : 0);
          o = { title: g('Title'), artist: g('Artist'), album: g('Album'), pos: Math.max(0, dur ? Math.min(pos, dur) : pos), dur: dur, playing: !!on };
        }
        out.writeData($(JSON.stringify(o) + '\\n').dataUsingEncoding($.NSUTF8StringEncoding));
        delay(1);
      }
    }
    """
    private static let PRESS = """
    ObjC.import('Foundation');
    function run(argv) {
      $.NSBundle.bundleWithPath('/System/Library/PrivateFrameworks/MediaRemote.framework/').load;
      ObjC.bindFunction('MRMediaRemoteSendCommand', ['bool', ['int', 'id']]);
      $.MRMediaRemoteSendCommand(+argv[0], $());
      delay(.4);
    }
    """

    func start() { guard !on else { return }; on = true; title = nil; times = 1; playing = false; look() }
    func stop() { on = false; follow?.stop(); follow = nil }
    private func look() {
        guard on else { return }; weak var me: Follow?                       // 只有眼下这一个走了才重新叫，不然会越叫越多
        let f = Follow("/usr/bin/osascript", ["-l", "JavaScript", "-"], line: { [weak self] e in DispatchQueue.main.async { self?.heard(e) } },
                       over: { [weak self] in DispatchQueue.main.asyncAfter(deadline: .now() + 2) { if let self, let me, self.follow === me { self.look() } } })
        me = f; follow = f; if f.run() { f.say(Self.ASK); f.done() }
    }
    private func heard(_ e: [String: Any]) {
        guard on else { return }
        let now = Date().timeIntervalSince1970, here = e["pos"] as? Double ?? 0, dur = e["dur"] as? Double ?? 0, name = e["title"] as? String
        playing = e["playing"] as? Bool ?? false
        if name != title { title = name; times = 1; moved() }
        else if name != nil {
            if here < 5, dur > 15, pos > dur - 15 { times += 1 }
            if playing, abs(here - pos - (now - at)) > 1.5 { moved() }
        }
        pos = here; at = now
        tell(e.merging(["type": "song", "times": times]) { $1 })
    }

    static func press(_ key: String) {
        guard let code = ["play": "0", "pause": "1", "next": "4", "prev": "5"][key] else { return }
        DispatchQueue.global().async { _ = Tool.out("/usr/bin/osascript", ["-l", "JavaScript", "-", code], say: PRESS) }
    }
}
