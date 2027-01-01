// Scoped to the mission shadow root. The transport remains the existing
// seek/play/export control so there is only one source of playback time.
export const show13Styles=`
#battle .show13[hidden],#battle .show13 [hidden],#battle .show13line[hidden],#battle .show13final[hidden]{display:none!important}
#deck.r13Desk{
  width:min(1010px,96vw);padding:8px 14px 10px;bottom:max(9px,env(safe-area-inset-bottom));
  border:1px solid #b2d9ee3d;border-top-color:#a2c9d66e;border-radius:8px;
  box-shadow:0 6px 30px #03132345;background:linear-gradient(110deg,#081623f5,#0a1c2dee 72%,#071420f5)
}
#deck.r13Desk #focus,#deck.r13Desk #cam,#battle.r13Watching #flightButtons #view{display:none}
#deck.r13Desk .row{gap:6px;align-items:center;min-width:0;justify-content:space-between}
#deck.r13Desk button,#deck.r13Desk select{font-size:13px;line-height:1.25;padding:5px 11px;height:29px;white-space:nowrap}
#deck.r13Desk #timeline,#deck.r13Desk #seek{height:26px}
#deck.r13Desk #position,#deck.r13Desk #trackLabel{font-variant-numeric:tabular-nums;font-size:12px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
#deck.r13Desk #position{max-width:47%;color:#d5e2ea}
#deck.r13Desk #chapters{max-width:20%;font-size:12px;height:25px;padding:2px 6px;color:#cae2ee}
#deck.r13Desk #play{color:#aaedff;border-color:#7aced552}
#deck.r13Desk.r13Line #trackLabel{display:none}
#deck.r13Desk .show13{display:flex;align-items:center;gap:6px;padding:0 0 6px;border-bottom:1px solid #a2b8c12b;margin:0 0 5px}
#deck.r13Desk .show13>*{min-width:0;overflow:hidden;text-overflow:ellipsis}
#deck.r13Desk .show13 button,#deck.r13Desk .show13 select,#show13Replay button,#show13Replay select{
  box-shadow:none;color:#d9ecf5;border:1px solid #699bb442;background-color:#142a3c;
  border-radius:4px;font-size:13px;padding:4px 8px;font-weight:550;letter-spacing:0
}
#battle .show13 select option,#battle .show13final select option{background:#102238;color:#e4f0f4}
#battle .show13 select option:disabled,#battle .show13final select option:disabled{color:#8099ac}
#deck.r13Desk .show13 :is(button,select):hover,#show13Replay :is(button,select):hover{border-color:#7be1ff}
#deck.r13Desk #show13Auto[aria-pressed=true]{background:#96e2f2;color:#08202d;border-color:#96e2f2;font-weight:700}
#deck.r13Desk #show13Auto{flex:none;display:flex;align-items:center;gap:7px}
#show13Auto:before{content:"";display:inline-block;width:6px;height:6px;background:currentColor;border-radius:50%}
#show13Seat{flex:1.2 1 125px}
#show13Lens{flex:0 1 87px}
#show13Picks{flex:1 1 128px}
#show13Talk{flex:0 1 126px}
#show13Lineup{display:none;pointer-events:none}
@media(min-width:870px) and (min-height:560px){
 #show13Lineup:not([hidden]){position:absolute;top:clamp(136px,20vh,214px);left:1.7vw;right:1.7vw;
   display:flex;align-items:flex-start;justify-content:space-between}
 #show13Lineup>div{--side:#a4e7ff;--lane:#114a64cc;width:min(238px,22vw);padding:9px 13px;
   background:linear-gradient(110deg,#06131ff2,var(--lane) 180%);border-top:2px solid var(--side);
   box-shadow:0 6px 18px #06192c3d;border-radius:2px 2px 5px 5px}
 #show13Lineup>div[data-side=red]{--side:#ffb391;--lane:#8b3831cc}
 #show13Lineup b{display:block;font-size:12px;letter-spacing:.18em;color:var(--side);padding-bottom:5px}
 #show13Lineup>div>div{height:31px;display:flex;align-items:center;gap:10px;border-top:1px solid #b1dfff22}
 #show13Lineup span{font-size:14px;font-weight:630;color:white;white-space:nowrap;text-overflow:ellipsis;overflow:hidden}
 #show13Lineup i,#show13Lineup small{font-style:normal;flex:none;font-size:12px;color:var(--side)}
 #show13Lineup small{margin-left:auto;color:#c5d3df}
}
#show13Auto{transition:none}
#deck.r13Desk #show13Ending{color:#ffd097;border-color:#bf864967;background:#40281996;flex:none}
#deck.r13Desk #show13Release{color:#ffd097;flex:none}
#deck.r13Desk #show13Angle{flex:0 1 110px}
#deck.r13Desk .show13meta{font-size:12px;letter-spacing:.07em;color:#b7e8f6;line-height:29px;white-space:nowrap;display:flex;gap:10px;align-items:center}
#deck.r13Desk .show13meta b{letter-spacing:.12em;color:#ffd6a2}
#deck.r13Desk .show13meta i{font-style:normal;padding-left:10px;border-left:1px solid #688da766;line-height:1.25}
#deck.r13Desk .show13line{flex:1;min-width:0;display:flex;gap:9px;align-items:center;justify-content:center;
  font-weight:500;font-size:14px;color:#f5fbff;line-height:1.4;letter-spacing:.02em}
.show13line b{flex:none;letter-spacing:.09em;font-weight:660;color:#82dffd;font-size:12px}
.show13line[data-scene=moment] b{color:#ffc787}
.show13line span{overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.show13final{
  --accent:#9fe5fb;position:absolute;bottom:max(24px,env(safe-area-inset-bottom));left:50%;transform:translateX(-50%);
  padding:14px 21px;width:min(725px,94vw);border:1px solid #73c2dc48;border-radius:7px;
  background:linear-gradient(105deg,#061722f2 5%,#0f253ad9 67%,#0b1926ed);
  display:grid;grid-template-columns:minmax(0,1fr) auto auto;align-items:center;gap:12px;
  pointer-events:auto;box-shadow:0 12px 32px #06192456;font-variant-numeric:tabular-nums
}
.show13final[data-side=red]{--accent:#ffac89}
.show13final[data-side=draw]{--accent:#ffdc9c}
.show13final .show13copy{display:grid;gap:2px;min-width:0}
.show13final .show13copy b{color:var(--accent);font-size:12px;letter-spacing:.14em}
.show13final .show13copy span{color:#fcfdff;font-size:19px;font-weight:680;white-space:nowrap;text-overflow:ellipsis;overflow:hidden}
.show13final i{position:absolute;bottom:-1px;left:2px;right:2px;background:var(--accent);height:3px;transform-origin:left;border-radius:2px}
#show13Replay #show13Skip{background:#d7ebf4;color:#0a1928;font-weight:700;padding:8px 16px}
#show13Replay #show13EndView{padding:7px 9px}
@media(max-width:910px){
 #deck.r13Desk .show13meta i{display:none}
 #deck.r13Desk #position{max-width:33%}
 #deck.r13Desk .show13line{font-size:13px}
 #deck.r13Desk button,#deck.r13Desk select{font-size:12px;padding:3px 6px;height:27px}
 #deck.r13Desk .row{gap:4px}
 #deck.r13Desk .show13{gap:4px}
}
@media(max-width:760px),(max-height:500px){
 #deck.r13Desk .show13meta{display:none}
 #deck.r13Desk{padding:5px 7px;bottom:max(4px,env(safe-area-inset-bottom))}
 #deck.r13Desk .show13{padding-bottom:4px;margin-bottom:4px}
 #deck.r13Desk #timeline,#deck.r13Desk #seek{height:19px}
 #deck.r13Desk #trackLabel{display:none}
 #deck.r13Desk #chapters{max-width:21%}
 #deck.r13Desk .show13 :is(button,select),#deck.r13Desk button,#deck.r13Desk select{font-size:12px;padding:3px 6px}
 #deck.r13Desk .show13line{justify-content:flex-start;gap:6px;letter-spacing:0}
 .show13final{bottom:max(9px,env(safe-area-inset-bottom));padding:8px 12px;gap:6px}
 .show13final .show13copy span{font-size:15px}
 .show13final .show13copy b{font-size:11px}
}
@media(max-width:619px){
 #deck.r13Desk .show13{flex-wrap:wrap}
 #deck.r13Desk .show13>*{flex-grow:1}
 #deck.r13Desk #show13Seat{flex:2 1 29%}
 #deck.r13Desk #show13Picks{flex:1 1 30%}
 #deck.r13Desk #show13Talk{flex:1 1 89px}
 #deck.r13Desk #position{max-width:64%;font-size:11px}
 #deck.r13Desk #chapters{max-width:36%;height:23px}
 #deck.r13Desk .show13line{order:-1;flex:1 0 100%;justify-content:flex-start;font-size:12px}
 #deck.r13Desk .show13line span{white-space:normal;overflow-wrap:anywhere}
 #deck.r13Desk .row>*{flex-grow:1}
 .show13final{grid-template-columns:1fr auto}
 .show13final .show13copy{grid-column:1/-1}
}
@media(max-width:470px){
 #deck.r13Desk>:last-child.row{display:grid;grid-template-columns:repeat(4,minmax(0,1fr))}
 #deck.r13Desk .show13.r13Clip{display:grid;grid-template-columns:1fr 1fr}
 #deck.r13Desk .show13.r13Clip:has(#show13Ending[hidden]){grid-template-columns:minmax(0,1fr) 80px 84px}
}
@media(max-height:460px){
 #deck.r13Desk .show13 :is(button,select),#deck.r13Desk button,#deck.r13Desk select{height:23px;font-size:11px;padding:1px 4px}
 #deck.r13Desk #show13Auto{gap:3px}
 #deck.r13Desk .show13line{font-size:12px}
}
`
