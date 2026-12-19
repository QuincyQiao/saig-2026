"""DeepSeek decisions for the virtual campus. Only closed-set fields can leave this module."""
import json
import re
import unicodedata

HALLS = '北苑一食堂 东苑二食堂 南苑食堂 西苑食堂 一食堂 二食堂 三食堂 北苑食堂 东苑食堂 南苑一食堂'.split()
MEALS = '黑椒牛柳饭 黄焖鸡米饭 番茄炒蛋饭 番茄鸡蛋饭 红烧牛肉面 鸡腿饭 咖喱鸡饭 照烧鸡腿饭 番茄牛腩饭 鸡排饭 宫保鸡丁饭 麻辣香锅 牛肉面 热干面 牛肉饭 牛腩饭 炒饭 蛋炒饭 盖浇饭 叉烧饭 米饭 麻辣烫 饺子 沙拉 轻食套餐 套餐 午饭 晚饭 饭 三鲜豆皮 豆皮 小笼汤包 小笼包 汤包 过桥米线 米线 猪脚饭 煲仔饭 腊味煲仔饭 酸辣粉 轻食 轻食沙拉 鸭血粉丝汤 牛肉粉 炒粉 炒面 炒河粉 凉皮 肉夹馍 馄饨 抄手 煎饺 水饺 面窝 蛋酒 卤肉饭 烧鹅饭 烤肉饭 石锅拌饭 冒菜 麻辣拌 拉面 刀削面 包子 烧麦 皮蛋瘦肉粥 粥 豆浆 油条 手抓饼 鸡蛋灌饼 汉堡 早饭 早餐 午餐 晚餐 夜宵'.split()
NOTES = '少辣 微辣 不辣 不要辣 不加辣 不要葱 不要香菜 不加香菜 少油 多加米饭 多点饭 加蛋 带餐具 不用餐具 重物 大份 两份 三份 加辣 少盐 少饭 不要葱花 不要蒜 不要辣椒 汤分开装 多放醋'.split()
ALIASES = {'不要放辣椒':'不辣','不加辣椒':'不辣','不放辣椒':'不辣','不吃辣椒':'不辣','不需要餐具':'不用餐具','少点辣':'少辣','少点油':'少油','不要加葱':'不要葱','不要加香菜':'不要香菜','别放香菜':'不要香菜','不要放香菜':'不要香菜','不放香菜':'不要香菜','别加香菜':'不要香菜','不吃香菜':'不要香菜',
           '别放葱':'不要葱','不要放葱':'不要葱','不放葱':'不要葱','别加葱':'不要葱','不加葱':'不要葱','不吃葱':'不要葱',
           '别放辣椒':'不辣','不要辣椒':'不辣','别放辣':'不辣','不要放辣':'不辣','不放辣':'不辣','不吃辣':'不辣',
           '少放辣椒':'少辣','辣少点':'少辣','加个蛋':'加蛋','少放油':'少油','不用带餐具':'不用餐具','不要餐具':'不用餐具',
           '两碗':'两份','两盒':'两份','2份':'两份','二份':'两份','三碗':'三份','三盒':'三份','3份':'三份'}
PREFS = ('综合','尽快','顺路','信用','省积分')
LABELS = ('取餐点','餐食','楼栋','送达时间','虚拟积分','备注')
NUM = r'[零〇一二两三四五六七八九十0-9]{1,3}'
TIME = rf'(?:清早|早上|上午|中午|午后|下午|傍晚|晚上|今晚)?{NUM}(?::[0-9]{{2}}|[点时](?:钟|半|一刻|三刻|{NUM}分?)?)'
def choices(items):
    return '|'.join(sorted(items,key=len,reverse=True))
