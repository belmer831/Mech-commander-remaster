import { Rig } from '../hunter';
import { renderer } from '../hunterRenderer';
import { sfx } from '../sound';
import { lineup, type DemolitionRange, type Lock } from './range';
import './range.css';

const paths={
  exit:'M5 5l14 14M5 19L19 5',
  pause:'M8 5v14M16 5v14',play:'M6 4v16l13-8z',
  reset:'M4 5v5h5M4 10a8 8 0 1 1 1.4 7',
  sound:'M3 9h4l5-4v14l-5-4H3zM16 8a6 6 0 0 1 0 8M19 5a10 10 0 0 1 0 14',
  mute:'M3 9h4l5-4v14l-5-4H3zM16 9l6 6M16 15l6-6',
  plus:'M5 12h14M12 5v14',minus:'M5 12h14',
  center:'M3 9V4h5m8 0h5v5M3 15v5h5m8 0h5v-5M8 12a4 4 0 1 0 8 0 4 4 0 1 0-8 0',
  map:'M3 6l6-3 6 3 6-3v15l-6 3-6-3-6 3zM9 3v15m6-12v15',
  stop:'M6 6h12v12H6z',
  all:'M3 9l9-5 9 5-9 5zM3 13l9 5 9-5M3 17l9 5 9-5',
  aim:'M4 12a8 8 0 1 0 16 0 8 8 0 1 0-16 0M1 12h6m10 0h6M12 1v6m0 10v6',
};
const icon=(name:keyof typeof paths)=>`<svg viewBox="0 0 24 24" aria-hidden="true"><path d="${paths[name]}"/></svg>`;
const button=(id:keyof typeof paths,label:string,text='')=>
  `<button data-id="${id}" aria-label="${label}" title="${label}">${icon(id)}${text}</button>`;
const write=(el:Element,text:string)=>{if(el.textContent!==text)el.textContent=text;};

export class HUD {
  readonly root=document.createElement('div');
  readonly get=(id:string)=>this.root.querySelector<HTMLElement>('[data-id="'+id+'"]')!;
  private cards:HTMLButtonElement[];
  private statuses:HTMLElement[];
  private count:HTMLElement;
  private hint:HTMLElement;
  private bar:HTMLElement;
  private message='';
  private timer=0;
  private lastSelection=-2;
  private lastPause=false;
  private resetUntil=0;
  private armed=false;

  get targeting(){return this.armed;}
  set targeting(value:boolean){
    this.armed=value;
    this.get('aim').setAttribute('aria-pressed',String(value));
    this.timer=0;
  }

  constructor(action:(id:string)=>void){
    this.root.id='demolition';
    this.root.innerHTML=`
      <div class="dm-head">
        ${button('exit','Exit to hangar')}
        <button data-id="fps" class="dm-title" title="Toggle frame rate" aria-label="Garrison Mile · Toggle frame rate"><small>Demolition range</small><strong>Garrison Mile</strong></button>
        <div class="dm-controls">${button('sound','Toggle sound')}
        <button data-id="speed" aria-label="Toggle slow motion" title="Toggle slow motion">1×</button>
        ${button('pause','Pause')}${button('reset','Rebuild city')}</div>
      </div>
      <div class="dm-camera">${button('map','View whole city')}${button('center','Find selected mechs')}
        ${button('plus','Zoom in')}${button('minus','Zoom out')}</div>
      <div class="dm-dock">
        <button class="dm-target" data-id="aim" aria-label="Target location" aria-pressed="false">${icon('aim')}<span role="status"></span><i></i></button>
        <div class="dm-squad">
        ${lineup.map((m,i)=>`<button data-id="${i}" style="--accent:#${m.color.toString(16)}">
          <canvas width="168" height="168" aria-hidden="true"></canvas>
          <b>${m.name}</b><small>${m.weapon}</small><i></i></button>`).join('')}
        </div>
        <div class="dm-actions">${button('all','Select all mechs','Squad')}
          <div><b data-id="breaches">0</b> breached</div>${button('stop','Stop selected mechs','Stop')}</div>
      </div>`;
    this.cards=Array.from(this.root.querySelectorAll('.dm-squad button'));
    this.statuses=this.cards.map(el=>el.querySelector('i')!);
    this.hint=this.root.querySelector('.dm-target span')!;
    this.bar=this.root.querySelector('.dm-target i')!;
    this.count=this.get('breaches');
    this.sound();
    this.root.addEventListener('click',e=>{
      const id=(e.target as Element).closest('button')?.dataset.id;
      if(!id)return;
      if(id==='reset' && performance.now()>this.resetUntil){
        this.targeting=false;
        this.resetUntil=performance.now()+2600;
        this.note('Tap reset again to rebuild the city',2.6);
        action('wake');return;
      }
      this.resetUntil=0;this.timer=0;action(id);
    });
    document.body.append(this.root);
  }
  // Render one small, static portrait from each of the actual field rigs.
  portrait(i:number){
    const canvas=this.cards[i].querySelector('canvas')!;
    const model=renderer(lineup[i].asset);
    if(!model || canvas.dataset.ready)return;
    const rig=new Rig(model);
    rig.reset();rig.clip('Ready',0);rig.yaw(0,.2);rig.compose();
    if(model.draw(rig.world,canvas.getContext('2d')!,.004))canvas.dataset.ready='1';
  }
  sound(){this.get('sound').innerHTML=icon(sfx.enabled?'sound':'mute');}
  speed(slow:boolean){
    this.get('speed').textContent=slow?'¼×':'1×';
    this.get('speed').setAttribute('aria-pressed',String(slow));
  }
  note(message:string,seconds=1.5){this.timer=seconds;this.message=message;}
  update(dt:number,sim:DemolitionRange,selection:number,paused:boolean,focus?:Lock){
    this.timer=Math.max(0,this.timer-dt);
    if(this.lastSelection!==selection){
      this.lastSelection=selection;
      this.cards.forEach((c,i)=>c.setAttribute('aria-pressed',String(selection===i||selection<0)));
      this.get('all').setAttribute('aria-pressed',String(selection<0));
    }
    if(paused!==this.lastPause){
      this.lastPause=paused;
      const el=this.get('pause');
      el.innerHTML=icon(paused?'play':'pause');
      el.title=paused?'Execute':'Pause';el.setAttribute('aria-label',el.title);
      el.setAttribute('aria-pressed',String(paused));
    }
    for(let i=0;i<sim.units.length;i++){
      const u=sim.units[i],state=u.fire?'Firing':u.path.length?'Moving':'';
      const tag=paused && state?'Planned':state;
      write(this.statuses[i],tag);
    }
    write(this.count,String(sim.breaches));
    const p=focus?.integrity;
    const percent=p?Math.max(1,Math.floor(p*100)):0;
    const show=!this.armed && !this.timer && p!==undefined;
    const hint=this.armed?'Tap a structure  ·  Cancel ×':this.timer?this.message:show?
      focus!.target.site.name+'  ·  '+focus!.stage+'  ·  '+percent+'%':
      'Target location';
    write(this.hint,hint);
    const width=show?percent+'%':'0%';
    if(width!==this.bar.style.width)this.bar.style.width=width;
  }
  get alerting(){return this.timer>0;}
}
