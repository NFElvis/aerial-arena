// Local symbols keep the flight menu usable across the mission shadow root.
const paths={
 resume:'M6 4L20 12 6 20Z',again:'M4 4V10H10 M4 10A8.4 8.4 0 1 1 5 17',
 spectate:'M2 12Q12 -2 22 12Q12 26 2 12Z M15.5 12a3.5 3.5 0 1 1-7 0 3.5 3.5 0 1 1 7 0',
 photo13:'M3 7H7L9 4H15L17 7H21V20H3Z M16 13a4 4 0 1 1-8 0 4 4 0 1 1 8 0',
 partial:'M12 3V15 M7 10L12 15L17 10 M4 15V20H20V15',
 music:'M9 17V6L20 3V15 M9 17a3 2.5 0 1 0-6 0 3 2.5 0 1 0 6 0 M20 15a3 2.5 0 1 0-6 0 3 2.5 0 1 0 6 0',
 controls:'M2 5H22V19H2Z M6 9h.3 M10 9h.3 M14 9h.3 M18 9h.3 M6 12h.3 M10 12h.3 M14 12h.3 M18 12h.3 M8 15h8',
 settings:'M3 7H7M11 7H21 M11 7a2 2 0 1 0-4 0 2 2 0 1 0 4 0 M3 17H13M17 17H21 M17 17a2 2 0 1 0-4 0 2 2 0 1 0 4 0',
 leave:'M20 18V14Q20 9 15 9H4M9 4L4 9L9 14',
 lobbyBack:'M3 20V9L12 4L21 9V20H17V12H7V20Z M7 16H17'
}
function item(id:string,label:string,icon:keyof typeof paths,extra=''){
 return '<button id="'+id+'"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="'+paths[icon]+'"/></svg>'+label+extra+'</button>'
}
function slider(id:string,name:string){
 return '<label for="'+id+'">'+name+'<input id="'+id+'" aria-label="'+name+'" type="range" min=".4" max="2" step=".05"><output for="'+id+'" id="'+id+'Read"></output></label>'
}
export function pause131(team:boolean,time:string,lesson:string,retry:boolean,third:boolean){
 const split='<div class="split"></div>'
 return '<section id="paused"><div class="flightRail"><div class="stamp"><span id="pauseZone"></span><time id="pauseTime"></time></div>'+
   '<h2>已暂停</h2>'+lesson+'<div class="flightActions">'+
   item('resume','继续飞行','resume','<kbd>Esc</kbd>')+item('again',team?'重新对战':'重新挑战','again')+
   (retry?item('retryLesson','重新练习','again'):'')+(third?item('retry3','重试第三幕','again'):'')+
   item('spectate','切换至观战','spectate')+split+item('photo13','保存截图','photo13')+
   item('partial','保存本局录像','partial','<small>开局 – '+time+'</small>')+
   (team?item('pauseMusic131','战斗音乐','music','<small id="track131"></small>'):item('mixPaused','配乐与电台','music'))+
   item('controls','查看键位','controls')+item('settingsIn131','游戏设置','settings')+split+
   item('leave','返回整备','leave')+item('lobbyBack','返回机库','lobbyBack')+'</div></div>'+
   '<aside id="inspection" aria-label="当前战机状态"><header><strong id="inspectName"></strong><span>机体完整度 <b id="inspectLife"></b></span></header>'+
   '<div id="inspectParts"></div><p id="inspectFaults"></p><div id="inspectData"></div>'+
   '<div id="flightPrefs">'+slider('sens','鼠标灵敏度')+slider('lookSpeed','自由观察')+
   '<div><label for="assistBox"><input type="checkbox" id="assistBox">低空辅助</label><button id="trace121">导出鼠标飞控记录</button></div></div></aside></section>'
}
