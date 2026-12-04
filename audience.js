"use strict";

// Room activity owns the overlays and never schedules a video.
const roomActivity = (() => {
  const audience = [
    ['小橘', 'striped-shirt', 19, 326], ['山山', 'black-bear', 16, 310],
    ['晚风', 'wanfeng', 23, 296], ['小林', 'men-22', 9, 168],
    ['阿宁', 'women-24', 12, 158], ['白桃乌龙', 'women-19', 11, 130],
    ['海盐汽水', 'men-54', 8, 104], ['夜猫子', 'men-76', 21, 97],
    ['春日来信', 'women-17', 6, 89], ['一颗栗子', 'men-15', 7, 72],
    ['橘子海', 'women-3', 5, 68], ['路过的团子', 'men-11', 3, 48],
    ['我', 'women-11', 1, 0]
  ].map(([name, face, level, score]) => ({name, face, level, score}));
  const crowd = audience.slice(0, -1);
  const byName = new Map(audience.map(person => [person.name, person]));
  const comments = [
    '晚上好呀', '这个发色好好看', '刚下班，来坐一会儿', '被笑容治愈了', '哈哈哈哈我也觉得',
    '今天声音好清楚', '前排打个卡', '你是不是AI', '好久不见呀', '笑起来好甜',
    '刚进来就赶上了', '这件针织衫好看', '窗边的光刚刚好', '来陪你聊一会', '小心心送上 💗',
    '周五快乐！', '我也是刚到家', '蹲一会儿再去做饭', '听着好放松', '这个角度好看诶'
  ];
  const colors = ['#ff4482','#ff7599','#ff9c77','#df7cf7','#ffbed7'];
  const pick = list => list[Math.floor(Math.random() * list.length)];
  let online = 70, likes = 1749, energy = 978, arrivalTimer, deck = [], rankOpener;

  function avatar(person) {
    const face = el('img','face');
    face.alt = '';
    face.src = 'assets/fans/' + person.face + '.jpg';
    return face;
  }

  function updateCounts() {
    $('count').textContent = online.toLocaleString('zh-CN');
    $('sheet-count').textContent = online + ' 人在线';
    $('liked').textContent = likes + ' 本场点赞';
  }

  function updateRanks() {
    const ranked = [...audience].sort((a,b) => b.score - a.score);
    if ($('rank-sheet').hidden) return;
    $('leaders').replaceChildren(...ranked.slice(0,10).map((person,i) => {
      const row = el('li');
      row.append(el('span','place',String(i+1)),avatar(person),el('b','',person.name),el('small','',person.score+' 赞'));
      return row;
    }));
  }

  function rankSheet(open, opener) {
    if (open) rankOpener = opener;
    $('rank-sheet').hidden = !open;
    $('audience').setAttribute('aria-expanded', String(open));
    if (open) { updateRanks(); $('close-rank').focus(); }
    else rankOpener?.focus();
  }
  $('audience').onclick = () => rankSheet(true,$('audience'));
  $('rank-sheet').querySelector('.sheet-backdrop').onclick = $('close-rank').onclick = () => rankSheet(false);
  document.addEventListener('keydown', event => {
    if ($('rank-sheet').hidden || $('studio').hidden) return;
    if (event.key === 'Escape') { event.stopImmediatePropagation(); rankSheet(false); }
  },true);

  function bubble(person, message) {
    const node = el('div','bubble');
    const level = el('span','level',(person.level >= 10 ? '⬡ ' : '◆ ')+person.level);
    level.dataset.tier = Math.floor(person.level / 8);
    node.append(level);
    if (person.level >= 20) node.append(el('span','fan-medal','✦'),el('span','fan-title','心上仙'));
    node.append(el('b','',person.name+'：'),document.createTextNode(message));
    $('chat').append(node);
    while ($('chat').children.length > 6) $('chat').firstChild.remove();
  }

  function arrival(person) {
    const node = $('arrival');
    node.replaceChildren(el('span','level','⬡ '+person.level),el('b','',person.name),document.createTextNode(' 加入了直播间'));
    node.hidden = false;
    clearTimeout(arrivalTimer);
    arrivalTimer = setTimeout(() => { node.hidden = true; }, 3600);
  }

  function floatHeart() {
    const heart = el('span','stream-heart');
    heart.innerHTML = icon('heart');
    heart.style.color = pick(colors);
    heart.style.setProperty('--drift',(Math.random()*42-28)+'px');
    heart.style.setProperty('--bend',(Math.random()*28-12)+'px');
    heart.style.setProperty('--turn',(Math.random()*40-20)+'deg');
    heart.style.setProperty('--size',(10+Math.random()*11)+'px');
    const layer = $('hearts');
    if (layer.childElementCount >= 10) layer.firstChild.remove();
    layer.append(heart);
    setTimeout(() => heart.remove(),2500);
  }

  function applaud(person, amount) {
    likes += amount;
    person.score += amount;
    updateCounts();
    updateRanks();
    floatHeart();
  }

  function show(type, user, message) {
    const person = byName.get(user) || { name: user, level: 1, score: 0 };
    if (type === 'join') { online++; arrival(person); updateCounts(); }
    else if (type === 'like') applaud(person,1);
    else bubble(person,message);
  }

  function nextComment() {
    if (!deck.length) deck = comments.slice();
    return deck.splice(Math.floor(Math.random()*deck.length),1)[0];
  }
  function repeat(min,max,callback) {
    function tick() {
      if (!document.hidden && !$('studio').hidden && !paused) callback();
      setTimeout(tick,min + Math.random()*(max-min));
    }
    setTimeout(tick,min);
  }

  $('top-faces').replaceChildren(...audience.slice(0,3).map(avatar));
  updateCounts();
  updateRanks();
  for (const person of crowd.slice(2,8)) bubble(person,nextComment());
  arrival(crowd[0]);
  floatHeart();
  repeat(2100,4200,() => bubble(pick(crowd),nextComment()));
  repeat(650,1500,() => applaud(pick(crowd),1 + Math.floor(Math.random()*3)));
  repeat(4900,8800,() => {
    if (online > 45 && Math.random() < 0.43) {
      online -= 1 + Math.floor(Math.random()*2);
      updateCounts();
    } else show('join',pick(crowd).name);
  });
  const menu = $('room-menu'), body = $('menu-body'), input = $('room-msg');
  let opener;
  function closeMenu() {
    menu.hidden = true;
    opener?.focus();
  }
  function action(label, callback) {
    const btn = el('button','menu-action',label);
    btn.onclick = callback;
    return btn;
  }
  function openMenu(button,title,...items) {
    opener = button;
    $('menu-title').textContent = title;
    body.replaceChildren(...items);
    menu.hidden = false;
    $('menu-close').focus();
  }
  menu.querySelector('.sheet-backdrop').onclick = $('menu-close').onclick = closeMenu;
  document.addEventListener('keydown', e => {
    if (e.key === 'Escape' && !menu.hidden && !$('studio').hidden) {
      e.stopImmediatePropagation(); closeMenu();
    }
  },true);
  function giftMenu(button) {
    const gifts = ['🌹 玫瑰','💗 小心心','🎁 福袋'];
    openMenu(button,'模拟礼物',...gifts.map(gift=>action(gift,()=>{
      energy = Math.min(1400,energy+10);
      $('energy').textContent = energy;
      $('energy-bar').style.width = (100*energy/1400)+'%';
      show('chat','我','送出 '+gift+' ×1');floatHeart();closeMenu();
    })));
  }
  for (const id of ['charge','gift','campaign']) $(id).onclick = () => giftMenu($(id));
  $('challenge').onclick = () => openMenu($('challenge'),'挑战榜',el('p','','小羽　·　第 37 名'),el('p','','本场充能　'+energy+' / 1400'));
  function plaza(button) {
    openMenu(button,'直播广场',action('小羽　·　AI 数字人直播间　›',closeMenu));
  }
  $('plaza').onclick = () => plaza($('plaza'));
  $('leave-view').onclick = () => {
    if ($('stage').classList.contains('expanded')) expand(false);
    else plaza($('leave-view'));
  };
  $('share').onclick = () => {
    const text = '我正在看小羽的数字人直播。';
    const caption = el('p','',text);
    openMenu($('share'),'分享直播间',caption,action('复制分享文案',async()=>{
      try { await navigator.clipboard.writeText(text); closeMenu(); }
      catch { const selection = window.getSelection(); selection.selectAllChildren(caption); }
    }));
  };
  function inputTools() {
    $('emoji').hidden = !!input.value.trim();
    $('room-send').hidden = !input.value.trim();
  }
  input.addEventListener('input',inputTools);
  $('room-form').addEventListener('submit',()=>queueMicrotask(inputTools));
  $('emoji').onclick = () => openMenu($('emoji'),'表情',...['😍','🥰','👏','💗','✨','😂'].map(emoji=>action(emoji,()=>{
    input.value=(input.value+emoji).slice(0,100);closeMenu();inputTools();input.focus();
  })));
  return {show};
})();
