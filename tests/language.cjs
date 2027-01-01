"use strict";
const assert=require("node:assert/strict");
const {chromium}=require("playwright-core");
const {site}=require("../tools/site.cjs");
const {serve}=require("../tools/serve.cjs");

(async()=>{
  const host=await serve(site(true));
  let browser;
  try {
    browser=await chromium.launch({channel:process.env.PDC_BROWSER||"chrome",headless:true,
      args:["--disable-background-networking","--host-resolver-rules=MAP * ~NOTFOUND, EXCLUDE 127.0.0.1"]});
    const page=await browser.newPage({reducedMotion:"reduce"});
    const errors=[];
    page.on("pageerror",e=>errors.push(e.message));
    page.setDefaultTimeout(5000);
    await page.route("**/*",route=>route.request().url().startsWith(host.url)?route.continue():route.abort());
    await page.goto(host.url);
    await page.evaluate(async()=>{await libraryReady;await navigator.serviceWorker.ready;});
    await page.waitForFunction(()=>!!navigator.serviceWorker.controller);
    await page.context().setOffline(true);
    const lang=()=>page.getAttribute("html","lang");
    const toggle=async()=>{
      const english=await lang()==="en";
      const panel=page.locator("#appearance-panel");
      const button=panel.locator("#language-switch");
      assert.equal(await page.locator("#language-switch").count(),1);
      assert.equal(await button.isVisible(),false);
      await page.getByRole("button",{name:english?"Settings":"Cài đặt",exact:true}).click();
      assert.equal(await panel.locator("h2").innerText(),english?"Settings":"Cài đặt");
      assert.equal(await panel.locator("#language-label").innerText(),english?"Language":"Ngôn ngữ");
      assert.equal(await button.innerText(),english?"Tiếng Việt":"English");
      assert(await panel.evaluate(el=>el.scrollWidth<=el.clientWidth+1));
      await button.click();
      assert.equal(await button.innerText(),english?"English":"Tiếng Việt");
      await page.keyboard.press("Escape");
      await panel.waitFor({state:"hidden"});
      assert.equal(await page.evaluate(()=>document.activeElement.id),"btn-palette-toggle");
    };
    assert.equal(await lang(),"vi");
    await toggle();
    assert.equal(await lang(),"en");
    await page.reload();
    await page.evaluate(()=>libraryReady);
    assert.equal(await lang(),"en");
    assert.equal(await page.textContent("#btn-nav-library"),"Library");

    const click=selector=>page.click(selector);
    const fit=async label=>{
      const width=await page.evaluate(()=>document.documentElement.scrollWidth-innerWidth);
      assert(width<=1,label+" overflow "+width);
    };
    // Exercise authoring in each language. These user strings intentionally
    // match UI labels or contain syntax that must not become HTML/format tokens.
    for(const code of ["en","vi"]) {
      const en=code==="en";
      const title=(en?"Câu sai":"Library")+" <b>{0}</b> $&";
      await page.setViewportSize({width:en?320:390,height:844});
      await click("#btn-palette-toggle");
      await click("#sync-avatar");
      assert.match(await page.innerText("#sync-panel"),en?/Offline|offline/:/ngoại tuyến/);
      await click("#sync-close");
      await click("#btn-palette-toggle");
      await click("#guide-open");
      assert.equal(await page.locator("#guide-topics details").count(),18);
      assert.match(await page.locator("#guide-topics summary").first().textContent(),en?/Import quiz/:/Tải đề lên/);
      await click("#guide-close");
      await click("#btn-open-create");
      assert.equal((await page.textContent("#btn-save-quiz-text")).trim(),en?"Save quiz":"Lưu đề");
      const sample=await page.evaluate(()=>{
        const text=document.querySelector(".format-code-preview").textContent;
        const parsed=parseRawQuestions(text,false);
        return [text.split("\n").length,parsed.validCount,...parsed.questions.map(q=>q.correctIndex)];
      });
      assert.deepEqual(sample,[9,2,0,1]);
      await click('[data-tab="tab-manual-builder"]');
      await fit("manual "+code);
      await click('[data-tab="tab-smart-paste"]');
      await page.fill("#input-quiz-title",title);
      await page.fill("#input-quiz-category","Tối");
      await page.fill("#input-quiz-desc","Tạo đề");
      const stem=(en?"Question":"Câu")+" 1: Thi thử\n";
      await page.fill("#smart-text-input",stem+"A. Tạo đề\nB. Đăng nhập");
      await page.evaluate(()=>updateSmartParsePreview());
      await page.waitForSelector(".issue-detail");
      assert.match(await page.textContent(".issue-detail"),en?/No answer|Missing answer/i:/Chưa có đáp án/);
      await page.fill("#smart-text-input",stem+"*A. Tạo đề\nB. Đăng nhập");
      await click("#btn-save-quiz");
      await page.waitForSelector("#view-dashboard.active .quiz-card");
      await fit("library "+code);
      await toggle();
      const stored=await page.evaluate(title=>{
        const q=AppState.quizzes.find(item=>item.title===title);
        return [q.category,q.description,q.questions[0].text,q.questions[0].options,q.questions[0].correctIndex];
      },title);
      assert.deepEqual(stored,["Tối","Tạo đề","Thi thử",["Tạo đề","Đăng nhập"],0]);
      assert.equal(await page.locator(".quiz-card-title b").count(),0);
    }
    await page.reload();
    await page.evaluate(()=>libraryReady);
    assert.equal(await page.locator(".quiz-card").count(),2);
    assert.equal(await page.evaluate(()=>QuizCloud.explain({status:401})),"Session expired. Sign in again.");
    // A subject with no name uses the same key in both locales, even when
    // someone explicitly chose the translated label for another subject.
    await page.evaluate(()=>{
      const rows=[{key:"A".repeat(22),category:"",title:"Tối",count:1},
        {key:"B".repeat(22),category:"No subject",title:"Câu sai",count:2}];
      Object.defineProperty(QuizCloud.catalog,"entries",{configurable:true,get:()=>rows.values()});
      renderDashboard();
    });
    await page.selectOption("#category-filters","subject:");
    await toggle();
    assert.equal(await page.inputValue("#category-filters"),"subject:");
    assert.equal(await page.locator(".quiz-card-title").allTextContents().then(a=>a.join("")),"Tối");
    assert.match(await page.innerText(".quiz-card"),/Chưa phân môn/);
    assert.match(await page.evaluate(()=>QuizCloud.explain({status:401})),/Phiên đã kết thúc/);
    await toggle();
    assert.match(await page.innerText(".quiz-card"),/No subject/);
    await page.reload();
    await page.evaluate(()=>libraryReady);
    const example={title:"Câu sai",category:"Tối",description:"Tạo đề",id:"example",timeLimit:15,
      questions:[{id:"q1",text:"Thi thử",options:["Câu trước","Ghi chú"],correctIndex:0,hasValidAnswer:true}]};
    await page.evaluate(q=>{AppState.quizzes=[q];renderDashboard();},example);
    for(const width of [320,390,1280]) {
      await page.setViewportSize({width,height:844});
      for(const code of ["en","vi"]) {
        assert.equal(await lang(),code);
        assert.equal(await page.textContent(".quiz-card-title"),example.title);
        assert.equal(await page.textContent(".quiz-card-desc"),example.description);
        assert.equal((await page.textContent(".quiz-card [data-mode=EXAM]")).trim(),code==="en"?"Timed test":"Thi thử");
        assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),"overflow "+width+" "+code);
        await toggle();
      }
    }
    await page.click(".quiz-card [data-mode=EXAM]");
    await page.click("#btn-start-quiz-now");
    await page.waitForSelector("#view-runner.active");
    const text=await page.innerText("#view-runner");
    for(const s of ["Thi thử","Câu trước","Ghi chú","Submit"]) assert(text.includes(s),s);

    await click(".option-btn:has-text('Câu trước')");
    await click("#btn-finish-quiz");
    await click("#btn-confirm-submit");
    await page.waitForSelector("#view-result.active");
    assert.equal(await page.textContent("#result-stat-correct"),"1");
    assert.match(await page.innerText("#view-result"),/Correct answer/);
    await click("#btn-result-to-home");
    await toggle();
    assert.deepEqual(await page.evaluate(()=>{
      const h=getQuizHistory()[0];return [h.quizTitle,h.category,h.percent];
    }),["Câu sai","Tối",100]);
    await toggle();
    // Fake account only. The browser context remains offline and all provider
    // methods are replaced. Simulate connectivity to exercise local commands.
    await page.evaluate(()=>{
      const shared={label:"Demo",revision:"mock",perUser:5,vision:true,model:"demo-1"};
      Object.defineProperties(QuizCloud,{shared:{value:shared},admin:{value:true},signedIn:{value:true}});
      window.fakeActions=[];QuizCloud.ask=async()=>{window.fakeActions.push("unexpected");throw Error("unexpected")};
      QuizCloud.adminAction=async action=>{window.fakeActions.push(action);
       return {enabled:true,active:"demo",providers:[{...shared,id:"demo",base:"example.invalid",protocol:"test",saved:false,models:["demo-1"]}],stats:{used:3,users:1,kinds:{}},total:20,maxTokens:1024,notice:"Câu sai",perUser:5,chat:true};};
      QuizOffice.account({chat:true,admin:true,binding:"fake-account",shared,notice:"Câu sai"});
    });
    await page.evaluate(()=>Object.defineProperty(navigator,"onLine",{value:true,configurable:true}));
    await page.setViewportSize({width:320,height:740});
    await click("#office-open");
    await page.waitForSelector("#office-content");
    assert.match(await page.innerText("#office"),/Remaining requests/);
    await click("[data-office=settings]");
    assert.equal(await page.inputValue("#office-announcement"),"Câu sai");
    await fit("admin");
    await click("#office-close");
    await click("#btn-palette-toggle");
    await click("#help-open");
    await click("#help-actions");
    await click("#help-examples [data-task]:has-text('Analyze results')");
    await page.press("#help-question","Enter");
    await page.waitForFunction(()=>document.querySelector("#help-messages").innerText.includes("100%"));
    await page.fill("#help-question","Câu sai");
    await click("#help-minimize");
    await toggle();
    await click("#help-resume");
    assert.equal(await page.inputValue("#help-question"),"Câu sai");
    assert.match(await page.innerText("#help-history"),/Lịch sử/);
    assert.match(await page.innerText("#help-label"),/lượt/);
    assert.match(await page.innerText("#help-messages"),/Analyze results/);
    await fit("chat");
    assert.deepEqual(await page.evaluate(()=>window.fakeActions),["adminRead"]);
    await click("#help-close");
    await page.evaluate(()=>{
      const save=Storage.prototype.setItem;
      Storage.prototype.setItem=function(key,value) {
        if(key==="pdcquiz_language") throw new DOMException("blocked","SecurityError");
        return save.call(this,key,value);
      };
    });
    await page.press("#btn-palette-toggle","Enter");
    await page.focus("#language-switch");
    await page.press("#language-switch","Enter");
    assert.equal(await lang(),"en");
    assert(await page.isVisible("#language-warning"));
    assert.match(await page.innerText("#language-warning"),/Could not save your language/);
    assert.equal(await page.evaluate(()=>localStorage.getItem("pdcquiz_language")),"vi");
    assert.deepEqual(errors,[]);
    console.log("Language OK · VI/EN, offline reload, library, 320/390/1280, authoring, data, results, admin, local chat");
  } finally {await browser?.close();await host.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
