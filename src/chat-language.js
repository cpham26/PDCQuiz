// Fast path for commands typed by the user. Names and draft values stay on
// the device. Unrecognized text only goes to the planner in action mode.
const QuizLanguage = (() => {
  const {fold,aliases,validate}=QuizIntent;
  const colors={"xanh la":"#10865c","xanh la cay":"#10865c","xanh duong":"#405df5","xanh lam":"#405df5",
    xanh:"#405df5","xanh ngoc":"#069fae",tim:"#8754ed",hong:"#ea4b9b",do:"#e23b4e",cam:"#f58025",
    vang:"#e9af19","nau dong":"#a66236",nau:"#a66236"};
  const modes={"on tap":"PRACTICE",on:"PRACTICE","thi thu":"EXAM",thi:"EXAM",
    flashcard:"FLASHCARD","sinh ton":"SURVIVAL"};
  function clean(text) {
    return text.normalize("NFC").trim().replace(/^\/\s*/,"").replace(/\s+/g," ")
      .replace(/^(?:bạn ơi[ ,]+)?(?:(?:bạn|hãy|vui lòng|giúp|cho|tôi muốn|mình muốn|giúp mình|giúp tôi|làm ơn)\s+)*(?:(?:tôi|mình|em)\s+)?/iu,"")
      .replace(/[.!]+$/,"").replace(/(?: (?:giúp (?:mình|tôi|tớ|em)|cho (?:tôi|mình)|nhé|nha|đi|với|được không))+[?]?$/iu,"")
      .replace(/^(\S+) (?:giúp|cho|hộ) (?:mình|tôi|em|tớ) /iu,"$1 ").trim();
  }
  const unquote=s=>s.trim().replace(/^["“](.*)["”]$/u,"$1");
  function style(key) {
    const s=key.replace(/^(?:doi|chinh|dat|chuyen|bat) (?:giao dien |che do |mau chu dao |mau nen |mau |theme )?(?:cua web |trang web )?(?:sang |thanh |ve )?(?:che do |mau )?(?=.)/,"")
      .replace(/^giao dien |^mau /,"");
    const theme={sang:"light",toi:"dark",dark:"dark",light:"light","he thong":"system","theo he thong":"system"}[s];
    if(typeof theme==="string") return {theme};
    if(s==="den trang" || s==="don sac") return {palette:"mono"};
    if(s==="co mau") return {palette:"color"};
    const color=Object.hasOwn(colors,s)?colors[s]:/^#[0-9a-f]{6}$/.test(s)?s:null;
    if(color) return {color};
    const level=key.match(/^(?:(?:chinh|dat|doi|giam|tang) )?(do trong suot|do trong|do dam|do dam mau)(?: cua)?(?: kinh)? (?:len |xuong |thanh |ve )?(\d{1,3})\s*%?$/);
    if(level) return {[level[1].includes("trong")?"transparency":"intensity"]:+level[2]};
    if(/^(bat |tat )?giam chuyen dong$/.test(key)) return {motion:key.startsWith("tat ")};
    if(/^(bat|tat) (hieu ung )?kinh$/.test(key)) return {solid:key.startsWith("tat ")};
  }

  // Keep cancellations local even if a planner would guess a positive action.
  // Check before removing accents: “đúng” and “đừng” fold to the same word.
  function blocked(text) {
    const phrase=text.normalize("NFC").replace(/^\s*\/\s*/,"").trim();
    if(/(?:^|[\s,;.!])(?:đừng|chớ|dừng|khỏi)(?=\s|[,;.!?]|$)/iu.test(phrase)) return true;
    const key=fold(phrase);
    return /^(?:khong|thoi|huy|bo qua|dung lai|khong can|khong dong y|huy lenh|huy thao tac)[.!]?$/u.test(key) ||
      /(?:^|[\s,;])(?:khong|ko|chua|chang|dung|khoan|khoi|cam|huy)(?: (?:muon|can|duoc|nen|hay|the|tu|tu y|tu dong|cho|phep|phai|bao gio|ban|tiep tuc))* (?:xoa|go|cong khai|dang|chia se|luu|ghi de|nop|ket thuc|gui|sua|doi|mo|thoat|chon|bat|tat|danh dau|lam bai|den cau|chuyen|xuat|in de|phai)(?:\b|$)/.test(key);
  }

  // A question number is not a quiz title. Require the question editor
  // before offering edits, especially when the library contains "Câu 2".
  function needsEditor(text,screen) {
    return !["creator","edit-quiz"].includes(screen) &&
      /^(?:sua|chinh sua|xoa|nhan doi|sao chep|bo) (?:cau|cau hoi) (?:so )?(?:\d+|nay)\b/.test(fold(clean(text)));
  }

  // The planner must not substitute a different question for an explicit number.
  function agrees(text,action) {
    if(!action || blocked(text)) return false;
    const numbers=Array.from(fold(text).matchAll(/\bcau (?:hoi )?(?:so )?(\d+)\b/g));
    if(action.index===undefined) return !numbers.length || !["remove","deleteAll","access","share","finish","save","saveStart"].includes(action.name);
    return numbers.every(m=>Number(m[1])===action.index);
  }

  function study(text,key,screen) {
    if(!/^(?:mo |vao |bat dau |lam |on |thi |(?:khong |tat |bat )?(?:dao|tron|xao tron) |flashcard|sinh ton|luyen |cai dat |thiet lap |tao de thi |chuyen |chinh |dat |doi )/.test(key)) return;
    const tokens={},cut=[];
    function extract(re,fn) {
      const match=key.match(re);
      if(match) {fn(match);cut.push([match.index,match.index+match[0].length]);}
    }
    extract(/\b(\d{1,3}) (?:phut|ph)\b/,m=>tokens.minutes=+m[1]);
    extract(/\b(\d+) cau(?: hoi)?\b/,m=>tokens.limit=+m[1]);
    extract(/\b(thi thu|on tap|flashcards?|sinh ton|thi|on)\b/,m=>tokens.mode=modes[m[1].replace(/s$/,"")]);
    extract(/\b(gan nhat|moi nhat|vua tao)\b/,()=>tokens.latest=true);
    const shuffle=/\b(khong |tat |bat )?(?:dao|tron|xao tron)(?: thu tu)? (cau(?: hoi)?|dap an|phuong an)(?:(?: va |, | )(dap an|phuong an))?\b/g;
    for(const m of key.matchAll(shuffle)) {
      const on=!m[1] || m[1]==="bat ";
      if(m[2].startsWith("cau")) tokens.shuffleQ=on;
      if(m[3] || !m[2].startsWith("cau")) tokens.shuffleA=on;
      const join=key.slice(0,m.index).match(/(?:[,\s]+(?:nhung|va|con)\s+|,\s*)$/);
      cut.push([m.index-(join?.[0].length||0),m.index+m[0].length]);
    }
    if(tokens.minutes && !tokens.mode) tokens.mode="EXAM";
    if(!cut.length && !/^(mo (?:bo )?de |lam bai|luyen de|thiet lap)/.test(key)) return;
    const parts=text.split("");
    for(const [a,b] of cut) parts.fill(" ",a,b);
    let name=parts.join("").replace(/\s+/g," ").trim().replace(/[, ]+$/,"").trim();
    name=name.replace(/^(?:(?:mở|vào|làm|bài|luyện|thi|thiết lập|tạo|cài đặt|bắt đầu|chế độ|chuyển|đề|bộ đề|môn|chỉnh|đặt|đổi|thời gian|sang|cho|trong)(?: |$))+/iu,"")
      .replace(/(?:^|[ ,])(?:trong|với|vòng|thời gian|và|trong vòng|lúc|cho|gồm|có|thời lượng|chế độ|,)(?:[ ,]*)$/iu,"").trim().replace(/[, ]+$/,"");
    if(screen==="setup" && /^(?:nay|hien tai|nay sang|nay thanh|thanh|len|thoi gian thanh)$/.test(fold(name))) name="";
    if(name) tokens.target=unquote(name);
    if(tokens.latest && !name) tokens.target="*";
    return {name:"study",...tokens};
  }

  function local(text,screen) {
    if(!text || text.length>1200 || /[\r\n]/.test(text)) return null;
    const phrase=clean(text),key=fold(phrase);
    if(!key || blocked(text) || needsEditor(text,screen) || /(?:^| )(?:cho phep|khong duoc|lam sao|cach nao|huong dan toi|roi|sau do|tiep do) /.test(key)) return null;
    const cmd=(name,fields)=>validate({name,...fields},screen);
    const cut=s=>unquote(phrase.slice(s.length));
    const field=key.match(/^(?:doi |dat |sua |chon )?(dap an|loi giai|giai thich|noi dung) (?:dung )?(?:cua )?cau (\d+)(?: (?:thanh|la|sang))? /);
    if(field) return cmd({"dap an":"correct","noi dung":"revise","loi giai":"solution","giai thich":"solution"}[field[1]],
      {index:+field[2],value:cut(field[0])});
    if(key.includes("?")) return null;
    const verb=key.replace(/^(?:mo |vao |xem |hien thi |chuyen sang )/,"");
    const direct=aliases.get(screen+":"+key)||aliases.get(screen+":"+verb);
    if(direct==="review") return cmd(direct,{filter:key.endsWith("sai")?"WRONG":key.endsWith("dung")?"CORRECT":"ALL"});
    if(direct==="focus" || direct==="flag") return cmd(direct,{enabled:!/^tat |^bo /.test(key)});
    if(direct && direct!=="study") return cmd(direct);
    if(/^(?:bat|tat) (?:phim tat|ban phim pro)$/.test(key)) return cmd("shortcuts",{enabled:key.startsWith("bat")});
    if(/^phan tich (?:ket qua|tinh hinh|lich su|diem).*/.test(key)) return cmd("analysis");
    if(/^(?:bat|tat) (?:am thanh|tieng)$/.test(key)) return cmd("sound",{enabled:key.startsWith("bat")});
    if(/^(?:bat|tat) (?:che do )?tap trung$/.test(key)) return cmd("focus",{enabled:key.startsWith("bat")});
    if(/^(?:doi|chuyen|hien thi) (?:sang |thanh )?(?:dang |che do )?(luoi|danh sach)$/.test(key)) return cmd(key.endsWith("luoi")?"grid":"list");
    const look=style(key);
    if(look) return cmd("style",look);
    let m=key.match(/^(?:tim kiem|tim|tra cuu) (?:(?:bo )?de (?:thi (?!thu\b))?)?/);
    if(m) return cmd("search",{target:cut(m[0])});
    m=key.match(/^(?:loc (?:theo )?(?:mon )?|chi hien mon )/);
    if(m) return cmd("filter",{target:cut(m[0])});
    m=key.match(/^(?:doi ten|dat ten)(?: (?:bo )?de)?(?: (.*?))? (?:thanh|la|sang) /);
    if(m) {
      const target=m[1] && !/^(?:nay|hien tai)$/.test(m[1]) ? unquote(phrase.slice(m[0].indexOf(m[1],7),m[0].lastIndexOf(" ",m[0].length-2))) : "";
      return cmd("rename",{...(target?{target}:{}),value:cut(m[0])});
    }
    m=key.match(/^(?:doi|sua|dat|chinh) (mon hoc|mon|mo ta|thoi gian|thoi luong)(?: (?:thanh|la|sang))? /);
    if(m && ["creator","edit-quiz"].includes(screen)) {
      const value=cut(m[0]);
      if(m[1].startsWith("thoi")) return cmd("duration",{minutes:Number(value.replace(/\s*phút$/iu,""))});
      return cmd(m[1]==="mo ta"?"description":"subject",{value});
    }
    m=key.match(/^(?:tao|soan) (?:bo )?de (?:moi )?(?:ten la |ten |co ten |co ten la )/);
    if(m) return cmd("newQuiz",{value:cut(m[0])});
    m=key.match(/^(?:(?:den|toi|chuyen den|mo|nhay den|sang|xem|chuyen toi) )?cau(?: hoi)? (?:so )?(\d+)$/);
    if(m) return cmd("question",{index:+m[1]});
    m=key.match(/^(?:doi|sua|dat) (?:phuong an|lua chon) ([a-h]) (?:cua )?cau (\d+) (?:thanh|la|sang) /);
    if(m) return cmd("option",{letter:m[1].toUpperCase(),index:+m[2],value:cut(m[0])});
    m=key.match(/^(xoa|nhan doi|sao chep) cau(?: hoi)? (\d+)$/);
    if(m) return cmd(m[1]==="xoa"?"removeQuestion":"duplicate",{index:+m[2]});
    m=key.match(/^(?:bat |dat |chinh )?tu chuyen cau (?:sau )?(\d+(?:[.,]\d)?) (?:giay|s)$/);
    if(m || key==="tat tu chuyen cau") return cmd("auto",{value:m?m[1].replace(",","."):"off"});
    if(screen==="dashboard") {
      for(const [prefix,name] of [
        ["chinh sua","edit"],["sua","edit"],["xoa","remove"],["chia se","share"],["in","print"],
        ["tron ma","codes"],["tao ma","codes"],["xuat word","word"],["tai json","json"],["sao luu","json"],
        ["cong khai","access"],["dang cong khai","access"],["dat rieng tu","access"],["go cong khai","access"],["doi quyen","access"]
      ]) {
        if(!key.startsWith(prefix+" ")) continue;
        const part=key.slice(prefix.length+1).match(/^(?:bo )?de(?: thi(?! thu\b))? /);
        const target=cut(prefix+" "+(part?.[0]||""));
        if(name==="access") {
          const visibility=prefix==="doi quyen"?null:/rieng tu|go cong/.test(prefix)?"private":"public";
          return cmd(name,{target,...(visibility?{visibility}:{})});
        }
        return cmd(name,{target});
      }
    }
    // Do not parse a quiz title such as “Ôn tập” as a mode switch.
    const recent=key.match(/^(mo (?:bo )?de )(.+) (?:gan nhat|moi nhat|vua tao)$/);
    if(screen==="dashboard" && recent) return cmd("study",{
      target:unquote(phrase.slice(recent[1].length,recent[1].length+recent[2].length)),latest:true
    });
    if(screen==="dashboard" && /^mo (bo )?de (?!.*(?:gan nhat|moi nhat|phut|dao cau))/.test(key))
      return cmd("study",{target:cut(key.match(/^mo (?:bo )?de /)[0])});
    if(screen==="dashboard" && /^(?:tao|soan) de thi \d+ cau/.test(key) && !key.includes("phut")) return null;
    const request=study(phrase,key,screen);
    return request?validate(request,screen):null;
  }
  function draft(text) {
    const key=fold(clean(text));
    return /^(?:tao|soan|viet|sinh|lap|ra|lam) (?:mot |moi |bo )?(?:de (?:thi )?(?:trac nghiem )?|[0-9]+ cau|cau hoi|trac nghiem)/.test(key) &&
      !/ (?:phut|dao cau|tron cau)\b/.test(key);
  }
  return {local,draft,blocked,agrees,needsEditor};
})();
