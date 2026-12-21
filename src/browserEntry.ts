// The dedicated viewer reuses the exact same assets, camera and renderer as
// the game. Start only one entry point, never two independent game clocks.
if(document.getElementById('pairedFilms')){
  void import('./syncReview.ts').then(m=>m.openPair()).catch(()=>{
    document.body.textContent='无法校验或绘制这组对照。请核对本机网页与比赛版本，检查浏览器的图形加速。'
  })
}else void import('./main.ts')
