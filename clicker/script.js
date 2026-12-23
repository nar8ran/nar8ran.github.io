/* =================================================================
 *  カチカチクリッカーメーカー
 *  ・画像はブラウザの中だけで処理します（どこにも送信しません）
 *  ・プレビューの中身は 480×480 の固定座標で組んであるので、
 *    書き出した HTML とプレビューの見た目が一致します
 * ================================================================= */

(function () {
  "use strict";

  var SCENE = 480; // シーンの基準サイズ（px）
  var STORE_KEY = "kachikachi-clicker-v1";

  // ---------- 要素 ----------
  var stage = document.getElementById("stage");
  var scene = document.getElementById("scene");
  var imgHead = document.getElementById("img-head");
  var imgBody = document.getElementById("img-body");
  var countEl = document.getElementById("count");
  var counterEl = document.getElementById("counter");
  var statusEl = document.getElementById("status");

  var sliders = {
    "head-x": { css: "--hx", unit: "px" },
    "head-y": { css: "--hy", unit: "px" },
    "head-s": { css: "--hs", unit: "%" },
    "body-x": { css: "--bx", unit: "px" },
    "body-y": { css: "--by", unit: "px" },
    "body-s": { css: "--bs", unit: "%" },
    bob: { css: null, unit: "px" },
    speed: { css: null, unit: "ms" },
    tilt: { css: null, unit: "°" },
  };

  // ---------- 状態 ----------
  var state = {
    head: "", // data URL
    body: "",
    values: {},
    sound: false,
    showCount: true,
    count: 0,
  };

  // ---------- プレビューの拡大率 ----------
  function fit() {
    var w = stage.clientWidth || SCENE;
    scene.style.setProperty("--fit", w / SCENE);
  }
  window.addEventListener("resize", fit);

  // ---------- 画像の読み込み ----------
  function readFile(file, part) {
    if (!file || !/^image\//.test(file.type)) {
      say("画像ファイルを選んでください");
      return;
    }
    var reader = new FileReader();
    reader.onload = function (e) {
      state[part] = String(e.target.result);
      applyImages();
      save();
      say(part === "head" ? "頭の画像を登録しました" : "体の画像を登録しました");
    };
    reader.onerror = function () {
      say("画像を読み込めませんでした");
    };
    reader.readAsDataURL(file);
  }

  function applyImages() {
    if (state.head) {
      imgHead.src = state.head;
      document.getElementById("thumb-head").style.backgroundImage =
        'url("' + state.head + '")';
    }
    if (state.body) {
      imgBody.src = state.body;
      document.getElementById("thumb-body").style.backgroundImage =
        'url("' + state.body + '")';
    }
    stage.classList.toggle("is-ready", !!(state.head || state.body));
    document.getElementById("export").disabled = !state.head;
  }

  ["head", "body"].forEach(function (part) {
    var input = document.getElementById("file-" + part);
    var drop = document.getElementById("drop-" + part);

    input.addEventListener("change", function () {
      if (this.files && this.files[0]) readFile(this.files[0], part);
    });

    ["dragenter", "dragover"].forEach(function (type) {
      drop.addEventListener(type, function (e) {
        e.preventDefault();
        drop.classList.add("is-over");
      });
    });
    ["dragleave", "drop"].forEach(function (type) {
      drop.addEventListener(type, function (e) {
        e.preventDefault();
        drop.classList.remove("is-over");
      });
    });
    drop.addEventListener("drop", function (e) {
      var dt = e.dataTransfer;
      if (dt && dt.files && dt.files[0]) readFile(dt.files[0], part);
    });
  });

  // ---------- スライダー ----------
  function applyValues() {
    Object.keys(sliders).forEach(function (id) {
      var conf = sliders[id];
      var v = state.values[id];
      var out = document.getElementById("out-" + id);

      // 位置のスライダーは数字だけ、それ以外は単位をつけて表示します
      if (out) {
        var isOffset = /^(head|body)-[xy]$/.test(id);
        out.textContent = isOffset ? String(v) : v + conf.unit;
      }
      if (!conf.css) return;
      var value = conf.unit === "%" ? v / 100 : v + "px";
      scene.style.setProperty(conf.css, value);
    });

    imgHead.style.setProperty(
      "--speed",
      state.values.speed + "ms"
    );
  }

  Object.keys(sliders).forEach(function (id) {
    var el = document.getElementById(id);
    state.values[id] = Number(el.value);
    el.addEventListener("input", function () {
      state.values[id] = Number(el.value);
      applyValues();
      save();
    });
  });

  // ---------- チェックボックス ----------
  var soundEl = document.getElementById("sound");
  var showCountEl = document.getElementById("show-count");

  soundEl.addEventListener("change", function () {
    state.sound = soundEl.checked;
    save();
  });
  showCountEl.addEventListener("change", function () {
    state.showCount = showCountEl.checked;
    counterEl.classList.toggle("is-hidden", !state.showCount);
    save();
  });

  // ---------- 音（ファイル不要・その場で合成） ----------
  var audioCtx = null;
  function click() {
    if (!state.sound) return;
    try {
      if (!audioCtx) {
        var AC = window.AudioContext || window.webkitAudioContext;
        if (!AC) return;
        audioCtx = new AC();
      }
      if (audioCtx.state === "suspended") audioCtx.resume();
      var t = audioCtx.currentTime;
      var osc = audioCtx.createOscillator();
      var gain = audioCtx.createGain();
      osc.type = "square";
      osc.frequency.setValueAtTime(1400, t);
      osc.frequency.exponentialRampToValueAtTime(600, t + 0.03);
      gain.gain.setValueAtTime(0.09, t);
      gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.05);
      osc.connect(gain).connect(audioCtx.destination);
      osc.start(t);
      osc.stop(t + 0.06);
    } catch (err) {
      /* 音が鳴らなくても動作には影響しません */
    }
  }

  // ---------- カチカチ ----------
  var pressed = false;

  function down() {
    if (pressed) return;
    pressed = true;
    scene.style.setProperty("--bob", state.values.bob + "px");
    scene.style.setProperty("--rot", state.values.tilt + "deg");
    state.count += 1;
    countEl.textContent = state.count;
    click();
  }

  function up() {
    if (!pressed) return;
    pressed = false;
    scene.style.setProperty("--bob", "0px");
    scene.style.setProperty("--rot", "0deg");
  }

  stage.addEventListener("pointerdown", function (e) {
    e.preventDefault();
    down();
  });
  window.addEventListener("pointerup", up);
  window.addEventListener("pointercancel", up);

  stage.addEventListener("keydown", function (e) {
    if (e.key === " " || e.key === "Enter") {
      e.preventDefault();
      down();
    }
  });
  stage.addEventListener("keyup", function (e) {
    if (e.key === " " || e.key === "Enter") up();
  });

  // ---------- 保存 / 復元 ----------
  function save() {
    try {
      localStorage.setItem(
        STORE_KEY,
        JSON.stringify({
          head: state.head,
          body: state.body,
          values: state.values,
          sound: state.sound,
          showCount: state.showCount,
        })
      );
    } catch (err) {
      /* 画像が大きいと保存できないことがありますが、動作には影響しません */
    }
  }

  function load() {
    var raw = null;
    try {
      raw = localStorage.getItem(STORE_KEY);
    } catch (err) {
      return;
    }
    if (!raw) return;
    try {
      var data = JSON.parse(raw);
      if (data.head) state.head = data.head;
      if (data.body) state.body = data.body;
      if (data.values) {
        Object.keys(sliders).forEach(function (id) {
          if (typeof data.values[id] === "number") {
            state.values[id] = data.values[id];
            document.getElementById(id).value = data.values[id];
          }
        });
      }
      state.sound = !!data.sound;
      state.showCount = data.showCount !== false;
      soundEl.checked = state.sound;
      showCountEl.checked = state.showCount;
      counterEl.classList.toggle("is-hidden", !state.showCount);
    } catch (err) {
      /* 壊れていたら初期状態で始めます */
    }
  }

  // ---------- 書き出し ----------
  function buildHTML() {
    var v = state.values;
    var title = "カチカチクリッカー";

    return (
      "<!DOCTYPE html>\n" +
      '<html lang="ja">\n<head>\n<meta charset="UTF-8" />\n' +
      '<meta name="viewport" content="width=device-width, initial-scale=1" />\n' +
      "<title>" + title + "</title>\n" +
      "<style>\n" +
      "*{box-sizing:border-box;margin:0;padding:0}\n" +
      "body{min-height:100vh;display:grid;place-content:center;gap:16px;" +
      "background:#fdf8ed;color:#6b5545;" +
      'font-family:"Zen Maru Gothic","Hiragino Kaku Gothic ProN","Yu Gothic",Meiryo,sans-serif;' +
      "padding:24px;text-align:center}\n" +
      ".stage{position:relative;width:min(80vw,80vh,480px);aspect-ratio:1/1;" +
      "cursor:pointer;user-select:none;-webkit-user-select:none;" +
      "-webkit-tap-highlight-color:transparent;touch-action:manipulation}\n" +
      ".scene{position:absolute;left:50%;top:50%;width:480px;height:480px;" +
      "margin:-240px 0 0 -240px;transform:scale(var(--fit,1));transform-origin:center}\n" +
      ".layer{position:absolute;left:50%;top:50%;width:300px;max-width:none;" +
      "transform-origin:center bottom}\n" +
      ".body{z-index:1;transform:translate(calc(-50% + " + v["body-x"] + "px)," +
      "calc(-50% + " + v["body-y"] + "px)) scale(" + v["body-s"] / 100 + ")}\n" +
      ".head{z-index:2;transform:translate(calc(-50% + " + v["head-x"] + "px)," +
      "calc(-50% + " + v["head-y"] + "px + var(--bob,0px))) " +
      "rotate(var(--rot,0deg)) scale(" + v["head-s"] / 100 + ");" +
      "transition:transform " + v.speed + "ms cubic-bezier(.3,0,.2,1)}\n" +
      ".count{font-size:.9rem;color:#b7a494}\n" +
      ".count b{font-size:1.6rem;color:#e08a2e;margin-right:4px}\n" +
      (state.showCount ? "" : ".count{display:none}\n") +
      "</style>\n</head>\n<body>\n" +
      '<div class="stage" id="s" role="button" tabindex="0" aria-label="クリックすると頭が動きます">\n' +
      '<div class="scene" id="sc">\n' +
      (state.body ? '<img class="layer body" src="' + state.body + '" alt="" />\n' : "") +
      (state.head ? '<img class="layer head" src="' + state.head + '" alt="" />\n' : "") +
      "</div>\n</div>\n" +
      '<p class="count"><b id="n">0</b>かい</p>\n' +
      "<script>\n" +
      "(function(){var s=document.getElementById('s'),sc=document.getElementById('sc')," +
      "n=document.getElementById('n'),c=0,p=false,ac=null;\n" +
      "function fit(){sc.style.setProperty('--fit',s.clientWidth/480)}\n" +
      "fit();addEventListener('resize',fit);\n" +
      (state.sound
        ? "function beep(){try{var A=window.AudioContext||window.webkitAudioContext;if(!A)return;" +
          "if(!ac)ac=new A();if(ac.state==='suspended')ac.resume();" +
          "var t=ac.currentTime,o=ac.createOscillator(),g=ac.createGain();o.type='square';" +
          "o.frequency.setValueAtTime(1400,t);o.frequency.exponentialRampToValueAtTime(600,t+.03);" +
          "g.gain.setValueAtTime(.09,t);g.gain.exponentialRampToValueAtTime(.0001,t+.05);" +
          "o.connect(g).connect(ac.destination);o.start(t);o.stop(t+.06)}catch(e){}}\n"
        : "function beep(){}\n") +
      "function d(){if(p)return;p=true;sc.style.setProperty('--bob','" + v.bob + "px');" +
      "sc.style.setProperty('--rot','" + v.tilt + "deg');n.textContent=++c;beep()}\n" +
      "function u(){if(!p)return;p=false;sc.style.setProperty('--bob','0px');" +
      "sc.style.setProperty('--rot','0deg')}\n" +
      "s.addEventListener('pointerdown',function(e){e.preventDefault();d()});\n" +
      "addEventListener('pointerup',u);addEventListener('pointercancel',u);\n" +
      "s.addEventListener('keydown',function(e){if(e.key===' '||e.key==='Enter'){e.preventDefault();d()}});\n" +
      "s.addEventListener('keyup',function(e){if(e.key===' '||e.key==='Enter')u()});\n" +
      "})();\n" +
      "<\/script>\n</body>\n</html>\n"
    );
  }

  document.getElementById("export").addEventListener("click", function () {
    if (!state.head) {
      say("先に頭の画像を登録してください");
      return;
    }
    var blob = new Blob([buildHTML()], { type: "text/html;charset=utf-8" });
    var url = URL.createObjectURL(blob);
    var a = document.createElement("a");
    a.href = url;
    a.download = "clicker.html";
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    setTimeout(function () {
      URL.revokeObjectURL(url);
    }, 1000);
    say("clicker.html をダウンロードしました");
  });

  // ---------- リセット ----------
  document.getElementById("reset").addEventListener("click", function () {
    if (!window.confirm("登録した画像と設定を消して、最初から始めますか？")) return;
    try {
      localStorage.removeItem(STORE_KEY);
    } catch (err) {
      /* 消せなくても続行します */
    }
    location.reload();
  });

  // ---------- 小物 ----------
  var sayTimer = null;
  function say(msg) {
    statusEl.textContent = msg;
    clearTimeout(sayTimer);
    sayTimer = setTimeout(function () {
      statusEl.textContent = "";
    }, 2600);
  }

  // ---------- 起動 ----------
  load();
  applyImages();
  applyValues();
  fit();
})();