PART = re.compile(rf'(?P<hall>{choices(HALLS)})|(?P<building>[桂梅竹桃樱枫兰松]园{NUM}(?:[栋幢号]楼?|楼))|'
                  rf'(?P<time>{TIME})|(?P<budget>{NUM}个?(?:虚拟)?积分|积分(?:给|是|为)?{NUM}个?)|(?P<note>{choices([*ALIASES,*NOTES])})|(?P<meal>{choices(MEALS)})')
# Spoken context is retained for negation, corrections and intent. Unmatched personal details never reach the model.
SPEECH = re.compile(
    r'一笼|一屉|给你|拿来|高一点|最近的|中午吃|少花点|价格|少一点|掏|出个|能有|点之前|点前|好不好|小伙伴|劳驾|大家|一起|门口|好饿|饿了|过早|谁有空|外带|拿过来|过来|回来|同学们?|有没有|哪位|谁能|谁可以|顺路|顺手|顺便|方便|帮忙|帮个忙|帮我|捎上|捎一|路过|豚豚|麻烦|拜托|请问|可以|希望|最好|之前|以前|以后|最晚|最迟|准时|'
    r'中午|早上|下午|晚上|今天|现在|这会儿|下课|上课|午休|赶时间|来得及|打包|取餐|1份|1碗|1盒|送达|送到|送至|带到|带回|带上|一份|一个|一碗|一盒|一趟|一下|一点儿|'
    r'愿意|愿付|出价|奖励|预算|虚拟积分|积分|互助|激励|感谢|谢谢|辛苦费?|跑腿费?|不超过|不能超过|最多|以内|上限|封顶|截止|备注|楼下|左右|就好|就行|'
    r'去掉|不用了|只用|优先考虑|别超|不超|最晚别超过|不要超过|太晚|之前到|尽量早点|越近越好|比较|更好|省一点|尽量少|晚点|早点|加急|着急|低一点|减少|靠谱点|留点时间|找人|楼门口|整一份|食堂买|顺道|顺带|带一下|小哥|代取|最省|帮忙拿|外卖|打包好|午休前|麻烦啦|急求|加急|赶着|麻烦你|路上|食堂里|食堂的|帮带|晚餐|午餐|中饭|午膳|跑一趟|来得及|就在|谢啦|能否|一共|总共|可不可以|可否|帮个小忙|能给|给到|送来|点儿|能带|捎个|带个|拿个|好心|路上|麻烦了|多谢|多给|尽可能|按时|紧急|选个|推荐|更快|最后|定在|为准|就按|赶在|尽快|快点|越快越好|越早越好|尽量|优先|优选|距离|最近|最短|路近|近点|靠谱|信用|分高|高点|划算|节省|省点|便宜|少花|便宜点|经济|考虑|'
    r'改成|换成|改为|改到|算了|还是|其实|不要|别的|取消|打错了|说错了|刚才|原来|重新|改一下|或者|选一个|而是|不是|不对|只要|行不行|能不能|作为|'
    r'[谁急快慢早迟晚先请从去在带买份碗盒个回到至前后送付愿给出我想要能吗啦吧呀哦的有人你他吃捎拿来求帮忙下用当哈呗呢啊嘛了和再就点这帮找挑选最省高近少多些一点行好吗得只也还别不没改换是才按可都让想把以做算为,。.!?、:~;“”‘’]+?')

def number(s):
    s = s.translate(str.maketrans('零〇一二两三四五六七八九','001223456789'))
    if '十' not in s:
        return int(s)
    a,b = s.split('十')
    if len(a)>1 or len(b)>1: raise ValueError()
    return int(a or 1)*10 + int(b or 0)

