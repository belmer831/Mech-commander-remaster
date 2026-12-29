// Pinned at the Crossing. Rows 1–48 follow the editable teaching plan.
// The remaining lines are conditional cues. No network dependency during play.
// Both radio calls belong to the briefing. Keep the numbered review links stable.
export const opening = {
  source: 'Warden · Last transmission',
  message: '“Kestrel, I can see the bridge. I can’t get to it.”',
  objective: 'Find Warden and bring him home.',
  reply: '“Bastion, take the ridge and cover me. I’m going in for Warden.”',
  speaker: 'Kestrel · Squad radio',
  action: 'Plan the rescue',
};
export const rescueObjectives = [
  'Reach Warden',
  'Escort Warden to the depot',
  'Get Warden to extraction',
] as const;

// Uneven peaks and staggered cycles give the two radio calls a speaking cadence.
export function radioWave(){
  const peaks=[4,9,14,7,18,26,16,10,20,12,6,15,23,12,8,17,9,5,3];
  return '<span aria-hidden="true" class="radio-wave">'+peaks.map((h,i)=>
    `<i style="height:${h/26*100}%;animation-delay:-${(i*173)%900}ms;animation-duration:${655+i%5*67}ms"></i>`).join('')+'</span>';
}
const lines: [string, string, string?][] = [
  /* 1 */ ["Pinned at the Crossing","Your squad is gaining ground, but Warden is trapped behind enemy lines. His radio has gone quiet. Across the canal, his beacon is still blinking.","Start mission"],
  /* 2 */ ["Make a Plan","In Plan mode, time stands still while you give orders to your squad.","Tap Bastion to select it."],
  /* 3 */ ["Firing Position","Bastion’s rockets can reach the crossing from the ridge.","Tap waypoint R to send Bastion to the ridge."],
  /* 4 */ ["One Plan, Two Mechs","Bastion has its orders. Add Kestrel’s route to the same plan.","Tap Kestrel to select it."],
  /* 5 */ ["First Waypoint","Kestrel will draw fire along the canal. Start at the west end of the road.","Tap waypoint A to start the route."],
  /* 6 */ ["Extend the Route","In Plan, another waypoint adds a leg to Kestrel’s route.","Tap waypoint B to extend the route."],
  /* 7 */ ["Set a Patrol","Kestrel will patrol between waypoints A and B until you give a new order.","Tap waypoint A again to start the patrol."],
  /* 8 */ ["Move Together","Bastion will head for the ridge as Kestrel starts its patrol.","Tap Execute to start both routes."],
  /* 9 */ ["Turret Spotted","Kestrel spotted a turret across the canal. Tactical pause has engaged.","Tap Bastion to select it."],
  /* 10 */ ["Queue an Attack","Bastion is still heading to the ridge. Add an attack to follow that move.","Tap the turret to target it."],
  /* 11 */ ["Covering Fire","Bastion will fire from the ridge while Kestrel keeps moving.","Tap Execute to resume."],
  /* 12 */ ["A Moving Target","A moving mech is harder to hit. Watch how far Kestrel moves before each shell lands."],
  /* 13 */ ["The Far Bank","The turret is down. Two tanks guard the road to Warden.","Tap Kestrel to select it."],
  /* 14 */ ["End the Patrol","Stop clears Kestrel’s orders, including its patrol.","Tap Stop to clear the route."],
  /* 15 */ ["Across the Canal","The tanks are beyond Bastion’s reach. Plan the crossing before Kestrel moves in.","Tap Pause to make a plan."],
  /* 16 */ ["Bring Up Bastion","Kestrel will need support on the far bank.","Tap Bastion to select it."],
  /* 17 */ ["Within Range","From the canal road, Bastion can hit the tanks across the bridge.","Tap waypoint F to move Bastion forward."],
  /* 18 */ ["Make Contact","Kestrel can cross the bridge while Bastion moves up.","Tap Kestrel to select it."],
  /* 19 */ ["Reach Warden","The blue ring marks Warden, a stranded ally. Send Kestrel across to reach him.","Tap waypoint G beside Warden."],
  /* 20 */ ["Break Through","Bastion will cover Kestrel as it crosses the bridge.","Tap Execute to cross."],
  /* 21 */ ["Still Standing","“Kestrel, is that you? Been holding this line since dawn. Lost my guns and a leg, but I can walk.”","Tap Warden to take command."],
  /* 22 */ ["A Long Walk Home","Warden has 10% armor left. Its weapons and smoke screen are offline.","Tap Pause to plan the escort."],
  /* 23 */ ["Across the Bridge","Warden’s first stop is Zone 1, behind the wall across the bridge.","Tap Zone 1 to plot Warden’s route."],
  /* 24 */ ["Tanks Incoming","Hold on! Sensors picked up two tanks closing in from the east. Wait keeps Warden’s route intact.","Tap Wait to keep Warden in cover."],
  /* 25 */ ["Room to Fire","Bastion’s rockets can’t hit targets that get too close.","Tap Bastion to select it."],
  /* 26 */ ["Missile Support","From the east end of the road, Bastion can cover both banks.","Tap waypoint D to position Bastion."],
  /* 27 */ ["Draw Their Fire","A patrol along the far bank will draw the tanks’ fire away from Warden.","Tap Kestrel to select it."],
  /* 28 */ ["Along the Bank","Start Kestrel’s patrol at the bridge.","Tap waypoint A to start the route."],
  /* 29 */ ["Into the Open","At the east end of the patrol, Kestrel can reach the tanks with its lasers.","Tap waypoint B to extend the route."],
  /* 30 */ ["Back to the Bridge","Keep Kestrel moving while you command Bastion.","Tap waypoint A again to set the patrol."],
  /* 31 */ ["Break the Blockade","Kestrel will patrol and Bastion will fire. Warden will wait for your signal.","Tap Execute to start the attack."],
  /* 32 */ ["Jackal at the Bridge","A Jackal is moving in from the west. Its lasers can hit Kestrel on the move.","Tap Bastion to select it."],
  /* 33 */ ["Focus Fire","Bastion can hit the Jackal from here. Kestrel will keep patrolling.","Tap the Jackal to target it."],
  /* 34 */ ["Hold the Line","Warden is still behind the ruins. Keep it there until the bridge is clear."],
  /* 35 */ ["An Opening","The blockade is broken. Get Kestrel ahead of Warden before it leaves cover.","Tap Pause to plan the escort."],
  /* 36 */ ["Take the Lead","Kestrel needs to leave its patrol to guard the crossing.","Tap Kestrel to select it."],
  /* 37 */ ["End the Patrol","Stop clears Kestrel’s patrol. Warden keeps its own route.","Tap Stop to clear the patrol."],
  /* 38 */ ["Guard the Bridge","The west road is exposed. Put Kestrel between the road and Warden.","Tap waypoint S to guard the west road."],
  /* 39 */ ["Give the Signal","Kestrel has its orders. Warden is waiting for your signal.","Tap Warden to select it."],
  /* 40 */ ["Resume the Route","Warden will follow its original route to Zone 1 when you resume.","Tap Resume to release Warden."],
  /* 41 */ ["Cover the Crossing","Kestrel will guard the road while Warden crosses. Zone 1 turns green when Warden stops inside.","Tap Execute to start the escort."],
  /* 42 */ ["Across the Bridge","Warden is behind the west wall. The next attack will come from the east.","Tap Pause to plan the next move."],
  /* 43 */ ["The Depot","Move Warden into Zone 2. Kestrel can draw fire at waypoint K while Bastion covers the road from waypoint B.","Set your routes, then tap Execute."],
  /* 44 */ ["Clear Skies","The drones have passed. The extraction pad is just ahead.","Tap Pause to plan the extraction."],
  /* 45 */ ["On Your Own","Bring Warden into Zone 3. A tank is approaching from the southwest.","Select a mech, then tap its destination."],
  /* 46 */ ["Warden Rescued","“I thought I was the last one out there. Thanks for coming back.”","Return to hangar"],
  /* 47 */ ["Back in the Hangar","Fit the spare armor from the depot to get Warden back in the fight.","Repair Warden"],
  /* 48 */ ["Warden Ready","Warden is ready to deploy. Its weapons and smoke screen are back online.","Replay mission"],
  /* 49 */ ["Standing Still","Wait keeps the patrol route, but Kestrel is an easier target while stationary.","Tap Resume to continue the patrol."],
  /* 50 */ ["Warden Exposed","Warden has left shelter. The road is still under fire."],
  /* 51 */ ["No Escort","Warden is crossing without a scout on the west road."],
  /* 52 */ ["Protect Warden","Have Kestrel and Bastion focus fire on the tank on the west road. Keep Warden out of its line of fire.","Tap Execute to resume."],
  /* 53 */ ["Hold the Road","Kestrel is drawing fire while Warden clears the bridge."],
  /* 54 */ ["Warden in Cover","The wall blocks fire from the west. Kestrel and Bastion can finish the fight."],
  /* 55 */ ["The Depot","A tank is firing from the east. Get Warden behind the depot wall."],
  /* 56 */ ["Warden in Cover","The depot blocks fire from the east. Keep Warden here while you clear the road."],
  /* 57 */ ["Extraction","The last tank is closing in. Warden only needs to reach Zone 3."],
  /* 58 */ ["Warden Lost","The tank caught Warden alone on the west road. Get Kestrel there first to draw its fire.","Retry escort"],
  /* 59 */ ["Warden Lost","The tank attacks from the east. Draw its fire before Warden leaves the bridge.","Retry depot"],
  /* 60 */ ["Warden Lost","The southwest road leads right to the pad. Try putting a healthy mech between it and Warden.","Retry extraction"],
  /* 61 */ ["Drones Inbound","Three Switch drones are lining up a bombing run. The depot wall can’t protect Warden from above.","Select Warden."],
  /* 62 */ ["Drones Inbound","The depot wall won’t stop bombs. Get Warden out of the striped lane.","Tap waypoint H to move Warden clear."],
  /* 63 */ ["Orders Ready","Keep your squad outside the striped lane.","Tap Execute to resume."],
  /* 64 */ ["Air Defense","Kestrel’s lasers can down a drone in one hit. Bastion’s rockets can’t target aircraft."],
  /* 65 */ ["Bombing Run","Move Warden outside the striped lane before the bombs reach the depot.","Retry air raid"],
  /* 66 */ ["Drones Returning","The surviving drones are making another pass. Keep the squad outside the striped lane."],
];
export function line(n: number) {
  const [title,body,action] = lines[n-1];
  return { title, body, action };
}
