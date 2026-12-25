import Phaser from 'phaser';
import {makeArt,SPR,SPR_CX,SPR_CY} from './art';
import {Hunter} from './hunter';
import {Sim} from './sim';
import {makeMap,rng} from './map';
import {TW,TH} from './iso';
import {DPR,UIS,ZOOM} from './world';
import {ReactorFX} from './reactorFX';
import * as cels from './reactorCel';
import {STUDY_LABELS,type Study} from './reactorChoreography';
import {studyAtlas,STUDY_CELL} from './reactorStudies';

// This scene only runs when requested by the review URL. It owns its own
// simulation and never touches campaign, salvage, local saves, or combat.
export class DestructionLab extends Phaser.Scene {
  private hunter!:Hunter;
  private low!:Phaser.GameObjects.Image;
  private high!:Phaser.GameObjects.Image;
  private sim!:Sim;
  private unit!:Sim['player'][number];
  private effect?:ReactorFX;
  private age=-1;
  private team=true;
  private hold=false;
  private speed=1;
  private face=.45;
  private motion=true;
  private status!:HTMLElement;
  private controls!:HTMLElement;
  private lastZoom=0;
  private study:Study='cookoff';
  constructor(){super('destructionLab');const v=new URLSearchParams(location.search).get('v');const mode=new URLSearchParams(location.search).get('study');if(mode&&Object.prototype.hasOwnProperty.call(STUDY_LABELS,mode))this.study=mode as Study;else if(v==='4')this.study='classic';}
  preload(){this.load.spritesheet('reactor-cel',cels.celAtlas,{frameWidth:cels.CEL_W,frameHeight:cels.CEL_H});this.load.spritesheet('reactor-studies',studyAtlas,{frameWidth:STUDY_CELL,frameHeight:STUDY_CELL});}
  create(){
    makeArt(this);
    const r=rng(76);
    this.cameras.main.setBackgroundColor('#665640');
    for(let i=-26;i<=26;i++)for(let j=-26;j<=26;j++){
      const x=(i-j)*TW/2,y=(i+j)*TH/2;
      const pavement=Math.abs(i)<3&&Math.abs(j)<3;
      this.add.image(x,y,'tile'+(pavement?3:1)+'_'+Math.floor(r()*3)).setOrigin(.5,0).setDepth(-100);
    }
    const floor=this.add.graphics().setDepth(-95);
    floor.lineStyle(2,0x9d916d,.65).strokeEllipse(0,0,190,95);
    floor.lineStyle(1,0xb6a78c,.55).strokeEllipse(0,0,165,83);
    for(const [x,y] of [[-160,-35],[160,45],[-120,95],[130,-80],[-260,0],[280,110]]){
      this.add.image(x,y,'rock').setOrigin(.5,46/56).setDepth(y);
    }
    for(const [x,y] of [[-122,-45],[-92,-60],[125,60],[155,75]])this.add.image(x,y,'crate').setOrigin(.5,30/36).setDepth(y);
    this.add.image(-180,-85,'truck_0').setOrigin(.5,50/72).setDepth(-85);
    this.add.image(165,-85,'barrier_0').setOrigin(.5,30/40).setDepth(-85);
    this.add.image(0,2,'shadow').setScale(1.3*1.18).setDepth(-50);
    this.sim=new Sim(makeMap(9));this.unit=this.sim.player.find(u=>u.name==='Bastion')!;
    this.low=this.add.image(0,0,'legs_player_0').setOrigin(SPR_CX/SPR,SPR_CY/SPR).setScale(1.18);
    this.high=this.add.image(0,0,'torso_player_0').setOrigin(SPR_CX/SPR,SPR_CY/SPR).setScale(1.18).setDepth(.5);
    this.hunter=new Hunter(this,this.low,this.high,false,'bastion/h1-07a');
    this.makeControls();
    this.events.once('shutdown',()=>{this.effect?.destroy();this.controls.remove()});
  }
  private makeControls(){
    const panel=document.createElement('section'); panel.id='destruction-lab-ui';
    panel.innerHTML=`<style>
      #destruction-lab-ui{position:absolute;inset:0;pointer-events:none;z-index:50;font-family:system-ui,sans-serif;color:#e2dfd6;display:flex;flex-direction:column;justify-content:space-between}
      #destruction-lab-ui .labtop{padding:max(14px,env(safe-area-inset-top)) 14px 10px;background:linear-gradient(#121917ef,#121917a6,transparent);display:flex;justify-content:space-between;gap:16px;align-items:flex-start}
      #destruction-lab-ui .labtitle{font-size:17px;font-weight:700;letter-spacing:.06em} #destruction-lab-ui .labsub{font-size:12px;color:#c1c3b6;margin-top:4px}
      #destruction-lab-ui .labbottom{background:linear-gradient(transparent,#111814f5 28%);padding:30px 14px max(15px,env(safe-area-inset-bottom));display:grid;gap:8px;justify-items:center}
      #destruction-lab-ui .labrow{display:flex;gap:7px;justify-content:center;flex-wrap:wrap;pointer-events:auto}
      #destruction-lab-ui button,#destruction-lab-ui a{font:600 13px system-ui;color:#edf2ea;background:#293733;border:1px solid #65736b;border-radius:5px;padding:10px 12px;min-height:42px;box-sizing:border-box;text-decoration:none;pointer-events:auto}
      #destruction-lab-ui button:disabled{opacity:.45} #destruction-lab-ui button.primary{background:#be783c;border-color:#dba365;color:#141912}
      #destruction-lab-ui button[aria-pressed=true]{background:#526c64} #destruction-lab-ui .labstatus{color:#e8dabe;font-size:13px;min-height:22px;text-align:center;font-weight:600}
      #destruction-lab-ui .loss{color:#ffac91} #destruction-lab-ui .kill{color:#b5e6bd}
      @media (max-height:480px){#destruction-lab-ui .labtop{padding:6px 10px}#destruction-lab-ui .labbottom{padding:13px 8px 6px;gap:4px}#destruction-lab-ui button{min-height:36px;padding:7px}}
      </style>
      <div class="labtop"><div><div class="labtitle">BASTION · DESTRUCTION</div><div class="labsub">H1-07A / Destruction studies / V5</div></div><a href="./">Hangar</a></div>
      <div class="labbottom"><div class="labrow" role="group" aria-label="Destruction style"><button data-study="cookoff" aria-pressed="false">A · Chain</button><button data-study="vortex" aria-pressed="false">B · Vortex</button><button data-study="rupture" aria-pressed="false">C · Rupture</button><button data-study="classic" aria-pressed="false">V4</button></div><div class="labstatus" role="status">Loading chassis…</div>
      <div class="labrow"><button data-action="friendly" class="primary" disabled>Destroy friendly</button><button data-action="hostile" disabled>Destroy hostile</button><button data-action="reset" disabled>Reset</button></div>
      <div class="labrow"><button data-action="pause" aria-pressed="false">Pause</button><button data-action="speed" aria-pressed="false">½ speed</button><button data-action="angle">Rotate</button><button data-action="motion" aria-pressed="true">Camera FX</button></div></div>`;
    document.body.append(panel);this.controls=panel;this.status=panel.querySelector('.labstatus')!;
    panel.querySelectorAll<HTMLButtonElement>('[data-study]').forEach(btn=>{btn.setAttribute('aria-pressed',String(btn.dataset.study===this.study));btn.addEventListener('click',()=>{this.study=btn.dataset.study as Study;this.reset();panel.querySelectorAll<HTMLButtonElement>('[data-study]').forEach(b=>b.setAttribute('aria-pressed',String(b===btn)));});});
    panel.querySelectorAll<HTMLButtonElement>('[data-action]').forEach(btn=>btn.addEventListener('click',()=>{
      switch(btn.dataset.action){
        case 'friendly':this.trigger(true);break;
        case 'hostile':this.trigger(false);break;
        case 'reset':this.reset();break;
        case 'pause':this.hold=!this.hold;btn.textContent=this.hold?'Resume':'Pause';btn.setAttribute('aria-pressed',String(this.hold));break;
        case 'speed':this.speed=this.speed===1?.5:1;btn.setAttribute('aria-pressed',String(this.speed<1));break;
        case 'angle':this.reset();this.face+=Math.PI/2;break;
        case 'motion':this.motion=!this.motion;btn.setAttribute('aria-pressed',String(this.motion));break;
      }
    }));
  }
  private trigger(friendly:boolean){
    if(!this.hunter.modelReady)return;
    this.reset();this.team=friendly;this.age=0;
    this.status.textContent='REACTOR CRITICAL';this.status.className='labstatus loss';
  }
  private reset(){
    this.effect?.destroy();this.effect=undefined;
    this.age=-1;this.hold=false;this.unit.alive=true;this.hunter.restoreArmor();this.high.clearTint();
    const pause=this.controls.querySelector<HTMLButtonElement>('[data-action=pause]')!;
    pause.textContent='Pause';pause.setAttribute('aria-pressed','false');
    this.status.className='labstatus';this.status.textContent=STUDY_LABELS[this.study]+' · Ready';
  }
  update(_time:number,delta:number){
    const zoom=ZOOM*DPR;
    if(zoom!==this.lastZoom||this.cameras.main.width!==this.scale.width||this.cameras.main.height!==this.scale.height){
      this.cameras.main.setZoom(zoom);this.cameras.main.centerOn(0,-30);this.lastZoom=zoom;
    }
    const dt=this.hold?0:Math.min(delta/1000,.05)*this.speed;
    if(this.age>=0){
      const prev=this.age;this.age+=dt;
      if(prev<.34&&this.age>=.34){
        // Capture the intact current pose, remove those triangle ranges from the
        // model, and run the authored collapse underneath the plume.
        this.effect=new ReactorFX(this,0,0,1.18,this.study,221,cels);
        this.effect.blast(this.hunter,this.team,this.motion);
        this.unit.alive=false;
        this.status.className='labstatus '+(this.team?'loss':'kill');
        this.status.textContent=this.team?'BASTION LOST':'HOSTILE DESTROYED';
      }
      if(this.age<.34)this.high.setTint(Math.sin(this.age*35)>0?0xffc6a0:0xffffff);
      else this.high.setTint(0x71685d);
    }
    this.hunter.battle(this.sim,this.unit,dt,this.face,this.face,Math.max(0,this.age-.34-(this.study==='cookoff'?.25:0)),ZOOM*UIS*1.18);
    if(this.hunter.modelReady){
      for(const name of ['friendly','hostile','reset'])this.controls.querySelector<HTMLButtonElement>('[data-action='+name+']')!.disabled=false;
      if(this.status.textContent==='Loading chassis…')this.status.textContent=STUDY_LABELS[this.study]+' · Ready';
    }
    this.effect?.update(dt);
  }
}
