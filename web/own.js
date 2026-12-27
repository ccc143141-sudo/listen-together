// 它自己会的：不联网，看时间、歌和你允许它看的字猜状态，再听听歌是哪一类。
// 猜得不准，改这里就行。
const Own = (() => {
const CARE = '现在就找个信得过的人说说话，或者打 12356。';      // 全国统一心理援助热线
const HURT = /不想活|活不下去|想自杀|要自杀|想去死|(真的|真|好|就|只|很)想死(?!你|机)|结束(自己|我)的?(生命|一生)|伤害自己|自残|割腕|不如死了|kill myself|suicidal|want to die|end my life/i;
const HINT = {
  tense: /(?<!不)急|赶紧|赶快|赶不|来不及|快点|马上要|截止|ddl|deadline|又错|又坏|又不行|怎么还|怎么又|报错|崩溃|烦死|好烦|气死|搞不定|卡住|urgent|asap/gi,
  tired: /好累|太累|累了|累死|困了|好困|想睡|熬夜|没睡|睡不着|撑不住|tired|sleepy|exhausted/gi,
  happy: /哈哈|好耶|太好了|太棒|成功了|搞定了|开心|(?<!不)喜欢|(?<!不)漂亮|完美|yay|awesome|love it/gi,
  down: /难过|想哭|哭了|没意思|难受|失眠|孤单|孤独|心累|失望|好丧|郁闷|lonely|depressed/gi,
};
const total = w => w ? w.claude + w.code + w.codex + w.gpt : 0, ago = l => (Date.now() - l.ms) / 60000;

// ---- 这首歌是哪一类 ----
const KINDS = ['流行', '抒情流行', '流行摇滚', '摇滚', '民谣', '说唱', 'R&B', '电子舞曲', '电子', '古风', '爵士', '管弦乐', '钢琴曲', '吉他曲', '轻音乐', '氛围音乐', '儿歌', '其他'];
// 比名字之前：繁体换成简体，全用小写；key 再去掉空格和标点，bare 去掉歌名后面的括号和 Live 这些
const TWIN = Object.fromEntries('愛爱戀恋歡欢氣气簡简單单園园遊游會会窩窝漿浆條条給给寵宠貓猫學学後后餘余兩两結结婚婚們们樂乐隊队團团蘇苏綠绿飛飞兒儿紙纸長长風风國国戲戏腔腔漢汉箏筝蘭兰東东發发煙烟離离錯错別别淚泪傷伤說说對对過过來来見见開开夢梦聽听寶宝貝贝親亲牽牵蜜蜜動动響响絃弦愽博黃黄龍龙陳陈靜静麗丽偉伟倫伦張张謝谢許许嶽岳馬马車车魚鱼絲丝鐵铁棧栈燈灯書书寫写畫画時时間间歲岁處处雙双點点滿满亞亚軒轩嚴严爺爷門门劉刘體体煉炼傑杰鄧邓蕭萧鄭郑趙赵孫孙楊杨葉叶羅罗難难獨独轉转記记質质脫脱雲云憶忆當当鳥鸟殘残賓宾曖暧邊边斷断約约領领遺遗為为麼么應应該该讓让還还沒没誰谁願愿'.match(/../gu).map(p => [...p]));
const plain = s => [...String(s || '').toLowerCase().replace(/[‘’`]/g, "'")].map(c => TWIN[c] ?? c).join(''), key = s => plain(s).replace(/[^\p{L}\p{N}]/gu, '');
const cut = s => plain(s).replace(/(?<=.)\s*[(（\[【〔].*$/, '').replace(/\s+[-–—]\s+.*$/, '').replace(/\s*\b(live|remaster(ed)?|acoustic|feat\.?|ft\.?)(\b.*)?$/, '').trim(), bare = s => key(cut(s)) || key(s);
// 歌名里就写着的
const DJ = /\bdj\b|dj版|remix|电音|蹦迪|慢摇(?!滚)|车载|舞曲|夜店|\b(edm|house|techno|trance|dubstep|hardstyle|phonk|club mix|extended mix)\b/i;
const OLD = /古风|国风|中国风|戏腔|汉服|国乐|民乐|古琴|古筝|琵琶|二胡|竹笛|洞箫|江湖|长安|青花瓷|东风破|发如雪|兰亭序|烟花易冷|千里之外|菊花台|牵丝戏|锦鲤抄|赤伶|探窗|辞九门|虞兮叹|半壶纱|芒种|典狱司|卷珠帘|左手指月|不老梦|倾尽天下|权御天下/;
const BARD = /银临|河图|双笙|音频怪物|墨明棋妙|音阙诗听|伦桑|等什么君|慕寒|\bhita\b|小曲儿|不才|五音jw/i;
// 歌单：歌名太常见的，等号后面写着歌手，歌手对得上才算
const book = text => new Map(text.split('|').map(s => { const [t, a] = s.split('='); return [key(t), a ? a.split(',') : null]; }));
const within = (list, song) => { const who = list.get(bare(song.title)); return who === null || !!who?.some(a => plain(song.artist).includes(a)); };
// 常见的甜歌
const CANDY = book(`告白气球|简单爱|可爱女人|星晴|甜甜的|园游会|七里香|浪漫手机|爱的飞行日记|屋顶=周杰伦,jay chou,温岚,吴宗宪|有点甜|不分手的恋爱|小星星=汪苏泷|万有引力=汪苏泷|恋爱ing|小酒窝|豆浆油条|今天你要嫁给我|就是爱你=陶喆|爱很简单|暖暖=梁静茹,fish leong|小手拉大手|甜蜜蜜|月亮代表我的心|日不落=蔡依林,jolin|爱你=王心凌,cyndi|睫毛弯弯|彩虹的微笑|当你=王心凌,cyndi,林俊杰|honey=王心凌,cyndi|花的嫁纱|大城小爱|爱的就是你|情非得已|最浪漫的事|明天我要嫁给你|明天我要嫁给你了|明天我要嫁给你啦|咱们结婚吧|终于等到你|你最珍贵|你的甜蜜|好想你=朱主爱,joyce,四叶草|学猫叫|往后余生|你笑起来真好看|稳稳的幸福|我喜欢上你时的内心活动|慢慢喜欢你|特别的人=方大同,khalil|爱爱爱=方大同,khalil|恋爱告急|爱的主打歌|爱的魔法|爱的双重魔力|有何不可|宠爱=tfboys|遇见你的时候所有星星都落到我头上|给你们=张宇|恋爱达人|恋爱大过天|亲亲我的宝贝|撒野=凯瑟喵|只对你有感觉|小情话|恋爱循环|恋爱サーキュレーション|恋愛サーキュレーション|恋=星野源|好きだから|gee=girls,少女时代,소녀시대|cheer up=twice|what is love=twice|heart shaker=twice|hype boy=newjeans|super shy=newjeans|magnetic=illit|blueming=iu,아이유|밤편지|through the night=iu|all for you=徐仁国,서인국|some=soyou,sistar,소유|love story=taylor|lover=taylor|paper rings=taylor|enchanted=taylor|sugar=maroon|perfect=ed sheeran|thinking out loud=ed sheeran|just the way you are|marry you=bruno mars|marry me=jason derulo,train|i'm yours=jason mraz|lucky=jason mraz,colbie|bubbly=colbie|a thousand years=christina perri|can't help falling in love|l-o-v-e|my girl=temptations|beautiful in white|nothing's gonna change my love for you|i do=911|i love you 3000|say you won't let go|all of me=john legend|everything=michael bubl|best part=daniel caesar,h.e.r|golden hour=jvke|until i found you|those eyes=new west|valentine=laufey|put your head on my shoulder|dandelions=ruth b|call me maybe|adore you=harry styles|kiss me=sixpence|falling in love at a coffee shop`);
// 常见的伤感歌
const BLUE = book(`后来=刘若英,rene|可惜没如果|说好不哭|安静=周杰伦,jay chou|搁浅=周杰伦,jay chou|轨迹=周杰伦,jay chou|退后=周杰伦,jay chou|我不配=周杰伦,jay chou|说好的幸福呢|最长的电影|一路向北=周杰伦,jay chou|明明就=周杰伦,jay chou|算什么男人|不该=周杰伦,jay chou,张惠妹|枫=周杰伦,jay chou|十年=陈奕迅,eason|好久不见=陈奕迅,eason|你的背包|淘汰=陈奕迅,eason|爱情转移|富士山下|明年今日|k歌之王|人来人往=陈奕迅,eason|不要说话=陈奕迅,eason|我们=陈奕迅,eason|体面=于文文|分手快乐|会呼吸的痛|可惜不是你|如果有一天=梁静茹,fish leong|演员=薛之谦|你还要我怎样|认真的雪|绅士=薛之谦|刚刚好=薛之谦|方圆几里|意外=薛之谦|我怀念的|开始懂了|我不难过|修炼爱情|她说=林俊杰,jj lin|那些你很冒险的梦|泡沫=邓紫棋,g.e.m|再见=邓紫棋,g.e.m|听海|记得=张惠妹,林俊杰|人质=张惠妹|如果你也听说|原来你什么都不要|我可以抱你吗|掉了=张惠妹|解脱=张惠妹|剪爱|趁早=张惠妹,张宇|雨一直下|独角戏=许茹芸|如果云知道|泪海|背叛=曹格|洋葱=杨宗纬,丁当,平安|其实都没有|空白格|他不爱我|盛夏的果实|阴天=莫文蔚|电台情歌|当爱已成往事|过火=张信哲|爱如潮水|白月光=张信哲|囚鸟|用心良苦|突然好想你|后来的我们|你不是真正的快乐|成全=刘若英,林宥嘉|说谎=林宥嘉|残酷月光|想自由|默=那英|白天不懂夜的黑|嘉宾=张远,路飞文|删了吧|错位时空|漠河舞厅|小半=陈粒|雨爱|暧昧=杨丞琳,薛之谦|左边=杨丞琳|寂寞沙洲冷|断点=张敬轩|只是太爱你|匆匆那年|暗涌|约定=王菲|一生所爱|领悟=辛晓琪,李宗盛|味道=辛晓琪|梦醒时分|你把我灌醉|新不了情|容易受伤的女人|遗憾=许美静,李代沫|为什么相爱的人不能在一起|以后别做朋友|年少有为|说散就散|我们的爱=fir,飞儿|如果当时=许嵩|someone like you=adele|hello=adele|easy on me=adele|when we were young=adele|someone you loved|before you go=lewis capaldi|drivers license|traitor=olivia|when i was your man|all too well|exile=taylor|back to december|let her go=passenger|say something=a great big world|the scientist=coldplay|fix you=coldplay|too good at goodbyes|i'm not the only one|stay with me=sam smith|happier=ed sheeran,olivia|glimpse of us|goodbye my lover|my immortal|hurt=johnny cash,christina,nine inch|nothing compares 2 u|tears in heaven|everybody hurts|skinny love|liability=lorde|when the party's over|lovely=billie|dancing on my own=calum|un-break my heart|all by myself|without you=mariah,nilsson,air supply|it must have been love|jar of hearts|the night we met|heather=conan|impossible=james arthur|how to save a life|yesterday=beatles|i can't make you love me|apologize=onerepublic,timbaland|my heart will go on|first love=宇多田,utada|lemon=米津,yonezu|ドライフラワー|눈,코,입|eyes, nose, lips|if you=bigbang|봄날=방탄,bts|spring day=bts,방탄`);
// 不在甜歌单上的，歌名里要明明白白写着恋爱、告白、喜欢你这些才算；光有一个“爱”字不算。带着 GRIM 里的字，或者正好叫 TRAP 里的名字，都不算
const SWEET = /恋爱|热恋|告白|表白|心动|甜|宝贝|小可爱|抱抱|亲亲|牵(你的)?手|求婚|喜欢上?你|嫁给(我|你)|娶你|大好き|\b(fall(ing|en)?|fell) in love|\bmarry (me|you)\b|\bkiss me\b|\bsweetheart\b|\bbe my (baby|valentine|girl|boy|love)\b/;
const GRIM = /不|没|(?<!特)别(?!扭)|失|忘|错|分手|离|再见|最后|曾|如果|后悔|後悔|后来|前任|以前|回不|可惜|遗憾|假装|算了|对不起|回家|泪|哭|伤|痛|苦|孤|寂寞|散|难过|放手|放开|谎|骗|\b(no|never|not|don't|can't|won't|without|ex|sad|cry|tears?|goodbye|bye|broken|alone|lonely|hurts?|lost|last|stop|used to|anymore|before)\b/, TRAP = new Set(['喜欢你', '心动', '牵手']);
// 伤感也一样：歌名里写着分手、眼泪这些才算，“别哭、不难过”不算；听着又快又重的也不算
const WEEP = /分手|失恋|泪|哭|心碎|伤心|伤感|难过|心痛|遗憾|离别|\b(tears?|cry|crying|heart ?break|heartbroken|broken heart|break ?up|goodbye|lonely)\b/, DRY = /(不|别|没|莫|无|勿)(有|要|会|再|用|必|许|能|想|留|带|说|为我|为你|为她|为他)*(分手|失恋|[眼流落]?泪|哭|心碎|伤心|伤感|难过|心痛|遗憾|离别)|再见.{0,2}(泪|难过|伤心)|哭笑|笑哭|笑出|阵线|快乐|开心|\b(no|not|never|don't|won't|ain't|without|stop|after|happy|party)\b/;
// 乐队。名字里写着“乐队、乐团、band”的也算，交响乐团这些不算
const BANDS = new Set(`五月天|mayday|苏打绿|sodagreen|鱼丁糸|beyond|逃跑计划|旅行团|痛仰|新裤子|反光镜|海龟先生|刺猬|万能青年旅店|二手玫瑰|黑豹|唐朝|零点|信乐团|fir|伍佰|伍佰chinablue|chinablue|纵贯线|草东没有派对|告五人|accusefive|茄子蛋|eggplantegg|八三夭|831|麋先生|宇宙人|落日飞车|美秀集团|康士坦的变化球|理想混蛋|傻子与白痴|回春丹|棱镜|夏日入侵企画|声音玩具|后海大鲨鱼|重塑雕像的权利|鲍家街43号|麻园诗人|丢火车|低苦艾|脑浊|rubberband|suppermoment|dearjane|kolor|linkinpark|coldplay|imaginedragons|onerepublic|maroon5|greenday|nirvana|queen|thebeatles|ledzeppelin|pinkfloyd|acdc|metallica|gunsnroses|bonjovi|aerosmith|u2|radiohead|oasis|blur|muse|redhotchilipeppers|foofighters|pearljam|paramore|evanescence|falloutboy|panicatthedisco|mychemicalromance|simpleplan|sum41|blink182|thekillers|arcticmonkeys|thestrokes|twentyonepilots|thirtysecondstomars|30secondstomars|systemofadown|rammstein|slipknot|bringmethehorizon|avengedsevenfold|nickelback|skillet|threedaysgrace|starset|breakingbenjamin|thescript|the1975|måneskin|scorpions|deeppurple|therollingstones|thecranberries|eagles|thepolice|mumfordsons|oneokrock|radwimps|bumpofchicken|mrsgreenapple|alexandros|spyair|uverworld|larcenciel|xjapan|glay|lunasea|スピッツ|spitz|asiankungfugeneration|kanaboon|official髭男dism|kinggnu|manwithamission|sekainoowari|wanima|bandmaid|scandal|cnblue|ftisland|day6|nflying|therose|hyukoh|혁오|jannabi|잔나비`.split('|'));
const isBand = artist => { const all = plain(artist).split(/\s*[\/、,，;；&＆+×|]\s*|\s+(?:feat\.?|ft\.?|with|x)\s+/); return BANDS.has(key(artist)) || all.some(n => BANDS.has(key(n)) || /乐队|乐团|バンド|밴드|\bband\b/.test(n) && !/交响|管弦|民族|民乐|国乐|中乐|爱乐|室内|合唱|铜管|军乐|弦乐|歌剧|爵士|jazz|big band|brass|wind band|swing|symphon|philharmonic|orchestra/.test(n)); };
const PLUCK = { guzheng: '古筝', pipa: '琵琶', erhu: '二胡', dizi: '笛箫' }, SURE = 4;      // SURE：最像的那一分钟里，二十格有几格很有把握听到民乐才算

function kind(song, music) {                      // 回来的是 { name: 类别, style: 怎么跳, by: 哪样民乐 }。style：sweet 冒爱心，dj 戴墨镜，sad 拿纸巾，robe 穿汉服
  if (!song?.title) return null;
  const m = music || {}, t = m.tags, g = k => t?.[k] || 0, bpm = m.bpm || 0, title = song.title, name0 = cut(title), words = plain([title, song.album, song.artist].join(' ')), east = m.east || 0;
  const play = need => { const [k, v] = Object.entries(m.folk || {}).sort((a, b) => b[1] - a[1])[0] || []; return east >= need && v >= .6 ? PLUCK[k] || '' : ''; };                    // 听着是哪样乐器，不够清楚就不说
  if (DJ.test(title)) return { name: '电子舞曲', style: 'dj' };
  if (OLD.test(words) || BARD.test(plain(song.artist))) return { name: '古风', style: 'robe', by: play(2) };
  const candy = within(CANDY, song), blue = !candy && within(BLUE, song);
  const sweet = candy || SWEET.test(name0) && !GRIM.test(name0) && !TRAP.has(bare(title)) && !(m.minor && m.ksure >= .05 && bpm && bpm < 86);          // 只看唱的是什么。单凭歌名认的，又慢又是小调就不算
  if (!t) return sweet || blue ? { name: '', style: sweet ? 'sweet' : 'sad' } : null;                                                   // 还没听够，类别先不说

  const voice = Math.max(g('singing'), .9 * g('choir_singing'), .8 * g('humming')), synth = g('synthesizer'), keys = Math.max(g('piano'), .9 * g('electric_piano')), wood = Math.max(g('acoustic_guitar'), .9 * g('guitar_strum'), g('ukulele'), .8 * g('mandolin'), g('banjo'));
  const wire = m.wire ?? g('electric_guitar'), kit = m.kit ?? Math.max(g('drum_kit'), .9 * g('drum'), .9 * g('bass_drum')), bows = Math.max(g('orchestra'), .9 * g('bowed_string_instrument'), .8 * g('violin_fiddle')), sax = Math.max(g('saxophone'), .7 * g('clarinet')), brass = Math.max(g('brass_instrument'), g('trumpet'));
  const jazz = sax >= .3 || g('double_bass') >= .18, dance = bpm >= 112 && bpm <= 152 && m.meter !== 3 && (synth >= .5 || synth >= .3 && m.floor >= .5), folk = east >= SURE + 4 * sweet && !dance;
  const quick = m.rush >= 4 || bpm >= 92 && m.rush >= 2.5;                                                      // 快不快。有人唱的时候，拍子常会数成一半，所以也看低处每秒有几下重的
  const listed = isBand(song.artist), rock = wire >= .3 && kit >= .2 && !jazz, hot = quick && m.rush >= 3.5 && kit >= .35 && m.full >= .68 && !jazz && brass < .35 && bows < .35;          // rock：电吉他加鼓；hot：快、鼓重、声音满
  const sad = blue || WEEP.test(name0) && !DRY.test(name0) && !quick && !hot;                                       // 单凭歌名认的，慢歌才算
  let name;
  if (folk) name = '古风';
  else if (dance) name = '电子舞曲';
  else if (voice < .2 && g('rapping') < .2) name = sax >= .4 ? '爵士' : bows >= .42 && bows > synth ? '管弦乐' : rock ? '摇滚' : synth >= .4 ? kit < .14 ? '氛围音乐' : '电子' : keys >= .45 && kit < .22 ? '钢琴曲' : wood >= .5 && kit < .25 ? '吉他曲' : '轻音乐';          // 没人唱
  else name = g('rapping') >= .3 && g('rapping') > .7 * voice ? '说唱' : rock && wire >= .42 && kit >= .35 ? '摇滚' : rock || listed && quick ? '流行摇滚' : wood >= .4 && kit < .3 && synth < .3 ? '民谣' : jazz && (sax >= .35 || keys >= .2) ? '爵士' : bpm && bpm < 92 ? '抒情流行' : '流行';
  return { name, style: dance ? 'dj' : folk ? 'robe' : sweet ? 'sweet' : sad ? 'sad' : quick && (listed || rock) || hot ? 'dj' : '', by: folk ? play(SURE) : '' };          // 一首歌占两样，就照这个先后
}

// 听着听着，有的数正好卡在边上，会一遍像、一遍不像：连着两遍都变了才换，免得墨镜戴上又摘下。听出民乐的不用等
function steady(was, now, n) {                    // was 和回来的都是 { k: 现在算哪一类, next: 想换成什么, n: 第几遍听出来的 }
  if (!now || !was?.k || now.style === was.k.style || now.style === 'robe') return { k: now };
  return was.next !== now.style ? { k: was.k, next: now.style, n } : n === was.n ? was : { k: now };
}

return {
  CARE, KINDS, kind, steady,
  hurt: lines => (lines || []).some(l => ago(l) < 120 && HURT.test(l.text)),
  guess(f) {
    const L = (f.words?.on && f.words.lines || []).filter(l => ago(l) < 60), text = L.map(l => l.text).join('\n'), quick = L.filter(l => ago(l) < 15).length, t = new Date(), h = t.getHours();
    const bpm = f.music?.bpm || 0, low = f.music?.minor === true, high = f.music?.minor === false, times = f.song?.times || 1, long = (Date.now() - f.began) / 60000, all = {};
    const add = (mood, n, why) => { const m = all[mood] ??= { n: 0, why: [] }; m.n += n; if (why) m.why.push([n, why]); }, hits = k => Math.min(3, (text.match(HINT[k]) || []).length);
    if (this.hurt(f.words?.on && f.words.lines)) return { mood: 'down', why: CARE };
    add('calm', 1.4, '没看出什么急事'); if (bpm && bpm < 96) add('calm', .7, '歌不快'); if (high && bpm < 110) add('calm', .3, '歌是大调');
    if (L.length >= 3) add('focus', 1.6, '一直在打字'); if (L.length && times >= 3) add('focus', .9, '同一首歌循环着'); if (L.length && h > 8 && h < 19 && t.getDay() % 6) add('focus', .4, '白天，在忙');
    if (hits('tense')) add('tense', 1.3 + .7 * hits('tense'), '话里有点急'); if (quick >= 7) add('tense', .9, '话打得很密'); if (bpm > 130 && low) add('tense', .5, '歌又快又紧');
    if (hits('tired')) add('tired', 2 + .5 * hits('tired'), '你说到累了'); if (h >= 23 || h < 5) add('tired', 1.7, '夜深了'); if (long > 150) add('tired', .6, '听了很久'); if (bpm && bpm < 76) add('tired', .3, '歌很慢');
    if (hits('happy')) add('happy', 1.5 + .5 * hits('happy'), '话里挺高兴'); if (high && bpm > 104) add('happy', 1.5, '歌轻快，是大调'); if (bpm > 118) add('happy', .5, '歌很快');
    if (hits('down')) add('down', 2.2 + .5 * hits('down'), '话里有点闷'); if (low && bpm && bpm < 90) add('down', 1.1, '歌慢，又是小调'); if (low && times >= 5) add('down', .5, '一首歌连着放');
    if (all[f.mood]) all[f.mood].n += .5;                                                  // 差不多的时候，不来回变
    const [mood, m] = Object.entries(all).sort((a, b) => b[1].n - a[1].n)[0], why = m.why.sort((a, b) => b[0] - a[0]).map(w => w[1]);
    return { mood, why: why.slice(0, 2).join('，').length <= 18 ? why.slice(0, 2).join('，') : why[0] || '' };
  },
};
})();
