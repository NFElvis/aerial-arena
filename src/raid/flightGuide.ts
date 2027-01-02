// The workshop and portable practice kit share a single pilot contract.
export function flightGuide(seat='编队任一机位',r12=false,r13=false,current14=false,current15=false,current15b=false,current15c=false){
  if(current15)current14=true
  if(current14)r13=true
  if(r13)r12=true
  return `请为《苍穹竞技场 · ${current15c?'R15C 战术分化':current15b?'R15B 双机战术':current15?'R15 空战兵棋':current14?'R14 并肩作战':r13?'R13 全域空战':r12?'R12 回锋':'R11 破阵'}》编写一份通用战斗机驾驶程序。当前试用席位为${seat}。只需提交一个 JavaScript 文件，定义同步函数 function pilot(v)，返回普通对象。

目标
同一份程序必须在蓝队或红队任一席位、1 至 3 架己方对 1 至 3 架敌机、1 至 3 架挑战余烬时都能安全飞行。自主选敌、掩护队友、闪避与开火。允许保留本机每局状态。无僚机、长机阵亡、目标被击落、失去目视和没有导弹都应妥善处理。不要把人数、编队编号、固定开局或某个部件写死。

运行
每架飞机各有一份隔离的 QuickJS 运行环境，同一份代码也不会共享变量。每秒决策 10 次，动作保持 6 个模拟步，60 步为 1 秒。v.time 单位是秒。只使用内置数学和普通语言功能。随机数 Math.random 已按局和座位确定。无网络、文件、Date、performance、import、require、异步和页面接口。代码至多 32768 个字符，返回值序列化后最多 1024 个字符。避免无界循环和昂贵搜索。请直接给完整代码，不要包裹 Markdown。

看懂战场${r13?`
· 普通战为 ${current15c?'R15C':current15b?'R15B':current15?'R15':current14?'R14':'R13'}，v.map 和 v.self.map 为 coast 云岬、canyon 赤砂、fjord 霜脊、city 维港、caldera 熔火或 pillars 天柱。v.timeLimit 与 v.remainingTime 为总秒数和剩余秒数，默认总时长 ${current15b?150:240} 秒，超时按两队剩余机况占各队开局总机况的比例判定。${current14?'普通战可设 1 至 360 秒。余烬固定在云岬，时限 1 至 240 秒，同样提供倒计时与地形预估。':'余烬沿用 R12 云岬，不依赖这两个新字段。'}
${current15b?'· 多机可预选并列进场、高低掩护、两翼展开或前后梯次。'+(current15c?'另有左侧分进、右侧分进和依地展开。只改变出发位置与航向。':'')+'用 v.allies 的初始位置判断相对队形。普通战 v.sharedTrack 为 0 到 1，两架都目视并选定同一敌人时，视线交角接近直角可让本机每步锁定进度最多多走一步。同线跟飞、失去目视或只有队友共享坐标都不能代替本机锁定。v.self.lock 可能有小数，发射看 v.locked。导弹在山体和建筑遮挡时暂时停止修正。除长空外，尾追的修正能力高于迎头。诱饵优先干扰最迫近的来弹，侧向交叉来弹会更快恢复跟踪。v.inRange 表示主炮射界，导弹看 v.locked。\n':''}· v.terrainFan 若存在，left、center、right 分别预估左转、沿当前趋势和右转，near、crest 是前 2.5 秒和 5 秒预估路径最高海拔，eta 是接近危险地形的预估秒数或 null。配合垂直速度、当前净空和 v.obstacleAhead 判断，注意楼顶、桥塔、山脊。不要假设开局可见敌人。`:''}
· v.mode 为 'battle'（普通编队）或 'raid'（王牌挑战）。v.side 为 'blue' 或 'red'。v.teamSize 是开局本队人数。v.id 与 v.seat 相同，1 是本队${current14?'开局':''}长机，2 和 3 是僚机，阵亡后不重编号。${current14?`
· v.leaderId 是本队存活者中最小的队内编号。1 号出局后由 2 号或 3 号接任，接任者仍使用自己的 v.id。判断指挥权用 v.id===v.leaderId。
· v.ownRadio 记录自己近期发出的电文，未发送或过期时可能没有此字段。v.requests 是队友的短时战术请求数组，可能为空。每名发送者只保留最新一条，最多保留 6 秒。每项含 from（本队发送者编号）、kind（'help' 求援或 'focus' 集火）、targetId（敌机 0、4 或 5，余烬为 0）和 age（秒）。0 是有效目标。先核对 v.enemies 中该目标是否仍存活、是否可见，再决定是否响应。请求不提供敌机位置，也不会自动锁定。`:''}
· v.self 含 x,y,z（米，y 向上）、vx,vy,vz（米每秒）、speed,yaw,pitch,bank（角度均为弧度）、life,jet,gun,ammo,heat,overheat,rockets,missile,lock,recycle,flares,flareCD,boost,stalled,hitAge,pack。水平正前方为 (-sin(yaw),0,-cos(yaw))。v.clearance 是离地高度，v.terrainAhead 是前方地形海拔，v.obstacleAhead 和 v.edge 用于避障及边界回转。
· v.enemies 是所有存活敌机。id 对本队稳定，敌方长机为 0，僚机为 4 和 5。0 有效！每项有 id,kind,life,maxLife,visible。只有本机目视时才有 x,y,z,vx,vy,vz,speed,range,right,up。失去目视时可选的 shared 是队友眼下看到的位置和速度，含 from 和 age。
· v.targetId 是当前目标。仅在 v.visible 时依据 v.other 的位置速度与 v.target 的 right,up,range 进行跟瞄。不可见时可参考队友共享的 v.allySight 或历史的 v.lastSeen 重新搜索，不能凭队友数据锁定。v.locked 表示当前已锁定。v.incomingCount、v.incomingType、v.incomingTime（预计最近来弹秒数，没来弹时为 null）供规避使用。
· v.allies 只有存活队友，可为空。含 id,jet,gun,life,x,y,z,vx,vy,vz,speed,rockets,flares,boost,targetId,locked,visible,underThreat,incomingTime 及可选 radio。v.order 为本队的 attack、cover、split。机炮、光束和导弹可能误伤，发射前检查友机。
· v.boss 仅在王牌战存在，可读 stage,aimingAt,ventTicks,charging,chargeTicks,crossfireAngle,crossfireActive,modules。可见时 v.subsystems 给出雷达 radar、矢量喷口 vector、尾舵 control、发动机 engine 的 id,intact,exposed,x,y,z,right,up,range。v.warning 可选，kind 为 lance 贯星、salvo 赤潮、fence 断层、frost 越肩${r12?'、talon 鹞击预转':''}，ticks 是剩余预警步数。v.bursts 可选，含空爆的 x,y,z,radius,ticks。横切脱离贯星瞄线，赤潮分散弹射后才点火，别过早放诱饵。留意散热和夹击机会。${r12?`
· 目视时 v.boss.maneuver 可选，含 name、phase 和 ticks。load 是起势，burn 是突进或转向，point 是机头抢角，release 是卸载回正。ticks 只在起势和回正时估算该段余时。目视时 v.boss.talon 可选，target 指向受威胁机位，ticks 是距最早短扫的步数，fixed 表示已选定预判航迹，firing 为正在短扫。预转可以落空，轨迹依然由弹道决定。重武器预警会优先占用 v.warning，必要时同时读 v.boss.talon。目视贯星蓄力时 v.boss.lineFixed 为真表示瞄点已固定，尽快离开当前航迹。`:''}

返回操作
· pointer:{ right, up } 用相对机头的角偏差指向，右和上为正。也可返回 right,up 操纵轴。轴和 thrust 油门均为 -1 到 1。禁止 pointer 同时使用 manual 或 bodyAxes。boost、flaps、fire、pod、reload、missile、flare 是布尔值。select 可选 standard、swift、horizon、nova、twin、comet 中实际带有的弹种。
· 普通对战可返回 targetId 选择 v.enemies 中的目标。切敌会清掉锁定，下一次观察才能读到新目标的 v.other 和 v.locked，切换当次不要发射。持续指定可保持目标。王牌战可忽略此字段。
${current15?'· 自由战雷鸣相对炮口速度 1290 米/秒，余烬挑战仍为 1140。长空的中段修正更早，仍会受诱饵影响。按本局 v.muzzleSpeed 计算提前量。\n':''}· 炮弹继承自机速度，v.muzzleSpeed 是相对于飞机的炮口速度。估算 t 为距离除以炮口速度，再用 (敌机位置－本机位置) ＋ (敌机速度－本机速度) × t 迭代更新提前量。星弦为即时光束，muzzleSpeed 等于 0，取 t=0，避免除零。
· ${current14?`仅 v.id===v.leaderId 时可返回 order:'attack'（自由攻击）、'cover'（掩护）或 'split'（分进）。
· 任何机位可在返回的动作中设置 request:'help' 或 request:'focus'，请求指向本步选定的合法敌机。例如 {targetId:0,request:'focus',radio:{intent:'engage',data:[0]}}。同一机位 4 秒内重复求援或对同一目标重复集火会被忽略。request 与 radio 可独立使用，是否响应由队友决定。
· `:"仅本队 1 号可返回 order:'attack'|'cover'|'split'。"}任何席位可返回 radio:{intent,focus,data,tag}，队友下次决策收到，红蓝隔离。intent 必填，可取 engage、bait、flank、cover、evade、vent、module、regroup、clear。可选 focus 指 boss、radar、vector、control、engine。可选 data 为至多 4 个有限数字，绝对值不超过一百万。可选 tag 为至多 12 个字符的短语。整条电文按 UTF-8 编码至多 160 字节。连续 2 秒没有新消息就过期。${current14?'真人按 4 求援、5 集火时，读取 v.requests。':'真人按 5 请求掩护时发 evade，按 6 集火时发 engage，data[0] 为指定敌机编号。'}接收端 radio.sentAt 是最近发送步数，tick 是提示刷新步数。建议约定 data[0] 为目标编号，data[1] 为本轮是否发射，1 表示是，0 表示否。
· 示例动作为 {pointer:{right:0.15,up:0.04},thrust:0.8,fire:false,radio:{intent:'cover',data:[0,0],tag:'掩护长机'}}。不需要的字段可以省略。请在编队拆散后继续自主交战。`
}