def normal(kind, raw):
    if kind == 'building':
        n = number(re.search(NUM,raw)[0])
        if not 1<=n<=12: raise ValueError()
        return raw[:2]+str(n)+'栋'
    if kind == 'budget':
        n = number(re.search(NUM,raw)[0])
        if not 1<=n<=50: raise ValueError()
        return n
    if kind == 'time':
        h, m = re.split('[点时:]',raw)
        hour = number(re.search(NUM,h)[0])
        if h.startswith(('午后','下午','傍晚','晚上','今晚')) and hour<=12: hour+=12
        if h.startswith('中午') and 1<=hour<=3: hour+=12
        if re.fullmatch(NUM,h) and 1<=hour<=6 and not h.startswith('0'): hour+=12
        mm = {'半':30,'一刻':15,'三刻':45,'':0,'钟':0}
        minute = mm[m] if m in mm else number(m.rstrip('分'))
        if hour>23 or minute>59: raise ValueError()
        return f'{hour:02}:{minute:02}'
    return ALIASES.get(raw,raw)

def need(labels):
    return {'needs':list(dict.fromkeys(labels))}

def understand(text,chat):
    text = re.sub(r'[\s\u200b-\u200f\ufeff]','',unicodedata.normalize('NFKC',text))
    if not 1<=len(text)<=140 or re.search(r'[0-9零〇一二两三四五六七八九幺]{4}|[¥￥元块$@]|支付|现金|转账|微信|学号|姓名|电话|联系|手机|房间|寝室|室|我叫|我是',text):
        raise ValueError()
    options = {k:[] for k in LABELS}
    names = dict(zip(('hall','meal','building','time','budget','note'),LABELS))
    pieces, last = [], 0
    for hit in PART.finditer(text):
        rest = text[last:hit.start()]
        if SPEECH.sub('',rest): raise ValueError()
        label = names[hit.lastgroup]
        try: v = normal(hit.lastgroup,hit[0])
        except ValueError: return need([label])
        if v not in options[label]: options[label].append(v)
        pieces.extend([rest, '【'+label+'='+str(v)+'】'])
        last = hit.end()
    if SPEECH.sub('',text[last:]): raise ValueError()
    pieces.append(text[last:])
    if not options['餐食'] and not options['取餐点'] and not options['楼栋']:
        return need(LABELS[:-1])
    generic = ('饭','午饭','晚饭','早饭','早餐','午餐','晚餐','夜宵')
    specific = [v for v in options['餐食'] if v not in generic]
    if specific: options['餐食'] = specific
    prompt = """你是虚拟校园的带饭调度员。理解口语中的最终请求，标注是原话中可以采用的事实。只返回 JSON 对象，格式
{"取餐点":"","餐食":"","楼栋":"","送达时间":"HH:MM","虚拟积分":0,"备注":[],"需补充":[],"偏好":"综合","预算上限":false}。
每一项只选该项标注中的原值（备注如不要葱表示保留备注，不是取消），积分是整数。理解否定、语序和改口，明确改口以后者为准，保留所有未取消备注。缺项、歧义、无法确定的二选一或冲突放入需补充，值只能是取餐点、餐食、楼栋、送达时间、虚拟积分、备注。缺备注不追问。普通顺路寒暄算综合，明确说越快越好、优先信用等才改变偏好。不编造，不替人授权。泛称饭、午饭、晚饭而无具体菜时追问餐食。明确放弃或不是带饭需求时返回 {"取消":true}。偏好只选综合、尽快、顺路、信用、省积分之一。明确给出的感谢积分按约定原值，只有预算、封顶、最多、想节省等才将预算上限设为true。
原话：""" + ''.join(pieces)
    out = chat(prompt)
    if not isinstance(out,dict): raise RuntimeError()
    if out.get('取消') is True: return {'cancelled':True}
    missing = [k for k in LABELS[:-1] if not options[k] or k in out.get('需补充',[])]
    if not specific and '餐食' not in missing: missing.append('餐食')
    if '备注' in out.get('需补充',[]): missing.append('备注')
    if missing: return need(missing)
    for k in LABELS[:-1]:
        if out.get(k) not in options[k]: raise RuntimeError()
    notes = out.get('备注')
    if not isinstance(notes,list) or any(n not in options['备注'] for n in notes): raise RuntimeError()
    if len(set(options['备注']))==1 and not notes and not re.search('取消|不用了|算了|不要了|去掉',text):
        notes = options['备注']
    if not re.search('改|换|不要了|算了|取消|去掉|不用了|不对|说错|打错|而是|还是|别带|不要.{1,8}要',text):
        conflicts = [k for k in LABELS[:-1] if len(options[k])>1]
        if conflicts: return need(conflicts)
        notes = options['备注']
    notes = list(dict.fromkeys(notes))
    if len(notes)>3 or any(len(set(notes).intersection(group))>1 for group in
            [('两份','三份'),('带餐具','不用餐具'),('少辣','微辣','不辣','不要辣','不加辣','加辣','不要辣椒')]):
        return need(['备注'])
    if type(out['虚拟积分']) is not int: raise RuntimeError()
    hall,food,dest,time,budget = (out[k] for k in LABELS[:-1])
    stamp = '早上'+time if '01:00'<=time<'07:00' else time
    sentence = f'从{hall}带份{food}到{dest}，{stamp}前，{budget}积分' + ''.join('，'+n for n in notes)
    return {'result':sentence,'priority':out['偏好'] if out.get('偏好') in PREFS else '综合',
            'ceiling':out.get('预算上限') is True and bool(re.search('预算|最多|以内|封顶|不超过|上限|省|便宜|少花',text))}

def valid_time(t):
    return isinstance(t,str) and re.fullmatch(r'(?:[01]\d|2[0-3]):[0-5]\d',t)

def recommend(raw,chat):
    pref, ceiling, budget, deadline, rows = json.loads(raw)
    if not (pref in PREFS and type(ceiling) is bool and type(budget) is int and 1<=budget<=50 and valid_time(deadline)
            and isinstance(rows,list) and 1<=len(rows)<=24): raise ValueError()
    # Build feasible offers first. DeepSeek ranks offers, never invents an amount or a time.
    offers, choices = {}, []
    def minutes(t): return int(t[:2])*60 + int(t[3:])
    target = minutes(deadline) - (15 if pref=='尽快' else 5)
    for row in rows:
        ident,meters,earliest,credit,minimum,will = row
        if not (all(type(n) is int for n in (ident,meters,credit,minimum,will)) and 1<=ident<=24 and 100<=meters<=1200
                and valid_time(earliest) and earliest<=deadline and 0<=credit<=100 and 1<=minimum<=budget and 0<=will<=2):
            raise ValueError()
        if ident in offers: raise ValueError()
        arrival = max(target,minutes(earliest))
        stamp = f'{arrival//60:02}:{arrival%60:02}'
        units = minimum if ceiling else budget
        offers[ident] = {'id':f'p{ident:02}','units':units,'arrival':stamp}
        choices.append({'id':ident,'米':meters,'送达':stamp,'信用':credit,'积分':units,
                        '意愿':['顺路就好','看行程','很乐意'][will]})
    prompt = """为虚拟校园带饭互助挑选最适合的方案。每项都已通过硬规则。优先满足偏好：省积分选积分低的，尽快选能更早送达且路短的，顺路选路短的，信用选履约信用高的。综合及同分时优先短距离、高信用、高意愿。
只返回 JSON 对象，唯一字段 ids 为按推荐顺序排列的整数 id 数组，最多三个，首位最佳。只能选列表中存在的 id，不得重复，不输出方案内容或解释。
""" + json.dumps({'偏好':pref,'方案':choices},ensure_ascii=False,separators=(',',':'))
    ranked = chat(prompt).get('ids')
    if not isinstance(ranked,list): raise RuntimeError('invalid choice format')
    plans = []
    for ident in ranked:
        if isinstance(ident,str) and re.fullmatch(r'[0-9]{1,2}',ident): ident=int(ident)
        if type(ident) is int and ident in offers:
            plans.append(offers.pop(ident))
            if len(plans)==3: break
    if not plans: raise RuntimeError('no eligible selection')
    return {'plans':plans}
